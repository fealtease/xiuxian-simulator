<script setup>
import { ref, onMounted, computed } from 'vue';
import { configAPI } from '../services/api.js';

// 支持的AI提供商
const AI_PROVIDERS = [
  { 
    id: 'zhipu', 
    name: '智谱AI (GLM-4)', 
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    models: ['glm-4-flash', 'glm-4-plus', 'glm-4'],
    defaultModel: 'glm-4-flash'
  },
  { 
    id: 'deepseek', 
    name: 'DeepSeek (V4)', 
    baseUrl: 'https://api.deepseek.com/v1',
    models: ['deepseek-v4-flash', 'deepseek-v4', 'deepseek-v3'],
    defaultModel: 'deepseek-v4-flash'
  },
  { 
    id: 'openai', 
    name: 'OpenAI', 
    baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'],
    defaultModel: 'gpt-4o'
  },
  { 
    id: 'custom', 
    name: '🔧 自定义API', 
    baseUrl: '',
    models: [],
    defaultModel: '',
    isCustom: true
  }
];

//提示词预设（从后端加载）
const presets = ref({ genres: [], styles: [], elements: [] });
const presetsLoaded = ref(false);

// 加载预设
async function loadPresets() {
  if (presetsLoaded.value) return;
  try {
    const result = await configAPI.getPresets();
    if (result.success) {
      presets.value = result.presets;
      presetsLoaded.value = true;
    }
  } catch (e) {
    console.error('加载预设失败:', e);
  }
}
// 字数范围选项
const WORD_COUNT_OPTIONS = [
  { label: '短篇 (1000-2000字)', min: 1000, max: 2000 },
  { label: '中篇 (2000-4000字)', min: 2000, max: 4000 },
  { label: '长篇 (4000-6000字)', min: 4000, max: 6000 },
  { label: '超长篇 (6000-8000字)', min: 6000, max: 8000 }
];

// 本地配置
const apiConfig = ref({
  provider: 'zhipu',
  apiKey: '',
  model: 'glm-4-flash',
  baseUrl: '',
  wordCountMin: 2000,
  wordCountMax: 4000,
  genre: 'cultivation',
  style: 'webNovel',
  elements: []
});

const showSettings = ref(false);
const testing = ref(false);
const testResult = ref(null);
const configSaved = ref(false); // 配置是否已保存
const configSaveMessage = ref(''); // 配置保存状态消息
const lastSavedConfig = ref(null); // 最后保存的配置

// 加载保存的配置
function loadConfig() {
  const saved = localStorage.getItem('xiuxian_api_config');
  if (saved) {
    try {
      apiConfig.value = JSON.parse(saved);
    } catch (e) {
      console.error('加载配置失败:', e);
    }
  }
}

// 保存配置
async function saveConfig() {
  configSaveMessage.value = '正在保存...';
  
  const provider = AI_PROVIDERS.find(p => p.id === apiConfig.value.provider);
  if (provider) {
    apiConfig.value.baseUrl = provider.baseUrl;
    if (!apiConfig.value.model) {
      apiConfig.value.model = provider.defaultModel;
    }
  }
  
  // 保存到本地存储
  localStorage.setItem('xiuxian_api_config', JSON.stringify(apiConfig.value));
  
  // 发送到后端服务器，配置AI生成器
  try {
    const result = await configAPI.saveConfig({
      provider: apiConfig.value.provider,
      apiKey: apiConfig.value.apiKey,
      model: apiConfig.value.model,
      baseUrl: apiConfig.value.baseUrl,
      wordCountMin: apiConfig.value.wordCountMin,
      wordCountMax: apiConfig.value.wordCountMax,
      genre: apiConfig.value.genre,
      style: apiConfig.value.style,
      elements: apiConfig.value.elements
    });
    
    if (result.success) {
      configSaveMessage.value = '✅ 后端配置成功！';
      configSaved.value = true;
      lastSavedConfig.value = { ...apiConfig.value };
    } else {
      configSaveMessage.value = '❌ 保存失败: ' + (result.message || '未知错误');
      configSaved.value = false;
    }
  } catch (e) {
    configSaveMessage.value = '❌ 后端保存失败: ' + e.message;
    configSaved.value = false;
  }
  
  testResult.value = null;
}

