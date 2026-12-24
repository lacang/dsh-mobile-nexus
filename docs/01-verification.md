# A 线验证记录（2026-12-25）

- 对象：`dsh-mobile-nexus` v0.1.0（`dsh-mobile-app/dsh`）
- 环境：macOS 本机；DSH Desktop `0.3.0-rc.4`（`dsh --version`）；已装 `dsh-mobile 0.9.18`；上游源码 `saya-ch/dsh-mobile@c1d7ea3`（0.9.19）。
- 证据文件：`evidence/2026-12-25-plugin-isolated.txt`、`evidence/2026-12-25-home-remote.txt`。

## 1. 单元与协议测试

命令：`node --test test/*.test.mjs`（在 `dsh-mobile-app/dsh` 下，Node 24）。

结果：**7/7 通过**（2026-12-25 01:41 CST）。覆盖：

- 注册 3 条 exact 路由，且均显式 `auth: 'required'`、可释放；
- `GET /nexus-app` → `302 /?frontend=stock`（非 GET/HEAD 为 405）；
- `capabilities()` 声明 `fullUi: true`、`uiMode: 'stock'`、`entry: '/?frontend=stock'`、`nexusDsh` 桥；
- `describeInstance()` 只读状态、不包含 token/pair；`remote.provider/enabled/publicOrigin` 读取正确；
- 客户端模块在普通浏览器中无副作用（不挂桥、不发消息）；
- Nexus 环境下挂载 `window.NexusDsh`、`window.__nexusDshReceive`，`invoke` 能收到原生回复；
- `__DSH_MOBILE_FRONTEND__ === 'dedicated'` 时跳到 `https://example.test/?frontend=stock`。

## 2. 真实 DSH 隔离实例加载（不改当前桌面 profile）

方法：用 `DSH_HOME=dsh-mobile-app/.testhome` 建隔离 profile `nexus-test`，只含 `@deepseek-ai/dsh-base`、`@deepseek-ai/dsh-web-app` 与链接的 `dsh-mobile-nexus`；用 DSH 自带 CLI 启动 `dsh --profile nexus-test --host 127.0.0.1 --port 51999 --no-open`。**未写入 `~/.dsh/profiles/desktop`，未重启当前桌面会话。**

结果（证据见 `evidence/2026-12-25-plugin-isolated.txt`）：

- 组合配置 (`--dump-config`) 出现 `id: dsh-mobile-nexus` 条目；启动时无该插件报错（仅隔离实例缺少 CUA helper 的既有告警）。
- 未认证：`/nexus-app`、`/api/nexus-dsh/capabilities`、`/api/nexus-dsh/instance` 全部 **401**。
- 用本机临时登录 token 认证后：`/nexus-app` → **302**，`Location: /?frontend=stock`，`Cache-Control: no-store`，`Referrer-Policy: no-referrer`。
- 已认证：`/api/nexus-dsh/capabilities` **200**，`fullUi:true`、`uiMode:"stock"`、`entry:"/?frontend=stock"`；`/api/nexus-dsh/instance` **200**，无令牌字段。
- 已认证加载 `/?frontend=stock`：**200**，`<title>DSH Local Build</title>`，HTML 客户端模块清单中包含 **`dsh-mobile-nexus/client.js`**（`rev=cddee2833786`），且对应 `plugins/??…` 模块包请求 **200**。

## 3. 上游 `dsh-mobile` 的 `?frontend=stock` 行为（静态核对）

在 `upstream/dsh-mobile@c1d7ea3` 中确认：

- `src/gateway.ts:3221`：仅当查询参数 `frontend=stock` 时走 `proxyMobileIndex(..., stockFrontend)`；`?frontend=stock` 保留上游 DSH 的 index 文档，不注入移动专用 boot/兼容脚本。
- `tests/gateway.test.ts:1485-1508` 断言 stock 页面不含 `__DSH_MOBILE_FRONTEND__`、不含 `/mobile-access/compat.js` 与移动 push manifest，包含 `<meta name="dsh-mobile-gateway" content="authenticated">` 与 `/plugins/layout.js`。
- 未配对请求 `/?frontend=stock` 返回 302 登录（上游测试）——与家里实例实测 401/认证拦截一致，不绕过认证。

## 4. 家里远程入口（只读）

- `health` 200、`metadata` 200（`pluginVersion 0.9.18`）、`discovery` 200（`instanceId 7b6e…2011`、`origin https://xuanbo-mbp.tail914eaa.ts.net`）。
- 配对窗口未打开时 `/mobile-access/pair` 404；`/?frontend=stock` 未配对 401。

## 5. 云端（只读）

- 已定位：`hermes-gateway` 容器内 `dsh web --host 172.17.0.2 --port 3080`；宿主 nginx `/dsh/` 反代到该地址（HTTP 401）；`web` profile 安装的是另一款 `@dsh-mobile/mobile-remote 3.5.0`，**未安装** `saya-ch/dsh-mobile`，容器内 3080/3082/3095/3096 的 `/mobile-access/health` 均 404；443 证书对 IP 不受信；`:8082/nexus/` 为其它服务。详见 `docs/03-remote-access.md` 与 `evidence/2026-12-25-cloud-readonly.txt`。

## 6. 尚未验证（不得算作已完成）

- 真实 iPhone 上 Nexus App 的 WebView 配对、`/?frontend=stock` 全功能走查、横屏/缩放、语音/相机/下载/推送（依赖 B 线 App 构建与真机）。
- 在**真实桌面 profile** 安装本插件（文件系统沙箱禁止写 `~/.dsh`，且不能使用 plugin_manager；已在隔离 DSH 实例验证加载，安装步骤见 README）。
- 经 `dsh-mobile` 网关完整配对链路下的 `/?frontend=stock`（需要用户打开配对窗口/扫码；A 线不代做登录）。
- 云端 `dsh-mobile` + HTTPS 部署（方案见 `docs/03-remote-access.md`，待维护窗口）。
- 已推送 GitHub 仓库/Release（无凭据，见 `docs/02-github-delivery.md`）。
