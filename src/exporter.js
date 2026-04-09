const fs = require('fs');
const path = require('path');
const { Parser } = require('json2csv');
const chalk = require('chalk');

function ensureOutputDir(outputDir) {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
}

function exportJSON(messages, outputPath) {
  const dir = path.dirname(outputPath);
  ensureOutputDir(dir);
  const data = JSON.stringify(messages, null, 2);
  fs.writeFileSync(outputPath, data, 'utf-8');
  console.log(chalk.green(`📄 JSON 已导出: ${outputPath} (${messages.length} 条消息)`));
}

function exportCSV(messages, outputPath) {
  const dir = path.dirname(outputPath);
  ensureOutputDir(dir);

  if (messages.length === 0) {
    console.log(chalk.yellow('⚠️ 没有数据可导出'));
    return;
  }

  const fields = Object.keys(messages[0]);
  const parser = new Parser({ fields });
  const csv = parser.parse(messages);
  fs.writeFileSync(outputPath, csv, 'utf-8');
  console.log(chalk.green(`📄 CSV 已导出: ${outputPath} (${messages.length} 条消息)`));
}

function generateFilename(userId, format) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `qianfan_${userId}_${timestamp}.${format}`;
}

module.exports = {
  exportJSON,
  exportCSV,
  generateFilename,
};
