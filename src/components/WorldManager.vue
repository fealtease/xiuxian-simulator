<script setup>
import { ref, computed, onMounted } from 'vue';
import { novelAPI, worldAPI, worldManageAPI, configAPI, sourceNovelAPI } from '../services/api.js';

const emit = defineEmits(['refresh', 'worldChanged']);

// 状态
const showNewWorldModal = ref(false);
const showSaveModal = ref(false);
const showLoadModal = ref(false);
const saving = ref(false);
const loading = ref(false);
const isPaused = ref(false);
let abortController = null;

// 提示词预设
const presets = ref({ genres: [], styles: [], elements: [] });
const presetsLoaded = ref(false);

async function loadPresets() {
  try {
    const result = await configAPI.getPresets();
    if (result.success && result.presets) {
      presets.value = result.presets;
      presetsLoaded.value = true;
    }
  } catch (e) {
    console.error('加载预设失败:', e);
    // 如果加载失败，使用默认预设
    presets.value = {
      genres: [
        { id: 'cultivation', name: '修仙/玄幻', description: '修真文明、修炼境界、门派争斗' },
        { id: 'urban', name: '都市/现代', description: '现代都市生活、商业竞争、情感纠葛' },
        { id: 'scifi', name: '科幻/未来', description: '星际探索、科技文明、未来世界' },
        { id: 'fantasy', name: '奇幻/西幻', description: '魔法世界、种族纷争、史诗传奇' },
        { id: 'historical', name: '古言/历史', description: '历史朝代、宫廷争斗、江湖恩怨' },
        { id: 'apocalypse', name: '末世/灾难', description: '世界末日、生存挣扎、人性考验' }
      ],
      styles: [
        { id: 'webNovel', name: '网文风', description: '节奏快、爽点多、情节紧凑' },
        { id: 'classical', name: '古典风', description: '文笔优美、意境深远、情感细腻' },
        { id: 'literary', name: '文学风', description: '深度刻画、主题深刻、艺术性强' },
        { id: 'lighthearted', name: '轻松风', description: '幽默风趣、轻松愉快、适合休闲' },
        { id: 'dark', name: '暗黑风', description: '压抑沉重、揭示人性、考验心理' }
      ],
      elements: [
        { id: 'combat', name: '战斗', description: '修炼战斗、门派争斗、热血对决' },
        { id: 'romance', name: '爱情', description: '情感纠葛、爱恨情仇、相濡以沫' },
        { id: 'strategy', name: '谋略', description: '智谋博弈、权谋斗争、深思熟虑' },
        { id: 'adventure', name: '冒险', description: '探索秘境、奇遇连连、惊险刺激' },
        { id: 'growth', name: '成长', description: '主角成长、实力提升、突破境界' },
        { id: 'mystery', name: '悬疑', description: '谜团解开、真相揭示、引人入胜' }
      ]
    };
    presetsLoaded.value = true;
  }
}

// 新建世界表单
const newWorldForm = ref({
  name: '',
  initialPlot: '',
  perspective: '',
  genre: 'cultivation',
  style: 'webNovel',
  elements: [],
  customGenre: '',    // 自定义题材
  customStyle: '',    // 自定义风格
  customElements: '',  // 自定义元素
  // ★ L3 源小说参考（基于现有小说创作场景）
  sourceNovel: {
    enabled: false,
    title: '',
    protagonist: '',
    powerSystem: '',
    worldSetting: '',
    usage: [],
    notes: ''
  }
});

// 源小说借用方式选项
const usageOptions = [
  { id: 'worldview', name: '借用世界观' },
  { id: 'characters', name: '借用人物' },
  { id: 'storyline', name: '借用故事线' },
  { id: 'style', name: '参考文风' }
];

// ★ L3 TXT 提取状态
const extracting = ref(false);
const extractProgress = ref(0);     // 0-100
const extractStage = ref('');       // splitting / extracting / merging / done
const extractMessage = ref('');
const extractError = ref('');
const extractMeta = ref(null);      // 提取完成后的元数据
const chapterIndex = ref([]);       // 提取后的章节索引
const fileInputRef = ref(null);

