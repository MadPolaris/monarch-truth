# Monarch 监控前后端需求（交 Gemini 动手版，2026-12-23 核定）

> 核定对象：4K 图 `4c53cf987bdf4f86a481b13ea629ba32`（3840×2160，截图+HTML 亲查）
> 依据：`monarch-monitor-projection-backend-design-2026-12-23.md`（投影/后端提案）、
> `monarch-monitor-web-requirements-v2-2026-12-23.md`（含单步+控制面）、
> `monarch-monitor-how-to-use-and-test.md`（注：该说明对应上一稿 3eeb，顶栏样本数与 4K 稿相同，缺陷结论沿用）。
> 结论先行：**需求总体有效，图基本按需求画出；但有 6 处必须改、5 处缺失，改完再动手。投影层仍推迟——本版动手范围见 §7，不要把静态原型误当活系统交付。**

---

## 1. 逐项核定总表

| 项 | 状态 | 证据（4K 图 HTML 亲查） |
|---|---|---|
| 四模块同屏（工单/路线/控制面/设备区） | ✅ 有效 | WORK ORDERS+LOT LIST / ROUTE GRAPH+INSPECTOR / CONTROL-PLANE PANEL / EQUIPMENT AREAS & DEVICES 齐全 |
| 12 区 + 每区等待率 + 每批数量 | ✅ 有效（定义需钉，见 §3） | AREA-01..12，WAIT RATE×12、BATCH QTY×12；每区 LOADED+QUEUED=已扣额亲算全对 |
| 控制面（四层代际/换锁屏障/验锁拒绝/断点策略/运维钥匙） | ✅ 有效 | SYSTEM/WO/LOT/AREA 代际、LOCK BARRIER 14/16 STUCK AT AREA-02/05、TOKEN_FUTURE/STALE 两条对照、BP POLICY、OPS-KEY 指纹（无私钥/完整令牌） |
| 单步（断点徽标/Inspector/待放行/三按钮） | ✅ 有效（语义需按 Wave 1.6 更新，见 §5） | BP 徽标琥珀分色、NEXT HOP HELD NO PB CREATED NO AREA REGISTERED、Release/Step/Disposition、PENDING-RELEASE 按时长排序 |
| 守恒（Lot 三数/拆合/区等式） | ✅ 有效 | LOT-2201 3200+1500+300=5000；拆合 SUM=5000；区等式全对 |
| 守恒（顶栏总账） | ❌ 需改（原型缺陷未修） | 见 §2.1 |
| 模式标注 LIVE/REPLAY | ❌ 需改（自相矛盾） | 见 §2.2 |
| 设备数一致性 | ❌ 需改 | 见 §2.3 |
| 业务词零泄漏 | ✅ 有效 | HTML 扫 MES/wafer/etch/recipe/quota/salary/SFTP/fab/bank 全 0 |
| Gate-1/2、ACK Outbox、Multi-Hold、FutureHold/Containment 契约位、三泳道、迟到判定 | ✅ 有效 | 均在图上且语义正确（Gate-2 三路 CHARGE KEPT/RELEASED/FROZEN 分标） |

## 2. 必须改（动手前先修需求/样本，再写代码）

### 2.1 顶栏守恒样本对不上（guide 已记，4K 稿未修）
图上：`T 1,420 · S 1,402 · DONE 1,090 · FAIL 18 · UNC 18 · FLY 294 · d=0`，且 WO-1042 `NOT_ACCEPTED 6 · BIZ_REJECTED 2`。
亲算：DONE+FAIL+UNC+FLY=1,420=T，但 >S=1,402，且未扣 NOT_ACCEPTED/BIZ_REJECTED。`d=0` 与 `INVARIANT: PASS` 是硬写的。
**钉死定义（数据契约，Gemini 按此实现，样本数据同步改对）：**
- `T=total`，`S=scanned`，`unscanned=T-S`
- `S = dispatched + businessRejected`（NOT_ACCEPTED 不进 S：未接受=游标未推进/未派发，单独计数）
- `dispatched = completed+failed+uncertain+inFlight+pendingBreakpoint`（Wave 1.6 新增 pendingBreakpoint，见 §5）
- `d = T - (unscanned+businessRejected+dispatched)`，d≠0 顶栏标红且 INVARIANT 不得显示 PASS
- 验收：任意时刻 d 由公式算出，禁止硬写；注入破坏样本必须变红（负例）

