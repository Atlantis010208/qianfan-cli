# qianfan-cli 🚀

小红书千帆客服聊天记录导出命令行工具。

> 通过模拟千帆桌面端 API 请求，自动拉取并导出客服历史对话数据，支持按天/月/年筛选活跃用户并拉取其全部历史消息。

## ✨ 功能特性

| 功能 | 说明 |
|------|------|
| 🔐 交互式配置 | 引导录入抓包获取的 Cookie / Authorization 鉴权信息 |
| 📋 会话列表 | 自动拉取所有会话，显示用户名、userId、appCid 映射 |
| 📅 按时间批量拉取 | 支持 `today` / `month` / `year` / `all` 筛选活跃用户 |
| 📜 全量历史消息 | 对每个用户拉取全部历史消息，不限日期范围，自动翻页到底 |
| 🔍 用户消息过滤 | `parse` 命令或 `--format csv` 自动过滤客服/系统/机器人消息，只保留用户发送的内容 |
| 📊 多格式导出 | JSON 原始数据 / CSV 用户聊天记录（用户名合并显示） |
| 🛡️ 智能限流 | 请求间随机休眠 1~3 秒，内置 429 风控自动重试（最多 3 次） |
| 🖥️ 客户端伪装 | 请求头像素级模拟 Electron 桌面客户端 |

## 📦 安装

### 环境要求

- **Node.js** >= 16
- **npm** >= 7

### 安装步骤

```bash
# 克隆项目
git clone https://github.com/Atlantis010208/qianfan-cli.git
cd qianfan-cli

# 安装依赖
npm install

# 注册全局命令（可选，注册后可直接使用 qianfan-cli 命令）
npm link
```

安装完成后，你可以选择两种方式运行：

```bash
# 方式一：直接运行
node src/index.js <command>

# 方式二：全局命令（需要先执行 npm link）
qianfan-cli <command>
```

> 以下示例统一使用 `qianfan-cli`，如未注册全局命令请替换为 `node src/index.js`。

## 🔧 使用前准备：抓包获取凭证

使用 **Fiddler** / **Charles** / **浏览器 DevTools** 打开千帆桌面端，捕获对 `edith.xiaohongshu.com` 的请求。

从任意请求头中提取以下两个字段：

| 字段 | 说明 | 示例 |
|------|------|------|
| **Cookie** | 完整的 Cookie 字符串 | 包含 `a1`, `webId`, `acw_tc` 等 |
| **Authorization** | 鉴权令牌 | 格式如 `a1:Ck4F...` |

> 💡 **无需手动查找 userId**！工具会自动拉取会话列表，获取所有用户信息。

## 📖 命令一览

| 命令 | 说明 |
|------|------|
| `init` | 交互式录入鉴权信息（Cookie + Authorization） |
| `status` | 查看当前配置状态 |
| `list` | 列出所有会话（用户名、userId、appCid） |
| `history` | 拉取指定会话的聊天记录 |
| `today` | 筛选今天活跃用户，拉取其全部历史消息 |
| `month` | 筛选指定月份活跃用户，拉取其全部历史消息 |
| `year` | 筛选指定年份活跃用户，拉取其全部历史消息 |
| `all` | 拉取所有会话的全部历史消息（不限日期） |
| `parse` | 解析已导出的 JSON 文件，过滤用户消息，导出 CSV |

## 🚀 快速开始

### Step 1：初始化配置

```bash
# 交互式录入鉴权信息
qianfan-cli init

# 强制覆盖已有配置
qianfan-cli init -f
```

### Step 2：查看会话列表

```bash
# 列出所有会话（默认前 50 个）
qianfan-cli list

# 显示更多
qianfan-cli list --limit 200
```

输出示例：

```
📋 会话列表:

  序号  | 用户ID                   | appCid          | 昵称           | 最后活跃时间
  --------------------------------------------------------------------------------------
     1  | 5fbcca5f00000000010...   | $3$MSMyIz...    | 买家A          | 2026-03-30 03:44
     2  | 6812345678000000001...   | $3$NzQzMj...    | 买家B          | 2026-03-29 10:15
```

### Step 3：批量拉取聊天记录

