# dsh-mobile-nexus

DeepSeek Harness（DSH）插件：把**完整桌面 DSH 前端**交给 Nexus/天枢 iPhone App，并提供配对/多实例元数据与原生 WebView 桥。

> 交付基线：DSH Desktop `0.3.0-rc.4`、`dsh-mobile 0.9.18`（兼容上游 0.9.19 `?frontend=stock`）。手机端不再使用 dsh-mobile 的手机专用布局，而是承载与桌面同一套前端——所有按钮、插件市场、设置、面板、插件、新对话都在。

## 它做什么

| 能力 | 说明 |
| --- | --- |
| 完整桌面前端入口 | `GET /nexus-app` → `302 /?frontend=stock`；该页面由 dsh-mobile 网关原样返回上游 DSH index，跳过移动布局改写与移动模块选择 |
| 客户端桥接模块 | 在 DSH 页面内自动加载；仅在 Nexus App（`nexusDsh` 消息处理器或 UA `NexusDSH`）启用：桌面视口、移动页→完整桌面页兜底、`window.NexusDsh` 原生桥、blob 下载保存；桌面浏览器无副作用 |
| 能力/实例元数据 | `GET /api/nexus-dsh/capabilities`、`GET /api/nexus-dsh/instance`（均显式 `auth: 'required'`；不含令牌、配对码、设备记录） |
| 兼容层 | `window.__DSH_MOBILE_NATIVE__` / `window.dshMobileNative`（dsh-mobile Android 兼容协议）→ `nexusDsh` |

## 安装

### 方式一：DSH Desktop 插件页（推荐）

1. DSH Desktop → **插件 → 添加插件** → 选择本目录（本地目录安装 / 从 GitHub 仓库安装）。
2. 重启 DSH Desktop（或重新组合 profile），使 Host 路由与客户端模块生效。
3. 确认已安装并启用 `dsh-mobile`（≥0.9.18）并完成配对/远程通道配置（本插件不改动它）。
4. Nexus App 连接 `https://<你的 DSH Mobile Origin>/?frontend=stock`（或 `/nexus-app`）。

### 方式二：profile 手动安装（无插件管理 UI 时）

以 Desktop profile 为例（先备份 `package.json`）：

```bash
PROFILE="$HOME/.dsh/profiles/desktop"
dsh plugin --profile desktop add "link:/绝对路径/dsh-mobile-app/dsh"
# 然后在 $PROFILE/package.json 的 dsh.profile.bundles 末尾加入 "dsh-mobile-nexus"
# 重启 DSH Desktop
```

> 不要直接用 `?frontend=stock` 绕过配对：未配对请求仍被 dsh-mobile 网关拦截。

### 回滚

- 插件页：禁用或移除 `dsh-mobile-nexus` → 重启。
- 手动：从 `dsh.profile.bundles` 移除 `dsh-mobile-nexus` → `dsh plugin --profile desktop remove dsh-mobile-nexus` → 重启。
- 回滚不影响 `dsh-mobile`、现有配对、设备或远程通道。

## 接口

### `GET /nexus-app`

`302 Location: /?frontend=stock`（`Cache-Control: no-store`、`Referrer-Policy: no-referrer`）；非 GET/HEAD 返回 405。

### `GET /api/nexus-dsh/capabilities`

返回插件版本、前端入口（`/?frontend=stock`）、桥协议（`nexusDsh` / `window.NexusDsh` / `window.__DSH_MOBILE_NATIVE__`）、所需动作列表、支持的 dsh-mobile 远程通道。

### `GET /api/nexus-dsh/instance`

只读返回：`instanceId`（来自 `installation-id`）、`displayName`、`mobilePlugin {installed,version}`、`remote {provider,enabled,publicOrigin}`、`lan {configured,enabled}`、`ui {mode:"stock",entry,alias}`。不返回令牌、配对码、设备记录。

三条路由均显式声明 `auth: 'required'`，沿用 DSH 的认证；经 dsh-mobile 网关访问时同样受网关配对/会话保护。

## 客户端 JS API（仅 Nexus 内启用）

