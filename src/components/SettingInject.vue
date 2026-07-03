<script setup>
import { ref, onMounted } from 'vue';
import { novelAPI, settingsAPI } from '../services/api.js';

// Tab切换
const activeTab = ref('long-term'); // 'long-term' | 'short-term'

// 设定数据
const longTermSettings = ref([]);
const shortTermSettings = ref([]);
const pendingPrompts = ref([]);

// 新设定输入
const newSettingText = ref('');
const newSettingCategory = ref('custom');
const newSettingPriority = ref('normal');

// 审核相关
const reviewing = ref(false);
const reviewResult = ref(null);
const showReviewModal = ref(false);

// 加载数据
async function loadData() {
  await Promise.all([
    loadLongTermSettings(),
    loadShortTermSettings(),
    loadPendingPrompts()
  ]);
}

// 加载长期设定
async function loadLongTermSettings() {
  try {
    const res = await settingsAPI.getLongTerm();
    if (res.success) {
      longTermSettings.value = res.settings || [];
    }
  } catch (e) {
    console.error('加载长期设定失败:', e);
  }
}

// 加载短期设定
async function loadShortTermSettings() {
  try {
    const res = await settingsAPI.getShortTerm();
    if (res.success) {
      shortTermSettings.value = res.settings || [];
    }
  } catch (e) {
    console.error('加载短期设定失败:', e);
  }
}

// 加载待融入提示词
async function loadPendingPrompts() {
  try {
    const res = await novelAPI.getPendingPrompts();
    if (res.success) {
      pendingPrompts.value = res.prompts;
    }
  } catch (e) {
    console.error('加载待融入提示词失败:', e);
  }
}

// 审查设定
async function reviewSetting() {
  if (!newSettingText.value.trim()) return;
  
  reviewing.value = true;
  reviewResult.value = null;
  
  try {
    const res = await settingsAPI.review(
      newSettingText.value,
      { currentYear: 1, perspectiveCharacter: '' },
      activeTab.value === 'long-term'
    );
    reviewResult.value = res;
    showReviewModal.value = true;
  } catch (e) {
    console.error('审查失败:', e);
    // 直接添加
    await confirmAddSetting();
  } finally {
    reviewing.value = false;
  }
}

// 确认添加设定
async function confirmAddSetting(useSuggestion = false) {
  const text = useSuggestion && reviewResult.value?.suggestion 
    ? reviewResult.value.suggestion 
    : newSettingText.value;
  
  try {
    if (activeTab.value === 'long-term') {
      const res = await settingsAPI.addLongTerm(text, newSettingCategory.value, newSettingPriority.value);
      if (res.success) {
        longTermSettings.value.push(res.setting);
      }
    } else {
      const res = await settingsAPI.addShortTerm(text);
      if (res.success) {
        shortTermSettings.value.push(res.setting);
      }
    }
    resetForm();
  } catch (e) {
    console.error('添加设定失败:', e);
    alert('添加失败: ' + e.message);
  }
}

// 强制添加（跳过AI建议）
async function forceAdd() {
  showReviewModal.value = false;
  await confirmAddSetting(false);
}

// 强制注入（原有功能）
async function forceInject() {
  showReviewModal.value = false;
  await originalInjectPrompt(false);
}

// 重置表单
function resetForm() {
  newSettingText.value = '';
  newSettingCategory.value = 'custom';
  newSettingPriority.value = 'normal';
  showReviewModal.value = false;
  reviewResult.value = null;
}

// 删除长期设定
async function deleteLongTermSetting(id) {
  try {
    await settingsAPI.deleteLongTerm(id);
    longTermSettings.value = longTermSettings.value.filter(s => s.id !== id);
  } catch (e) {
    console.error('删除失败:', e);
  }
}

// 删除短期设定
async function deleteShortTermSetting(id) {
  try {
    await settingsAPI.deleteShortTerm(id);
    shortTermSettings.value = shortTermSettings.value.filter(s => s.id !== id);
  } catch (e) {
    console.error('删除失败:', e);
  }
}

// 移除待融入提示词
async function removePrompt(id) {
  await novelAPI.removePendingPrompt(id);
  await loadPendingPrompts();
}

