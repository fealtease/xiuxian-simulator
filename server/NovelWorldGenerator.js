/**
 * AI小说生成器 - 基于设计方案v2.2
 * 支持多种AI提供商
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { assembleContext, suggestPinnedChapters, formatChapterSummary } from './ContextManager.js';
import { createCharacter, createEvent, createFaction, createChapter } from './worldState.js';
import { PromptBuilder } from './PromptPresets.js';
import { methodologyInjector } from './MethodologyInjector.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOG_FILE = path.join(__dirname, '..', 'debug.log');

function writeLog(msg) {
  const ts = new Date().toISOString();
  const line = `[${ts}] [Generator] ${msg}\n`;
  fs.appendFileSync(LOG_FILE, line);
}

// 解析中文数字
function parseChineseNumber(text) {
  const chineseDigits = {
    '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5,
    '六': 6, '七': 7, '八': 8, '九': 9, '十': 10,
    '百': 100, '千': 1000, '万': 10000
  };
  
  text = text.trim();
  
  // 如果是纯数字
  if (/^\d+$/.test(text)) {
    return parseInt(text);
  }
  
  // 如果是中文数字
  let total = 0;
  let current = 0;
  
  for (let char of text) {
    if (chineseDigits[char] !== undefined) {
      const value = chineseDigits[char];
      if (value >= 100) {
        if (current > 0) total += current * value;
        else total = value;
        current = 0;
      } else {
        current += value;
      }
    }
  }
  total += current;
  
  // 处理"十几"的情况
  if (text.includes('十') && !text.includes('百') && !text.includes('千')) {
    const parts = text.split('十');
    if (parts[0] === '') return 10 + total;
    if (parts[1] === '' || parts[1] === '几') return 10 + (current || 0);
  }
  
  return total || 0;
}

// 解析时间推进
function parseChineseTime(timeStr) {
  const unitMap = {
    '年': 1,
    '载': 1,
    '岁': 1,
    '月': 1/12,
    '日': 1/365,
    '天': 1/365
  };
  
  let totalYears = 0;
  
  // 匹配各种时间表达
  const patterns = [
    // "三年后"、"三十年后"、"十载后"等
    /([零一二二三四五六七八九十百千\d]+)\s*(年|载|岁)后/,
    // "三年后" - 短格式
    /([零一二二三四五六七八九十百千\d]+)\s*(年|载)/,
    // "三月后"
    /([零一二二三四五六七八九十百千\d]+)\s*(月)后?/,
    // "数年后"、"十余年后"
    /(数|余|十几|几十)\s*(年|载|岁)/,
    // "数载"
    /(数|余)\s*(载|岁月|光阴)/
  ];
  
  for (const pattern of patterns) {
    const match = timeStr.match(pattern);
    if (match) {
      let amount = 0;
      
      if (match[1] === '数') amount = 3; // 数 = 约3
      else if (match[1] === '余') amount = 5; // 余 = 约5
      else if (match[1] === '十几') amount = 15;
      else if (match[1] === '几十') amount = 50;
      else amount = parseChineseNumber(match[1]);
      
      const unit = match[2] || match[1];
      const years = unitMap[unit] !== undefined ? amount * unitMap[unit] : amount;
      totalYears += years;
    }
  }
  
  return totalYears;
}

class NovelWorldGenerator {
  constructor() {
    this.openai = null;
    this.config = null;
    this.conversationId = null;
    this.promptBuilder = new PromptBuilder();
  }

  // 从正文中解析时间推进
  parseTimeAdvance(content, currentYear) {
    writeLog('=== 解析时间推进 ===');
    
    let newYear = currentYear;
    let timeAdvance = 0;
    let advanceDescription = '';
    let advanceType = 'unspecified';
    
    // 0. 最优先：解析正文中AI生成的时间标记 [时间:第X年]
    const tagMatches = content.match(/\[时间:第([零一二三四五六七八九十百千\d]+)年\]/g);
    if (tagMatches && tagMatches.length > 0) {
      // 获取最后一个时间标记（章节结束时的时间）
      const lastTag = tagMatches[tagMatches.length - 1];
      const yearMatch = lastTag.match(/第([零一二三四五六七八九十百千\d]+)年/);
      if (yearMatch) {
        let yearNum;
        if (/^\d+$/.test(yearMatch[1])) {
          yearNum = parseInt(yearMatch[1]);
        } else {
          yearNum = parseChineseNumber(yearMatch[1]);
        }
        
        if (yearNum >= currentYear) {
          newYear = yearNum;
          timeAdvance = yearNum - currentYear;
          advanceDescription = '从时间标记: ' + lastTag;
          advanceType = 'tag';
          writeLog('从时间标记获取年份: ' + newYear + ', 推进: ' + timeAdvance + '年');
          return { newYear, timeAdvance, advanceDescription, advanceType };
        }
      }
    }
    
    // 1. 从JSON元数据中获取年份
    // 匹配 currentYear 字段
    const yearMatch = content.match(/\"currentYear\"\s*:\s*(\d+)/);
    if (yearMatch) {
      const parsedYear = parseInt(yearMatch[1]);
      if (parsedYear > currentYear) {
        newYear = parsedYear;
        timeAdvance = parsedYear - currentYear;
        advanceDescription = '从JSON元数据';
        advanceType = 'explicit';
        writeLog('从JSON元数据获取年份: ' + newYear + ', 推进: ' + timeAdvance + '年');
        return { newYear, timeAdvance, advanceDescription, advanceType };
      }
    }
    
    // 匹配 yearRange.end
    const yearRangeMatch = content.match(/\"yearRange\"\s*:\s*\{[^}]*\"end\"\s*:\s*(\d+)/);
    if (yearRangeMatch) {
      const endYear = parseInt(yearRangeMatch[1]);
      if (endYear > currentYear) {
        newYear = endYear;
        timeAdvance = endYear - currentYear;
        advanceDescription = '从yearRange.end';
        advanceType = 'range';
        writeLog('从yearRange.end获取年份: ' + newYear);
        return { newYear, timeAdvance, advanceDescription, advanceType };
      }
    }
    
    // 2. 从正文中提取明确的时间表达
    const timePatterns = [
      // "时间来到第X年"、"故事发展到第X年"
      /时间[来到移转]*(?:到|至|第)([零一二三四五六七八九十百千\d]+)\s*年/,
      /故事?发展?(?:到|至|第)([零一二三四五六七八九十百千\d]+)\s*年/,
      /转眼[间]*(?:过|到|至)([零一二三四五六七八九十百千\d]+)\s*年/,
      /不知不觉?(?:已?|经)(?:过|到|至)([零一二三四五六七八九十百千\d]+)\s*年/,
      /已是?(?:第)?([零一二三四五六七八九十百千\d]+)\s*年/,
      /(?:第)?([零一二三四五六七八九十百千\d]+)\s*年后/,
      // "修炼了X年"
      /修炼[了又]?\s*([零一二三四五六七八九十百千\d]+)\s*(?:年|载|岁月)/,
      // "十多年后"等模糊表达
      /(数|十余|几十|百年|千年)\s*(?:年|载|岁月)后/,
      // "时光荏苒，X年过去"
      /时光(?:荏苒|流逝|飞逝)[，,]?\s*([零一二三四五六七八九十百千\d]+)\s*(?:年|载)/
    ];
    
    for (let i = 0; i < timePatterns.length; i++) {
      const match = content.match(timePatterns[i]);
      if (match) {
        const timeStr = match[0];
        const parsed = parseChineseTime(timeStr);
        
        if (parsed > 0) {
          // 如果是具体数字
          if (/^\d+$/.test(match[1]) || this.isChineseNumber(match[1])) {
            let yearNum;
            if (/^\d+$/.test(match[1])) {
              yearNum = parseInt(match[1]);
            } else {
              yearNum = parseChineseNumber(match[1]);
            }
            
            if (yearNum > currentYear) {
              newYear = yearNum;
              timeAdvance = yearNum - currentYear;
              advanceDescription = timeStr;
              advanceType = 'explicit_year';
              writeLog('从正文提取年份: ' + timeStr + ' -> ' + yearNum);
              return { newYear, timeAdvance, advanceDescription, advanceType };
            }
          } else {
            // 模糊时间：数年后、十余年后等
            timeAdvance = parsed;
            newYear = currentYear + Math.round(parsed);
            advanceDescription = timeStr;
            advanceType = 'fuzzy';
            writeLog('从正文提取模糊时间: ' + timeStr + ' -> +' + parsed + '年');
            return { newYear, timeAdvance, advanceDescription, advanceType };
          }
        }
        break;
      }
    }
    
    // 3. 检查章节内容中的时间线暗示（查看最后部分）
    const lastPart = content.slice(-1000);
    const lastTimeMatch = lastPart.match(/(?:第)?([零一二三四五六七八九十百千\d]+)\s*年/);
    if (lastTimeMatch) {
      let yearNum;
      if (/^\d+$/.test(lastTimeMatch[1])) {
        yearNum = parseInt(lastTimeMatch[1]);
      } else {
        yearNum = parseChineseNumber(lastTimeMatch[1]);
      }
      
      if (yearNum > currentYear) {
        newYear = yearNum;
        timeAdvance = yearNum - currentYear;
        advanceDescription = '从章节末尾提取';
        advanceType = 'chapter_end';
        writeLog('从章节末尾获取年份: ' + yearNum);
        return { newYear, timeAdvance, advanceDescription, advanceType };
      }
    }
    
    // 4. 如果完全没有检测到时间推进，年份保持不变
    if (timeAdvance === 0) {
      newYear = currentYear; // 保持当前年份不变
      advanceDescription = '未检测到时间推进';
      advanceType = 'none';
      writeLog('未检测到时间推进，年份保持不变: ' + currentYear);
    }
    
    return { newYear, timeAdvance, advanceDescription, advanceType };
  }
  
  // 检查是否为中文数字
  isChineseNumber(text) {
    const chineseDigits = '零一二三四五六七八九十百千万';
    return [...text].some(char => chineseDigits.includes(char));
  }

  configure(config) {
    console.log('=== Generator Config ===');
    console.log('Config:', JSON.stringify(config));
    this.config = config;
    this.openai = null;
    
    // 更新提示词构建器配置
    if (config.genre && !config.customGenre) {
      this.promptBuilder.setGenre(config.genre);
    }
    if (config.style && !config.customStyle) {
      this.promptBuilder.setStyle(config.style);
    }
    if (config.elements && !config.customElements) {
      this.promptBuilder.setElements(config.elements);
    }
    
    // 设置自定义选项
    if (config.customGenre) {
      this.promptBuilder.setCustomGenre(config.customGenre);
    }
    if (config.customStyle) {
      this.promptBuilder.setCustomStyle(config.customStyle);
    }
    if (config.customElements) {
      this.promptBuilder.setCustomElements(config.customElements);
    }
  }

  createNewThread() {
    this.conversationId = null;
    console.log('=== New Thread Created ===');
  }

  restoreThread(conversationId) {
    this.conversationId = conversationId;
    console.log('=== Restore Thread ===', conversationId);
  }

  getThreadId() {
    return this.conversationId;
  }

  async initClient() {
    console.log('=== initClient ===');
    console.log('apiKey exists:', !!this.config?.apiKey);
    
    if (!this.config?.apiKey) {
      console.log('[WARN] API key empty, mock mode!');
      this.mockMode = true;
      return;
    }
    this.mockMode = false;
    
    const OpenAI = (await import('openai')).default;
    this.openai = new OpenAI({
      apiKey: this.config.apiKey,
      baseURL: this.config.baseUrl || undefined
    });
  }

  async generateOpening(worldState, userSettings = {}) {
    this.createNewThread();
    
    try {
      await this.initClient();
    } catch (e) {
      console.error('initClient error:', e);
    }
    
    const worldName = worldState.name;
    const protagonist = userSettings.protagonist || worldState.protagonist || null;
    const initialPlot = userSettings.initialPlot || '天地初开，修仙文明萌芽的时代';
    const sourceNovel = userSettings.sourceNovel || worldState.sourceNovel || null;
    
    const systemPrompt = this.buildSystemPrompt(worldName, protagonist, true);
    const userPrompt = this.buildOpeningPrompt(worldName, initialPlot, protagonist, sourceNovel);

    // ★ L3 注入：把源小说信息持久化到 worldState，后续章节续写自动复用
    if (sourceNovel && sourceNovel.title) {
      worldState.sourceNovel = sourceNovel;
      console.log('[L3] 已注入源小说参考信息:', sourceNovel.title);
    }

    const response = await this.callAI(systemPrompt, userPrompt);
    return this.parseChapterResponse(response, 1, worldState);
  }

  async generateChapter(worldState, userSettings = {}) {
    await this.initClient();
    
    const { injections = [], pinnedChapters = [] } = userSettings;
    const currentChapter = worldState.novelChapters.length + 1;
    
    const aiRecommendations = suggestPinnedChapters(worldState);
    
    const { context, usedTokens, remainingTokens } = assembleContext(
      worldState,
      aiRecommendations,
      pinnedChapters
    );

    const systemPrompt = this.buildSystemPrompt(worldState.name, worldState.perspective.current, false);
    const userPrompt = this.buildContinuePrompt(
      worldState,
      currentChapter,
      context,
      injections,
      remainingTokens
    );

    const response = await this.callAI(systemPrompt, userPrompt);
    return this.parseChapterResponse(response, currentChapter, worldState);
  }

  buildSystemPrompt(worldName, perspective, isOpening) {
    const wordMin = this.config?.wordCountMin || 2000;
    const wordMax = this.config?.wordCountMax || 4000;
    // L1 融合 · oh-story · 在 PromptBuilder 输出尾部追加方法论块
    const stage = isOpening ? 'opening' : 'continuation';
    const methodologyBlock = methodologyInjector.inject(stage);
    return this.promptBuilder.buildSystemPrompt(worldName, isOpening, wordMin, wordMax, perspective)
      + methodologyBlock;
  }

  buildOpeningPrompt(worldName, initialPlot, protagonist, sourceNovel = null) {
    let prompt = '';
    
    // ★ L3 注入：源小说参考信息（基于现有小说创作场景）
    if (sourceNovel && sourceNovel.title) {
      prompt += this.buildSourceNovelBlock(sourceNovel);
    }
    
    prompt += `请为修真世界"${worldName}"创作开篇章节。\n`;
    prompt += `用户设定：${initialPlot}\n`;
    
    if (protagonist) {
      prompt += `\n【重要】主角名字为"${protagonist}"，故事必须以该角色为主视角展开。\n`;
    }
    
    prompt += `\n请直接开始创作小说正文。`;
    return prompt;
  }

  // ★ L3 核心方法：把用户的源小说信息构造成结构化提示词块
  buildSourceNovelBlock(sourceNovel) {
    if (!sourceNovel || !sourceNovel.title) return '';
    
    const usageNames = {
      worldview: '借用世界观',
      characters: '借用人物',
      storyline: '借用故事线',
      style: '参考文风'
    };
    
    let block = '【源小说参考信息】\n';
    block += `标题：《${sourceNovel.title}》\n`;
    if (sourceNovel.protagonist) block += `主角：${sourceNovel.protagonist}\n`;
    if (sourceNovel.powerSystem) block += `修炼/能力体系：${sourceNovel.powerSystem}\n`;
    if (sourceNovel.worldSetting) block += `世界设定：${sourceNovel.worldSetting}\n`;
    if (sourceNovel.usage && sourceNovel.usage.length > 0) {
      const usageText = sourceNovel.usage.map(u => usageNames[u] || u).join('、');
      block += `借用方式：${usageText}\n`;
    }
    if (sourceNovel.notes) block += `补充说明：${sourceNovel.notes}\n`;
    
    block += '\n【创作要求】\n';
    block += '基于以上参考信息进行二次创作：\n';
    block += '- 人物名、世界观术语可借鉴，但剧情必须原创\n';
    block += '- 不要复述原作情节，要有自己的创新演绎\n';
    block += '- 风格可参考原作特征描述\n';
    
    return block + '\n\n';
  }

  // ★ L3 增强：分章检测（识别网文章节标题）
  // 支持：第X章、第X回、卷X、Chapter X、Chapter X:、序章、楔子、尾声、后记 等
  splitChapters(text) {
    if (!text || text.length < 100) return [];

    // 预处理：统一换行符，去除 BOM
    const cleanText = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // 章节标题正则（宽松匹配，按优先级排序）
    const patterns = [
      // 第X章/回/节/卷 [标题]   (中文数字或阿拉伯数字)
      /^[ \t]*第[ \t]*([零一二三四五六七八九十百千0-9]+)[ \t]*(章|回|节|卷|篇)[ \t]*[:：、\.]?[ \t]*(.{0,80})$/m,
      // Chapter X / CHAPTER X
      /^[ \t]*(?:Chapter|CHAPTER|chapter)[ \t]+(\d+|[IVXLCDM]+)[ \t]*[:：\.][ \t]*(.{0,80})$/m,
      // 卷X [标题]
      /^[ \t]*卷[ \t]*([零一二三四五六七八九十百千0-9]+)[ \t]*[:：、\.]?[ \t]*(.{0,80})$/m,
      // 序章/楔子/引子/前言/尾声/后记/番外
      /^[ \t]*(序章|楔子|引子|前言|尾声|后记|番外|外篇|终章)[ \t]*[:：]?[ \t]*(.{0,80})$/m
    ];

    // 找到所有可能的章节位置
    const candidates = [];
    for (const pattern of patterns) {
      const re = new RegExp(pattern.source, 'gm');
      let match;
      while ((match = re.exec(cleanText)) !== null) {
        candidates.push({
          index: match.index,
          fullMatch: match[0].trim(),
          // 提取章节标题
          title: this._cleanChapterTitle(match[0].trim())
        });
        // 防止零长度匹配死循环
          if (match.index === re.lastIndex) re.lastIndex++;
      }
    }

    if (candidates.length === 0) {
      // 没有识别到章节，整个文本作为一章
      return [{
        index: 0,
        title: '全文',
        content: cleanText,
        start: 0,
        end: cleanText.length
      }];
    }

    // 按位置排序、去重（同一位置只保留第一个匹配）
    candidates.sort((a, b) => a.index - b.index);
    const seen = new Set();
    const uniqueCandidates = candidates.filter(c => {
      const key = c.index;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // 构造章节列表
    const chapters = [];
    for (let i = 0; i < uniqueCandidates.length; i++) {
      const current = uniqueCandidates[i];
      const next = uniqueCandidates[i + 1];
      const start = current.index;
      const end = next ? next.index : cleanText.length;
      const content = cleanText.substring(start, end).trim();
      // 过滤过短的"章节"（可能是目录、页眉等误识别）
      if (content.length < 50) continue;
      chapters.push({
        index: chapters.length,
        title: current.title || `第 ${chapters.length + 1} 章`,
        content: content,
        start: start,
        end: end,
        charCount: content.length
      });
    }
    return chapters;
  }

  _cleanChapterTitle(raw) {
    // 去除行首空白和多余符号
    let t = raw.replace(/^[ \t]*第[ \t]*[零一二三四五六七八九十百千0-9]+[ \t]*(章|回|节|卷|篇)[ \t]*/, '');
    t = t.replace(/^[ \t]*(Chapter|CHAPTER|chapter)[ \t]+\d+[ \t]*/, '');
    t = t.replace(/^[ \t]*卷[ \t]*[零一二三四五六七八九十百千0-9]+[ \t]*/, '');
    t = t.replace(/^[ \t]*(序章|楔子|引子|前言|尾声|后记|番外|外篇|终章)[ \t]*/, '');
    // 去除开头标点
    t = t.replace(/^[:：、\.\s]+/, '').trim();
    if (!t) return null;
    return t.length > 60 ? t.substring(0, 60) + '...' : t;
  }

  // ★ L3 增强：单章节摘要提取
  async _extractChapterSummary(chapter, onProgress) {
    // 取章节前 3000 字 + 后 1000 字（关键内容通常在开头和结尾）
    const len = chapter.content.length;
    let sampleText;
    if (len <= 5000) {
      sampleText = chapter.content;
    } else {
      const head = chapter.content.substring(0, 3000);
      const tail = chapter.content.substring(len - 1000);
      sampleText = head + '\n\n[...]\n\n' + tail;
    }

    const systemPrompt = '你是一名专业的小说分析师，擅长从章节正文中提取关键设定。请严格按 JSON 格式输出，不要复述原文情节。';
    const userPrompt = `请分析以下小说章节，提取关键信息（**仅输出 JSON，不要其他内容**）：

【章节标题】${chapter.title}

【章节内容片段（前 3000 字 + 后 1000 字）】
${sampleText}

【请输出以下 JSON 格式】
\`\`\`json
{
  "title": "${chapter.title}",
  "summary": "本章一句话摘要（不超过 30 字）",
  "mainCharacters": ["本章出现的主要人物（姓名 + 一句话身份）"],
  "keyEvents": ["本章关键事件 1-2 个"],
  "newSettings": ["本章新出现的设定（境界/法宝/地点等，没有则留空）"]
}
\`\`\``;

    try {
      const response = await this.callAI(systemPrompt, userPrompt);
      // 提取 JSON 块
      const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/) || response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
        return {
          ...parsed,
          charCount: len
        };
      }
      return null;
    } catch (e) {
      writeLog(`[Extract] Chapter ${chapter.index} failed: ${e.message}`);
      return null;
    }
  }

  // ★ L3 增强：合并所有章节提取结果，生成结构化的 sourceNovel
  async _mergeChapterExtracts(chapterExtracts, worldNameHint = '') {
    if (chapterExtracts.length === 0) {
      throw new Error('没有可用的章节提取结果');
    }

    // 合并所有章节摘要
    const aggregateText = chapterExtracts
      .slice(0, 50) // 最多取前 50 章给 AI 整合，避免超长
      .map((c, i) => `【第${i + 1}章：${c.title || '未知'}】\n${c.summary || ''}\n${(c.mainCharacters || []).join('、')}\n${(c.keyEvents || []).join('；')}`)
      .join('\n\n');

    const systemPrompt = '你是一名专业的小说策划师，擅长总结小说的核心设定并进行二次创作改编。';
    const userPrompt = `请根据以下小说的章节摘要，整合成结构化的"创作素材包"（**仅输出 JSON，不要复述原文，不要其他内容**）：

【章节摘要汇总】（共 ${chapterExtracts.length} 章）
${aggregateText}

【请输出以下 JSON 格式】
\`\`\`json
{
  "title": "小说名称（从章节中推断）",
  "protagonist": "主角是谁 + 一句话特征",
  "powerSystem": "修炼/能力体系（境界划分，如：练气/筑基/金丹...）",
  "worldSetting": "世界结构（地理、势力、种族等，一段话）",
  "mainCharacters": [
    {"name": "人物名", "role": "主角/女主/反派/师父等", "desc": "一句话特征"}
  ],
  "plotOutline": "全书主线剧情一句话概述",
  "uniqueFeatures": ["独特设定 1", "独特设定 2", "独特设定 3"]
}
\`\`\`

要求：
1. 提炼核心可借鉴的设定，忽略次要支线
2. 表述要简洁有力，便于后续 AI 创作时参考
3. uniqueFeatures 提取最有特色的 2-3 个`;

    try {
      const response = await this.callAI(systemPrompt, userPrompt);
      const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/) || response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
        return parsed;
      }
      throw new Error('无法从 AI 响应中解析 JSON');
    } catch (e) {
      writeLog(`[Extract] Merge failed: ${e.message}`);
      // 降级：手动从章节摘要拼装
      return {
        title: worldNameHint || '未知小说',
        protagonist: chapterExtracts[0]?.mainCharacters?.[0] || '未识别',
        powerSystem: '未识别（请手动补充）',
        worldSetting: '未识别（请手动补充）',
        mainCharacters: chapterExtracts.slice(0, 5).flatMap(c => c.mainCharacters || []).slice(0, 5),
        plotOutline: chapterExtracts.map(c => c.summary).filter(Boolean).join('；'),
        uniqueFeatures: []
      };
    }
  }

  // ★ L3 核心入口：从 TXT 文本中提取源小说信息
  // options: { onProgress, maxChapters=300, batchSize=5 }
  async extractFromText(text, options = {}) {
    const { onProgress = null, maxChapters = 300, batchSize = 5 } = options;
    const totalChars = text.length;

    writeLog(`[Extract] 开始提取，总字符数: ${totalChars}`);

    // 1. 分章
    if (onProgress) onProgress({ stage: 'splitting', percent: 5, message: '正在识别章节...' });
    let chapters = this.splitChapters(text);
    if (chapters.length > maxChapters) {
      writeLog(`[Extract] 章节数 ${chapters.length} 超过 ${maxChapters}，截取前 ${maxChapters} 章`);
      chapters = chapters.slice(0, maxChapters);
    }
    writeLog(`[Extract] 识别到 ${chapters.length} 章`);

    if (onProgress) onProgress({ stage: 'splitting', percent: 10, message: `识别到 ${chapters.length} 章` });

    // 2. 逐章提取（带并发控制）
    const chapterExtracts = [];
    const failed = [];
    for (let i = 0; i < chapters.length; i += batchSize) {
      const batch = chapters.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(async (ch) => {
          const result = await this._extractChapterSummary(ch, onProgress);
          if (!result) failed.push(ch.index);
          return result;
        })
      );
      batchResults.filter(Boolean).forEach(r => chapterExtracts.push(r));

      const processed = Math.min(i + batchSize, chapters.length);
      const percent = 10 + Math.floor((processed / chapters.length) * 70);
      if (onProgress) {
        onProgress({
          stage: 'extracting',
          percent,
          message: `已处理 ${processed}/${chapters.length} 章`,
          processedChapters: chapterExtracts.length,
          totalChapters: chapters.length
        });
      }
    }

    if (chapterExtracts.length === 0) {
      throw new Error('所有章节提取均失败，请检查 API 配置');
    }

    writeLog(`[Extract] 章节提取完成: ${chapterExtracts.length}/${chapters.length} 成功`);

    // 3. 合并为结构化结果
    if (onProgress) onProgress({ stage: 'merging', percent: 85, message: '正在整合设定...' });
    const merged = await this._mergeChapterExtracts(chapterExtracts);

    // 4. 构造剧情索引（每章一句话）
    const chapterIndex = chapterExtracts.map((c, i) => ({
      chapterNumber: i + 1,
      title: c.title || `第 ${i + 1} 章`,
      summary: c.summary || ''
    }));

    if (onProgress) onProgress({ stage: 'done', percent: 100, message: '提取完成！' });

    return {
      // 5 问表单数据（自动填充用）
      extracted: merged,
      // 章节索引（供后续创作参考）
      chapterIndex: chapterIndex,
      // 元数据
      meta: {
        totalChapters: chapters.length,
        successfulChapters: chapterExtracts.length,
        failedChapters: failed.length,
        totalChars: totalChars,
        extractedAt: new Date().toISOString()
      }
    };
  }

  buildContinuePrompt(worldState, chapterNum, context, injections, remainingTokens) {
    const lastChapter = worldState.novelChapters[worldState.novelChapters.length - 1];
    const lastChapterTitle = lastChapter ? lastChapter.title : '';
    
    let prompt = '';
    
    // ★ L3 注入：源小说参考信息（续写时也保留世界观一致性）
    if (worldState.sourceNovel && worldState.sourceNovel.title) {
      prompt += this.buildSourceNovelBlock(worldState.sourceNovel);
    }
    
    prompt += '[重要]请续写第' + chapterNum + '章。上文是"' + lastChapterTitle + '"\n\n';
    prompt += context + '\n';
    
    if (injections.length > 0) {
      prompt += '\n[用户设定融入]\n';
      for (const injection of injections) {
        prompt += '- ' + injection + '\n';
      }
      prompt += '\n请在续写时自然融入以上设定。\n';
    }

    if (worldState.perspective.current) {
      prompt += '\n[主视角]' + worldState.perspective.current + '\n';
    }

    prompt += '\n[Token预算]剩余约 ' + remainingTokens + ' tokens\n';
    
    // 添加短期设定落实评估要求
    const shortTermSettings = worldState.shortTermSettings?.filter(s => !s.fulfilled) || [];
    if (shortTermSettings.length > 0) {
      prompt += '\n[短期设定落实评估]\n';
      prompt += '请判断以下短期设定是否在本章中已落实：\n';
      for (const setting of shortTermSettings) {
        prompt += `- "${setting.text}"\n`;
      }
      prompt += '\n在JSON元数据的settingsFulfilled字段中列出已落实的设定，格式如：\n';
      prompt += '"settingsFulfilled": [{"id": "setting_id", "description": "落实描述"}]\n';
    }

    prompt += '\n请开始续写章节正文。';
    return prompt;
  }

  async callAI(systemPrompt, userPrompt) {
    console.log('=== callAI ===');
    console.log('Provider:', this.config?.provider);
    console.log('OpenAI exists:', !!this.openai);

    // 如果没有OpenAI客户端（未初始化或用户配置使用Zhipu），使用Zhipu API
    if (!this.openai || this.config?.provider === 'zhipu') {
      console.log('Using Zhipu AI...');
      return await this.callZhipuAI(systemPrompt, userPrompt);
    }

    console.log('Using OpenAI...');
    try {
      const completion = await this.openai.chat.completions.create({
        model: this.config.model || 'glm-4-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.85,
        // ★ 解除字数限制：原 4000 太小，正文经常在句子中间被截断
        // 大多数模型最大输出 8K-32K tokens，12000 约 9000 中文字，足够长章节
        max_tokens: 12000,
        presence_penalty: 0.3,
        frequency_penalty: 0.3
      });

      // ★ 检测截断：finish_reason === 'length' 表示输出被 max_tokens 截断
      if (completion.choices[0]?.finish_reason === 'length') {
        writeLog('[WARN] AI response truncated by max_tokens! Consider raising it.');
        console.warn('[callAI] ⚠️ 响应被 max_tokens 截断，建议继续上调');
      }

      return completion.choices[0].message.content;
    } catch (error) {
      console.log('OpenAI failed, fallback to Zhipu AI...');
      return await this.callZhipuAI(systemPrompt, userPrompt);
    }
  }

  async callZhipuAI(systemPrompt, userPrompt) {
    console.log('=== callZhipuAI ===');

    const requestBody = {
      model: this.config.model || 'glm-4-flash',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.85,
      // ★ 解除字数限制：与 OpenAI 路径保持一致
      max_tokens: 12000
    };
    
    if (this.conversationId) {
      requestBody.conversation_id = this.conversationId;
    }
    
    // 重试机制
    const maxRetries = 3;
    let lastError = null;
    
    for (let retry = 0; retry < maxRetries; retry++) {
      if (retry > 0) {
        console.log('重试次数: ' + (retry + 1));
        // 等待后重试
        await new Promise(r => setTimeout(r, 2000 * (retry + 1)));
      }
      
      try {
        const response = await fetch(this.config.baseUrl + '/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + this.config.apiKey
          },
          body: JSON.stringify(requestBody)
        });
        
        if (!response.ok) {
          const errorText = await response.text();
          console.log('AI请求失败 (' + response.status + '): ' + errorText);
          
          // 如果是500错误（服务器内部错误），则重试
          if (response.status === 500 && retry < maxRetries - 1) {
            console.log('服务器500错误，等待重试...');
            continue;
          }
          
          throw new Error('AI call failed (' + response.status + '): ' + errorText);
        }
        
        const data = await response.json();

        if (data.conversation_id) {
          this.conversationId = data.conversation_id;
        }

        // ★ 检测截断：finish_reason === 'length' 表示被 max_tokens 截断
        if (data.choices?.[0]?.finish_reason === 'length') {
          writeLog('[WARN] Zhipu response truncated by max_tokens! Consider raising it.');
          console.warn('[callZhipuAI] ⚠️ 响应被 max_tokens 截断，建议继续上调');
        }

        return data.choices[0].message.content;
      } catch (e) {
        lastError = e;
        if (retry < maxRetries - 1) {
          console.log('请求出错，等待重试 ' + e.message);
          continue;
        }
      }
    }
    
    throw lastError || new Error('AI调用失败，已重试' + maxRetries + '次');
  }

  parseChapterResponse(response, chapterNum, worldState) {
    writeLog('=== Parse Chapter Response ===');
    writeLog('Response length: ' + (response?.length || 0));
    
    // 从正文中解析实际时间跨度（不默认+10年）
    const timeAdvance = this.parseTimeAdvance(response, worldState.currentYear);
    const newYear = timeAdvance.newYear;
    
    let metadata = {
      chapterTitle: '第' + chapterNum + '章',
      yearRange: { start: worldState.currentYear, end: newYear },
      currentYear: newYear,
      timeAdvance: timeAdvance, // 保存时间推进信息
      newCharacters: [],
      newEvents: [],
      newFactions: [],
      perspectiveAnalysis: null,
      settingsFulfilled: [] // 短期设定落实情况
    };
    
    let content = response;
    let jsonFound = false;
    
    // Try to match ```json code block (standard)
    const codeBlockMatch = response.match(/```json\s*([\s\S]*?)\s*```/);
    if (codeBlockMatch) {
      writeLog('Found JSON code block');
      try {
        const parsed = JSON.parse(codeBlockMatch[1].trim());
        writeLog('JSON parsed successfully');
        Object.assign(metadata, parsed);
        jsonFound = true;
        content = response.replace(codeBlockMatch[0], '').trim();
      } catch (e) {
        writeLog('JSON parse failed: ' + e.message);
      }
    }
    
    // Try to match ``` code block with json label
    if (!jsonFound) {
      const jsonLabelMatch = response.match(/```\s*json\s*([\s\S]*?)\s*```/i);
      if (jsonLabelMatch) {
        writeLog('Found json labeled code block');
        try {
          const parsed = JSON.parse(jsonLabelMatch[1].trim());
          Object.assign(metadata, parsed);
          jsonFound = true;
          content = response.replace(jsonLabelMatch[0], '').trim();
        } catch (e) {
          writeLog('JSON label parse failed: ' + e.message);
        }
      }
    }
    
    // Try bare JSON object
    if (!jsonFound) {
      const jsonObjMatch = response.match(/\{[\s\S]*?"chapterTitle"[\s\S]*?\}/);
      if (jsonObjMatch) {
        writeLog('Found bare JSON object');
        try {
          const parsed = JSON.parse(jsonObjMatch[0]);
          Object.assign(metadata, parsed);
          jsonFound = true;
          content = response.replace(jsonObjMatch[0], '').trim();
        } catch (e) {
          writeLog('JSON object parse failed: ' + e.message);
        }
      }
    }
    
    // Try to match JSON with Chinese labels
    if (!jsonFound) {
      const chineseMatch = response.match(/```\s*([\s\S]*?)\s*```/);
      if (chineseMatch) {
        writeLog('Try parsing as JSON with Chinese labels');
        try {
          const parsed = JSON.parse(chineseMatch[1].trim());
          if (parsed.chapterTitle || parsed.newCharacters) {
            Object.assign(metadata, parsed);
            jsonFound = true;
            content = response.replace(chineseMatch[0], '').trim();
          }
        } catch (e) {
          writeLog('Chinese label parse failed: ' + e.message);
        }
      }
    }
    
    // Loose matching
    if (!jsonFound) {
      writeLog('Try loose JSON matching...');
      const looseMatch = response.match(/\{[\s\S]*?(newCharacters|newEvents|newFactions)[\s\S]*?\}/);
      if (looseMatch) {
        writeLog('Found loose JSON');
        try {
          const parsed = JSON.parse(looseMatch[0]);
          Object.assign(metadata, parsed);
          jsonFound = true;
          content = response.replace(looseMatch[0], '').trim();
        } catch (e) {
          writeLog('Loose JSON parse failed: ' + e.message);
        }
      }
    }
    
    // Try any JSON object with required fields
    if (!jsonFound) {
      writeLog('Try any JSON matching...');
      const anyJsonMatch = response.match(/\{[\s\S]*?"name"[\s\S]*?"realm"[\s\S]*?\}/);
      if (anyJsonMatch) {
        writeLog('Found any JSON');
        try {
          // Extract characters from the JSON-like content
          const charMatches = response.matchAll(/"name"\s*:\s*"([^"]+)"/g);
          const characters = [];
          for (const match of charMatches) {
            characters.push({
              name: match[1],
              gender: '未知',
              age: 0,
              realm: '凡人',
              storyRole: 'supporting',
              storyImportance: 5,
              firstAppearance: true,
              appearance: '未描述',
              personality: '待定',
              background: '待补充'
            });
          }
          if (characters.length > 0) {
            metadata.newCharacters = characters;
            jsonFound = true;
            content = response.replace(anyJsonMatch[0], '').trim();
          }
        } catch (e) {
          writeLog('Any JSON parse failed: ' + e.message);
        }
      }
    }
    
    writeLog('JSON result:');
    writeLog('  - newCharacters: ' + (metadata.newCharacters?.length || 0));
    writeLog('  - newEvents: ' + (metadata.newEvents?.length || 0));
    writeLog('  - newFactions: ' + (metadata.newFactions?.length || 0));
    
    // Fallback mode: if no JSON found, extract characters from text and use defaults
    if (!jsonFound) {
      writeLog('[WARN] No JSON metadata found! Using fallback mode.');
      writeLog('Attempting to extract characters from text...');
      
      // Try to extract character names from the text
      const characterPatterns = [
        /名叫([^\s，。！？]+)/g,
        /名字叫([^\s，。！？]+)/g,
        /名为([^\s，。！？]+)/g,
        /"([^"]+)"(?:登场|出现|出现)/g
      ];
      
      const extractedNames = new Set();
      for (const pattern of characterPatterns) {
        const matches = response.matchAll(pattern);
        for (const match of matches) {
          const name = match[1];
          // Filter out common non-name words
          if (name.length >= 2 && name.length <= 4 && !['什么','怎么','如何','为什么'].includes(name)) {
            extractedNames.add(name);
          }
        }
      }
      
      writeLog('Extracted ' + extractedNames.size + ' potential characters');
      
      // Extract chapter title from text
      const titleMatch = response.match(/(?:第[一二三四五六七八九十百千万]+章|第\d+章)\s*[：:]\s*([^\n\r]+)/);
      if (titleMatch) {
        metadata.chapterTitle = titleMatch[1];
        writeLog('Extracted chapter title: ' + metadata.chapterTitle);
      }
      
      // Extract year from text if mentioned
      const yearMatch = response.match(/(?:第[一二三四五六七八九十]+年|第(\d+)年)/);
      if (yearMatch) {
        const year = parseInt(yearMatch[1]);
        if (year > 0) {
          metadata.currentYear = year;
          metadata.yearRange = { start: Math.max(1, year - 5), end: year };
        }
      }
      
      // If we extracted any characters, use them
      if (extractedNames.size > 0) {
        let idx = 1;
        for (const name of extractedNames) {
          metadata.newCharacters.push({
            name: name,
            gender: '未知',
            age: 20,
            realm: '凡人',
            storyRole: idx === 1 ? 'protagonist' : 'supporting',
            storyImportance: idx === 1 ? 10 : 7,
            firstAppearance: true,
            appearance: '待描述',
            personality: '待定',
            background: '待补充'
          });
          idx++;
        }
      }
      
      writeLog('Fallback metadata created with ' + metadata.newCharacters.length + ' characters');
    }
    
    // Clean content
    content = content
      .replace(/\[本章完\]/g, '')
      .replace(/\[视角建议\]/g, '')
      .replace(/\[时间:第[零一二三四五六七八九十百千\d]+年\]/g, '') // 移除时间标记
      .replace(/```json\s*[\s\S]*?```/g, '')
      .replace(/```\s*[\s\S]*?\s*```/g, '')
      .replace(/^\s*```\s*[\s\S]*?\s*```\s*/g, '')
      .replace(/第一章完[\s\S]*/g, '')
      .replace(/本章完[\s\S]*/g, '')
      .trim();

    // 确保章节有标题 - AI可能返回空字符串或只有"第X章"
    const chapterTitle = metadata.chapterTitle;
    let finalTitle = chapterTitle;
    
    // 如果标题为空、只有空格、或者就是"第X章"格式（AI偷懒没给具体标题）
    if (!chapterTitle || chapterTitle.trim() === '' || /^第\d+章$/.test(chapterTitle.trim())) {
      // 尝试从正文中提取第一个出现的章节标题格式
      const titleMatch = content.match(/(?:第[一二三四五六七八九十百千万\d]+章[：:]\s*)([^\n\r]+)/);
      if (titleMatch && titleMatch[1].trim().length > 2) {
        finalTitle = titleMatch[1].trim();
      } else {
        // 使用默认标题
        finalTitle = '第' + chapterNum + '章';
      }
    }
    
    const chapter = createChapter({
      number: chapterNum,
      title: finalTitle,
      content: content,
      summary: metadata.summary || '',
      yearRange: metadata.yearRange || { start: worldState.currentYear, end: metadata.currentYear },
      currentYear: metadata.currentYear || worldState.currentYear,
      perspective: worldState.perspective.current,
      perspectiveAnalysis: metadata.perspectiveAnalysis,
      newCharacters: metadata.newCharacters || [],
      newEvents: metadata.newEvents || [],
      newFactions: metadata.newFactions || []
    });

    return {
      chapter,
      yearRange: metadata.yearRange,
      currentYear: metadata.currentYear,
      perspectiveAnalysis: metadata.perspectiveAnalysis
    };
  }

  generateMockResponse(isOpening) {
    if (isOpening) {
      return `天地初开，万物初生。

在那遥远的太古时代，天地尚未分离，混沌如鸡子，盘古沉睡其中。一日，混沌初开，清气上升为天，浊气下沉为地。自此，万物滋生，修仙文明萌芽。

在人类部落之中，有一位名唤沈墨的少年。他身材高大，眉间闪烁着不凡之气。其父为部落长老，早逝，沈墨自幼由母亲抚养长大。

这一日，沈墨独自漫步于山林之间，忽然听见母亲的声音从身后传来。

"沈墨，你在发什么呆？"

沈墨回头，只见一位白衣女子款款而来。她便是瑶姬，据说是某位上古仙人飞升前留下的弟子，掌管天地之道。

"瑶姬仙子。"沈墨拱手道。

瑶姬微微一笑道："我观察你面相，有修仙之才，如能拜入门下，必成大器。"

沈墨眼中闪过一丝光芒，随即问道："我愿意！"

就在此时，山林之外传来急促的脚步声。

"沈墨，大事不好了！"一个部落战士冲来，满身是血，"敌军来袭！"

沈墨眼中闪过一丝决然，他知道自己的人生即将改变。

\`\`\`json
{
  "chapterTitle": "第一章：沈墨初现",
  "summary": "沈墨在部落成长，偶遇瑶姬仙子，获知自己有修仙之才",
  "yearRange": {"start": 1, "end": 15},
  "currentYear": 15,
  "newCharacters": [
    {"name": "沈墨", "gender": "男", "age": 15, "realm": "凡人", "storyRole": "protagonist", "storyImportance": 10, "firstAppearance": true, "appearance": "身材高大，眉间不凡", "personality": "坚毅", "background": "部落长老之子"},
    {"name": "瑶姬", "gender": "女", "age": 200, "realm": "筑基境界", "storyRole": "mentor", "storyImportance": 9, "firstAppearance": true, "appearance": "白衣仙子", "personality": "智慧", "background": "上古仙人弟子"}
  ],
  "newEvents": [
    {"year": 1, "title": "沈墨出生", "description": "沈墨出生于人类部落", "significance": "minor", "category": "event"},
    {"year": 15, "title": "沈墨遇仙", "description": "瑶姬传授沈墨修仙之法", "significance": "major", "category": "event"}
  ],
  "newFactions": []
}
\`\`\``;
    } else {
      return `上回说到，沈墨在瑶姬指导下开始修炼，眨眼间已过数月。

这一日，沈墨在山谷之中打坐，忽然感到体内真气涌动，似乎有突破之兆。

"很好。"瑶姬在一旁观道，"你慧根极高，他日必成大器。"

就在此时，山谷外传来急促的脚步声。

"沈墨，大事不好了！"一个部落战士冲来，满身是血，"敌军来袭！"

沈墨猛然站起，眼中闪过一丝决然，他知道自己的人生即将改变。

"瑶姬仙子，这是你的责任。但记住，力量是用来保护弱者的，不是用来争斗的。"

沈墨点头，便向山谷外走去，只见数千敌军正在围攻部落。他抬头望去，只见一位身披战甲的大汉正在指挥战斗，那便是敌军的首领。

"你就是沈墨？"大汉笑道，"不过是个小娃娃，我密云宗要的是灵草，否则"

"否则怎样？"沈墨打断他，眼中满是坚定，"这里是你们的领地？否则就要抢我们的东西？"

沈墨决心已定，勇往直前，誓要保护族人。

\`\`\`json
{
  "chapterTitle": "第二章：密云宗来袭",
  "summary": "密云宗入侵，沈墨首次战斗",
  "yearRange": {"start": 16, "end": 25},
  "currentYear": 25,
  "newCharacters": [
    {"name": "密云宗首领", "gender": "男", "age": 40, "realm": "凡人", "storyRole": "antagonist", "storyImportance": 7, "firstAppearance": true, "appearance": "身披战甲", "personality": "傲慢", "background": "密云宗长老"}
  ],
  "newEvents": [
    {"year": 20, "title": "密云宗来袭", "description": "密云宗进攻部落", "significance": "major", "category": "event"},
    {"year": 25, "title": "沈墨首战", "description": "沈墨对战密云宗", "significance": "major", "category": "event"}
  ],
  "newFactions": [
    {"name": "密云宗", "type": "魔道势力", "leader": "密云宗首领", "territory": "北方草原"}
  ]
}
\`\`\``;
    }
  }
}

export default NovelWorldGenerator;