// 选择提供商
function selectProvider(providerId) {
  apiConfig.value.provider = providerId;
  const provider = AI_PROVIDERS.find(p => p.id === providerId);
  if (provider) {
    apiConfig.value.baseUrl = provider.baseUrl;
    apiConfig.value.model = provider.defaultModel;
  }
}

// 测试API连接
async function testAPI() {
  if (!apiConfig.value.apiKey) {
    testResult.value = { success: false, message: '请输入API密钥' };
    return;
  }

  testing.value = true;
  testResult.value = null;

  try {
    const provider = AI_PROVIDERS.find(p => p.id === apiConfig.value.provider);
    const response = await fetch(`${apiConfig.value.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiConfig.value.apiKey}`
      },
      body: JSON.stringify({
        model: apiConfig.value.model,
        messages: [{ role: 'user', content: 'Hi' }],
        max_tokens: 10
      })
    });

    if (response.ok) {
      testResult.value = { success: true, message: '连接成功！API配置正确。' };
    } else {
      const error = await response.json().catch(() => ({}));
      testResult.value = { 
        success: false, 
        message: `连接失败: ${error.error?.message || response.statusText}` 
      };
    }
  } catch (e) {
    testResult.value = { success: false, message: `连接失败: ${e.message}` };
  } finally {
    testing.value = false;
  }
}

// 当前选中的提供商
const selectedProvider = computed(() => 
  AI_PROVIDERS.find(p => p.id === apiConfig.value.provider)
);

onMounted(() => { loadConfig(); loadPresets(); });
</script>

