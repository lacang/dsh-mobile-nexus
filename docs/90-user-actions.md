# 每日用户操作清单（DSH 手机端 A/B 线）

> 约定：需要用户扫码、授权、付款、硬件操作或视觉验收的事项集中列在这里，在用户指定时段处理；不阻塞其余工程推进。**不要在本文件记录任何配对码、令牌、Cookie、私钥或密码。**

## 待用户操作（按优先级）

1. **GitHub 交付授权（唯一剩余外部阻塞）**
   - 当前状态（2026-12-25 07:25）：工作区内置 `dsh-mobile-app/tools/gh/bin/gh` v2.108.0 已就绪，但 **gh 未登录**、`GITHUB_TOKEN`/`GH_TOKEN` 未设置、无 HTTPS/SSH 凭据；尚未创建插件或 App 仓库。
   - 只需用户完成**一次**认证（二选一）：
     ```bash
     cd /Users/xuanbo/Documents/deepseek-harness/default-workspace/dsh-mobile-app
     # 方式 A（推荐）：浏览器/设备码登录一次
     tools/gh/bin/gh auth login --hostname github.com --git-protocol https --web
     # 方式 B：用已有 token（只在本机终端设置；不要粘贴到聊天/写入仓库或脚本）
     read -rsp 'GH_TOKEN: ' GH_TOKEN && export GH_TOKEN
     ```
   - 登录后两条一键推送命令（默认 owner = `gh api user --jq .login`，仓库名分别为 `dsh-mobile-nexus` 与 `nexus-dsh`）：
     ```bash
     ./release/push-to-github.sh                 # A 线插件 → <owner>/dsh-mobile-nexus（默认 public）
     cd ios && ./scripts/publish-github.sh       # B 线 App → <owner>/nexus-dsh（默认 private）
     ```
   - 如需指定已有仓库或其他名字：`./release/push-to-github.sh <owner>/<repo>`、`cd ios && ./scripts/publish-github.sh <owner>/<repo>`（例如 `SuperAllenYao/dsh-m`；仅当它就是投放目标或为空仓库时使用，脚本不会强推/强改已有 tag）。
   - 认证完成后先 `tools/gh/bin/gh auth status` 自查；不需要在聊天中发送 token。详细说明见 `docs/02-github-delivery.md`。
2. **家里 DSH 配对（真机验收 / App 联调）**
   - 在电脑端 DSH「移动访问」选择 `https://xuanbo-mbp.tail914eaa.ts.net` 通道，打开配对窗口并生成二维码（2 分钟有效）。
   - 用 Nexus App 扫码 → 点一次「配对」→ 进入 `/?frontend=stock`。
   - 说明：配对窗口关闭时 `/mobile-access/pair` 为 404，属正常；不要撤销现有设备。
3. **云端 DSH 维护窗口（方案 A）**
   - 授权在 `hermes-gateway` 容器的云端 DSH `web` profile 安装 `dsh-mobile` + `dsh-mobile-nexus`，并确认云端 DSH 进程的拉起/重启方式。
   - 授权配置独立端口的 Tailscale Serve/Funnel，入口为 `https://vm-0-16-ubuntu.tail914eaa.ts.net`（不改现有 `/dsh/`、`:8082/nexus/`、C152 443 证书）。
   - 维护窗口内云端 DSH 会有一次短暂重启。
4. **Apple 签名 / 推送（若启用原生推送）**
   - 付费 Apple Developer Team 的签名证书与描述文件由 B 线负责；APNs `.p8`、Team ID/Key ID/Bundle ID 只在电脑端「移动访问 → iOS App 推送」配置，对应 Nexus Bundle ID。
5. **真机验收**
   - 按 `docs/00-contract.md` 第 8 节逐项走查完整桌面前端：所有按钮、插件市场、设置、面板、插件、新对话、横屏、语音、相机、文件上传/下载、外链确认、证书拒绝、多实例切换、云端实例。
6. **云端 DSH 账号登录（如需要）**
   - 云端完整桌面页若要求 DSH 登录/模型凭据，由用户在页面内完成登录或粘贴配置；A 线不代做账号登录/令牌粘贴。

## 已由 A 线完成、无需用户操作

- 插件源码、测试、README、契约、验证记录、本地 git 仓库、Release 压缩包与 SHA256（见 `dsh-mobile-app/release/`）。
- 家里实例只读健康检查与 `/?frontend=stock` 未配对 401 验证。
- 云端 DSH 只读定位与入口评估（未改动云端）。

## 每日固定时段建议

- 建议在每天用户指定时段集中处理：先做 GitHub 授权与推送（若尚未完成），再做配对扫码/云端维护窗口/真机验收，避免中断正在运行的工程任务。