// 处理 TXT 文件选择
async function handleTXTFileSelect(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  // 校验
  if (!file.name.toLowerCase().endsWith('.txt')) {
    alert('请选择 .txt 文件');
    return;
  }
  if (file.size > 50 * 1024 * 1024) {
    alert('文件过大（>50MB），请截取关键章节或压缩后上传');
    return;
  }
  if (file.size < 1000) {
    alert('文件过小（<1KB），请确认是完整的小说原文');
    return;
  }

  // 重置
  extracting.value = true;
  extractProgress.value = 0;
  extractStage.value = 'reading';
  extractMessage.value = '正在读取文件...';
  extractError.value = '';
  extractMeta.value = null;
  chapterIndex.value = [];

  try {
    // 读取文件内容
    const text = await file.text();
    if (text.length < 500) {
      throw new Error('文件内容过少（<500字），请提供完整的小说章节内容');
    }

    // 启用源小说模式
    newWorldForm.value.sourceNovel.enabled = true;

    // 调用提取 API
    const result = await sourceNovelAPI.extract(text, {
      onProgress: (p) => {
        extractProgress.value = p.percent || 0;
        extractStage.value = p.stage || '';
        extractMessage.value = p.message || '';
      }
    });

    // 自动填充表单
    if (result.extracted) {
      const ext = result.extracted;
      if (ext.title) newWorldForm.value.sourceNovel.title = ext.title;
      if (ext.protagonist) newWorldForm.value.sourceNovel.protagonist = ext.protagonist;
      if (ext.powerSystem) newWorldForm.value.sourceNovel.powerSystem = ext.powerSystem;
      if (ext.worldSetting) newWorldForm.value.sourceNovel.worldSetting = ext.worldSetting;
      // 智能生成补充说明
      let notes = '';
      if (ext.plotOutline) notes += `【剧情大纲】${ext.plotOutline}\n`;
      if (ext.mainCharacters && ext.mainCharacters.length > 0) {
        const chars = ext.mainCharacters.slice(0, 5)
          .map(c => typeof c === 'string' ? c : `${c.name}（${c.role || ''}）：${c.desc || ''}`)
          .join('\n');
        notes += `【主要人物】\n${chars}\n`;
      }
      if (ext.uniqueFeatures && ext.uniqueFeatures.length > 0) {
        notes += `【独特设定】\n${ext.uniqueFeatures.join('\n')}\n`;
      }
      newWorldForm.value.sourceNovel.notes = notes.trim();
    }

    // 保存章节索引（供后续创作参考）
    chapterIndex.value = result.chapterIndex || [];
    extractMeta.value = result.meta;

    extractProgress.value = 100;
    extractMessage.value = `✅ 提取完成！识别 ${result.meta?.totalChapters || 0} 章，成功 ${result.meta?.successfulChapters || 0} 章`;
  } catch (e) {
    console.error('[TXT提取] 失败:', e);
    extractError.value = e.message || '提取失败';
    extractMessage.value = '❌ ' + extractError.value;
  } finally {
    extracting.value = false;
    // 清空 input 以便重新选择同一文件
    if (fileInputRef.value) fileInputRef.value.value = '';
  }
}

// 触发文件选择
function triggerFileSelect() {
  if (extracting.value) return;
  fileInputRef.value?.click();
}

// 切换源小说借用方式
function toggleSourceNovelUsage(usageId) {
  const usage = newWorldForm.value.sourceNovel.usage;
  const idx = usage.indexOf(usageId);
  if (idx >= 0) {
    usage.splice(idx, 1);
  } else {
    usage.push(usageId);
  }
}

// 保存世界表单
const saveForm = ref({
  name: '',
  description: ''
});

// 已保存世界列表
const savedWorlds = ref([]);
const worldMetadata = ref(null);

// 当前世界信息
const currentWorldName = computed(() => worldMetadata.value?.name || '修真世界');
const hasContent = computed(() => (worldMetadata.value?.metadata?.totalChapters || 0) > 0);

// 加载世界元数据
async function loadMetadata() {
  try {
    const res = await worldAPI.getState();
    if (res.success) {
      worldMetadata.value = res.worldState;
    }
  } catch (e) {
    console.error('加载元数据失败:', e);
  }
}

// 加载已保存世界列表
async function loadSavedWorlds() {
  try {
    const res = await worldManageAPI.getSaves();
    if (res.success) {
      savedWorlds.value = res.saves;
    }
  } catch (e) {
    const worlds = localStorage.getItem('xiuxian_saved_worlds');
    savedWorlds.value = worlds ? JSON.parse(worlds) : [];
  }
}

