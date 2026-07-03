<script setup>
import { ref, computed, onMounted } from 'vue';
import { worldAPI, novelAPI } from '../services/api.js';

const characters = ref([]);
const selectedCharacter = ref(null);
const loading = ref(false);

// 调试信息
const debugInfo = ref('');
const showDebug = ref(true);

// 性格编辑相关
const editingPersonality = ref(false);
const personalityInput = ref('');
const personalityReviewing = ref(false);
const personalityReviewResult = ref(null);
const showReviewModal = ref(false);

// 获取境界颜色
function getRealmColor(realm) {
  const colors = {
    '凡人': '#808080',
    '炼气期': '#4ade80',
    '筑基期': '#22d3ee',
    '金丹期': '#facc15',
    '元婴期': '#f97316',
    '化神期': '#ef4444',
    '渡劫期': '#a855f7',
    '大乘期': '#ec4899'
  };
  return colors[realm] || '#a0a0a0';
}

// 获取重要性等级
function getImportanceLevel(importance) {
  if (importance >= 8) return '主角';
  if (importance >= 5) return '重要';
  return '普通';
}

// 获取角色中文名称
function getStoryRoleCN(role) {
  const roleMap = {
    'protagonist': '主角',
    'main': '主角',
    'supporting': '配角',
    'minor': '龙套',
    'mentor': '导师',
    'antagonist': '反派'
  };
  return roleMap[role?.toLowerCase()] || role || '配角';
}

// 加载数据
async function loadData() {
  try {
    const res = await worldAPI.getAllData();
    if (res.success) {
      characters.value = res.data.cultivators || [];
    }
  } catch (e) {
    console.error('加载人物失败:', e);
  }
}

// 打开人物详情
function openCharacterDetail(char) {
  selectedCharacter.value = char;
  editingPersonality.value = false;
  personalityInput.value = '';
  personalityReviewResult.value = null;
}

// 关闭弹窗
function closeModal() {
  selectedCharacter.value = null;
  editingPersonality.value = false;
  personalityInput.value = '';
  personalityReviewResult.value = null;
  showReviewModal.value = false;
}

// 开始编辑性格
function startEditPersonality() {
  if (!selectedCharacter.value) return;
  editingPersonality.value = true;
  // 如果已有性格，转为逗号分隔的字符串
  const existing = selectedCharacter.value.personalityTraits;
  if (Array.isArray(existing) && existing.length > 0) {
    personalityInput.value = existing.join('、');
  } else {
    personalityInput.value = '';
  }
}

// 取消编辑性格
function cancelEditPersonality() {
  editingPersonality.value = false;
  personalityInput.value = '';
}

// 审查性格输入
async function reviewPersonality() {
  if (!personalityInput.value.trim()) return;
  
  personalityReviewing.value = true;
  personalityReviewResult.value = null;
  
  try {
    // 调用后端审查API
    const res = await novelAPI.reviewSetting(
      '角色性格设定：' + personalityInput.value,
      { characterName: selectedCharacter.value.name }
    );
    
    personalityReviewResult.value = res;
    showReviewModal.value = true;
  } catch (e) {
    console.error('审查失败:', e);
    // 如果审查失败，直接保存
    savePersonalityDirectly();
  } finally {
    personalityReviewing.value = false;
  }
}

// 直接保存性格（审查失败或跳过审查）
async function savePersonalityDirectly() {
  if (!personalityInput.value.trim()) return;
  
  const traits = personalityInput.value.split(/[、,，]/).map(t => t.trim()).filter(t => t);
  
  // 更新本地数据
  selectedCharacter.value.personalityTraits = traits;
  
  // 更新列表中的数据
  const idx = characters.value.findIndex(c => c.id === selectedCharacter.value.id);
  if (idx !== -1) {
    characters.value[idx].personalityTraits = traits;
  }
  
  editingPersonality.value = false;
  showReviewModal.value = false;
}

