<script setup>
import { ref, onMounted } from 'vue';
import { worldAPI, novelAPI } from '../services/api.js';

const factions = ref([]);
const selectedFaction = ref(null);
const expandedData = ref(null);
const loading = ref(false);

// 加载数据
async function loadData() {
  try {
    const res = await worldAPI.getAllData();
    if (res.success) {
      factions.value = res.data.factions || [];
    }
  } catch (e) {
    console.error('加载势力失败:', e);
  }
}

// 打开势力详情
async function expandFaction(faction) {
  selectedFaction.value = faction;
  
  // 检查是否已有详情
  if (faction.ideology || faction.territory || faction.resources) {
    // 直接使用已有详情
    expandedData.value = {
      ideology: faction.ideology,
      territory: faction.territory,
      resources: faction.resources,
      history: faction.history,
      memberDetails: faction.memberDetails,
      relationships: faction.relationships
    };
    return;
  }
  
  // 没有详情，生成
  expandedData.value = null;
  loading.value = true;
  
  try {
    const res = await novelAPI.expandFaction(faction.id);
    if (res.success) {
      expandedData.value = res.expandedData;
    }
  } catch (e) {
    console.error('详尽化失败:', e);
  } finally {
    loading.value = false;
  }
}

// 刷新势力详情（强制重新生成）
async function refreshFaction() {
  if (!selectedFaction.value) return;
  loading.value = true;
  expandedData.value = null;
  
  try {
    const res = await novelAPI.expandFaction(selectedFaction.value.id);
    if (res.success) {
      expandedData.value = res.expandedData;
      // 刷新成功后更新本地列表
      await loadData();
    }
  } catch (e) {
    console.error('刷新失败:', e);
  } finally {
    loading.value = false;
  }
}

onMounted(loadData);

// 截断文本
function truncateText(text, maxLength) {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}
</script>

<template>
  <div class="faction-panel">
    <div class="panel-header">
      <h2>⚔️ 势力</h2>
      <span class="count">{{ factions.length }}个</span>
    </div>

    <div v-if="factions.length === 0" class="empty-state">
      <p>暂无势力记录</p>
      <p class="hint">开始创作小说后，势力将自动出现</p>
    </div>

    <div v-else class="faction-list">
      <div 
        v-for="faction in factions" 
        :key="faction.id"
        class="faction-card"
        @click="expandFaction(faction)"
      >
        <div class="faction-header">
          <span class="faction-name">{{ faction.name }}</span>
          <span class="faction-type">{{ faction.type }}</span>
        </div>
        <div v-if="faction.leader" class="faction-leader">
          👑 领袖: {{ faction.leader }}
        </div>
        <div v-if="faction.territory" class="faction-territory">
          📍 {{ faction.territory }}
        </div>
        <div v-if="faction.description" class="faction-desc">
          {{ truncateText(faction.description, 80) }}
        </div>
        <div class="faction-members">
          成员: {{ faction.members?.length || 0 }}人
        </div>
      </div>
    </div>

    <!-- 详情弹窗 -->
    <div v-if="selectedFaction" class="modal-overlay" @click.self="selectedFaction = null">
      <div class="modal">
        <div class="modal-header">
          <div>
            <h3>{{ selectedFaction.name }}</h3>
            <span class="type-tag">{{ selectedFaction.type }}</span>
          </div>
          <div class="modal-actions">
            <button class="btn-refresh" @click="refreshFaction" :disabled="loading" title="刷新详情">
              🔄
            </button>
            <button class="btn-close" @click="selectedFaction = null">×</button>
          </div>
        </div>
        <div class="modal-body">
          <div v-if="loading" class="loading-state">
            <div class="spinner"></div>
            <p>正在生成详细资料...</p>
          </div>
          <div v-else-if="expandedData" class="expanded-content">
            <div v-if="expandedData.ideology" class="section">
              <h4>💭 组织理念</h4>
              <p>{{ expandedData.ideology }}</p>
            </div>
            <div v-if="expandedData.territory" class="section">
              <h4>🗺️ 势力范围</h4>
              <p>{{ expandedData.territory }}</p>
            </div>
            <div v-if="expandedData.resources" class="section">
              <h4>💎 资源状况</h4>
              <p>{{ expandedData.resources }}</p>
            </div>
            <div v-if="expandedData.history" class="section">
              <h4>📜 发展历程</h4>
              <p>{{ expandedData.history }}</p>
            </div>
            <div v-if="expandedData.memberDetails?.length" class="section">
              <h4>👥 成员详情</h4>
              <ul class="member-list">
                <li v-for="m in expandedData.memberDetails" :key="m.name">
                  {{ m.name }} - {{ m.role }} ({{ m.realm }})
                </li>
              </ul>
            </div>
            <div v-if="expandedData.relationships?.length" class="section">
              <h4>🤝 势力关系</h4>
              <ul class="rel-list">
                <li v-for="r in expandedData.relationships" :key="r.faction">
                  <strong>{{ r.faction }}</strong>: {{ r.description }}
                </li>
              </ul>
            </div>
          </div>
          <div v-else class="basic-content">
            <div v-if="selectedFaction.leader" class="detail-row">
              <label>领袖</label>
              <span>{{ selectedFaction.leader }}</span>
            </div>
            <div v-if="selectedFaction.territory" class="detail-row">
              <label>领地</label>
              <span>{{ selectedFaction.territory }}</span>
            </div>
            <div class="detail-row">
              <label>成员数</label>
              <span>{{ selectedFaction.members?.length || 0 }}人</span>
            </div>
            <div v-if="selectedFaction.description" class="detail-row">
              <label>描述</label>
              <p>{{ selectedFaction.description }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.faction-panel { padding: 0.5rem; }

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.panel-header h2 { color: var(--accent); }

.empty-state {
  text-align: center;
  padding: 3rem;
  color: var(--text-muted);
}

.hint { font-size: 0.85rem; margin-top: 0.5rem; }

.faction-list { display: flex; flex-direction: column; gap: 1rem; }

.faction-card {
  padding: 1rem;
  background: var(--bg-card);
  border-radius: 0.75rem;
  cursor: pointer;
  transition: all 0.2s;
}

.faction-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 15px rgba(233, 69, 96, 0.2);
}

