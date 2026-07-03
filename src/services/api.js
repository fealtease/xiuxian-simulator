/**
 * API服务层
 */

const API_BASE = '/api';

async function request(endpoint, options = {}) {
  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '请求失败');
    return data;
  } catch (error) {
    console.error(`API错误 [${endpoint}]:`, error);
    throw error;
  }
}

// 配置API
export const configAPI = {
  // 保存API配置
  saveConfig: (config) =>
    request('/config/api', {
      method: 'POST',
      body: JSON.stringify(config)
    }),

  // 获取当前配置
  getConfig: () => request('/config/api'),
  // 获取提示词预设
  getPresets: () => request('/prompts/presets')
};

// 世界管理API
export const worldManageAPI = {
  // 创建新世界
  createWorld: (name, initialPlot, presets) =>
    request('/world/create', {
      method: 'POST',
      body: JSON.stringify({ name, initialPlot, ...presets })
    }),

  // 保存世界
  saveWorld: (saveId, saveName, description) =>
    request('/world/save', {
      method: 'POST',
      body: JSON.stringify({ saveId, saveName, description })
    }),

  // 加载世界
  loadWorld: (saveId) =>
    request('/world/load', {
      method: 'POST',
      body: JSON.stringify({ saveId })
    }),

  // 获取存档列表
  getSaves: () => request('/world/saves')
};

// 章节生成
export const novelAPI = {
  // 生成章节
  generateChapter: (type = 'continue', contextData = {}) =>
    request('/novel/generate-chapter', {
      method: 'POST',
      body: JSON.stringify({ type, contextData })
    }),

  // 审查提示词
  reviewSetting: (prompt, worldContext = {}) =>
    request('/novel/review-setting', {
      method: 'POST',
      body: JSON.stringify({ prompt, worldContext })
    }),

  // 注入提示词
  injectSetting: (input, acknowledged = true) =>
    request('/novel/inject-setting', {
      method: 'POST',
      body: JSON.stringify({ input, acknowledged })
    }),

  // 获取待融入提示词
  getPendingPrompts: () => request('/novel/pending-prompts'),

  // 移除提示词
  removePendingPrompt: (id) =>
    request(`/novel/pending-prompts/${id}`, { method: 'DELETE' }),

  // 切换主视角
  setPerspective: (characterId, narrativeStyle) =>
    request('/novel/set-perspective', {
      method: 'POST',
      body: JSON.stringify({ characterId, narrativeStyle })
    }),

  // 获取视角信息
  getPerspective: () => request('/novel/perspective'),

  // 详尽化人物
  expandCharacter: (characterId, includeChapters) =>
    request('/novel/expand-character', {
      method: 'POST',
      body: JSON.stringify({ characterId, includeChapters })
    }),

  // 详尽化事件
  expandEvent: (eventId) =>
    request('/novel/expand-event', {
      method: 'POST',
      body: JSON.stringify({ eventId })
    }),

  // 详尽化势力
  expandFaction: (factionId) =>
    request('/novel/expand-faction', {
      method: 'POST',
      body: JSON.stringify({ factionId })
    }),

  // 获取全文
  getFull: () => request('/novel/get-full'),
  
  // 撤回上一章
  undoChapter: () => request('/novel/undo-chapter', { method: 'POST' }),
  
  // 获取撤回状态
  getUndoStatus: () => request('/novel/undo-status')
};

// 世界状态
export const worldAPI = {
  getState: () => request('/world-state'),
  getAllData: () => request('/all-data')
};

// 调试日志
export const debugAPI = {
  getLog: () => request('/debug/log'),
  clearLog: () => request('/debug/clear', { method: 'POST' }),
  getPaths: () => request('/debug/paths')
};

// 世界配置
export const worldConfigAPI = {
  getConfig: () => request('/world/config')
};

// 悬浮窗控制
export const overlayAPI = {
  open: () => request('/overlay/open', { method: 'POST' }),
  close: () => request('/overlay/close', { method: 'POST' }),
  getStatus: () => request('/overlay/status'),
  launch: () => request('/overlay/launch', { method: 'POST' })
};