- `window.NexusDsh.invoke(action, input, options?) → Promise<value>`
- `window.NexusDsh.capabilities() → Promise<string[]>`
- `window.NexusDsh.notify(event, payload)`；`window.NexusDsh.receive(raw)` 供 App 回复
- `window.__nexusDshReceive({version:1,requestId,ok:true,value})` / `{ok:false,code,message}` 供 App `evaluateJavaScript` 调用
- 视口：默认 `width=1280`，App 可在文档启动前设置 `window.__NEXUS_DSH_VIEWPORT__`，或 URL 加 `?nexusWidth=1024`；支持双指缩放与横屏

`files.save` 协议（与 dsh-mobile Android 实现一致）：

1. `files.save.begin {name,mime,bytes}` → `{ok:true,id}`
2. `files.save.append {id,offset,data(base64)}` → `{ok:true,nextOffset}`
3. `files.save.finish {id}` → `{ok:true}`
4. `files.save.cancel {id}`（可选）

## 本地验证

```bash
# 单元/协议测试（7 项）
node --test test/*.test.mjs

# 真实 DSH 隔离实例（不改当前桌面 profile）：
# 1) 建 $DSH_HOME/profiles/<name>，bundles 含 @deepseek-ai/dsh-base、@deepseek-ai/dsh-web-app、dsh-mobile-nexus
# 2) DSH_HOME=<隔离目录> dsh --profile <name> --host 127.0.0.1 --port 51999 --no-open
# 3) 未认证 /nexus-app 应 401；登录后 302 → /?frontend=stock；
#    /api/nexus-dsh/capabilities 与 instance 应 200；?frontend=stock 的模块清单包含 dsh-mobile-nexus/client.js
```

实测结果与证据：`docs/01-verification.md`、`evidence/2026-12-25-plugin-isolated.txt`。

## 安全

- 不修改 `dsh-mobile` 与 `~/.dsh/mobile-access` 状态（只读）；不降低认证/CSRF/TLS/证书校验。
- 桌面浏览器不会因本插件改变行为（所有副作用以 Nexus 桥存在为前提）。
- 配对链接、配对码、deviceToken、Cookie、CA 私钥不进入日志、接口或仓库。
- 安装后在真实 DSH / 真机验收前，不要宣称已通过；当前验收状态见 `docs/01-verification.md`。

## 文档

- `docs/DETAIL.md`：插件详细说明
- `docs/00-contract.md`：A/B 线接口契约（配对、多实例、完整桌面前端、WebView 能力、安全边界、验收清单）
- `docs/01-verification.md`：A 线验证记录与证据
- `docs/02-github-delivery.md`：GitHub 仓库/Release 与推送步骤
- `docs/03-remote-access.md`：家里/云端 DSH 接入核查与方案
- `docs/90-user-actions.md`：每日用户操作清单

## 仓库与发布

- 目标 GitHub 新仓库：`dsh-mobile-nexus`（默认 public；`REPO_VISIBILITY=private` 可建私有仓库）
- 本地 git 已提交；一键推送脚本：`dsh-mobile-app/release/push-to-github.sh`（自动回退工作区 `dsh-mobile-app/tools/gh/bin/gh`）
- 用户只需一次认证：`tools/gh/bin/gh auth login --hostname github.com --git-protocol https --web`，或在本机终端 `export GH_TOKEN=...`（不要发到聊天/提交到仓库）
- 推送：`./release/push-to-github.sh`（自动 `<gh登录账号>/dsh-mobile-nexus`），或 `./release/push-to-github.sh <owner>/<repo>` 指定已有仓库；`--dry-run` 可查看计划
- Release 资产：`dsh-mobile-nexus-0.1.0.tgz`、`dsh-mobile-nexus-0.1.0.zip`、`dsh-mobile-nexus-0.1.0.bundle`、`SHA256SUMS.txt`、`COMMIT.txt`
- 脚本只 fast-forward 推送，不覆盖已存在且指向其它提交的 tag；详细步骤见 `docs/02-github-delivery.md`
- 用户操作清单：`docs/90-user-actions.md`

## 许可

MIT。独立实现，参考了 `saya-ch/dsh-mobile` 的公开协议（MIT）与 DSH 插件规范。
