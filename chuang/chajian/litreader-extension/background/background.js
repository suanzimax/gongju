// LitReader 后台服务脚本
// 简化版本，减少错误

// ==================== 常量 ====================
const DB_NAME = 'litreader-db';
const DB_VERSION = 1;

const STORES = {
  CONVERSATIONS: 'conversations',
  PAPERS: 'papers',
  TEMPLATES: 'templates',
  API_CONFIGS: 'apiConfigs',
  SETTINGS: 'settings'
};

const MESSAGE_TYPES = {
  GET_SETTINGS: 'get-settings',
  GET_API_CONFIGS: 'get-api-configs',
  SAVE_API_CONFIG: 'save-api-config',
  DELETE_API_CONFIG: 'delete-api-config',
  SEND_MESSAGE: 'send-message',
  STREAM_CHUNK: 'stream-chunk',
  GET_HISTORY: 'get-history',
  DELETE_CONVERSATION: 'delete-conversation',
  GET_PAPERS: 'get-papers',
  GET_TEMPLATES: 'get-templates',
  EXPORT_CONVERSATION: 'export-conversation'
};

const DEFAULT_TEMPLATES = [
  { id: 'summary', name: '摘要', prompt: '请用简洁的语言总结这篇论文的核心观点、主要发现和研究结论，不超过200字。', isBuiltIn: true },
  { id: 'innovation', name: '创新点', prompt: '请分析这篇论文的创新点在哪里，与已有研究相比有什么突破或改进？', isBuiltIn: true },
  { id: 'method', name: '研究方法', prompt: '请详细说明这篇论文使用的研究方法，实验设计是怎样的？', isBuiltIn: true },
  { id: 'experiment', name: '实验设计', prompt: '请描述论文中的实验设计，包括样本量、实验组设置、评估指标等。', isBuiltIn: true },
  { id: 'polish', name: '论文润色', prompt: '请帮我润色这段学术文本，使其表达更专业、流畅、准确。', isBuiltIn: true },
  { id: 'translate', name: '中文翻译', prompt: '请将这段英文内容翻译成流畅的中文，保持学术风格。', isBuiltIn: true },
  { id: 'key-questions', name: '关键问题', prompt: '论文试图解决什么问题？这个问题的重要性在哪里？', isBuiltIn: true },
  { id: 'limitations', name: '局限性', prompt: '请分析这篇论文可能存在的局限性或不足之处。', isBuiltIn: true }
];

