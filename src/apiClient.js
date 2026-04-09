const axios = require('axios');
const { loadConfig, DEFAULT_USER_AGENT } = require('./config');

const API_BASE_URL = 'https://edith.xiaohongshu.com/api/impaas/message/user/list';

function generateTraceId() {
  const hex = '0123456789abcdef';
  let id = '';
  for (let i = 0; i < 16; i++) {
    id += hex[Math.floor(Math.random() * 16)];
  }
  return id;
}

function buildHeaders(config) {
  const headers = {
    'Accept': 'application/json, text/plain, */*',
    'Accept-Encoding': 'gzip, deflate, br, zstd',
    'Accept-Language': 'zh-CN',
    'User-Agent': config.userAgent || DEFAULT_USER_AGENT,
    'Content-Type': 'application/json',
    'Referer': 'https://walle.xiaohongshu.com/',
    'authorization': config.authorization,
    'x-b3-traceid': generateTraceId(),
    'sec-ch-ua': '"Not;A=Brand";v="24", "Chromium";v="128"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-site',
    'Connection': 'keep-alive',
    'Host': 'edith.xiaohongshu.com',
    'Cookie': config.cookie,
  };
  return headers;
}

function buildPayload(appCid, cursor) {
  return {
    appCid: appCid,
    cursor: cursor || Date.now(),
    count: 20,
    direction: false,
  };
}

async function fetchMessages(appCid, cursor) {
  const config = loadConfig();
  if (!config) {
    throw new Error('CONFIG_NOT_FOUND');
  }

  const headers = buildHeaders(config);
  const payload = buildPayload(appCid, cursor);

  try {
    const response = await axios.post(API_BASE_URL, payload, {
      headers,
      timeout: 30000,
    });
    return response.data;
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      if (status === 401 || status === 403) {
        throw new Error('AUTH_EXPIRED');
      }
      if (status === 429) {
        throw new Error('RATE_LIMITED');
      }
      throw new Error(`HTTP_ERROR_${status}`);
    }
    throw error;
  }
}

module.exports = {
  fetchMessages,
  API_BASE_URL,
};
