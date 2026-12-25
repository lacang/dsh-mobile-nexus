# Nexus（天枢）iPhone App · v0.4.0（DSH 桌面版内嵌）
> **GitHub 交付位置（2026-12-25）**：本 App 目录已提交到 [lacang/dsh-mobile-nexus](https://github.com/lacang/dsh-mobile-nexus) 的 `app/`（main），标签 `app-v0.4.0-dsh`。
> - App 目录：<https://github.com/lacang/dsh-mobile-nexus/tree/main/app>
> - IPA 直接下载：<https://github.com/lacang/dsh-mobile-nexus/raw/main/app/dist/Nexus-v0.4.0-dsh-unsigned.ipa>
> - 标签对应文件：<https://github.com/lacang/dsh-mobile-nexus/tree/app-v0.4.0-dsh/app>
> - Releases：<https://github.com/lacang/dsh-mobile-nexus/releases/tag/app-v0.4.0-dsh>
>
> 该仓库同时包含 A 线 `dsh-mobile-nexus` 插件源码；App 文件仅位于 `app/`，未改动插件源码、`v0.1.0` 标签或 Release 资产。


> B 线交付（2026-12-25）。原生 SwiftUI App + `WKWebView` 承载**完整桌面版 DSH 前端**（`/?frontend=stock`）；不是 dsh-mobile 的手机精简重写页，也不是 PWA / 浏览器书签。
>
> 原有 Nexus 功能（语音、对话、任务、设备、运维、Face ID 锁、通知列表等）全部保留；本版新增 **DSH 桌面版控制台**、多实例管理、配对、文件/分享/媒体权限与横屏。

## 1. 这版做了什么

- **完整桌面 DSH（不是手机精简页）**
  - 每个实例的 WebView 加载 `https://<实例 Origin>/?frontend=stock`：这是 `dsh-mobile` 网关里的 **stock 桌面前端** 入口（跳过专用移动启动改写与移动模块选择），HTML 直接来自 DSH Host 的 Web 前端。
  - WebView 使用桌面 Safari User-Agent，并在文档开始注入脚本把布局视口固定为 **1280 CSS px**；这样 `dsh-mobile` 客户端移动适配（作用域 `max-width:768px`）不会接管，页面按桌面布局渲染（左侧栏 + 中间会话区 + 右侧面板），手机端通过 WebKit 缩放/双指缩放在屏幕上完整呈现。
  - 支持横屏（Info.plist 已允许 Portrait + LandscapeLeft + LandscapeRight）；控制台顶栏和菜单都提供「横屏显示 / 竖屏显示」按钮。
  - 会话、工作区、消息、工具、终端、文件、**插件市场**、设置、面板、插件、新对话等全部由同一套 DSH 桌面前端提供，App 不裁剪、不重写数据接口。
- **多实例管理**
  - 可添加、编辑、删除多个 DSH 实例（云端服务器 + 家里 Mac 等）。
  - 每个实例独立 `WKWebsiteDataStore(forIdentifier: UUID)`（iOS 17+），Cookie/localStorage/IndexedDB 不共享；绕过默认数据存储。
  - 凭据：**一次性配对链接/配对码先存入 Keychain**（`kSecAttrAccessibleWhenUnlockedThisDeviceOnly`），配对成功离开配对页后立即删除；长期会话由该实例的 WebKit 存储持有。
  - 切换实例时复用最多 3 个热 WebView（LRU），超出的销毁；删除实例时清理该实例的 Keychain 与网站数据。
  - 实例列表显示在线/离线/连接中/待配对状态；进入前台或点「重试」可重新连接。
- **配对入口**
  - 应用内 **二维码扫码**（AVFoundation，权限由系统弹窗确认）。
  - **粘贴配对链接**：`https://<origin>/mobile-access/pair#instance=…&token=…`，也支持 `#key=dsh1.…` / `#key=dsh2.…`（`dsh2` 会提示需要安装并信任私有 CA）。
  - **手动地址 + 43 位配对码**；也可留空配对码，直接打开 DSH 配对页在网页内输入。
  - **深链**：`nexus://dsh/pair?url=<percent-encoded pairUrl>&name=<可选>`、`nexus://dsh/pair?origin=<encoded>&token=<pairingCode>`、`nexus://dsh/open?name=<实例名|uuid|origin>`、`nexus://dsh`。深链先由 DSH 实例存储消费，不会误触发 Nexus 原「打开对话」监听。
  - 新实例未配对的首次加载进入 `/mobile-access/pair`；配对成功后网关跳转 `/`，App 在导航策略中改写到 `/?frontend=stock`。
  - 保存前先请求 `https://<origin>/mobile-access/discovery` 校验「这是 DSH Mobile 网关」且 `protocol >= 1`（若 `/mobile-access/metadata` 存在则检查 `version >= 1`）；失败时拒绝添加并显示中文原因。预检使用临时 URLSession 的默认证书校验，不绕过 TLS。
- **WebView 能力**
  - 文件上传：iOS 18.4+ 实现 `WKUIDelegate.runOpenPanelWith`，提供「照片与视频 / 拍照或录像 / 文件或文件夹」三选一原生选择器；PHPicker / UIImagePickerController / UIDocumentPicker；上限 32 个文件、200 MiB。iOS 17–18.3 回退为 WebKit 自带 `<input type=file>` 选择菜单。
  - 下载：`WKDownload` 接管同源 `<a download>` / `Content-Disposition: attachment` / blob 下载（WKDownload 支持 blob 合成响应），完成后弹出系统分享面板（可存到「文件」、AirDrop 等）；带失败提示。
  - 分享：注入的 `navigator.share` 适配器把文本/URL/文件交给原生 `UIActivityViewController`（单次 ≤64 MiB base64 文件，超过返回错误）。
  - 剪贴板：`navigator.clipboard.writeText/readText` 保留 WebKit 原生路径，失败时回退到原生 `UIPasteboard`（读取会触发 iOS 粘贴确认，属正常）。
  - 相机/麦克风：`WKUIDelegate.requestMediaCapturePermissionFor` **只对已登记 Origin 授予**；系统相机/麦克风权限弹窗与 Info.plist 说明仍然生效。定位/运动权限默认拒绝。
  - 外链：跨 Origin / `target=_blank` / `window.open` 一律取消 WebView 内加载，弹确认后用 `SFSafariViewController`（应用内 Safari）打开；`mailto:`/`tel:` 交给系统。
  - 证书：只走 WebKit 默认校验（`performDefaultHandling`）；没有任何跳过/继续访问按钮，没有 ATS 例外。不受信任证书显示错误与重试提示。
  - 错误处理：证书/网络/HTTP 4xx-5xx/配对窗口 404/内容进程终止分别给出中文提示与一次手动重试；不自动重放表单提交。
  - 隐私遮罩：`scenePhase != .active` 时在 DSH 控制台上覆盖系统材质遮罩（「天枢已隐藏 DSH 页面」），用于应用切换器/后台快照。
- **保留原有功能**
  - 主界面仍是 5 个原有 Tab（首页 / 对话 / 任务 / 设备 / 运维）；首页新增「DSH 桌面版控制台」卡片；设置页新增「DSH 桌面版」卡片；DSH 控制台是 `fullScreenCover` 全屏页。
  - 原有登录、Face ID、消息、会话、附件、设备、运维等代码未删除。

## 2. 加载与配对流程

```
电脑端 DSH「移动访问」                 Nexus App（每实例）
  生成配对二维码 / 配对链接  ──扫码/粘贴──▶  DSHAddInstanceView
        │                                       │ 解析 DSHPairing（HTTPS-only）
        │                                       │ 一次性 pairURL → Keychain（该实例 UUID）
        │                                       ▼
        │                              打开 https://origin/mobile-access/pair#token=…
        │                              用户在配对页点「配对」（POST auth/pair）
        │                                       │ 成功后页面 location.replace('/')
        │                                       ▼
        │                              导航策略拦截 '/' → 加载 /?frontend=stock
        │                                       │
        │                                       ▼
        └────── 已配对会话（Cookie 在独立 WKWebsiteDataStore）◀── 完整桌面版 DSH 前端
```

- 已配对实例冷启动直接加载 `/?frontend=stock`；会话过期时网关会跳 `/mobile-access/login?return=…&frontend=stock`，登录页自动 renew 后回到 stock 页面。
- 实例地址只接受 `https://<host>[:port]`，禁止 userinfo / path / query / fragment / Unicode 域名（按 Punycode 校验规则处理）。`#key=dsh2.` 配对码会被转换成 `#token=` 使用，但 **证书仍必须由 iPhone 系统信任**；Nexus 不做 CA 固定、不绕过证书。
- 手动地址留空配对码时，打开 `https://origin/mobile-access/pair`（不是 `/mobile-access/login`），用户在该页输入 43 位配对码。

## 3. 安全边界

- **不绕过 TLS/证书/认证**：`didReceive challenge` 一律 `performDefaultHandling`；没有 `NSAllowsArbitraryLoads` / `NSExceptionDomains`；没有 `https+insecure`、CA 固定或「继续访问」。
- **不泄露秘密**：配对码/配对链接不写日志、不上报、不进入二维码页面文本显示；配对成功即从 Keychain 删除。代码与仓库不硬编码任何 token/密钥/Cookie。
- **数据隔离**：每实例独立网站数据存储 + Keychain 条目；切换/删除只影响该实例；不会代用户撤销电脑端设备配对。
- **原生消息校验**：`dshNative` 脚本消息只接受主 frame 且 `securityOrigin` 精确匹配当前实例 Origin；只处理白名单动作（copy / readClipboard / share），不执行任意原生代码。
- **外链**：不在 WebView 内加载跨 Origin 页面；经确认后在应用内 Safari 打开，不携带 DSH 登录态。
- **配对链接/二维码**：只在内存中解析与临时展示；不做相册写入；系统剪贴板仅在用户主动粘贴时进入。

## 4. WebView 能力清单（对照 A 线契约第 4 节）

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| 同 Origin 导航 / 跨 Origin 拦截 / `target=_blank` / `window.open` | ✅ 已实现 | 跨 Origin 先确认，再 SFSafariViewController |
| 证书默认校验、错误提示、手动重试 | ✅ 已实现 | 不实现跳过/信任 |
| 内容进程终止 / 加载失败 / HTTP 4xx-5xx / 配对窗口 404 | ✅ 已实现 | 中文提示 + 重试 + 重新配对 |
| 每实例独立 `WKWebsiteDataStore` | ✅ 已实现 | iOS 17+；本 App 最低 iOS 17.0 |
| 文件选择（Photos/Files/Camera，multiple/capture） | ✅ iOS 18.4+ 原生三选一；17–18.3 系统菜单 | `runOpenPanelWith` 为 iOS 18.4+ API |
| 下载保存 / 分享 | ✅ WKDownload → 分享面板；blob/data 由 WKDownload 处理 | 未在真机验证 |
| 分享原文件 / 复制路径 | ✅ `navigator.share` 原生适配器 + 页面内复制 | 单次分享文件 ≤64 MiB base64 |
| 剪贴板 | ✅ 原生/Web 双路径 | 读粘贴板触发系统确认 |
| 相机 / 麦克风 / 语音 | ✅ 页面级授权 + Info.plist 说明 | 定位/运动拒绝 |
| 外链确认 | ✅ | 应用内 Safari |
| 后台隐私遮罩 | ✅ `scenePhase` 遮罩（系统材质） | 进入后台/切换器时覆盖 DSH 页面 |
| 原生推送 APNs | ❌ 未做 | 免费签名（iLoader）无法带 `aps-environment`；页面内前台通知仍显示，后台推送缺失 |
| `window.__DSH_MOBILE_NATIVE__` / Android 原生桥 | ❌ 未实现 | 使用 Web 原生路径 + 本 App 自有 `dshNative`（clipboard/share）与 WKWebView 原生文件/下载；`files.save` 流式桥未实现 |
| Service Worker / PWA 安装 | ❌ WKWebView 不支持 | 不影响页面功能 |

## 5. 对 A 线的配合需求（已写入报告）

1. **云端实例上线**：安装 `dsh-mobile` 0.9.18/0.9.19 并配置隔离 HTTPS 入口（Tailscale / 公网反代），提供配对二维码或配对链接；B 线即可像家里实例一样添加。当前云端仍是 A 线的维护窗口项。
2. **确认 stock 前端在 WebView 下的完整性**：`/?frontend=stock` 在桌面 Safari UA + 1280 CSS px 视口下，应能加载插件市场、设置、面板、新对话等全部插件；若某插件只在 `frontend=stock` 被网关拒绝，请 A 线放开对应 API 或说明替代入口。
3. **会话续期**：8 小时短会话过期后，stock 页面若未整页刷新可能继续收到 401；当前 App 需要用户刷新/重试一次。希望 A 线在网关层为 stock 页面补自动 renew（或确认刷新即可恢复），B 线可继续在 App 侧兜底。
4. **dsh2 / 私有 CA**：v1 不支持 CA 固定；如果云端/家里走私有 CA，请给 iOS 可信任的公网 CA 入口（Tailscale Funnel、Let's Encrypt 反代等），或在用户每日清单中安排安装 CA 描述文件。
5. **`dsh-mobile-nexus` 插件**：v0.4.0 App 不调用 `/api/nexus-dsh/*`，未安装时优雅降级；如后续需要实例名称/通道展示或原生配对，我们再接入。
6. **通知（可选）**：如果后续用户接受付费开发者账号（或改走其他推送通道），可按 A 线契约 4.6 接入 APNs；本轮明确不做，不宣称通知已完整。

## 6. 构建与安装

### 构建（本机已验证命令）

```bash
cd dsh-mobile-app/ios
./scripts/build-nexus-ipa.sh
```

- 工具链：`artifacts/ios-prep/xcode/Xcode.app`（Xcode 26.1.1，iPhoneOS 26.1 SDK）。脚本直接调用该 Xcode 的 `swiftc`（`-target arm64-apple-ios17.0 -sdk iPhoneOS26.1.sdk`）编译 App 与 NexusCore 源码，再组装 `.app`/IPA；全部缓存位于 `dsh-mobile-app/ios/.caches` 与 `.tmp`，不依赖用户 `~/Library` 写权限。
- 为什么不用 `xcodebuild`：本会话的沙箱禁止写 `~/Library` 和 `/var/folders/.../C/org.llvm.clang`（clang 全局模块缓存），`xcodebuild` 在模块会话文件阶段即失败；改用同一 Xcode 工具链的 `swiftc` 交叉编译 + 手工组装 bundle，产物与 Xcode Release 构建同为 arm64、未签名 IPA。`project.yml`/`Nexus.xcodeproj` 仍保留供有 Xcode 的机器直接打开构建（需 `xcodegen generate` 或使用生成好的工程）。
- 目标：**iOS 17.0+**，iPhone only，bundle `com.tianshu.nexus`，显示名「天枢」，版本 **0.4.0（build 3）**。与 0.3.1 同 bundle，可用相同 Apple ID 签名覆盖安装并保留原有数据。
- 产物：`dist/Nexus-v0.4.0-dsh-unsigned.ipa`（未签名，由 iLoader / Xcode 用个人 Apple ID 重签；约 1.3 MB，arm64 可执行文件约 5.6 MB）。
- **SHA-256：`e4f53526a805c530691d8c2c2467173a975c6c9d806a2532066d11b2489cb4b8`**（同时写入 `dist/Nexus-v0.4.0-dsh-unsigned.ipa.sha256`）。
- 源码工程：`Nexus-v0.4.0-dsh/`（`project.yml` + 生成的 `Nexus.xcodeproj`；`NexusCore/Sources/NexusCore` 直接编译进 App target，避免本机 SwiftPM 沙箱问题；`NexusCore/Package.swift` 仅用于 macOS 自测）。

### 安装（用户操作，不在本轮宣称完成）

1. 电脑运行 iLoader，USB/无线连接 iPhone（iOS 27.3），解锁并信任。
2. iLoader → Import IPA → 选择 `dist/Nexus-v0.4.0-dsh-unsigned.ipa`；用现有免费 Apple ID 签名（7 天有效，最多 3 个 App）。
3. iPhone 上按提示信任开发者证书、打开开发者模式（如未开启）；如提示覆盖安装，保持 `com.tianshu.nexus` 不变即可保留原数据。
4. 打开「天枢」→ 首页「DSH 桌面版控制台」→ 添加实例（扫码/配对链接/手动）→ 配对并验证完整桌面 DSH。
5. 每日集中时段：在 iLoader 续签（每 5–6 天）与真机验收。

## 7. 验证记录（截至交付）

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| macOS 自测 `NexusSelfTest` | **51/51 通过** | 含新增 DSH origin、配对链接（token/dsh1/dsh2）、手动地址+码、深链、路径/端口/userinfo 拒绝、文件名清洗 |
| 解析探针 | 通过 | `DSHPairing` 修正 `host:port` 解析后，link/keylink/manual/manual2/nocode/IPv6 全部 OK |
| 注入 JS 语法检查 | 通过 | 用 JavaScriptCore `new Function(src)` 检查 `DSHClientScript.source` |
| 未签名 IPA 构建（Release `-O`） | **通过** | Xcode 26.1.1 swiftc，arm64，minos 17.0，未签名；v0.4.0 build 3；IPA 1.3 MB；SHA-256 `e4f53526a805c530691d8c2c2467173a975c6c9d806a2532066d11b2489cb4b8`；证据 `evidence/build-release.log` |
| 静态安全审计 | **通过** | `evidence/static-audit.txt`：证书一律 `performDefaultHandling`；无 ATS 例外；无硬编码 token/密钥；IPA 未签名且 `unzip -t` 通过 |
| 真机安装 / 配对 / 完整桌面 DSH 走查 | ❌ 未做（需用户操作 iPhone；本机无 iOS 模拟器运行时） | 列入 `USER_ACTIONS.md`；未宣称通过 |
| 插件市场 / 设置 / 面板 / 新对话逐项 | ❌ 未做真机 | 依赖配对后人工走查 |
| 文件上传/下载/分享、相机/麦克风、横屏 | ❌ 未做真机 | 逻辑已实现，待真机验证 |
| GitHub 交付 | ✅ 已推送到 `lacang/dsh-mobile-nexus` 的 `app/`（tag `app-v0.4.0-dsh`） | IPA 可从 `app/dist/` 直接下载；独立仓库 `lacang/nexus-dsh` 因无权限未创建；详见 `GITHUB_DELIVERY.md` |

> 未验证项不写“通过”。构建产物存在不等于真机通过。

## 8. 已知差距与风险

1. **APNs 原生推送未做**：iLoader 免费签名无法带 Push Notifications entitlement；Web Push 在 WKWebView 不可用。App 打开时页面内审批/提问提示正常；后台推送缺失。 
2. **不是 dsh-mobile 手机专用页**：按用户 2026-12-25 01:28 新指令，加载 stock 桌面版（`/?frontend=stock`）。桌面版在竖屏 iPhone 上会被缩放到 1280 CSS px，字较小；建议横屏或双指缩放。若某 DSH 插件在小屏触控下体验差，属于该插件/桌面前端未适配，不是 App 裁剪。
3. **dsh-mobile 客户端移动适配仍会加载**：`?frontend=stock` 跳过专用启动改写，但 profile 中的 dsh-mobile 客户端模块仍可能注入少量样式/行为；1280px 视口使 `max-width:768px` 的移动布局不生效。若 A 线能提供完全不含 dsh-mobile 客户端模块的纯 stock 远端入口，可进一步消除该依赖。
4. **会话续期**：8 小时短会话过期后，若 SPA 未整页刷新可能需手动刷新/重试（见 A 线配合需求 3）。
5. **原生桥未完全实现**：未实现契约 4.5 的 `window.__DSH_MOBILE_NATIVE__`（files.pick/camera.capture/files.save 流式/notification.* 等）；页面使用 Web 原生上传/下载/分享与 App 注入的 share/clipboard 适配器。大文件分享（>64 MiB）会失败；大文件下载走 WKDownload 不受此限制。
6. **后台隐私遮罩**：已加 `scenePhase` 材质遮罩；但 WebView 内容在系统快照生成瞬间可能仍被系统截取（依赖 iOS 行为），真机需验收。
7. **iOS 17–18.3 文件选择**：回退为 WebKit 自带菜单（功能可用，但没有 App 自带“照片/相机/文件”三选一 UI）；iOS 18.4+ 才有原生三选一。
8. **Deep link / Universal Link**：仅实现 `nexus://dsh/...`；未配置 Universal Link（需要域名与关联文件）。
9. **App 未被 Apple 公证/签名**：按既定流程由用户 iLoader 自行签名；7 天到期需续签。
10. **真机/模拟器未验证**：本机无可用模拟器运行时；所有 UI 交互、布局缩放、键盘、横屏、扫码、文件选择、下载分享需在用户 iPhone 上验收。

## 9. 目录

```
dsh-mobile-app/ios/
├── Nexus-v0.4.0-dsh/           # Xcode 工程源码（project.yml + App + NexusCore）
│   └── NexusCore/Sources/NexusCore/DSH/
│       ├── DSHPairing.swift        # Origin/配对链接/深链解析（跨平台，自测）
│       ├── DSHInstanceStore.swift  # 多实例存储/Keychain/网站数据/深链
│       ├── DSHWebSession.swift     # WKWebView 会话、导航策略、下载、权限、注入脚本、原生 share/clipboard
│       ├── DSHFilePanel.swift      # Photos/Files/Camera 文件选择器
│       ├── DSHQRScanner.swift      # 应用内二维码扫码
│       └── DSHConsoleView.swift    # 全屏控制台、实例列表、添加/编辑、首页/设置卡片
├── scripts/build-nexus-ipa.sh  # 构建未签名 IPA
├── dist/                       # IPA + SHA-256
├── README.md                   # 本文件
├── RELEASE_NOTES.md            # v0.4.0 发布说明
├── USER_ACTIONS.md             # 每日用户操作清单
├── GITHUB_DELIVERY.md          # GitHub 交付状态与发布步骤
└── THIRD_PARTY_NOTICES.md / THIRD_PARTY_LICENSES/
```

## 10. 与 A 线契约的差异说明

A 线契约 v1 的主入口描述是网关 `/`（dsh-mobile 手机布局）。本版依据用户 2026-12-25 01:28 最新指令，改为 **`/?frontend=stock`（完整桌面前端）**，并强制桌面视口；配对/会话/多实例/安全边界仍按契约 v1 执行。请 A 线在联合验收时以 stock 入口为准，并完成第 5 节配合项。
