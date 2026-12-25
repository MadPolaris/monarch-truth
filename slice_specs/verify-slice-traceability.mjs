#!/usr/bin/env node
/**
 * Deterministic Full-Chain Spec -> EARS -> BDD (.feature) -> ScalaTest Traceability Gate (Zero npm deps, Node >= 18)
 *
 * Enforces end-to-end single-source anchoring across:
 *   0. Baseline Spec REQ-* paragraph SHA-256 lock <-> req_anchor.lock.json (catches new, deleted, OR text-edited REQs!)
 *   1. Baseline Spec REQ-*  <-> slice_specs/<wave>/*.ears  (# @req: REQ-x.y, ...; every 'ears' REQ must be cited)
 *   2. slice_specs/*.ears   <-> generated_bdd/*.feature    (exact UTF-8 SHA-256 freshness lock)
 *   3. slice_specs/*.ears   <-> ScalaTest *Spec.scala      (100% [RULE_ID] anchored via // @spec: or // @spec-sealed:, 0 orphan anchors)
 *
 * Usage:
 *   node verify-slice-traceability.mjs                 # strict verify (exit 0 or 1)
 *   node verify-slice-traceability.mjs --update-req-lock  # refresh REQ SHA-256 hashes in req_anchor.lock.json after intentional spec review
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SLICE_ROOT = path.dirname(new URL(import.meta.url).pathname);
const MONARCH_KB = path.resolve(SLICE_ROOT, "..");
const WORKSPACE_ROOT = path.resolve(MONARCH_KB, "../..");
const BASELINE_PATH = path.resolve(MONARCH_KB, "monarch_v0_4_baseline_spec.md");
const REQ_LOCK_PATH = path.resolve(SLICE_ROOT, "req_anchor.lock.json");

const TEST_ROOTS = [
  path.resolve(WORKSPACE_ROOT, "monarch-core/src/test/scala"),
  path.resolve(WORKSPACE_ROOT, "monarch-persistence/src/test/scala"),
];

const VALID_SPACES = new Set([
  "ears",
  "z3-and-unit",
  "type-and-assembly",
  "architecture-and-static",
]);

const UPDATE_LOCK = process.argv.includes("--update-req-lock");

const failures = [];
function fail(code, detail) {
  failures.push(`[${code}] ${detail}`);
}

function sha256Hex(text) {
  return createHash("sha256").update(text).digest("hex");
}

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, predicate, out);
    else if (entry.isFile() && predicate(entry.name, full)) out.push(full);
  }
  return out;
}

function toFeatureSlug(target) {
  return target
    .replace(/[^A-Za-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "")
    .toLowerCase();
}

/**
 * Extracts every top-level `- **REQ-x.y...` paragraph block (including nested bullets, tables, code fences)
 * from monarch_v0_4_baseline_spec.md and computes its deterministic SHA-256 fingerprint.
 */
function extractBaselineReqBlocks() {
  const blocks = new Map(); // reqId -> { sha256, startLine, text }
  if (!fs.existsSync(BASELINE_PATH)) {
    fail("MISSING_BASELINE", `Baseline spec not found at ${BASELINE_PATH}`);
    return blocks;
  }
  const lines = fs.readFileSync(BASELINE_PATH, "utf8").split(/\r?\n/);
  let currentId = null;
  let currentStart = 0;
  let currentLines = [];
  let inFence = false;

  const flush = () => {
    if (!currentId) return;
    const text = currentLines.join("\n").trim();
    blocks.set(currentId, { sha256: sha256Hex(text), startLine: currentStart, text });
    currentId = null;
    currentLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      if (currentId) currentLines.push(line);
      inFence = !inFence;
      continue;
    }
    if (!inFence) {
      const reqStart = line.match(/^\s*-\s+\*\*(REQ-\d+\.\d+)/);
      if (reqStart) {
        flush();
        currentId = reqStart[1];
        currentStart = i + 1;
        currentLines = [line];
        continue;
      }
      if (currentId && (/^#{1,4}\s+/.test(line) || /^---\s*$/.test(line))) {
        flush();
        continue;
      }
    }
    if (currentId) {
      currentLines.push(line);
    }
  }
  flush();
  return blocks;
}

