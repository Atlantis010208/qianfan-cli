#!/usr/bin/env node

const { Command } = require('commander');
const inquirer = require('inquirer');
const chalk = require('chalk');
const path = require('path');
const dayjs = require('dayjs');
const ora = require('ora');
const { saveConfig, loadConfig, configExists, CONFIG_FILE, DEFAULT_USER_AGENT } = require('./config');
const { fetchAllMessages } = require('./paginator');
const { exportJSON, exportCSV, generateFilename } = require('./exporter');
const { fetchAllConversations, extractUserInfo } = require('./sessionClient');
const { randomDelay } = require('./throttler');
const { batchFetch } = require('./batchFetcher');
const { extractUserMessages } = require('./messageParser');

const program = new Command();

program
  .name('qianfan-cli')
  .description('小红书千帆客服聊天记录抓取工具')
  .version('1.0.0');

// ===================== init 命令 =====================
program
  .command('init')
  .description('初始化鉴权配置（录入抓包获取的 Cookie 和 Authorization）')
  .option('-f, --force', '强制覆盖已有配置')
  .action(async (options) => {
    if (configExists() && !options.force) {
      const { overwrite } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'overwrite',
          message: `配置文件已存在 (${CONFIG_FILE})，是否覆盖？`,
          default: false,
        },
      ]);
      if (!overwrite) {
        console.log(chalk.yellow('已取消配置。'));
        return;
      }
    }

    console.log(chalk.cyan('\n🔧 千帆 CLI 鉴权配置向导\n'));
    console.log(chalk.gray('请使用 Fiddler / Charles / 浏览器 DevTools 抓包获取以下信息：\n'));

    const answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'cookie',
        message: 'Cookie 字符串 (必填):',
        validate: (input) => input.trim().length > 0 || '❌ Cookie 不能为空',
      },
      {
        type: 'input',
        name: 'authorization',
        message: 'Authorization 请求头 (必填，如 a1:Ck4...):',
        validate: (input) => input.trim().length > 0 || '❌ Authorization 不能为空',
      },
      {
        type: 'input',
        name: 'userAgent',
        message: `User-Agent (可选，回车使用默认值):`,
        default: DEFAULT_USER_AGENT,
      },
    ]);

    const config = {
      cookie: answers.cookie.trim(),
      authorization: answers.authorization.trim(),
      userAgent: answers.userAgent.trim(),
      createdAt: new Date().toISOString(),
    };

    saveConfig(config);
    console.log(chalk.green(`\n✅ 配置已保存至 ${CONFIG_FILE}`));
    console.log(chalk.gray('现在可以使用 qianfan-cli history 命令拉取数据了。\n'));
  });

// ===================== history 命令 =====================
program
  .command('history')
  .description('拉取指定会话的聊天记录（需传入 appCid，可通过 list 命令查看）')
  .requiredOption('--cid <appCid>', '会话 ID (appCid)，通过 list 命令获取')
  .option('--start <date>', '开始日期 (YYYY-MM-DD)')
  .option('--end <date>', '结束日期 (YYYY-MM-DD)')
  .option('--format <type>', '导出格式: json 或 csv', 'json')
  .option('--output <dir>', '输出目录', './output')
  .action(async (options) => {
    const config = loadConfig();
    if (!config) {
      console.log(chalk.red('❌ 未找到配置文件！请先执行 qianfan-cli init 录入鉴权信息。'));
      process.exit(1);
    }

    console.log(chalk.cyan('\n🚀 千帆 CLI 数据拉取引擎\n'));
    console.log(chalk.white(`  会话 ID:  ${chalk.bold(options.cid)}`));
    if (options.start) console.log(chalk.white(`  开始日期: ${options.start}`));
    if (options.end) console.log(chalk.white(`  结束日期: ${options.end}`));
    console.log(chalk.white(`  导出格式: ${options.format}`));
    console.log(chalk.white(`  输出目录: ${options.output}`));
    console.log('');

    try {
      const messages = await fetchAllMessages(options.cid, options.start, options.end);

      if (messages.length === 0) {
        console.log(chalk.yellow('\n⚠️ 未获取到任何消息数据。'));
        return;
      }

      const safeFilename = options.cid.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 30);
      const filename = generateFilename(safeFilename, options.format);
      const outputPath = path.resolve(options.output, filename);

      if (options.format === 'csv') {
        exportCSV(messages, outputPath);
      } else {
        exportJSON(messages, outputPath);
      }

      console.log(chalk.cyan('\n📊 拉取统计:'));
      console.log(chalk.white(`  总消息数: ${messages.length}`));
      console.log(chalk.white(`  输出文件: ${outputPath}\n`));

    } catch (error) {
      console.error(chalk.red(`\n❌ 发生错误: ${error.message}\n`));
      process.exit(1);
    }
  });

