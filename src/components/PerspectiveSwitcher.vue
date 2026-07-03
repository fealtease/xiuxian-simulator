<script setup>
import { ref, onMounted } from 'vue';
import { novelAPI } from '../services/api.js';

const props = defineProps({
  current: String
});

const emit = defineEmits(['change']);

const characters = ref([]);
const pendingSuggestions = ref([]);
const selectedCharId = ref(null);
const showModal = ref(false);

// 加载视角信息
async function loadPerspective() {
  try {
    const res = await novelAPI.getPerspective();
    if (res.success) {
      characters.value = res.availablePerspectives || [];
      pendingSuggestions.value = res.pendingSuggestions || [];
      if (props.current) {
        const char = characters.value.find(c => c.name === props.current);
        if (char) selectedCharId.value = char.id;
      }
    }
  } catch (e) {
    console.error('加载视角失败:', e);
  }
}

// 切换视角
async function switchPerspective() {
  if (!selectedCharId.value) return;
  
  try {
    await novelAPI.setPerspective(selectedCharId.value);
    showModal.value = false;
    emit('change');
    await loadPerspective();
  } catch (e) {
    console.error('切换失败:', e);
  }
}

// 采纳AI建议
function applySuggestion(char) {
  const character = characters.value.find(c => c.name === char.character);
  if (character) {
    selectedCharId.value = character.id;
    switchPerspective();
  }
}

onMounted(loadPerspective);
</script>

<template>
  <div class="perspective-switcher">
    <div class="current-perspective" @click="showModal = true">
      <span class="label">👁️ 主视角</span>
      <span class="value">{{ current || '无' }}</span>
      <span class="hint">▼</span>
    </div>

    <!-- AI建议提示 -->
    <div v-if="pendingSuggestions.length > 0" class="ai-suggestion">
      <span class="suggestion-icon">💡</span>
      <span class="suggestion-text">AI建议: 
        <template v-for="(s, i) in pendingSuggestions[0]?.suggestions" :key="s.character">
          <button class="suggestion-btn" @click.stop="applySuggestion(s)">
            {{ s.character }}
          </button>
          <span v-if="i < pendingSuggestions[0].suggestions.length - 1">, </span>
        </template>
      </span>
    </div>

    <!-- 切换弹窗 -->
    <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
      <div class="modal">
        <div class="modal-header">
          <h3>🔄 切换主视角</h3>
          <button class="btn-close" @click="showModal = false">×</button>
        </div>
        <div class="modal-body">
          <!-- AI建议 -->
          <div v-if="pendingSuggestions.length > 0" class="suggestions-section">
            <h4>💡 AI建议</h4>
            <div class="suggestion-list">
              <div 
                v-for="s in pendingSuggestions[0]?.suggestions" 
                :key="s.character"
                class="suggestion-item"
              >
                <span class="char-name">{{ s.character }}</span>
                <span class="char-reason">{{ s.reason }}</span>
                <button class="btn-apply" @click="applySuggestion(s)">采纳</button>
              </div>
            </div>
          </div>

          <!-- 所有人物 -->
          <div class="all-characters">
            <h4>所有登场人物</h4>
            <div class="character-grid">
              <button 
                v-for="char in characters" 
                :key="char.id"
                :class="['char-btn', { selected: selectedCharId === char.id }]"
                @click="selectedCharId = char.id"
              >
                {{ char.name }}
              </button>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showModal = false">取消</button>
          <button class="btn btn-primary" @click="switchPerspective" :disabled="!selectedCharId">
            确认切换
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.perspective-switcher { position: relative; }

.current-perspective {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: var(--bg-card);
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
}

.current-perspective:hover {
  background: rgba(233, 69, 96, 0.1);
}

.label {
  color: var(--text-muted);
  font-size: 0.85rem;
}

.value {
  color: var(--text);
  font-weight: bold;
}

.hint {
  color: var(--text-muted);
  font-size: 0.75rem;
}

.ai-suggestion {
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 0.5rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: rgba(74, 222, 128, 0.1);
  border: 1px solid rgba(74, 222, 128, 0.3);
  border-radius: 0.5rem;
  font-size: 0.85rem;
  z-index: 10;
}

.suggestion-icon { font-size: 1rem; }

.suggestion-text { color: var(--text-muted); }

.suggestion-btn {
  background: none;
  border: none;
  color: #4ade80;
  cursor: pointer;
  font-size: inherit;
  text-decoration: underline;
}

.suggestion-btn:hover { color: var(--accent); }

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
  max-width: 450px;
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

.modal-body { padding: 1.5rem; max-height: 60vh; overflow-y: auto; }

.suggestions-section {
  margin-bottom: 1.5rem;
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--border);
}

.suggestions-section h4 {
  color: #4ade80;
  margin-bottom: 0.75rem;
  font-size: 0.9rem;
}

.suggestion-list { display: flex; flex-direction: column; gap: 0.5rem; }

.suggestion-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: rgba(74, 222, 128, 0.1);
  border-radius: 0.5rem;
}

.char-name {
  color: var(--text);
  font-weight: bold;
}

.char-reason {
  flex: 1;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.btn-apply {
  padding: 0.3rem 0.6rem;
  background: #4ade80;
  border: none;
  border-radius: 0.3rem;
  color: var(--bg-primary);
  font-size: 0.8rem;
  cursor: pointer;
}

.btn-apply:hover { background: #22c55e; }

.all-characters h4 {
  color: var(--text-muted);
  margin-bottom: 0.75rem;
  font-size: 0.9rem;
}

.character-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.char-btn {
  padding: 0.4rem 0.8rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 1rem;
  color: var(--text);
  cursor: pointer;
  transition: all 0.2s;
}

.char-btn:hover { border-color: var(--accent); }

.char-btn.selected {
  background: var(--accent);
  border-color: var(--accent);
  color: white;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 1rem 1.5rem;
  background: var(--bg-card);
}

.btn {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.9rem;
}

.btn-primary {
  background: var(--accent);
  color: white;
}

.btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-secondary {
  background: var(--bg-secondary);
  color: var(--text);
}</style>