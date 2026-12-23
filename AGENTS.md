# model-audit

Hermes Agent 插件。**本目录就是插件根**；本文件位于该仓库的 git 根，Hermes 会在本仓库任意子目录作为 cwd 时自动把它（以及路径上的嵌套 `AGENTS.md`）拼进系统提示词。其他 agent 也可读取本文件。

## Layout

`__init__.py`（agent 半 / 采集钩子）· `model_audit_core.py`（schema/查询）· `dashboard/`（`plugin_api.py` + manifest 的 `api` 挂载；仪表盘页面 0.8.0 已下线，`dist/index.js` 是 inert 空包）· `desktop/plugin.js`（rail 对账页 + Settings ▸ Plugins 设置页）· `tests/`（含 `desktop_smoke.mjs`）。

## Commands

```bash
VENV="${HERMES_HOME}/hermes-agent/venv/Scripts/python.exe"   # macOS/Linux: .../venv/bin/python
PYTHONPATH= "$VENV" tests/test_audit_core.py
PYTHONPATH="$HERMES_HOME/hermes-agent" "$VENV" tests/test_agent_half.py
PYTHONPATH= "$VENV" tests/test_plugin_api.py
node tests/desktop_smoke.mjs desktop/plugin.js
hermes plugins validate .
```

## 实现要点

- 采集是 fail-open：符号缺失/异常只降级为 `no_signal`，绝不能崩主循环。
- 只记调用元数据，不写 prompt/回复正文；库在 `$HERMES_HOME/plugin-data/model-audit/`。
- 改 `plugin_api.py` 需要重启承载后端 API 的进程（桌面端 App / 网关）；桌面半是统一包的 opt-in 部分。仪表盘没有页面（0.8.0 下线），只留 REST API。
- `test_agent_half.py` 需要 `PYTHONPATH="$HERMES_HOME/hermes-agent"`；其余 Python 测试用 `PYTHONPATH=` 清空。
- 探针/测试覆盖：`MODEL_AUDIT_DB` 指定对账库路径（`model_audit_core.py` 的 `db_path()` 读取），`MODEL_AUDIT_STATE_DB` 仅测试覆盖会话库路径。

## 文档与技能

- 文档地图：`README.md`（一句话说明 + 安装）· `AGENT-INSTALL.md`（前置核对 → 安装 → 验收 → 故障对照；附录 A 哈希以它为准）· `CHANGELOG.md`（版本变更；dev 期间只写 `## [Unreleased]`）。
- 先加载技能：`model-audit`（采集钩子 / 判定顺序 / 排「无信号」）+ `hermes-plugin-development`（三套体系边界与验收）。

## 架构、接口与排障

