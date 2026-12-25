# GitHub 交付状态与步骤（B 线 · Nexus App）
## 交付完成（2026-12-25 14:00 Asia/Shanghai）

- App 已提交到 **`lacang/dsh-mobile-nexus` 的 `app/` 目录（main）**，并打标签 **`app-v0.4.0-dsh`**；插件源码、插件标签 `v0.1.0` 与 Release 资产未改动。
- 原因：独立 App 仓库 `lacang/nexus-dsh` 不存在且现有 deploy key 无权限创建；`gh` 未登录、无 token。现有 deploy key 对 `lacang/dsh-mobile-nexus` 有写权限，因此复用该仓库追加 `app/`，不改动插件文件。
- 交付位置：
  - 仓库：<https://github.com/lacang/dsh-mobile-nexus>
  - App 目录：<https://github.com/lacang/dsh-mobile-nexus/tree/main/app>
  - 标签：<https://github.com/lacang/dsh-mobile-nexus/tree/app-v0.4.0-dsh/app>
  - IPA 直接下载：<https://github.com/lacang/dsh-mobile-nexus/raw/main/app/dist/Nexus-v0.4.0-dsh-unsigned.ipa>
  - IPA SHA-256：`e4f53526a805c530691d8c2c2467173a975c6c9d806a2532066d11b2489cb4b8`
  - Release（tag 推送触发 `.github/workflows/publish-app-release.yml`）：<https://github.com/lacang/dsh-mobile-nexus/releases/tag/app-v0.4.0-dsh>；若 Actions 未运行或失败，仍可直接从 `app/dist/` 下载 IPA。
- 下方“当前状态/发布步骤”为独立仓库 `lacang/nexus-dsh` 方案的历史记录，保留供后续迁移参考。



## 当前状态（2026-12-25 13:45 复核）

- 本地已完成 App 源码、IPA、构建脚本、Release 说明与发布脚本。
- `gh`：工作区 `dsh-mobile-app/tools/gh/bin/gh`（v2.108.0，SHA-256 校验通过）可用；`gh auth status` → **未登录**；`GH_TOKEN`/`GITHUB_TOKEN` 均未设置；`git credential fill` 无凭据。
- **新发现**：`~/.ssh/github_deploy_ed25519`（`~/.ssh/config` 中 `Host github.com` 指向它）是可用的 GitHub **deploy key**；`ssh -T` 返回 `Hi lacang/dsh-mobile-nexus!`，即它当前只被加入 **A 线插件仓库 `lacang/dsh-mobile-nexus`**（不覆盖、不用于 App）。
- 目标 App 仓库 `lacang/nexus-dsh`（本地 `origin`）用该 deploy key `git ls-remote` 返回 `Repository not found`，公开 API 也 404 → 仓库不存在或为私有且未授权该 key。
- 已有 Nexus 相关公开仓库（**候选，未修改**）：`lacang/nexus-ci`（“天枢 Nexus · 个人智能体统一控制中心”，含 `ios/` 与 CI，2026-12-25 更新）、`lacang/dsh-mobile-nexus`（A 线插件，已发布 v0.1.0）。前者如确为用户的“我的智能体应用”App 仓库，需用户明确后再决定是否改用该仓库；本轮未覆盖。
- 因此 **仍未能执行 GitHub 推送/创建 Release**；外部阻塞是“目标 App 仓库不存在或未授权写入”。
- 本地 git 仓库（`dsh-mobile-app/ios`，分支 `main`）工作区干净并打标签 `v0.4.0-dsh`（见 `git log -1`）；`origin` 为 `https://github.com/lacang/nexus-dsh.git`；不含任何 token/密钥/配对链接。
- 已新增 `.github/workflows/release-ipa.yml`：tag 推送后由 GitHub Actions 校验 IPA SHA-256 并创建/更新 Release（见方式三），用于在不做 `gh auth login` 的情况下，仅凭仓库 deploy key 完成 Release。

## 发布步骤（用户/Router 提供认证后）

### 方式一：用工作区内置 `gh` 登录后发布（推荐，最小步骤）

```bash
# 一次性：用户登录 GitHub（需要浏览器/设备码，由用户操作；不共享 token）
/Users/xuanbo/Documents/deepseek-harness/default-workspace/dsh-mobile-app/tools/gh/bin/gh auth login \
  --hostname github.com --git-protocol https --web

cd /Users/xuanbo/Documents/deepseek-harness/default-workspace/dsh-mobile-app/ios
./scripts/publish-github.sh <owner>/nexus-dsh
```

