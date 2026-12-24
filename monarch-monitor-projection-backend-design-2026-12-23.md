# Monarch 监控网页模型、投影模型与后端设计（提案）

> **状态：提案，不实现。** 投影层已由 Barry 明确推迟（基线 §9.2 第 2 条，§15/§19 裁决）。本文只把重启时的形状定到可评审、可排期程度，不进 Wave 1.5 / 2a1 / 2a2 / 2b 的出口门禁，不新增 core 契约，不改基线。
>
> **依据**：`monarch_v0_4_baseline_spec.md`（65.6 KB 封版，含 §9.2 投影既定形状六条）、`monarch_v0_4_rewrite_execution_plan.md`、`monarch_v0_4_story_and_research_appendix.md`（四模块故事区）。
>
> **现有原型**：Space `monarch-jian-kong-guan-li-jie-mian`（探针回放、非真库实时；已瘦身为异常优先紧凑版：顶部守恒一行 + 异常徽标、左工单、中路线+控制面、右 12 设备区紧凑行）。本文是它接真投影时的目标模型，原型的数据形状应向本文的 DTO 靠拢，而不是反过来。

---

## 0. 一句话总判与三条红线

**单源链**：`journal（唯一事实） → 投影 fold（唯一读模型） → observable 流（唯一推送） → UI（零自维护状态，只渲染）`。

三条红线，违反任何一条即设计作废：

1. **监控只读**。监控后端不发命令、不持钥匙、不写 journal。Pause/Abort/换锁/放行等管控动作走控制面独立 API 与权限，监控页至多放跳转链接。理由：监控是观察者，一旦能写，投影与命令路径耦合，验锁矩阵（Manager 预检 / Host 终验）会被旁路。
2. **核心监控零业务词**。只露 `itemId`、计数、金额守恒数、摘要与不透明引用（`GroupKey`、SliceRef 摘要）。recipe、SFTP 文件名、用户账号等业务字段归业务扩展面，由业务自己的读模型拼，核心投影不存、不转。
3. **探针回放与活投影永不混标**。数据源模式（`REPLAY` / `LIVE`）是页面级一等状态，顶栏常驻显示；回放数据不得以任何样式冒充实时。投影滞后（lag）超阈值时页面降级为「滞后」态并显示最后序号，不假装新鲜。

---

## 1. 投影模型

### 1.1 事件信封：投影消费的唯一输入形状

投影不直读各聚合的内部事件类，消费统一信封。信封在 persistence 层由 journal 事件适配生成，core 不感知投影。

```scala
final case class ProjectionEnvelope(
  globalSeq: Long,            // 全局单调序号，投影排序与补拉的唯一坐标
  aggregateId: String,        // workOrderId / lotId / areaId / equipmentId（强类型 Id 的字符串形）
  aggregateKind: AggregateKind, // WorkOrder | Lot | EquipmentManager | EquipmentHost | ControlPlane
  aggregateVersion: Long,     // 该聚合内事件版本，查跳号/重复
  eventType: String,          // 稳定事件名，如 LotHeld / MaterialDeparted（版本化，见 1.3）
  occurredAtMillis: Long,     // 事实发生时刻（设备/EAP 上报时刻优先于落账时刻时两者都带）
  recordedAtMillis: Long,
  causationId: Option[String],// 命令/上游事件 id，串因果链供时间线下钻
  correlationId: String,      // 通常 = workOrderId，跨聚合串同一工单
  payload: ProjectionPayload  // 只含投影所需字段的裁剪载荷，非聚合全事件
)
```

要点：

- `globalSeq` 由投影侧的事件源适配器赋号（journal 全局 offset 或独立序号表），**不要求**写入侧协调。写入侧只保证单聚合内 `aggregateVersion` 单调。
- `payload` 是裁剪过的：投影需要什么字段，事件就带什么；禁止把 `In` 全量、名单明细塞进投影流（A+ 纪律在读侧同样成立：明细在数据面，投影只记计数/金额/SliceRef 摘要）。
- FDC / `ProgressReport` 高频监控流**不进 journal、不进本信封**（基线已定：原始 FDC 不进 journal）。它走 §1.7 独立采样通道，投影只收其聚合结果（如最近心跳时刻、异常计数）。

### 1.2 折叠（fold）组织：一个投影进程，四张读表