- **采集三段落点**：`register()` → `install_capture()` 包装 `agent.served_model.install_served_model_capture`（fail-open）；包装往 httpx 客户端追加 response hook，2xx 时按白名单取头（`x-litellm-model-id` / `x-opencode-*` / `x-trace-id` / `cf-ray` 等）按 `session_id` 存一次性槽位（最多 64 个，**懒解析当前 agent**——压缩换 agent、复用客户端也有效）；`post_api_request` → `_consume()` 一次性取槽 + ±5 秒时间窗 → `core.build_row()` → `core.insert_call()`。只写元数据（模型 / 端点 / token / 耗时 / 会话 id），**不写 prompt 与回复正文**。
- **状态分层**：库内 `status` 只有 `ok` / `mismatch` / `no_signal` 三个事实态；`approved` / `new_route` / `body_only` / `body_mismatch` / `no_attestation` 是查询期按「内置标准 → 认可表 → 体证层」算出的展示态，原始记录只增不改。`no_signal` 不等于异常。
- **库与诊断**：`$HERMES_HOME/plugin-data/model-audit/model_audit.db`（`shared_home()` 用进程级 home，保证 agent 半与后端半解析到同一处）；同目录诊断文件 `capture-debug.jsonl`（512 KB 上限，留最近 300 行）。
- **设置页**：桌面半向 Settings ▸ Plugins 注册「模型对账」（`ctx.registerSettingsPage`），调已有 `GET/PUT /settings` 与 `POST /maintenance/prune`（保留天数 1–3650；清理两步确认；旧宿主无该 API 自动跳过）——无新后端契约、无插件状态文件。
- **平均吞吐 tok/s**：`perf_summary` 每组 `tok_s` = `e2e_p50` / `gen_p50` / `e2e_avg` / `gen_avg` / `samples`（avg 是加权平均：`e2e_avg = Σout/Σdur`（对齐 Hermes 状态栏 `tokens_per_s`）、`gen_avg = Σout/Σ(dur−ttfb)`；样本 = `output_tokens ≥ 10` 且有 duration）；响应顶层 `tok_s` 是窗口整体，`current[]` 每项也带 `tok_s`；桌面 rail 页概览「平均 tok/s」卡与「当前模型性能」列消费它（`/perf` 60s 缓存）。
- **排「无信号」**：先只读查 `meta.patch_ok`（`1` = 钩子装上）、`calls` 行数是否在涨，再看 `capture-debug.jsonl` 的 `resp` / `hook` 行；压缩后整片无信号先查懒解析是否失效。
- **已知限制**：依赖内部符号 `agent.served_model.install_served_model_capture`，`validate` 会报 `⚠ private core imports`（警告不拦截，登记见主仓 §11.3），符号消失只降级为「无信号」；`BUILTIN_RULES` 是代码常量、UI 只读，增改要改代码并在发布时 bump；`opencode-go` / `commandcode` 结构性无自证（body 是别名回声），只标 `no_attestation`、只能记调用/用量/耗时；清理只有手动 `prune`（`retention_days` 仅作显示/清理参数），无自动清理。
- 判定顺序、认可规则、两层证据与接口参数见技能 `model-audit`，本节不抄第二份。

- **并发边界**：response hook 是 agent 线程同步回调，只写内存槽位 + 一行日志，绝不 await / 网络 / 长事务；`post_api_request` 同步单行 SQLite 插入（WAL + `busy_timeout=2000`），异常全吞 → 无信号；路由为 async、重查询走 `asyncio.to_thread`，每请求一条短连接（Windows 句柄）。

## Rules

通道锁定：所有改动（含有关联 issue 的）一律走本地开发流程（§3），不开 PR、不建 worktree；唯一例外站主当次明说开 PR。

- 不修改 Hermes 源码；插件能力只走公开插件面。
- 不读取、不打印、不提交任何密钥；key 由用户写入 `$HERMES_HOME/.env`，模型 provider 走框架凭据。
- 状态只写 `$HERMES_HOME/plugin-data/model-audit/`（或文档写明的缓存目录），不写本仓库。
- 改代码/文档后跑对应测试与 `hermes plugins validate .`；改插件文件后重算 `AGENT-INSTALL.md` 附录 A 哈希。
- **Git 流程铁律（本仓写死；与 `git-workflow` 技能示例冲突时以本条为准）**：稳定分支 `main`、开发分支 `dev`（**仅本地，永不 push**，远端永远只有 `main`）；日常改动只提交 `dev`，`dev` 领先 `main` 是未发版正常状态；**不开 PR、不用 worktree、不打任何 tag、不改名/删除分支**（技能示例里的 PR/annotated tag/push tag/`develop` 占位名对本仓一律不执行）。发版唯一触发是用户原话「走git流程发版」（「发版吧」不算，先请用户说口令）→ `merge --squash dev` 到 `main` 一个 release 提交（五处版本 + CHANGELOG 转正 + 哈希重算）→ `git diff dev --stat` 验空 → `dev reset --hard main` → 只推 `origin main` 并 `ls-remote` 对账。完整编号步骤见主仓 `hermes-plugins` 的 `AGENTS.md` §4.0 / §7.4；不要提议切换流程，不要把技能示例步骤抄成本仓规则。
- **发版红线（2026-12-09）**：任何 `version` bump、`main` 更新、`git push`、公开发布前，必须先听到用户说「走git流程发版」；「开整」「重启好了」「改页面 / 加图表 / 修 bug」都不是授权。未批准只改 `dev` / 工作区并跑测试。
- `CHANGELOG.md` 的 `## [Unreleased]` 记录改动；版本号只在发布时统一 bump。
- 全仓 LF；不提交 `__pycache__/`、`data/`、`.venv/`。

