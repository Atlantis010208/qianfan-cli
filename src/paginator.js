const dayjs = require('dayjs');
const chalk = require('chalk');
const ora = require('ora');
const { fetchMessages } = require('./apiClient');
const { randomDelay, fixedDelay } = require('./throttler');

async function fetchAllMessages(appCid, startDate, endDate) {
  const allMessages = [];
  let cursor = null;
  let pageCount = 0;
  let hasMore = true;
  let retryCount = 0;
  const MAX_RETRIES = 3;

  const startTs = startDate ? dayjs(startDate).startOf('day').valueOf() : null;
  const endTs = endDate ? dayjs(endDate).endOf('day').valueOf() : null;

  const spinner = ora({
    text: '正在拉取第 1 页数据...',
    color: 'cyan',
  }).start();

  while (hasMore) {
    try {
      pageCount++;
      spinner.text = `正在拉取第 ${pageCount} 页数据... (已获取 ${allMessages.length} 条消息)`;

      const data = await fetchMessages(appCid, cursor);

      if (!data || data.code !== 0) {
        const errMsg = data ? data.msg || '未知错误' : '空响应';
        spinner.fail(chalk.red(`API 返回异常: ${errMsg}`));
        break;
      }

      const responseData = data.data || {};
      const messages = responseData.userMessageInfos || responseData.messages || [];

      // 先读取翻页信息（在 break 之前）
      const nextCursor = responseData.nextCursor !== undefined ? responseData.nextCursor : null;
      const apiHasMore = responseData.hasMore === true;

      if (messages.length === 0) {
        break;
      }

      let reachedStart = false;
      for (const msg of messages) {
        const msgTime = msg.createAt || msg.time || msg.create_time || msg.timestamp;
        if (!msgTime) {
          allMessages.push(msg);
          continue;
        }

        const msgTs = typeof msgTime === 'number' ? msgTime : dayjs(msgTime).valueOf();

        // 消息按时间倒序：遇到比起始时间更早的消息，停止翻页
        if (startTs && msgTs < startTs) {
          reachedStart = true;
          break;
        }
        // 跳过比结束时间更晚的消息（第一页可能包含范围外的新消息）
        if (endTs && msgTs > endTs) {
          continue;
        }
        allMessages.push(msg);
      }

      // 更新游标
      cursor = nextCursor;

      // 如果已经到达起始日期之前，或者 API 说没有更多数据了，停止翻页
      if (reachedStart || !apiHasMore || cursor === null) {
        hasMore = false;
      } else {
        spinner.text = `第 ${pageCount} 页完成 (已获取 ${allMessages.length} 条)，休眠中...`;
        await randomDelay(1000, 3000);
      }

      retryCount = 0;

    } catch (error) {
      if (error.message === 'AUTH_EXPIRED') {
        spinner.fail(chalk.red('❌ 鉴权已失效！请重新抓包并执行 qianfan-cli init 更新凭证。'));
        process.exit(1);
      }

      if (error.message === 'RATE_LIMITED') {
        retryCount++;
        if (retryCount > MAX_RETRIES) {
          spinner.fail(chalk.red('❌ 多次触发风控限制，请稍后再试。'));
          process.exit(1);
        }
        spinner.warn(chalk.yellow(`⚠️ 触发风控 (429)，第 ${retryCount}/${MAX_RETRIES} 次重试，强制休眠 60 秒...`));
        await fixedDelay(60000);
        continue;
      }

      spinner.fail(chalk.red(`请求失败: ${error.message}`));
      break;
    }
  }

  spinner.succeed(chalk.green(`✅ 数据拉取完成！共 ${pageCount} 页，${allMessages.length} 条消息。`));
  return allMessages;
}

module.exports = {
  fetchAllMessages,
};