// 原有注入功能
async function originalInjectPrompt(acknowledged = false) {
  if (!newSettingText.value.trim()) return;
  
  try {
    const res = await novelAPI.injectSetting(newSettingText.value, acknowledged);
    if (res.success) {
      resetForm();
      await loadPendingPrompts();
    }
  } catch (e) {
    console.error('注入失败:', e);
  }
}

// 获取优先级样式
function getPriorityClass(priority) {
  return {
    'priority-forbidden': priority === 'forbidden',
    'priority-important': priority === 'important',
    'priority-normal': priority === 'normal'
  };
}

// 获取风险等级样式
function getRiskClass(risk) {
  return {
    'risk-low': risk === 'low',
    'risk-medium': risk === 'medium',
    'risk-high': risk === 'high'
  };
}

onMounted(loadData);
</script>

<template>
  <div class="setting-inject">
    <div class="panel-header">
      <h2>⚙️ 设定管理</h2>
    </div>

    <!-- 设定类型Tab -->
    <div class="settings-tabs">
      <button 
        :class="['tab-btn', { active: activeTab === 'long-term' }]"
        @click="activeTab = 'long-term'"
      >
        📌 长期设定
      </button>
      <button 
        :class="['tab-btn', { active: activeTab === 'short-term' }]"
        @click="activeTab = 'short-term'"
      >
        ⚡ 短期添加
      </button>
    </div>

    <!-- 长期设定面板 -->
    <div v-if="activeTab === 'long-term'" class="tab-content">
      <!-- 说明 -->
      <div class="info-banner info-long-term">
        <span class="info-icon">💡</span>
        <span>长期设定将永久影响故事生成，请谨慎添加（如：世界规则、力量体系等）</span>
      </div>

      <!-- 添加表单 -->
      <div class="add-form">
        <textarea
          v-model="newSettingText"
          class="setting-input"
          placeholder="输入长期设定内容（如：该世界无修仙，所有人都是凡人）..."
          rows="3"
        ></textarea>
        <div class="form-row">
          <select v-model="newSettingCategory" class="form-select">
            <option value="world">世界观</option>
            <option value="cultivation">修炼体系</option>
            <option value="race">种族</option>
            <option value="geography">地理</option>
            <option value="history">历史</option>
            <option value="custom">自定义</option>
          </select>
          <select v-model="newSettingPriority" class="form-select">
            <option value="forbidden">❌ 禁止</option>
            <option value="important">⚠️ 重要</option>
            <option value="normal">📌 普通</option>
          </select>
          <button 
            class="btn btn-primary" 
            @click="reviewSetting"
            :disabled="reviewing || !newSettingText.trim()"
          >
            {{ reviewing ? '审查中...' : '🔍 审查添加' }}
          </button>
        </div>
      </div>

      <!-- 设定列表 -->
      <div v-if="longTermSettings.length > 0" class="settings-list">
        <div v-for="setting in longTermSettings" :key="setting.id" class="setting-item">
          <div class="setting-main">
            <span :class="['priority-badge', getPriorityClass(setting.priority)]">
              {{ setting.priority === 'forbidden' ? '❌' : setting.priority === 'important' ? '⚠️' : '📌' }}
            </span>
            <span class="setting-text">{{ setting.text }}</span>
          </div>
          <div class="setting-meta">
            <span class="category-tag">{{ setting.category }}</span>
            <button class="btn-delete" @click="deleteLongTermSetting(setting.id)">×</button>
          </div>
        </div>
      </div>
      <div v-else class="empty-state">
        暂无长期设定，点击上方添加
      </div>
    </div>

    <!-- 短期添加面板 -->
    <div v-if="activeTab === 'short-term'" class="tab-content">
      <!-- 说明 -->
      <div class="info-banner info-short-term">
        <span class="info-icon">⚡</span>
        <span>短期添加将在1-2章内生效，AI评估落实后将自动删除</span>
      </div>

      <!-- 添加表单 -->
      <div class="add-form">
        <textarea
          v-model="newSettingText"
          class="setting-input"
          placeholder="输入短期添加内容（如：主角遇到一位神秘老者）..."
          rows="3"
        ></textarea>
        <div class="form-row">
          <button 
            class="btn btn-primary" 
            @click="reviewSetting"
            :disabled="reviewing || !newSettingText.trim()"
          >
            {{ reviewing ? '审查中...' : '🔍 审查添加' }}
          </button>
        </div>
      </div>

      <!-- 待落实设定 -->
      <div v-if="shortTermSettings.length > 0" class="settings-list">
        <div v-for="setting in shortTermSettings" :key="setting.id" class="setting-item short-term">
          <div class="setting-main">
            <span class="status-dot" :class="{ fulfilled: setting.fulfilled }"></span>
            <span class="setting-text">{{ setting.text }}</span>
          </div>
          <div class="setting-meta">
            <span v-if="setting.fulfilled" class="fulfilled-badge">✓ 已落实</span>
            <span v-else class="pending-badge">等待落实</span>
            <button class="btn-delete" @click="deleteShortTermSetting(setting.id)">×</button>
          </div>
        </div>
      </div>
      <div v-else class="empty-state">
        暂无待落实的短期设定
      </div>
    </div>

    <!-- 待融入提示词（原功能） -->
    <div v-if="pendingPrompts.length > 0" class="pending-section">
      <h3>📋 待融入提示词</h3>
      <div class="prompt-list">
        <div 
          v-for="p in pendingPrompts" 
          :key="p.id"
          :class="['prompt-item', p.acknowledged ? '' : 'not-acknowledged']"
        >
          <div class="prompt-content">
            <span class="prompt-text">{{ p.text }}</span>
            <span v-if="p.reviewResult" :class="['risk-badge', getRiskClass(p.reviewResult.risk)]">
              {{ p.reviewResult.risk }}
            </span>
          </div>
          <button class="btn-remove" @click="removePrompt(p.id)">×</button>
        </div>
      </div>
    </div>

    <!-- 审查结果弹窗 -->
    <div v-if="showReviewModal && reviewResult" class="modal-overlay" @click.self="showReviewModal = false">
      <div class="modal review-modal">
        <div class="modal-header">
          <h3>⚠️ AI评估结果</h3>
          <button class="btn-close" @click="showReviewModal = false">×</button>
        </div>
        <div class="modal-body">
          <div class="review-result">
            <div class="prompt-preview">
              <div class="section-label-row">
                <label>📝 你的设定：</label>
                <span class="char-count">{{ newSettingText.length }} 字</span>
              </div>
              <div class="scrollable-content">{{ newSettingText }}</div>
            </div>

            <div :class="['risk-indicator', getRiskClass(reviewResult.risk)]">
              <span class="risk-label">风险等级：{{ reviewResult.risk.toUpperCase() }}</span>
            </div>

            <div class="reason">
              <div class="section-label-row">
                <label>📋 评估说明：</label>
                <span v-if="reviewResult.reason" class="char-count">{{ reviewResult.reason.length }} 字</span>
              </div>
              <div class="scrollable-content">{{ reviewResult.reason }}</div>
            </div>

            <div v-if="reviewResult.suggestion" class="suggestion">
              <div class="section-label-row">
                <label>💡 建议修改：</label>
                <span class="char-count">{{ reviewResult.suggestion.length }} 字</span>
              </div>
              <div class="scrollable-content suggestion-content">"{{ reviewResult.suggestion }}"</div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <div class="modal-actions">
            <button v-if="reviewResult.suggestion" class="btn btn-primary" @click="confirmAddSetting(true)">
              ✏️ 采纳建议
            </button>
            <button class="btn btn-warning" @click="confirmAddSetting(false)">
              ⚠️ 我坚持原设定
            </button>
            <button class="btn btn-secondary" @click="showReviewModal = false">
              取消
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.setting-inject { padding: 0.5rem; }

