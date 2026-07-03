<script setup>
import { ref, onMounted } from 'vue';
import { debugAPI } from '../services/api.js';

const logContent = ref('');
const loading = ref(false);
const pathInfo = ref(null);

async function loadLog() {
  loading.value = true;
  try {
    const res = await debugAPI.getLog();
    if (res.success) {
      logContent.value = res.content;
    }
  } catch (e) {
    logContent.value = '加载失败: ' + e.message;
  } finally {
    loading.value = false;
  }
}

async function clearLog() {
  try {
    await debugAPI.clearLog();
    logContent.value = '';
  } catch (e) {
    alert('清空失败: ' + e.message);
  }
}

async function loadPaths() {
  try {
    const res = await debugAPI.getPaths();
    if (res.success) {
      pathInfo.value = res.paths;
    }
  } catch (e) {
    alert('获取路径失败: ' + e.message);
  }
}

onMounted(loadLog);
</script>

<template>
  <div class="debug-panel">
    <div class="panel-header">
      <h2>🔧调试面板</h2>
      <div class="actions">
        <button class="btn" @click="loadLog">刷新日志</button>
        <button class="btn btn-path" @click="loadPaths">路径信息</button>
        <button class="btn btn-clear" @click="clearLog">清空日志</button>
      </div>
    </div>
    
    <!-- 路径信息 -->
    <div v-if="pathInfo" class="path-info">
      <h3>📁路径信息</h3>
      <div class="path-grid">
        <div class="path-item">
          <span class="label">__dirname:</span>
          <span class="value">{{ pathInfo.__dirname }}</span>
        </div>
        <div class="path-item">
          <span class="label">LOG_FILE:</span>
          <span class="value">{{ pathInfo.LOG_FILE }}</span>
        </div>
        <div class="path-item">
          <span class="label">DATA_DIR:</span>
          <span class="value">{{ pathInfo.DATA_DIR }}</span>
        </div>
        <div class="path-item">
          <span class="label">SAVES_FILE:</span>
          <span class="value">{{ pathInfo.SAVES_FILE }}</span>
        </div>
        <div class="path-item">
          <span class="label">dataDirExists:</span>
          <span class="value" :class="pathInfo.dataDirExists ? 'success' : 'error'">
            {{ pathInfo.dataDirExists ? '✅存在' : '❌ 不存在' }}
          </span>
        </div>
        <div class="path-item">
          <span class="label">savesFileExists:</span>
          <span class="value" :class="pathInfo.savesFileExists ? 'success' : 'error'">
            {{ pathInfo.savesFileExists ? '✅ 存在' : '❌ 不存在' }}
          </span>
        </div>
      </div>
    </div>
    
    <div class="log-content">
      <pre v-if="logContent">{{ logContent }}</pre>
      <p v-else-if="loading">加载中...</p>
      <p v-else>暂无日志</p>
    </div>
  </div>
</template>

<style scoped>
.debug-panel {
  padding: 0.5rem;
}
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}
.panel-header h2 { color: var(--accent); }
.actions {
  display: flex;
  gap: 0.5rem;
}

.btn {
  padding: 0.4rem 0.8rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 0.3rem;
  color: var(--text);
  cursor: pointer;
  font-size: 0.85rem;
}
.btn:hover { border-color: var(--accent); }
.btn-clear {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}
.btn-path {
  background: rgba(59, 130, 246, 0.1);
  border-color: rgba(59, 130, 246, 0.3);
  color: #3b82f6;
}

.path-info {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 1rem;
  margin-bottom: 1rem;
}
.path-info h3 {
  color: var(--accent);
  margin-bottom: 0.5rem;
  font-size: 1rem;
}
.path-grid {
  display: grid;
  gap: 0.3rem;
}
.path-item {
  display: flex;
  gap: 0.5rem;
  font-size: 0.8rem;
}
.path-item .label {
  color: var(--text-muted);
  min-width: 120px;
}
.path-item .value {
  color: var(--text);
  word-break: break-all;
}
.path-item .value.success { color: #4ade80; }
.path-item .value.error { color: #ef4444; }

.log-content {
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 1rem;
  max-height: 600px;
  overflow: auto;
}

.log-content pre {
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 0.75rem;
  white-space: pre-wrap;
  word-break: break-all;
  color: #4ade80;
  margin: 0;
}

.log-content p {
  color: var(--text-muted);
  font-style: italic;
}
</style>