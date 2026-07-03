/**
 * 上下文管理器
 * 基于设计方案v2.2的Token预算管理
 */

// Token预算常量
const TOKEN_BUDGET = 20000;
const ESTIMATED_TOKENS_PER_CHAPTER_FULL = 2500;
const ESTIMATED_TOKENS_PER_SUMMARY = 200;
const ESTIMATED_TOKENS_CANONICAL = 1000;

/**
 * 格式化长期设定
 */
export function formatLongTermSettings(longTermSettings) {
  if (!longTermSettings || longTermSettings.length === 0) {
    return '';
  }

  let output = '\n========== 【世界设定 - 必须遵守】 ==========\n';
  
  // 按优先级排序
  const sorted = [...longTermSettings].sort((a, b) => {
    const priorityOrder = { critical: 0, high: 1, normal: 2, low: 3 };
    return (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2);
  });

  for (const setting of sorted) {
    const priorityMark = setting.priority === 'critical' ? '❌禁止' : 
                         setting.priority === 'high' ? '⚠️重要' : '📌';
    output += `${priorityMark} [${setting.category}] ${setting.text}\n`;
  }
  
  output += '============================================\n\n';
  return output;
}

/**
 * 格式化短期设定
 */
export function formatShortTermSettings(shortTermSettings) {
  if (!shortTermSettings || shortTermSettings.length === 0) {
    return '';
  }

  // 只格式化未落实的设定
  const pending = shortTermSettings.filter(s => !s.fulfilled);
  if (pending.length === 0) {
    return '';
  }

  let output = '\n========== 【本章必须实现的剧情】 ==========\n';
  for (const setting of pending) {
    output += `▶ ${setting.text}\n`;
  }
  output += '==========================================\n\n';
  return output;
}

/**
 * 格式化关键事实表
 */
export function formatCanonicalEvents(canonicalEvents) {
  if (!canonicalEvents || canonicalEvents.length === 0) {
    return '【关键事实表】\n（暂无记录）\n';
  }

  const unsettled = canonicalEvents.filter(e => !e.settled);
  const settled = canonicalEvents.filter(e => e.settled);

  let output = '【关键事实表 - 必须遵循】\n';
  output += '⚠️ 以下关键决定/伏笔必须处理：\n\n';

  for (const event of unsettled) {
    output += `【第${event.chapter}章 第${event.year}年】${event.title}\n`;
    output += `  类别: ${event.category}\n`;
    output += `  描述: ${event.description}\n`;
    if (event.implications) {
      output += `  后续影响: ${event.implications}\n`;
    }
    output += '\n';
  }

  if (settled.length > 0) {
    output += '\n--- 已解决的关键决定 ---\n';
    for (const event of settled.slice(-5)) {
      output += `【第${event.settledChapter}章已解决】${event.title}\n`;
      output += `  处理结果: ${event.settledDescription}\n\n`;
    }
  }

  return output;
}

/**
 * 格式化未结伏笔
 */
export function formatUnsettledHints(hints) {
  if (!hints || hints.length === 0) {
    return '';
  }

  let output = '\n【未解悬念】\n';
  for (const hint of hints) {
    output += `- ${hint}\n`;
  }
  return output;
}

/**
 * 格式化章节摘要
 */
export function formatChapterSummary(chapter) {
  let output = `【第${chapter.number}章摘要】\n`;
  output += `标题: ${chapter.title}\n`;
  output += `年份范围: 第${chapter.yearRange.start}-${chapter.yearRange.end}年\n`;
  
  if (chapter.summary) {
    output += `\n${chapter.summary}\n`;
  }
  
  if (chapter.canonicalEvents && chapter.canonicalEvents.length > 0) {
    output += '\n关键决定:\n';
    for (const event of chapter.canonicalEvents) {
      output += `  - ${event.title}\n`;
    }
  }

  return output + '\n';
}

/**
 * 格式化章节全文
 */
export function formatChapterFull(chapter) {
  let output = `\n========== 第${chapter.number}章：${chapter.title} ==========\n`;
  output += `【年份: 第${chapter.yearRange.start}-${chapter.yearRange.end}年】\n`;
  output += `\n${chapter.content}\n`;
  
  if (chapter.perspective) {
    output += `\n【主视角: ${chapter.perspective}】\n`;
  }
  
  return output;
}

/**
 * 格式化章节骨架（早期章节）
 */
export function formatChapterSkeleton(chapter) {
  return `【第${chapter.number}章】${chapter.title} | 第${chapter.yearRange.start}-${chapter.yearRange.end}年 | ${chapter.perspective || '无视角'}\n`;
}

/**
 * 估算文本Token数量（粗略估算：中文约1.5字符/token，英文约4字符/token）
 */
export function estimateTokens(text) {
  if (!text) return 0;
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const otherChars = text.length - chineseChars;
  return Math.ceil(chineseChars / 1.5 + otherChars / 4);
}

/**
 * 组装完整上下文
 */