.panel-header { margin-bottom: 1rem; }
.panel-header h2 { color: var(--accent); }

/* Tab切换 */
.settings-tabs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
  border-bottom: 1px solid var(--border);
  padding-bottom: 0.75rem;
}

.tab-btn {
  padding: 0.6rem 1.2rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 0.5rem 0.5rem 0 0;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.2s;
}

.tab-btn:hover {
  background: rgba(233, 69, 96, 0.1);
  color: var(--text);
}

.tab-btn.active {
  background: var(--accent);
  color: white;
  border-color: var(--accent);
}

.tab-content { min-height: 300px; }

/* 信息横幅 */
.info-banner {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  margin-bottom: 1rem;
  font-size: 0.85rem;
}

.info-long-term {
  background: rgba(59, 130, 246, 0.1);
  border: 1px solid rgba(59, 130, 246, 0.3);
  color: #60a5fa;
}

.info-short-term {
  background: rgba(250, 204, 21, 0.1);
  border: 1px solid rgba(250, 204, 21, 0.3);
  color: #facc15;
}

.info-icon { font-size: 1.1rem; }

/* 添加表单 */
.add-form {
  background: var(--bg-card);
  border-radius: 0.5rem;
  padding: 1rem;
  margin-bottom: 1rem;
}

.setting-input {
  width: 100%;
  padding: 0.75rem;
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  color: var(--text);
  font-size: 0.95rem;
  resize: vertical;
  margin-bottom: 0.75rem;
}

