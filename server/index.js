/**
 * 修真世界模拟器 - 后端API服务器
 * 基于设计方案v2.2
 * 支持用户自定义AI配置
 */

import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import NovelWorldGenerator from './NovelWorldGenerator.js';
import PromptReviewer from './PromptReviewer.js';
import Expander from './Expander.js';
import { PromptManager } from './PromptManager.js';
import { getAllPresets } from './PromptPresets.js';
import { qualityPipeline } from './QualityPipeline.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 日志文件路径 - 向上一级到项目根目录
const LOG_FILE = path.join(__dirname, '..', 'debug.log');

// 数据存储路径 - 向上一级到项目根目录
const DATA_DIR = path.join(__dirname, '..', 'data');
const SAVES_FILE = path.join(DATA_DIR, 'saves.json');
const CURRENT_WORLD_FILE = path.join(DATA_DIR, 'current_world.json');

// 确保数据目录存在
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// 保存数据到文件
function saveToFile(filePath, data) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (e) {
    writeLog('保存文件失败: ' + e.message);
    return false;
  }
}

// 从文件加载数据
function loadFromFile(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(content);
    }
  } catch (e) {
    writeLog('加载文件失败: ' + e.message);
  }
  return null;
}

// 写入日志到文件
function writeLog(message) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] ${message}\n`;
  fs.appendFileSync(LOG_FILE, logLine);
  console.log(message);
}

// 清空日志
function clearLog() {
  fs.writeFileSync(LOG_FILE, '');
}

const app = express();
const PORT = process.env.PORT || 3001;

// 清空上次日志
clearLog();
writeLog('=== 服务器启动 ===');

// 中间件
app.use(cors());
app.use(express.json());

// 初始化组件
let generator = new NovelWorldGenerator();
let reviewer = new PromptReviewer();
let expander = new Expander();
const promptManager = new PromptManager();

// 用户API配置（从数据库或前端获取）
let userApiConfig = null;

// 保存的世界状态（内存存储，生产环境应持久化）
let savedWorlds = {};

// 世界状态（内存存储，生产环境应使用数据库）
let worldState = {
  id: 'world_' + Date.now(),
  name: '修真世界',
  currentYear: 1,
  novelText: '',
  fullNovel: '',
  novelChapters: [],
  cultivators: [],
  factions: [],
  eventLog: [],
  locations: [],
  canonicalEvents: [],
  perspective: {
    current: null,
    setAt: null,
    setChapter: null
  },
  pendingPerspectiveSuggestions: [],
  perspectiveHistory: [],
  metadata: {
    totalChapters: 0,
    totalWords: 0
  }
};

// ============ API路由 ============

/**
 * 获取提示词预设列表
 */
app.get('/api/prompts/presets', (req, res) => {
  const presets = getAllPresets();
  res.json({ success: true, presets });
});

/**
 * 保存用户API配置
 */
app.post('/api/config/api', (req, res) => {
  const { provider, apiKey, model, baseUrl, wordCountMin, wordCountMax, genre, style, elements } = req.body;
  
  userApiConfig = { provider, apiKey, model, baseUrl, wordCountMin, wordCountMax, genre, style, elements };
  writeLog('===收到API配置保存 ===');
  writeLog(`provider: ${provider}, model: ${model}`);
  writeLog(`wordCountMin: ${wordCountMin}, wordCountMax: ${wordCountMax}`);
  writeLog(`genre: ${genre}, style: ${style}, elements: ${elements}`);
  
  // 更新生成器配置
  generator.configure(userApiConfig);
  
  // 更新审查器配置
  reviewer.configure(userApiConfig);
  
  // 更新详尽化器配置
  expander.configure(userApiConfig);
  
  res.json({ success: true, message: '配置已保存' });
});

/**
 * 获取当前API配置（不返回密钥）
 */
app.get('/api/config/api', (req, res) => {
  if (userApiConfig) {
    res.json({
      success: true,
      config: {
        provider: userApiConfig.provider,
        model: userApiConfig.model,
        baseUrl: userApiConfig.baseUrl,
        hasKey: !!userApiConfig.apiKey
      }
    });
  } else {
    res.json({
      success: true,
      config: null
    });
  }
});

/**
 * 生成开篇章节
 */
app.post('/api/novel/generate-chapter', async (req, res) => {
  try {
    writeLog('=== 收到生成章节请求 ===');
    writeLog('userApiConfig: ' + JSON.stringify(userApiConfig));
    
    const { type = 'continue', contextData = {} } = req.body;

    let result;
    if (type === 'opening' || worldState.novelChapters.length === 0) {
      const raw = await generator.generateOpening(worldState, contextData);
      // L2 融合 · oh-story · 对开篇也做 AI 味检测（不耗 token 的部分）
      const { chapter: rawChapter, ...meta } = raw;
      const wrapped = await qualityPipeline.wrap(rawChapter, 'opening', worldState);
      result = { chapter: wrapped, ...meta, qualityReport: wrapped._qualityReport };
    } else {
      const injections = promptManager.getPendingPrompts().map(p => p.text);
      const raw = await generator.generateChapter(worldState, {
        ...contextData,
        injections
      });
      // L2 融合 · oh-story · 续写后做质量把关（AI 味 + 4视角可选）
      const { chapter: rawChapter, ...meta } = raw;
      const wrapped = await qualityPipeline.wrap(rawChapter, 'continuation', worldState);
      result = { chapter: wrapped, ...meta, qualityReport: wrapped._qualityReport };
    }

    const { chapter, ...meta } = result;
    writeLog('生成结果 - newCharacters: ' + (chapter.newCharacters?.length || 0));
    writeLog('生成结果 - newEvents: ' + (chapter.newEvents?.length || 0));
    writeLog('生成结果 - newFactions: ' + (chapter.newFactions?.length || 0));
    console.log('生成结果 - newFactions:', chapter.newFactions?.length || 0);

    // 更新世界状态
    worldState.novelChapters.push(chapter);
    worldState.currentYear = meta.currentYear || worldState.currentYear;
    worldState.fullNovel += chapter.content + '\n\n';
    worldState.metadata.totalChapters = worldState.novelChapters.length;
    worldState.metadata.totalWords += chapter.content.length;

    // 合并新角色
    if (chapter.newCharacters && chapter.newCharacters.length > 0) {
      writeLog('开始合并新角色: ' + chapter.newCharacters.map(c => c.name).join(', '));
      for (const char of chapter.newCharacters) {
        const existing = worldState.cultivators.find(c => c.name === char.name);
        if (existing) {
          Object.assign(existing, char, { updatedChapter: chapter.number });
        } else {
          worldState.cultivators.push({ 
            ...char, 
            createdChapter: chapter.number,
            id: 'char_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9)
          });
        }
      }
      writeLog('合并后cultivators数量: ' + worldState.cultivators.length);
    }

    // 合并新事件
    if (chapter.newEvents && chapter.newEvents.length > 0) {
      writeLog('开始合并新事件: ' + chapter.newEvents.map(e => e.title).join(', '));
      for (const evt of chapter.newEvents) {
        const exists = worldState.eventLog.find(
          e => e.year === evt.year && e.title === evt.title
        );
        if (!exists) {
          worldState.eventLog.push({ ...evt, chapter: chapter.number });
        }
      }
      writeLog('合并后eventLog数量: ' + worldState.eventLog.length);
    }

    // 合并新势力
    if (chapter.newFactions && chapter.newFactions.length > 0) {
      writeLog('开始合并新势力: ' + chapter.newFactions.map(f => f.name).join(', '));
      for (const fac of chapter.newFactions) {
        const exists = worldState.factions.find(f => f.name === fac.name);
        if (!exists) {
          worldState.factions.push({ 
            ...fac, 
            createdChapter: chapter.number,
            id: 'fac_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9)
          });
        }
      }
      writeLog('合并后factions数量: ' + worldState.factions.length);
    }

    // 处理视角建议
    if (meta.perspectiveAnalysis?.suggestions) {
      worldState.pendingPerspectiveSuggestions.push({
        chapter: chapter.number,
        suggestions: meta.perspectiveAnalysis.suggestions
      });
    }

    // 提取关键决定
    if (chapter.canonicalEvents) {
      worldState.canonicalEvents.push(...chapter.canonicalEvents);
    }

    // 清除已融入的提示词
    promptManager.clearUsedPrompts();

    res.json({
      success: true,
      chapter: {
        id: chapter.id,
        number: chapter.number,
        title: chapter.title,
        content: chapter.content,
        summary: chapter.summary,
        yearRange: chapter.yearRange,
        generatedAt: chapter.generatedAt
      },
      yearRange: meta.yearRange,
      currentYear: worldState.currentYear,
      newCharacters: chapter.newCharacters || [],
      newEvents: chapter.newEvents || [],
      newFactions: chapter.newFactions || [],
      perspectiveAnalysis: meta.perspectiveAnalysis,
      // L2 融合 · oh-story · 质量报告（不破坏原结构）
      qualityReport: meta.qualityReport || chapter._qualityReport || null
    });
  } catch (error) {
    console.error('生成失败:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 审查提示词
 */
app.post('/api/novel/review-setting', async (req, res) => {
  try {
    const { prompt, worldContext = {} } = req.body;

    const context = {
      ...worldContext,
      worldName: worldState.name
    };

    const result = await reviewer.reviewPrompt(prompt, context);

    res.json(result);
  } catch (error) {
    console.error('审查失败:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 注入提示词
 */
app.post('/api/novel/inject-setting', (req, res) => {
  const { input, acknowledged = true } = req.body;

  const prompt = promptManager.addPendingPrompt(input);
  if (!acknowledged) {
    prompt.acknowledged = false;
  }

  res.json({
    success: true,
    pendingCount: promptManager.getPendingPrompts().length
  });
});

/**
 * 获取待融入提示词
 */
app.get('/api/novel/pending-prompts', (req, res) => {
  res.json({
    success: true,
    prompts: promptManager.getPendingPrompts()
  });
});

/**
 * 移除提示词
 */
app.delete('/api/novel/pending-prompts/:id', (req, res) => {
  promptManager.removePrompt(req.params.id);
  res.json({
    success: true,
    pendingCount: promptManager.getPendingPrompts().length
  });
});

/**
 * 切换主视角
 */
app.post('/api/novel/set-perspective', (req, res) => {
  const { characterId, narrativeStyle } = req.body;

  const character = worldState.cultivators.find(c => c.id === characterId);
  if (!character) {
    return res.status(404).json({ success: false, error: '人物不存在' });
  }

  // 记录历史
  if (worldState.perspective.current) {
    worldState.perspectiveHistory.push({
      character: worldState.perspective.current,
      at: worldState.currentYear,
      source: 'previous'
    });
  }

  worldState.perspective = {
    current: character.name,
    setAt: Date.now(),
    setChapter: worldState.metadata.totalChapters,
    narrativeStyle
  };

  res.json({
    success: true,
    perspective: worldState.perspective
  });
});

/**
 * 获取视角信息
 */
app.get('/api/novel/perspective', (req, res) => {
  res.json({
    success: true,
    currentPerspective: worldState.perspective,
    availablePerspectives: worldState.cultivators.map(c => ({
      id: c.id,
      name: c.name,
      realm: c.realm,
      storyImportance: c.storyImportance
    })),
    perspectiveHistory: worldState.perspectiveHistory,
    pendingSuggestions: worldState.pendingPerspectiveSuggestions
  });
});

/**
 * L2 融合 · oh-story · 列出全部质量报告
 */
app.get('/api/novel/quality-reports', (req, res) => {
  try {
    const dir = path.join(DATA_DIR, 'quality_reports');
    if (!fs.existsSync(dir)) return res.json({ success: true, reports: [] });
    const files = fs.readdirSync(dir)
      .filter(f => f.startsWith('chapter_') && f.endsWith('.json'))
      .sort()
      .reverse()
      .slice(0, 50); // 最多 50 条
    const reports = files.map(f => {
      try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')); }
      catch { return null; }
    }).filter(Boolean);
    res.json({ success: true, count: reports.length, reports });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

/**
 * L2 融合 · oh-story · 4 视角审查给定章节文本
 *   POST /api/novel/perspective-review
 *   body: { chapterNumber?: number, text?: string, perspective?: 'all'|'fanqie'|'qidian'|'zhihu'|'poison' }
 */
app.post('/api/novel/perspective-review', async (req, res) => {
  try {
    const { chapterNumber, text, perspective = 'all' } = req.body || {};
    let chapterText = text;
    let meta = {};
    if (!chapterText && chapterNumber != null) {
      const ch = (worldState.novelChapters || []).find(c => c.number === chapterNumber);
      if (!ch) return res.status(404).json({ success: false, error: '章节不存在' });
      chapterText = ch.content;
      meta = { number: ch.number, title: ch.title };
    }
    if (!chapterText) return res.status(400).json({ success: false, error: '缺少 chapterNumber 或 text' });

    const { methodologyInjector } = await import('./MethodologyInjector.js');
    const reviewPrompt = methodologyInjector.buildPerspectivePrompt(chapterText, perspective);
    // 复用 callAI（如可用），否则走 OpenAI 直接调用
    const raw = await callAIForReview(reviewPrompt);
    const parsed = qualityPipeline._safeParseJSON(raw);
    res.json({
      success: true,
      meta,
      perspective,
      review: parsed,
      raw: parsed ? null : raw.slice(0, 1000),
    });
  } catch (e) {
    console.error('4视角审查失败:', e);
    res.status(500).json({ success: false, error: e.message });
  }
});

// L2 辅助：复用 OpenAI 配置做审查调用（与 generator.callAI 同源）
async function callAIForReview(reviewPrompt) {
  const cfg = userApiConfig;
  if (!cfg || !cfg.apiKey) throw new Error('未配置 API');
  const baseUrl = cfg.apiBase || 'https://api.openai.com/v1';
  const resp = await fetch(baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + cfg.apiKey,
    },
    body: JSON.stringify({
      model: cfg.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: '你是严格的网文评审专家，只输出 JSON，不要其他文字。' },
        { role: 'user', content: reviewPrompt },
      ],
      temperature: 0.3,
    }),
  });
  const j = await resp.json();
  return j?.choices?.[0]?.message?.content || '';
}

/**
 * 详尽化人物
 */
app.post('/api/novel/expand-character', async (req, res) => {
  try {
    const { characterId } = req.body;
    
    console.log('【expand-character】请求: characterId=' + characterId);
    console.log('【expand-character】当前人物列表:', worldState.cultivators.map(c => ({id: c.id, name: c.name})));

    // 使用严格匹配
    const character = worldState.cultivators.find(c => c.id === characterId);
    
    if (!character) {
      console.log('【expand-character】❌ 未找到人物, ID=' + characterId);
      return res.status(404).json({ success: false, error: '人物不存在, ID: ' + characterId });
    }
    
    console.log('【expand-character】✅ 找到人物: ' + character.name + ', ID: ' + character.id);

    // 获取所有章节
    const chapters = worldState.novelChapters;

    console.log('【expand-character】调用Expander, 人物=' + character.name);
    const expandedData = await expander.expandCharacter(character, chapters, worldState);
    console.log('【expand-character】Expander返回完成');

    // 更新人物数据
    Object.assign(character, expandedData);

    res.json({
      success: true,
      expandedData,
      characterId: character.id,
      characterName: character.name
    });
  } catch (error) {
    console.error('【expand-character】❌ 失败:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 详尽化事件
 */
app.post('/api/novel/expand-event', async (req, res) => {
  try {
    const { eventId } = req.body;

    const event = worldState.eventLog.find(e => e.id === eventId);
    if (!event) {
      return res.status(404).json({ success: false, error: '事件不存在' });
    }

    const chapters = worldState.novelChapters.filter(ch => ch.number === event.chapter);
    const expandedData = await expander.expandEvent(event, chapters, worldState);

    res.json({
      success: true,
      expandedData
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 详尽化势力
 */
app.post('/api/novel/expand-faction', async (req, res) => {
  try {
    const { factionId } = req.body;

    const faction = worldState.factions.find(f => f.id === factionId);
    if (!faction) {
      return res.status(404).json({ success: false, error: '势力不存在' });
    }

    const chapters = worldState.novelChapters.filter(ch => ch.number === faction.createdChapter);
    const expandedData = await expander.expandFaction(faction, chapters, worldState);

    res.json({
      success: true,
      expandedData
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 获取全文
 */
app.get('/api/novel/get-full', (req, res) => {
  res.json({
    success: true,
    fullNovel: worldState.fullNovel,
    chapters: worldState.novelChapters.map(ch => ({
      id: ch.id,
      number: ch.number,
      title: ch.title,
      summary: ch.summary,
      yearRange: ch.yearRange
    })),
    metadata: worldState.metadata,
    timeline: worldState.eventLog.map(e => ({
      year: e.year,
      title: e.title,
      significance: e.significance
    }))
  });
});

/**
 * 获取世界状态
 */
app.get('/api/world-state', (req, res) => {
  res.json({
    success: true,
    worldState: {
      id: worldState.id,
      name: worldState.name,
      currentYear: worldState.currentYear,
      metadata: worldState.metadata,
      perspective: worldState.perspective,
      canonicalEventsCount: worldState.canonicalEvents.filter(e => !e.settled).length
    }
  });
});

/**
 * 获取所有数据
 */
app.get('/api/all-data', (req, res) => {
  res.json({
    success: true,
    data: worldState
  });
});

/**
 * 创建新世界
 */
app.post('/api/world/create', (req, res) => {
  const { name, initialPlot, genre, style, elements, protagonist, customGenre, customStyle, customElements, sourceNovel } = req.body;
  
  // 重置世界状态
  worldState = {
    id: 'world_' + Date.now(),
    name: name || '新世界',
    currentYear: 1,
    novelText: '',
    fullNovel: '',
    novelChapters: [],
    cultivators: [],
    factions: [],
    eventLog: [],
    locations: [],
    canonicalEvents: [],
    perspective: {
      current: protagonist || null,
      setAt: protagonist ? Date.now() : null,
      setChapter: protagonist ? 0 : null
    },
    protagonist: protagonist || null,
    pendingPerspectiveSuggestions: [],
    perspectiveHistory: [],
    metadata: {
      totalChapters: 0,
      totalWords: 0
    },
    initialPlot: initialPlot || '',
    genre: genre || 'cultivation',
    style: style || 'webNovel',
    elements: elements || [],
    // 自定义选项
    customGenre: customGenre || null,
    customStyle: customStyle || null,
    customElements: customElements || null,
    // ★ L3 源小说参考（基于现有小说创作场景）
    sourceNovel: sourceNovel && sourceNovel.title ? sourceNovel : null
  };

  // 更新生成器配置（预设）
  const generatorConfig = { genre, style, elements, customGenre, customStyle, customElements };
  if (userApiConfig) {
    generator.configure({ ...userApiConfig, ...generatorConfig });
  } else {
    generator.configure(generatorConfig);
  }

  res.json({
    success: true,
    worldState: {
      id: worldState.id,
      name: worldState.name,
      initialPlot: worldState.initialPlot
    }
  });
});

/**
 * 保存世界状态
 */
app.post('/api/world/save', (req, res) => {
  const { saveId, saveName, description } = req.body;
  
  const saveData = {
    id: saveId || 'save_' + Date.now(),
    name: saveName || worldState.name,
    description: description || '',
    savedAt: new Date().toISOString(),
    worldState: { ...worldState },
    apiConfig: userApiConfig ? {
      provider: userApiConfig.provider,
      model: userApiConfig.model,
      baseUrl: userApiConfig.baseUrl
    } : null
  };
  
  // 存储到内存
  savedWorlds[saveData.id] = saveData;
  
  //持久化到文件
  saveToFile(SAVES_FILE, savedWorlds);
  
  res.json({
    success: true,
    saveId: saveData.id,
    savedAt: saveData.savedAt
  });
});

/**
 * 加载世界状态
 */
app.post('/api/world/load', (req, res) => {
  const { saveId } = req.body;
  
  // 先从文件加载存档（如果内存中没有）
  if (Object.keys(savedWorlds).length === 0) {
    const loadedSaves = loadFromFile(SAVES_FILE);
    if (loadedSaves) {
      savedWorlds = loadedSaves;
    }
  }
  
  const saveData = savedWorlds[saveId];
  if (!saveData) {
    return res.status(404).json({ success: false, error: '存档不存在' });
  }
  
  // 恢复世界状态
  worldState = { ...saveData.worldState };
  
  // 恢复API配置
  if (saveData.apiConfig && userApiConfig?.apiKey) {
    // 只更新非密钥配置
    generator.configure({
      ...userApiConfig,
      ...saveData.apiConfig
    });
  }
  
  res.json({
    success: true,
    worldState: {
      id: worldState.id,
      name: worldState.name,
      currentYear: worldState.currentYear,
      metadata: worldState.metadata
    }
  });
});

/**
 * 获取存档列表
 */
app.get('/api/world/saves', (req, res) => {
  // 先从文件加载存档（如果内存中没有）
  if (Object.keys(savedWorlds).length === 0) {
    const loadedSaves = loadFromFile(SAVES_FILE);
    if (loadedSaves) {
      savedWorlds = loadedSaves;
    }
  }
  
  const saves = Object.values(savedWorlds).map(s => ({
    id: s.id,
    name: s.name,
    description: s.description,
    savedAt: s.savedAt,
    chapters: s.worldState.metadata?.totalChapters || 0,
    words: s.worldState.metadata?.totalWords || 0
  }));
  
  // 按时间倒序
  saves.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
  
  res.json({
    success: true,
    saves
  });
});

/**
 * 获取调试日志
 */
app.get('/api/debug/log', (req, res) => {
  try {
    const logPath = path.join(__dirname, '..', 'debug.log');
    if (fs.existsSync(logPath)) {
      const content = fs.readFileSync(logPath, 'utf-8');
      res.json({ success: true, content });
    } else {
      res.json({ success: true, content: '日志文件不存在' });
    }
  } catch (e) {
    res.json({ success: false, error: e.message });
  }
});

/**
 * 调试路径信息
 */
app.get('/api/debug/paths', (req, res) => {
  res.json({
    success: true,
    paths: {
      __dirname: __dirname,
      LOG_FILE: LOG_FILE,
      DATA_DIR: DATA_DIR,
      SAVES_FILE: SAVES_FILE,
      dataDirExists: fs.existsSync(DATA_DIR),
      savesFileExists: fs.existsSync(SAVES_FILE)
    }
  });
});

/**
 * 清空调试日志
 */
app.post('/api/debug/clear', (req, res) => {
  try {
    const logPath = path.join(__dirname, '..', '..', 'debug.log');
    fs.writeFileSync(logPath, '');
    res.json({ success: true });
  } catch (e) {
    res.json({ success: false, error: e.message });
  }
});

/**
 * ★ L3 增强：从 TXT 文本中提取源小说信息
 * POST /api/extract-novel
 * body: { text: string, maxChapters?: number }
 * 支持 SSE 进度推送（通过 ?stream=1 或 Accept: text/event-stream）
 */
app.post('/api/extract-novel', async (req, res) => {
  try {
    const { text, maxChapters = 300 } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ success: false, error: '文本内容不能为空' });
    }
    if (text.length < 500) {
      return res.status(400).json({ success: false, error: '文本过短（至少 500 字），请提供完整的小说章节内容' });
    }
    if (text.length > 50 * 10000) { // 50 万字上限
      return res.status(400).json({ success: false, error: '文本过长（>50万字），请截取关键章节' });
    }
    if (!userApiConfig?.apiKey) {
      return res.status(400).json({ success: false, error: '请先在「API设置」中配置 API 密钥' });
    }

    // 确保 generator 使用最新配置
    generator.configure({
      ...userApiConfig,
      wordCountMin: 2000,
      wordCountMax: 4000
    });

    // 判断是否需要 SSE 进度推送
    const useSSE = req.headers.accept?.includes('text/event-stream') || req.query.stream === '1';

    if (useSSE) {
      // SSE 模式：实时推送进度
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');

      const sendEvent = (data) => {
        res.write(`data: ${JSON.stringify(data)}\n\n`);
      };

      try {
        const result = await generator.extractFromText(text, {
          maxChapters,
          onProgress: (progress) => {
            sendEvent({ type: 'progress', ...progress });
          }
        });
        sendEvent({ type: 'result', ...result });
        res.write('data: [DONE]\n\n');
        res.end();
      } catch (e) {
        sendEvent({ type: 'error', error: e.message });
        res.end();
      }
    } else {
      // 普通模式：一次性返回
      const result = await generator.extractFromText(text, { maxChapters });
      res.json({ success: true, ...result });
    }
  } catch (e) {
    console.error('[extract-novel] error:', e);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: e.message });
    }
  }
});

// ============ 启动服务器 ============

//启动时加载数据
ensureDataDir();
const loadedSaves = loadFromFile(SAVES_FILE);
if (loadedSaves) {
  savedWorlds = loadedSaves;
  writeLog('已加载 ' + Object.keys(savedWorlds).length + ' 个存档');
}

app.listen(PORT, () => {
  console.log(`🚀 修真世界模拟器服务器运行在 http://localhost:${PORT}`);
  console.log('📖 模式: 等待用户配置API密钥');
});