const sqlite3 = require('sqlite3').verbose();

// 指向您刚才复制到桌面上的 user.db 文件
const dbPath = 'C:\\Users\\imac\\Desktop\\user.db';

// 连接数据库
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('打开数据库失败，该文件可能被加密(SQLCipher):', err.message);
  } else {
    console.log('成功连接到 user.db 数据库！\n');
  }
});

// 查询并打印所有的表名
db.serialize(() => {
  console.log('正在探查数据库中所有的表名(Tables)...\n');
  
  db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
    if (err) {
      console.error('查询表名失败:', err.message);
      return;
    }
    
    if (tables.length === 0) {
      console.log('数据库里没有任何表，可能是空的。');
    } else {
      console.log('--- 发现以下数据表 ---');
      tables.forEach((table, index) => {
        console.log(`${index + 1}. ${table.name}`);
      });
      console.log('----------------------');
      console.log('\n如果列表中有类似 message, chat, session, record 这样的词，我们大获全胜！');
    }
  });
});

db.close();