const dayjs = require('dayjs');
const chalk = require('chalk');
const ora = require('ora');
const { fetchAllMessages } = require('./paginator');
const { fetchAllConversations, extractUserInfo } = require('./sessionClient');
const { randomDelay } = require('./throttler');

// filterStart/filterEnd: 筛选哪些会话（按最后活跃时间）
// fetchStart/fetchEnd: 拉取消息的日期范围（null 表示拉全部历史）
async function batchFetch({ filterStart, filterEnd, fetchStart, fetchEnd, label, limit = 0 }) {
  console.log(chalk.cyan(`\n🚀 千帆 CLI - 批量拉取${label}所有用户聊天记录\n`));
  if (filterStart && filterEnd) {
    console.log(chalk.white(`  筛选范围: ${filterStart} ~ ${filterEnd} 活跃的用户`));
  }
  if (fetchStart && fetchEnd) {
    console.log(chalk.white(`  消息范围: ${fetchStart} ~ ${fetchEnd}`));
  } else {
    console.log(chalk.white(`  消息范围: 全部历史`));
  }
  if (limit > 0) console.log(chalk.white(`  用户上限: ${limit}`));
  console.log('');

  // 第一步：拉取会话列表
  const spinner = ora('第 1 步：正在获取会话列表...').start();
  let conversations;
  try {
    conversations = await fetchAllConversations();
    spinner.succeed(chalk.green(`✅ 获取到 ${conversations.length} 个会话`));
  } catch (error) {
    if (error.message === 'AUTH_EXPIRED') {
      spinner.fail(chalk.red('❌ 鉴权已失效！请重新抓包并执行 qianfan-cli init 更新凭证。'));
    } else {
      spinner.fail(chalk.red(`获取会话列表失败: ${error.message}`));
    }
    process.exit(1);
  }

  // 按筛选日期过滤会话（无筛选范围时不过滤）
  let matchedConvs;
  if (filterStart && filterEnd) {
    const rangeStart = dayjs(filterStart).startOf('day').valueOf();
    const rangeEnd = dayjs(filterEnd).endOf('day').valueOf();
    matchedConvs = conversations.filter((conv) => {
      const info = extractUserInfo(conv);
      return info.lastTime && info.lastTime >= rangeStart && info.lastTime <= rangeEnd;
    });
  } else {
    matchedConvs = conversations;
  }

  if (matchedConvs.length === 0) {
    console.log(chalk.yellow(`\n⚠️ ${label}没有活跃的会话。`));
    return { results: [], totalMessages: 0 };
  }

  const targetConvs = limit > 0 ? matchedConvs.slice(0, limit) : matchedConvs;

  console.log(chalk.cyan(`\n📋 ${label}活跃会话: ${matchedConvs.length} 个${limit > 0 ? `（仅拉取前 ${limit} 个）` : ''}\n`));

  // 第二步：逐个拉取每个用户的全部消息
  const allResults = [];
  for (let i = 0; i < targetConvs.length; i++) {
    const info = extractUserInfo(targetConvs[i]);
    const displayName = info.nickname || info.userId || '未知用户';

    console.log(chalk.white(`\n  [${i + 1}/${targetConvs.length}] 正在拉取: ${displayName} (${info.userId})`));

    try {
      const messages = await fetchAllMessages(info.convId, fetchStart, fetchEnd);
      allResults.push({
        userId: info.userId,
        nickname: info.nickname,
        messageCount: messages.length,
        messages: messages,
      });
      console.log(chalk.green(`    ✅ 获取 ${messages.length} 条消息`));
    } catch (error) {
      if (error.message === 'AUTH_EXPIRED') {
        console.log(chalk.red('\n❌ 鉴权已失效！请重新抓包并执行 qianfan-cli init 更新凭证。'));
        process.exit(1);
      }
      console.log(chalk.red(`    ❌ 拉取失败: ${error.message}`));
    }

    if (i < targetConvs.length - 1) {
      await randomDelay(1500, 3000);
    }
  }

  const totalMessages = allResults.reduce((sum, r) => sum + r.messageCount, 0);
  return { results: allResults, totalMessages };
}

module.exports = { batchFetch };
