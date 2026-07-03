<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { novelAPI } from '../services/api.js';

const props = defineProps({
  worldState: Object
});

const emit = defineEmits(['refresh']);

// 章节数据
const chapters = ref([]);
const chapterDetails = ref({});
const currentChapter = ref(null);
const pendingPrompts = ref([]);

// 生成状态
const isGenerating = ref(false);  // 正在生成中
const isPaused = ref(false);     // 是否暂停
const countdown = ref(0);         // 缓冲倒计时（秒）
const countdownSetting = ref(5); // 缓冲设置（分钟）
let countdownTimer = null;
let generationAbortController = null;

// 章节列表
const chapterList = computed(() => {
  return chapters.value.map(ch => ({
    id: ch.id,
    number: ch.number,
    title: ch.title,
    summary: ch.summary
  }));
});

// 年份范围
const yearRange = computed(() => {
  if (!currentChapter.value) return '';
  const { start, end } = currentChapter.value.yearRange || { start: 1, end: 1 };
  return `第${start}-${end}年`;
});

// 是否有章节
const hasChapters = computed(() => chapters.value.length > 0);

// 格式化倒计时显示
const countdownDisplay = computed(() => {
  const minutes = Math.floor(countdown.value / 60);
  const seconds = countdown.value % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
});

// 缓冲进度百分比
const bufferProgress = computed(() => {
  if (countdownSetting.value === 0 || countdown.value === 0) return 0;
  const totalSeconds = countdownSetting.value * 60;
  return ((totalSeconds - countdown.value) / totalSeconds) * 100;
});

// 按钮状态文字
const buttonText = computed(() => {
  if (isPaused.value) return '⏸ 继续生成';
  if (isGenerating.value) return '⏸ 暂停';
  if (countdown.value > 0) return '⏸ 暂停';
  return '📖 续写章节';
});

// 加载数据
async function loadData() {
  try {
    const res = await novelAPI.getFull();
    if (res.success) {
      chapters.value = res.chapters;
      
      for (const ch of res.chapters) {
        if (ch.content) {
          chapterDetails.value[ch.id] = {
            content: ch.content,
            yearRange: ch.yearRange,
            summary: ch.summary
          };
        }
      }
      
      if (res.chapters.length > 0 && !currentChapter.value) {
        const firstChapter = res.chapters[0];
        currentChapter.value = firstChapter;
      }
    }
    const prompts = await novelAPI.getPendingPrompts();
    if (prompts.success) {
      pendingPrompts.value = prompts.prompts;
    }
    
  } catch (e) {
    console.error('加载失败:', e);
  }
}

// 生成章节
async function generateChapter() {
  if (isGenerating.value && !isPaused.value) return;
  
  isGenerating.value = true;
  isPaused.value = false;
  
  // 创建中止控制器
  generationAbortController = new AbortController();
  
  try {
    const type = hasChapters.value ? 'continue' : 'opening';
    const res = await novelAPI.generateChapter(type, {
      pinnedChapters: pinnedChapters.value
    });
    
    if (res.success) {
      currentChapter.value = res.chapter;
      chapterDetails.value[res.chapter.id] = {
        content: res.chapter.content,
        yearRange: res.chapter.yearRange,
        summary: res.chapter.summary
      };
      
      const newChapter = {
        id: res.chapter.id,
        number: res.chapter.number,
        title: res.chapter.title,
        summary: res.chapter.summary
      };
      chapters.value.push(newChapter);
      
      // 新章节默认锚定
      pinnedChapters.value.push(res.chapter.number);
      
      emit('refresh');
      await loadData();
    }
  } catch (e) {
    if (e.name !== 'AbortError') {
      console.error('生成失败:', e);
      alert('生成失败: ' + e.message + '\n\n请检查控制台获取更多信息');
    }
  } finally {
    isGenerating.value = false;
    generationAbortController = null;
    
    // 如果没有暂停，自动开始下一轮缓冲
    if (!isPaused.value && countdownSetting.value > 0) {
      startAutoCountdown();
    }
  }
}

