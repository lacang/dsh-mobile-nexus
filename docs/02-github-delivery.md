# GitHub 交付说明（A 线插件）

- 目标新仓库：`dsh-mobile-nexus`（A 线插件，默认 public；与 B 线 App 仓库分开）
- B 线 App 新仓库默认名：`nexus-dsh`（`dsh-mobile-app/ios/scripts/publish-github.sh`）
- 本地仓库：`dsh-mobile-app/dsh/`（`main` 分支，已提交）
- 版本：`v0.1.0`
- Release 资产（本地已生成）：`dsh-mobile-app/release/`
- 工作区 `gh`：`dsh-mobile-app/tools/gh/bin/gh`（v2.108.0，B 线下载并校验，**不提交进仓库**）

## 当前状态（2026-12-25 07:25 复核）

**本地与脚本已就绪，唯一阻塞是 GitHub 认证（以及目标 owner/repo 未指定）。**

| 检查 | 结果 |
| --- | --- |
| `gh` CLI | ✅ 工作区可用：`dsh-mobile-app/tools/gh/bin/gh`（v2.108.0）；不在 PATH，脚本会自动回退 |
| `gh auth status` | ❌ 未登录任何 GitHub 主机 |
| `GITHUB_TOKEN` / `GH_TOKEN` | ❌ 均未设置；`~/.config/gh`、keychain、git credential 均无凭据 |
| SSH 认证 | ❌ 现有 5 个 SSH key 对 `github.com`（22 与 443）均 `Permission denied (publickey)` |
| 已有目标仓库 | ❌ 公开 API 未发现 `dsh-mobile-nexus`；`SuperAllenYao` 下仅有 `EverPass`、`dsh-m`、`input-keyboard-releases` |
| 本地提交 | ✅ 见 `dsh-mobile-app/release/COMMIT.txt` |
| 本地 git bundle | ✅ `dsh-mobile-app/release/dsh-mobile-nexus-0.1.0.bundle` |
| 无认证干跑 | ✅ `./release/push-to-github.sh --dry-run` 只打印计划并退出 0，不调用 GitHub/git 写操作 |

A 线不代用户登录账号或处理令牌；用户只需完成**一次**登录，然后两条线各执行一条命令即可推送。

## 用户操作：二选一完成认证

工作目录：`/Users/xuanbo/Documents/deepseek-harness/default-workspace/dsh-mobile-app`

```bash
# 方式 A（推荐）：浏览器/设备码登录一次，凭据保存在本机 gh 配置中
tools/gh/bin/gh auth login --hostname github.com --git-protocol https --web

# 方式 B：用已有 GitHub token（只在当前终端本地设置，不要粘贴到聊天、不要写入仓库/脚本）
read -rsp 'GH_TOKEN: ' GH_TOKEN && export GH_TOKEN
# 需要 classic PAT 的 repo 权限；或 fine-grained PAT 具备目标仓库 Contents: Read and write（新建仓库还需 Administration: write）
```

> 方式 B 下 `gh` 会自动读取 `GH_TOKEN`；令牌不落盘到本仓库、不出现在命令行参数或日志里。登录后可用 `tools/gh/bin/gh auth status` 自查。

## 登录后：两条一键推送命令

```bash
cd /Users/xuanbo/Documents/deepseek-harness/default-workspace/dsh-mobile-app

# 1) A 线插件（默认新建 <gh登录账号>/dsh-mobile-nexus，public）
./release/push-to-github.sh
#    指定 owner / 仓库名：
# ./release/push-to-github.sh <owner>
# ./release/push-to-github.sh <owner>/<repo>
#    想默认建私有仓库：REPO_VISIBILITY=private ./release/push-to-github.sh

# 2) B 线 App（默认新建 <gh登录账号>/nexus-dsh，private；B 线脚本）
cd ios && ./scripts/publish-github.sh
#    指定已有仓库：./scripts/publish-github.sh <owner>/<repo>
```

- owner 来源优先级：命令行参数 / `GITHUB_REPO` 环境变量 → 现有 `origin` remote → `gh api user --jq .login`；仓库默认名分别为 `dsh-mobile-nexus` 与 `nexus-dsh`。
- **如果用户已有目标仓库**（例如 `SuperAllenYao/dsh-m` 或其他 Nexus 仓库）：直接把 `owner/repo` 传给脚本，例如
  `./release/push-to-github.sh SuperAllenYao/dsh-m` 或 `cd ios && ./scripts/publish-github.sh SuperAllenYao/<app-repo>`。仅当该仓库就是投放目标（或为空仓库）时使用；脚本不会强制覆盖既有历史。
- 已存在的仓库：`gh repo view` 成功后复用，不改可见性；已存在的 Release：只上传/刷新同名资产（`--clobber`），不改其它资产或说明。

## `push-to-github.sh` 行为与安全边界

