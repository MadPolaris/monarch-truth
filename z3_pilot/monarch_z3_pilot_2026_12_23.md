# Monarch 基线 Z3 小步试点（2026-12-23）

> **伴随附件状态**：本试点报告与四个 `.smt2` 编码作为 [monarch_v0_4_baseline_spec.md](../monarch_v0_4_baseline_spec.md) 的伴随形式化核验附件归档。试点发现的两处问题（§6.1 时序图 CONWIP 公式漏 `uncertainHeldItems`、REQ-5.4 缺 `startGen` 形式化定义与 `authGen >= startGen` 不变式）均已合入封版基线与 Wave 1.5 T2 负例。

背景：Barry 担心 Gemini 把 spec 又写错，问 EARS -> SMT-LIB2 -> Z3 靠不靠谱。
Lora 上一句的判断是「靠谱一半，先拿守恒式和代际规则小步试」。
这份是把那一小步真的跑了：手工把封版基线（65.6 KB 那份）里四组规则编码成
SMT-LIB2，用本机 Z3 4.8.12 实跑。四个文件与原始输出都在本目录，
`z3 *.smt2` 可复跑。

读法：每个检查都断言「所声称性质的反面」。`unsat` = 在编码的规则下
反例不存在；`sat` + model = Z3 给出一个具体反例场景。

## 跑了什么，结果如何

### 1. 守恒式 + CONWIP 准入（01-conservation-conwip.smt2）

编码 REQ-3.6 三条守恒恒等式与 REQ-3.4 准入条件
（activeWip = inFlight + uncertainHeld；activeWip + nextSliceUpperBound
<= maxInFlight；exactQty <= nextSliceUpperBound）。

- 三式复合为端到端恒等式：`unsat`，复合成立，无反例。
- 准入后 activeWip 仍不超上限：`unsat`，成立。
- 变异探针（证明上一条不是空转）：拿掉 exactQty <= 上界这条纪律，
  `sat`，Z3 给出 exactQty=1、上界=0、maxInFlight=0 的超界反例。
  也就是说这条纪律是承重的，spec 里写了它是对的，删了就真破。

### 2. 抓到一处真不一致：时序图的 CONWIP 公式漏了 held（02-conwip-diagram-gap.smt2）

基线里同一条准入检查写了两遍，写法不同：

- REQ-3.4 正文：`(inFlightItems + uncertainHeldItems) + nextSliceUpperBound <= maxInFlightItems`
- §6 时序图：`inFlightItems + next <= maxInFlightItems`（漏 uncertainHeldItems）

Z3 反例（sat）：maxInFlightItems=1，uncertainHeldItems=1（配额已被 held 占满），
inFlightItems=0，nextSlice=1。按时序图公式 0+1<=1 放行；
放行后真实 activeWip = 2 > 1，破界。按 REQ-3.4 公式则正确拒绝。

这不是模型错误，是同一规则两处表述漂移——正是 Barry 担心的那类错。
实现者抄时序图就会写错。修法一句话：时序图那行改成
`activeWipItems + nextSliceUpperBound <= maxInFlightItems`，
与 REQ-3.4 同形。严重度不高（正文是对的），但它证明了这类漂移
在封版稿里真实存在，且机器能抓、人眼三轮 review 没抓到。

### 3. 代际验锁（03-fencing.smt2）

编码 REQ-5.4 微调 A：接受 iff gen == authGen 且 gen >= startGen（单层示意）。

- 旧钥匙 gen < authGen 被接受：`unsat`，不可能。
- 未来钥匙 gen > authGen 在命令通道被接受：`unsat`，不可能。
  GEN/TOK 通道隔离在公式层成立。
- 若 authGen < startGen 出现，任何 gen 都无法被接受（`unsat`）：
  设备进入无钥匙可开的状态。这暴露一个形式化才逼出来的缺口——
  基线用了 `startGen` 但从未定义它（是每层一个 startGen 向量，
  还是单个标量？在何时捕获？），也未明说不变式 `authGen >= startGen`
  靠什么保持（应由「startGen 在 Start 时刻等于当时 authGen +
  authGen 只单调递增」推出，但基线没写这条链）。
  代码里大概率是对的，但 spec 单独拿出来是不自洽完整的：
  读者无法从基线推出 authGen < startGen 不可达。
  建议基线补两句定义 + 不变式，Wave 1.5 探针加一条负例。

### 4. 占用分段与多重 Hold（04-occupancy-and-hold.smt2）