// 开始缓冲倒计时（手动触发）
function startCountdown() {
  // 如果正在生成且未暂停，点击是暂停
  if (isGenerating.value && !isPaused.value) {
    pauseGeneration();
    return;
  }
  
  // 如果正在缓冲中且未暂停，点击是暂停
  if (countdown.value > 0 && !isPaused.value) {
    pauseGeneration();
    return;
  }
  
  // 如果已暂停，点击是继续
  if (isPaused.value) {
    resumeGeneration();
    return;
  }
  
  // 立即生成（优先级最高）
  if (countdownSetting.value === 0) {
    generateChapter();
    return;
  }
  
  // 开始缓冲倒计时
  countdown.value = countdownSetting.value * 60;
  
  countdownTimer = setInterval(() => {
    if (isPaused.value) return; // 暂停时不递减
    
    countdown.value--;
    if (countdown.value <= 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      generateChapter();
    }
  }, 1000);
}

// 自动缓冲倒计时（生成完成后自动开始）
function startAutoCountdown() {
  if (countdownSetting.value === 0) {
    // 无缓冲间隔时立即生成
    generateChapter();
    return;
  }
  
  countdown.value = countdownSetting.value * 60;
  
  countdownTimer = setInterval(() => {
    if (isPaused.value) return; // 暂停时不递减
    
    countdown.value--;
    if (countdown.value <= 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      generateChapter();
    }
  }, 1000);
}

// 立即生成（跳过缓冲）
function generateImmediately() {
  // 清除缓冲计时器
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  countdown.value = 0;
  
  // 立即生成（优先级最高）
  generateChapter();
}

// 暂停生成
function pauseGeneration() {
  isPaused.value = true;
  if (generationAbortController) {
    generationAbortController.abort();
  }
}

// 继续生成
function resumeGeneration() {
  if (isPaused.value) {
    isPaused.value = false;
    if (countdown.value > 0 && countdownTimer) {
      // 继续倒计时
    } else {
      // 直接继续生成
      generateChapter();
    }
  }
}

// 停止生成
function stopGeneration() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  countdown.value = 0;
  isPaused.value = false;
  
  if (generationAbortController) {
    generationAbortController.abort();
  }
  
  isGenerating.value = false;
}

// 移除提示词
async function removePrompt(id) {
  await novelAPI.removePendingPrompt(id);
  await loadData();
}

// 章节选中
function togglePin(chapterNumber) {
  const idx = pinnedChapters.value.indexOf(chapterNumber);
  if (idx >= 0) {
    pinnedChapters.value.splice(idx, 1);
  } else {
    pinnedChapters.value.push(chapterNumber);
  }
}

// 撤回上一章
const canUndo = ref(false);
async function undoChapter() {
  try {
    const res = await novelAPI.undoChapter();
    if (res.success) {
      // 如果是重新生成开篇
      if (res.isRegenerated && res.chapter) {
        alert('已重新生成开篇');
        // 更新当前章节
        currentChapter.value = res.chapter;
        chapterDetails.value[res.chapter.id] = {
          content: res.chapter.content,
          yearRange: res.chapter.yearRange,
          summary: res.chapter.summary
        };
        // 如果章节列表没有这个章节，添加进去
        const exists = chapters.value.find(c => c.id === res.chapter.id);
        if (!exists) {
          chapters.value.push({
            id: res.chapter.id,
            number: res.chapter.number,
            title: res.chapter.title,
            summary: res.chapter.summary
          });
        }
        emit('refresh');
      } else {
        await loadData();
        emit('refresh');
      }
    } else {
      alert(res.error || '撤回失败');
    }
  } catch (e) {
    console.error('撤回失败:', e);
    alert('撤回失败: ' + e.message);
  }
}

