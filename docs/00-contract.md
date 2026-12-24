# DSH 手机端 · A/B 线接口契约 v1

- 日期：2026-12-25（Asia/Shanghai）
- 归属：A 线（DSH 侧插件/桥接/远程接入）→ B 线（Nexus/天枢 iPhone App 的 DSH 界面）
- 基线：DSH Desktop **0.3.0-rc.4**；`dsh-mobile` 已装 **0.9.18**；上游 `saya-ch/dsh-mobile@c1d7ea3`（**0.9.19**，2026-12-24）已克隆到 `dsh-mobile-app/upstream/dsh-mobile`
- 配套文档：`docs/01-verification.md`（A 线验证证据）、`docs/02-github-delivery.md`（仓库/Release 与推送阻塞）、`docs/03-remote-access.md`（家里/云端接入）、`docs/90-user-actions.md`（每日用户操作清单）
- 工作原则（2026-12-25 01:28 用户升级指令）：**Nexus 的 DSH 界面 = 桌面 DSH 的完整前端（stock desktop frontend）**，不是 `dsh-mobile` 的手机专用布局，更不是只接会话/消息几条线的原生重写。所有按钮、插件市场、设置、面板、插件、新对话必须与桌面最新版一致；内容多时用横屏/缩放。`dsh-mobile` 只作为配对、会话、多实例、远程通道与安全网关，**不再使用它的 `?frontend=stock` 之外的移动布局**。

> 本文是 A 线给 B 线的实现契约。带 ✅ 的条目已由 A 线实测；带 ☐ 的条目需 B 线实现后联合验收。不要在任何日志、报告、代码仓库中写入配对链接、配对码、deviceToken、sessionToken、csrfToken、Cookie、CA 私钥。

---

## 1. 架构与分工

