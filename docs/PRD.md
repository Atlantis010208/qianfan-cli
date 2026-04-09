# 产品需求文档 (PRD) - qianfan-cli (API 抓取版)

## 1. 文档信息
* **版本历史**: v2.0.0 (最终定稿：基于千帆桌面端 API 逆向)
* **文档目的**: 定义通过模拟千帆 Electron 客户端网络请求，抓取客服聊天记录的 Node.js 命令行工具。
* **相关文档引用**: Roadmap.md, User_Story_Map.md, Metrics_Framework.md

## 2. 产品概述
* **2.1 产品名称与定位**: `qianfan-cli` 是一款专为开发者与数据分析团队设计的跨平台命令行工具，用于无缝对接并导出小红书千帆客服的历史聊天数据。
* **2.2 价值主张与独特卖点(USP)**: 
  * **轻量跨平台**: 纯网络请求驱动，不依赖繁重的本地客户端文件，甚至可部署在云服务器上。
  * **高度定制**: 输出纯净的 JSON/CSV 数据，完美契合 LLM 语料训练或内部 CRM 对接需求。
  * **安全防封**: 内置智能化请求节流（Throttling）与客户端伪装机制。
* **2.4 目标平台列表**:
  * **Windows** (Node.js 16+ 环境)
  * **macOS** (Node.js 16+ 环境)
  * **Linux / Docker** (适用于服务器端 CI/CD 定时自动化抓取任务)
* **2.5 产品核心假设**: 千帆桌面端的 API 鉴权机制（Cookie + Authorization Header）在有效时长内是稳定的，且接口支持通过游标（Cursor/Offset）进行历史翻页。

## 3. 用户研究与场景
* **目标用户**: 需处理小红书千帆客服数据的数据分析师、研发工程师。
* **核心使用场景**: 开发者通过抓包工具获取一次 `Cookie` 和 `Authorization` 凭证后，输入 CLI 配置中。随后通过 `history` 命令，指定日期范围，CLI 将自动处理接口翻页，将成千上万条消息导出为结构化文件。

## 4. 产品功能需求
* **4.1 功能架构模块**
  * 身份凭证管理模块 (`init`)
  * API 通信与伪装模块 (API Client)
  * 分页调度与限流模块 (Paginator & Throttler)
  * 数据格式化与落盘模块 (Exporter)

* **4.2 核心功能详述**
  * **4.2.1 鉴权配置 (`qianfan-cli init`)**
    * **功能描述**: 引导用户录入抓包获取的鉴权信息。
    * **功能逻辑与规则**:
      * 交互式提问，要求用户分别输入：
        1. `Cookie` 字符串 (必填)
        2. `Authorization` 请求头字符串 (必填，即截图中的 `a1:Ck4...`)
        3. `User-Agent` (可选，默认使用内置的 Electron UA 模板)
      * 将信息加密或明文存入 `~/.qianfanrc`。
    * **验收标准**: 配置能正确保存且能被读取。

  * **4.2.2 数据抓取主引擎 (`qianfan-cli history`)**
    * **功能描述**: 向 `https://edith.xiaohongshu.com/api/impaas/message/user/list` 发起 POST 请求拉取数据。
    * **功能逻辑与规则**:
      * **请求头组装**: 必须严格携带用户配置的 `Cookie`, `authorization`, 并写死 `Referer: https://walle.xiaohongshu.com/` 和 `Host: edith.xiaohongshu.com`。
      * **参数支持**: `--user <userId>` (目标客服会话ID), `--start <YYYY-MM-DD>`, `--end <YYYY-MM-DD>`。
      * **自动翻页机制**: 绝大部分此类 API 会返回一个 `cursor`（游标）或 `has_more` 字段。CLI 需解析响应体，自动携带上一页的 `cursor` 发起下一次请求，直到拉取完指定日期的数据。
      * **限流保护 (Anti-Ban)**: 严禁全速并发！每次请求之间必须强制增加 1000ms - 3000ms 的随机休眠时间（Sleep）。
    * **异常处理**:
      * 遇到 HTTP 401/403：判定为凭证过期，终止程序并提示"鉴权已失效，请重新抓包并执行 init"。
      * 遇到 HTTP 429：触发风控，强制休眠 60 秒后重试。

## 5. 用户流程与交互设计

```mermaid
stateDiagram-v2
    [*] --> ManualSniff: 用户手动抓包获取 Cookie/Auth
    ManualSniff --> Init: qianfan-cli init (录入凭证)
    Init --> History: qianfan-cli history --user XXX
    History --> APIRequest: POST /api/impaas/message/user/list
    APIRequest --> CheckResponse: 解析响应
    CheckResponse --> Expired: HTTP 401 (提示重新抓包)
    CheckResponse --> Success: HTTP 200 (提取 JSON)
    Success --> CheckMore: 是否有下一页 (Cursor)?
    CheckMore --> Sleep: 有 (休眠 2 秒防封)
    Sleep --> APIRequest: 携带 Cursor 继续请求
    CheckMore --> Save: 无 (到达指定日期)
    Save --> [*]: 导出文件
```

## 6. 技术架构考量
* **推荐技术栈**: Node.js, axios (处理 HTTP 请求), inquirer (命令行交互), ora (加载动画)。
* **关键技术约束**: 必须在请求体（Body）和请求头（Headers）中做到与桌面客户端 1:1 的像素级伪装，否则极易触发小红书的 WAF 防火墙风控。