投影按四模块分四张读表，与监控四视图一一对应；同一信封可同时更新多张表（如 `MaterialDeparted` 更新设备区表与工单守恒表），但每张表的 fold 函数是纯函数 `(State, Envelope) => State`，可重放、可单测、可变异。

| 读表 | 主键 | 折叠来源（示例事件） | 回答的问题 |
|---|---|---|---|
| `WorkOrderView` | workOrderId | 激活、Feeder 扫描/背压、Lot 创建/终态、CONWIP 配置 | 工单在哪、守恒三数、CONWIP 用了多少、为什么停扫 |
| `LotView` | lotId（originalLotId） | 路线推进、判定、Hold 增删、拆合、HistorySummary 更新 | 这批货在哪一步、被什么卡住、历史摘要 |
| `ControlPlaneView` | scope（system/workOrder/lot/area） | 换锁三级屏障、令牌签发、验锁拒绝 | 锁换到哪一步、谁的钥匙过期、拒绝原因 |
| `EquipmentAreaView` | areaId / equipmentId | 注册扣额、回拉、Gate-1/2 结果、三时刻、占用分段 | 区里多少货、哪台设备什么态、容量为何没释放 |

另有两张横切表：

- `TimelineView`：按 correlationId 索引的事件时间线（只存信封摘要：seq、时刻、类型、一行人话、attribution），供下钻与审计；保留期独立配置，可比读表短。
- `InvariantViolationView`：不变量违例记录（§1.5），违例即停在该序号标红，不跳过、不自愈。

### 1.3 事件版本与演化

- `eventType` 带版本后缀的注册表（如 `LotHeld.v1`）；投影 fold 对未知类型**fail-closed 停机报警**，不静默跳过——跳过等于读模型悄悄说谎。
- 载荷只增字段不改义；改义即新版本，旧 fold 保留至 journal 保留期外。
- 重放（rebuild）从 journal 起点或快照重折，结果须与增量折叠逐表相等，纳入验收探针（§5）。

### 1.4 序号、补拉与快照：lastSeenSeq 协议

客户端（监控页）与后端之间只有两种同步方式，语义钉死：

1. **增量补拉**：客户端报 `lastSeenSeq`，后端推 `(lastSeenSeq, currentSeq]` 的信封摘要增量（已折叠的视图增量 patch，而非原始事件，见 §3.2）。序号连续性由后端保证；发现缺口（保留期外）返回 `SNAPSHOT_REQUIRED`。
2. **快照 + 增量**：后端返回某 `snapshotSeq` 时刻四张读表的全量（分页/按工单过滤），客户端以 `snapshotSeq` 为新 `lastSeenSeq` 继续增量。

投影自身对 journal 同理：记录 `projectedSeq`（已折叠到的全局序号）与每聚合 `aggregateVersion` 水位；重启从水位续折，重复投递靠 `(aggregateId, aggregateVersion)` 幂等去重，跳号则停机报警（说明事件源丢了，宁停勿错）。

滞后度量一等公民：`lag = journalHeadSeq - projectedSeq` 与 `lagMillis`（最新事件 recordedAt 与投影处理时刻差），进顶栏与健康接口。监控页显示的每个数字都应能回答「这是 seq=N 时刻的真相」。

### 1.5 不变量校验：投影是第二道防线，不是装饰

fold 每步后校验，违例写入 `InvariantViolationView` 并**停在该序号**（后续事件不再折叠，页面标红显示违例序号与期望/实际），等人工裁决。校验清单（承接基线 §9.2 第 ③ 条并按新模型扩充）：

