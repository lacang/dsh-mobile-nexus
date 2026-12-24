# 远程接入：家里 Mac 与云端 DSH

- 日期：2026-12-25（Asia/Shanghai）
- 范围：A 线只读核查与入口评估；**本轮未改动云端 nginx、容器、DSH 数据，也未改动家里实例的配对/设备/通道状态**。
- 一句话结论：家里实例的公网 HTTPS 入口（Tailscale Funnel）已验证可用；云端 DSH 已定位，但其上尚无 `dsh-mobile` 网关、没有受 iOS 信任的 HTTPS 入口，需要一次受控维护窗口完成安装与暴露。

## 1. 家里 Mac（本机）— 已验证 ✅

| 项目 | 值 |
| --- | --- |
| Origin | `https://xuanbo-mbp.tail914eaa.ts.net` |
| 通道 | `dsh-mobile` 远程 provider=`origin`（Tailscale Funnel → 本机） |
| 网关版本 | `dsh-mobile 0.9.18` |
| 实例 instanceId | `7b6e00d2f9edc903397e316a0fb414c375eb4902c0bf49d3f7e83a905d292011` |
| 完整桌面前端 | `https://xuanbo-mbp.tail914eaa.ts.net/?frontend=stock`（未配对返回 401，不绕过认证） |

只读验证（2026-12-25 01:41 CST，原始输出见 `evidence/2026-12-25-home-remote.txt`）：

```text
GET /mobile-access/health     -> 200 {"ok":true}
GET /mobile-access/metadata   -> 200 {"version":1,"pluginVersion":"0.9.18","minimumAndroidAppVersion":"0.2.2","discoveryProtocol":1}
GET /mobile-access/discovery  -> 200 {"deviceName":"MacBook-Pro","origin":"https://xuanbo-mbp.tail914eaa.ts.net","port":3444,"protocol":1,"instanceId":"7b6e...2011"}
GET /mobile-access/pair       -> 404（当前没有打开配对窗口，符合协议）
GET /?frontend=stock          -> 401（未配对请求被网关拦截）
```

配对窗口打开时，电脑端 DSH「移动访问 → 生成配对二维码」会给出 `<origin>/mobile-access/pair#instance=…&token=…` 的一次性配对链接（2 分钟有效）。App 扫码后加载该链接，用户点一次「配对」，再进入 `/?frontend=stock`。现有 4 台远程设备保持不动。

## 2. 云端 DSH — 已定位，未改动

只读核查对象：`c152server`（SSH 配置 `HostName 120.53.91.20`，用户 `ag`，密钥 `~/.ssh/id_vault`）；同一台机器也是 tailnet 节点 `vm-0-16-ubuntu.tail914eaa.ts.net`（`100.85.55.62`，`tailscaled` 为 active）。

已核实事实（2026-12-25 01:40–01:45 CST）：

- 云端 DSH 运行在 Docker 容器 `hermes-gateway` 内，容器 IP `172.17.0.2`，进程为：
  `node /opt/data/.dsh_npm/bin/dsh web --host 172.17.0.2 --port 3080 --no-open`。
- 容器内 `/opt/data/.dsh`（宿主 `/opt/hermes-agent/data/.dsh`）是 DSH 数据目录，`profiles/` 下有 `acp`、`c152-feiyu-lab`、`headless`、`sdk`、`sdk-minimal`、`web`。`web` profile 装的是**另一款**移动插件 `@dsh-mobile/mobile-remote 3.5.0`（以及 `@xmanrui/dsh-im` 等），**没有**安装 `saya-ch/dsh-mobile`（`node_modules/dsh-mobile` 不存在）。
- 宿主 nginx `/etc/nginx/conf.d/deploy.conf` 第 406–415 行把 `http(s)://120.53.91.20/dsh/` 反代到 `http://172.17.0.2:3080/`；`ss` 未发现宿主监听 3080/3444/50924，3080 仅容器内可达。
- 探测结果：

| 入口 | 结果 | 说明 |
| --- | --- | --- |
| `http://120.53.91.20/dsh/` | `401` | 路径前缀入口可达，但明文 HTTP，不能用于 iOS 配对/登录 |
| `https://120.53.91.20/dsh/` | TLS 证书不受本机信任 | 443 是 C152 固定证书体系，不能给 App 用 |
| `https://120.53.91.20:8082/nexus/` | `200`（JSON 服务） | 另一套 Nexus 服务（非 DSH Mobile）；`/nexus/mobile-access/*` 返回 404 `{"detail":"Not Found"}` |
| `https://120.53.91.20:8082/` | `302 → :10443/nexus/` | 同样不是 DSH Mobile 网关 |
| 云端 `172.17.0.2:3080/`（容器内） | `401` | DSH 正常鉴权 |
| 云端 `172.17.0.2:3080/mobile-access/health`（容器内） | `404` | 没有 `saya-ch/dsh-mobile` 网关（3082/3095/3096 同样 404） |

