# model-audit

Hermes Agent 插件。**本目录就是插件根**；本文件位于该仓库的 git 根，Hermes 会在本仓库任意子目录作为 cwd 时自动把它（以及路径上的嵌套 `AGENTS.md`）拼进系统提示词。其他 agent 也可读取本文件。

## Layout

`__init__.py`（agent 半 / 采集钩子）· `model_audit_core.py`（schema/查询）· `dashboard/`（页面 + `plugin_api.py`）· `desktop/plugin.js`（rail 对账页）· `tests/`（含 `desktop_smoke.mjs`）。

## Commands

```bash
VENV="${HERMES_HOME}/hermes-agent/venv/Scripts/python.exe"   # macOS/Linux: .../venv/bin/python
PYTHONPATH= "$VENV" tests/test_audit_core.py
PYTHONPATH="$HERMES_HOME/hermes-agent" "$VENV" tests/test_agent_half.py
PYTHONPATH= "$VENV" tests/test_plugin_api.py
node tests/smoke.mjs dashboard/dist/index.js
node tests/desktop_smoke.mjs desktop/plugin.js
hermes plugins validate .
```

## 实现要点

- 采集是 fail-open：符号缺失/异常只降级为 `no_signal`，绝不能崩主循环。
- 只记调用元数据，不写 prompt/回复正文；库在 `$HERMES_HOME/plugin-data/model-audit/`。
- 改 `plugin_api.py` 需要重启承载 dashboard 的进程；桌面半是统一包的 opt-in 部分。
- `test_agent_half.py` 需要 `PYTHONPATH="$HERMES_HOME/hermes-agent"`；其余 Python 测试用 `PYTHONPATH=` 清空。

## Rules

- 不修改 Hermes 源码；插件能力只走公开插件面。
- 不读取、不打印、不提交任何密钥；key 由用户写入 `$HERMES_HOME/.env`，模型 provider 走框架凭据。
- 状态只写 `$HERMES_HOME/plugin-data/model-audit/`（或文档写明的缓存目录），不写本仓库。
- 改代码/文档后跑对应测试与 `hermes plugins validate .`；改插件文件后重算 `AGENT-INSTALL.md` 附录 A 哈希。
- **发版红线（2026-12-09）**：任何 `version` bump、`main` 更新、`git push`、公开发布前，必须先听到用户说「走git流程发版」；「开整」「重启好了」「改页面 / 加图表 / 修 bug」都不是授权。未批准只改 `dev` / 工作区并跑测试。
- `CHANGELOG.md` 的 `## [Unreleased]` 记录改动；版本号只在发布时统一 bump。
- 全仓 LF；不提交 `__pycache__/`、`data/`、`.venv/`。