.faction-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.faction-name {
  font-size: 1.1rem;
  font-weight: bold;
  color: var(--text);
}

.faction-type {
  padding: 0.2rem 0.5rem;
  background: rgba(74, 222, 128, 0.2);
  border-radius: 1rem;
  font-size: 0.8rem;
  color: #4ade80;
}

.faction-leader, .faction-territory {
  font-size: 0.85rem;
  color: var(--text-muted);
  margin: 0.25rem 0;
}

.faction-desc {
  font-size: 0.9rem;
  color: var(--text);
  margin: 0.5rem 0;
  line-height: 1.4;
}

.faction-members {
  font-size: 0.8rem;
  color: var(--text-muted);
}

/* 弹窗 */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.modal {
  background: var(--bg-secondary);
  border-radius: 0.75rem;
  width: 90%;
  max-width: 500px;
  max-height: 80vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 1rem 1.5rem;
  background: var(--bg-card);
}

.modal-header h3 { color: var(--accent); margin-bottom: 0.25rem; }

.type-tag {
  font-size: 0.85rem;
  color: #4ade80;
}

.modal-actions {
  display: flex;
  gap: 0.5rem;
}

.btn-refresh {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 0.3rem 0.5rem;
  font-size: 1rem;
  color: #60a5fa;
  cursor: pointer;
  transition: all 0.2s;
}
.btn-refresh:hover:not(:disabled) {
  border-color: #60a5fa;
  background: rgba(96, 165, 250, 0.2);
}
.btn-refresh:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-close {
  background: none;
  border: none;
  font-size: 1.5rem;
  color: var(--text-muted);
  cursor: pointer;
}

.modal-body {
  padding: 1.5rem;
  overflow-y: auto;
}

.loading-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--bg-card);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 1rem;
}

@keyframes spin { to { transform: rotate(360deg); } }

.section {
  margin-bottom: 1.5rem;
}

.section h4 {
  color: var(--accent);
  margin-bottom: 0.5rem;
}

.section p, .member-list, .rel-list {
  color: var(--text);
  line-height: 1.6;
}

.member-list, .rel-list { list-style: none; padding: 0; }
.member-list li, .rel-list li { margin: 0.5rem 0; }

.detail-row {
  margin-bottom: 1rem;
}

.detail-row label {
  display: block;
  color: var(--text-muted);
  font-size: 0.85rem;
  margin-bottom: 0.25rem;
}

.detail-row p { line-height: 1.6; }</style>