结论：云端目前**没有** `saya-ch/dsh-mobile` 的 `/mobile-access/*` 端点（只有另一款 `@dsh-mobile/mobile-remote`），也没有可被 iOS 信任的 HTTPS 根入口；不能直接把 `http://120.53.91.20/dsh/` 当 Nexus 实例使用。已有 `/dsh/`、`:8082/nexus/` 与 `mobile-remote` 服务保持原样，不做改动。

## 3. 云端接入方案（待用户维护窗口执行）

目标：让 Nexus App 以**根 Origin** 访问云端 DSH 的完整桌面前端（`/?frontend=stock`）、配对（`/mobile-access/pair`）与元数据（`/api/nexus-dsh/*`），且不破坏现有 Hermes / nginx / C152 / worldmonitor 服务。

### 方案 A（推荐）：Tailscale Serve/Funnel + 独立端口

1. 在云端 DSH 的 `web` profile 安装 `dsh-mobile`（≥0.9.18）与 `dsh-mobile-nexus`（本仓库插件），重启该 DSH 进程（先确认其拉起方式；维护窗口内进行）。安装前先评估与现有 `@dsh-mobile/mobile-remote` 的共存/端口占用（两者都服务手机端；必要时在维护窗口只保留一个移动入口，不要影响已依赖 `mobile-remote` 的客户端）。
2. 为 `dsh-mobile` 配置远程通道（`origin` 或 `tailscale`），监听一个独立本地端口（例如 3444，避开现有 3080/3082/3095/3096/9119），**不要**复用 C152 443/80 证书与现有 nginx server 块。
3. 用 Tailscale Serve（或 Funnel）把 `https://vm-0-16-ubuntu.tail914eaa.ts.net` 暴露到该端口；证书由 Tailscale 自动签发、iOS 信任，无需自签或 IP 证书。tailnet 内设备可访问；若需公网再加 Funnel。
4. 在 Nexus App 中新增实例 `https://vm-0-16-ubuntu.tail914eaa.ts.net`，走正常配对窗口/配对码流程。
5. 验收：`/mobile-access/health|metadata|discovery` 200；未配对 `/?frontend=stock` 401；配对后加载完整桌面页且含 `dsh-mobile-nexus/client.js`；`/api/nexus-dsh/capabilities` 200；现有 `http://120.53.91.20/dsh/` 与 `:8082/nexus/` 行为不变。

### 方案 B（备选）：公网域名 + 受信 CA 反代

- 给云端 DSH Mobile 网关绑定公网域名（不要用裸 IP），由 nginx/托管反代终止 TLS（Let's Encrypt 或等价公信 CA），反代必须保留 `Host`、`Upgrade`/WebSocket、`X-Forwarded-*`，不得剥离 `Origin`/`Sec-Fetch-*`，不得关闭 dsh-mobile 的认证/CSRF。
- 网关仍应挂在**根路径**（`https://<host>/`），不要挂在 `/dsh/` 这类子路径下：配对页、`/?frontend=stock`、`/mobile-access/*`、`/api/nexus-dsh/*` 都按根路径设计。

### 明确不做

- 不用自签证书、`https+insecure`、关闭 ATS 或“忽略证书错误”。
- 不改 C152 的 443 证书、不抢 80/443 既有站点、不关闭/降级 nginx 上现有认证。
- 不在本轮修改云端文件系统状态；不在未确认拉起方式前重启容器内的 DSH 进程。

## 4. 复现命令（只读）

```bash
# 家里
for p in health metadata discovery; do curl -sS -m 10 "https://xuanbo-mbp.tail914eaa.ts.net/mobile-access/$p"; echo; done
curl -sS -m 10 -o /dev/null -w '%{http_code}\n' "https://xuanbo-mbp.tail914eaa.ts.net/?frontend=stock"

# 云端（只读）
ssh -i ~/.ssh/id_vault ag@120.53.91.20 \
  'sudo -n docker exec hermes-gateway ps aux | grep "dsh web" | grep -v grep; \
   sudo -n grep -n "proxy_pass http://172.17.0.2:3080" /etc/nginx/conf.d/deploy.conf; \
   curl -sS -m 5 -o /dev/null -w "%{http_code}\n" http://172.17.0.2:3080/'
```