```bash
# 拉取 3 月份活跃用户的全部历史消息（导出 JSON）
qianfan-cli month --date 2026-03

# 直接导出为 CSV（自动过滤，只保留用户消息）
qianfan-cli month --date 2026-03 --format csv

# 只拉取前 10 个用户
qianfan-cli month --date 2026-03 --format csv --limit 10

# 拉取今天活跃用户
qianfan-cli today --format csv

# 拉取全年活跃用户
qianfan-cli year --date 2026

# 拉取所有会话的全部历史（数据量大，建议配合 --limit）
qianfan-cli all --limit 50

# 指定输出目录
qianfan-cli month --date 2026-03 --output ./data
```

### Step 4：解析 JSON 导出 CSV（可选）

如果已经用 JSON 格式导出了数据，可以用 `parse` 命令单独提取用户消息：

```bash
qianfan-cli parse --input ./output/qianfan_2026年03月_xxx.json

# 指定输出路径
qianfan-cli parse --input ./output/data.json --output ./result.csv
```

### 拉取指定用户的聊天记录

```bash
# 通过 appCid 拉取（可从 list 命令获取）
qianfan-cli history --cid <appCid>

# 指定日期范围
qianfan-cli history --cid <appCid> --start 2026-01-01 --end 2026-03-31

# 导出为 CSV
qianfan-cli history --cid <appCid> --format csv
```

### 查看配置状态

```bash
qianfan-cli status
```

## 📂 项目结构

```
qianfan-cli/
├── src/
│   ├── index.js               # CLI 入口 & 命令注册
│   ├── config.js              # 凭证配置管理
│   ├── apiClient.js           # 消息 API 请求 & 请求头伪装
│   ├── sessionClient.js       # 会话列表 API
│   ├── paginator.js           # 分页调度 & 自动翻页
│   ├── batchFetcher.js        # 批量拉取调度（筛选会话 + 逐用户拉取）
│   ├── messageParser.js       # 消息解析 & 用户消息过滤
│   ├── throttler.js           # 限流与随机延迟
│   └── exporter.js            # JSON / CSV 导出
├── output/                    # 默认数据输出目录
├── docs/                      # 项目文档
├── package.json
└── README.md
```

## 🛠️ 技术栈

| 依赖 | 用途 |
|------|------|
| [axios](https://github.com/axios/axios) | HTTP 请求 |
| [commander](https://github.com/tj/commander.js) | CLI 框架 |
| [inquirer](https://github.com/SBoudrias/Inquirer.js) | 交互式命令行 |
| [ora](https://github.com/sindresorhus/ora) | 加载动画 |
| [chalk](https://github.com/chalk/chalk) | 终端彩色输出 |
| [dayjs](https://github.com/iamkun/dayjs) | 日期处理 |
| [json2csv](https://github.com/zemirco/json2csv) | CSV 导出 |

## ⚠️ 异常处理

| 状态码 | 含义 | CLI 行为 |
|--------|------|----------|
| 200 | 成功 | 解析数据，继续翻页 |
| 401/403 | 凭证过期 | 终止并提示重新执行 `init` |
| 429 | 风控触发 | 强制休眠 60 秒后重试（最多 3 次） |

## 📄 导出格式说明

### JSON 格式

导出所有原始消息数据，包含系统消息、客服消息、用户消息等全部内容，适合二次开发或数据分析。

### CSV 格式

自动过滤，**只保留用户发送的消息**，字段如下：

| 字段 | 说明 |
|------|------|
| 用户名 | 同一用户只在第一行显示，后续行留空（方便合并单元格） |
| 聊天内容 | 解析后的纯文本内容（图片显示为 `[图片]`，商品显示为 `[商品信息]`） |
| 发送时间 | 格式 `YYYY-MM-DD HH:mm:ss` |

## 🔒 安全提示

- 鉴权凭证保存在本地 `~/.qianfan-cli/config.json`，**不会上传到任何服务器**
- Cookie 和 Authorization 有时效性，过期后需重新抓包执行 `init`
- 请勿将 `config.json` 提交到版本控制中（已在 `.gitignore` 中排除）

## ⚖️ 免责声明

本项目仅供学习研究与个人数据备份用途。使用者需自行确保使用行为符合相关平台的服务条款和法律法规。作者不对因使用本工具产生的任何问题承担责任。

## 📃 License

[MIT](LICENSE)
