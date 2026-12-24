# Monarch 监控网页端需求（2026-12-23）

> 依据：monarch-monitor-projection-backend-design-2026-12-23.md 与 0.4 基线。投影层推迟，本文为前端需求与设计输入，不实现后端。

## 1. 页面结构
单屏三栏加顶栏加时间线下钻。异常优先、默认紧凑、选中展开、跨栏同 id 高亮。
- 顶栏常驻：REPLAY/LIVE 模式、projectedSeq、lag、不变量绿红、守恒一行、异常徽标（Held/AwaitingToken/验锁拒绝/Gate-2 Dangerous/容量未释放/心跳失联）
- 左栏工单：状态、守恒三数、CONWIP 分色占用条（inFlight+uncertainHeld）、Feeder 停扫原因、Lot 列表
- 中栏路线+控制面：判定点实心/直通空心、不可逆标记、activeTokens 高亮、HistorySummary 分格、Multi-Hold 逐条、四层代际、换锁屏障进度
- 右栏设备区：12 区紧凑行、只看异常、设备执行态与占用段双徽标、Gate-1/2 三路分色、FeedbackAck Outbox
- 时间线：物理/判定/管控三泳道，causation 连线

## 2. 四模块视图
工单管理、工艺路线管理、控制面、设备区管理，同屏四面非四页。

## 3. 数据契约
REST 快照 + SSE 增量，lastSeenSeq 补拉，patch 推全量行。接口见设计文档 §3.2 十个只读接口。UI 零自维护业务状态。

## 4. 交互
选中联动高亮、展开折叠、只看异常过滤、断线重连显示停在 seq=N、回放与活数据永不混标。监控只读不发命令，永不显私钥完整令牌，核心零业务词。

## 5. Google Stitch 设计 Prompt
```
Design a dense industrial monitoring dashboard web app, single screen, dark theme, for a batch-processing workflow engine called Monarch. Top bar: LIVE/REPLAY mode badge, projection sequence number, lag indicator, invariant status green/red, one-line conservation counters, anomaly badges. Three columns: left work orders with CONWIP capacity bars split in two colors, feeder status, lot list; center route graph with solid decision-point nodes and hollow pass-through nodes, multi-hold panel, four-layer generation counters and lock-rotation barrier progress; right equipment areas compact rows, devices with dual badges for execution state and occupancy phase, gate failure records color-coded. Bottom timeline drawer with three swimlanes. Exception-first, compact, click to expand, cross-column highlight by id. No business vocabulary, monospace numbers, high information density like a fab MES console.
```