export function assembleContext(worldState, aiRecommendations = [], userPinned = []) {
  let usedTokens = 0;
  let context = '';

  // 第0层：长期设定（必须遵守的世界规则）
  const longTermText = formatLongTermSettings(worldState.longTermSettings);
  if (longTermText) {
    context += longTermText;
    usedTokens += estimateTokens(longTermText);
  }

  // 第1层：canonicalEvents（必须保留，约500-1500 tokens）
  const canonicalText = formatCanonicalEvents(worldState.canonicalEvents);
  context += canonicalText;
  usedTokens += estimateTokens(canonicalText);

  // 第1.5层：短期设定（本章必须实现的剧情）
  const shortTermText = formatShortTermSettings(worldState.shortTermSettings);
  if (shortTermText) {
    context += shortTermText;
    usedTokens += estimateTokens(shortTermText);
  }

  // 收集所有章节
  const allChapters = worldState.novelChapters || [];
  const recentChapters = allChapters.slice(-2);
  const earlyChapters = allChapters.slice(0, -2);

  // 第2层：未结伏笔
  const unsettledHints = allChapters
    .filter(ch => ch.hints)
    .flatMap(ch => ch.hints.map(h => `[第${ch.number}章] ${h}`));
  const hintsText = formatUnsettledHints(unsettledHints);
  if (hintsText) {
    context += hintsText;
    usedTokens += estimateTokens(hintsText);
  }

  // 第3层：AI推荐锚定章节全文
  for (const ch of aiRecommendations) {
    if (usedTokens + ESTIMATED_TOKENS_PER_CHAPTER_FULL > TOKEN_BUDGET) break;
    const chapter = allChapters.find(c => c.id === ch.chapterId || c.number === ch.chapterId);
    if (chapter) {
      context += formatChapterFull(chapter);
      usedTokens += ESTIMATED_TOKENS_PER_CHAPTER_FULL;
    }
  }

  // 第4层：用户手动锚定章节全文
  for (const ch of userPinned) {
    if (usedTokens + ESTIMATED_TOKENS_PER_CHAPTER_FULL > TOKEN_BUDGET) break;
    const chapter = allChapters.find(c => c.id === ch || c.number === ch);
    if (chapter) {
      context += formatChapterFull(chapter);
      usedTokens += ESTIMATED_TOKENS_PER_CHAPTER_FULL;
    }
  }

  // 第5层：最近2章全文
  if (usedTokens + ESTIMATED_TOKENS_PER_CHAPTER_FULL * 2 <= TOKEN_BUDGET) {
    for (const chapter of recentChapters) {
      context += formatChapterFull(chapter);
      usedTokens += ESTIMATED_TOKENS_PER_CHAPTER_FULL;
    }
  } else if (usedTokens + ESTIMATED_TOKENS_PER_CHAPTER_FULL <= TOKEN_BUDGET && recentChapters.length > 0) {
    context += formatChapterFull(recentChapters[0]);
    usedTokens += ESTIMATED_TOKENS_PER_CHAPTER_FULL;
  }

  // 第6层：早期所有章节的骨架摘要
  for (const chapter of earlyChapters) {
    if (usedTokens + ESTIMATED_TOKENS_PER_SUMMARY > TOKEN_BUDGET) break;
    context += formatChapterSkeleton(chapter);
    usedTokens += ESTIMATED_TOKENS_PER_SUMMARY;
  }

  return {
    context,
    usedTokens,
    remainingTokens: TOKEN_BUDGET - usedTokens
  };
}

/**
 * 智能推荐锚定章节
 */
export function suggestPinnedChapters(worldState, newChapterTheme = '') {
  const canonicalEvents = worldState.canonicalEvents || [];
  const unsettledEvents = canonicalEvents.filter(e => !e.settled);
  
  const suggestions = [];
  
  for (const event of unsettledEvents) {
    const chapter = worldState.novelChapters.find(ch => ch.number === event.chapter);
    if (chapter) {
      suggestions.push({
        chapterId:chapter.id,
        chapterNumber: chapter.number,
        reason: event.title
      });
    }
  }

  // 如果新章节涉及某个角色，推荐该角色首次出现的章节
  if (newChapterTheme) {
    const allCharacters = worldState.cultivators || [];
    for (const char of allCharacters) {
      if (newChapterTheme.includes(char.name) && char.createdChapter) {
        const chapter = worldState.novelChapters.find(ch => ch.number === char.createdChapter);
        if (chapter && !suggestions.find(s => s.chapterId === chapter.id)) {
          suggestions.push({
            chapterId: chapter.id,
            chapterNumber: chapter.number,
            reason: `${char.name}首次出场`
          });
        }
      }
    }
  }

  return suggestions.slice(0, 5); // 最多5个建议
}

/**
 * 生成章节摘要
 */
export function generateChapterSummary(chapter, keyDecisions = []) {
  let summary = `第${chapter.number}章《${chapter.title}》`;

  if (chapter.yearRange) {
    summary += `，发生在第${chapter.yearRange.start}`;
    if (chapter.yearRange.start !== chapter.yearRange.end) {
      summary += `-${chapter.yearRange.end}`;
    }
    summary += '年';
  }

  // 添加关键决定
  if (keyDecisions.length > 0) {
    summary += '\n关键决定：';
    for (const decision of keyDecisions) {
      summary += `\n  - ${decision}`;
    }
  }

  return summary;
}