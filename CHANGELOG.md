# Changelog — model-audit

本文件记录该插件的所有重要变更。格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)；**版本真源是 `plugin.yaml` 的 `version`**，本文件与它同步。
小节标题保持英文（Added / Changed / Fixed / Removed / Security），条目用中文。

## [0.10.0] - 2026-12-23

### Added

- 性能聚合新增**平均吞吐 tok/s**：`GET /perf` 每组 `tok_s` 增加 `e2e_avg` / `gen_avg` / `samples`，响应顶层新增窗口整体 `tok_s`，`current` 每项也带 `tok_s`；平均值用加权口径（`e2e_avg = Σoutput_tokens/Σduration`，对齐 Hermes 状态栏 `tokens_per_s`；`gen_avg = Σoutput_tokens/Σ(duration−ttfb)`），只用 `output_tokens ≥ 10` 的样本。桌面 rail 页：概览新增「平均 tok/s」卡（显示生成阶段 tok/s 与样本数），「当前模型性能」表新增「平均 tok/s」列。

## [0.9.0] - 2026-12-21

### Added

- 接入桌面 **Settings ▸ Plugins** 统一设置页：`desktop/plugin.js` 注册 `ctx.registerSettingsPage({ id: 'settings', title: '模型对账', … })`，页面提供保留天数（读 `GET /settings`、写 `PUT /settings`，1–3650 校验）与「立即清理」（两步确认后 `POST /maintenance/prune`，显示删除条数）；全部走已有 REST，无新后端契约/状态文件；旧宿主（无 `registerSettingsPage`）自动跳过。

## [0.8.0] - 2026-12-18

### Added

- 窗口维度新增 **24 小时**：桌面 rail 页的窗口切换从「7 天 / 30 天」扩展为「24 小时 / 7 天 / 30 天」；`GET /summary` 新增 `hours` 参数（1–720，与 `/perf` 一致；给 `hours` 时按小时窗口裁剪、`days` 回显 `null`，`core.summarize` 同步支持 `hours=`）。

### Changed

- **仪表盘页面下线**：删除 web 仪表盘的四视图页面（`dashboard/dist/index.js` 换成 inert 空包）、`dashboard/manifest.json` 的 tab 设为 `hidden`；模型对账只在桌面端 rail 页 `/model-audit`（`desktop/plugin.js`）。后端 REST API（`dashboard/plugin_api.py` + manifest 的 `api`）保留——桌面页与只读探针仍靠它挂载；`tests/smoke.mjs`（仪表盘页 UI 测试）随之删除。

## [0.7.4] - 2026-12-13

### Fixed

- 文档：AGENTS 新增「架构、接口与排障」节收纳主仓下沉的采集与状态分层语义，并补并发边界行。

- 文档：AGENTS 补文档地图与技能指针，并注明 `MODEL_AUDIT_DB` 探针覆盖变量。

## [0.7.3] - 2026-12-09

### Changed

- 说明书：Hermes 验证基线更新到 v1.0.0（`meta.patch_ok=1`、`calls` 持续增长；v0.23.1 历史记录保留）。

### Fixed

- `dashboard/manifest.json` 的版本对齐已发布的 `plugin.yaml` 0.7.2（原仍写 0.7.0）。

## [0.7.2] - 2026-12-09

### Fixed

- 0.7.1 的「时间对照」横向条形改为**竖向分组柱状图**：每个 provider·model 一组，p50 / p95 两根柱，纵轴为秒数，横轴为模型；颜色与图例保持深色 p50、浅色 p95。此前的横向条不符合预期。

### Changed

- `tests/desktop_smoke.mjs` 改断言竖向柱状图（`柱状图` 文案、两组 provider/model、p50/p95）。

## [0.7.1] - 2026-12-09

### Added

- **桌面时间对照图**：在 rail「模型对账」页新增横向条形图，按 `perf.groups` 对比各 provider·model 的 **TTFT**（可切到 **总耗时**）**p50 / p95**；深色 p50、浅色 p95，按 p50 排序取前 8 组，图内显示调用次数与数值。数据只来自已有 `/perf&group=provider_model`，不新增后端契约。

### Changed

- `tests/desktop_smoke.mjs` 增加时间对照图断言（TTFT、总耗时切换、两组 p50 对比）。

## [0.7.0] - 2026-12-09

### Added

- **Desktop 对账页**：新增 `desktop/plugin.js`，注册 rail 页面 `/model-audit` + 侧栏「模型对账」+ ⌘K；展示调用总数、异常、无自证、HTTP 错误率、按 alias 汇总与当前模型性能。只消费已有 REST，不改 agent 半/仪表盘契约；桌面半按统一包规则为 opt-in。
- 新增 `tests/desktop_smoke.mjs`（注册 + 页面渲染）。