// 使用建议保存性格
function saveWithSuggestion() {
  if (personalityReviewResult.value?.suggestion) {
    const traits = personalityReviewResult.value.suggestion
      .split(/[、,，]/).map(t => t.trim()).filter(t => t);
    
    // 更新本地数据
    selectedCharacter.value.personalityTraits = traits;
    
    // 更新列表中的数据
    const idx = characters.value.findIndex(c => c.id === selectedCharacter.value.id);
    if (idx !== -1) {
      characters.value[idx].personalityTraits = traits;
    }
  }
  
  editingPersonality.value = false;
  showReviewModal.value = false;
}

// 强制保存性格
function forceSavePersonality() {
  savePersonalityDirectly();
}

// 获取风险等级样式
function getRiskClass(risk) {
  return {
    'risk-low': risk === 'low',
    'risk-medium': risk === 'medium',
    'risk-high': risk === 'high'
  };
}

// 重新生成人物详情（从章节提取）
async function regenerateCharacterDetail() {
  if (!selectedCharacter.value) return;
  
  loading.value = true;
  debugInfo.value = '开始生成传记...\n';
  debugInfo.value += '目标人物: ' + selectedCharacter.value.name + '\n';
  debugInfo.value += '人物ID: ' + selectedCharacter.value.id + '\n';
  
  try {
    const res = await novelAPI.expandCharacter(selectedCharacter.value.id);
    debugInfo.value += 'API调用完成\n';
    
    if (res.success) {
      debugInfo.value += '生成成功！\n';
      debugInfo.value += '传记长度: ' + (res.expandedData?.biography?.length || 0) + ' 字\n';
      debugInfo.value += '传记前100字: ' + (res.expandedData?.biography?.substring(0, 100) || '无') + '\n';
      
      // 如果有debug信息，显示完整的prompt
      if (res.debugInfo) {
        debugInfo.value += '\n========== 发送给AI的Prompt ==========\n';
        debugInfo.value += res.debugInfo;
        debugInfo.value += '\n==========================================\n';
      }
      
      // 更新数据
      Object.assign(selectedCharacter.value, res.expandedData);
      
      // 更新列表
      const idx = characters.value.findIndex(c => c.id === selectedCharacter.value.id);
      if (idx !== -1) {
        Object.assign(characters.value[idx], res.expandedData);
      }
    } else {
      debugInfo.value += '生成失败: ' + (res.error || '未知错误') + '\n';
    }
  } catch (e) {
    debugInfo.value += '异常: ' + e.message + '\n';
    console.error('生成失败:', e);
  } finally {
    loading.value = false;
  }
}

onMounted(loadData);
</script>