// 查看章节详情
function viewChapter(chapterId) {
  const chapter = chapters.value.find(c => c.id === chapterId);
  if (chapter && chapterDetails.value[chapterId]) {
    currentChapter.value = {
      id: chapter.id,
      number: chapter.number,
      title: chapter.title,
      content: chapterDetails.value[chapterId].content,
      yearRange: chapterDetails.value[chapterId].yearRange,
      summary: chapterDetails.value[chapterId].summary
    };
    // 滚动到内容顶部
    nextTick(() => {
      const contentArea = document.querySelector('.chapter-content');
      if (contentArea) {
        contentArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }
}

// 组件卸载时清理
onUnmounted(() => {
  if (countdownTimer) {
    clearInterval(countdownTimer);
  }
  if (generationAbortController) {
    generationAbortController.abort();
  }
});

onMounted(loadData);

// 获取章节副标题（去掉"第X章"部分）
function getChapterSubtitle(ch) {
  if (!ch.title) return '';
  // 如果标题是"第X章 XXX"格式，只取XXX部分
  const match = ch.title.match(new RegExp('^第' + ch.number + '章\\s*'));
  if (match) {
    return ch.title.substring(match[0].length).trim();
  }
  return ch.title;
}

// 章节锚定
const pinnedChapters = ref([]);
</script>

<template>
  <div class="novel-panel">
    <!-- 工具栏 -->
    <div class="toolbar">
      <div class="toolbar-left">
        <!-- 主生成按钮（可暂停/继续） -->
        <button 
          class="btn btn-primary" 
          @click="startCountdown" 
          :disabled="isGenerating && !isPaused && countdown === 0"
        >
          {{ buttonText }}
        </button>
        
        <!-- 立即生成按钮 -->
        <button 
          class="btn btn-instant" 
          @click="generateImmediately"
          :disabled="isGenerating && !isPaused"
          title="跳过缓冲时间，立即生成"
        >
          ⚡ 立即生成
        </button>
        
        <!-- 设置按钮 -->
        <button class="btn btn-icon" @click="showSettings = !showSettings" title="设置">
          ⚙️
        </button>
        
        <!-- 撤回按钮 -->
        <button 
          class="btn btn-undo" 
          @click="undoChapter"
          title="撤回上一章"
        >
          ↩️ 撤回
        </button>
      </div>
      
      <div class="toolbar-info">
        <span v-if="currentChapter" class="year-badge">
          本章跨越: {{ yearRange }}
        </span>
        
        <!-- 倒计时显示 -->
        <span class="countdown" v-if="countdown > 0">
          ⏱️ {{ countdownDisplay }}
        </span>
      </div>
    </div>

    <!-- 生成中状态条（不影响阅读） -->
    <div v-if="isGenerating" class="generating-status-bar">
      <div class="generating-spinner"></div>
      <span>AI正在创作中...</span>
      <div class="generating-dots">
        <span></span><span></span><span></span>
      </div>
    </div>

    <!-- 缓冲进度条 -->
    <div v-if="countdown > 0" class="buffer-progress">
      <div class="buffer-bar" :style="{ width: bufferProgress + '%' }"></div>
<span class="buffer-text">缓冲中... {{ countdownDisplay }}</span>
    </div>

    <!-- 设置面板 -->
    <div v-if="showSettings" class="settings-panel">
      <div class="setting-item">
        <label>缓冲间隔时间</label>
        <select v-model="countdownSetting">
          <option :value="1">1分钟</option>
          <option :value="3">3分钟</option>
          <option :value="5">5分钟</option>
          <option :value="10">10分钟</option>
          <option :value="30">30分钟</option>
        </select>
      </div>
      
      <div class="setting-hint">
        💡 点击「立即生成」可跳过缓冲时间
      </div>
    </div>

    <!-- 待融入提示词（保留兼容） -->
    <div v-if="pendingPrompts.length > 0" class="prompts-section">
      <h3>📌 待融入设定</h3>
      <div class="prompt-list">
        <div v-for="p in pendingPrompts" :key="p.id" class="prompt-item">
          <span>{{ p.text }}</span>
          <button class="btn-remove" @click="removePrompt(p.id)">×</button>
        </div>
      </div>
    </div>

    <!-- 主内容区 + 侧边章节列表 -->
    <!-- 主内容区 + 侧边章节列表 -->
    <div class="main-content-area">
      <!-- 左侧：阅读区域 -->
      <div class="reading-area">
        <!-- 章节列表为空时显示欢迎页 -->
        <div v-if="!hasChapters" class="empty-state">
          <h2>📖 修真世界</h2>
          <p>点击「续写章节」开始创作你的修真故事</p>
          <div class="intro-box">
            <h3>欢迎来到修真世界</h3>
            <p>这是一个由AI驱动的修仙小说创作模拟器。</p>
            <ul>
              <li>AI小说原文是唯一数据源</li>
              <li>所有人物、事件、势力从小说中自然产生</li>
              <li>你可以设定引导，AI负责展开剧情</li>
              <li>史册由小说原文直接呈现</li>
            </ul>
          </div>
        </div>

        <!-- 当前章节 -->
        <div v-if="currentChapter" class="current-chapter">
          <h2 class="chapter-title">
            {{ currentChapter.title || currentChapter.title === '' ? `第${currentChapter.number}章` : currentChapter.title }}
          </h2>
          <div class="chapter-meta">
            <span>{{ yearRange }}</span>
            <span v-if="props.worldState?.perspective?.current">
              👁️ {{ props.worldState.perspective.current }}
            </span>
          </div>
          <div class="chapter-content" id="chapter-content">
            {{ currentChapter.content }}
          </div>
        </div>
      </div>

      <!-- 右侧：章节列表侧边栏 -->
      <div v-if="hasChapters" class="chapter-sidebar">
        <h3>📚 章节</h3>
        <div class="chapter-items">
          <div 
            v-for="ch in chapterList" 
            :key="ch.id"
            :class="['chapter-item', { 
              pinned: pinnedChapters.includes(ch.number),
              active: currentChapter?.id === ch.id
            }]"
            @click="viewChapter(ch.id)"
          >
            <span class="chapter-num">第{{ ch.number }}章</span>
            <span class="chapter-name" v-if="ch.title && ch.title !== ''">{{ getChapterSubtitle(ch) }}</span>
            <span v-if="pinnedChapters.includes(ch.number)" class="pin-icon" @click.stop="togglePin(ch.number)">📌</span>
           <button
              v-if="!pinnedChapters.includes(ch.number)" 
              class="btn-pin" 
              @click.stop="togglePin(ch.number)"
              title="锚定章节"
            >📌</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.novel-panel { position: relative; }

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.toolbar-left { display: flex; gap: 0.5rem; flex-wrap: wrap; }

.btn {
  padding: 0.6rem 1.2rem;
  border: none;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.95rem;
  transition: all 0.2s;
}

.btn-primary {
  background: linear-gradient(135deg, #e94560, #ff6b6b);
  color: white;
}

.btn-primary:hover:not(:disabled) { 
  transform: translateY(-2px); 
  box-shadow: 0 4px 15px rgba(233, 69, 96, 0.4); 
}

.btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-instant {
  background: linear-gradient(135deg, #10b981, #34d399);
  color: white;
}

.btn-instant:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 15px rgba(16, 185, 129, 0.4);
}

.btn-instant:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-icon {
  background: var(--bg-card);
  padding: 0.6rem;
}

.btn-icon:hover { border-color: var(--accent); }

.btn-undo {
  background: var(--bg-card);
  color: #f59e0b;
  border: 1px solid #f59e0b;
}
.btn-undo:hover {
  background: rgba(245, 158, 11, 0.2);
}

.toolbar-info { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }

.year-badge {
  padding: 0.3rem 0.8rem;
  background: rgba(233, 69, 96, 0.2);
  border-radius: 1rem;
  color: var(--accent);
  font-size: 0.85rem;
}

.countdown {
  font-size: 1.2rem;
  font-weight: bold;
  color: #4ade80;
  padding: 0.3rem 0.8rem;
  background: rgba(74, 222, 128, 0.1);
  border-radius: 0.5rem;
}

/* 缓冲进度条 */
.buffer-progress {
  position: relative;
  height: 24px;
  background: var(--bg-card);
  border-radius: 0.5rem;
  margin-bottom: 1rem;
  overflow: hidden;
}

.buffer-bar {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  background: linear-gradient(90deg, #10b981, #34d399);
  border-radius: 0.5rem;
  transition: width 1s linear;
}

.buffer-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85rem;
  color: var(--text);
  font-weight: 500;
}

.settings-panel {
  padding: 1rem;
  background: var(--bg-card);
  border-radius: 0.5rem;
  margin-bottom: 1rem;
}

.setting-item {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.setting-item label { color: var(--text-muted); }

.setting-item select {
  padding: 0.4rem 0.8rem;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 0.3rem;
  color: var(--text);
}

.setting-hint {
  margin-top: 0.75rem;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.prompts-section {
  margin-bottom: 1rem;
}

.prompts-section h3 {
  font-size: 0.9rem;
  color: var(--text-muted);
  margin-bottom: 0.5rem;
}

.prompt-list { display: flex; flex-wrap: wrap; gap: 0.5rem; }

.prompt-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.8rem;
  background: rgba(74, 222, 128, 0.1);
  border: 1px solid rgba(74, 222, 128, 0.3);
  border-radius: 1rem;
  font-size: 0.85rem;
}

.btn-remove {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 1rem;
}

.btn-remove:hover { color: var(--accent); }

.empty-state {
  text-align: center;
  padding: 3rem;
}

.empty-state h2 { font-size: 2rem; color: var(--accent); margin-bottom: 1rem; }
.empty-state p { color: var(--text-muted); margin-bottom: 2rem; }
.intro-box {
  text-align: left;
  max-width: 500px;
  margin: 0 auto;
  padding: 1.5rem;
  background: var(--bg-card);
  border-radius: 0.75rem;
}

.intro-box h3 { color: var(--accent); margin-bottom: 1rem; }
.intro-box ul { padding-left: 1.5rem; }
.intro-box li { margin: 0.5rem 0; color: var(--text-muted); }

.current-chapter {
  padding: 1.5rem;
  background: var(--bg-card);
  border-radius: 0.75rem;
  margin-bottom: 1.5rem;
}

.chapter-title {
  font-size: 1.5rem;
  color: var(--accent);
  margin-bottom: 0.5rem;
}

.chapter-meta {
  display: flex;
  gap: 1rem;
  margin-bottom: 1rem;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.chapter-content {
  line-height: 1.8;
  white-space: pre-wrap;
}

/* 主内容区布局 */
.main-content-area {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
}

.reading-area {
  flex: 1;
  min-width: 0;
}

/* 侧边章节列表 */
.chapter-sidebar {
  width: 200px;
  flex-shrink: 0;
  max-height: calc(100vh - 200px);
  overflow-y: auto;
  position: sticky;
  top: 0;
  background: var(--bg);
  padding: 0.75rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
}

.chapter-sidebar h3 {
  font-size: 0.9rem;
  color: var(--text-muted);
  margin-bottom: 0.75rem;
  position: sticky;
  top: 0;
  background: var(--bg);
  padding-bottom: 0.5rem;
}

.chapter-sidebar .chapter-items {
  max-height: none;
}

.chapter-sidebar .chapter-item {
  padding: 0.5rem 0.75rem;
  font-size: 0.85rem;
}

.chapter-sidebar .chapter-num {
  font-size: 0.8rem;
}

.chapter-sidebar .chapter-name {
  font-size: 0.8rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 滚动条样式 */
.chapter-sidebar::-webkit-scrollbar {
  width: 4px;
}

.chapter-sidebar::-webkit-scrollbar-track {
  background: transparent;
}

.chapter-sidebar::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 2px;
}

.chapter-list h3 {
  font-size: 1rem;
  color: var(--text-muted);
  margin-bottom: 1rem;
}

.chapter-items { display: flex; flex-direction: column; gap: 0.5rem; }

.chapter-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 1rem;
  background: var(--bg-card);
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s;
}

.chapter-item:hover { background: rgba(233, 69, 96, 0.1); }
.chapter-item.pinned { border: 1px solid var(--accent); }
.chapter-item.active { background: rgba(233, 69, 96, 0.2); border-left: 3px solid var(--accent); }

.chapter-num { color: var(--accent); font-weight: bold; }
.chapter-name { color: var(--text); flex: 1; }
.pin-icon { margin-left: auto; }
.btn-pin {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 0.9rem;
  opacity: 0.5;
  padding: 0.2rem;
}
.btn-pin:hover { opacity: 1; }

/* 生成中状态条（不影响阅读） */
.generating-status-bar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  background: linear-gradient(90deg, rgba(233, 69, 96, 0.2), rgba(16, 185, 129, 0.2));
  border-radius: 0.5rem;
  margin-bottom: 1rem;
  font-size: 0.9rem;
  color: var(--text);
  border: 1px solid rgba(233, 69, 96, 0.3);
}

.generating-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid var(--bg-card);
  border-top-color: var(--accent);
  border-right-color: #10b981;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

.generating-dots {
  display: flex;
  gap: 4px;
}

.generating-dots span {
  width: 6px;
  height: 6px;
  background: var(--accent);
  border-radius: 50%;
  animation: bounce 1.4s ease-in-out infinite both;
}

.generating-dots span:nth-child(1) { animation-delay: -0.32s; }
.generating-dots span:nth-child(2) { animation-delay: -0.16s; }
.generating-dots span:nth-child(3) { animation-delay: 0s; }

@keyframes spin { 
  to { transform: rotate(360deg); } 
}

@keyframes bounce {
  0%, 80%, 100% { transform: scale(0); }
  40% { transform: scale(1); }
}
</style>