function parseEarsFile(earsPath, baselineReqs) {
  const rel = path.relative(SLICE_ROOT, earsPath);
  const text = fs.readFileSync(earsPath, "utf8");
  const sha256 = sha256Hex(text);

  // Link 1: # @req: REQ-x.y, ...
  const reqHeaders = [...text.matchAll(/^#\s*@req:\s*(.+)$/gm)];
  if (reqHeaders.length === 0) {
    fail("MISSING_REQ_ANCHOR", `${rel} is missing '# @req: REQ-x.y, ...' header.`);
  }
  const reqIds = [];
  for (const m of reqHeaders) {
    for (const token of m[1].split(/[,\s]+/).map((s) => s.trim()).filter(Boolean)) {
      if (!/^REQ-\d+\.\d+$/.test(token)) {
        fail("INVALID_REQ_TOKEN", `${rel} cites malformed REQ token '${token}'.`);
      } else if (!baselineReqs.has(token)) {
        fail("UNKNOWN_REQ_ID", `${rel} cites '${token}' which does not exist in monarch_v0_4_baseline_spec.md.`);
      } else {
        reqIds.push(token);
      }
    }
  }

  // Extract slice target & rule IDs
  const targetMatch = text.match(/^(?:slice|切片|story|故事)\s+([A-Za-z0-9_.]+)/m);
  if (!targetMatch) {
    fail("EARS_NO_TARGET", `${rel} has no slice/story target header.`);
    return null;
  }
  const target = targetMatch[1];

  const rules = [];
  const rulesSectionIdx = text.search(/^rules\s*:/m);
  if (rulesSectionIdx >= 0) {
    const rulesText = text.slice(rulesSectionIdx);
    for (const m of rulesText.matchAll(/^\s*\[([A-Z0-9_]+)\]/gm)) {
      const id = m[1];
      if (!id.startsWith("AX-")) rules.push(id);
    }
  }
  if (rules.length === 0) {
    fail("EARS_NO_RULES", `${rel} declares 0 rules under rules:.`);
  }

  // Link 2: Fresh locked .feature file matching exact raw .ears SHA-256
  const featurePath = path.join(path.dirname(earsPath), "generated_bdd", `${toFeatureSlug(target)}.feature`);
  if (!fs.existsSync(featurePath)) {
    fail("MISSING_BDD_FEATURE", `${rel} has no generated BDD feature at ${path.relative(SLICE_ROOT, featurePath)}.`);
  } else {
    const featText = fs.readFileSync(featurePath, "utf8");
    const hashMatch = featText.match(/^#\s*source:\s*(\S+)\s*\|\s*sha256:\s*([a-f0-9]{64})/m);
    if (!hashMatch) {
      fail("BDD_NO_HASH_HEADER", `${path.relative(SLICE_ROOT, featurePath)} is missing '# source: ... | sha256: ...' lock header.`);
    } else if (hashMatch[2] !== sha256) {
      fail(
        "STALE_BDD_FEATURE",
        `${path.relative(SLICE_ROOT, featurePath)} is stale (feature=${hashMatch[2].slice(0, 12)} != ears=${sha256.slice(0, 12)}). Re-run truthsrc emit-tests.`
      );
    }
  }

  return { rel, basename: path.basename(earsPath), sha256, target, reqIds, rules };
}

function verifyReqFingerprintLock(baselineBlocks, reqToSlices) {
  if (!fs.existsSync(REQ_LOCK_PATH)) {
    fail("MISSING_REQ_LOCK", `Baseline REQ fingerprint lock not found at ${REQ_LOCK_PATH}`);
    return 0;
  }
  const lock = JSON.parse(fs.readFileSync(REQ_LOCK_PATH, "utf8"));
  const reqEntries = lock.requirements ?? {};

  if (UPDATE_LOCK) {
    for (const [reqId, block] of baselineBlocks.entries()) {
      if (!reqEntries[reqId]) {
        reqEntries[reqId] = {
          sha256: block.sha256,
          verificationSpace: reqToSlices.has(reqId) ? "ears" : "z3-and-unit",
          note: "TODO: classify verificationSpace",
        };
      } else {
        reqEntries[reqId].sha256 = block.sha256;
      }
    }
    lock.requirements = reqEntries;
    fs.writeFileSync(REQ_LOCK_PATH, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
    console.log(`UPDATED [req-anchor-lock]: refreshed ${baselineBlocks.size} REQ SHA-256 fingerprints in ${path.relative(WORKSPACE_ROOT, REQ_LOCK_PATH)}.`);
    return baselineBlocks.size;
  }

  // Check 0a: Every baseline REQ-* MUST be registered in req_anchor.lock.json & match SHA-256
  for (const [reqId, block] of baselineBlocks.entries()) {
    const entry = reqEntries[reqId];
    if (!entry) {
      fail(
        "REQ_NEW_UNTRACKED",
        `Baseline spec defines ${reqId} (L${block.startLine}) which is NOT registered in req_anchor.lock.json. Classify its verificationSpace and add EARS/Z3/unit coverage.`
      );
      continue;
    }
    if (!VALID_SPACES.has(entry.verificationSpace)) {
      fail("REQ_INVALID_SPACE", `req_anchor.lock.json ${reqId} has invalid verificationSpace '${entry.verificationSpace}'.`);
    }
    if (entry.sha256 !== block.sha256) {
      const impacted = reqToSlices.get(reqId) ?? [];
      const impactMsg = impacted.length > 0
        ? `Impacted EARS slices: ${impacted.join(", ")}`
        : `Verification space: ${entry.verificationSpace} (${entry.note ?? ""})`;
      fail(
        "REQ_TEXT_DRIFT",
        `Baseline ${reqId} (L${block.startLine}) text changed (lock=${String(entry.sha256).slice(0, 12)} != live=${block.sha256.slice(0, 12)}). ${impactMsg}. Review & re-verify before running --update-req-lock.`
      );
    }
    if (entry.verificationSpace === "ears" && !(reqToSlices.get(reqId)?.length > 0)) {
      fail(
        "REQ_EARS_UNCOVERED",
        `req_anchor.lock.json assigns ${reqId} to verificationSpace='ears', but 0 .ears slices cite '# @req: ${reqId}'.`
      );
    }
  }

  // Check 0b: No stale REQ-* left in lock after removal from baseline
  for (const reqId of Object.keys(reqEntries)) {
    if (!baselineBlocks.has(reqId)) {
      fail("REQ_REMOVED_IN_BASELINE", `req_anchor.lock.json tracks ${reqId}, which no longer exists in monarch_v0_4_baseline_spec.md.`);
    }
  }

  return baselineBlocks.size;
}

function scanScalaSpecAnchors(earsByBasename, { specLock = false, tckScopes = [] } = {}) {
  const anchored = new Map(); // ruleId -> Array<{ file, kind }>
  const allSpecTexts = [];
  const contractSpecs = [];
  for (const root of TEST_ROOTS) {
    const specs = walkFiles(root, (name) => name.endsWith("Spec.scala"));
    for (const file of specs) {
      const rel = path.relative(WORKSPACE_ROOT, file);
      const text = fs.readFileSync(file, "utf8");
      allSpecTexts.push({ rel, text });
      if (file.endsWith("EarsContractSpec.scala")) {
        contractSpecs.push({ rel, text });
        continue;
      }
      for (const m of text.matchAll(/\/\/\s*@spec:\s*([^\r\n]+)/g)) {
        const ids = m[1]
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter((s) => /^[A-Z0-9_]+$/.test(s));
        for (const id of ids) {
          if (!anchored.has(id)) anchored.set(id, []);
          anchored.get(id).push({ file: rel, kind: "test" });
        }
      }
      for (const m of text.matchAll(/\/\/\s*@spec-sealed:\s*([A-Z0-9_]+)\s*\(([^)]+)\)/g)) {
        const id = m[1];
        if (!anchored.has(id)) anchored.set(id, []);
        anchored.get(id).push({ file: rel, kind: "sealed" });
      }
    }
  }

  let wiredContractTckCount = 0;
  let deferredUnwiredTckCount = 0;
  for (const { rel, text } of contractSpecs) {
    const srcMatch = text.match(/^\/\/\s*source:\s*(\S+)/m);
    const hashMatch = text.match(/^\/\/\s*sourceSha256:\s*([a-f0-9]{64})/m);
    const classMatch = text.match(/abstract\s+class\s+([A-Za-z0-9_]+EarsContractSpec)\b/);
    if (!srcMatch || !hashMatch || !classMatch) {
      fail("MALFORMED_CONTRACT_TCK", `${rel} is missing locked source/sourceSha256/abstract class header.`);
      continue;
    }
    if (text.includes("[object Object]") || /Outcome\.Transitioned\([^,]+,\s*""\)/.test(text)) {
      fail("CORRUPTED_CONTRACT_TCK", `${rel} contains corrupted '[object Object]' or empty Outcome.Transitioned assertion.`);
      continue;
    }
    const earsInfo = earsByBasename.get(srcMatch[1]);
    if (!earsInfo) {
      fail("ORPHAN_CONTRACT_TCK", `${rel} references unknown EARS source '${srcMatch[1]}'.`);
      continue;
    }
    if (hashMatch[1] !== earsInfo.sha256) {
      fail(
        "STALE_CONTRACT_TCK",
        `${rel} is stale (tck=${hashMatch[1].slice(0, 12)} != ears=${earsInfo.sha256.slice(0, 12)}). Re-run truthsrc emit-tests --scala-mode contract-trait.`
      );
      continue;
    }
    if (fs.existsSync(path.join(MONARCH_KB, ".git"))) {
      try {
        const committedText = execFileSync(
          "git",
          ["-C", MONARCH_KB, "show", `HEAD:slice_specs/${earsInfo.rel}`],
          { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
        );
        const committedSha = sha256Hex(committedText);
        if (hashMatch[1] !== committedSha) {
          fail(
            "UNCOMMITTED_EARS_TCK",
            `${rel} sourceSha256 (${hashMatch[1].slice(0, 12)}) does not match committed HEAD:slice_specs/${earsInfo.rel} (${committedSha.slice(0, 12)}). Commit EARS in knowledge_base/monarch BEFORE regenerating TCKs (R-16).`
          );
          continue;
        }
      } catch (err) {
        fail(
          "UNCOMMITTED_EARS_TCK",
          `${rel} references slice_specs/${earsInfo.rel}, which is not committed in knowledge_base/monarch HEAD (R-16): ${String(err.message || err).split("\n")[0]}`
        );
        continue;
      }
    }
    const baseClass = classMatch[1];
    const driverRe = new RegExp(`(?:final\\s+)?class\\s+[A-Za-z0-9_]+\\s+extends\\s+${baseClass}\\b`);
    const hasDriver = allSpecTexts.some((s) => s.rel !== rel && driverRe.test(s.text));
    const inScope = tckScopes.length === 0 || tckScopes.some((p) => baseClass.startsWith(p));
    if (!hasDriver) {
      if (specLock || !inScope) {
        deferredUnwiredTckCount += 1;
      } else {
        fail("UNWIRED_CONTRACT_TCK", `${rel} defines abstract ${baseClass} with NO concrete Driver subclass extending it.`);
        continue;
      }
    } else {
      wiredContractTckCount += 1;
    }
    for (const m of text.matchAll(/\/\/\s*@CoArisingSpec\(id="([A-Z0-9_]+)"/g)) {
      const id = m[1];
      if (!anchored.has(id)) anchored.set(id, []);
      anchored.get(id).push({ file: rel, kind: "contract-tck" });
    }
  }

  return { anchored, wiredContractTckCount, deferredUnwiredTckCount };
}

function main() {
  const args = process.argv.slice(2);
  let specLock = false;
  let tckScopes = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--spec-lock") {
      specLock = true;
    } else if (a === "--tck-scope") {
      const val = args[++i] || "";
      tckScopes = val.split(",").map((s) => s.trim()).filter(Boolean);
      if (tckScopes.length === 0) {
        console.error("ERROR [slice-traceability]: --tck-scope requires a non-empty comma-separated prefix list (e.g. WorkOrder)");
        process.exit(2);
      }
    } else if (a === "--update-req-lock") {
      // Handled at module top-level (UPDATE_REQ_LOCK)
    } else {
      console.error(`ERROR [slice-traceability]: unknown argument '${a}'`);
      process.exit(2);
    }
  }
  const baselineBlocks = extractBaselineReqBlocks();
  const baselineReqs = new Set(baselineBlocks.keys());
  const earsFiles = walkFiles(SLICE_ROOT, (name) => name.endsWith(".ears") && !name.endsWith(".zh.ears"));
  if (earsFiles.length === 0) {
    fail("NO_EARS_FILES", `No .ears files found under ${SLICE_ROOT}`);
  }

  const allRuleOwners = new Map(); // ruleId -> relEarsFile
  const reqToSlices = new Map(); // reqId -> string[]
  const earsByBasename = new Map();
  let totalReqRefs = 0;
  for (const f of earsFiles) {
    const parsed = parseEarsFile(f, baselineReqs);
    if (!parsed) continue;
    earsByBasename.set(parsed.basename, parsed);
    totalReqRefs += parsed.reqIds.length;
    for (const rId of parsed.reqIds) {
      if (!reqToSlices.has(rId)) reqToSlices.set(rId, []);
      reqToSlices.get(rId).push(parsed.rel);
    }
    for (const r of parsed.rules) {
      if (allRuleOwners.has(r)) {
        fail("DUPLICATE_RULE_ID", `Rule [${r}] declared in both ${allRuleOwners.get(r)} and ${parsed.rel}.`);
      } else {
        allRuleOwners.set(r, parsed.rel);
      }
    }
  }

  const lockedReqCount = verifyReqFingerprintLock(baselineBlocks, reqToSlices);
  const { anchored: scalaAnchors, wiredContractTckCount, deferredUnwiredTckCount } = scanScalaSpecAnchors(earsByBasename, { specLock, tckScopes });

  // Link 3a: Every EARS rule MUST be anchored in ScalaTest
  let tckCovered = 0;
  let testCovered = 0;
  let sealedCovered = 0;
  for (const [ruleId, earsRel] of allRuleOwners.entries()) {
    const hits = scalaAnchors.get(ruleId);
    if (!hits || hits.length === 0) {
      fail("UNANCHORED_EARS_RULE", `EARS rule [${ruleId}] (${earsRel}) has no '// @spec: ${ruleId}' or locked Contract TCK anchor in any *Spec.scala.`);
    } else if (hits.some((h) => h.kind === "contract-tck")) {
      tckCovered += 1;
    } else if (hits.some((h) => h.kind === "test")) {
      testCovered += 1;
    } else {
      sealedCovered += 1;
    }
  }

  // Link 3b: Zero orphan @spec anchors in ScalaTest
  for (const [anchorId, hits] of scalaAnchors.entries()) {
    if (!allRuleOwners.has(anchorId)) {
      fail(
        "ORPHAN_TEST_ANCHOR",
        `ScalaTest anchor '@spec: ${anchorId}' (${hits.map((h) => h.file).join(", ")}) does not match any EARS rule ID.`
      );
    }
  }

  if (failures.length === 0) {
    const tckTotal = wiredContractTckCount + deferredUnwiredTckCount;
    const tckTag = tckTotal > 0
      ? `, ${tckTotal} locked Contract TCKs (${tckCovered} rules; wired=${wiredContractTckCount}${deferredUnwiredTckCount > 0 ? `, spec-lock-deferred=${deferredUnwiredTckCount}` : ""})`
      : "";
    const modeTag = specLock ? ":spec-lock" : (tckScopes.length > 0 ? `:tck-scope=${tckScopes.join(",")}` : "");
    console.log(
      `PASS [slice-traceability${modeTag}]: ${lockedReqCount}/${lockedReqCount} baseline REQ fingerprints locked, ${earsFiles.length} EARS slices (${totalReqRefs} REQ refs), ${earsFiles.length}/${earsFiles.length} fresh .feature locks, ${allRuleOwners.size}/${allRuleOwners.size} rules anchored in ScalaTest (${testCovered} runtime/unit + ${sealedCovered} type-sealed${tckTag}).`
    );
    process.exit(0);
  }
  console.error(`FAIL [slice-traceability]: ${failures.length} traceability violation(s) found:`);
  for (const f of failures) {
    console.error(`  - ${f}`);
  }
  process.exit(1);
}

main();