<template>
  <div class="api-settings">
    <div class="panel-header">
      <h2>🔧 API设置</h2>
      <button class="btn-toggle" @click="showSettings = !showSettings">
        {{ showSettings ? '收起' : '展开' }}
      </button>
    </div>

    <!-- 简洁显示当前配置 -->
    <div v-if="!showSettings" class="compact-view">
      <div class="current-config">
        <span class="config-label">当前配置：</span>
        <span class="config-provider">{{ selectedProvider?.name }}</span>
        <span class="config-model">- {{ apiConfig.model }}</span>
      </div>
      <div v-if="!apiConfig.apiKey" class="no-key-warning">
        ⚠️ 未配置API密钥
      </div>
      <div class="config-url">
        API地址: {{ apiConfig.baseUrl }}
      </div>
    </div>
    
    <!-- 状态消息（无论展开还是收起都显示） -->
    <div v-if="configSaveMessage" :class="configSaved ? 'config-saved' : 'config-error'" style="margin-top: 0.5rem; padding: 0.75rem; border-radius: 0.5rem; text-align: center;">
      {{ configSaveMessage }}
    </div>

    <!-- 展开设置 -->
    <div v-if="showSettings" class="settings-form">
      <!-- 提供商选择 -->
      <div class="form-section">
        <label>选择AI提供商</label>
        <div class="provider-list">
          <div 
            v-for="provider in AI_PROVIDERS" 
            :key="provider.id"
            :class="['provider-card', { selected: apiConfig.provider === provider.id }]"
            @click="selectProvider(provider.id)"
          >
            <span class="provider-name">{{ provider.name }}</span>
          </div>
        </div>
      </div>

      <!-- 自定义API配置（当选择自定义时显示） -->
      <div v-if="apiConfig.provider === 'custom'" class="form-section custom-config">
        <div class="custom-info">
          <p>💡 自定义API允许您接入任何兼容 OpenAI API 格式的 AI 服务商</p>
        </div>
        <label for="customBaseUrl">API 地址（Base URL）</label>
        <input 
          id="customBaseUrl"
          v-model="apiConfig.baseUrl"
          type="text"
          class="input-field"
          placeholder="例如: https://api.example.com/v1"
          @blur="saveConfig"
        />
        <label for="customModel" style="margin-top: 1rem;">模型名称</label>
        <input 
          id="customModel"
          v-model="apiConfig.model"
          type="text"
          class="input-field"
          placeholder="例如: gpt-4o-mini"
          @blur="saveConfig"
        />
        <p class="hint">请确保您的API服务兼容 OpenAI Chat Completions API 格式</p>
      </div>

      <!-- API密钥 -->
      <div class="form-section">
        <label for="apiKey">API密钥</label>
        <input 
          id="apiKey"
          v-model="apiConfig.apiKey"
          type="password"
          class="input-field"
          placeholder="输入你的API密钥"
          @blur="saveConfig"
        />
        <p class="hint">
          {{ apiConfig.provider === 'zhipu' 
            ? '获取地址: bigmodel.cn' 
            : apiConfig.provider === 'deepseek'
            ? '获取地址: platform.deepseek.com'
            : '获取地址: platform.openai.com' 
          }}
        </p>
      </div>

      <!-- 模型选择（非自定义提供商） -->
      <div v-if="apiConfig.provider !== 'custom'" class="form-section">
        <label for="model">模型</label>
        <select 
          id="model"
          v-model="apiConfig.model"
          class="input-field"
          @change="saveConfig"
        >
          <option 
            v-for="model in selectedProvider?.models" 
            :key="model" 
            :value="model"
          >
            {{ model }}
          </option>
        </select>
      </div>

      <!-- 字数范围 -->
      <div class="form-section">
        <label>每章字数范围</label>
        <div class="word-count-options">
          <div 
            v-for="option in WORD_COUNT_OPTIONS" 
            :key="option.label"
            :class="['word-count-card', { 
              selected: apiConfig.wordCountMin === option.min && apiConfig.wordCountMax === option.max 
            }]"
            @click="() => { apiConfig.wordCountMin = option.min; apiConfig.wordCountMax = option.max; saveConfig(); }"
          >
            <span class="word-count-label">{{ option.label }}</span>
          </div>
        </div>
      </div>

            <!-- 题材预设 -->
      <div class="form-section">
        <label>小说题材</label>
        <div class="preset-list">
          <div
            v-for="genre in presets.genres" 
            :key="genre.id"
            :class="['preset-card', { selected: apiConfig.genre === genre.id }]"
            @click="() => { apiConfig.genre = genre.id; saveConfig(); }"
            :title="genre.description"
          >
            <span class="preset-name">{{ genre.name }}</span>
          </div>
        </div>
      </div>

      <!-- 叙事风格 -->
      <div class="form-section">
        <label>叙事风格</label>
        <div class="preset-list">
          <div 
            v-for="style in presets.styles" 
            :key="style.id"
            :class="['preset-card style-card', { selected: apiConfig.style === style.id }]"
            @click="() => { apiConfig.style = style.id; saveConfig(); }"
            :title="style.description"
          >
            <span class="preset-name">{{ style.name }}</span>
          </div>
        </div>
      </div>

      <!-- 故事元素 -->
      <div class="form-section">
        <label>故事元素（可多选）</label>
        <div class="preset-list">
          <div 
            v-for="element in presets.elements" 
            :key="element.id"
            :class="['preset-card element-card', { selected: apiConfig.elements.includes(element.id) }]"
            @click="() => { const idx = apiConfig.elements.indexOf(element.id); if(idx >= 0) { apiConfig.elements.splice(idx, 1); } else { apiConfig.elements.push(element.id); } saveConfig(); }"
            :title="element.description"
          >
            <span class="preset-name">{{ element.name }}</span>
          </div>
        </div>
      </div>