| # | 不变量 | 来源 |
|---|---|---|
| I-1 | 工单守恒：`total == scanned + unscanned`；`scanned == dispatched + businessRejected`；`dispatched == completed + failed + uncertain + inFlight` | §3.2 统一守恒式 |
| I-2 | CONWIP：`activeWipItems = inFlight + uncertainHeld <= maxInFlightItems`（字节维同理）；Held 占额 | §3.2 |
| I-3 | 区占用：`区已扣额 == 设备内占用 + 队列中已扣额`；释放只发生在 `PostConditioningCompleted` 或 `MaterialDeparted(needsPostConditioning=false)` 之后 | §6.1/§6.2 |
| I-4 | PB 行和：同一 ProcessBatch 的 EquipmentAreaBatch 件数和 == PB 件数；跨工单合批不改 lotId | §2.1/GroupingPolicy |
| I-5 | 代际单调：每 scope 权威代际只增不减；等值幂等；命令通道出现 `gen > authGen` 必须已有 `TOKEN_FUTURE_GENERATION` 拒绝记录（GEN/TOK 通道隔离的读侧见证） | §5.3/§5.4 |
| I-6 | Multi-Hold：`isRunnable == !awaitingToken && activeHolds.isEmpty`；ReleaseHold 只删对应 HoldId | §3.3 |
| I-7 | 判定点：直通步 outcome 类别必为 `DefaultPassThrough` 或 `Uncertain`；判定点超时必产生 Held，无「超时默认成功」记录 | §4.2 |
| I-8 | 三时刻顺序：`ProcessingCompleted <= MaterialDeparted <= PostConditioningCompleted`；`taskRunEpoch` 在 MaterialDeparted 后不再出现新报告 | §6.2 |
| I-9 | 激活幂等：同 activationKey 异参必有带码拒绝；终态工单无复活事件 | §3.1 |

注意分工：这些校验**不替代**写入侧门禁。写入侧 fail-closed 是第一道；投影校验抓的是「写进去了但账对不上」的漂移与 bug，价值在独立复算。

### 1.6 CONWIP / Multi-Hold / 判定点 / 双通道在投影中的呈现数据

- **CONWIP**：`WorkOrderView` 带 `maxInFlightItems/maxInFlightBytes`（配置出处标注：产线配置 / 在途预算，零写死）、`activeWipItems` 分解为 `inFlight + uncertainHeld` 两段、当前是否因 CONWIP 停扫（`feederBlockedBy: Conwip | FirstAreaFull | None`）、最近一次停扫/恢复扫时刻。停扫原因必须可区分：CONWIP 满与首跳区满是两种完全不同的运维含义。
- **Multi-Hold**：`LotView.activeHolds` 全量列表（HoldId、reasonCode、JudgeAttribution 三元组、createdAt、来源通道 A/B），`futureHolds` 契约预留位（Phase 1 只展示已注册规则，不展示触发引擎状态，因为引擎未实现——页面须标注「契约预留」而非空白假装没有）。
- **判定点**：路线视图每节点带 `isDecisionPoint`、`reversible`；判定点节点展示最近判定（类别、attribution、耗时、是否超时进 Held），直通节点展示 `DefaultPassThrough` 计数。两者视觉上必须一眼可分（判定点是「有人/有规则在这里做过决定」，直通是「没人看过」）。
- **双通道**：时间线事件标注通道（A 步边界同步 / B 异步判定）；异步事件（ApplyHold/ReleaseHold/ApplyDisposition）与物理事件（TerminalReport 等）分泳道呈现，后到判定标注「新证据，未改已执行路线」。Containment 契约位同 FutureHold：展示履历锚点齐备性（equipmentId/areaId/eabId/enteredAt/departedAt 是否齐），不假装追回引擎存在。

### 1.7 FDC 独立采样通道

`ProgressReport` 类高频数据：设备侧采样 → 独立时序存储（非 journal）→ 监控页按设备拉最近窗口曲线。投影只收其低频聚合（心跳、异常计数、最近上报时刻）用于「设备还活着吗」判断。心跳失联转不确定是写入侧行为（Wave 2a1），投影只呈现结果与失联时长。

### 1.8 投影部署形态（提案）

- 独立进程/服务 `monarch-readside`（命名待 Barry 定），与 persistence 同仓不同 artifact；只依赖 journal 读接口与 core 的 Id/枚举类型，不依赖聚合内部类。
- 读表存储：先单机嵌入式（SQLite/文件快照）跑通双场景，再议分布式；读表是可重建的，存储选型不承载真相，选错可换。
- 多工单/多产线过滤在读表层做（correlationId 索引），不为每个工单起一个投影进程。

---

## 2. 监控网页模型（四模块视图）

承接现有 Space 瘦身版的信息架构：**异常优先、默认紧凑、选中才展开、三栏同一投影**。四模块不是四个页面，是同一屏的四个面，跨栏靠同一 id 高亮联动。

### 2.0 顶栏（常驻）

数据源模式（REPLAY/LIVE）· 投影序号 `projectedSeq` · lag · 不变量状态（绿/红+违例序号）· 守恒一行（total/scanned/completed/failed/uncertain/inFlight）· 异常徽标计数（Held、AwaitingToken、验锁拒绝、Gate-2 Dangerous、容量未释放超时、心跳失联）。

