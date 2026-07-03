/**
 * Electron主进程 - 修真世界模拟器
 */

import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import NovelWorldGenerator from '../server/NovelWorldGenerator.js';
import PromptReviewer from '../server/PromptReviewer.js';
import Expander from '../server/Expander.js';
import { PromptManager } from '../server/PromptManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 数据存储路径 - 使用用户数据目录，重装应用不会丢失存档
const USER_DATA_DIR = app.getPath('userData');
const DATA_DIR = path.join(USER_DATA_DIR, 'data');
const SAVES_FILE = path.join(DATA_DIR, 'saves.json');
const LOG_FILE = path.join(USER_DATA_DIR, 'debug.log');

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
    console.error('保存文件失败:', e.message);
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
    console.error('加载文件失败:', e.message);
  }
  return null;
}

// 写入日志
function writeLog(message) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] ${message}\n`;
  try {
    ensureDataDir();
    fs.appendFileSync(LOG_FILE, logLine);
  } catch (e) {
    console.error('写入日志失败:', e.message);
  }
  console.log(message);
}

// 创建窗口
let mainWindow;
let overlayWindow;
let server; // Express服务器

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    title: '修真世界模拟器',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // 生产模式：从API服务器加载前端
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    // 从本地API服务器加载前端
    mainWindow.loadURL('http://localhost:3001');
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// 创建直播悬浮窗
function createOverlayWindow() {
  if (overlayWindow) {
    overlayWindow.focus();
    return;
  }

  overlayWindow = new BrowserWindow({
    width: 350,
    height: 500,
    x: 100,
    y: 100,
    title: '悬浮助手',
    alwaysOnTop: true,
    resizable: true,
    minimizable: true,
    maximizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (process.env.NODE_ENV === 'development') {
    overlayWindow.loadURL('http://localhost:5173/#/overlay');
  } else {
    overlayWindow.loadURL('http://localhost:3001/#/overlay');
  }

  // 窗口加载完成后，如果有数据立即发送
  overlayWindow.webContents.on('did-finish-load', () => {
    if (latestOverlayData && !overlayWindow.isDestroyed()) {
      overlayWindow.webContents.send('overlay-data-update', latestOverlayData);
    }
  });

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });

  console.log('直播悬浮窗已创建');
}

// 关闭悬浮窗
function closeOverlayWindow() {
  if (overlayWindow) {
    overlayWindow.close();
    overlayWindow = null;
  }
}

// 启动后端API服务器
function startAPIServer() {
  const apiApp = express();
  const PORT = 3001;

  writeLog('=== 服务器启动 ===');
  writeLog('DATA_DIR: ' + DATA_DIR);
  writeLog('SAVES_FILE: ' + SAVES_FILE);

  apiApp.use(cors());
  apiApp.use(express.json());

  // 获取前端文件路径
  let staticPath;
  if (process.env.NODE_ENV === 'development') {
    staticPath = path.join(__dirname, '..', 'dist');
  } else {
    staticPath = app.isPackaged
      ? path.join(app.getAppPath(), 'dist')
      : path.join(__dirname, '..', 'dist');
  }

  // 托管静态文件
  apiApp.use(express.static(staticPath));

  // 初始化组件
  let generator = new NovelWorldGenerator();
  let reviewer = new PromptReviewer();
  let expander = new Expander();
  const promptManager = new PromptManager();

  // 用户API配置
  let userApiConfig = null;

  // 世界状态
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
    perspective: { current: null, setAt: null, setChapter: null },
    pendingPerspectiveSuggestions: [],
    perspectiveHistory: [],
    metadata: { totalChapters: 0, totalWords: 0 },
    // 长期设定（永久生效）
    longTermSettings: [],
    // 短期设定（落实后删除）
    shortTermSettings: []
  };

  // 章节历史快照（用于撤回）
  let chapterHistory = [];

  let savedWorlds = {};

  // ============ API路由 ============

  // 保存用户API配置
  apiApp.post('/api/config/api', (req, res) => {
    try {
      const { provider, apiKey, model, baseUrl } = req.body;
      console.log('=== 收到API配置 ===');
      console.log('provider:', provider);
      console.log('apiKey存在:', !!apiKey);
      console.log('model:', model);
      console.log('baseUrl:', baseUrl);
      console.log('baseUrl类型:', typeof baseUrl);
      
      userApiConfig = { provider, apiKey, model, baseUrl };
      console.log('准备调用generator.configure(), generator:', typeof generator);
      console.log('userApiConfig:', JSON.stringify(userApiConfig));
      
      generator.configure(userApiConfig);
      console.log('generator.configure()完成');
      
      reviewer.configure(userApiConfig);
      expander.configure(userApiConfig);
      
      console.log('配置完成，generator.config:', JSON.stringify(generator.config));
      res.json({ success: true, message: '配置已保存' });
    } catch (e) {
      console.error('配置保存失败:', e);
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // 获取当前API配置
  apiApp.get('/api/config/api', (req, res) => {
    if (userApiConfig) {
      res.json({
        success: true,
        config: { provider: userApiConfig.provider, model: userApiConfig.model, baseUrl: userApiConfig.baseUrl, hasKey: !!userApiConfig.apiKey }
      });
    } else {
      res.json({ success: true, config: null });
    }
  });

  // 生成章节
  apiApp.post('/api/novel/generate-chapter', async (req, res) => {
    try {
      const { type = 'continue', contextData = {} } = req.body;
      let result;
      
      // 调试日志
      console.log('=== 章节生成请求 ===');
      console.log('当前章节数量:', worldState.novelChapters.length);
      console.log('API配置:', userApiConfig ? '已配置' : '未配置');
      console.log('生成器mockMode:', generator.mockMode);
      console.log('请求类型:', type);
      console.log('contextData:', contextData);
      
      if (type === 'opening' || worldState.novelChapters.length === 0) {
        console.log('生成开篇章节');
        result = await generator.generateOpening(worldState, contextData);
      } else {
        const injections = promptManager.getPendingPrompts().map(p => p.text);
        console.log('续写章节，注入提示词:', injections);
        result = await generator.generateChapter(worldState, { ...contextData, injections });
      }

      const { chapter, ...meta } = result;
      
      // 调试日志
      console.log('===章节生成调试 ===');
      console.log('章节编号:', chapter.number);
      console.log('章节标题:', chapter.title);
      console.log('章节内容长度:', chapter.content ? chapter.content.length : 0);
      console.log('新角色数量:', chapter.newCharacters ? chapter.newCharacters.length : 0);
      console.log('新事件数量:', chapter.newEvents ? chapter.newEvents.length : 0);
      console.log('新势力数量:', chapter.newFactions ? chapter.newFactions.length : 0);
      console.log('内容前100字:', chapter.content ? chapter.content.substring(0, 100) : '无内容');
      console.log('========================');
      
      // 保存当前状态快照用于撤回
      const snapshot = {
        novelChapters: JSON.parse(JSON.stringify(worldState.novelChapters)),
        currentYear: worldState.currentYear,
        fullNovel: worldState.fullNovel,
        cultivators: JSON.parse(JSON.stringify(worldState.cultivators)),
        factions: JSON.parse(JSON.stringify(worldState.factions)),
        eventLog: JSON.parse(JSON.stringify(worldState.eventLog)),
        canonicalEvents: JSON.parse(JSON.stringify(worldState.canonicalEvents)),
        metadata: JSON.parse(JSON.stringify(worldState.metadata)),
        // 设定快照（撤回时一并恢复）
        longTermSettings: JSON.parse(JSON.stringify(worldState.longTermSettings || [])),
        shortTermSettings: JSON.parse(JSON.stringify(worldState.shortTermSettings || []))
      };
      chapterHistory.push(snapshot);
      
      // 应用新章节
      worldState.novelChapters.push(chapter);
      worldState.currentYear = meta.currentYear || worldState.currentYear;
      worldState.fullNovel += chapter.content + '\n\n';
      worldState.metadata.totalChapters = worldState.novelChapters.length;
      worldState.metadata.totalWords += chapter.content.length;

      // 合并新角色
      if (chapter.newCharacters) {
        for (const char of chapter.newCharacters) {
          const existing = worldState.cultivators.find(c => c.name === char.name);
          if (existing) {
            Object.assign(existing, char, { updatedChapter: chapter.number });
          } else {
            // 确保新角色有ID
            const newChar = { ...char, createdChapter: chapter.number };
            if (!newChar.id) {
              newChar.id = `char_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            }
            worldState.cultivators.push(newChar);
          }
        }
      }

      // 合并新事件 - 放宽去重逻辑：同一年+同标题+同描述 才跳过
      if (chapter.newEvents) {
        for (const evt of chapter.newEvents) {
          const exists = worldState.eventLog.find(e => 
            e.year === evt.year && e.title === evt.title && e.description === evt.description
          );
          if (!exists) worldState.eventLog.push({ ...evt, chapter: chapter.number });
        }
      }

      // 合并新势力
      if (chapter.newFactions) {
        for (const fac of chapter.newFactions) {
          const exists = worldState.factions.find(f => f.name === fac.name);
          if (!exists) worldState.factions.push({ ...fac, createdChapter: chapter.number });
        }
      }

      if (meta.perspectiveAnalysis?.suggestions) {
        worldState.pendingPerspectiveSuggestions.push({ chapter: chapter.number, suggestions: meta.perspectiveAnalysis.suggestions });
      }

      if (chapter.canonicalEvents) {
        worldState.canonicalEvents.push(...chapter.canonicalEvents);
      }

      // 处理短期设定落实
      if (meta.settingsFulfilled && meta.settingsFulfilled.length > 0) {
        console.log('[设置] 短期设定落实数量:', meta.settingsFulfilled.length);
        for (const fulfilled of meta.settingsFulfilled) {
          const setting = worldState.shortTermSettings?.find(s => s.id === fulfilled.id);
          if (setting) {
            setting.fulfilled = true;
            setting.fulfilledChapter = chapter.number;
            setting.fulfilledContent = fulfilled.description || '';
            setting.fulfilledAt = Date.now();
            console.log('[设置] 已落实:', setting.text);
          }
        }
      }

      promptManager.clearUsedPrompts();

      res.json({
        success: true,
        chapter: { id: chapter.id, number: chapter.number, title: chapter.title, content: chapter.content, summary: chapter.summary, yearRange: chapter.yearRange, generatedAt: chapter.generatedAt },
        yearRange: meta.yearRange,
        currentYear: worldState.currentYear,
        newCharacters: chapter.newCharacters || [],
        newEvents: chapter.newEvents || [],
        newFactions: chapter.newFactions || [],
        perspectiveAnalysis: meta.perspectiveAnalysis
      });
    } catch (error) {
      console.error('生成失败:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 审查提示词
  apiApp.post('/api/novel/review-setting', async (req, res) => {
    try {
      const { prompt, worldContext = {}, isLongTerm = false } = req.body;
      const context = {
        ...worldContext,
        worldName: worldState.name,
        longTermSettings: worldState.longTermSettings || []
      };
      const result = await reviewer.reviewPrompt(prompt, context, isLongTerm);
      res.json(result);
    } catch (error) {
      console.error('审查失败:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 注入提示词
  apiApp.post('/api/novel/inject-setting', (req, res) => {
    const { input, acknowledged = true } = req.body;
    const prompt = promptManager.addPendingPrompt(input);
    if (!acknowledged) prompt.acknowledged = false;
    res.json({ success: true, pendingCount: promptManager.getPendingPrompts().length });
  });

  apiApp.get('/api/novel/pending-prompts', (req, res) => {
    res.json({ success: true, prompts: promptManager.getPendingPrompts() });
  });

  apiApp.delete('/api/novel/pending-prompts/:id', (req, res) => {
    promptManager.removePrompt(req.params.id);
    res.json({ success: true, pendingCount: promptManager.getPendingPrompts().length });
  });

  // ============ 长期设定管理 ============
  
  // 获取所有长期设定
  apiApp.get('/api/settings/long-term', (req, res) => {
    res.json({
      success: true,
      settings: worldState.longTermSettings || []
    });
  });

  // 添加长期设定
  apiApp.post('/api/settings/long-term', (req, res) => {
    try {
      const { text, category, priority } = req.body;
      if (!text) return res.status(400).json({ success: false, error: '设定内容不能为空' });
      
      const newSetting = {
        id: `setting_long_${Date.now()}`,
        text,
        category: category || 'custom',
        priority: priority || 'normal',
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      
      if (!worldState.longTermSettings) {
        worldState.longTermSettings = [];
      }
      worldState.longTermSettings.push(newSetting);
      
      res.json({ success: true, setting: newSetting });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 更新长期设定
  apiApp.put('/api/settings/long-term/:id', (req, res) => {
    try {
      const { id } = req.params;
      const { text, category, priority } = req.body;
      
      const setting = worldState.longTermSettings?.find(s => s.id === id);
      if (!setting) return res.status(404).json({ success: false, error: '设定不存在' });
      
      if (text !== undefined) setting.text = text;
      if (category !== undefined) setting.category = category;
      if (priority !== undefined) setting.priority = priority;
      setting.updatedAt = Date.now();
      
      res.json({ success: true, setting });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 删除长期设定
  apiApp.delete('/api/settings/long-term/:id', (req, res) => {
    try {
      const { id } = req.params;
      const idx = worldState.longTermSettings?.findIndex(s => s.id === id);
      if (idx === -1 || idx === undefined) {
        return res.status(404).json({ success: false, error: '设定不存在' });
      }
      worldState.longTermSettings.splice(idx, 1);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ============ 短期设定管理 ============
  
  // 获取所有短期设定
  apiApp.get('/api/settings/short-term', (req, res) => {
    res.json({
      success: true,
      settings: worldState.shortTermSettings || []
    });
  });

  // 添加短期设定
  apiApp.post('/api/settings/short-term', (req, res) => {
    try {
      const { text } = req.body;
      if (!text) return res.status(400).json({ success: false, error: '设定内容不能为空' });
      
      const newSetting = {
        id: `setting_short_${Date.now()}`,
        text,
        createdAt: Date.now(),
        fulfilled: false,
        fulfilledChapter: null,
        fulfilledContent: '',
        fulfilledAt: null
      };
      
      if (!worldState.shortTermSettings) {
        worldState.shortTermSettings = [];
      }
      worldState.shortTermSettings.push(newSetting);
      
      res.json({ success: true, setting: newSetting });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 删除短期设定
  apiApp.delete('/api/settings/short-term/:id', (req, res) => {
    try {
      const { id } = req.params;
      const idx = worldState.shortTermSettings?.findIndex(s => s.id === id);
      if (idx === -1 || idx === undefined) {
        return res.status(404).json({ success: false, error: '设定不存在' });
      }
      worldState.shortTermSettings.splice(idx, 1);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 手动标记短期设定已落实
  apiApp.post('/api/settings/short-term/:id/fulfill', (req, res) => {
    try {
      const { id } = req.params;
      const { description } = req.body;
      
      const setting = worldState.shortTermSettings?.find(s => s.id === id);
      if (!setting) return res.status(404).json({ success: false, error: '设定不存在' });
      
      setting.fulfilled = true;
      setting.fulfilledChapter = worldState.metadata.totalChapters;
      setting.fulfilledContent = description || '';
      setting.fulfilledAt = Date.now();
      
      res.json({ success: true, setting });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 视角切换
  apiApp.post('/api/novel/set-perspective', (req, res) => {
    const { characterId, narrativeStyle } = req.body;
    const character = worldState.cultivators.find(c => c.id === characterId);
    if (!character) return res.status(404).json({ success: false, error: '人物不存在' });
    if (worldState.perspective.current) {
      worldState.perspectiveHistory.push({ character: worldState.perspective.current, at: worldState.currentYear, source: 'previous' });
    }
    worldState.perspective = { current: character.name, setAt: Date.now(), setChapter: worldState.metadata.totalChapters, narrativeStyle };
    res.json({ success: true, perspective: worldState.perspective });
  });

  apiApp.get('/api/novel/perspective', (req, res) => {
    res.json({
      success: true,
      currentPerspective: worldState.perspective,
      availablePerspectives: worldState.cultivators.map(c => ({ id: c.id, name: c.name, realm: c.realm, storyImportance: c.storyImportance })),
      perspectiveHistory: worldState.perspectiveHistory,
      pendingSuggestions: worldState.pendingPerspectiveSuggestions
    });
  });

  // 详尽化
  apiApp.post('/api/novel/expand-character', async (req, res) => {
    try {
      const { characterId, includeChapters } = req.body;
      console.log('[DEBUG] 收到expand-character请求, characterId:', characterId);
      
      // 安全检查
      if (!characterId) {
        return res.status(400).json({ success: false, error: '人物ID不能为空' });
      }
      
      const cultivators = worldState.cultivators || [];
      console.log('[DEBUG] 人物数量:', cultivators.length);
      
      let character = cultivators.find(c => c && c.id === characterId);
      if (!character) {
        console.log('[DEBUG] 人物不存在, 尝试模糊匹配');
        const matched = cultivators.find(c => c && (c.id === characterId || c.name === characterId));
        if (matched) {
          console.log('[DEBUG] 模糊匹配成功:', matched.name);
          character = matched;
        } else {
          return res.status(404).json({ success: false, error: '人物不存在: ' + characterId });
        }
      }
      
      console.log('[DEBUG] 准备详尽化人物:', character.name, 'ID:', character.id);
      
      // 安全检查章节数组
      const allChapters = worldState.novelChapters || [];
      const validChapters = allChapters.filter(ch => ch && ch.content);
      const chapters = validChapters.filter(ch => !includeChapters || includeChapters.includes(ch.number));
      console.log('[DEBUG] 有效章节数量:', chapters.length);
      
      const result = await expander.expandCharacter(character, chapters, worldState);
      
      // 安全检查result
      if (!result) {
        console.error('[DEBUG] expandCharacter返回空');
        return res.status(500).json({ success: false, error: '生成失败：返回数据为空' });
      }
      
      const expandedData = result.expandedData || result;
      const debugInfo = result.debugInfo || '';
      
      Object.assign(character, expandedData);
      console.log('[DEBUG] 详尽化完成');
      res.json({ success: true, expandedData, debugInfo });
    } catch (error) {
      console.error('[ERROR] expand-character失败:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  apiApp.post('/api/novel/expand-event', async (req, res) => {
    try {
      const { eventId } = req.body;
      const event = worldState.eventLog.find(e => e.id === eventId);
      if (!event) return res.status(404).json({ success: false, error: '事件不存在' });
      const chapters = worldState.novelChapters.filter(ch => ch.number === event.chapter);
      const expandedData = await expander.expandEvent(event, chapters, worldState);
      res.json({ success: true, expandedData });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  apiApp.post('/api/novel/expand-faction', async (req, res) => {
    try {
      const { factionId } = req.body;
      const faction = worldState.factions.find(f => f.id === factionId);
      if (!faction) return res.status(404).json({ success: false, error: '势力不存在' });
      const chapters = worldState.novelChapters.filter(ch => ch.number === faction.createdChapter);
      const expandedData = await expander.expandFaction(faction, chapters, worldState);
      res.json({ success: true, expandedData });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 获取全文
  apiApp.get('/api/novel/get-full', (req, res) => {
    res.json({
      success: true,
      fullNovel: worldState.fullNovel,
      chapters: worldState.novelChapters.map(ch => ({ 
        id: ch.id, 
        number: ch.number, 
        title: ch.title, 
        summary: ch.summary, 
        yearRange: ch.yearRange,
        content: ch.content
      })),
      metadata: worldState.metadata,
      timeline: worldState.eventLog.map(e => ({ year: e.year, title: e.title, significance: e.significance })),
      // 添加人物和势力数据
      cultivators: worldState.cultivators,
      factions: worldState.factions,
      eventLog: worldState.eventLog
    });
  });

  // 撤回上一章
  apiApp.post('/api/novel/undo-chapter', async (req, res) => {
    if (chapterHistory.length === 0) {
      return res.json({ success: false, error: '没有可以撤回的章节' });
    }
    
    const currentChapterCount = worldState.novelChapters.length;
    
    // 如果是撤回第一章，重新生成开篇
    if (currentChapterCount === 1) {
      console.log('=== 撤回第一章，重新生成开篇 ===');
      
      // 保存当前设定（用于重新生成）
      const savedLongTermSettings = JSON.parse(JSON.stringify(worldState.longTermSettings || []));
      const savedShortTermSettings = JSON.parse(JSON.stringify(worldState.shortTermSettings || []));
      
      // 保留 initialPlot 用于重新生成
      const initialPlot = worldState.initialPlot;
      
      // 重置世界状态（但保留设定）
      worldState.novelChapters = [];
      worldState.fullNovel = '';
      worldState.cultivators = [];
      worldState.factions = [];
      worldState.eventLog = [];
      worldState.canonicalEvents = [];
      worldState.currentYear = 1;
      worldState.metadata = { totalChapters: 0, totalWords: 0 };
      worldState.perspective = { current: null, setAt: null, setChapter: null };
      worldState.pendingPerspectiveSuggestions = [];
      worldState.perspectiveHistory = [];
      // 恢复设定
      worldState.longTermSettings = savedLongTermSettings;
      worldState.shortTermSettings = savedShortTermSettings;
      
      // 清空撤回历史
      chapterHistory = [];
      
      // 重新生成开篇
      try {
        console.log('开始重新生成开篇，initialPlot:', initialPlot);
        console.log('长期设定:', savedLongTermSettings);
        
        const result = await generator.generateOpening(worldState, {});
        const { chapter, ...meta } = result;
        
        // 应用新章节
        worldState.novelChapters.push(chapter);
        worldState.currentYear = meta.currentYear || 1;
        worldState.fullNovel = chapter.content + '\n\n';
        worldState.metadata.totalChapters = 1;
        worldState.metadata.totalWords = chapter.content.length;
        
        // 合并角色
        if (chapter.newCharacters) {
          for (const char of chapter.newCharacters) {
            const newChar = { ...char, createdChapter: 1 };
            if (!newChar.id) {
              newChar.id = `char_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            }
            worldState.cultivators.push(newChar);
          }
        }
        
        // 合并事件
        if (chapter.newEvents) {
          for (const evt of chapter.newEvents) {
            const exists = worldState.eventLog.find(e => 
              e.year === evt.year && e.title === evt.title && e.description === evt.description
            );
            if (!exists) {
              worldState.eventLog.push({ ...evt, id: `evt_${Date.now()}_${Math.random().toString(36).substr(2, 5)}` });
            }
          }
        }
        
        // 合并势力
        if (chapter.newFactions) {
          for (const fac of chapter.newFactions) {
            const exists = worldState.factions.find(f => f.name === fac.name);
            if (!exists) {
              const newFaction = { ...fac, createdChapter: 1 };
              if (!newFaction.id) {
                newFaction.id = `fac_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
              }
              worldState.factions.push(newFaction);
            }
          }
        }
        
        // 处理 settingsFulfilled
        if (meta.settingsFulfilled && meta.settingsFulfilled.length > 0) {
          for (const fulfilledId of meta.settingsFulfilled) {
            const idx = worldState.shortTermSettings.findIndex(s => s.id === fulfilledId);
            if (idx !== -1) {
              worldState.shortTermSettings.splice(idx, 1);
            }
          }
        }
        
        console.log('=== 重新生成开篇完成 ===');
        console.log('新章节标题:', chapter.title);
        console.log('新章节长度:', chapter.content.length);
        
        res.json({
          success: true,
          message: '已重新生成开篇',
          isRegenerated: true,
          chapter: chapter,
          currentChapters: 1
        });
      } catch (e) {
        console.error('重新生成开篇失败:', e);
        res.status(500).json({ success: false, error: '重新生成开篇失败: ' + e.message });
      }
      return;
    }
    
    // 正常撤回（非第一章）
    const snapshot = chapterHistory.pop();
    worldState.novelChapters = snapshot.novelChapters;
    worldState.currentYear = snapshot.currentYear;
    worldState.fullNovel = snapshot.fullNovel;
    worldState.cultivators = snapshot.cultivators;
    worldState.factions = snapshot.factions;
    worldState.eventLog = snapshot.eventLog;
    worldState.canonicalEvents = snapshot.canonicalEvents;
    worldState.metadata = snapshot.metadata;
    // 恢复设定快照
    worldState.longTermSettings = snapshot.longTermSettings || [];
    worldState.shortTermSettings = snapshot.shortTermSettings || [];
    
    console.log('=== 章节已撤回 ===');
    console.log('当前章节数:', worldState.novelChapters.length);
    
    res.json({ 
      success: true, 
      message: '已撤回上一章',
      currentChapters: worldState.novelChapters.length
    });
  });

  // 获取撤回状态
  apiApp.get('/api/novel/undo-status', (req, res) => {
    res.json({ 
      success: true, 
      canUndo: chapterHistory.length > 0,
      historyCount: chapterHistory.length
    });
  });

  // 世界状态
  apiApp.get('/api/world-state', (req, res) => {
    res.json({
      success: true,
      worldState: { id: worldState.id, name: worldState.name, currentYear: worldState.currentYear, metadata: worldState.metadata, perspective: worldState.perspective, canonicalEventsCount: worldState.canonicalEvents.filter(e => !e.settled).length }
    });
  });

  apiApp.get('/api/all-data', (req, res) => {
    res.json({ success: true, data: worldState });
  });

  // 世界管理
  apiApp.post('/api/world/create', (req, res) => {
    const { name, initialPlot, genre, style, elements, protagonist, customGenre, customStyle, customElements, longTermSettings, sourceNovel } = req.body;
    console.log('=== 创建新世界 ===', name);
    
    // 处理长期设定
    const settings = [];
    if (longTermSettings && longTermSettings.length > 0) {
      for (const s of longTermSettings) {
        settings.push({
          id: `setting_long_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          text: s.text || s,
          category: s.category || 'custom',
          priority: s.priority || 'normal',
          createdAt: Date.now(),
          updatedAt: Date.now()
        });
      }
    }
    
    // 创建新世界时会创建新的AI对话线程（在generateOpening中调用）
    worldState = {
      id: 'world_' + Date.now(), name: name || '新世界', currentYear: 1, novelText: '', fullNovel: '', novelChapters: [], cultivators: [], factions: [], eventLog: [], locations: [], canonicalEvents: [],
      perspective: { current: null, setAt: null, setChapter: null },
      pendingPerspectiveSuggestions: [], perspectiveHistory: [],
      metadata: { totalChapters: 0, totalWords: 0 },
      initialPlot: initialPlot || '',
      // 长期设定
      longTermSettings: settings,
      // 短期设定
      shortTermSettings: [],
      // 世界配置
      worldConfig: {
        genre: genre || 'cultivation',
        style: style || 'webNovel',
        elements: elements || [],
        customGenre: customGenre || '',
        customStyle: customStyle || '',
        customElements: customElements || '',
        protagonist: protagonist || ''
      },
      // ★ L3 源小说参考（基于现有小说创作场景）
      sourceNovel: sourceNovel && sourceNovel.title ? sourceNovel : null
    };
    res.json({ success: true, worldState: { id: worldState.id, name: worldState.name, initialPlot: worldState.initialPlot, longTermSettings: worldState.longTermSettings } });
  });

  // 获取世界配置
  apiApp.get('/api/world/config', (req, res) => {
    res.json({
      success: true,
      config: worldState.worldConfig || {
        genre: 'cultivation',
        style: 'webNovel',
        elements: [],
        customGenre: '',
        customStyle: '',
        customElements: '',
        protagonist: ''
      },
      name: worldState.name || '修真世界'
    });
  });

  apiApp.post('/api/world/save', (req, res) => {
    const { saveId, saveName, description } = req.body;
    const saveData = {
      id: saveId || 'save_' + Date.now(),
      name: saveName || worldState.name,
      description: description || '',
      savedAt: new Date().toISOString(),
      worldState: { ...worldState },
      apiConfig: userApiConfig ? { provider: userApiConfig.provider, model: userApiConfig.model, baseUrl: userApiConfig.baseUrl } : null,
      aiThreadId: generator.getThreadId()
    };
    writeLog('=== 保存世界 ===');
    writeLog('AI对话线程ID: ' + saveData.aiThreadId);
    savedWorlds[saveData.id] = saveData;
    
    // 持久化到文件
    const saved = saveToFile(SAVES_FILE, savedWorlds);
    writeLog('文件保存' + (saved ? '成功' : '失败'));
    
    res.json({ success: true, saveId: saveData.id, savedAt: saveData.savedAt });
  });

  apiApp.post('/api/world/load', (req, res) => {
    const { saveId } = req.body;
    
    // 先从文件加载（如果内存中没有）
    if (Object.keys(savedWorlds).length === 0) {
      const loadedSaves = loadFromFile(SAVES_FILE);
      if (loadedSaves) {
        savedWorlds = loadedSaves;
        writeLog('从文件加载了 ' + Object.keys(savedWorlds).length + ' 个存档');
      }
    }
    
    const saveData = savedWorlds[saveId];
    if (!saveData) return res.status(404).json({ success: false, error: '存档不存在' });
    worldState = { ...saveData.worldState };
    
    if (saveData.aiThreadId) {
      writeLog('=== 加载世界，恢复AI对话 ===');
      writeLog('恢复对话ID: ' + saveData.aiThreadId);
      generator.restoreThread(saveData.aiThreadId);
    }
    
    if (saveData.apiConfig && userApiConfig?.apiKey) {
      generator.configure({ ...userApiConfig, ...saveData.apiConfig });
    }
    res.json({ success: true, worldState: { id: worldState.id, name: worldState.name, currentYear: worldState.currentYear, metadata: worldState.metadata } });
  });

  apiApp.get('/api/world/saves', (req, res) => {
    // 先从文件加载（如果内存中没有）
    if (Object.keys(savedWorlds).length === 0) {
      const loadedSaves = loadFromFile(SAVES_FILE);
      if (loadedSaves) {
        savedWorlds = loadedSaves;
        writeLog('从文件加载了 ' + Object.keys(savedWorlds).length + ' 个存档');
      }
    }
    
    const saves = Object.values(savedWorlds).map(s => ({ id: s.id, name: s.name, description: s.description, savedAt: s.savedAt, chapters: s.worldState.metadata?.totalChapters || 0, words: s.worldState.metadata?.totalWords || 0 }));
    saves.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
    writeLog('获取存档列表，共 ' + saves.length + ' 个存档');
    res.json({ success: true, saves });
  });

  // 调试：获取路径信息
  apiApp.get('/api/debug/paths', (req, res) => {
    res.json({
      success: true,
      paths: {
        __dirname: __dirname,
        DATA_DIR: DATA_DIR,
        SAVES_FILE: SAVES_FILE,
        LOG_FILE: LOG_FILE,
        dataDirExists: fs.existsSync(DATA_DIR),
        savesFileExists: fs.existsSync(SAVES_FILE)
      }
    });
  });

  // 调试：获取日志
  apiApp.get('/api/debug/log', (req, res) => {
    try {
      if (fs.existsSync(LOG_FILE)) {
        const content = fs.readFileSync(LOG_FILE, 'utf-8');
        res.json({ success: true, content });
      } else {
        res.json({ success: true, content: '日志文件不存在' });
      }
    } catch (e) {
      res.json({ success: false, error: e.message });
    }
  });

  // 调试：清空日志
  apiApp.post('/api/debug/clear', (req, res) => {
    try {
      fs.writeFileSync(LOG_FILE, '');
      writeLog('=== 日志已清空 ===');
      res.json({ success: true });
    } catch (e) {
      res.json({ success: false, error: e.message });
    }
  });

  // ★ L3 增强：从 TXT 文本中提取源小说信息
  apiApp.post('/api/extract-novel', async (req, res) => {
    try {
      const { text, maxChapters = 300 } = req.body || {};
      if (!text || typeof text !== 'string') {
        return res.status(400).json({ success: false, error: '文本内容不能为空' });
      }
      if (text.length < 500) {
        return res.status(400).json({ success: false, error: '文本过短（至少 500 字）' });
      }
      if (text.length > 50 * 10000) {
        return res.status(400).json({ success: false, error: '文本过长（>50万字）' });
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
            onProgress: (progress) => sendEvent({ type: 'progress', ...progress })
          });
          sendEvent({ type: 'result', ...result });
          res.write('data: [DONE]\n\n');
          res.end();
        } catch (e) {
          sendEvent({ type: 'error', error: e.message });
          res.end();
        }
      } else {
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

  // 悬浮窗控制
  apiApp.post('/api/overlay/open', (req, res) => {
    createOverlayWindow();
    res.json({ success: true });
  });

  apiApp.post('/api/overlay/close', (req, res) => {
    closeOverlayWindow();
    res.json({ success: true });
  });

  apiApp.get('/api/overlay/status', (req, res) => {
    res.json({ success: true, isOpen: !!overlayWindow });
  });

  // 启动独立悬浮助手进程
  apiApp.post('/api/overlay/launch', async (req, res) => {
    try {
      const { spawn } = await import('child_process');
      const exePath = process.execPath;
      
      console.log('启动悬浮助手，exePath:', exePath);
      console.log('isPackaged:', app.isPackaged);
      
      const workDir = app.isPackaged ? path.dirname(exePath) : path.join(__dirname, '..');
      console.log('工作目录:', workDir);
      
      spawn(exePath, ['--overlay'], {
        detached: true,
        stdio: 'ignore',
        shell: true,
        cwd: workDir
      });
      console.log('悬浮助手进程已启动');
      res.json({ success: true });
    } catch (e) {
      console.error('启动悬浮助手失败:', e);
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // 启动服务器
  server = apiApp.listen(PORT, () => {
    console.log(`修真世界模拟器 API服务器运行在 http://localhost:${PORT}`);
  });
}

// 关闭服务器
function closeServer() {
  if (server) {
    server.close(() => {
      console.log('API服务器已关闭');
      server = null;
    });
    // 强制关闭超时的连接
    server.on('close', () => {
      if (process.platform !== 'darwin') app.quit();
    });
    // 3秒超时强制退出
    setTimeout(() => {
      if (process.platform !== 'darwin') app.quit();
    }, 3000);
  } else {
    if (process.platform !== 'darwin') app.quit();
  }
}

// IPC监听：接收主窗口数据并转发给悬浮助手
let latestOverlayData = null;
ipcMain.on('overlay-data', (event, data) => {
  latestOverlayData = data;
  // 转发给悬浮助手窗口
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('overlay-data-update', data);
  }
});

// 检测是否为悬浮助手模式（独立进程）
const isOverlayMode = process.argv.includes('--overlay');

// 获取最后的数据（悬浮助手连接时调用）
ipcMain.handle('get-overlay-data', () => {
  return latestOverlayData;
});

// 应用启动
app.whenReady().then(() => {
  if (isOverlayMode) {
    // 悬浮助手独立模式：不启动后端服务，只显示悬浮窗
    console.log('启动悬浮助手独立窗口');
    createOverlayWindow();
  } else {
    // 正常模式：启动后端服务和主窗口
    startAPIServer();
    createWindow();
  }
});

// 确保所有窗口关闭时退出应用
app.on('window-all-closed', () => {
  if (!isOverlayMode) {
    closeServer();
  } else {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (server) server.close();
});

app.on('activate', () => {
  if (mainWindow === null) createWindow();
});