// 创建新世界
async function createNewWorld() {
  if (loading.value && !isPaused.value) {
    pauseCreation();
    return;
  }
  
  if (isPaused.value) {
    resumeCreation();
    return;
  }

  if (!newWorldForm.value.name.trim()) {
    alert('请输入世界名称');
    return;
  }

  loading.value = true;
  isPaused.value = false;
  abortController = new AbortController();
  
  try {
    // 处理自定义选项
    const genre = newWorldForm.value.genre === 'custom' ? newWorldForm.value.customGenre : newWorldForm.value.genre;
    const style = newWorldForm.value.style === 'custom' ? newWorldForm.value.customStyle : newWorldForm.value.style;
    const elements = newWorldForm.value.elements.includes('custom') 
      ? [...newWorldForm.value.elements.filter(e => e !== 'custom'), newWorldForm.value.customElements]
      : newWorldForm.value.elements;
    
    // ★ L3 提取源小说（如启用）
    const sourceNovel = newWorldForm.value.sourceNovel.enabled && newWorldForm.value.sourceNovel.title
      ? { ...newWorldForm.value.sourceNovel }
      : null;
    
    await worldManageAPI.createWorld(newWorldForm.value.name, newWorldForm.value.initialPlot, {
      genre: genre,
      style: style,
      elements: elements,
      protagonist: newWorldForm.value.protagonist,
      customGenre: newWorldForm.value.genre === 'custom' ? newWorldForm.value.customGenre : null,
      customStyle: newWorldForm.value.style === 'custom' ? newWorldForm.value.customStyle : null,
      customElements: newWorldForm.value.elements.includes('custom') ? newWorldForm.value.customElements : null,
      sourceNovel: sourceNovel
    });
    
    const res = await novelAPI.generateChapter('opening', {
      initialPlot: newWorldForm.value.initialPlot || '天地初开，修仙文明萌芽的时代',
      worldName: newWorldForm.value.name,
      protagonist: newWorldForm.value.protagonist,
      customGenre: newWorldForm.value.genre === 'custom' ? newWorldForm.value.customGenre : null,
      customStyle: newWorldForm.value.style === 'custom' ? newWorldForm.value.customStyle : null,
      customElements: newWorldForm.value.elements.includes('custom') ? newWorldForm.value.customElements : null,
      sourceNovel: sourceNovel
    });

    if (res.success) {
      emit('worldChanged', { name: newWorldForm.value.name, id: res.chapter.id });
      showNewWorldModal.value = false;
      newWorldForm.value = {
        name: '', initialPlot: '', protagonist: '', genre: 'cultivation', style: 'webNovel', elements: [],
        customGenre: '', customStyle: '', customElements: '',
        sourceNovel: { enabled: false, title: '', protagonist: '', powerSystem: '', worldSetting: '', usage: [], notes: '' }
      };
      emit('refresh');
      await loadMetadata();
    } else {
      alert('创建失败: ' + (res.error || '未知错误'));
    }
  } catch (e) {
    if (e.name !== 'AbortError') {
      console.error('创建世界失败:', e);
      alert('创建失败: ' + e.message);
    }
  } finally {
    loading.value = false;
    isPaused.value = false;
    abortController = null;
  }
}

function pauseCreation() {
  isPaused.value = true;
  if (abortController) abortController.abort();
}

function resumeCreation() {
  isPaused.value = false;
  createNewWorld();
}

function stopCreation() {
  isPaused.value = false;
  if (abortController) abortController.abort();
  loading.value = false;
  abortController = null;
}

async function saveCurrentWorld() {
  if (!saveForm.value.name.trim()) {
    alert('请输入存档名称');
    return;
  }

  saving.value = true;
  
  try {
    const fullData = await worldAPI.getAllData();
    if (!fullData.success) throw new Error('获取数据失败');
    
    const saveData = {
      id: 'save_' + Date.now(),
      name: saveForm.value.name,
      description: saveForm.value.description,
      savedAt: new Date().toISOString(),
      worldState: fullData.data
    };
    
    const res = await worldManageAPI.saveWorld(saveData.id, saveForm.value.name, saveForm.value.description);
    if (res.success) saveData.id = res.saveId;

    const worlds = JSON.parse(localStorage.getItem('xiuxian_saved_worlds') || '[]');
    worlds.unshift({
      id: saveData.id,
      name: saveData.name,
      description: saveData.description,
      savedAt: saveData.savedAt,
      chapters: saveData.worldState.metadata?.totalChapters || 0,
      words: saveData.worldState.metadata?.totalWords || 0
    });
    localStorage.setItem('xiuxian_saved_worlds', JSON.stringify(worlds));
    localStorage.setItem('xiuxian_save_' + saveData.id, JSON.stringify(saveData));
    
    showSaveModal.value = false;
    saveForm.value = { name: '', description: '' };
    await loadSavedWorlds();
    alert('保存成功！');
  } catch (e) {
    console.error('保存失败:', e);
    alert('保存失败: ' + e.message);
  } finally {
    saving.value = false;
  }
}

async function loadWorld(saveId) {
  loading.value = true;
  
  try {
    let success = false;
    try {
      const res = await worldManageAPI.loadWorld(saveId);
      if (res.success) success = true;
    } catch (e) {}
    
    if (!success) {
      const saveDataStr = localStorage.getItem('xiuxian_save_' + saveId);
      if (saveDataStr) {
        const saveData = JSON.parse(saveDataStr);
        try {
          await worldManageAPI.createWorld(saveData.worldState.name);
          success = true;
        } catch (e) {}
      }
    }
    
    showLoadModal.value = false;
    await loadMetadata();
    emit('refresh');
    alert('世界加载成功！');
  } catch (e) {
    console.error('加载失败:', e);
    alert('加载失败: ' + e.message);
  } finally {
    loading.value = false;
  }
}