// ===================== status 命令 =====================
program
  .command('status')
  .description('查看当前配置状态')
  .action(() => {
    const config = loadConfig();
    if (!config) {
      console.log(chalk.red('❌ 未找到配置文件。请先执行 qianfan-cli init。'));
      return;
    }

    console.log(chalk.cyan('\n📋 当前配置状态:\n'));
    console.log(chalk.white(`  配置文件: ${CONFIG_FILE}`));
    console.log(chalk.white(`  Cookie:   ${config.cookie.substring(0, 30)}...`));
    console.log(chalk.white(`  Auth:     ${config.authorization.substring(0, 30)}...`));
    console.log(chalk.white(`  UA:       ${config.userAgent.substring(0, 50)}...`));
    console.log(chalk.white(`  配置时间: ${config.createdAt}`));
    console.log('');
  });

// ===================== list 命令 =====================
program
  .command('list')
  .description('列出所有会话（获取用户名与 userId 映射）')
  .option('--limit <number>', '最多显示条数', '50')
  .action(async (options) => {
    const config = loadConfig();
    if (!config) {
      console.log(chalk.red('❌ 未找到配置文件！请先执行 qianfan-cli init 录入鉴权信息。'));
      process.exit(1);
    }

    const spinner = ora('正在拉取会话列表...').start();

    try {
      const conversations = await fetchAllConversations();
      spinner.succeed(chalk.green(`✅ 共获取 ${conversations.length} 个会话`));

      const limit = parseInt(options.limit) || 50;
      const displayList = conversations.slice(0, limit);

      console.log(chalk.cyan('\n📋 会话列表:\n'));

      displayList.forEach((conv, index) => {
        const info = extractUserInfo(conv);
        const time = info.lastTime ? dayjs(info.lastTime).format('YYYY-MM-DD HH:mm') : '未知';
        const name = info.nickname || '未知';
        const uid = info.userId || '未知';
        const msg = info.lastMessage ? info.lastMessage.substring(0, 30) : '';
        const cid = info.convId ? info.convId.substring(0, 40) + '...' : '未知';
        console.log(chalk.white(`  ${String(index + 1).padStart(3)}. ${chalk.bold(name)}  ${chalk.gray('userId:')} ${uid}`));
        console.log(chalk.gray(`       最后活跃: ${time}${msg ? '  |  ' + msg : ''}`));
        console.log(chalk.gray(`       appCid: ${cid}`));
      });

      if (conversations.length > limit) {
        console.log(chalk.gray(`\n  ... 还有 ${conversations.length - limit} 个会话未显示，使用 --limit 调整`));
      }
      console.log('');

    } catch (error) {
      if (error.message === 'AUTH_EXPIRED') {
        spinner.fail(chalk.red('❌ 鉴权已失效！请重新抓包并执行 qianfan-cli init 更新凭证。'));
      } else {
        spinner.fail(chalk.red(`获取会话列表失败: ${error.message}`));
      }
      process.exit(1);
    }
  });

// ===================== 批量拉取公共逻辑 =====================
// filterStart/filterEnd: 筛选哪些用户（按最后活跃时间），null=不筛选
// fetchStart/fetchEnd: 拉取消息的日期范围，null=全部历史
async function runBatchFetch({ filterStart, filterEnd, fetchStart, fetchEnd, label }, options) {
  const config = loadConfig();
  if (!config) {
    console.log(chalk.red('❌ 未找到配置文件！请先执行 qianfan-cli init 录入鉴权信息。'));
    process.exit(1);
  }

  const limit = parseInt(options.limit) || 0;
  const { results, totalMessages } = await batchFetch({ filterStart, filterEnd, fetchStart, fetchEnd, label, limit });

  if (totalMessages === 0) {
    console.log(chalk.yellow(`\n⚠️ ${label}没有获取到任何消息数据。`));
    return;
  }

  const tag = label.replace(/[\s()（）]/g, '');
  const timeTag = new Date().toISOString().replace(/[:.]/g, '-').slice(11, 19);
  const dateRange = filterStart && filterEnd ? `${filterStart}_to_${filterEnd}` : 'all';
  const filename = `qianfan_${tag}_${dateRange}_${timeTag}.${options.format}`;
  const outputPath = path.resolve(options.output, filename);

  if (options.format === 'csv') {
    // CSV 导出：只保留用户消息，解析内容为纯文本
    const csvRows = extractUserMessages(results);
    if (csvRows.length === 0) {
      console.log(chalk.yellow(`\n⚠️ ${label}没有找到用户聊天记录。`));
      // 同时也导出原始 JSON 备用
      const jsonPath = outputPath.replace(/\.csv$/i, '.json');
      exportJSON(results, jsonPath);
      return;
    }
    const { Parser } = require('json2csv');
    const fs = require('fs');
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const parser = new Parser({ fields: ['用户名', '聊天内容', '发送时间'], withBOM: true });
    const csv = parser.parse(csvRows);
    fs.writeFileSync(outputPath, csv, 'utf-8');
    console.log(chalk.green(`📄 CSV 已导出: ${outputPath} (${csvRows.length} 条用户消息)`));
  } else {
    exportJSON(results, outputPath);
  }

  console.log(chalk.cyan(`\n📊 ${label}拉取统计:`));
  console.log(chalk.white(`  活跃用户: ${results.length}`));
  console.log(chalk.white(`  总消息数: ${totalMessages}`));
  console.log(chalk.white(`  输出文件: ${outputPath}\n`));
}

