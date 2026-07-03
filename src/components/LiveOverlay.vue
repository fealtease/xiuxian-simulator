<script setup>
import { ref, onMounted } from 'vue';
import { novelAPI, worldConfigAPI } from '../services/api.js';

const worldInfo = ref({ name: '修真世界', genre: '修仙', style: '网文风', elements: [] });
const characters = ref([]);
const factions = ref([]);
const chronicle = ref([]);
const selectedTab = ref(null);
const isRefreshing = ref(false);
const error = ref(null);

// 英文到中文映射
const genreMap = {
  'cultivation': '修仙',
  'xianxia': '修仙',
  'wuxia': '武侠',
  'fantasy': '奇幻',
  'scifi': '科幻',
  'modern': '现代',
  'historical': '历史',
  'urban': '都市'
};

const styleMap = {
  'webNovel': '网文风',
  'literary': '文学风',
  'game': '游戏风',
  'comic': '轻小说风',
  'cinematic': '影视风'
};

const elementMap = {
  'system': '系统流',
  'transmigration': '穿越',
  'reincarnation': '重生',
  'cultivation': '修炼',
  'martial': '武道',
  'magic': '魔法',
  'tech': '科技',
  'economics': '商战',
  'politics': '权谋',
  'romance': '恋爱',
  'comedy': '搞笑',
  'dark': '黑暗',
  'heroes': '英雄',
  'cool': '冷酷',
  'warm': '温情'
};

// 转换为中文显示
function translateGenre(value) {
  return genreMap[value] || value || '修仙';
}

function translateStyle(value) {
  return styleMap[value] || value || '网文风';
}

function translateElements(arr) {
  if (!arr || !Array.isArray(arr)) return [];
  return arr.map(e => elementMap[e] || e);
}

// 通过 API 获取数据
async function loadFromAPI() {
  isRefreshing.value = true;
  error.value = null;
  try {
    const [configRes, dataRes] = await Promise.all([
      worldConfigAPI.getConfig(),
      novelAPI.getFull()
    ]);
    
    if (configRes.success) {
      worldInfo.value = {
        name: configRes.name || '修真世界',
        genre: translateGenre(configRes.config?.genre),
        style: translateStyle(configRes.config?.style),
        elements: translateElements(configRes.config?.elements)
      };
    }
    
    if (dataRes.success) {
      // API 返回格式: { success: true, cultivators: [...], factions: [...], eventLog: [...] }
      const data = dataRes;
      console.log('处理数据，cultivators:', data.cultivators);
      console.log('处理数据，factions:', data.factions);
      
      characters.value = (data.cultivators || []).map(c => ({
        name: c.name,
        realm: c.realm || '未知',
        faction: c.faction || '无所属'
      }));
      factions.value = (data.factions || []).map(f => ({
        name: f.name,
        alignment: f.alignment || '中立'
      }));
      chronicle.value = (data.eventLog || []).slice(-10).map((e, i) => ({
        title: e.title || `事件${i + 1}`,
        year: e.year
      }));
      
      console.log('解析后 characters:', characters.value);
      console.log('解析后 factions:', factions.value);
    }
    return true;
  } catch (e) {
    console.error('加载数据失败:', e);
    error.value = e.message;
    return false;
  } finally {
    isRefreshing.value = false;
  }
}

// 手动刷新
async function refresh() {
  await loadFromAPI();
}

function toggleTab(tab) {
  selectedTab.value = selectedTab.value === tab ? null : tab;
}

onMounted(() => {
  loadFromAPI();
});
</script>

