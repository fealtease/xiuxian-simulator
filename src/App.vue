<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { novelAPI, worldAPI, configAPI, worldConfigAPI, overlayAPI } from './services/api.js';
import NovelPanel from './components/NovelPanel.vue';
import ChroniclePanel from './components/ChroniclePanel.vue';
import CharacterPanel from './components/CharacterPanel.vue';
import FactionPanel from './components/FactionPanel.vue';
import SettingInject from './components/SettingInject.vue';
import APISettings from './components/APISettings.vue';
import WorldManager from './components/WorldManager.vue';
import PerspectiveSwitcher from './components/PerspectiveSwitcher.vue';
import DebugPanel from './components/DebugPanel.vue';
import LiveOverlay from './components/LiveOverlay.vue';

// 检测是否为独立悬浮窗模式
const isOverlayMode = window.location.hash === '#/overlay';

// 悬浮助手数据同步
const OVERLAY_STORAGE_KEY = 'xiuxian_overlay_data';

async function syncDataToOverlay() {
  if (isOverlayMode) return;
  try {
    const dataRes = await novelAPI.getFull();
    const configRes = await worldConfigAPI.getConfig();
    if (dataRes.success && dataRes.data) {
      const overlayData = {
        worldInfo: {
          name: configRes.name || worldName.value || '修真世界',
          genre: configRes.config?.genre || '修仙',
          style: configRes.config?.style || '网文风',
          elements: configRes.config?.elements || []
        },
        characters: (dataRes.data.cultivators || []).map(c => ({
          name: c.name,
          realm: c.realm || '未知',
          faction: c.faction || '无所属'
        })),
        factions: (dataRes.data.factions || []).map(f => ({
          name: f.name,
          alignment: f.alignment || '中立'
        })),
        chronicle: (dataRes.data.eventLog || []).slice(-10).reverse().map((e, i) => ({
          title: e.title || `事件${i + 1}`,
          year: e.year
        })),
        updatedAt: Date.now()
      };
      localStorage.setItem(OVERLAY_STORAGE_KEY, JSON.stringify(overlayData));
      
      // 通过 IPC 发送到主进程，供悬浮助手窗口使用
      if (window.electronAPI && window.electronAPI.sendOverlayData) {
        window.electronAPI.sendOverlayData(overlayData);
      }
    }
  } catch (e) {
    console.error('同步数据到悬浮助手失败:', e);
  }
}

// 状态
const worldState = ref(null);
const currentView = ref('novel');
const worldName = ref('修真世界');
const loading = ref(false);
const error = ref(null);
// 计算属性
const currentYear = computed(() => worldState.value?.currentYear || 1);
const totalChapters = computed(() => worldState.value?.metadata?.totalChapters || 0);
const currentPerspective = computed(() => worldState.value?.perspective?.current || '无');
const unsettledCount = computed(() => worldState.value?.canonicalEventsCount || 0);

// 加载世界状态
async function loadWorldState() {
  try {
    const res = await worldAPI.getState();
    if (res.success) {
      worldState.value = res.worldState;
      worldName.value = res.worldState.name || '修真世界';
    }
  } catch (e) {
    console.error('加载状态失败:', e);
  }
}

// 同步配置到后端
async function syncConfigToBackend() {
  const saved = localStorage.getItem('xiuxian_api_config');
  if (saved) {
    try {
      const config = JSON.parse(saved);
      if (config.apiKey) {
        await configAPI.saveConfig(config);
        console.log('配置已同步到后端');
      }
    } catch (e) {
      console.error('配置同步失败:', e);
    }
  }
}

// 切换面板
function switchView(view) {
  currentView.value = view;
}

// 刷新状态
async function refreshState() {
  await loadWorldState();
  const data = await novelAPI.getFull().catch(() => ({}));
  if (data.success) {
    worldState.value = {
      ...worldState.value,
      ...data.data
    };
  }
}

// 世界变更处理
function onWorldChanged(data) {
  worldName.value = data.name;
  loadWorldState();
}

// 打开悬浮助手（作为独立进程）
async function openStandaloneOverlay() {
  console.log('准备启动悬浮助手...');
  try {
    console.log('调用 overlayAPI.launch()...');
    const result = await overlayAPI.launch();
    console.log('悬浮助手启动结果:', result);
  } catch (e) {
    console.error('启动悬浮助手失败:', e);
    alert('启动悬浮助手失败: ' + e.message);
  }
}

onMounted(async () => {
  if (!isOverlayMode) {
    await syncConfigToBackend();
    await loadWorldState();
    // 立即同步一次数据
    await syncDataToOverlay();
    // 每10秒同步一次数据到 localStorage，供悬浮助手使用
    setInterval(syncDataToOverlay, 10000);
  }
});
</script>