## [0.6.1] - 2026-11-30

### Changed

- **界面重排（可读性）**：汇总卡改为等宽指标块（状态色圆点）；对账表合并「会话 id / 标题 / profile」与「provider / 端点」，状态改彩色胶囊、耗时与 finish 分两行、表头吸顶；分组 / 性能 / 认可管理统一为同一套面板与表格样式；工具栏按「筛选 / 刷新」分组。
- **文档**：README 插件表、仪表盘 manifest 描述、AGENT-INSTALL 验收清单同步为新布局。

## [0.6.0] - 未发布

> 该版本号从未单独发布；内容随 [0.6.1] 一起发布（2026-11-30）。此条保留只为解释版本号跳号，不代表一次发布。


### Added

- **超载/错误率维度**：response hook 记录非 2xx（429/500/502/503/529）到新表 `http_errors`，`GET /perf` 新增 `errors` 块（总数 / 错误率 / 状态分布 / 按 provider），页面卡片显示「超载/错误 N 次（错误率 x%）」。
- 说明：`post_api_request` 只在成功响应后触发，失败/重试调用不会进 `calls`；因此错误只能从 response hook 采集。
- 旧库升级：`ensure_db` 现在会在两个早退分支都校验 `http_errors`，缺失时补建（避免老库永远不建表、错误采集静默失败）。

## [0.5.0] - 未发布

> 该版本号从未单独发布；内容随 [0.6.1] 一起发布（2026-11-30）。此条保留只为解释版本号跳号，不代表一次发布。


### Added

- **性能视图**：按 provider / provider+model / 端点（base_url）/ profile 聚合首字时间（TTFT）、总时长、输出吞吐（tok/s）、慢调用率与 finish_reason 分布；每个 provider 展示「最近一次请求 alias」的 P50/P95（含该 alias 占 provider 调用比例，`n<20` 的 P95 显示 —）。
- **`GET /perf`**：只读聚合接口（`days`/`hours`/`group`/`profile`），60s 缓存；不依赖模型自证，`no_signal` 行也计入。

### Changed
- 说明书：诊断文件改指实际落点 `$HERMES_HOME/plugin-data/model-audit/capture-debug.jsonl`（0.4.0 起随库移出插件树）。
- 说明书：状态图例与顶部汇总卡补齐 `body_mismatch`（⚠️ 体证不同）/ `body_only`（○ 仅体证），与页面的 8 种展示态对齐。
- 代码注释：文件头把 opencode-go 的自证头写成「2026-10-19 起已撤回」的现状。

### Fixed
- 说明书：修正「外部依赖 = 无需 git/联网」「别删 data/ 数据目录」「doctor 会报 WinError 32」三处与 0.4.x 实际行为矛盾的表述。

### Removed
- 清理无任何引用的 `SCHEMA_VERSION` 常量（schema 版本由迁移链与 meta 表记录）。

### Added
- 新增本 `CHANGELOG.md`。

## [0.4.2] - 2026-11-11

### Added
- `opencode-go` 纳入「结构性无自证」：厂商自 2026-10-19 起撤掉 `x-opencode-upstream-model-id` / `x-opencode-endpoint-id`，此类行判「◌ 无自证」，不再混进「○ 仅体证」。

### Changed
- 兼容 Hermes 0.23.1：加载 / 单测 / `hermes plugins doctor` / 采集链路复核通过（`requires_hermes` 仍为 `>=0.21.6`）。
- 建库/迁移加进程内锁；并发补 `provider` 列时把 `duplicate column` 当幂等处理。

### Fixed
- 按实测重算说明书附录 A 的字节数与 sha256（`test_audit_core.py` 用例数同步更新）。

## [0.4.1] - 2026-10-17

### Added
- 本仓库首次收录（快照版本 0.4.1）。

### Fixed
- 修正说明书里写错的包版本号并重算哈希。

## [0.4.0] - 日期不详

### Changed
- 对账库移出插件树：`<插件根>/data/model_audit.db` → `$HERMES_HOME/plugin-data/model-audit/model_audit.db`。
- Windows 上 `hermes plugins doctor` 的 `WinError 32`（库在插件树内被自己打开）随之消失。

### Added
- 升级时由 agent 半用 SQLite `backup()` 接收老库、把老文件改名 `*.migrated` 退场，并加两道安全闸。

## [0.3.0] - 日期不详

### Changed
- 仪表盘后端半改为纯客户端：只读探测 `schema_ready`，不建库、不改 schema。
- 库未就绪时读接口返回 200 + 空结果 + `initialized: false`，写接口 503。

## [0.2.x] - 日期不详

### Fixed
- 库未建时读接口返回 500 的问题（0.3.0 起修复）。
