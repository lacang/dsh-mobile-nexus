# Nexus（天枢）v0.4.0 · 完整 DSH 桌面版内嵌

发布日期：2026-12-25（Asia/Shanghai）

## 亮点

- **原生 SwiftUI App 内嵌完整桌面版 DSH**：WKWebView 加载每个实例的 `/?frontend=stock`（stock 桌面前端 / 桌面布局），不是 dsh-mobile 手机精简页，也不是 PWA/书签。
- **多实例**：云端服务器、家里 Mac 等任意多个 DSH 实例；添加 / 编辑 / 删除 / 快速切换 / 在线离线状态；每个实例独立 `WKWebsiteDataStore` + Keychain 配对凭据。
- **配对**：应用内扫码、粘贴 pairUrl、手动 https 地址 + 43 位配对码、`nexus://dsh/...` 深链；配对页前端自动填入 token。
- **完整能力**：WebSocket/SSE、文件上传（照片/相机/文件）、WKDownload 下载 + 系统分享、`navigator.share` 原生适配、剪贴板、相机/麦克风授权（仅登记 Origin）、外链确认（应用内 Safari）、HTTPS 默认证书校验。
- **桌面布局 + 横屏**：桌面 Safari UA + 1280 CSS px 视口；Info.plist 允许横屏，顶栏/菜单一键横竖屏切换。插件市场、设置、面板、插件、新对话全部来自同一套桌面前端。
- **保留原有 Nexus 功能**：首页 / 对话 / 任务 / 设备 / 运维、Face ID、消息、附件、设备运维均保留；首页与设置新增 DSH 入口卡片。

## 版本

- `CFBundleShortVersionString`: **0.4.0**
- `CFBundleVersion`: **3**
- Bundle ID: `com.tianshu.nexus`（与 0.3.1 相同，可覆盖安装保留数据）
- 最低系统：iOS 17.0（iPhone only；横屏支持）
- 产物：`dist/Nexus-v0.4.0-dsh-unsigned.ipa`（未签名；iLoader / Xcode 使用个人 Apple ID 重签）
- SHA-256：`e4f53526a805c530691d8c2c2467173a975c6c9d806a2532066d11b2489cb4b8`
- 构建方式：Xcode 26.1.1 的 `swiftc`（iPhoneOS 26.1 SDK，arm64，iOS 17.0 min，`-O`）直接编译并组装 IPA；详见 README 第 6 节。

## 新增源文件（`Nexus-v0.4.0-dsh/NexusCore/Sources/NexusCore/DSH/`）

- `DSHPairing.swift`：HTTPS Origin、配对链接（`#token=` / `#key=dsh1.` / `#key=dsh2.`）、手动地址+码、`nexus://dsh` 深链解析；文件名/MIME 清洗。
- `DSHInstanceStore.swift`：实例持久化、活跃实例、状态、Keychain、网站数据清理、深链路由。
- `DSHWebSession.swift`：WKWebView 会话、导航策略、500/404/证书错误、WKDownload、相机/麦克风、JS 对话框、注入的桌面视口 + share/clipboard 适配脚本、3 个热会话 LRU。
- `DSHFilePanel.swift`：Photos / Camera / Files 选择器（iOS 18.4+ `runOpenPanelWith`）。
- `DSHQRScanner.swift`：应用内二维码扫描。
- `DSHConsoleView.swift`：全屏控制台、顶栏、错误覆盖层、实例列表、添加/编辑、首页/设置卡片。

## 验证

- `NexusSelfTest`：51/51 通过（含 DSH 解析 18 项）；证据 `evidence/selftest.log`。
- 静态安全审计：通过（无证书绕过/ATS 例外/硬编码密钥）；证据 `evidence/static-audit.txt`。
- 未签名 IPA 构建：Xcode 26.1.1、arm64、Release `-O`；结果与 SHA-256 见 `dist/`、`evidence/build-release.log`、`README.md` 第 7 节。
- 真机安装/配对/完整桌面 DSH 走查：**待用户完成**（见 `USER_ACTIONS.md`）；未宣称真机通过。

## 已知差距

- 原生 APNs 推送未做（免费签名无法带 `aps-environment`；Web Push 在 WKWebView 不可用）。
- 未实现 `window.__DSH_MOBILE_NATIVE__` Android 桥（使用 Web 原生上传/下载 + App 自有 share/clipboard 适配器）；分享 >64 MiB 单文件会失败，下载不受此限制。
- 8 小时短会话过期后，stock SPA 可能需手动刷新一次（A 线可在网关补自动 renew）。
- 后台隐私遮罩仅系统快照；未加应用级模糊遮罩。
- iOS 17–18.3 的文件选择回退为 WebKit 系统菜单（功能可用，但非 App 三选一 UI）。
- 真机/模拟器未验证（本机无模拟器运行时）；竖屏下 1280px 桌面布局字较小，建议横屏或缩放。
