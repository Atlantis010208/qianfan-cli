# 产品评估指标框架 (Metrics Framework)

## 1. 北极星指标
* **成功拉取的有效消息条数 (Total Fetched Messages)**

## 2. 核心健康度与可用性指标
* **API 请求成功率 (API Success Rate)**: HTTP 200 状态码的比例。此指标若骤降，意味着小红书更改了接口签名逻辑或 Cookie 极易过期。
* **封控触发率 (Rate Limit Trigger Ratio)**: 遭遇 429 报错的比例。用于反向调优 CLI 内部的 Sleep 休眠时间。
* **凭证平均存活周期 (Credential TTL)**: 记录从 `init` 配置完毕到第一次报 401 Unauthorized 的时间差，评估手动抓包的维护成本（例如：如果 Cookie 管一个月，那体验很好；如果两小时就过期，则产品体验差，需要规划自动登录抓取功能）。
