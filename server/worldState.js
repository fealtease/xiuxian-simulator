/**
 * 修真世界模拟器 - 核心数据模型
 * 基于设计方案v2.2
 */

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

// 创建长期设定对象
export const createLongTermSetting = (data) => ({
  id: data.id || `setting_long_${Date.now()}`,
  text: data.text || '',
  category: data.category || 'world', // world, character, faction, event, custom
  priority: data.priority || 'normal', // critical, high, normal, low
  createdAt: data.createdAt || Date.now(),
  updatedAt: data.updatedAt || Date.now()
});

// 创建短期设定对象
export const createShortTermSetting = (data) => ({
  id: data.id || `setting_short_${Date.now()}`,
  text: data.text || '',
  createdAt: data.createdAt || Date.now(),
  fulfilled: data.fulfilled || false,  // 是否已落实
  fulfilledChapter: data.fulfilledChapter || null,  // 在哪章落实
  fulfilledContent: data.fulfilledContent || '',  // 落实的具体描述
  fulfilledAt: data.fulfilledAt || null  // 落实时间
});