.setting-input:focus {
  outline: none;
  border-color: var(--accent);
}

.setting-input::placeholder {
  color: var(--text-muted);
}

.form-row {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.form-select {
  padding: 0.5rem 0.75rem;
  background: var(--bg-deep);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  color: var(--text);
  font-size: 0.85rem;
}

.form-select:focus {
  outline: none;
  border-color: var(--accent);
}

/* 按钮 */
.btn {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.85rem;
  transition: all 0.2s;
}

.btn-primary {
  background: linear-gradient(135deg, #e94560, #ff6b6b);
  color: white;
}

.btn-primary:hover:not(:disabled) { transform: translateY(-2px); }
.btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-secondary {
  background: var(--bg-card);
  color: var(--text);
  border: 1px solid var(--border);
}

.btn-warning {
  background: rgba(250, 204, 21, 0.2);
  color: #facc15;
}

/* 设定列表 */
.settings-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 350px;
  overflow-y: auto;
}

.setting-item {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
}

.setting-main {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.priority-badge {
  padding: 0.15rem 0.4rem;
  border-radius: 0.25rem;
  font-size: 0.7rem;
  flex-shrink: 0;
}

.priority-forbidden { background: rgba(239, 68, 68, 0.2); color: #ef4444; }
.priority-important { background: rgba(250, 204, 21, 0.2); color: #facc15; }
.priority-normal { background: rgba(34, 197, 94, 0.2); color: #22c55e; }

.setting-text {
  color: var(--text);
  font-size: 0.9rem;
  line-height: 1.4;
}

.setting-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: 1.5rem;
}

.category-tag {
  font-size: 0.7rem;
  padding: 0.15rem 0.4rem;
  background: rgba(59, 130, 246, 0.2);
  color: #3b82f6;
  border-radius: 0.25rem;
}

.btn-delete {
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  color: #ef4444;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 0.25rem;
  cursor: pointer;
  font-size: 0.9rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-delete:hover { background: rgba(239, 68, 68, 0.2); }

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #facc15;
  flex-shrink: 0;
  margin-top: 0.4rem;
}

.status-dot.fulfilled { background: #22c55e; }

.fulfilled-badge {
  font-size: 0.7rem;
  padding: 0.15rem 0.4rem;
  background: rgba(34, 197, 94, 0.2);
  color: #22c55e;
  border-radius: 0.25rem;
}

.pending-badge {
  font-size: 0.7rem;
  padding: 0.15rem 0.4rem;
  background: rgba(250, 204, 21, 0.2);
  color: #facc15;
  border-radius: 0.25rem;
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
  font-size: 0.9rem;
}

/* 待融入提示词 */
.pending-section {
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

.pending-section h3 {
  font-size: 0.9rem;
  color: var(--text-muted);
  margin-bottom: 0.75rem;
}

.prompt-list { display: flex; flex-direction: column; gap: 0.5rem; }

.prompt-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.6rem 0.8rem;
  background: rgba(74, 222, 128, 0.1);
  border: 1px solid rgba(74, 222, 128, 0.3);
  border-radius: 0.5rem;
}

.prompt-item.not-acknowledged {
  background: rgba(250, 204, 21, 0.1);
  border-color: rgba(250, 204, 21, 0.3);
}

.prompt-content { display: flex; align-items: center; gap: 0.5rem; flex: 1; }
.prompt-text { color: var(--text); font-size: 0.85rem; }

.risk-badge {
  padding: 0.15rem 0.4rem;
  border-radius: 1rem;
  font-size: 0.7rem;
  text-transform: uppercase;
}

.risk-low { background: rgba(74, 222, 128, 0.2); color: #4ade80; }
.risk-medium { background: rgba(250, 204, 21, 0.2); color: #facc15; }
.risk-high { background: rgba(239, 68, 68, 0.2); color: #ef4444; }

.btn-remove {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 1.1rem;
  padding: 0.2rem 0.4rem;
}

.btn-remove:hover { color: var(--accent); }

/* 弹窗 */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 1rem;
}

.modal {
  background: var(--bg-secondary);
  border-radius: 0.75rem;
  width: 90%;
  max-width: 500px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.4);
}

/* ★ 审查结果弹窗专用样式（加宽 + 内部可滚动 + 按钮吸底） */
.modal.review-modal {
  max-width: 720px;
  max-height: 88vh;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: var(--bg-card);
  flex-shrink: 0;
  border-bottom: 1px solid var(--border);
}

.modal-header h3 { color: var(--accent); }

.btn-close {
  background: none;
  border: none;
  font-size: 1.5rem;
  color: var(--text-muted);
  cursor: pointer;
  width: 2rem;
  height: 2rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 0.3rem;
  transition: all 0.2s;
}

.btn-close:hover {
  background: rgba(239, 68, 68, 0.15);
  color: #ef4444;
}

.modal-body {
  padding: 1.25rem 1.5rem;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--accent) transparent;
}

.modal-body::-webkit-scrollbar {
  width: 8px;
}

.modal-body::-webkit-scrollbar-track {
  background: transparent;
}

.modal-body::-webkit-scrollbar-thumb {
  background: var(--accent);
  border-radius: 4px;
}

.modal-body::-webkit-scrollbar-thumb:hover {
  background: #ff6b6b;
}

.modal-footer {
  padding: 0.85rem 1.5rem;
  background: var(--bg-card);
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}

.review-result { margin-bottom: 0.5rem; }

.section-label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.4rem;
}

.prompt-preview label, .reason label, .suggestion label,
.section-label-row label {
  display: block;
  color: var(--text-muted);
  font-size: 0.85rem;
  font-weight: 500;
}

.char-count {
  font-size: 0.75rem;
  color: var(--text-muted);
  background: var(--bg-deep);
  padding: 0.15rem 0.5rem;
  border-radius: 0.8rem;
}

.scrollable-content {
  padding: 0.75rem 0.9rem;
  background: var(--bg-card);
  border-radius: 0.5rem;
  color: var(--text);
  font-size: 0.92rem;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 200px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
  border-left: 3px solid var(--accent);
}

.scrollable-content::-webkit-scrollbar {
  width: 6px;
}

.scrollable-content::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 3px;
}

.scrollable-content::-webkit-scrollbar-thumb:hover {
  background: var(--accent);
}

.prompt-preview { margin-bottom: 1rem; }

.prompt-preview .scrollable-content {
  font-style: italic;
  border-left-color: #3b82f6;
}

.risk-indicator {
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  margin-bottom: 1rem;
  text-align: center;
}

.risk-indicator.risk-low { background: rgba(74, 222, 128, 0.2); }
.risk-indicator.risk-medium { background: rgba(250, 204, 21, 0.2); }
.risk-indicator.risk-high { background: rgba(239, 68, 68, 0.2); }

.risk-label { font-weight: bold; font-size: 1rem; }
.reason, .suggestion { margin-bottom: 1rem; }

.suggestion-content {
  background: rgba(74, 222, 128, 0.1) !important;
  border-left-color: #4ade80 !important;
  font-style: italic;
}

.modal-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  justify-content: flex-end;
}

.modal-actions .btn { white-space: nowrap; }
</style>