// 设定管理API
export const settingsAPI = {
  // 长期设定
  getLongTerm: () => request('/settings/long-term'),
  addLongTerm: (text, category = 'custom', priority = 'normal') =>
    request('/settings/long-term', {
      method: 'POST',
      body: JSON.stringify({ text, category, priority })
    }),
  updateLongTerm: (id, text, category, priority) =>
    request(`/settings/long-term/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ text, category, priority })
    }),
  deleteLongTerm: (id) =>
    request(`/settings/long-term/${id}`, { method: 'DELETE' }),
  
  // 短期设定
  getShortTerm: () => request('/settings/short-term'),
  addShortTerm: (text) =>
    request('/settings/short-term', {
      method: 'POST',
      body: JSON.stringify({ text })
    }),
  deleteShortTerm: (id) =>
    request(`/settings/short-term/${id}`, { method: 'DELETE' }),
  fulfillShortTerm: (id, description) =>
    request(`/settings/short-term/${id}/fulfill`, {
      method: 'POST',
      body: JSON.stringify({ description })
    }),
  
  // 审查设定（通用）
  review: (prompt, worldContext = {}, isLongTerm = false) =>
    request('/novel/review-setting', {
      method: 'POST',
      body: JSON.stringify({ prompt, worldContext, isLongTerm })
    })
};

// ★ L3 源小说提取 API
export const sourceNovelAPI = {
  /**
   * 从 TXT 文本中提取源小说信息（支持进度回调）
   * @param {string} text - 小说原文
   * @param {object} options
   * @param {function} options.onProgress - 进度回调 (percent, message, processedChapters, totalChapters)
   * @param {number} options.maxChapters - 最大处理章节数
   * @returns {Promise<{extracted, chapterIndex, meta}>}
   */
  extract: async (text, options = {}) => {
    const { onProgress, maxChapters = 300 } = options;

    // 尝试 SSE 流式（带进度）
    try {
      const response = await fetch(`${API_BASE}/extract-novel?stream=1`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream'
        },
        body: JSON.stringify({ text, maxChapters })
      });

      if (!response.ok) {
        // 非流式错误（如 400 缺少 API key），尝试读取 JSON
        const err = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
        throw new Error(err.error || `请求失败 (${response.status})`);
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/event-stream')) {
        // 后端不支持 SSE，回退到普通模式
        const data = await response.json();
        if (!data.success) throw new Error(data.error || '提取失败');
        return { extracted: data.extracted, chapterIndex: data.chapterIndex, meta: data.meta };
      }

      // 解析 SSE 流
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let result = null;
      let error = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // 按 \n\n 切分事件
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          if (!evt.startsWith('data:')) continue;
          const payload = evt.substring(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const data = JSON.parse(payload);
            if (data.type === 'progress' && onProgress) {
              onProgress({
                percent: data.percent,
                message: data.message,
                stage: data.stage,
                processedChapters: data.processedChapters,
                totalChapters: data.totalChapters
              });
            } else if (data.type === 'result') {
              result = { extracted: data.extracted, chapterIndex: data.chapterIndex, meta: data.meta };
            } else if (data.type === 'error') {
              error = data.error;
            }
          } catch (e) {
            console.warn('[SSE] 解析事件失败:', payload, e);
          }
        }
      }

      if (error) throw new Error(error);
      if (!result) throw new Error('未收到提取结果');
      return result;
    } catch (e) {
      // 降级到普通 POST（不带 SSE）
      if (e.message?.includes('SSE') || e.message?.includes('stream')) {
        console.warn('[sourceNovel] SSE 不可用，降级为普通请求');
      }
      const data = await request('/extract-novel', {
        method: 'POST',
        body: JSON.stringify({ text, maxChapters })
      });
      return { extracted: data.extracted, chapterIndex: data.chapterIndex, meta: data.meta };
    }
  }
};