const DEFAULT_API_CONFIGS = [
  { id: 'claude-default', name: 'Claude', provider: 'claude', apiKey: '', apiEndpoint: 'https://api.anthropic.com/v1/messages', model: 'claude-sonnet-4-20250514', isDefault: true },
  { id: 'openai-default', name: 'OpenAI', provider: 'openai', apiKey: '', apiEndpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o', isDefault: false }
];

const DEFAULT_SETTINGS = {
  defaultModel: 'claude',
  theme: 'auto',
  language: 'zh',
  streamOutput: true
};

// ==================== 存储服务 ====================
let db = null;

function initDB() {
  return new Promise(function(resolve, reject) {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = function() {
      console.error('[LitReader] IndexedDB 初始化失败');
      reject(request.error);
    };

    request.onsuccess = function() {
      db = request.result;
      console.log('[LitReader] IndexedDB 初始化成功');
      resolve(db);
    };

    request.onupgradeneeded = function(event) {
      const database = event.target.result;
      console.log('[LitReader] 升级数据库...');

      if (!database.objectStoreNames.contains(STORES.CONVERSATIONS)) {
        database.createObjectStore(STORES.CONVERSATIONS, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(STORES.PAPERS)) {
        database.createObjectStore(STORES.PAPERS, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(STORES.TEMPLATES)) {
        database.createObjectStore(STORES.TEMPLATES, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(STORES.API_CONFIGS)) {
        database.createObjectStore(STORES.API_CONFIGS, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(STORES.SETTINGS)) {
        database.createObjectStore(STORES.SETTINGS, { keyPath: 'key' });
      }
    };
  });
}

function dbGet(storeName, id) {
  return new Promise(function(resolve, reject) {
    if (!db) { resolve(null); return; }
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.get(id);
    request.onsuccess = function() { resolve(request.result); };
    request.onerror = function() { reject(request.error); };
  });
}

function dbGetAll(storeName) {
  return new Promise(function(resolve, reject) {
    if (!db) { resolve([]); return; }
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.getAll();
    request.onsuccess = function() { resolve(request.result); };
    request.onerror = function() { reject(request.error); };
  });
}

function dbPut(storeName, data) {
  return new Promise(function(resolve, reject) {
    if (!db) { reject(new Error('DB not initialized')); return; }
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.put(data);
    request.onsuccess = function() { resolve(request.result); };
    request.onerror = function() { reject(request.error); };
  });
}

function dbDelete(storeName, id) {
  return new Promise(function(resolve, reject) {
    if (!db) { resolve(); return; }
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.delete(id);
    request.onsuccess = function() { resolve(); };
    request.onerror = function() { reject(request.error); };
  });
}

// ==================== 工具函数 ====================
function generateId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// ==================== API 调用 ====================

// MiniMax API
async function sendToMiniMax(config, messages) {
  // MiniMax 需要把 system 消息转为 user 消息
  const systemMsg = messages.find(function(m) { return m.role === 'system'; });
  const userMsg = messages.find(function(m) { return m.role === 'user'; });

  let chatMessages = [];
  if (systemMsg) {
    chatMessages.push({ role: 'user', content: systemMsg.content });
    chatMessages.push({ role: 'assistant', content: '好的，我会根据提供的内容来回答问题。' });
  }
  if (userMsg) {
    chatMessages.push({ role: 'user', content: userMsg.content });
  }

  const endpoint = config.apiEndpoint;
  const model = config.model || 'MiniMax-M2.7';

  console.log('[LitReader] MiniMax 请求:', { endpoint, model, apiKeyLength: (config.apiKey || '').length });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + config.apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: model,
      messages: chatMessages,
      max_tokens: 4096
    })
  });

  console.log('[LitReader] MiniMax 响应状态:', response.status);

  if (!response.ok) {
    const errorText = await response.text();
    console.error('[LitReader] MiniMax 错误:', errorText);
    let errorObj = {};
    try { errorObj = JSON.parse(errorText); } catch (e) {}
    throw new Error(errorObj.error?.message || 'API 请求失败 (' + response.status + '): ' + errorText.substring(0, 200));
  }

  const data = await response.json();
  console.log('[LitReader] MiniMax 返回数据:', JSON.stringify(data).substring(0, 500));

  // Claude 格式返回
  if (data.content && data.content[0] && data.content[0].type === 'text') {
    return data.content[0].text;
  }
  return data.choices?.[0]?.message?.content || JSON.stringify(data);
}

// 智谱 GLM API
async function sendToZhipu(config, messages) {
  const formatted = messages.map(function(msg) {
    return { role: msg.role, content: msg.content };
  });

  const endpoint = config.apiEndpoint || 'https://open.bigmodel.cn/api/paas/v4/chat/completions';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + config.apiKey
    },
    body: JSON.stringify({
      model: config.model || 'glm-4-flash',
      messages: formatted,
      max_tokens: 4096
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(function() { return {}; });
    throw new Error(error.error?.message || 'API 请求失败');
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

// 通义千问 API
async function sendToQwen(config, messages) {
  const formatted = messages.map(function(msg) {
    return { role: msg.role, content: msg.content };
  });

  const endpoint = config.apiEndpoint || 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + config.apiKey
    },
    body: JSON.stringify({
      model: config.model || 'qwen-plus',
      messages: formatted,
      max_tokens: 4096
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(function() { return {}; });
    throw new Error(error.error?.message || 'API 请求失败');
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

// DeepSeek API
async function sendToDeepSeek(config, messages) {
  const formatted = messages.map(function(msg) {
    return { role: msg.role, content: msg.content };
  });

  const endpoint = config.apiEndpoint || 'https://api.deepseek.com/v1/chat/completions';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + config.apiKey
    },
    body: JSON.stringify({
      model: config.model || 'deepseek-chat',
      messages: formatted,
      max_tokens: 4096
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(function() { return {}; });
    throw new Error(error.error?.message || 'API 请求失败');
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

// 发送消息到 Claude
async function sendToClaude(config, messages) {
  const userMessage = messages.find(function(m) { return m.role === 'user'; });
  const systemMessages = messages.filter(function(m) { return m.role === 'system'; });

  const body = {
    model: config.model || 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    messages: userMessage ? [{ role: 'user', content: userMessage.content }] : []
  };

  if (systemMessages.length > 0) {
    body.system = systemMessages.map(function(m) { return m.content; }).join('\n\n');
  }

  const response = await fetch(config.apiEndpoint || 'https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const error = await response.json().catch(function() { return {}; });
    throw new Error(error.error?.message || 'API 请求失败');
  }

  const data = await response.json();
  return data.content?.[0]?.text || '';
}

// 发送消息到 OpenAI
async function sendToOpenAI(config, messages) {
  const formatted = messages.map(function(msg) {
    if (msg.role === 'user') return { role: 'user', content: msg.content };
    if (msg.role === 'assistant') return { role: 'assistant', content: msg.content };
    return msg;
  });

  const endpoint = config.apiEndpoint || 'https://api.openai.com/v1/chat/completions';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + config.apiKey
    },
    body: JSON.stringify({
      model: config.model || 'gpt-4o',
      messages: formatted,
      max_tokens: 4096
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(function() { return {}; });
    throw new Error(error.error?.message || 'API 请求失败');
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

// 发送消息
async function handleSendMessage(message) {
  const content = message.content;
  const context = message.context || {};
  const modelId = message.modelId;

  console.log('[LitReader] 收到消息:', { content: content.substring(0, 50), modelId });

  // 获取 API 配置
  let config;
  if (modelId) {
    config = await dbGet(STORES.API_CONFIGS, modelId);
    console.log('[LitReader] 通过 modelId 获取配置:', config ? config.name : '未找到');
  }
  if (!config || !config.apiKey) {
    const configs = await dbGetAll(STORES.API_CONFIGS);
    console.log('[LitReader] 所有配置:', configs.map(function(c) { return { id: c.id, name: c.name, hasKey: !!c.apiKey, isDefault: c.isDefault }; }));
    config = configs.find(function(c) { return c.isDefault; }) || configs[0];
    console.log('[LitReader] 选择的配置:', config ? { name: config.name, provider: config.provider, hasEndpoint: !!config.apiEndpoint } : '无');
  }
  if (!config || !config.apiKey) {
    throw new Error('请先在设置中配置 API Key');
  }

  // 构建消息 - 优化系统提示
  const messages = [];
  const systemPrompt = '你是专业的学术论文阅读助手，擅长分析、摘要和解释学术论文。请用简洁、准确的中文回答用户问题。如果需要分析论文内容，请重点关注：研究目的、主要方法、创新点、实验结果和结论。请直接回答，不要重复用户的问题。';

  if (context.text && context.text.trim()) {
    const contextType = context.type === 'selection' ? '选中的内容' : '论文内容';
    messages.push({
      role: 'system',
      content: systemPrompt + '\n\n以下是' + contextType + '（请仔细阅读后再回答）：\n\n' + context.text.substring(0, 6000)
    });
  } else {
    messages.push({
      role: 'system',
      content: systemPrompt
    });
  }
  messages.push({ role: 'user', content: content });

  // 发送请求
  let result;
  switch (config.provider) {
    case 'claude':
      result = await sendToClaude(config, messages);
      break;
    case 'minimax':
      result = await sendToMiniMax(config, messages);
      break;
    case 'zhipu':
      result = await sendToZhipu(config, messages);
      break;
    case 'qwen':
      result = await sendToQwen(config, messages);
      break;
    case 'deepseek':
      result = await sendToDeepSeek(config, messages);
      break;
    case 'custom':
      // 自定义 API - 优先使用配置的 endpoint，否则用 OpenAI 兼容格式
      result = await sendToOpenAI(config, messages);
      break;
    default:
      result = await sendToOpenAI(config, messages);
  }

  // 保存对话
  const conversation = {
    id: generateId(),
    title: content.substring(0, 30) + (content.length > 30 ? '...' : ''),
    messages: [
      { id: generateId(), role: 'user', content: content, timestamp: Date.now() },
      { id: generateId(), role: 'assistant', content: result, timestamp: Date.now() }
    ],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  await dbPut(STORES.CONVERSATIONS, conversation);

  console.log('[LitReader] 发送成功，返回结果:', result.substring(0, 100));
  return { content: result, conversationId: conversation.id };
}

// ==================== 消息处理 ====================

async function handleMessage(message, sender, sendResponse) {
  console.log('[LitReader] 后台收到消息:', message.type);
  try {
    switch (message.type) {
      case MESSAGE_TYPES.GET_API_CONFIGS:
        return await dbGetAll(STORES.API_CONFIGS);

      case MESSAGE_TYPES.SAVE_API_CONFIG:
        await dbPut(STORES.API_CONFIGS, message.config);
        return true;

      case MESSAGE_TYPES.DELETE_API_CONFIG:
        await dbDelete(STORES.API_CONFIGS, message.configId);
        return true;

      case MESSAGE_TYPES.SEND_MESSAGE:
        return await handleSendMessage(message);

      case MESSAGE_TYPES.GET_HISTORY:
        return await dbGetAll(STORES.CONVERSATIONS);

      case MESSAGE_TYPES.DELETE_CONVERSATION:
        await dbDelete(STORES.CONVERSATIONS, message.id);
        return true;

      case MESSAGE_TYPES.GET_PAPERS:
        return await dbGetAll(STORES.PAPERS);

      case MESSAGE_TYPES.GET_TEMPLATES:
        return await dbGetAll(STORES.TEMPLATES);

      case MESSAGE_TYPES.GET_SETTINGS:
        const all = await dbGetAll(STORES.SETTINGS);
        const settings = {};
        all.forEach(function(s) { settings[s.key] = s.value; });
        return settings;

      default:
        return null;
    }
  } catch (error) {
    console.error('[LitReader] 错误:', error);
    throw error;
  }
}

// ==================== 初始化 ====================
chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  handleMessage(message, sender)
    .then(function(response) {
      sendResponse({ success: true, data: response });
    })
    .catch(function(error) {
      sendResponse({ success: false, error: error.message });
    });
  return true;
});

// 右键菜单
chrome.runtime.onInstalled.addListener(function() {
  chrome.contextMenus.create({
    id: 'litreader-analyze',
    title: '📚 使用 LitReader 分析',
    contexts: ['selection']
  });
  chrome.contextMenus.create({
    id: 'litreader-explain',
    title: '💡 解释这段文字',
    contexts: ['selection']
  });
});

chrome.contextMenus.onClicked.addListener(function(info, tab) {
  if (!info.selectionText) return;

  const prompt = info.menuItemId === 'litreader-analyze'
    ? '请分析以下内容：\n\n' + info.selectionText
    : '请解释以下内容：\n\n' + info.selectionText;

  chrome.tabs.sendMessage(tab.id, {
    type: 'open-panel-with-prompt',
    prompt: prompt
  }).catch(function() {});
});

// 启动
initDB().then(function() {
  console.log('[LitReader] 后台服务已启动');
}).catch(function(error) {
  console.error('[LitReader] 后台服务启动失败:', error);
});
