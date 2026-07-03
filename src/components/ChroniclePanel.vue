<script setup>
import { ref, computed, onMounted } from 'vue';
import { worldAPI } from '../services/api.js';

const events = ref([]);
const filter = ref('all');
const selectedEvent = ref(null);
const expandedData = ref(null);
const loading = ref(false);

// 筛选后的事件
const filteredEvents = computed(() => {
  if (filter.value === 'all') return events.value;
  if (filter.value === 'major') return events.value.filter(e => e.significance === 'major');
  return events.value;
});

// 按年代分组
const groupedEvents = computed(() => {
  const groups = {};
  for (const event of filteredEvents.value) {
    const decade = Math.floor(event.year / 10) * 10;
    const key = `${decade + 1}-${decade + 10}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(event);
  }
  return groups;
});

// 加载数据
async function loadData() {
  try {
    const res = await worldAPI.getAllData();
    if (res.success) {
      events.value = res.data.eventLog || [];
    }
  } catch (e) {
    console.error('加载史册失败:', e);
  }
}

// 获取重要性标签
function getSignificanceLabel(sig) {
  const labels = { major: '重大', normal: '一般', minor: '次要' };
  return labels[sig] || '一般';
}

// 获取重要性类
function getSignificanceClass(sig) {
  return sig === 'major' ? 'badge-major' : sig === 'minor' ? 'badge-minor' : '';
}

onMounted(loadData);
</script>

<template>
  <div class="chronicle-panel">
    <div class="panel-header">
      <h2>📜 史册</h2>
      <div class="filters">
        <select v-model="filter" class="filter-select">
          <option value="all">全部</option>
          <option value="major">仅重大</option>
        </select>
      </div>
    </div>

    <div v-if="events.length === 0" class="empty-state">
      <p>暂无历史记录</p>
      <p class="hint">开始创作小说后，史册将自动生成</p>
    </div>

    <div v-else class="event-list">
      <div v-for="(group, decade) in groupedEvents" :key="decade" class="decade-group">
        <h3 class="decade-title">【第{{ decade }}年】</h3>
        <div class="event-items">
          <div 
            v-for="event in group" 
            :key="event.id"
            class="event-item"
            @click="selectedEvent = event"
          >
            <div class="event-year">第{{ event.year }}年</div>
            <div class="event-info">
              <div class="event-title">{{ event.title }}</div>
              <div v-if="event.involvedCharacters?.length" class="event-chars">
                {{ event.involvedCharacters.join('、') }}
              </div>
            </div>
            <span :class="['badge', getSignificanceClass(event.significance)]">
              {{ getSignificanceLabel(event.significance) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- 事件详情弹窗 -->
    <div v-if="selectedEvent" class="modal-overlay" @click.self="selectedEvent = null">
      <div class="modal">
        <div class="modal-header">
          <h3>{{ selectedEvent.title }}</h3>
          <button class="btn-close" @click="selectedEvent = null">×</button>
        </div>
        <div class="modal-body">
          <div class="detail-row">
            <label>年份</label>
            <span>第{{ selectedEvent.year }}年</span>
          </div>
          <div class="detail-row">
            <label>重要性</label>
            <span>{{ getSignificanceLabel(selectedEvent.significance) }}</span>
          </div>
          <div v-if="selectedEvent.involvedCharacters?.length" class="detail-row">
            <label>涉及人物</label>
            <span>{{ selectedEvent.involvedCharacters.join('、') }}</span>
          </div>
          <div class="detail-row">
            <label>描述</label>
            <p class="description">{{ selectedEvent.description }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chronicle-panel { padding: 0.5rem; }

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.panel-header h2 { color: var(--accent); }

.filter-select {
  padding: 0.4rem 0.8rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 0.3rem;
  color: var(--text);
}

.empty-state {
  text-align: center;
  padding: 3rem;
  color: var(--text-muted);
}

.hint { font-size: 0.85rem; margin-top: 0.5rem; }

.event-list { max-height: 600px; overflow-y: auto; }

.decade-group { margin-bottom: 1.5rem; }

.decade-title {
  font-size: 1rem;
  color: #ffd700;
  margin-bottom: 0.75rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border);
}

.event-items { display: flex; flex-direction: column; gap: 0.5rem; }

.event-item {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.8rem 1rem;
  background: var(--bg-card);
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
}

.event-item:hover { background: rgba(233, 69, 96, 0.1); }

.event-year {
  min-width: 60px;
  color: var(--accent);
  font-weight: bold;
}

.event-info { flex: 1; }

.event-title { color: var(--text); }

.event-chars {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin-top: 0.25rem;
}

.badge {
  padding: 0.2rem 0.5rem;
  border-radius: 1rem;
  font-size: 0.75rem;
}

.badge-major {
  background: rgba(233, 69, 96, 0.2);
  color: var(--accent);
}

.badge-minor {
  background: rgba(160, 160, 160, 0.2);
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
  overflow: hidden;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: var(--bg-card);
}

.modal-header h3 { color: var(--accent); }

.btn-close {
  background: none;
  border: none;
  font-size: 1.5rem;
  color: var(--text-muted);
  cursor: pointer;
}

.btn-close:hover { color: var(--accent); }

.modal-body { padding: 1.5rem; }

.detail-row {
  margin-bottom: 1rem;
}

.detail-row label {
  display: block;
  color: var(--text-muted);
  font-size: 0.85rem;
  margin-bottom: 0.25rem;
}

.detail-row p.description {
  color: var(--text);
  line-height: 1.6;
  white-space: pre-wrap;
}</style>