<template>
  <div class="character-panel">
    <div class="panel-header">
      <h2>👤 人物</h2>
      <span class="count">{{ characters.length }}人</span>
    </div>

    <div v-if="characters.length === 0" class="empty-state">
      <p>暂无人物记录</p>
      <p class="hint">开始创作小说后，人物将自动出现</p>
    </div>

    <div v-else class="character-grid">
      <div 
        v-for="char in characters" 
        :key="char.id"
        class="character-card"
        @click="openCharacterDetail(char)"
      >
        <div class="char-header">
          <span class="char-name">{{ char.name }}</span>
          <span class="char-realm" :style="{ color: getRealmColor(char.realm) }">
            {{ char.realm }}
          </span>
        </div>
        <div class="char-meta">
          <span class="char-level" :class="'level-' + getImportanceLevel(char.storyImportance)">
            {{ getImportanceLevel(char.storyImportance) }}
          </span>
        </div>
        <!-- 性格标签 -->
        <div v-if="char.personalityTraits?.length" class="char-traits">
          <span v-for="trait in char.personalityTraits.slice(0, 3)" :key="trait" class="trait-tag">
            {{ trait }}
          </span>
        </div>
      </div>
    </div>

    <!-- 详情弹窗 -->
    <div v-if="selectedCharacter" class="modal-overlay" @click.self="closeModal">
      <div class="modal modal-large">
        <div class="modal-header">
          <div>
            <h3>{{ selectedCharacter.name }}</h3>
            <div class="header-tags">
              <span class="realm-tag" :style="{ color: getRealmColor(selectedCharacter.realm) }">
                {{ selectedCharacter.realm }}
              </span>
              <span class="role-tag">
                {{ getStoryRoleCN(selectedCharacter.storyRole) }}
              </span>
            </div>
          </div>
          <button class="btn-close" @click="closeModal">×</button>
        </div>
        
        <div class="modal-body">
          <!-- Loading状态 -->
          <div v-if="loading" class="loading-state">
            <div class="spinner"></div>
            <p>正在生成详情...</p>
          </div>
          
          <template v-else>
            <!-- 基础信息 -->
            <div class="section">
              <h4>📋 基础信息</h4>
              <div class="info-grid">
                <div class="info-item">
                  <label>性别</label>
                  <span>{{ selectedCharacter.gender || '未知' }}</span>
                </div>
                <div class="info-item">
                  <label>年龄</label>
                  <span>{{ selectedCharacter.age || '未知' }}</span>
                </div>
                <div class="info-item">
                  <label>境界</label>
                  <span :style="{ color: getRealmColor(selectedCharacter.realm) }">
                    {{ selectedCharacter.realm }}
                  </span>
                </div>
                <div class="info-item">
                  <label>角色</label>
                  <span>{{ getStoryRoleCN(selectedCharacter.storyRole) }}</span>
                </div>
              </div>
            </div>

            <!-- 性格特点 - 可编辑 -->
            <div class="section">
              <div class="section-header">
                <h4>🎭 性格特点</h4>
                <button 
                  v-if="!editingPersonality" 
                  class="btn-edit"
                  @click="startEditPersonality"
                >
                  ✏️ 编辑
                </button>
              </div>
              
              <!-- 编辑模式 -->
              <div v-if="editingPersonality" class="edit-mode">
                <textarea 
                  v-model="personalityInput"
                  class="edit-input"
                  placeholder="输入性格特点，用顿号、逗号或顿号分隔，如：坚毅、勇敢、善良"
                  rows="3"
                ></textarea>
                <div class="edit-actions">
                  <button 
                    class="btn btn-primary" 
                    @click="reviewPersonality"
                    :disabled="personalityReviewing || !personalityInput.trim()"
                  >
                    {{ personalityReviewing ? '审查中...' : '🔍 审查' }}
                  </button>
                  <button 
                    class="btn btn-secondary" 
                    @click="savePersonalityDirectly"
                    :disabled="!personalityInput.trim()"
                  >
                    直接保存
                  </button>
                  <button class="btn btn-cancel" @click="cancelEditPersonality">
                    取消
                  </button>
                </div>
              </div>
              
              <!-- 显示模式 -->
              <div v-else-if="selectedCharacter.personalityTraits?.length" class="traits-display">
                <span 
                  v-for="trait in selectedCharacter.personalityTraits" 
                  :key="trait" 
                  class="trait-tag large"
                >
                  {{ trait }}
                </span>
              </div>
              <p v-else class="no-data">暂无性格设定</p>
            </div>

            <!-- 传记 -->
            <div class="section">
              <div class="section-header">
                <h4>📖 传记</h4>
                <button class="btn-regenerate" @click="regenerateCharacterDetail">
                  🔄 从章节提取
                </button>
              </div>
              
              <!-- 调试信息 -->
              <div v-if="debugInfo && showDebug" class="debug-panel">
                <div class="debug-header">
                  <span>🔧 调试信息</span>
                  <button class="btn-close-debug" @click="showDebug = false">隐藏</button>
                </div>
                <pre class="debug-content">{{ debugInfo }}</pre>
              </div>
              
              <div v-if="selectedCharacter.biography" class="biography-content">
                {{ selectedCharacter.biography }}
              </div>
              <p v-else class="no-data">暂无传记内容</p>
            </div>

            <!-- 外貌特征 -->
            <div v-if="selectedCharacter.appearance" class="section">
              <h4>👁️ 外貌</h4>
              <p>{{ selectedCharacter.appearance }}</p>
            </div>

            <!-- 修行历程 -->
            <div v-if="selectedCharacter.cultivationJourney" class="section">
              <h4>🧘 修行历程</h4>
              <p>{{ selectedCharacter.cultivationJourney }}</p>
            </div>

            <!-- 人际关系 -->
            <div v-if="selectedCharacter.relationships?.length" class="section">
              <h4>🤝 人际关系</h4>
              <ul class="relationships-list">
                <li v-for="rel in selectedCharacter.relationships" :key="rel.name">
                  <strong>{{ rel.name }}</strong>
                  <span class="rel-type">({{ rel.type }})</span>
                  {{ rel.description }}
                </li>
              </ul>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- 性格审查结果弹窗 -->
    <div v-if="showReviewModal && personalityReviewResult" class="modal-overlay" @click.self="showReviewModal = false">
      <div class="modal">
        <div class="modal-header">
          <h3>⚠️ AI评估结果</h3>
          <button class="btn-close" @click="showReviewModal = false">×</button>
        </div>
        <div class="modal-body">
          <div class="review-result">
            <div class="prompt-preview">
              <label>你设定的性格：</label>
              <p>"{{ personalityInput }}"</p>
            </div>
            
            <div :class="['risk-indicator', getRiskClass(personalityReviewResult.risk)]">
              <span class="risk-label">风险等级：{{ personalityReviewResult.risk?.toUpperCase() }}</span>
            </div>
            
            <div class="reason">
              <label>评估说明：</label>
              <p>{{ personalityReviewResult.reason }}</p>
            </div>
            
            <div v-if="personalityReviewResult.suggestion" class="suggestion">
              <label>💡 建议性格：</label>
              <p>"{{ personalityReviewResult.suggestion }}"</p>
            </div>
          </div>
          
          <div class="modal-actions">
            <button v-if="personalityReviewResult.suggestion" class="btn btn-primary" @click="saveWithSuggestion">
              ✏️ 使用建议性格
            </button>
            <button class="btn btn-warning" @click="forceSavePersonality">
              ⚠️ 坚持原设定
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
.character-panel { padding: 0.5rem; }

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.panel-header h2 { color: var(--accent); }
.count { color: var(--text-muted); }