- TerminalReport 后执行态回 Idle、占用为 StoppedAwaitingUnload 时
  Prepare 仍被拒：`unsat`（反面不可能），双正交状态机这条成立。
- 未出站（占用 Occupied / StoppedAwaitingUnload）时容量被释放：
  `unsat`，容量挂 track-out 在编码内自洽。
- 两个 Hold 清掉一个后变 runnable：`unsat`，多重 Hold 语义成立。

## 所以靠不靠谱：证据版结论

靠谱的那一半，比预想的更实在：

1. **它真抓到了封版稿里的一处漂移**（时序图 CONWIP 漏 held），
   三轮人工 review（信息量评审、v2 review、封版核对）都没抓到。
   原因是人读文档读的是意思，Z3 读的是公式，两处公式不等价它立刻知道。
2. **它逼出未定义量**（startGen）。凡是要编码的量必须先定义，
   定义不了就是 spec 缺口。这正是「held 占不占额」那类问题
   在写代码前被逼出来的机制。
3. **变异探针证明检查不空转**：拿掉承重纪律，反例立刻出现。
   这与 Barry 的变异门禁是同一种纪律，可以直接复用。

不靠谱的那一半，边界也要说清：

1. **Z3 只验编码后的公式，不验编码本身。** 这次编码是 Lora 手工
   对着基线写的；如果编码时把 REQ 读错，Z3 会证明错公式自洽。
   EARS -> SMT-LIB2 若由 LLM 翻译，翻译错误是新的漂移源。
   防法：翻译产物必须可回读（每条 SMT 断言标注来源 REQ 编号）、
   变异探针（改一个符号结果必须翻转）、以及这次这种
   「同一规则两处表述编码后比对」——漂移恰恰在比对时暴露。
2. **模型对不对它管不了。** recipe 名字泄漏、GroupingPolicy 形状、
   故事区是否忠实于 fab——这些靠门禁扫描、故事区和 Barry 裁决，
   Z3 无能为力。spec 把概念写错但内部自洽，Z3 给绿灯。
3. **能编码的是子集。** 守恒式、准入条件、验锁公式、状态机转移、
   容量账——这类 guard / invariant / 状态机规则可编码；
   叙事、理由、双场景验证不可编码，也不该编码。
   粗估基线里可形式化的 REQ 约三分之一到一半，
   但恰好是最容易写错、最承重的那部分。

## EARS 在这条链里的位置

EARS 的价值不在语法，在逼每条规则说清触发与条件。例如 REQ-3.4 可写成：

> When Feeder 准备扫下一片时，WorkOrder shall 仅当
> activeWipItems + nextSliceUpperBound <= maxInFlightItems 时放行，
> 其中 activeWipItems = inFlightItems + uncertainHeldItems。

EARS 句式固定了「谁、何时、条件、动作」，翻译到 SMT 时变量与量词
有处安放；但变量的类型、单位、定义（activeWipItems 是什么）
仍须来自真源的类型化槽位，EARS 本身不提供。
所以链条是：真源槽位给变量定义 -> EARS 给规则形状 ->
SMT-LIB2 给可判定公式 -> Z3 给反例或无反例证明 ->
反例回人裁决（改 spec 还是改编码）。
这与 co-arising 既定路线（EARS -> SMT -> 可编译产物）同构，
Monarch 基线是现成的第一块试验田。

## 建议的下一步（待 Barry 拍）

选项一（小）：只把这次两处发现（时序图公式、startGen 定义）
作为 review comments 交 Gemini 随 Wave 1.5 一并修，
Z3 试点文件留作 Lora 侧 review 工具，不进门禁。

选项二（中）：把四个 .smt2 作为 spec 一致性门禁的种子，
Wave 1.5 出口门禁加一条：基线中可形式化 REQ 的 SMT 编码
随基线同仓维护，改基线公式必须同步改编码且 Z3 全绿 + 变异探针翻转。
成本是 Gemini 每改一处公式多维护一处编码；收益是漂移在提交期被抓，
而不是下一轮人工 review。

选项三（大）：现在就启动 EARS 全量翻译基线。Lora 不建议：
库还没跑通、形状未稳，全量形式化会把未验证形状冻住，
与「库先行、蒸馏在后」的既定顺序冲突。

Lora 倾向选项二的轻量版：先选项一修两处，四个文件进基线同目录
作为附件（像故事区一样），Wave 1.5 交回时 Lora 用它们复核公式层，
跑顺了再谈进门禁。