<template>
  <!-- 独立悬浮窗模式 -->
  <div v-if="isOverlayMode" class="overlay-mode">
    <LiveOverlay />
  </div>

  <!-- 主应用模式 -->
  <div v-else class="app">
    <!-- 顶部状态栏 -->
    <header class="header">
      <div class="header-left">
        <h1 class="title">🌌 {{ worldName }}</h1>
        <div class="status-tags">
          <span class="tag tag-year">📅 第{{ currentYear }}年</span>
          <span class="tag tag-chapter">📖 {{ totalChapters }}章</span>
          <span v-if="unsettledCount > 0" class="tag tag-alert">⚠️ {{ unsettledCount }}个伏笔</span>
        </div>
      </div>
      <div class="header-right">
        <PerspectiveSwitcher 
          :current="currentPerspective"
          @change="refreshState"
        />
      </div>
    </header>

    <!-- 主内容区 -->
    <main class="main">
      <!-- 导航标签 -->
      <nav class="nav-tabs">
        <button 
          :class="['tab', { active: currentView === 'novel' }]"
          @click="switchView('novel')"
        >📖 小说</button>
        <button 
          :class="['tab', { active: currentView === 'chronicle' }]"
          @click="switchView('chronicle')"
        >📜 史册</button>
        <button 
          :class="['tab', { active: currentView === 'characters' }]"
          @click="switchView('characters')"
        >👤 人物</button>
        <button 
          :class="['tab', { active: currentView === 'factions' }]"
          @click="switchView('factions')"
        >⚔️ 势力</button>
        <button 
          :class="['tab', { active: currentView === 'settings' }]"
          @click="switchView('settings')"
        >📝 设定</button>
        <button 
          :class="['tab', { active: currentView === 'world' }]"
          @click="switchView('world')"
        >🌍 世界</button>
        <button 
          :class="['tab', { active: currentView === 'api' }]"
          @click="switchView('api')"
        >🔧 API</button>
        <button 
          :class="['tab', { active: currentView === 'debug' }]"
          @click="switchView('debug')"
        >🔍调试</button>
        <button 
          class="tab tab-overlay"
          @click="openStandaloneOverlay"
          title="打开悬浮助手（独立窗口）"
        >
          🖥️ 悬浮助手
        </button>
      </nav>

      <!-- 面板内容 -->
      <div class="panel-content">
        <NovelPanel 
          v-if="currentView === 'novel'" 
          :world-state="worldState"
          @refresh="refreshState"
        />
        <ChroniclePanel v-else-if="currentView === 'chronicle'" />
        <CharacterPanel v-else-if="currentView === 'characters'" />
        <FactionPanel v-else-if="currentView === 'factions'" />
        <SettingInject v-else-if="currentView === 'settings'" />
        <WorldManager 
          v-else-if="currentView === 'world'" 
          @refresh="refreshState"
          @world-changed="onWorldChanged"
        />
        <APISettings v-else-if="currentView === 'api'" />
        <DebugPanel v-else-if="currentView === 'debug'" />
      </div>
    </main>
  </div>
</template>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }

:root {
  --bg-primary: #1a1a2e;
  --bg-secondary: #16213e;
  --bg-card: #0f3460;
  --accent: #e94560;
  --accent-hover: #ff6b6b;
  --text: #eee;
  --text-muted: #a0a0a0;
  --border: #2a4a7a;
}

.app {
  min-height: 100vh;
  background: var(--bg-primary);
  color: var(--text);
  font-family: 'Microsoft YaHei', sans-serif;
}

/* 顶部状态栏 */
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 2rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.title {
  font-size: 1.5rem;
  color: var(--accent);
  text-shadow: 0 0 10px rgba(233, 69, 96, 0.3);
}

.status-tags {
  display: flex;
  gap: 0.5rem;
}

.tag {
  padding: 0.25rem 0.75rem;
  background: var(--bg-card);
  border-radius: 1rem;
  font-size: 0.85rem;
}

.tag-alert {
  background: rgba(233, 69, 96, 0.3);
  color: var(--accent);
}

/* 悬浮助手按钮 */
.btn-standalone {
  padding: 0.4rem 0.8rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  color: var(--text);
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s;
}
.btn-standalone:hover {
  border-color: #4ade80;
  color: #4ade80;
}

/* 主内容区 */
.main {
  max-width: 1400px;
  margin: 0 auto;
  padding: 1.5rem;
}

/* 导航标签 */
.nav-tabs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  padding: 0.5rem;
  background: var(--bg-secondary);
  border-radius: 0.75rem;
  flex-wrap: wrap;
}

.tab {
  padding: 0.75rem 1rem;
  background: transparent;
  border: none;
  border-radius: 0.5rem;
  color: var(--text-muted);
  font-size: 0.95rem;
  cursor: pointer;
  transition: all 0.2s;
}

.tab:hover {
  background: var(--bg-card);
  color: var(--text);
}

.tab.active {
  background: var(--accent);
  color: white;
  font-weight: 500;
}

/* 悬浮助手标签按钮 */
.tab-overlay {
  margin-left: auto;
  border: 1px dashed #4ade80;
  color: #4ade80;
}
.tab-overlay:hover {
  background: rgba(74, 222, 128, 0.2);
  border-style: solid;
}

/* 面板内容 */
.panel-content {
  background: var(--bg-secondary);
  border-radius: 0.75rem;
  padding: 1.5rem;
  min-height: 500px;
}
</style>