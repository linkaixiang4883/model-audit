# model-audit

Hermes Agent 插件：逐次记录「请求 alias → 上游实际返回的 model / 路由端点」，在桌面端 rail「模型对账」页（`/model-audit`）做模型对账，检测上游掉包、降级与换路由；附分组统计、性能统计（24 小时 / 7 天 / 30 天窗口，含平均 tok/s）与认可管理。桌面 **Settings ▸ Plugins → 模型对账** 提供设置页（保留天数 + 立即清理）。仪表盘页面自 0.8.0 下线，只保留后端 API。

## 安装

```bash
hermes plugins install linkaixiang4883/model-audit --enable
```

- 要求 Hermes `>=0.21.6`。
- 新启用时后端 API 可热挂载；改了已挂载的 `plugin_api.py` / `manifest.api` 才需重启承载后端 API 的进程（桌面端 App / 网关）。agent 半仍要新的承载进程。桌面 rail 页改动重载桌面插件即可。
- 从本地源码安装：`hermes plugins install "file://C:/path/to/model-audit" --enable`（Windows 上 `file://` 必须两斜杠）。

## 文档

- [AGENT-INSTALL.md](AGENT-INSTALL.md)：完整安装与验收步骤
- [CHANGELOG.md](CHANGELOG.md)：版本变更

## 边界

只记录调用元数据（模型 / 端点 / token / 耗时 / 会话 id），不写 prompt 与回复正文；状态数据落在 `$HERMES_HOME/plugin-data/model-audit/`，不写插件目录。