### 2.2 LIVE 与 REPLAY 自相矛盾
图上同时有 `LIVE`、`CONTROL ARMED` 与 `DISABLED: REPLAY STREAM READ-ONLY`。
**改：模式是页面级单一状态。** REPLAY 时顶栏只显 REPLAY、管控按钮整体禁用并明示原因；LIVE 时不显 REPLAY 文案。两者同现即验收失败。

### 2.3 设备数对不上
标题 `12 AREAS / 8 DEV`，设备列表 8 台；但 12 区卡内 DEV 数求和为 13（AREA-01 为 2，其余 11 区各 1）。
**改：区卡 DEV 数、标题总数、设备列表三者同源计数。** 空闲区（03/08/12）若有设备须在列表出现或标注折叠规则。

### 2.4 PB-773 0 件等待
AREA-01 `BATCH QTY: PB-771 800 · PB-772 600 · PB-773 0`。0 件 PB 语义未定。
**改：队列只列件数>0 的 PB；0 件不占行。** 若确有「已注册未定量」状态，须新状态名+定义，不得用 0 冒充。

### 2.5 CONWIP 公式已过期（设计文档 §1.5 I-2 / §1.6 需更新）
旧：`activeWip = inFlight + uncertainHeld`。Wave 1.6 落地后：**`activeWip = inFlight + uncertainHeld + pendingBreakpointItems`**（断点停滞占工单配额、设备区 0 容量）。
图上 WO 条 `FLIGHT 94 / BP 14 / HELD 10 = 118/120` 已含 BP，与新公式一致；需求文档按新公式改，投影不变量 I-2 同步。

### 2.6 HistorySummary 样本时刻对不齐
guide 已记：NODE-A3 OUT 时刻与断点暂停时刻拼凑不一致。样本数据生成须同源时间线，禁止手拼。

## 3. 12 区指标定义（钉死，防 Gemini 自由发挥）

- 每区：`CAP 已扣额/上限 (%)`、`LOADED+QUEUED=已扣额`、`QUEUE n PB · m items`、`EAB 数 · DEV 数 · FLT 数`、`WAIT OLDEST/AVG`、`WAIT RATE`、`BATCH QTY` 逐 PB 件数。
- **WAIT RATE = QUEUED / 已扣额**（已扣额=0 时 0%），四舍五入到整数（AREA-02 2000/3200=62.5→63% 与图一致）。
- **BATCH QTY 指队列中每个 ProcessBatch 的件数**，求和必须 = QUEUED（亲算 12 区全对）；区内切锅的 EAB 件数在设备行看，不与 PB 件数混。
- 银行 12 区只是样本装配（区数由注册决定，禁止写死 12）；4K 布局 3840×2160、区卡 3 列×4 行，字号下限须可读（现稿区卡字偏小，动手时放大或允许区卡展开）。
- 只看异常开关、点区展开逐台设备：图上有 ONLY-ABNORMAL 标记，交互须真实现。

## 4. 控制面需求（有效，补齐交互）

图上已有且保留：四层代际、换锁屏障进度+卡点区点名、令牌签发元数据（scope/代际/有效期/issuer）、验锁拒绝（码+通道+代际对比）、断点策略计数、运维钥匙指纹审计。
**缺失须补：**
1. 断点策略下发/撤销的管控表单（范围只到 Lot+路线节点，类型层禁生产全局单步——与 Wave 1.6 `LotNodesScope` 非空校验同构，前端不得提供全局开关）。
2. 换锁发起入口归管控通道（单独鉴权、顶栏变色），监控通道只读展示进度。
3. 永不显私钥与完整令牌（图上 OPS-KEY 只显指纹，正确，保持）。

