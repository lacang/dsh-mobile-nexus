# GitHub 交付说明（A 线插件）

- 目标仓库名：`dsh-mobile-nexus`（新建仓库，与 B 线 iPhone App 分开；App 仓库由 B 线交付）
- 本地仓库：`dsh-mobile-app/dsh/`（已 `git init -b main` 并提交）
- 版本：`v0.1.0`
- Release 资产（本地已生成）：`dsh-mobile-app/release/`

## 当前状态

**本地已完成，GitHub 推送被认证阻塞。**

| 检查 | 结果 |
| --- | --- |
| `git` 可用 | ✅ Apple Git 2.39.5 |
| `gh` CLI | ❌ 未安装（`gh: command not found`） |
| GitHub HTTPS 凭据 | ❌ `git credential fill` 无凭据 |
| GitHub SSH 认证 | ❌ `id_vault` / `id_dsh_tunnel` / `tunnel_key` 均为 `Permission denied (publickey)` |
| 本地提交 | ✅ 见 `dsh-mobile-app/release/COMMIT.txt` |
| 本地 git bundle | ✅ `dsh-mobile-app/release/dsh-mobile-nexus-0.1.0.bundle` |

没有凭据时无法创建 GitHub 仓库或上传 Release；A 线不代用户登录账号或粘贴令牌。认证完成后，一个脚本即可完成推送与 Release。

## 认证完成后（用户操作）

```bash
# 方式一：安装 gh 并登录
brew install gh && gh auth login
cd /Users/xuanbo/Documents/deepseek-harness/default-workspace/dsh-mobile-app
./release/push-to-github.sh <github-owner>

# 方式二：已有可用的 SSH key / HTTPS 凭据
cd dsh-mobile-app/dsh
git remote add origin git@github.com:<github-owner>/dsh-mobile-nexus.git
git push -u origin main
gh release create v0.1.0 ../release/dsh-mobile-nexus-0.1.0.tgz ../release/dsh-mobile-nexus-0.1.0.zip \
  --title "dsh-mobile-nexus v0.1.0" --notes-file ../release/RELEASE_NOTES.md
```

`push-to-github.sh` 的逻辑：检查 `gh auth status` → 若远端不存在则 `gh repo create <owner>/dsh-mobile-nexus --public --source=. --remote=origin --push`，否则 `git push -u origin main` → `gh release create v0.1.0` 上传 `tgz`/`zip`/`sha256`。

## 仓库内容（本地 git）

- `index.js`：Host 端三条路由（`/nexus-app`、`/api/nexus-dsh/capabilities`、`/api/nexus-dsh/instance`），均显式 `auth: 'required'`。
- `client.js`：桌面完整页客户端模块（仅 Nexus 环境生效：桌面视口、移动页→stock、`nexusDsh` 桥、blob 下载保存）。
- `package.json`、`cordis.patch.yml`、`locale/`、`icon.svg`、`LICENSE`、`README.md`。
- `docs/`：`DETAIL.md`、`00-contract.md`、`01-verification.md`、`02-github-delivery.md`、`03-remote-access.md`、`90-user-actions.md`。
- `test/plugin.test.mjs`（7 项测试）。
- `evidence/`：本轮只读验证输出（已检查不含 token/Cookie/配对码）。

## 安装（给用户 / DSH 桌面）

1. DSH Desktop → **插件 → 添加插件** → 选择 `dsh-mobile-nexus` 目录（或 `git clone` 后选择本地目录）。
2. 重启 DSH Desktop（或重新组合 profile）使 Host 路由与客户端模块生效。
3. 依赖 `dsh-mobile` ≥0.9.18 已安装并启用（配对/远程通道保持原样）。
4. 回滚：在「插件」页禁用/移除 `dsh-mobile-nexus` 后重启；不涉及 `dsh-mobile` 状态，不影响既有配对。

## 不提交的内容

- `node_modules/`、`.testhome/`、任何 Cookie/token/配对码/设备记录/证书私钥。
- 临时测试日志中的登录 URL（已用 `<redacted>` 处理）。
- 上游 `dsh-mobile` 源码与 B 线 `ios/` 目录（保留在工作区，不进本仓库）。
