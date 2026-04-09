const dayjs = require('dayjs');

function parseMessageContent(msg) {
  let content = '';
  if (msg.contentInfo && msg.contentInfo.content) {
    try {
      const outer = JSON.parse(msg.contentInfo.content);
      if (outer.summary) {
        content = outer.summary;
      } else if (outer.data) {
        const inner = typeof outer.data === 'string' ? JSON.parse(outer.data) : outer.data;
        content = inner.content || '';
        if (content.startsWith('{')) {
          try {
            const deepest = JSON.parse(content);
            content = deepest.content || deepest.summary || content;
          } catch (e) {}
        }
      }
    } catch (e) {
      content = msg.contentInfo.content;
    }
  }
  return content;
}

function extractUserMessages(rawData) {
  const rows = [];
  for (const user of rawData) {
    const nickname = user.nickname || '未知用户';
    const messages = user.messages || [];
    let isFirst = true;

    for (const msg of messages) {
      if (!msg.senderAppUid || !msg.senderAppUid.startsWith('1#2#2#')) {
        continue;
      }

      const content = parseMessageContent(msg);
      if (!content) continue;

      const time = msg.createAt ? dayjs(msg.createAt).format('YYYY-MM-DD HH:mm:ss') : '';

      rows.push({
        用户名: isFirst ? nickname : '',
        聊天内容: content,
        发送时间: time,
      });
      isFirst = false;
    }
  }
  return rows;
}

module.exports = { parseMessageContent, extractUserMessages };