// ===================== today 命令 =====================
program
  .command('today')
  .description('拉取今天活跃用户的全部历史聊天记录')
  .option('--format <type>', '导出格式: json 或 csv', 'json')
  .option('--output <dir>', '输出目录', './output')
  .option('--limit <number>', '最多拉取的用户数', '0')
  .action(async (options) => {
    const today = dayjs().format('YYYY-MM-DD');
    await runBatchFetch({
      filterStart: today, filterEnd: today,
      fetchStart: null, fetchEnd: null,
      label: '今日',
    }, options);
  });

// ===================== month 命令 =====================
program
  .command('month')
  .description('拉取指定月份活跃用户的全部历史聊天记录')
  .option('--date <YYYY-MM>', '目标月份，如 2026-03（默认当月）')
  .option('--format <type>', '导出格式: json 或 csv', 'json')
  .option('--output <dir>', '输出目录', './output')
  .option('--limit <number>', '最多拉取的用户数', '0')
  .action(async (options) => {
    const target = options.date ? dayjs(options.date + '-01') : dayjs();
    const startDate = target.startOf('month').format('YYYY-MM-DD');
    const endDate = target.endOf('month').format('YYYY-MM-DD');
    const label = target.format('YYYY年MM月');
    await runBatchFetch({
      filterStart: startDate, filterEnd: endDate,
      fetchStart: null, fetchEnd: null,
      label,
    }, options);
  });

// ===================== year 命令 =====================
program
  .command('year')
  .description('拉取指定年份活跃用户的全部历史聊天记录')
  .option('--date <YYYY>', '目标年份，如 2026（默认当年）')
  .option('--format <type>', '导出格式: json 或 csv', 'json')
  .option('--output <dir>', '输出目录', './output')
  .option('--limit <number>', '最多拉取的用户数', '0')
  .action(async (options) => {
    const target = options.date ? dayjs(options.date + '-01-01') : dayjs();
    const startDate = target.startOf('year').format('YYYY-MM-DD');
    const endDate = target.endOf('year').format('YYYY-MM-DD');
    const label = target.format('YYYY年');
    await runBatchFetch({
      filterStart: startDate, filterEnd: endDate,
      fetchStart: null, fetchEnd: null,
      label,
    }, options);
  });

// ===================== all 命令 =====================
program
  .command('all')
  .description('拉取所有会话的全部历史聊天记录（不限日期）')
  .option('--format <type>', '导出格式: json 或 csv', 'json')
  .option('--output <dir>', '输出目录', './output')
  .option('--limit <number>', '最多拉取的用户数', '0')
  .action(async (options) => {
    await runBatchFetch({
      filterStart: null, filterEnd: null,
      fetchStart: null, fetchEnd: null,
      label: '全部历史',
    }, options);
  });

// ===================== parse 命令 =====================
program
  .command('parse')
  .description('解析已导出的 JSON 文件，仅提取用户聊天记录，导出为 CSV')
  .requiredOption('--input <file>', '输入的 JSON 文件路径')
  .option('--output <file>', '输出的 CSV 文件路径（默认与输入同名 .csv）')
  .action(async (options) => {
    const fs = require('fs');

    const inputPath = path.resolve(options.input);
    if (!fs.existsSync(inputPath)) {
      console.log(chalk.red(`❌ 文件不存在: ${inputPath}`));
      process.exit(1);
    }

    console.log(chalk.cyan(`\n🔍 正在解析: ${inputPath}\n`));

    const rawData = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));
    const csvRows = extractUserMessages(rawData);

    if (csvRows.length === 0) {
      console.log(chalk.yellow('⚠️ 没有找到用户聊天记录。'));
      return;
    }

    const { Parser } = require('json2csv');
    const outputPath = options.output
      ? path.resolve(options.output)
      : inputPath.replace(/\.json$/i, '_用户聊天记录.csv');

    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const parser = new Parser({ fields: ['用户名', '聊天内容', '发送时间'], withBOM: true });
    const csv = parser.parse(csvRows);
    fs.writeFileSync(outputPath, csv, 'utf-8');

    console.log(chalk.green(`✅ 解析完成！`));
    console.log(chalk.white(`  总用户数:   ${rawData.length}`));
    console.log(chalk.white(`  用户消息数: ${csvRows.length}`));
    console.log(chalk.white(`  输出文件:   ${outputPath}\n`));
  });

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