```
iPhone Nexus App（B 线）
  └─ DSH 页签：每个实例一个 WKWebView + 独立数据存储
       └─ https://<实例公网 Origin>/?frontend=stock   ← 完整桌面 DSH 前端（入口，唯一正式入口）
            ├─ DSH Web（桌面同一套 HTML/JS/模块/插件/插件市场/设置/面板）
            └─ dsh-mobile 网关（0.9.18/0.9.19）：配对/会话、LAN/远程通道、回环代理
                 └─ 回环代理 → DSH Host（家里 Mac 或云端服务器上的同一 DSH 实例）
A 线配套 DSH 插件 `dsh-mobile-nexus`（`dsh-mobile-app/dsh/`）
  ├─ 完整桌面前端入口：`/nexus-app` → 302 → `/?frontend=stock`；客户端模块把 Nexus 原生桥、桌面视口、下载拦截接入完整桌面 UI
  └─ 经已配对网关暴露 `/api/nexus-dsh/*` 能力元数据与实例信息（不改变 dsh-mobile 配对/认证）
```

- DSH 的会话、工作区、消息、工具、终端、文件、插件、设置、插件市场、审批、提问、目标、定时等能力全部由**同一个 DSH 桌面页面**提供，手机端不需要、也不应该另写一套数据接口。
- `/?frontend=stock` 由 dsh-mobile 网关原样返回上游 DSH 的 index.html（只加一个网关标记），**跳过移动启动改写和移动模块选择**；上游测试确认 stock 页面保留全部客户端模块（含第三方插件模块），因此桌面上的按钮/插件市场/设置/面板/新对话都在。桌面与手机是**同一份数据、同一条事件流**。
- 配对、登录、配对页仍由 dsh-mobile 网关提供；配对成功后配对页会跳到 `/`（手机专用布局），**App 必须在配对完成后主动加载 `/?frontend=stock`**（或 `/nexus-app`）。Nexus 客户端模块也会检测到专用移动页后自动替换到 `/?frontend=stock` 作为兜底。
- 手机视口：stock 页面的 viewport 是 `width=device-width`，在 iPhone 上会触发桌面自适应/挤压。A 线客户端模块对 Nexus（`WKScriptMessageHandler` 名为 `nexusDsh` 或 UA 含 `NexusDSH`）把 viewport 设为桌面宽度（默认 1280 CSS px，可用 `?nexusWidth=1024` 覆盖，允许双指缩放），因此桌面 UI 不被裁剪；内容多时用户横屏使用，必要时双指缩放。
- App 只负责：WebView 容器、配对入口、多实例存储/切换、原生能力桥（文件/相机/麦克风/剪贴板/分享/推送）、证书信任由系统 WebKit 校验。

---

## 2. 配对协议

### 2.1 配对码与配对链接

- 配对码：**43 位** `[A-Za-z0-9_-]`（32 字节随机数的 base64url）。由电脑端 DSH「移动访问」面板生成，**仅存于网关内存**，一次性使用，默认 **120 秒**过期（可配 10 秒–600 秒）。关闭配对窗口、新开窗口、成功配对、设备重置都会使其失效。
- 配对页/脚本只在配对窗口打开期间存在；窗口关闭时 `GET /mobile-access/pair` 返回 **404**。
- `pairUrl` 形如：
  - 公网受信任 HTTPS 入口（Tailscale Funnel / 公网 CA 的 FRP / 自有反代 / 托管 Caddy）：
    `<origin>/mobile-access/pair#instance=<instanceId>&token=<43位配对码>`
  - 局域网/自签 CA 入口：`<origin>/mobile-access/pair#key=dsh2.<instanceId>.<token>`（`#key=` 是给 Android App 做 CA 固定的；**iOS WKWebView 不读取 `key` 片段，也不能跳过证书错误**）
- 配对页脚本只读取 `#` 片段里的 `token`，读取后立即 `history.replaceState` 去掉片段，由用户点击「配对」→ `POST /mobile-access/auth/pair`（JSON：`{token, label?}`，同源 Cookie）→ `201` 后跳转 `/`。
- ❌ 8 位 DSH Web 登录码不是移动配对码；`dsh1.`/`dsh2.` 开头的 App key 也不是浏览器配对码。

### 2.2 推荐配对流程（Nexus App，WKWebView）

1. 用户在电脑 DSH「移动访问」选择当前 HTTPS 通道，点「生成配对二维码」（打开 2 分钟配对窗口）。二维码内容是上面的 `pairUrl`。
2. Nexus App 用**应用内扫码**读取二维码；若二维码文本是 `https://` 且路径为 `/mobile-access/pair#`，**原样**作为 WebView 的首次加载地址（不要重新拼接、不要改写成 http）。
3. WebView 加载配对页，`#token=` 自动填入；用户点一次「配对」完成绑定（`POST /mobile-access/auth/pair`），页面会跳转 `/`（手机专用布局）。
   - **App 在同源导航到根路径 `/` 时，取消该次导航并改为加载 `https://<origin>/?frontend=stock`**；或让页面跳转完成后由 A 线客户端模块自动替换（双保险）。最终页面必须是 `/?frontend=stock`。
4. 配对成功后：保存该实例的 `origin`、`instanceId`（来自 `/mobile-access/discovery` 或配对页 URL 片段）、用户自定义名称；**不要保存配对码**（单次使用且已失效）。
5. 若用户在配对页看到「需要重新配对」：电脑端重开配对窗口，重复 1–3，不需要卸载 App 或清空网站数据。

> B 线可选优化：配对页加载完成后，在**确认 Origin 精确匹配已登记实例**的前提下用注入脚本自动点击提交。必须保留用户可见的“正在配对”状态，失败时展示网关返回的错误（401 配对码过期/429 限流/409 设备数上限）。不这样做也符合契约（多点一次）。

### 2.3 手动「地址 + 配对码」

- App 输入仅接受 `https://` 的 Origin（协议+主机+有效端口），拒绝路径、查询、片段、用户名密码；Unicode 域名要求转为 Punycode 或拒绝。
- 打开 `<origin>/mobile-access/pair`（不是 `/`），用户粘贴 43 位配对码提交。不要用 `/mobile-access/login` 的 DSH 登录 token 代替。
- 手动入口打开时 App 可先加载 `https://<origin>/?frontend=stock`，若网关返回登录/重连页则用户按页面提示进入配对；配对完成后同样落到 `/?frontend=stock`。
- 运行中手动入口的等价 DOM：`#pair-token` 输入框、`button[type=submit]`；也可直接让用户在该页面操作。

### 2.4 深链（可选，B 线实现）

- 二维码与配对链接**默认就是普通 `pairUrl`**，不依赖自定义 scheme；这是 v1 的主路径。
- 如需系统级深链/扫码跳转，约定：`nexus://dsh/pair?url=<percent-encoded pairUrl>`，或 Universal Link `https://<Nexus 自有域名>/dsh/pair?url=...`。App 端校验：内层 URL 必须是 `https://`、路径精确 `/mobile-access/pair`、`#` 中只有一个 `token`（或 `key=` 且 App 已实现 CA 固定），否则拒绝。
- 任何深链/剪贴板/扫码得到的配对链接：**不入日志、不持久化、不进崩溃上报、配对完成或窗口过期即丢弃**。

### 2.5 原生配对 API（可选，浏览器 Cookie 流程之外的另一种选择）

若 B 线做原生配对（不经配对页），协议如下（`Content-Type: application/json`，同源或原生网络层调用）：

| 端点 | 请求 | 成功响应 |
| --- | --- | --- |
| `POST /mobile-access/auth/native-pair` | `{token, label?}` | `201 {instanceId, installationId?, deviceId, deviceToken, deviceExpiresAt, sessionToken, csrfToken, sessionExpiresAt}` |
| `POST /mobile-access/auth/native-renew` | `{deviceToken}` | `200 {instanceId, deviceId, sessionToken, csrfToken, sessionExpiresAt}` |
| `POST /mobile-access/auth/native-probe` | `{deviceToken}` | `200 {instanceId, deviceId, deviceExpiresAt}` |

- `deviceToken` 是长期凭据（默认 90 天）；`sessionToken`/`csrfToken` 默认 8 小时，会话过期后用 `native-renew` 续期。凭据只发往**精确 Origin**，放入 Keychain（或等价安全存储），不得进 UserDefaults 明文/日志。
- 返回中的 `installationId` 需要请求头 `x-dsh-mobile-capabilities: installation-id`（可选）。
- 若走原生配对，WebView 仍需要同源登录态：可以在 `/mobile-access/login` 的页面流程中完成续期，或由 App 用 Cookie Store 注入 `session`/`csrf`（自行评估风险）。**v1 建议直接用 2.2 的浏览器 Cookie 流程**，免去自管令牌。

### 2.6 会话、Cookie 与错误

- Cookie：`dsh_ma_session`(HttpOnly)、`dsh_ma_csrf`、`dsh_ma_device`（Path 仅 `/mobile-access/auth/renew`）；TLS 下使用 `__Host-` 前缀；`SameSite=Strict`、host-only。请求头 CSRF：`x-dsh-mobile-csrf`（页面脚本自动处理）。
- 页面会自行续期：短会话过期时进入 `/mobile-access/login?return=...`，凭设备 Cookie 续期后回到原路径；页面上的 `?mobile-push=<ref>` 通知点击解析也由页面处理。
- 失败码：`401` 配对/会话失效或被撤销、`403` CSRF/来源、`409` 设备数上限、`429` 限流（8 次/60 秒/来源）、`404` 配对窗口未开或未知端点。
- 设备在电脑端的 LAN 与远程两个设备库**分开**：远程通道共用 `~/.dsh/mobile-access/remote/devices.json`，LAN 用 `devices.json`。撤销只影响对应库。

### 2.7 Origin 变化与重新配对

- 设备绑定的是**精确 Origin**（协议+主机+端口）。主机名/端口/证书变化即为新 Origin，需要重新配对；App 不要尝试把旧令牌带到新 Origin。
- 旧配对如需清理，在电脑端设备列表撤销（A 线不代用户撤销/重置）。

---

## 3. 多实例（家里 + 云端，不限于两台）

### 3.1 数据模型

```
DshInstance {
  origin: string            // 精确 https://host[:port]，无路径
  instanceId: string        // 64 hex；同一实例稳定，来自 /mobile-access/discovery 或配对片段
  displayName: string       // 用户可改；默认 deviceName 或 hostname
  addedAt: Date; lastUsedAt: Date
  // 仅存引用，不在 App 层持久化 device/session token（由 WebKit Cookie 存储承担）
}
```

- 每个实例 = 一个独立 `WKWebView` + 一个独立 `WKWebsiteDataStore`（建议 `WKWebsiteDataStore(forIdentifier: UUID)`，iOS 17+，或每个实例独立非持久/持久存储并自管清理）。**不能共用默认数据存储**：Cookie 不按端口隔离，同一主机的两个 DSH 实例（不同端口）会互相串 Cookie；localStorage/IndexedDB 也会串。
- 每个实例单独配对（各自生成二维码/配对码），各自生成设备记录；两实例的服务端设备列表互不可见。
- 实例间切换只切换 WebView/存储和状态；不共享草稿（草稿在各自页面存储内自然隔离）。
- 删除实例/忘记网关：只清本地网站数据与记录，**不会**撤销服务端配对；需要时在电脑端撤销。删除前按 `https://host` 清理对应 `WKWebsiteDataStore`。
- Origin 相同但 `instanceId` 不同（实例重装/换 profile）：以服务端 `/mobile-access/discovery` 为准，视为新实例并提示重新配对。

### 3.2 发现与识别接口（公网可达，无需配对）

✅ 已实测家里实例（2026-12-25）：
- `GET https://xuanbo-mbp.tail914eaa.ts.net/mobile-access/health` → `200 {"ok":true}`
- `GET .../mobile-access/metadata` → `200 {"version":1,"pluginVersion":"0.9.18","minimumAndroidAppVersion":"0.2.2","discoveryProtocol":1}`
- `GET .../mobile-access/discovery` → `200 {"deviceName":"MacBook-Pro","origin":"https://xuanbo-mbp.tail914eaa.ts.net","port":3444,"protocol":1,"instanceId":"7b6e00d2f9edc903397e316a0fb414c375eb4902c0bf49d3f7e83a905d292011"}`

App 在手动添加 Origin 时先请求 `/mobile-access/discovery` 与 `/mobile-access/metadata` 校验“这是 DSH Mobile 网关”，并拒绝低于 `minimumAndroidAppVersion` 对应的协议版本（iOS 无最低版本字段，按 `discoveryProtocol`/`version` 判断）。

### 3.3 两台目标实例

| 实例 | 公网入口 | 状态 |
| --- | --- | --- |
| 家里 Mac（本机） | `https://xuanbo-mbp.tail914eaa.ts.net`（Tailscale Funnel → 本机 127.0.0.1:3444 → dsh-mobile） | ✅ health/metadata/discovery 200；配对页在有配对窗口时可用；已有 4 台远程设备（含 iPhone Safari）保持不动 |
| 云端服务器 | 只读定位：tailnet `vm-0-16-ubuntu.tail914eaa.ts.net`（120.53.91.20）的 `hermes-gateway` 容器内 `172.17.0.2:3080` 运行 `dsh web`；数据在 `/opt/hermes-agent/data/.dsh`（含 `web` profile）；宿主 nginx `/dsh/` → 3080（HTTP 401，HTTPS 443 证书对 IP 不受信）；`web` profile 装的是另一款 `@dsh-mobile/mobile-remote 3.5.0`，未装 `saya-ch/dsh-mobile`（`/mobile-access/health` 404）；`:8082/nexus/` 是另一套服务 | 方案见 `docs/03-remote-access.md`（推荐 Tailscale Serve/Funnel 根入口 + 安装 `dsh-mobile`/本插件）；需维护窗口，本轮未改动云端，列入用户操作清单 |

---

## 4. WebView 能力清单（Nexus WKWebView 必须实现）

> 目标：与上游 iOS 壳 `apps/ios/DSHMobilePreview` 对齐或更好；上游壳明确“不支持下载、拒绝相机/麦克风、定位拒绝、无 APNs 时不可推送”。Nexus 若要做到“完整功能”，应补齐以下能力。

### 4.1 基础与导航

- 仅允许已登记实例的 HTTPS Origin 作为顶层页面；同 Origin 导航放行，跨 Origin 顶层跳转、`target=_blank`、`window.open`、外链一律先弹确认，再交给系统浏览器/SFSafariViewController 打开；拒绝含用户名密码的 URL。
- 证书：只走 WebKit 默认校验；不实现 `didReceiveAuthenticationChallenge` 的“总是信任”，不支持“继续访问”按钮。不受信任证书直接显示错误与重试。
- 隐私：App 进入后台/切换器时用遮罩隐藏页面（与上游壳一致）；恢复时不自动重放失败请求。
- 页面错误处理：内容进程终止、加载失败、网关 4xx/5xx、配对窗口关闭（404）分别给可操作提示与一次手动重试；不自动重放表单提交。
- `viewport-fit=cover`、`env(safe-area-inset-*)` 由页面处理；App 侧不要额外压缩视口。输入框字号由页面 ≥16px，避免 iOS 聚焦放大。

### 4.2 文件上传/下载/分享

- 文件选择：`<input type=file>`（`accept`、`multiple`、`capture`）、拖放。实现 `WKUIDelegate` 的文件选择器（PHPicker/Files/相机），按需申请相机/相册权限；定期清理临时副本。
- 上限（与上游壳一致，建议）：单文件 160 MiB、单批 32 文件/200 MiB；超出时整批拒绝并提示。
- 下载：实现 `WKDownload` 或接管 `blob:`/`data:`/`<a download>`；下载到 Files 或分享面板；提供进度/取消/失败提示。注意：iOS 上游壳**不支持下载**，这是 Nexus 必须补齐的差距（dsh-mobile 0.9.18 页面已有 `blob:` 下载捕获与文件预览保存/分享逻辑，依赖原生桥）。
- 文件预览复制路径、分享原文件：App 需提供分享面板（可通过 `files.share` 桥或 `navigator.share`）。

### 4.3 相机 / 麦克风 / 语音输入

- 语音输入是 DSH 的完整功能之一（当前 Desktop profile 已装 voice-input bundle）。WKWebView 内 `getUserMedia({audio:true})` 需要：
  - `Info.plist`：`NSMicrophoneUsageDescription`、`NSCameraUsageDescription`（如开放视频/拍照）；`WKUIDelegate` 实现 `webView(_:requestMediaCapturePermissionFor:...)` 并**对已登记 Origin 授予**。
  - 必须由用户手势触发；先显示系统权限弹窗；页面内再请求时如已拒绝，给出到「设置」开启的指引。
- 拍照选择（`<input type=file accept=image/* capture>`）与实时摄像头是两条路径，至少支持拍照上传；若开放实时摄像头，同样走系统授权。
- 定位：DSH Mobile 页面本身不使用定位；默认拒绝，不新增 `NSLocationWhenInUseUsageDescription`。

### 4.4 剪贴板与键盘

- 支持 `navigator.clipboard.writeText/readText`（iOS 会弹粘贴确认，属正常）；原生分享/复制路径通过桥或系统菜单。
- 软键盘：保证 composer 底部不被键盘遮挡（页面已有适配）；如需原生键盘状态，可发送 `{version:1,event:"keyboard.state",imeVisible,noHardwareKeyboard}`（可选）。

### 4.5 原生能力桥（推荐：兼容 dsh-mobile 的 Android 协议）

dsh-mobile 页面检测 `window.dshMobileNative.postMessage` 与 `window.__DSH_MOBILE_NATIVE__`。Nexus 可用 `WKScriptMessageHandler` 名为 `dshMobileNative` 实现同一协议（Android 实现的 JS 适配器见 `upstream/dsh-mobile/apps/mobile/android/app/src/main/java/io/github/sayach/dshmobile/NativeBridge.kt` 中 `pageAdapterScript()`，B 线可直接移植其 JS 部分；原生侧用 Swift 实现同样动作）：

- App → 页面（JS）消息：`{version:1, requestId, action, input}`；页面 → App：`{version:1, requestId, ok:true, value}` 或 `{version:1, requestId, ok:false, code, message}`；事件：`{version:1, event, ...}`。
- 能力声明 `capabilities()` 返回支持的动作列表；dsh-mobile 会按能力决定是否启用原生文件投递/下载保存/分享等路径。
- v1 完整功能必需动作：`files.pick`、`camera.capture`、`files.save`（含 `begin/append/finish/cancel` 流式协议）、`files.share`、`share`、`clipboard.read`、`clipboard.write`、`auth.renew`（可选）、`notification.notify`、`notification.settings`、`notification.background.get/set`、`mobile.display-scale.get/set`（可选）、`mobile.switch-computer`（可选，多实例切换）。
- 若 B 线暂不实现桥：dsh-mobile 仍能通过普通 Web 输入上传/页面功能工作；但“文件下载保存、分享、原生通知、语音/相机权限”等会出现差距，验收清单中对应项不能勾选。**不接受把缺能力算作“已完整”。**
- 桥消息必须只接受已登记 Origin 的主 frame；每条消息校验 `event.source === window`（原生侧校验 `message.frameInfo.isMainFrame` 与 `message.frameInfo.securityOrigin`），限制消息大小与待处理数，不执行任意 JS 字符串。

### 4.6 推送通知

- WKWebView 不支持 Web Push（上游壳亦如此）。iOS PWA（Safari 主屏幕 Web App，iOS 18.4+）可走网页推送；但 Nexus 内需要原生 APNs：
  - 电脑端在「移动访问 → iOS App 推送（APNs）」配置 `.p8`（仅本机管理，需付费 Apple 开发者团队），Team ID/Key ID/Bundle ID/环境与 Nexus 签名一致；发送凭据只留电脑本机。
  - App 需实现上游壳的 `window.webkit.messageHandlers.dshMobilePush` 协议（注册/取 token/授权状态/取消/测试），或使用 `dsh-mobile-nexus` 插件的通知动作；每个实例独立登记（`installationId`），通知点击按 `recipient` 校验后打开对应实例并导航到会话。
  - 多实例下，APNs 凭据以**每个网关自己的配置**为准；Nexus 需按通知 payload 中的来源/实例路由，不匹配丢弃。
- 若暂不做原生推送：App 前台可正常收到页面内审批/提问提示；后台推送缺失，属于明确差距，不能宣称与桌面一致。

### 4.7 Service Worker / 其他

- WKWebView 不支持 PWA 安装/独立窗口；`manifest` 不影响功能。页面需要 `ServiceWorker` 的功能（若有）在 WKWebView 中可能不可用；以 0.9.19 实际页面为准，遇到再补桥/降级。
- 不启用 `allowsLinkPreview` 可按上游壳处理；需要长按文本复制/选择时保留系统行为。

---

## 5. 信任与证书

- 允许的入口：Tailscale Funnel（`https://*.ts.net`，受信任公共证书）、公网 CA 的 FRP/自有反代/托管 Caddy、以及经 Tailscale Serve 的 tailnet HTTPS（手机加入同一 tailnet）。
- 不允许：自签证书、`https+insecure`、关闭 ATS、`NSAllowsArbitraryLoads`、App 内“忽略证书错误”、代理抓包信任。
- 局域网入口使用 `dsh-mobile` 私有 CA；标准 WKWebView 不信任。若必须在同一 Wi-Fi 直连，推荐使用 Tailscale（tailnet 内 HTTPS，证书受信任）替代；或由用户在 iOS 安装并信任 CA 描述文件（设备级操作，App 不应诱导或绕过）。`#key=dsh2.*` 的 CA 固定配对留给实现了证书固定的客户端，v1 Nexus 不支持。
- 反向代理必须保留 `Host` 与 WebSocket Upgrade、`X-Forwarded-*`；不得剥离 `Origin`/`Sec-Fetch-*` 或关闭 dsh-mobile 的认证/CSRF。

---

## 6. 安全边界

- 配对是唯一授权；设备令牌/会话令牌/CSRF/Cookie 只存在于 App 沙箱与 WebKit 存储，绝不写入日志、分析、崩溃上报、剪贴板（除非用户主动复制路径）或跨实例共享。
- 配对链接/二维码是临时秘密：展示界面加水印/遮罩非必须，但必须不截屏入相册、不入系统剪贴板历史、不进 App 日志；配对窗口 2 分钟过期，超时后 App 应自动刷新/提示重开窗口。
- 能力元数据接口（`/api/nexus-dsh/*`）默认要求 DSH 认证（经配对网关访问）；不暴露配对码、令牌、CA 私钥、文件路径。公开的 `/mobile-access/health|metadata|discovery` 是 dsh-mobile 既有匿名接口，不新增敏感字段。
- 不撤销现有 4 台远程设备、不切换通道、不手改 `~/.dsh/mobile-access` 状态文件；需要时走本地管理 API 或电脑端界面。
- 调试：Release 构建不默认开启 Web Inspector；崩溃上报关闭页面内容/URL 查询参数/令牌。

---

## 7. A 线配套插件 `dsh-mobile-nexus` 的接口与入口

源码：`dsh-mobile-app/dsh/`（DSH bundle：Host 路由 + 一个立即加载的客户端模块；不改 `dsh-mobile` npm 包，升级不覆盖）。安装方式：DSH「插件 → 添加插件」选择本地目录（或由 Router 用 `plugin_manager install_bundle`）。安装后需重启/重新组合 DSH 使 Host 路由生效；客户端模块随页面加载。

**完整桌面前端入口**：
- `GET /nexus-app` → `302 Location: /?frontend=stock`（经 dsh-mobile 网关时同样生效；未配对时先被网关登录页拦截）。
- 正式入口 URL：`https://<origin>/?frontend=stock`；`/nexus-app` 仅作稳定别名。
- **客户端模块（`client.js`）**（随 DSH 页面自动加载）：
  - 仅在检测到 Nexus 原生桥（`webkit.messageHandlers.nexusDsh`）或 UA 含 `NexusDSH` 时启用；桌面浏览器无副作用。
  - 把 Android 兼容桥挂到 `window.dshMobileNative` / `window.__DSH_MOBILE_NATIVE__`，实际通过 `webkit.messageHandlers.nexusDsh` 与 App 通信；同时暴露 `window.NexusDsh`（见 7.2）。
  - 若当前是 dsh-mobile 专用移动页（`window.__DSH_MOBILE_FRONTEND__ === "dedicated"`），一次性 `location.replace('/?frontend=stock')`（sessionStorage 防循环）。
  - 设置桌面视口（默认 1280 CSS px，允许缩放）；拦截 `blob:`/`data:` 的 `<a download>`，经 `files.save.*` 原生桥保存（App 实现时生效）。

已定义路由（经已配对网关访问；`auth` 默认 required，不绕过 DSH 认证）：

> 三条路由均显式声明 `auth: 'required'`（2026-12-25 已在隔离 DSH 0.3.0-rc.4 实例实测：未认证 401、已认证 200/302；`/?frontend=stock` 页面自动包含 `dsh-mobile-nexus/client.js`）。证据见 `docs/01-verification.md`。

- `GET /api/nexus-dsh/capabilities` →
  ```json
  {
    "schemaVersion": 1,
    "plugin": "dsh-mobile-nexus",
    "pluginVersion": "0.1.0",
    "requires": {
      "dshMobile": ">=0.9.18",
      "bridgeActions": ["files.pick", "camera.capture", "files.save", "files.share", "share", "clipboard.read", "clipboard.write", "notification.notify", "notification.background.get", "notification.background.set"]
    },
    "fullUi": true,
    "uiMode": "stock",
    "entry": "/?frontend=stock",
    "entryAlias": "/nexus-app",
    "diagnosticEntry": "/?frontend=stock",
    "supportedRemoteChannels": ["tailscale", "origin", "frp", "cloudflared", "cpolar", "iroh"],
    "bridge": {
      "messageHandler": "nexusDsh",
      "jsApi": "window.NexusDsh",
      "androidCompat": "window.__DSH_MOBILE_NATIVE__",
      "requiredActions": ["files.save", "files.pick", "camera.capture", "files.share", "share", "clipboard.read", "clipboard.write", "notification.notify", "notification.background.get", "notification.background.set"]
    }
  }
  ```
  以上字段均不依赖登录秘密；经网关访问仍要求配对会话。
- `GET /api/nexus-dsh/instance` →
  ```json
  {
    "schemaVersion": 1,
    "instanceId": "<64 hex 或 null>",
    "displayName": "<主机名>",
    "mobilePlugin": { "installed": true, "version": "0.9.18" },
    "remote": { "provider": "origin", "enabled": true, "publicOrigin": "https://..." },
    "ui": { "mode": "stock", "entry": "/?frontend=stock" }
  }
  ```
  说明：`instanceId`/`publicOrigin` 只读自 `$DSH_HOME/mobile-access` 的 `installation-id`、`remote/provider.json`、`remote/<provider>/control.json` 与 `settings.json`，不写、不改；配对窗口是否打开仅存于网关内存，本接口不返回，也不返回任何令牌。B 线用它给实例列表显示名称/通道类型；配对仍以 `/mobile-access/discovery` 与实际 Origin 为准。
- 字段只增不改；任何新增字段不得含秘密。B 线未安装该插件时，App 必须优雅降级（只当作普通 DSH Mobile 网关）。

### 7.2 客户端 JS API（`window.NexusDsh`）

- `invoke(action, input, options?) => Promise<value>`：向 App 原生发送 `{version:1, requestId, action, input}`；App 用 `window.__nexusDshReceive({version:1, requestId, ok:true, value})` 或 `{ok:false, code, message}` 回复。
- `capabilities() => Promise<string[]>`：来自 App 在文档启动前注入的 `window.__NEXUS_DSH_NATIVE_CAPABILITIES__`（缺省 `[]`）。
- `version`：`"0.1.0"`；`notify(event, payload)`：发送 `{version:1, event, ...}` 事件。
- 兼容：`window.__DSH_MOBILE_NATIVE__.invoke/capabilities` 等价于上述 API；`window.dshMobileNative.postMessage(JSON)` 也可用。
- App 必须只接受来自已登记 Origin 主 frame 的 `nexusDsh` 消息；`window.__nexusDshReceive` 通过 `evaluateJavaScript` 在页面内调用。

### 7.3 完整桌面前端验收点

- 加载 `/?frontend=stock` 后 DOM 中出现桌面 DSH 侧栏/设置/插件市场/新对话等入口；页面不含 `__DSH_MOBILE_FRONTEND__="dedicated"`，不含移动 boot。
- 与电脑 Chrome 打开同一 Origin（登录同一 DSH）对比：模块/插件清单一致（stock 不按设备裁剪 `excludedClientModules`）；`/plugins/*` 正常加载；插件市场页可打开；设置页所有分组可见。
- App 端交换/横屏后布局重排正常；双指缩放可用；所有按钮可点击（44pt 触控由 App 端视口缩放；如需要，App 可临时放大页面而非隐藏按钮）。
- 原生能力缺失时页面仍可使用（上传/下载/语音等对应能力按验收清单单独勾选）。

> 修订记录：v1 初稿（2026-12-25）；v1.1（2026-12-25 01:45）补云端只读定位、隔离 DSH 实测、显式 `auth: 'required'`、配套文档索引。

---

## 8. 验收清单（联合）

| # | 项目 | 方法 | 状态 |
| --- | --- | --- | --- |
| 1 | 家里实例公网 health/metadata/discovery | curl | ✅ A 线 2026-12-25 |
| 2 | 配对二维码/配对链接流程（窗口打开→扫码→配对页→提交→进入首页） | 真机 | ☐ |
| 3 | 手动 Origin + 43 位配对码 | 真机 | ☐ |
| 4 | 配对码过期/窗口关闭 404/重开窗口/429/409 错误提示 | 真机 | ☐ |
| 5 | 冷启动仍保持配对；8 小时会话自动续期；撤销后出现「重新配对」 | 真机 | ☐ |
| 6 | 多实例：家里 + 云端各自独立存储、切换、删除本地实例不撤销服务端 | 真机 | ☐ |
| 7 | 完整功能走查：会话/工作区/消息流式/工具/终端/文件/插件/设置/审批/提问/目标/定时/语音/新建会话 | 真机逐项 | ☐ |
| 8 | 文件上传（Files/相册/拍照）、下载保存、分享、复制路径 | 真机 | ☐ |
| 9 | 语音输入（麦克风授权）/拍照 | 真机 | ☐ |
| 10 | 外链确认打开、跨 Origin 拦截 | 真机 | ☐ |
| 11 | 后台/切回隐私遮罩，草稿保留 | 真机 | ☐ |
| 12 | 原生推送（APNs 配置、注册、测试、点击路由；多实例） | 真机 + 电脑配置 | ☐ |
| 13 | 证书：受信任证书可加载；自签/过期/域名不匹配被拒 | 真机 | ☐ |
| 14 | `/api/nexus-dsh/capabilities` 与 `instance` 经网关返回 200；未配对访问被拒 | curl + 真机 | ✅ 隔离 DSH 实测（未认证 401、已认证 200；`/nexus-app` 302）；经 dsh-mobile 网关真机 ☐ |
| 15 | 云端实例配对与完整功能 | 真机 | ☐（依赖云部署） |
| 16 | `dsh-mobile-nexus` 在真实 DSH 加载并出现在 stock 页面模块清单 | 隔离 DSH + curl | ✅ A 线 2026-12-25（证据 `evidence/2026-12-25-plugin-isolated.txt`） |

---

## 9. 已知差距与用户操作入口

- **iOS 上游壳差距**（已在 0.9.19 文档确认）：不支持下载；页面脚本请求的相机/麦克风/运动一律拒绝；定位拒绝；无内置配对深链（只在原生输入 origin，配对在页内输入）；不支持 LAN 自签 CA 与 iroh；APNs 需付费开发者团队且 `.p8` 仅电脑端配置。Nexus 需按本文第 4 节补齐。
- **云端**：云端 DSH 在 `hermes-gateway` 容器内，profile 已装 `@dsh-mobile/mobile-remote`（另一款移动端）；安装 `dsh-mobile` 需要容器内变更并重启服务，涉及 Hermes 生产，已列为受控维护项，见 `docs/03-remote-access.md` 与 `docs/90-user-actions.md`。
- 用户每日操作（集中处理）：电脑端打开配对窗口供扫码/输入配对码；云端维护窗口重启并确认；iPad/iPhone 安装 APNs `.p8` 与 Team/Key/Bundle 配置（若启用原生推送）；真机视觉/语音/相机/推送验收。
