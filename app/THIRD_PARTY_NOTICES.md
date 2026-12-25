# Third-party notices / 第三方声明

Nexus（天枢）v0.4.0 的 DSH 集成部分在设计上参考并复用了上游 **dsh-mobile** 项目的以下公开内容：

- 仓库：<https://github.com/saya-ch/dsh-mobile>（本轮检出提交 `c1d7ea3cf0933d62c99c87e0ddc1d1e3580b6545`）
- 许可证：Apache License 2.0（全文见 `THIRD_PARTY_LICENSES/dsh-mobile-LICENSE.txt`）
- 参考内容：
  - iOS 外壳 `apps/ios/DSHMobilePreview/GatewayOrigin.swift` 的 HTTPS Origin 严格解析与比较思路（Nexus 在 `DSHPairing.swift` 中重写实现，保留 HTTPS-only、禁止 userinfo/path/query/fragment 的安全约束）。
  - `apps/ios/DSHMobilePreview/GatewayNavigationPolicy.swift` 的导航限制、错误提示与下载拒绝思路（Nexus 扩展为同源放行、外链经应用内 Safari 打开、WKDownload 下载到分享面板）。
  - `docs/IOS_SHELL.md` 中关于 iOS 证书信任、配对在网页内完成、APNs 需付费开发者团队等安全事实。
  - 配对链接格式与 `#token=` / `#key=dsh2.` 语义来自 dsh-mobile 0.9.18/0.9.19 及 A 线契约 `docs/00-contract.md`。

Nexus 自身的语音、对话、任务、设备、运维等原有功能及其源码不属于 dsh-mobile 项目。Nexus 未修改 dsh-mobile 的 npm 包或上游仓库。

> 本轮未从上游复制 Swift 源文件；若后续直接复制，请保留本声明与 Apache-2.0 许可证全文及文件头版权声明。
