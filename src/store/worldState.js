/**
 * 修真世界模拟器 - 核心数据模型
 * 基于设计方案v2.2
 */

// 初始世界状态
export const createInitialWorldState = () => ({
  // 基础信息
  id: 'world_' + Date.now(),
  name: '修真世界',
  currentYear: 1,

  // 小说原文数据
  novelText: '',
  fullNovel: '',
  novelChapters: [],

  // 结构化世界数据
  novelWorld: {},

  // 提取数据
  cultivators: [],      // 人物
  factions: [],        // 势力
  eventLog: [],        // 事件
  locations: [],       // 地点

  // 关键事实（永不丢失）
  canonicalEvents: [],  // 关键决定/伏笔/承诺

  // 提示词系统
  pendingUserPrompts: [],       // 待融入的提示词
  reviewedPrompts: [],         // 审查记录

  // 主视角
  perspective: {
    current: null,
    setAt: null,
    setChapter: null
  },
  pendingPerspectiveSuggestions: [],
  perspectiveHistory: [],

  // 用户偏好
  userSettings: {
    generationCountdown: 5,
    smartAnchoring: true,
    riskTolerance: 'medium'
  },

  // 章节统计
  metadata: {
    totalChapters: 0,
    totalWords: 0
  }
});

// 创建人物对象
export const createCharacter = (data) => ({
  id: data.id || `char_${Date.now()}`,
  name: data.name || '',
  gender: data.gender || '未知',
  age: data.age || null,
  realm: data.realm || '凡人',
  storyRole: data.storyRole || 'supporting',
  storyImportance: data.storyImportance || 5,
  firstAppearance: data.firstAppearance || false,
  appearance: data.appearance || '',
  personality: data.personality || '',
  background: data.background || '',
  relationships: [],
  keyEvents: [],
  biography: '',
  cultivationJourney: '',
  notes: '',
  createdChapter: null,
  updatedChapter: null
});

// 创建事件对象
export const createEvent = (data) => ({
  id: data.id || `evt_${Date.now()}`,
  year: data.year || 1,
  title: data.title || '',
  description: data.description || '',
  significance: data.significance || 'normal', // major, normal, minor
  involvedCharacters: data.involvedCharacters || [],
  involvedFactions: data.involvedFactions || [],
  chapter: data.chapter || null,
  settled: false,
  settledChapter: null,
  settledDescription: null,
  category: data.category || 'event', // key_decision, promise, event, relationship
  implications: '',
  createdAt: Date.now()
});

// 创建势力对象
export const createFaction = (data) => ({
  id: data.id || `faction_${Date.now()}`,
  name: data.name || '',
  type: data.type || '其他',
  leader: data.leader || '',
  leaderId: data.leaderId || null,
  members: data.members || [],
  memberIds: data.memberIds || [],
  territory: data.territory || '',
  description: data.description || '',
  firstAppearance: data.firstAppearance || false,
  ideology: '',
  resources: '',
  notes: '',
  createdChapter: null
});

// 创建地点对象
export const createLocation = (data) => ({
  id: data.id || `loc_${Date.now()}`,
  name: data.name || '',
  type: data.type || '其他', // 山, 水, 城, 洞府等
  description: data.description || '',
  features: [],
  factions: [],
  factionIds: [],
  currentOccupants: [],
  createdChapter: null
});

// 创建章节对象
export const createChapter = (data) => ({
  id: data.id || `ch_${Date.now()}`,
  number: data.number || 1,
  title: data.title || '',
  content: data.content || '',
  summary: data.summary || '',
  yearRange: data.yearRange || { start: 1, end: 1 },
  currentYear: data.currentYear || 1,
  perspective: data.perspective || null,
  perspectiveAnalysis: data.perspectiveAnalysis || null,
  newCharacters: data.newCharacters || [],
  newEvents: data.newEvents || [],
  newFactions: data.newFactions || [],
  canonicalEvents: data.canonicalEvents || [],
  pinnedForContext: false,
  generatedAt: Date.now()
});

// 创建关键决定对象
export const createCanonicalEvent = (data) => ({
  id: data.id || `canon_${Date.now()}`,
  chapter: data.chapter || 1,
  year: data.year || 1,
  title: data.title || '',
  category: data.category || 'key_decision',
  description: data.description || '',
  involvedCharacters: data.involvedCharacters || [],
  implications: data.implications || '',
  settled: false,
  settledChapter: null,
  settledDescription: null,
  createdAt: Date.now()
});

// 提示词审查结果
export const createReviewResult = (data) => ({
  risk: data.risk || 'low',
  compatible: data.compatible !== undefined ? data.compatible : true,
  reason: data.reason || '',
  suggestion: data.suggestion || ''
});

// 视角建议
export const createPerspectiveSuggestion = (data) => ({
  character: data.character || '',
  reason: data.reason || ''
});

// 合并新人物（去重）
export const mergeCharacter = (existingList, newCharacter) => {
  const existingIndex = existingList.findIndex(c => c.name === newCharacter.name);
  
  if (existingIndex >= 0) {
    // 更新已有角色
    const existing = existingList[existingIndex];
    existingList[existingIndex] = {
      ...existing,
      ...newCharacter,
      id: existing.id, // 保留原ID
      relationships: existing.relationships || newCharacter.relationships || [],
      keyEvents: existing.keyEvents || newCharacter.keyEvents || []
    };
    return existingList;
  } else {
    // 新增角色
    return [...existingList, createCharacter(newCharacter)];
  }
};

// 合并新事件（去重）
export const mergeEvent = (existingList, newEvent) => {
  const existingIndex = existingList.findIndex(
    e => e.year === newEvent.year && e.title === newEvent.title
  );
  
  if (existingIndex >= 0) {
    // 事件已存在，保留两份描述
    const existing = existingList[existingIndex];
    existingList[existingIndex] = {
      ...existing,
      description: existing.description + '\n---\n' + newEvent.description
    };
    return existingList;
  } else {
    return [...existingList, createEvent(newEvent)];
  }
};

// 合并新势力（去重）
export const mergeFaction = (existingList, newFaction) => {
  const existingIndex = existingList.findIndex(f => f.name === newFaction.name);
  
  if (existingIndex >= 0) {
    const existing = existingList[existingIndex];
    existingList[existingIndex] = {
      ...existing,
      ...newFaction,
      id: existing.id,
      members: [...new Set([...(existing.members || []), ...(newFaction.members || [])])],
      memberIds: [...new Set([...(existing.memberIds || []), ...(newFaction.memberIds || [])])]
    };
    return existingList;
  } else {
    return [...existingList, createFaction(newFaction)];
  }
};

// Token预算常量
export const TOKEN_BUDGET = 20000;
export const ESTIMATED_TOKENS_PER_CHAPTER_FULL = 2500;
export const ESTIMATED_TOKENS_PER_SUMMARY = 200;
export const ESTIMATED_TOKENS_CANONICAL = 1000;