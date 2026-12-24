# Nexus 手机完整桌面桥接（dsh-mobile-nexus）

本插件是 **Nexus/天枢 iPhone App** 的 DSH 侧配套包，不替代、不 fork `dsh-mobile`：

- **完整桌面前端入口**：`GET /nexus-app` 302 到 `/?frontend=stock`。这是 dsh-mobile 网关原样返回的上游 DSH 桌面页面，所有插件、插件市场、设置、面板、新对话都在，不经过手机专用布局改写或模块裁剪。
- **客户端桥接模块**：DSH 页面加载后自动运行（桌面浏览器无副作用）。只在检测到 Nexus 原生 `WKScriptMessageHandler`（`nexusDsh`）或 UA 含 `NexusDSH` 时启用：
  - 把 dsh-mobile 专用移动页自动换成 `/?frontend=stock`；
  - 给 App 设置桌面宽度视口（默认 1280 CSS px，可缩放，可用 `?nexusWidth=1024` 或 App 在文档启动前设置 `window.__NEXUS_DSH_VIEWPORT__` 覆盖）；
  - 暴露原生桥 `window.NexusDsh`，并兼容 dsh-mobile 的 `window.__DSH_MOBILE_NATIVE__` / `window.dshMobileNative`（实际上报给 `nexusDsh` 消息处理器）；
  - 拦截 `blob:`/`data:` 的 `<a download>`，通过 `files.save.begin/append/finish/cancel` 原生协议保存文件。
- **只读元数据**：`GET /api/nexus-dsh/capabilities` 与 `GET /api/nexus-dsh/instance` 返回前端入口、桥协议、实例 ID、移动插件版本、当前远程通道（不返回任何令牌、配对码、设备记录）。所有路由走 DSH 正常认证；未配对时由 dsh-mobile 网关拦截。

## 依赖

- DeepSeek Harness（已在 Desktop `0.3.0-rc.4` 上测试）
- `dsh-mobile`（已装 `0.9.18` 实测；`0.9.19` 上游源码确认 `?frontend=stock` 行为一致）

## 安装

1. 在 DSH Desktop 打开 **插件 → 添加插件**，选择本目录（本地目录安装）。
2. 重新启动 DSH（或重新组合 profile），Host 路由与客户端模块生效。
3. `dsh-mobile` 的配对与远程通道保持原样；Nexus App 连接 `https://<origin>/?frontend=stock`。

## 原生桥协议

JS → App（`window.webkit.messageHandlers.nexusDsh.postMessage(对象)`）：

```json
{ "version": 1, "requestId": "…", "action": "files.save.begin", "input": { "name": "a.pdf", "mime": "application/pdf", "bytes": 1234 } }
{ "version": 1, "event": "request.cancel", "requestId": "…" }
```

App → JS（`evaluateJavaScript`）：

```js
window.__nexusDshReceive({ version: 1, requestId: "…", ok: true, value: { id: "save-1" } })
window.__nexusDshReceive({ version: 1, requestId: "…", ok: false, code: "cancelled", message: "…" })
```

App 应在文档启动前注入能力列表：

```js
window.__NEXUS_DSH_NATIVE_CAPABILITIES__ = ["files.save", "files.pick", "camera.capture", "files.share", "share", "clipboard.read", "clipboard.write", "notification.notify", "notification.background.get", "notification.background.set"]
```

仅实现实际支持的动作；未声明的动作不会被页面调用。

## 安全与边界

- 不修改 `dsh-mobile` 包和 `~/.dsh/mobile-access` 状态文件；只读这些文件生成元数据。
- 不降低认证/CSRF/TLS/证书校验。
- 只接受来自已登记实例 Origin 主 frame 的 `nexusDsh` 消息（App 侧必须校验）。
- 配对链接、配对码、deviceToken 等绝不写入日志或插件接口。