<template>
  <div class="overlay-panel">
    <div class="header-row">
      <div class="tab-bar">
        <button :class="['tab-btn', { active: selectedTab === 'world' }]" @click="toggleTab('world')">🌍 世界</button>
        <button :class="['tab-btn', { active: selectedTab === 'characters' }]" @click="toggleTab('characters')">📖 人物</button>
        <button :class="['tab-btn', { active: selectedTab === 'factions' }]" @click="toggleTab('factions')">⚔️ 势力</button>
      </div>
      <button class="refresh-btn" @click="refresh" :disabled="isRefreshing" title="刷新数据">
        🔄
      </button>
    </div>

    <div v-if="error" class="error-text">⚠️ {{ error }}</div>

    <div v-if="selectedTab" class="detail-section">
      <div v-if="selectedTab === 'world'" class="detail-card">
        <div class="detail-title">🌍 世界设定</div>
        <div class="detail-content">
          <div class="info-row"><span class="label">名称:</span><span class="value">{{ worldInfo.name }}</span></div>
          <div class="info-row"><span class="label">题材:</span><span class="value">{{ worldInfo.genre }}</span></div>
          <div class="info-row"><span class="label">风格:</span><span class="value">{{ worldInfo.style }}</span></div>
          <div class="info-row"><span class="label">元素:</span><span class="value">{{ worldInfo.elements.join('、') || '无' }}</span></div>
        </div>
      </div>

      <div v-else-if="selectedTab === 'characters'" class="detail-card">
        <div class="detail-title">📖 人物列表</div>
        <div class="detail-content">
          <div v-if="characters.length === 0" class="empty-text">暂无人物数据</div>
          <div v-else v-for="char in characters" :key="char.name" class="list-item">
            <span class="item-name">{{ char.name }}</span>
            <span class="item-info">{{ char.realm }}</span>
          </div>
        </div>
      </div>
      <div v-else-if="selectedTab === 'factions'" class="detail-card">
        <div class="detail-title">⚔️ 势力列表</div>
        <div class="detail-content">
          <div v-if="factions.length === 0" class="empty-text">暂无势力数据</div>
          <div v-else v-for="fac in factions" :key="fac.name" class="list-item">
            <span class="item-name">{{ fac.name }}</span>
            <span class="item-alignment">{{ fac.alignment }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="chronicle-section">
      <div class="chronicle-title">📜 史册</div>
      <div class="chronicle-content">
        <div v-if="chronicle.length === 0" class="empty-text">暂无史册记录</div>
        <div v-else v-for="(item, index) in chronicle" :key="index" class="chronicle-item">
          <span class="chronicle-index">{{ index + 1 }}</span>
          <span class="chronicle-text">{{ item.title }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay-panel {
  min-height: 100vh;
  background: #1a1a2e;
  padding: 12px;
  font-family: 'Microsoft YaHei', sans-serif;
  color: #eee;
}
.header-row { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.tab-bar { display: flex; gap: 8px; }
.refresh-btn {
  padding: 6px 10px;
  background: #16213e;
  border: 1px solid #2a4a7a;
  border-radius: 6px;
  color: #60a5fa;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}
.refresh-btn:hover { border-color: #60a5fa; background: rgba(96, 165, 250, 0.2); }
.refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.tab-btn {
  flex: 1;
  padding: 8px 12px;
  background: #16213e;
  border: 1px solid #2a4a7a;
  border-radius: 8px;
  color: #a0a0a0;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
}
.tab-btn:hover { border-color: #e94560; color: #eee; }
.tab-btn.active { background: rgba(233, 69, 96, 0.2); border-color: #e94560; color: #e94560; }
.detail-section { margin-bottom: 12px; max-height: 180px; overflow-y: auto; }
.detail-card { background: rgba(15, 52, 96, 0.5); border-radius: 8px; padding: 12px; }
.detail-title { font-size: 14px; font-weight: bold; color: #e94560; margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid rgba(42, 74, 122, 0.5); }
.detail-content { display: flex; flex-direction: column; gap: 8px; }
.info-row { display: flex; justify-content: space-between; font-size: 13px; }
.info-row .label { color: #a0a0a0; }
.info-row .value { color: #eee; }
.list-item { display: flex; align-items: center; gap: 8px; padding: 6px 8px; background: rgba(22, 33, 62, 0.5); border-radius: 6px; font-size: 12px; }
.item-name { font-weight: bold; color: #eee; flex: 1; }
.item-info { color: #a0a0a0; }
.item-alignment { color: #60a5fa; font-size: 11px; }
.chronicle-section { background: rgba(15, 52, 96, 0.3); border-radius: 8px; padding: 12px; border-top: 1px solid rgba(42, 74, 122, 0.5); }
.chronicle-title { font-size: 14px; font-weight: bold; color: #e94560; margin-bottom: 10px; }
.chronicle-content { max-height: 150px; overflow-y: auto; }
.chronicle-item { display: flex; align-items: flex-start; gap: 8px; font-size: 12px; margin-bottom: 6px; }
.chronicle-index { color: #e94560; font-weight: bold; flex-shrink: 0; }
.chronicle-text { color: #eee; line-height: 1.4; }
.empty-text { color: #666; font-size: 12px; text-align: center; padding: 12px; }
.error-text { color: #ef4444; font-size: 12px; text-align: center; padding: 8px; background: rgba(239, 68, 68, 0.1); border-radius: 6px; margin-bottom: 12px; }
</style>