### 2.1 左栏：工单管理

- 工单列表：状态（Running/Held/AwaitingToken/终态/墓碑）、激活时刻、守恒三数、CONWIP 占用条（inFlight 段 + uncertainHeld 段分色，刻度为上限，标注配置出处）。
- Feeder 状态：游标位置、scanned/unscanned、停扫原因（CONWIP/首跳满/无）、NotAccepted 与 BusinessRejected 分开计数（背压不是拒绝，页面上绝不合并）。
- Lot 列表（选中工单展开）：lotId、当前节点集（activeTokens 多值，Fork 时多行）、件数/金额、Hold 徽标数、awaitingToken 标记；item 明细默认折叠且只露 itemId+计数+摘要。

### 2.2 中栏：工艺路线 + 控制面（选中 Lot 展开）

- 路线图：节点按 isDecisionPoint 分样式（判定点实心、直通空心），不可逆节点加标记；当前 activeTokens 所在节点高亮，Fork/Join 结构可见；每节点 HistorySummary 分格（次数、最近类别、成败不确定累计、首入/最近出）。
- 判定记录：通道 A/B 分泳道，attribution 三元组全显（judgeId/ruleVersion/reasonCode），超时进 Held 的判定单独标红。
- Multi-Hold 面板：activeHolds 逐条列（清除一个不等于放行，页面文案明示还剩几个）；FutureHold 契约预留区标注未实现引擎。
- 控制面：四层代际当前值（system/workOrder/lot/area）、换锁屏障进度（RotationInitiated → 各区 Ack → RotationCommitted，卡在哪区一眼可见）、最近验锁拒绝（码、通道 GEN/TOK、代际对比）、令牌签发记录（只显 scope/代际/有效期/issuer 元数据，**永不显私钥与完整令牌**）。

### 2.3 右栏：设备区管理

- 设备区紧凑行：区名、容量占用（已扣额/上限）、队列深度、区内设备数与异常数；只看异常开关；点开逐台 equipment。
- 设备行：执行态（10 态）与物理占用段（4 段）**双徽标并列**（双正交状态机在页面上也不许合并成一个状态词）；当前 EAB、件数、taskRunEpoch、三时刻进度（ProcessingCompleted/MaterialDeparted/PostConditioningCompleted 各自时刻或「未到」）、needsPostConditioning 标记。
- Gate 记录：Gate-1 拒绝（扣额前，零占用）、Gate-2 失败三路分色（Retryable 改派保额 / Harmless 释额回边 / Dangerous 查证中），容量账动作随行标注。
- FeedbackAck Outbox：待确认数、最老未确认时长；文案明示「不阻塞设备与下一批」，防运维误读为卡单。

### 2.4 时间线下钻（选中任意实体）

按 correlationId/aggregateId 拉 TimelineView：物理事件、判定事件、管控事件三泳道，causationId 连线；每行 seq、时刻、类型、人话摘要、attribution（如有）。这是「这批货到底经历了什么」的唯一入口，替代翻 journal。

### 2.5 页面状态纪律

- UI 零自维护业务状态：所有数字来自投影 DTO + 增量 patch；本地只存选中 id、展开/折叠、过滤条件。
- 断线重连走 lastSeenSeq 补拉；补拉失败退快照；两者都失败显示「数据停在 seq=N」而非空白或假活。
- 回放模式复用同一 DTO 与同一渲染路径，只换数据源并常驻标注；探针场景与活数据同形，是原型向真投影迁移的验收方式。

---

## 3. 后端 observable API（提案）

### 3.1 形态选择

**REST 快照 + SSE 增量**为默认提案：监控是单向推送，SSE 足够且断线重连语义（Last-Event-ID）与 lastSeenSeq 天然对齐；WebSocket 只在将来需要双向（如页面内断点放行——单步/断点尚未拍板）时再议，且届时管控通道与监控通道必须分开鉴权。Akka Streams / Pekko Streams 的 Source 即 observable 的服务端实现，背压到连接层：慢客户端丢增量、退快照，不拖投影。

### 3.2 接口清单（只读）