.empty-state {
  text-align: center;
  padding: 3rem;
  color: var(--text-muted);
}

.hint { font-size: 0.85rem; margin-top: 0.5rem; }

.character-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 1rem;
}

.character-card {
  padding: 1rem;
  background: var(--bg-card);
  border-radius: 0.75rem;
  cursor: pointer;
  transition: all 0.2s;
}

.character-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 15px rgba(233, 69, 96, 0.2);
}

.char-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.char-name {
  font-size: 1.1rem;
  font-weight: bold;
  color: var(--text);
}

.char-realm { font-size: 0.85rem; }

.char-meta { margin-bottom: 0.5rem; }

.char-level {
  padding: 0.15rem 0.5rem;
  border-radius: 1rem;
  font-size: 0.75rem;
  background: rgba(233, 69, 96, 0.2);
  color: var(--accent);
}

.char-level.level-主角 {
  background: linear-gradient(135deg, #facc15, #f59e0b);
  color: #1a1a1a;
}

.char-traits {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin-top: 0.5rem;
}

.trait-tag {
  padding: 0.15rem 0.4rem;
  background: var(--bg-secondary);
  border-radius: 0.5rem;
  font-size: 0.7rem;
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
  max-width: 600px;
  max-height: 85vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.modal-large { max-width: 700px; }

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 1rem 1.5rem;
  background: var(--bg-card);
  flex-shrink: 0;
}

.modal-header h3 { color: var(--accent); margin-bottom: 0.5rem; }

.header-tags {
  display: flex;
  gap: 0.5rem;
}

.realm-tag, .role-tag {
  padding: 0.2rem 0.5rem;
  background: var(--bg-secondary);
  border-radius: 0.5rem;
  font-size: 0.8rem;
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
  flex: 1;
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

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.section h4 {
  color: var(--accent);
  font-size: 1rem;
  margin: 0;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.75rem;
}

.info-item {
  padding: 0.5rem 0.75rem;
  background: var(--bg-card);
  border-radius: 0.5rem;
}

.info-item label {
  display: block;
  font-size: 0.75rem;
  color: var(--text-muted);
  margin-bottom: 0.25rem;
}

.info-item span {
  font-size: 0.95rem;
  color: var(--text);
}

/* 性格编辑 */
.btn-edit, .btn-regenerate {
  padding: 0.3rem 0.6rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  color: var(--text-muted);
  font-size: 0.8rem;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-edit:hover, .btn-regenerate:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.edit-mode {
  background: var(--bg-card);
  padding: 1rem;
  border-radius: 0.5rem;
}

.edit-input {
  width: 100%;
  padding: 0.75rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  color: var(--text);
  font-size: 0.95rem;
  resize: vertical;
}

.edit-input:focus {
  outline: none;
  border-color: var(--accent);
}

.edit-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.btn {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.2s;
}

.btn-primary {
  background: linear-gradient(135deg, #e94560, #ff6b6b);
  color: white;
}

.btn-primary:hover:not(:disabled) { transform: translateY(-2px); }
.btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-secondary {
  background: var(--bg-secondary);
  color: var(--text);
  border: 1px solid var(--border);
}

.btn-cancel {
  background: none;
  color: var(--text-muted);
}

.traits-display {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.trait-tag.large {
  padding: 0.4rem 0.8rem;
  font-size: 0.9rem;
}

.no-data {
  color: var(--text-muted);
  font-size: 0.9rem;
  font-style: italic;
}

.biography-content {
  color: var(--text);
  line-height: 1.7;
  font-size: 0.95rem;
  white-space: pre-wrap;
}

.relationships-list {
  list-style: none;
  padding: 0;
}

.relationships-list li {
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--border);
  color: var(--text);
}

.relationships-list li:last-child { border-bottom: none; }

.rel-type {
  color: var(--text-muted);
  font-size: 0.85rem;
  margin: 0 0.3rem;
}

/* 审查弹窗 */
.review-result {
  margin-bottom: 1rem;
}

.prompt-preview, .reason, .suggestion {
  margin-bottom: 1rem;
}

.prompt-preview label, .reason label, .suggestion label {
  display: block;
  color: var(--text-muted);
  font-size: 0.85rem;
  margin-bottom: 0.5rem;
}

.prompt-preview p, .reason p, .suggestion p {
  padding: 0.75rem;
  background: var(--bg-card);
  border-radius: 0.5rem;
  color: var(--text);
}

.risk-indicator {
  padding: 0.75rem;
  border-radius: 0.5rem;
  text-align: center;
  margin-bottom: 1rem;
}

.risk-low { background: rgba(74, 222, 128, 0.15); color: #4ade80; }
.risk-medium { background: rgba(250, 204, 21, 0.15); color: #facc15; }
.risk-high { background: rgba(239, 68, 68, 0.15); color: #ef4444; }

.risk-label { font-weight: bold; }

.suggestion p {
  border: 1px solid rgba(74, 222, 128, 0.3);
}

.modal-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
}

.btn-warning {
  background: rgba(250, 204, 21, 0.2);
  color: #facc15;
}

/* 调试面板 */
.debug-panel {
  background: #1a1a2e;
  border: 1px solid #e94560;
  border-radius: 0.5rem;
  margin-bottom: 1rem;
  overflow: hidden;
}

.debug-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem 0.75rem;
  background: #16213e;
  color: #4ade80;
  font-size: 0.85rem;
}

.btn-close-debug {
  background: none;
  border: none;
  color: #888;
  cursor: pointer;
  font-size: 0.8rem;
}

.btn-close-debug:hover {
  color: #fff;
}

.debug-content {
  padding: 0.75rem;
  margin: 0;
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: 0.8rem;
  color: #4ade80;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 200px;
  overflow-y: auto;
}
</style>