<!-- API地址 -->
      <div class="form-section">
        <label for="baseUrl">API地址</label>
        <input 
          id="baseUrl"
          v-model="apiConfig.baseUrl"
          type="text"
          class="input-field"
          placeholder="API地址（自动填充，可自定义）"
          @blur="saveConfig"
        />
      </div>

      <!-- 测试按钮 -->
      <div class="form-section">
        <button 
          class="btn btn-test" 
          @click="testAPI"
          :disabled="testing || !apiConfig.apiKey"
        >
          {{ testing ? '测试中...' : '🧪 测试连接' }}
        </button>
        
        <div v-if="testResult" :class="['test-result', testResult.success ? 'success' : 'error']">
          {{ testResult.message }}
        </div>
      </div>

      <!-- 保存按钮 -->
      <div class="form-section">
        <button class="btn btn-save" @click="saveConfig">
          💾 保存配置
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.api-settings {
  padding: 0.5rem;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.panel-header h2 { color: var(--accent); }

.btn-toggle {
  padding: 0.4rem 0.8rem;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 0.3rem;
  color: var(--text);
  cursor: pointer;
  font-size: 0.85rem;
}

.btn-toggle:hover { border-color: var(--accent); }

/* 简洁视图 */
.compact-view {
  padding: 1rem;
  background: var(--bg-card);
  border-radius: 0.5rem;
}

.current-config {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.config-label { color: var(--text-muted); }
.config-provider { color: var(--text); font-weight: bold; }
.config-model { color: var(--text-muted); }

.no-key-warning {
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: rgba(250, 204, 21, 0.1);
  border-radius: 0.3rem;
  color: #facc15;
  font-size: 0.85rem;
}

.config-saved {
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: rgba(74, 222, 128, 0.1);
  border-radius: 0.3rem;
  color: #4ade80;
  font-size: 0.85rem;
}

.config-error {
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: rgba(239, 68, 68, 0.1);
  border-radius: 0.3rem;
  color: #ef4444;
  font-size: 0.85rem;
}

.config-url {
  margin-top: 0.3rem;
  font-size: 0.75rem;
  color: var(--text-muted);
  word-break: break-all;
}

/* 设置表单 */
.settings-form {
  padding: 1.5rem;
  background: var(--bg-card);
  border-radius: 0.75rem;
}

.form-section {
  margin-bottom: 1.5rem;
}

.form-section label {
  display: block;
  color: var(--text);
  font-weight: 500;
  margin-bottom: 0.5rem;
}

.provider-list {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.provider-card {
  padding: 1rem 1.5rem;
  background: var(--bg-secondary);
  border: 2px solid var(--border);
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
  min-width: 150px;
  text-align: center;
}

.provider-card:hover { border-color: var(--accent); }

.provider-card.selected {
  border-color: var(--accent);
  background: rgba(233, 69, 96, 0.1);
}

.provider-name { color: var(--text); font-weight: 500; }

.word-count-options {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.75rem;
}

.word-count-card {
  padding: 0.75rem 1rem;
  background: var(--bg-secondary);
  border: 2px solid var(--border);
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
  text-align: center;
}

.word-count-card:hover { border-color: var(--accent); }

.word-count-card.selected {
  border-color: var(--accent);
  background: rgba(233, 69, 96, 0.1);
}

/* 预设卡片样式 */
.preset-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.preset-card {
  padding: 0.5rem 1rem;
  background: var(--bg-secondary);
  border: 2px solid var(--border);
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
  text-align: center;
  font-size: 0.85rem;
}

.preset-card:hover { border-color: var(--accent); }

.preset-card.selected {
  border-color: var(--accent);
  background: rgba(233, 69, 96, 0.15);
}

.preset-name {
  color: var(--text);
}

.style-card {
  font-size: 0.8rem;
}

.element-card {
  font-size: 0.8rem;
}
.word-count-label { 
  color: var(--text); 
  font-size: 0.9rem;
}

/* 自定义API配置样式 */
.custom-config {
  padding: 1rem;
  background: rgba(233, 69, 96, 0.05);
  border: 1px solid rgba(233, 69, 96, 0.2);
  border-radius: 0.5rem;
}

.custom-info {
  margin-bottom: 1rem;
  padding: 0.75rem;
  background: rgba(74, 222, 128, 0.1);
  border-radius: 0.5rem;
}

.custom-info p {
  color: #4ade80;
  font-size: 0.85rem;
  margin: 0;
}

.input-field {
  width: 100%;
  padding: 0.75rem 1rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  color: var(--text);
  font-size: 1rem;
}

.input-field:focus {
  outline: none;
  border-color: var(--accent);
}

.hint {
  margin-top: 0.5rem;
  color: var(--text-muted);
  font-size: 0.8rem;
}

.btn {
  padding: 0.6rem 1.2rem;
  border: none;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.95rem;
  transition: all 0.2s;
}

.btn-test {
  background: var(--bg-secondary);
  color: var(--text);
  border: 1px solid var(--border);
}

.btn-test:hover:not(:disabled) { border-color: var(--accent); }
.btn-test:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-save {
  background: linear-gradient(135deg, #e94560, #ff6b6b);
  color: white;
  width: 100%;
}

.btn-save:hover { transform: translateY(-2px); }

.test-result {
  margin-top: 0.75rem;
  padding: 0.75rem;
  border-radius: 0.5rem;
  font-size: 0.9rem;
}

.test-result.success {
  background: rgba(74, 222, 128, 0.1);
  border: 1px solid rgba(74, 222, 128, 0.3);
  color: #4ade80;
}

.test-result.error {
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  color: #ef4444;
}</style>