| 接口 | 语义 |
|---|---|
| `GET /monitor/health` | projectedSeq、journalHeadSeq、lag、lagMillis、不变量状态、数据源模式 |
| `GET /monitor/snapshot?workOrderId=&seq=` | 四读表全量（可按工单过滤），返回 snapshotSeq |
| `GET /monitor/stream?lastSeenSeq=`（SSE） | 视图增量 patch 流；事件 id = globalSeq；缺口时发 `snapshot-required` 事件后断开 |
| `GET /monitor/work-orders/{id}` | 单工单视图 + Lot 列表分页 |
| `GET /monitor/lots/{id}` | Lot 视图 + activeHolds + HistorySummary + 路线位置 |
| `GET /monitor/areas/{id}` | 区视图 + 设备列表 + Gate 记录分页 |
| `GET /monitor/control-plane?scope=` | 代际账、屏障进度、验锁拒绝分页 |
| `GET /monitor/timeline?correlationId=&aggregateId=&fromSeq=&limit=` | 时间线分页下钻 |
| `GET /monitor/violations` | 不变量违例列表（序号、规则号、期望/实际） |
| `GET /monitor/equipment/{id}/progress?window=` | FDC 采样窗口（独立通道，非投影） |

增量 patch 形状：`{seq, table, key, op: upsert|delete, view: {...全量行...}}`。推全量行而非字段 diff：行大小被 A+ 纪律封顶，全量行让客户端 fold 退化为覆盖写，零合并 bug；带宽问题出现时再议 diff。

### 3.3 鉴权与边界

- 只读令牌与管控令牌分离；监控 API 无任何写方法（路由层即不存在，不是权限拦）。
- 业务字段拼装在业务扩展面后端做：核心监控 API 返回不透明引用，业务面按引用补业务名；核心后端不查业务库。
- 限流与分页上限写死在 API 层（防监控页把投影打挂）；timeline 查询必须带 correlationId 或 aggregateId，禁止全表扫。

### 3.4 与写入侧的唯一耦合点

投影只依赖 journal 事件的稳定名与裁剪载荷（§1.1/1.3）。这意味着 Wave 2a1/2a2/2b 落事件时，**事件名与履历锚点字段一旦定版即成投影契约**——这正是基线要求 journal 事件强制带设备履历锚点的原因：投影推迟，但锚点不能推迟，否则将来 Containment 与时间线无米下锅。本文建议把「事件名注册表 + 锚点字段清单」作为 Wave 2a1 的附带交付物评审（只评审清单，不实现投影）。

---

## 4. 分期提案（排期权在 Barry）

| 期 | 内容 | 前置 |
|---|---|---|
| P0（随 Wave 2a1 附带） | 事件名注册表 + 履历锚点清单评审；原型 DTO 向本文形状对齐 | 无（只评审，不实现） |
| P1 | 投影进程骨架：信封适配、四读表 fold、不变量 I-1..I-9、snapshot/stream API、健康接口 | Wave 2b 双场景事件齐备 |
| P2 | 监控页接活投影（替换回放数据源）、时间线下钻、FDC 采样通道 | P1 + Wave 3 E2E |
| P3 | FutureHold 触发引擎、Containment 追回（靠履历锚点 + 投影 genealogy） | P2 + 单独拍板 |

明确不做：投影参与写入决策、监控页发命令、核心投影存业务字段、FDC 进 journal。

---

## 5. 验收探针（实现时用，本文先定形状）

正例主干道：银行 6 区与 Fab 刻蚀各跑一遍真 E2E，监控页数字与 journal 独立复算逐项相等；断线 60 秒重连靠 lastSeenSeq 补齐无缺口；投影进程杀掉重启从水位续折，读表与杀前相等；全量重放与增量折叠逐表相等。

负例：注入守恒破坏事件 → 投影停在该序号标红、后续不折；未知 eventType → 停机报警不跳过；aggregateVersion 跳号 → 停机；慢客户端 → 退快照不拖投影；回放数据以 LIVE 模式打开 → 页面拒绝并明示。

---

## 6. 待 Barry 拍板（不阻塞 Wave 1.5）

1. 投影进程命名与归属（`monarch-readside` 独立 artifact，还是 persistence 内模块）。
2. SSE 是否够用，还是直接 WebSocket（与单步/断点是否进 Monarch 联动，未拍）。
3. 读表存储选型与 TimelineView 保留期。
4. P0 事件名注册表是否随 Wave 2a1 一并评审。
5. 监控页与现有 Space 的关系：原地接活投影，还是新页替换（原型数据形状对齐成本）。