1. 解析目标 `owner/repo`；若 `origin` 已指向**不同**的 GitHub 仓库则直接拒绝，避免推错仓库。
2. 检查工作区干净、未跟踪疑似密钥文件、全部 Release 资产存在且 `SHA256SUMS.txt` 校验通过。
3. 若仓库不存在则以 `public`（或 `REPO_VISIBILITY=private`）创建；不修改已有仓库可见性。
4. `git push -u origin HEAD:main`：**只允许 fast-forward**，远端分叉/受保护分支会失败停止，绝不 force-push。
5. tag `v0.1.0`：若远端 tag 已存在且指向别的提交 → 拒绝并退出；若已指向 HEAD → 保持不动；若远端尚无该 tag → 本地指向 HEAD 后普通推送（无 force）。
6. Release：不存在则 `gh release create --verify-tag`，上传 `dsh-mobile-nexus-0.1.0.tgz`、`dsh-mobile-nexus-0.1.0.zip`、`dsh-mobile-nexus-0.1.0.bundle`、`SHA256SUMS.txt`、`COMMIT.txt`；已存在则 `gh release upload --clobber` 仅刷新这些同名资产。
7. `--dry-run` / `--help` 不会调用任何 GitHub 写 API 或 git 远端写操作；无认证时普通运行会给出登录提示并退出 4（未打印任何 token）。

B 线 `ios/scripts/publish-github.sh` 已同步：自动回退工作区 `gh`、无参默认 `<gh登录账号>/nexus-dsh`、拒绝移动已存在且指向其它提交的远端 tag（旧版的 `git push -f origin <tag>` 已移除）。本次未修改 App 源码。

## 无认证验证（已执行）

```text
$ ./release/push-to-github.sh --dry-run
target: <owner>/dsh-mobile-nexus (tag v0.1.0, new-repo visibility: public)
gh: .../dsh-mobile-app/tools/gh/bin/gh (gh version 2.108.0 (2026-12-16))
auth: no
[dry-run] no GitHub or remote writes performed.
[dry-run] gh is not authenticated; after login the repository would be checked/created.
[dry-run] would push HEAD:main to origin (fast-forward only, never forced)
[dry-run] would ensure tag v0.1.0 matches HEAD and push it only if absent
[dry-run] would create/update release v0.1.0 with: dsh-mobile-nexus-0.1.0.tgz dsh-mobile-nexus-0.1.0.zip dsh-mobile-nexus-0.1.0.bundle SHA256SUMS.txt COMMIT.txt
```

此外用本地裸仓库 + 桩 `gh` 验证了：新建仓库/复用仓库、tag 不存在时创建、重复运行上传资产、远端 tag 指向其它提交时拒绝且不改写远端 tag、无 force-push。结果见 `evidence/2026-12-25-push-script-simulation.txt`。

## 手动方式（脚本不可用时）

```bash
cd dsh-mobile-app/dsh
git remote add origin https://github.com/<owner>/dsh-mobile-nexus.git
git push -u origin main
git tag v0.1.0 && git push origin v0.1.0
../tools/gh/bin/gh release create v0.1.0 ../release/dsh-mobile-nexus-0.1.0.tgz \
  ../release/dsh-mobile-nexus-0.1.0.zip ../release/dsh-mobile-nexus-0.1.0.bundle \
  ../release/SHA256SUMS.txt ../release/COMMIT.txt \
  --title "dsh-mobile-nexus v0.1.0" --notes-file ../release/RELEASE_NOTES.md
```

若目标 tag 在远端已存在，不要 force 更新；改发新版本号（例如 `v0.1.1`）并同步修改脚本中的 `TAG` 与资产文件名。

## 仓库内容（本地 git）

- `index.js`：Host 端三条路由（`/nexus-app`、`/api/nexus-dsh/capabilities`、`/api/nexus-dsh/instance`），均显式 `auth: 'required'`。
- `client.js`：桌面完整页客户端模块（仅 Nexus 环境生效：桌面视口、移动页→stock、`nexusDsh` 桥、blob 下载保存）。
- `package.json`、`cordis.patch.yml`、`locale/`、`icon.svg`、`LICENSE`、`README.md`。
- `docs/`：`DETAIL.md`、`00-contract.md`、`01-verification.md`、`02-github-delivery.md`、`03-remote-access.md`、`90-user-actions.md`。
- `test/plugin.test.mjs`（7 项测试）。
- `evidence/`：只读验证输出（已检查不含 token/Cookie/配对码）。

## 安装（给用户 / DSH 桌面）

1. DSH Desktop → **插件 → 添加插件** → 选择 `dsh-mobile-nexus` 目录（或 `git clone` 后选择本地目录）。
2. 重启 DSH Desktop（或重新组合 profile）使 Host 路由与客户端模块生效。
3. 依赖 `dsh-mobile` ≥0.9.18 已安装并启用（配对/远程通道保持原样）。
4. 回滚：在「插件」页禁用/移除 `dsh-mobile-nexus` 后重启；不涉及 `dsh-mobile` 状态，不影响既有配对。

## 不提交的内容

- `node_modules/`、`.testhome/`、任何 Cookie/token/配对码/设备记录/证书私钥、`GH_TOKEN`。
- 临时测试日志中的登录 URL（已用 `<redacted>` 处理）。
- `tools/gh` 二进制、上游 `dsh-mobile` 源码与 B 线 `ios/` 目录（保留在工作区，不进 A 线仓库）。