async function deleteWorld(saveId) {
  if (!confirm('确定要删除这个存档吗？')) return;
  
  const worlds = JSON.parse(localStorage.getItem('xiuxian_saved_worlds') || '[]');
  const filtered = worlds.filter(w => w.id !== saveId);
  localStorage.setItem('xiuxian_saved_worlds', JSON.stringify(filtered));
  localStorage.removeItem('xiuxian_save_' + saveId);
  savedWorlds.value = filtered;
}

function formatDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString('zh-CN');
}

// 打开新建世界弹窗时确保预设已加载
async function openNewWorldModal() {
  await loadPresets();
  showNewWorldModal.value = true;
}

onMounted(() => {
  loadMetadata();
  loadSavedWorlds();
  loadPresets();
});
</script>

<template>
  <div class="world-manager">
    <div class="panel-header">
      <h2>🌍 世界管理</h2>
    </div>

    <div class="action-buttons">
      <button class="btn btn-primary" @click="openNewWorldModal">🆕 新建世界</button>
      <button class="btn btn-secondary" @click="showSaveModal = true" :disabled="!hasContent">💾 保存世界</button>
      <button class="btn btn-secondary" @click="showLoadModal = true">📂 读取存档</button>
    </div>

    <div class="current-world">
      <h3>当前世界</h3>
      <div class="world-info">
        <div class="info-row"><span class="label">名称</span><span class="value">{{ currentWorldName }}</span></div>
        <div class="info-row"><span class="label">章节</span><span class="value">{{ worldMetadata?.metadata?.totalChapters || 0 }}章</span></div>
        <div class="info-row"><span class="label">字数</span><span class="value">{{ worldMetadata?.metadata?.totalWords || 0 }}字</span></div>
        <div class="info-row"><span class="label">当前年份</span><span class="value">第{{ worldMetadata?.currentYear || 1 }}年</span></div>
      </div>
    </div>

    <!-- 新建世界弹窗 -->
    <div v-if="showNewWorldModal" class="modal-overlay" @click.self="showNewWorldModal = false">
      <div class="modal modal-large">
        <div class="modal-header">
          <h3>🆕 创建新世界</h3>
          <button class="btn-close" @click="showNewWorldModal = false">×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>世界名称 *</label>
            <input v-model="newWorldForm.name" type="text" class="input-field" placeholder="如：九州修真记、仙途缥缈录..." />
          </div>
          
          <!-- 小说题材 -->
          <div class="form-group">
            <label>小说题材</label>
            <div class="preset-grid">
              <div v-for="genre in presets.genres" :key="genre.id" :class="['preset-item', { selected: newWorldForm.genre === genre.id }]" @click="newWorldForm.genre = genre.id; newWorldForm.customGenre = ''" :title="genre.description">
                <span class="preset-name">{{ genre.name }}</span>
              </div>
              <div :class="['preset-item', { selected: newWorldForm.genre === 'custom' }]" @click="newWorldForm.genre = 'custom'" title="自定义题材">
                <span class="preset-name">✨ 自定义</span>
              </div>
            </div>
            <div v-if="newWorldForm.genre === 'custom'" class="custom-input-wrapper">
              <input v-model="newWorldForm.customGenre" type="text" class="input-field custom-input" placeholder="请输入自定义题材，如：星际修仙、赛博朋克..." />
            </div>
          </div>

          <!-- 叙事风格 -->
          <div class="form-group">
            <label>叙事风格</label>
            <div class="preset-grid">
              <div v-for="style in presets.styles" :key="style.id" :class="['preset-item', { selected: newWorldForm.style === style.id }]" @click="newWorldForm.style = style.id; newWorldForm.customStyle = ''" :title="style.description">
                <span class="preset-name">{{ style.name }}</span>
              </div>
              <div :class="['preset-item', { selected: newWorldForm.style === 'custom' }]" @click="newWorldForm.style = 'custom'" title="自定义风格">
                <span class="preset-name">✨ 自定义</span>
              </div>
            </div>
            <div v-if="newWorldForm.style === 'custom'" class="custom-input-wrapper">
              <input v-model="newWorldForm.customStyle" type="text" class="input-field custom-input" placeholder="请输入自定义风格，如：轻松幽默、暗黑残酷..." />
            </div>
          </div>

          <!-- 故事元素（可多选） -->
          <div class="form-group">
            <label>故事元素（可多选）</label>
            <div class="preset-grid">
              <div v-for="element in presets.elements" :key="element.id" :class="['preset-item', { selected: newWorldForm.elements.includes(element.id) }]" @click="() => { const idx = newWorldForm.elements.indexOf(element.id); if(idx >= 0) { newWorldForm.elements.splice(idx, 1); } else { newWorldForm.elements.push(element.id); } }" :title="element.description">
                <span class="preset-name">{{ element.name }}</span>
              </div>
              <div :class="['preset-item', { selected: newWorldForm.elements.includes('custom') }]" @click="() => { const idx = newWorldForm.elements.indexOf('custom'); if(idx >= 0) { newWorldForm.elements.splice(idx, 1); } else { newWorldForm.elements.push('custom'); } }" title="自定义元素">
                <span class="preset-name">✨ 自定义</span>
              </div>
            </div>
            <div v-if="newWorldForm.elements.includes('custom')" class="custom-input-wrapper">
              <input v-model="newWorldForm.customElements" type="text" class="input-field custom-input" placeholder="请输入自定义元素，用逗号分隔，如：系统流、领主建设..." />
            </div>
          </div>

          <div class="form-group">
            <label>初始设定</label>
            <textarea v-model="newWorldForm.initialPlot" class="input-field" rows="3" placeholder="描述你的世界背景设定，如：天地初开、上古修仙时代、百家争鸣..."></textarea>
          </div>
          <div class="form-group">
            <label>主角名字（可选）</label>
            <input v-model="newWorldForm.protagonist" type="text" class="input-field" placeholder="设定故事主视角人物名字" />
          </div>

          <!-- ★ L3 基于现有小说创作（5 问快速问答） -->
          <div class="form-group source-novel-section">
            <div class="source-novel-header">
              <label class="toggle-label">
                <input type="checkbox" v-model="newWorldForm.sourceNovel.enabled" />
                📚 基于现有小说创作（可选）
              </label>
            </div>

            <div v-if="newWorldForm.sourceNovel.enabled" class="source-novel-form">
              <!-- ★ L3 TXT 一键导入 -->
              <div class="txt-import-box">
                <div class="txt-import-header">
                  <span class="txt-import-icon">📁</span>
                  <span class="txt-import-title">一键导入 TXT 小说原文</span>
                  <span class="txt-import-hint">AI 自动识别章节、提取设定</span>
                </div>
                <input
                  ref="fileInputRef"
                  type="file"
                  accept=".txt,text/plain"
                  style="display:none"
                  @change="handleTXTFileSelect"
                />
                <button
                  type="button"
                  class="btn-txt-import"
                  :disabled="extracting"
                  @click="triggerFileSelect"
                >
                  {{ extracting ? '⏳ 提取中...' : '📁 选择 TXT 文件' }}
                </button>
                <div v-if="extracting || extractMessage" class="extract-progress">
                  <div class="progress-bar-wrap" v-if="extracting">
                    <div class="progress-bar" :style="{ width: extractProgress + '%' }"></div>
                  </div>
                  <div class="progress-text" :class="{ 'progress-error': extractError }">
                    {{ extractMessage }}
                  </div>
                </div>
                <div v-if="chapterIndex.length > 0 && !extracting" class="chapter-index-box">
                  <div class="chapter-index-title">
                    📖 已识别 {{ extractMeta?.totalChapters || chapterIndex.length }} 章
                    <span v-if="extractMeta?.failedChapters > 0" class="chapter-warn">
                      （失败 {{ extractMeta.failedChapters }} 章）
                    </span>
                  </div>
                  <details class="chapter-index-details">
                    <summary>查看剧情索引（章节摘要）</summary>
                    <ul class="chapter-list">
                      <li v-for="ch in chapterIndex.slice(0, 50)" :key="ch.chapterNumber">
                        <span class="ch-num">第{{ ch.chapterNumber }}章</span>
                        <span class="ch-title">{{ ch.title }}</span>
                        <span v-if="ch.summary" class="ch-sum">：{{ ch.summary }}</span>
                      </li>
                      <li v-if="chapterIndex.length > 50" class="ch-more">
                        ……还有 {{ chapterIndex.length - 50 }} 章
                      </li>
                    </ul>
                  </details>
                </div>
              </div>

              <div class="divider-text">
                <span>或手动填写以下信息（可详细作答）</span>
              </div>

              <div class="form-group">
                <label>1. 小说名称 *</label>
                <input v-model="newWorldForm.sourceNovel.title" type="text" class="input-field" placeholder="如：凡人修仙传、诛仙...（导入 TXT 后会自动填充）" />
              </div>

              <div class="form-group">
                <label>2. 主角是谁？（可详细描述）</label>
                <textarea v-model="newWorldForm.sourceNovel.protagonist" class="input-field" rows="3"
                  placeholder="如：韩立，凡人出身，掌天瓶持有者。性格谨慎低调、重情重义，凡事谋定后动。出身贫寒、目标飞升仙界..."></textarea>
              </div>

              <div class="form-group">
                <label>3. 主要修炼 / 能力体系？（可详细描述）</label>
                <textarea v-model="newWorldForm.sourceNovel.powerSystem" class="input-field" rows="4"
                  placeholder="如：境界划分：练气/筑基/金丹/元婴/化神... 共 9 大境界，每境界分初/中/后期。&#10;流派：法修、体修、剑修、丹修、阵法师、傀儡师等。&#10;特殊设定：灵气自上古大战后逐渐稀薄、天道法则严苛、飞升需渡劫..."></textarea>
              </div>

              <div class="form-group">
                <label>4. 故事主要发生在哪个世界？（可详细描述）</label>
                <textarea v-model="newWorldForm.sourceNovel.worldSetting" class="input-field" rows="4"
                  placeholder="如：分人界 / 灵界 / 仙界三层。&#10;人界有七大修真国（越国、天南等），灵界由三大道统统治，仙界为传说所在。&#10;核心势力：落云宗、黄枫谷、太一门、魔道六宗。&#10;地域特征：乱星海无边海、昆吾山、阴司之地..."></textarea>
              </div>

              <div class="form-group">
                <label>5. 你想借用原作的什么？（多选）</label>
                <div class="preset-grid">
                  <div v-for="usage in usageOptions" :key="usage.id"
                    :class="['preset-item', { selected: newWorldForm.sourceNovel.usage.includes(usage.id) }]"
                    @click="toggleSourceNovelUsage(usage.id)">
                    <span class="preset-name">{{ usage.name }}</span>
                  </div>
                </div>
              </div>

              <div class="form-group">
                <label>6. 还有补充吗？（可选）</label>
                <textarea v-model="newWorldForm.sourceNovel.notes" class="input-field" rows="5"
                  placeholder="可填写任意补充信息，如：&#10;• 主角性格 / 言谈风格 / 行事准则&#10;• 文风要求（冷静/热血/黑暗/轻松）&#10;• 故事节奏（快节奏爽文/慢热日常）&#10;• 感情线（无女主/单女主/多女主）&#10;• 想借鉴的原作经典桥段&#10;• 其他任何你希望 AI 注意的细节"></textarea>
              </div>

              <div class="copyright-warning">
                ⚠️ 本功能基于用户提供的概念性信息进行二次创作，不会复制原文。请仅填写你自己原创或已掌握的内容。
              </div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showNewWorldModal = false; stopCreation()" :disabled="loading && !isPaused">取消</button>
          <button class="btn btn-primary" @click="createNewWorld" :disabled="loading && !isPaused">
            {{ loading ? (isPaused ? '继续创作' : '暂停') : '开始创作' }}
          </button>
        </div>
        
        <div v-if="loading" class="loading-overlay">
          <div class="loading-content">
            <div class="loading-spinner"></div>
            <p class="loading-title">{{ isPaused ? '已暂停' : 'AI正在创作中...' }}</p>
            <p class="loading-hint">{{ isPaused ? '点击「继续创作」恢复' : '请稍候' }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 保存世界弹窗 -->
    <div v-if="showSaveModal" class="modal-overlay" @click.self="showSaveModal = false">
      <div class="modal">
        <div class="modal-header">
          <h3>💾 保存世界</h3>
          <button class="btn-close" @click="showSaveModal = false">×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>存档名称 *</label>
            <input v-model="saveForm.name" type="text" class="input-field" placeholder="给这个存档起个名字" />
          </div>
          <div class="form-group">
            <label>描述（可选）</label>
            <textarea v-model="saveForm.description" class="input-field" rows="3" placeholder="简要描述这个存档的剧情进度..."></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showSaveModal = false">取消</button>
          <button class="btn btn-primary" @click="saveCurrentWorld" :disabled="saving">{{ saving ? '保存中...' : '保存' }}</button>
        </div>
      </div>
    </div>

    <!-- 读取存档弹窗 -->
    <div v-if="showLoadModal" class="modal-overlay" @click.self="showLoadModal = false">
      <div class="modal modal-large">
        <div class="modal-header">
          <h3>📂 读取存档</h3>
          <button class="btn-close" @click="showLoadModal = false">×</button>
        </div>
        <div class="modal-body">
          <div v-if="savedWorlds.length === 0" class="empty-state">
            <p>暂无存档</p>
            <p class="hint">创建世界后记得保存哦~</p>
          </div>
          <div v-else class="save-list">
            <div v-for="world in savedWorlds" :key="world.id" class="save-item">
              <div class="save-info">
                <div class="save-name">{{ world.name }}</div>
                <div class="save-meta">{{ formatDate(world.savedAt) }} | {{ world.chapters }}章 | {{ world.words }}字</div>
                <div v-if="world.description" class="save-desc">{{ world.description }}</div>
              </div>
              <div class="save-actions">
                <button class="btn btn-sm btn-primary" @click="loadWorld(world.id)" :disabled="loading">{{ loading ? '加载中...' : '加载' }}</button>
                <button class="btn btn-sm btn-danger" @click="deleteWorld(world.id)">删除</button>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showLoadModal = false">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.world-manager { padding: 0.5rem; }
.panel-header { margin-bottom: 1.5rem; }
.panel-header h2 { color: var(--accent); }
.action-buttons { display: flex; gap: 1rem; margin-bottom: 2rem; flex-wrap: wrap; }
.btn { padding: 0.75rem 1.5rem; border: none; border-radius: 0.5rem; cursor: pointer; font-size: 1rem; transition: all 0.2s; }
.btn-primary { background: linear-gradient(135deg, #e94560, #ff6b6b); color: white; }
.btn-primary:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 4px 15px rgba(233, 69, 96, 0.4); }
.btn-secondary { background: var(--bg-card); color: var(--text); border: 1px solid var(--border); }
.btn-secondary:hover:not(:disabled) { border-color: var(--accent); }
.btn:disabled { opacity: 0.6; cursor: not-allowed; }
.btn-sm { padding: 0.4rem 0.8rem; font-size: 0.85rem; }
.btn-danger { background: rgba(239, 68, 68, 0.2); color: #ef4444; }
.current-world { padding: 1.5rem; background: var(--bg-card); border-radius: 0.75rem; }
.current-world h3 { color: var(--accent); margin-bottom: 1rem; font-size: 1rem; }
.world-info { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; }
.info-row { display: flex; flex-direction: column; gap: 0.25rem; }
.info-row .label { color: var(--text-muted); font-size: 0.85rem; }
.info-row .value { color: var(--text); font-weight: 500; }
.modal-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.7); display: flex; align-items: center; justify-content: center; z-index: 100; }
.modal { background: var(--bg-secondary); border-radius: 0.75rem; width: 90%; max-width: 450px; max-height: 80vh; overflow: hidden; display: flex; flex-direction: column; }
.modal-large { max-width: 700px; }
.modal-header { display: flex; justify-content: space-between; align-items: center; padding: 1rem 1.5rem; background: var(--bg-card); }
.modal-header h3 { color: var(--accent); }
.btn-close { background: none; border: none; font-size: 1.5rem; color: var(--text-muted); cursor: pointer; }
.modal-body { padding: 1.5rem; overflow-y: auto; flex: 1; }
.modal-footer { display: flex; justify-content: flex-end; gap: 0.5rem; padding: 1rem 1.5rem; background: var(--bg-card); }
.form-group { margin-bottom: 1.25rem; }
.form-group label { display: block; color: var(--text); font-weight: 500; margin-bottom: 0.5rem; }
.input-field { width: 100%; padding: 0.75rem 1rem; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 0.5rem; color: var(--text); font-size: 1rem; resize: vertical; }
.input-field:focus { outline: none; border-color: var(--accent); }

/* 预设样式 */
.preset-grid { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.preset-item { padding: 0.5rem 1rem; background: var(--bg-secondary); border: 2px solid var(--border); border-radius: 0.5rem; cursor: pointer; transition: all 0.2s; font-size: 0.85rem; }
.preset-item:hover { border-color: var(--accent); }
.preset-item.selected { border-color: var(--accent); background: rgba(233, 69, 96, 0.15); }
.preset-name { color: var(--text); }

.empty-state { text-align: center; padding: 2rem; color: var(--text-muted); }
.hint { font-size: 0.85rem; margin-top: 0.5rem; }
.save-list { display: flex; flex-direction: column; gap: 1rem; }
.save-item { display: flex; justify-content: space-between; align-items: center; padding: 1rem; background: var(--bg-card); border-radius: 0.5rem; }
.save-info { flex: 1; }
.save-name { color: var(--text); font-weight: bold; margin-bottom: 0.25rem; }
.save-meta { color: var(--text-muted); font-size: 0.8rem; }
.save-desc { color: var(--text-muted); font-size: 0.85rem; margin-top: 0.5rem; }
.save-actions { display: flex; gap: 0.5rem; }
.loading-overlay { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(26, 26, 46, 0.95); border-radius: 0.75rem; z-index: 10; }
.loading-content { text-align: center; }
.loading-spinner { width: 50px; height: 50px; border: 4px solid var(--bg-card); border-top-color: var(--accent); border-right-color: #10b981; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto 1rem; }
.loading-title { font-size: 1.1rem; color: var(--text); margin-bottom: 0.5rem; }
.loading-hint { font-size: 0.85rem; color: var(--text-muted); }
@keyframes spin { to { transform: rotate(360deg); } }

/* 自定义输入样式 */
.custom-input-wrapper { margin-top: 0.75rem; }
.custom-input { border-style: dashed; }
.custom-input::placeholder { color: var(--text-muted); font-style: italic; }

/* ★ L3 源小说部分样式 */
.source-novel-section {
  margin-top: 1.5rem;
  padding-top: 1.25rem;
  border-top: 1px dashed var(--border);
}
.source-novel-header {
  padding: 0.5rem 0;
}
.toggle-label {
  display: inline-flex !important;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0 !important;
  color: var(--accent);
  font-weight: 500;
  cursor: pointer;
}
.toggle-label input[type="checkbox"] {
  width: 16px;
  height: 16px;
  cursor: pointer;
  accent-color: var(--accent);
}
.source-novel-form {
  margin-top: 1rem;
  padding: 1rem;
  background: rgba(233, 69, 96, 0.04);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
}
.hint-box {
  background: rgba(59, 130, 246, 0.1);
  border-left: 3px solid #3b82f6;
  padding: 0.6rem 0.8rem;
  border-radius: 0.3rem;
  color: var(--text);
  font-size: 0.85rem;
  margin-bottom: 1rem;
}
.copyright-warning {
  background: rgba(251, 191, 36, 0.1);
  border-left: 3px solid #fbbf24;
  padding: 0.6rem 0.8rem;
  border-radius: 0.3rem;
  color: var(--text-muted);
  font-size: 0.8rem;
  margin-top: 0.5rem;
}

/* ★ L3 TXT 导入相关样式 */
.txt-import-box {
  background: linear-gradient(135deg, rgba(139, 92, 246, 0.08), rgba(59, 130, 246, 0.08));
  border: 1.5px dashed rgba(139, 92, 246, 0.4);
  border-radius: 0.6rem;
  padding: 1rem;
  margin-bottom: 1rem;
}
.txt-import-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.6rem;
  flex-wrap: wrap;
}
.txt-import-icon {
  font-size: 1.4rem;
}
.txt-import-title {
  font-weight: 600;
  color: var(--text);
  font-size: 0.95rem;
}
.txt-import-hint {
  color: var(--text-muted);
  font-size: 0.8rem;
  margin-left: auto;
}
.btn-txt-import {
  width: 100%;
  background: linear-gradient(135deg, #8b5cf6, #6366f1);
  color: white;
  border: none;
  padding: 0.7rem 1rem;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.95rem;
  font-weight: 500;
  transition: all 0.2s;
}
.btn-txt-import:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(139, 92, 246, 0.3);
}
.btn-txt-import:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}
.extract-progress {
  margin-top: 0.8rem;
}
.progress-bar-wrap {
  width: 100%;
  height: 8px;
  background: rgba(139, 92, 246, 0.1);
  border-radius: 4px;
  overflow: hidden;
}
.progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #8b5cf6, #6366f1);
  transition: width 0.3s ease;
  border-radius: 4px;
}
.progress-text {
  margin-top: 0.4rem;
  font-size: 0.82rem;
  color: var(--text-muted);
  text-align: center;
}
.progress-text.progress-error {
  color: #ef4444;
}
.chapter-index-box {
  margin-top: 0.8rem;
  background: rgba(16, 185, 129, 0.06);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 0.4rem;
  padding: 0.6rem 0.8rem;
}
.chapter-index-title {
  font-size: 0.88rem;
  color: #059669;
  font-weight: 500;
}
.chapter-warn {
  color: #d97706;
  font-size: 0.78rem;
  margin-left: 0.3rem;
}
.chapter-index-details {
  margin-top: 0.4rem;
}
.chapter-index-details summary {
  cursor: pointer;
  font-size: 0.82rem;
  color: var(--text-muted);
  user-select: none;
}
.chapter-list {
  list-style: none;
  padding: 0;
  margin: 0.4rem 0 0 0;
  max-height: 240px;
  overflow-y: auto;
  font-size: 0.8rem;
}
.chapter-list li {
  padding: 0.25rem 0;
  border-bottom: 1px dashed rgba(0,0,0,0.05);
  color: var(--text-muted);
  line-height: 1.4;
}
.ch-num {
  color: #8b5cf6;
  font-weight: 500;
  margin-right: 0.4rem;
}
.ch-title {
  color: var(--text);
}
.ch-sum {
  color: var(--text-muted);
  font-size: 0.78rem;
}
.ch-more {
  color: #8b5cf6;
  font-style: italic;
  text-align: center;
}
.divider-text {
  text-align: center;
  position: relative;
  margin: 1rem 0;
  color: var(--text-muted);
  font-size: 0.8rem;
}
.divider-text::before,
.divider-text::after {
  content: '';
  position: absolute;
  top: 50%;
  width: 35%;
  height: 1px;
  background: var(--border);
}
.divider-text::before { left: 0; }
.divider-text::after { right: 0; }
.divider-text span {
  background: rgba(233, 69, 96, 0.04);
  padding: 0 0.6rem;
  position: relative;
  z-index: 1;
}
</style>
