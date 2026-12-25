# 每日用户操作清单 · B 线（Nexus / DSH 桌面版）
> **更新（2026-12-25 14:00）**：GitHub 交付已通过 `lacang/dsh-mobile-nexus` 的 `app/` 完成（tag `app-v0.4.0-dsh`，IPA 可直接下载）。下方 C 节“GitHub 访问”是独立仓库 `lacang/nexus-dsh` 的历史步骤，保留供后续迁移/独立仓库发布参考；真机安装与验收仍待用户。


> 按用户约定：需要扫码、授权、付款、硬件操作或视觉验收的事项集中在每日时段处理；不阻塞其他可并行工作。

## A. 今天/明早：安装与真机验收（必须）

1. **iPhone 连接电脑**（USB 优先），解锁并点「信任」；确认已开启开发者模式（设置 → 隐私与安全性 → 开发者模式）。
2. 打开 **iLoader**（已登录美国区 Apple ID）→ **Import IPA** → 选择：
   - `dsh-mobile-app/ios/dist/Nexus-v0.4.0-dsh-unsigned.ipa`
   - 校验 SHA-256：`cat dsh-mobile-app/ios/dist/Nexus-v0.4.0-dsh-unsigned.ipa.sha256`
3. 等待免费签名安装（7 天有效；覆盖安装保持 bundle `com.tianshu.nexus` 不变）。
4. 如系统提示：到 设置 → 通用 → VPN 与设备管理 → 信任对应 Apple ID；如提示开发者模式，按系统引导重启。
5. 打开「天枢」：
   - [ ] 原有首页 / 对话 / 任务 / 设备 / 运维 / 设置 / Face ID 仍可用。
   - [ ] 首页「DSH 桌面版控制台」卡片 → 添加实例。
6. **电脑端打开 DSH →「移动访问」→ 选择当前 HTTPS 通道 → 生成配对二维码（窗口保持 2 分钟开启）**。
7. iPhone 端任选一种添加：
   - 扫码（推荐）；或粘贴配对链接；或手动 https 地址 + 43 位配对码。
   - 家里 Mac 当前公网入口：`https://xuanbo-mbp.tail914eaa.ts.net`（配对码每次现场生成，不要提前发到聊天）。
8. 在配对页点一次「配对」；成功后应自动进入 **完整桌面版 DSH**（左侧栏 + 会话区 + 右侧面板，不是手机精简页）。
9. 真机走查（逐项打勾，未验证不写通过）：
   - [ ] 完整桌面 DSH 页面加载；会话列表/历史/新对话可用。
   - [ ] **插件市场**打开、浏览、搜索。
   - [ ] **设置**（主题、语言、通用设置、插件设置）可打开并生效。
   - [ ] 侧栏/工作区/右侧**面板**、终端、文件预览、工具调用卡片。
   - [ ] 新增/安装/启用**插件**（至少查看已装插件与市场条目）。
   - [ ] 新建对话并发送消息，流式/SSE 正常。
   - [ ] 旋转横屏；顶栏 `iphone.landscape` 按钮可切换横竖屏；桌面布局在横屏下可读可操作。
   - [ ] 文件上传：照片、相机拍照、Files 选择（iOS 18.4+ 应出现三选一菜单）。
   - [ ] 文件下载（含 blob/附件）→ 系统分享面板 → 保存到文件/分享。
   - [ ] 复制路径/文本剪贴板；iOS 粘贴确认正常。
   - [ ] 语音输入（麦克风）与拍照（相机）系统授权弹窗只出现一次，之后可用。
   - [ ] 外部链接确认弹窗 → 应用内 Safari 打开，不携带 DSH 登录态。
   - [ ] 断网/关电脑 DSH → 显示中文错误与重试；恢复后可重连。
   - [ ] 多实例：**云端实例上线后**添加第二个实例，切换后各自登录态/草稿互不串。
   - [ ] 删除/清除本地实例提示正确；不撤销电脑端设备（可在电脑端设备列表核对）。
   - [ ] 后台切回：页面保留；系统快照不显示敏感内容（可接受）。
10. 如卡片显示「证书不受信任」：不要跳过；确认使用 Tailscale Funnel 等受信任 HTTPS 入口，或在 iPhone 安装并完全信任 CA 描述文件（见 README 第 8 节）。

## B. 每 5–6 天：续签

- 打开 iLoader 刷新/重新签名 Nexus（免费账号 7 天到期，最多 3 个 App）。保持 bundle 与签名 Apple ID 不变，避免丢数据。

## C. 需要你提供的 GitHub 访问

- 目标：把 `dsh-mobile-app/ios` 代码、IPA、Release 推送到 GitHub 的「我的智能体应用 / Nexus / 天枢」App 仓库。
- 当前阻塞：本机无 GitHub 登录凭据，公开 API 未在 `xuanbo` 账号下找到该仓库（可能为私有或另一账号）。
- 请任选其一：
  1. 在电脑上执行工作区内置 gh 的登录（已放在 `dsh-mobile-app/tools/gh/bin/gh`，v2.108.0）：
     `/Users/xuanbo/Documents/deepseek-harness/default-workspace/dsh-mobile-app/tools/gh/bin/gh auth login --hostname github.com --git-protocol https --web`
     登录后告知仓库 `owner/repo`（或直接使用 `<owner>/nexus-dsh` 新建）；或
  2. 提供有效 `GITHUB_TOKEN`（需 `repo` 权限，写进本机环境变量，不要发到聊天/写入代码）；或
  3. 由你在 GitHub 网页创建空仓库后，告知地址。
- 然后执行：`cd dsh-mobile-app/ios && ./scripts/publish-github.sh <owner>/<repo>`（脚本会自动使用工作区 gh；推送代码与 tag、创建 Release 并上传 IPA + SHA-256）。
- 注意：`GITHUB_TOKEN` 不要提交到仓库；本项目已配置 `.gitignore` 排除缓存与构建临时文件。

## D. 云端 DSH 实例（A 线维护窗口）

- 云端（`hermes-gateway` 容器）安装 `dsh-mobile` 0.9.18/0.9.19 并配置隔离 HTTPS 入口；提供配对二维码或链接（不要跨渠道发送）。
- A 线完成后，在 App 中按同一流程添加，作为第二个实例验收。

## E. 可选（本轮未做）

- 原生 APNs 推送：需要付费 Apple 开发者团队、`.p8`（只放电脑端）与 Nexus 付费签名；当前免费 iLoader 签名不支持。若以后要做，通知权限/推送点击路由将按 A 线契约 4.6 接入。

## 不要做

- 不要把配对链接、二维码、配对码、Cookie、token 发到聊天、邮件或提交到 Git。
- 不要安装/信任来源不明的证书，不要使用 `https+insecure` 或关闭证书校验。
- 不要在真机验证前宣称「已通过」。
