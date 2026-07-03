/**
 * MethodologyInjector.js  (L1 核心)
 * ----------------------------------------------------------------
 * 来源：oh-story-claudecode (12 sub-skills × 7 agents × 100+ 方法论)
 * 作用：在不改变现有 PromptBuilder / PromptReviewer / ContextManager
 *       的前提下，把 oh-story 的写作方法论以"附录"形式注入到 systemPrompt
 *       尾部，让 AI 在生成章节时自动遵循这些方法。
 *
 * 设计原则：
 *   1. **非侵入** —— 只读取 data/methodology/*.md，不修改任何现有生成逻辑
 *   2. **可选加载** —— 通过开关控制，不强制每次都注入，节省 token
 *   3. **场景感知** —— 开篇/续写/微调 各自加载不同的方法模块
 *   4. **用户可控** —— 用户可在 .env 中配置开关，或在前端勾选
 *   5. **零 LLM 调用** —— 纯静态方法论注入，不会破坏任何已有流程
 * ----------------------------------------------------------------
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const METHODOLOGY_DIR = path.join(__dirname, '..', 'data', 'methodology');

// ============================================================
// 1. 内置方法论（当 data/methodology/ 下文件缺失时兜底使用）
//    来源：oh-story-claudecode 的 12 个 sub-skill 公开方法论摘要
// ============================================================
const BUILTIN_METHODOLOGY = {
  opening: {
    title: '【开篇方法论 · oh-story · opening】',
    rules: [
      '1. **钩子开场**：第一段必须有冲突、悬念或情绪张力，绝不"很久以前"',
      '2. **人物先于世界**：先让人物行动/说话，再用对话/动作带出世界',
      '3. **场景具体化**：五感中至少三种(视/听/嗅/触/味)，忌抽象描写',
      '4. **主视角锁定**：开篇必须确立主视角，开头10句内透露主角动机',
      '5. **设定悬念化**：不要一次性解释世界观，藏一半露一半',
      '6. **节奏紧凑**：开篇 300 字内必须出现第一个转折点',
    ],
  },
  continuation: {
    title: '【续写方法论 · oh-story · continuation】',
    rules: [
      '1. **承上启下**：首段必须呼应上一章结尾的人物情绪或悬念',
      '2. **主次分明**：主视角章节 vs 配角视角章节，应有不同叙事重心',
      '3. **推进 ≠ 流水账**：每章至少推进一条人物弧线或关系变化',
      '4. **多线交织**：伏笔埋设不要在同一章埋超过 2 个',
      '5. **对话驱动**：避免长段落独白，重要信息通过对话传递',
      '6. **结尾留钩**：章末必须有未解悬念或情绪余韵',
      '7. **设定自然融入**：用户注入设定要通过动作/对话呈现，不要旁白解释',
    ],
  },
  deslop: {
    title: '【去 AI 化方法论 · oh-story · deslop】',
    rules: [
      // 24 个 AI 写作高频词/句式，节选最关键的 12 个
      '1. **禁用空泛副词**：大幅、明显、显著、非常、极其 —— 全部改用具体描写',
      '2. **禁用模板句**："他的眼中闪过一丝……" "心中涌起一股……" 直接删除',
      '3. **禁用三段式排比**：连续三个"……，……，……，……" 拆散或合并',
      '4. **禁用总结性独白**：角色不要突然开始总结自己的感受',
      '5. **禁用空洞比喻**：避免"如同""仿佛""好似" + 抽象名词',
      '6. **对话要短而杂**：真实对话常有打断、重复、半句话，禁止长篇政论',
      '7. **情节要有代价**：主角每获益都要付出代价，禁止零成本爽点',
      '8. **忌全知视角切换**：主视角章节不应突然知道其他角色的内心',
      '9. **忌万能解药**：禁止"突然领悟""灵光一闪"等廉价转折',
      '10. **禁用华丽辞藻堆砌**：宁可白描，不可辞藻堆砌',
      '11. **环境服务于情绪**：环境描写必须呼应人物情绪，禁止无关风景',
      '12. **结尾禁大段抒情**：章末点到为止，禁止作者跳出来总结',
    ],
  },
  review: {
    title: '【读者视角审查方法论 · oh-story · review】',
    rules: [
      '1. **番茄读者视角**：节奏要快，每300字一个小爽点或反转',
      '2. **起点读者视角**：设定要硬，世界观要自洽，禁止打补丁式设定',
      '3. **知乎读者视角**：人物动机要合理，禁止工具人化配角',
      '4. **毒点检测**：NTR、绿帽、强行降智、圣母、跪舔、金手指无代价',
    ],
  },
};

// ============================================================
// 2. MethodologyInjector 主体类
// ============================================================
export class MethodologyInjector {
  constructor(options = {}) {
    // 默认开启；可通过 options.enabled = false 关闭
    this.enabled = options.enabled !== false;
    // 是否压缩方法论（去掉 markdown 符号节省 token）；默认开启
    this.compress = options.compress !== false;
    // 最大注入字符数（防止方法论本身把 prompt 撑爆）
    this.maxChars = options.maxChars || 1800;

    // 缓存：从 data/methodology/ 读取的所有参考文件
    this._cache = null;
    // 上次读取时间（用于热更新感知）
    this._cacheTime = 0;
  }

  // ------------------------------------------------------------
  // 读取 data/methodology/ 下所有 .md 文件，3 秒内复用缓存
  // ------------------------------------------------------------
  _loadCache() {
    const now = Date.now();
    if (this._cache && now - this._cacheTime < 3000) return this._cache;

    const cache = {};
    const tryRead = (subdir, key) => {
      const dir = path.join(METHODOLOGY_DIR, subdir);
      if (!fs.existsSync(dir)) return;
      const files = fs.readdirSync(dir).filter(f => f.endsWith('.md'));
      cache[key] = files.map(f => ({
        name: f.replace(/\.md$/, ''),
        body: fs.readFileSync(path.join(dir, f), 'utf-8'),
      }));
    };

    tryRead('opening', 'opening');
    tryRead('continuation', 'continuation');
    tryRead('deslop', 'deslop');

    this._cache = cache;
    this._cacheTime = now;
    return cache;
  }

  // ------------------------------------------------------------
  // 主入口：注入方法论块
  // @param stage  'opening' | 'continuation' | 'deslop' | 'review'
  // @returns string  ——  要追加到 systemPrompt 尾部的文本
  // ------------------------------------------------------------
  inject(stage = 'continuation') {
    if (!this.enabled) return '';

    const cache = this._loadCache();
    const builtin = BUILTIN_METHODOLOGY[stage] || BUILTIN_METHODOLOGY.continuation;

    // 1) 优先用 data/methodology/{stage}/*.md 的内容
    const refs = cache[stage] || [];
    let refText = '';
    if (refs.length > 0) {
      refText = '\n\n【参考方法论(来自 oh-story-claudecode / 自定义)】\n';
      for (const r of refs) {
        const trimmed = this.compress
          ? r.body.replace(/^#+\s*/gm, '').replace(/\*\*/g, '').trim()
          : r.body.trim();
        refText += `\n### ${r.name}\n${trimmed}\n`;
      }
    }

    // 2) 拼接内置兜底方法论
    const header = '\n\n' + builtin.title + '\n';
    const rules = builtin.rules.map(r => '- ' + r).join('\n');

    let block = header + rules;
    if (refText) block += refText;

    // 3) 截断保护
    if (block.length > this.maxChars) {
      block = block.slice(0, this.maxChars) + '\n...(方法论截断)';
    }
    return block;
  }

  // ------------------------------------------------------------
  // 给定章节文本，检测其中是否含 AI 写作高频模式
  // 用于 L2 QualityPipeline 调用
  // ------------------------------------------------------------
  detectAIPatterns(chapterText) {
    if (!chapterText || typeof chapterText !== 'string') {
      return { score: 0, hits: [] };
    }

    // 24 个常见 AI 写作模式（节选最常被吐槽的 24 个）
    const PATTERNS = [
      // 副词堆砌
      { rx: /(他的眼中|眸中)闪过一丝[^\n，。]{1,6}/g, name: '眼中闪过一丝', severity: 'high' },
      { rx: /(心中|内心)涌起一股[^\n，。]{1,8}/g, name: '心中涌起一股', severity: 'high' },
      { rx: /(大幅|明显|显著|非常|极其|无比)[地]*[的]?(影响|改变|提升|增长|增强)/g, name: '空泛副词', severity: 'medium' },
      // 模板句
      { rx: /(嘴角|唇角)勾起[了一]*(一抹|一丝|淡淡的)?[的]*(笑容|弧度|微笑)/g, name: '嘴角勾起一抹笑', severity: 'high' },
      { rx: /(不由得|不禁|忍不住)(轻轻|微微)?一笑/g, name: '不由得一笑', severity: 'medium' },
      { rx: /(仿佛|如同|好似|宛若)[^，。]{1,8}(一般|一样)/g, name: '空洞比喻', severity: 'medium' },
      // 三段式排比
      { rx: /([^，。\n]{2,8})，([^，。\n]{2,8})，([^，。\n]{2,8})。/g, name: '三段式排比嫌疑', severity: 'low' },
      // 总结性独白
      { rx: /(他|她|主角)(知道|明白|意识到|懂得)([^\n。]{1,15}(重要|珍贵|难得|不易))/g, name: '角色突然总结感悟', severity: 'medium' },
      { rx: /原来[，,]?([^。]{1,20})[。\n]/g, name: '原来...总结句', severity: 'low' },
      // 廉价转折
      { rx: /(突然|猛然|骤然)(领悟|醒悟|明白|想起)/g, name: '突然领悟', severity: 'high' },
      { rx: /(灵光|灵机)[一]*(闪|一动)/g, name: '灵光一闪', severity: 'high' },
      // 空泛形容
      { rx: /(强大|恐怖|可怕|惊人|骇人)(的|地)?(气息|气势|威压|力量)/g, name: '恐怖的气息', severity: 'medium' },
      { rx: /(深邃|幽深|漆黑)(的)?(眸子|眼眸|双眼|瞳孔)/g, name: '深邃的眸子', severity: 'medium' },
      // 短句堆砌
      { rx: /^([^\n]{4,12})\n\1\n/gm, name: '短句重复', severity: 'low' },
      // 对话旁白化
      { rx: /[「"][^」"]{1,15}[」"][，,]?[^」"\n]{1,15}(说道|开口|沉声|缓缓)/g, name: '对话旁白化', severity: 'low' },
      // 章末抒情
      { rx: /(他知道|她知道|主角知道)[，,]?([^。]{1,30})[。\n](?!.*\n)/g, name: '章末总结抒情', severity: 'medium' },
      // 环境描写套话
      { rx: /(夜幕|夕阳|晨曦)(降临|初升|洒落|笼罩)/g, name: '环境描写套话', severity: 'low' },
      // 修真小说常见 AI 套路
      { rx: /(体内|丹田)(真气|灵力|灵气)(翻涌|沸腾|流转)/g, name: '体内真气翻涌', severity: 'low' },
      { rx: /(磅礴|浩瀚|精纯)(的)?(灵气|灵力|真气)/g, name: '磅礴灵气', severity: 'low' },
      // 强行降智
      { rx: /(冷笑一声|冷哼一声|大喝一声)(道|说|道：)/g, name: '冷笑一声道', severity: 'low' },
      // 工具人配角
      { rx: /(众人|周围的人|所有人)(都|纷纷|无不)(震惊|惊叹|骇然|目瞪口呆)/g, name: '众人震惊', severity: 'medium' },
      // 章末钩子套话
      { rx: /(未完待续|欲知后事|敬请期待)/g, name: '章末套话', severity: 'high' },
      // 风景抒情
      { rx: /(微风|清风)(拂过|吹过|掠过)/g, name: '微风拂过', severity: 'low' },
      // 大段排比
      { rx: /([^，。\n]{4,20})，([^，。\n]{4,20})，([^，。\n]{4,20})，([^，。\n]{4,20})。/g, name: '四段排比', severity: 'medium' },
    ];

    const hits = [];
    for (const p of PATTERNS) {
      const matches = chapterText.match(p.rx);
      if (matches && matches.length > 0) {
        hits.push({
          pattern: p.name,
          severity: p.severity,
          count: matches.length,
          samples: matches.slice(0, 3),
        });
      }
    }

    // 评分：high=3, medium=2, low=1；>10 即为高 AI 味
    const scoreMap = { high: 3, medium: 2, low: 1 };
    const score = hits.reduce((s, h) => s + scoreMap[h.severity] * h.count, 0);
    return { score, hits };
  }

  // ------------------------------------------------------------
  // 4 视角审查 prompt 构造
  //   输入 chapterText + perspective (番茄/起点/知乎)
  //   返回用于辅助 AI 审查的提示词（不调用 AI，仅生成文本）
  // ------------------------------------------------------------
  buildPerspectivePrompt(chapterText, perspective = 'all') {
    const perspectives = {
      fanqie: {
        name: '番茄读者',
        focus: '节奏、爽点密度、章节钩子',
        questions: [
          '本章前 300 字是否抓住了读者？',
          '是否有 ≥2 个爽点/反转？',
          '章末是否有强钩子？',
          '是否有 ≥1 处付费章节转化点？',
        ],
      },
      qidian: {
        name: '起点读者',
        focus: '设定自洽、世界观、伏笔',
        questions: [
          '本章设定是否与前文矛盾？',
          '是否有新设定的硬伤？',
          '伏笔埋设是否合理？',
          '战力/等级体系是否崩坏？',
        ],
      },
      zhihu: {
        name: '知乎读者',
        focus: '人物弧线、动机、文笔',
        questions: [
          '主角行为是否动机合理？',
          '配角是否工具人化？',
          '对话是否推动情节/性格？',
          '文笔是否有"AI 味"？',
        ],
      },
      poison: {
        name: '毒点检测',
        focus: 'NTR、绿帽、降智、圣母、金手指无代价',
        questions: [
          '是否出现 NTR / 绿帽情节？',
          '是否有强行降智角色？',
          '是否有圣母行为？',
          '金手指获取是否零代价？',
          '是否有跪舔 / 无脑吹捧？',
        ],
      },
    };

    const list = perspective === 'all'
      ? Object.values(perspectives)
      : [perspectives[perspective]].filter(Boolean);

    let prompt = '【4 视角读者审查 · oh-story · review skill】\n';
    prompt += '请扮演以下读者，分别从每个视角打分（0-10）并指出问题。\n\n';

    for (const p of list) {
      prompt += `### ${p.name}视角（关注：${p.focus}）\n`;
      for (const q of p.questions) prompt += `- ${q}\n`;
      prompt += '\n';
    }

    prompt += '【本章正文】\n' + chapterText.slice(0, 4000) + '\n\n';
    prompt += '请按以下 JSON 输出（不要额外文字）：\n';
    prompt += '{\n';
    for (const p of list) {
      prompt += `  "${p.name}": {"score": 0-10, "issues": ["..."], "highlights": ["..."]},\n`;
    }
    prompt += '  "overall": {"verdict": "pass|warn|fail", "topIssues": ["..."]}\n';
    prompt += '}';
    return prompt;
  }
}

// 单例
export const methodologyInjector = new MethodologyInjector();
export default MethodologyInjector;