## 5. 单步需求（有效，语义按 Wave 1.6 返工后更新）

保留：断点琥珀徽标不混异常红、Inspector 三样（outcome 分组/已算下一跳/停住时长+命中策略）、待放行队列、REPLAY 禁管控、超时升级提醒（阈值可配，默认值待 Barry 拍）。
**按 Wave 1.6 语义更新（Gemini 实现管控 API 时以此为准）：**
- 放行只清断点 Hold，传业务 Hold 必须带码拒绝（`BREAKPOINT_HOLD_NOT_FOUND`），界面不得提供「清任意 Hold」入口。
- 改判（Disposition）不重复累加 HistorySummary，界面改判后历史分格不变。
- 正交 Hold/awaitingToken 未清时改判的新下一跳暂存待派发，界面显示「已改判、待阻断清除」，守恒/CONWIP 不瞬跌。
- Fork 侧分支断点不双倍计账（countsTowardConservation=false），界面侧分支停滞不占 CONWIP 额须可辨识。
- Step to next outcome = 放行本跳 + 下一判定点自动再停。

## 6. 缺失项（图上没有，需求要补，排期见 §7）

1. **搜索/过滤/分页**：工单、Lot、时间线在真数据量下（银行 12 区、Lot 5000 件级）必须有；图上只有异常优先列表。
2. **投影诚实性 UI**：lag 超阈值降级态、断线显示「停在 seq=N」、SNAPSHOT_REQUIRED 退快照——设计文档 §1.4/§2.5 有，图上只有 LAG 12ms 一格。
3. **不变量违例视图**：违例序号/规则号/期望 vs 实际（设计 §1.2 InvariantViolationView），图上只有 PASS 一格。
4. **FDC 采样曲线**：独立通道（设计 §1.7），图上只有心跳时刻；P2 再做，需求先留位。
5. **管控审计表单**：每个管控动作带操作者+理由，落时间线 CONTROL 泳道（v2 §4 有，图上无输入位）。

## 7. 动手范围与分期（防误读）

投影层 Barry 已裁推迟，本版**不**要求 Gemini 实现投影后端。动手分两段，Barry 拍哪段做哪段：
- **段 A（现在可做）**：前端按 4K 图实现（3840 布局、12 区样本同形 DTO、§2 六处修正、§6.1/6.5 交互），数据源为 REPLAY 样本/探针回放，模式标注诚实；DTO 形状向设计文档 §1.2 四读表+§3.2 接口靠拢。
- **段 B（投影重启时）**：`monarch-readside` 投影进程、四读表 fold、I-1..I-9（I-2 按 §2.5 新公式）、REST 快照+SSE 增量、lastSeenSeq 补拉；前置 Wave 2b 双场景事件齐备 + 事件名注册表评审（P0 建议随 Wave 2a1 附带）。
- 管控 API（断点设/撤/放行/改判）与监控只读 API 分开鉴权，路由层分离，不是权限拦截。

## 8. 验收（正例主干道 + 负例）

正例：银行 12 区样本与 fab 样本各一遍，顶栏 d 公式算出为 0、Lot 三数、区等式、拆合总和、WAIT RATE/BATCH QTY 求和逐项相等；断点停住区内无注册无扣额、CONWIP 含 pendingBreakpoint；换锁未收齐不发新钥匙。
负例：注入守恒破坏→标红停序号；REPLAY 下点 Release→禁用明示；传业务 Hold 放行→带码拒绝且 Hold 不动；LIVE/REPLAY 同现→失败；业务词扫描非零→失败；0 件 PB 出现→失败。
断言精确完整值，弱断言（只查存在/非空）不算过。

## 9. 待 Barry 拍（不阻塞段 A）
1. 段 A 现在做，还是等投影重启一起？
2. 管控同页切换模式 vs 独立入口？
3. 待放行超时提醒阈值默认值？
4. 投影进程命名/归属、SSE vs WebSocket、读表存储与时间线保留期（设计文档 §6 原五项）。