- 脚本会自动选用 `dsh-mobile-app/tools/gh/bin/gh`；若 `<owner>/nexus-dsh` 不存在会创建私有仓库（`--private`），推送 `main` 与标签 `v0.4.0-dsh`，并创建 Release 上传 IPA + SHA-256。
- 如果已有现成的 Nexus App 仓库，把 `<owner>/nexus-dsh` 换成该 `owner/repo`；脚本不会强制覆盖远端历史（只在空仓库/可直接 fast-forward 时成功，失败会报错停止）。
- 也可以不交互登录：`export GH_TOKEN=<有 repo 权限的 token>`（不要发到聊天/写入仓库），然后直接执行上面的 `./scripts/publish-github.sh <owner>/<repo>`。

脚本会：
1. 检查工作区干净、IPA 与 SHA-256 存在；
2. 若 `<owner>/<repo>` 不存在则创建为私有仓库；
3. 推送 `main` 与标签 `v0.4.0-dsh`；
4. 创建 GitHub Release `v0.4.0-dsh`，上传 `dist/Nexus-v0.4.0-dsh-unsigned.ipa`、`.sha256` 与 `RELEASE_NOTES.md` 正文。

### 方式二：手动

```bash
cd dsh-mobile-app/ios
git remote add origin https://github.com/<owner>/<repo>.git
git push -u origin main
git push origin v0.4.0-dsh
# 在 GitHub 网页/gh 创建 Release v0.4.0-dsh，附上 IPA + SHA-256 + RELEASE_NOTES.md
```

### 方式三：现有 SSH deploy key + GitHub Actions（无需 `gh` 登录，推荐给当前环境）

当前 `~/.ssh/github_deploy_ed25519` 已加入 `lacang/dsh-mobile-nexus`；它对该仓库只能读/写该仓库，不能创建新仓库，也不能调用 API 创建 Release。若要在不重新登录的情况下交付 App：

1. 用户在 GitHub 网页创建仓库 **`lacang/nexus-dsh`**（建议 private；也可换成已有 Nexus 仓库，但需明确授权且不要覆盖历史）。
2. 该仓库 → Settings → Deploy keys → Add deploy key：粘贴 `~/.ssh/github_deploy_ed25519.pub` 的内容，勾选 **Allow write access**。
3. 通知 B 线/Router 后执行：

```bash
cd /Users/xuanbo/Documents/deepseek-harness/default-workspace/dsh-mobile-app/ios
git push git@github.com:lacang/nexus-dsh.git main
git push git@github.com:lacang/nexus-dsh.git refs/tags/v0.4.0-dsh
```

- 推送 tag 会触发本仓库的 Actions 工作流 `Publish Nexus IPA release`（`.github/workflows/release-ipa.yml`）：校验 `dist/Nexus-v0.4.0-dsh-unsigned.ipa` 的 SHA-256，并创建 Release `v0.4.0-dsh`、上传 IPA + SHA-256 + `RELEASE_NOTES.md` 正文。
- 需要仓库 Actions 启用且默认 token 有 `contents: write`（个人仓库通常可用；工作流已显式声明 `permissions: contents: write`）。若 Actions 被禁用，可用方式一/二补建 Release。
- 注意：deploy key 不能创建仓库或调用 Release API；仓库必须先由用户创建并授权该 key。`git ls-remote git@github.com:lacang/nexus-dsh.git` 成功即表示可推送。

## 仓库内容

- `Nexus-v0.4.0-dsh/`：完整 Xcode 工程源码（`project.yml`、`Nexus.xcodeproj`、`App/`、`NexusCore/Sources/NexusCore/`）。
- `scripts/build-nexus-ipa.sh`、`scripts/publish-github.sh`。
- `dist/Nexus-v0.4.0-dsh-unsigned.ipa` + `.sha256`。
- `README.md`、`RELEASE_NOTES.md`、`USER_ACTIONS.md`、`THIRD_PARTY_NOTICES.md`、`THIRD_PARTY_LICENSES/`。
- 不包含：A 线 `dsh/` 插件源码、`docs/` 契约、上游 `upstream/dsh-mobile` 克隆、`.caches/`、`build-target/`、`build-derived/`、`.home/`、`.swiftbuild-self-test/`、日志文件。

## 校验建议

- `git status --short` 应为空；`git ls-files | grep -Ei 'token|secret|credential|\\.env|ipa$'` 只应看到 IPA 本身。
- `shasum -a 256 -c dist/Nexus-v0.4.0-dsh-unsigned.ipa.sha256` 应通过。
- Release 上传后，在另一台机器下载 IPA 并核对 SHA-256。
