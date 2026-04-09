const axios = require('axios');
const { loadConfig, DEFAULT_USER_AGENT } = require('./config');

const CONV_LIST_URL = 'https://edith.xiaohongshu.com/api/impaas/conv/user/list';

function generateTraceId() {
  const hex = '0123456789abcdef';
  let id = '';
  for (let i = 0; i < 16; i++) {
    id += hex[Math.floor(Math.random() * 16)];
  }
  return id;
}

function buildHeaders(config) {
  return {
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
}

function buildConvPayload(offset = 0, count = 25) {
  return {
    cursor: -1,
    count: count,
    direction: false,
    hasHide: true,
    withCTag: true,
    topPolicy: 0,
    offset: offset,
    byOffset: true,
  };
}

async function fetchConversations(offset = 0, count = 25) {
  const config = loadConfig();
  if (!config) {
    throw new Error('CONFIG_NOT_FOUND');
  }

  const headers = buildHeaders(config);
  const payload = buildConvPayload(offset, count);

  try {
    const response = await axios.post(CONV_LIST_URL, payload, {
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

async function fetchAllConversations() {
  const allConversations = [];
  let offset = 0;
  const count = 25;
  let hasMore = true;

  while (hasMore) {
    const data = await fetchConversations(offset, count);

    if (!data || data.code !== 0) {
      break;
    }

    const responseData = data.data || data;
    const items = responseData.userConversationInfos || responseData.items || [];
    if (items.length === 0) {
      break;
    }

    allConversations.push(...items);
    hasMore = responseData.hasMore === true;
    offset += items.length;
  }

  return allConversations;
}

function parseChatUser(item) {
  try {
    if (item.userExtension && item.userExtension.chatUser) {
      const raw = item.userExtension.chatUser;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    }
  } catch (e) {}
  return null;
}

function extractUserInfo(conversation) {
  const item = conversation;
  const chatUser = parseChatUser(item);

  // 客户信息从 chatUser.pairInfo.presentInfo 提取
  let userId = null;
  let peerAppUid = null;
  let nickname = null;
  let avatar = null;

  if (chatUser && chatUser.pairInfo && chatUser.pairInfo.presentInfo) {
    const peer = chatUser.pairInfo.presentInfo;
    userId = peer.refUserId || null;
    peerAppUid = peer.appUid || null;
    nickname = peer.nickName || null;
    avatar = peer.avatarUrl || null;
  }

  // 最后活跃时间: userMessageInfo.createAt 是最后消息时间
  let lastTime = null;
  if (item.userMessageInfo && item.userMessageInfo.createAt) {
    lastTime = item.userMessageInfo.createAt;
  } else {
    lastTime = item.createAt || null;
  }

  // 最后一条消息摘要
  let lastMessage = null;
  if (item.userMessageInfo && item.userMessageInfo.contentInfo) {
    const ci = item.userMessageInfo.contentInfo;
    if (ci.summary) {
      lastMessage = ci.summary;
    } else if (ci.content) {
      try {
        const parsed = JSON.parse(ci.content);
        lastMessage = parsed.summary || null;
      } catch (e) {}
    }
  }

  return {
    userId,
    peerAppUid,
    nickname,
    avatar,
    convId: item.appCid || null,
    appUid: item.appUid || null,
    lastTime,
    lastMessage,
    raw: item,
  };
}

module.exports = {
  fetchConversations,
  fetchAllConversations,
  extractUserInfo,
  CONV_LIST_URL,
};
