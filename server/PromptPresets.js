/**
 * 提示词预设系统 - 模块化提示词配置
 * 支持题材、风格、元素的自定义组合
 */

/**
 * 题材预设库
 * 定义不同小说题材的核心设定
 */
export const GENRE_PRESETS = {
  // 修仙/玄幻
  cultivation: {
    id: 'cultivation',
    name: '修仙/玄幻',
    description: '修真文明、修炼境界、门派争斗',
    systemPrompt: `你是修真世界的叙事大师，擅长创作富有张力、人物鲜明、情节跌宕的修仙小说。

核心设定：
- 修炼体系：练气、筑基、金丹、元婴、化神等境界
- 世界观：仙凡有别、弱肉强食、天道轮回
- 常见元素：灵根、功法、丹药、法宝、秘境
- 势力类型：仙门正宗、魔道邪修、古老世家、散修联盟`,
    userPromptTemplate: '修真世界',
    tags: ['修仙', '玄幻', '东方玄幻', '仙侠']
  },

  // 都市/现代
  urban: {
    id: 'urban',
    name: '都市/现代',
    description: '现代都市生活、商业竞争、情感纠葛',
    systemPrompt: `你是都市小说的叙事大师，擅长创作贴近生活、情感丰富、情节紧凑的现代小说。

核心设定：
- 时代背景：当代都市，信息时代
- 世界观：职场竞争、商业博弈、人情世故
- 常见元素：商业帝国、豪门恩怨、职场沉浮、青春校园
- 势力类型：商业集团、家族企业、地下势力`,
    userPromptTemplate: '现代都市',
    tags: ['都市', '现代', '商战', '职场']
  },

  // 科幻/未来
  scifi: {
    id: 'scifi',
    name: '科幻/未来',
    description: '星际探索、科技文明、未来世界',
    systemPrompt: `你是科幻小说的叙事大师，擅长创作宏大壮观、逻辑严谨、想象力丰富的科幻作品。

核心设定：
- 时代背景：未来星际时代、人工智能高度发达
- 世界观：星际联邦、硅基生命、意识上传
- 常见元素：星际航行、太空城市、AI觉醒、基因改造
- 势力类型：星际帝国、星际商会、人类联邦、机器人阵营`,
    userPromptTemplate: '星际世界',
    tags: ['科幻', '未来', '星际', '赛博']
  },

  // 奇幻/西幻
  fantasy: {
    id: 'fantasy',
    name: '奇幻/西幻',
    description: '魔法世界、种族纷争、史诗传奇',
    systemPrompt: `你是西方奇幻小说的叙事大师，擅长创作格局宏大、种族丰富、魔法绚丽的奇幻作品。

核心设定：
- 时代背景：中世纪风格魔法世界
- 世界观：多神信仰、种族共存、魔法至上
- 常见元素：精灵、矮人、龙族、魔法工会、王国纷争
- 势力类型：人类王国、精灵联邦、兽人部落、魔法师会`,
    userPromptTemplate: '魔法大陆',
    tags: ['奇幻', '西幻', '魔法', '史诗']
  },

  // 古言/历史
  historical: {
    id: 'historical',
    name: '古言/历史',
    description: '历史朝代、宫廷争斗、江湖恩怨',
    systemPrompt: `你是历史小说的叙事大师，擅长创作考据严谨、人物丰满、情节曲折的历史作品。

核心设定：
- 时代背景：中国古代某朝代（可设定具体朝代）
- 世界观：皇权至上、礼法纲常、江湖庙堂
- 常见元素：帝王将相、后宫争斗、江湖恩怨、文人风骨
- 势力类型：皇室宗亲、文官集团、武将藩镇、江湖门派`,
    userPromptTemplate: '古代王朝',
    tags: ['古言', '历史', '宫廷', '武侠']
  },

  // 末世/灾难
  apocalypse: {
    id: 'apocalypse',
    name: '末世/灾难',
    description: '世界末日、生存挣扎、人性考验',
    systemPrompt: `你是末世小说的叙事大师，擅长创作紧张刺激、扣人心弦、引人深思的灾难作品。

核心设定：
- 时代背景：世界末日或灾后重建
- 世界观：资源匮乏、秩序崩塌、人性考验
- 常见元素：丧尸横行、天灾降临、外星入侵、病毒肆虐
- 势力类型：幸存者聚落、掠夺者集团、秩序守护者`,
    userPromptTemplate: '末日世界',
    tags: ['末世', '灾难', '丧尸', '生存']
  }
};

/**
 * 叙事风格预设库
 * 定义不同的写作风格和叙事手法
 */
export const STYLE_PRESETS = {
  // 网络文学风（当前默认）
  webNovel: {
    id: 'webNovel',
    name: '网络文学风',
    description: '节奏明快、爽点密集、代入感强',
    systemPrompt: `【叙事风格 - 网络文学风】
- 语言简洁直白，贴近年轻人表达习惯
- 节奏明快，爽点密集，每章都有高潮
- 注重主角成长和实力提升的快感
- 常用网络用语和梗，增强代入感
- 情节推进快，不拖泥带水`,
    tags: ['网络文学', '爽文', '快节奏']
  },

  // 古典文学风
  classical: {
    id: 'classical',
    name: '古典文学风',
    description: '文辞典雅、意境深远、韵味十足',
    systemPrompt: `【叙事风格 - 古典文学风】
- 语言典雅优美，善用四字成语和对仗
- 意境深远，留白艺术，韵味悠长
- 注重人物内心刻画和情感表达
- 场景描写细腻如画
- 对话含蓄蕴藉，意在言外`,
    tags: ['古典', '文雅', '诗意']
  },

  // 严肃文学风
  literary: {
    id: 'literary',
    name: '严肃文学风',
    description: '深刻内涵、人性探索、社会思考',
    systemPrompt: `【叙事风格 - 严肃文学风】
-主题深刻，关注人性复杂
- 人物塑造立体，避免脸谱化
- 社会背景真实可信
- 探讨命运、选择、牺牲等深刻主题
- 文字克制而有力`,
    tags: ['严肃', '深度', '文学']
  },

  // 轻松幽默风
  lighthearted: {
    id: 'lighthearted',
    name: '轻松幽默风',
    description: '轻松搞笑、吐槽不断、欢乐解压',
    systemPrompt: `【叙事风格 - 轻松幽默风】
- 语言诙谐幽默，吐槽不断
- 人物性格活泼，有喜剧效果
- 情节轻松搞笑，但不失精彩
- 常用网络梗和段子
- 整体氛围欢乐解压`,
    tags: ['轻松', '搞笑', '幽默']
  },

  // 暗黑风格
  dark: {
    id: 'dark',
    name: '暗黑风格',
    description: '压抑残酷、心机深沉、人心险恶',
    systemPrompt: `【叙事风格 - 暗黑风格】
- 世界观残酷，弱肉强食
- 人物心机深沉，尔虞我诈
- 情节反转不断，出人意料
- 不避讳黑暗元素
- 结局可能有悲情色彩`,
    tags: ['暗黑', '阴谋', '残酷']
  }
};

/**
 * 故事元素预设库
 * 定义可选的故事元素和侧重
 */
export const ELEMENT_PRESETS = {
  // 战斗/打斗
  combat: {
    id: 'combat',
    name: '战斗/打斗',
    description: '升级打怪、比武争斗、战斗爽感',
    weight: 1.0,
    systemPrompt: `【重要元素 - 战斗/打斗】
- 详细描写战斗过程，动作描写精彩
- 注重升级体系和实力提升
- 各种技能、法术、功法的展现
- 比武大会、秘境探险等竞技场景
- 越级挑战的热血场面`,
    tags: ['战斗', '升级', '打怪']
  },

  // 感情/恋爱
  romance: {
    id: 'romance',
    name: '感情/恋爱',
    description: '爱恨情仇、相爱相杀、甜蜜虐心',
    weight: 1.0,
    systemPrompt: `【重要元素 - 感情/恋爱】
- 深入刻画人物情感变化
- 感情线是故事重要推动力
- 可以有多角恋、误会、和好等经典桥段
- 注重人物心理活动
- 甜蜜与虐心并存`,
    tags: ['感情', '恋爱', '言情']
  },

  // 谋略/智斗
  strategy: {
    id: 'strategy',
    name: '谋略/智斗',
    description: '运筹帷幄、勾心斗角、智慧博弈',
    weight: 1.0,
    systemPrompt: `【重要元素 - 谋略/智斗】
- 人物谋略深远，算无遗策
- 各种势力之间的博弈和较量
- 商战、权谋、布局等智斗场景
- 反转不断，出人意料
- 注重细节伏笔`,
    tags: ['谋略', '权谋', '智斗']
  },

  // 冒险/探索
  adventure: {
    id: 'adventure',
    name: '冒险/探索',
    description: '秘境探险、宝藏传说、未知世界',
    weight: 1.0,
    systemPrompt: `【重要元素 - 冒险/探索】
- 秘境、遗迹、远古宝藏等探索元素
- 危险与机遇并存的冒险场景
- 解谜和发现的乐趣
- 世界观逐步展开
- 各种奇遇和造化`,
    tags: ['冒险', '探索', '秘境']
  },

  // 成长/逆袭
  growth: {
    id: 'growth',
    name: '成长/逆袭',
    description: '小人物崛起、扮猪吃虎、逆袭打脸',
    weight: 1.0,
    systemPrompt: `【重要元素 - 成长/逆袭】
- 主角从弱小走向强大
- 各种逆袭打脸的热血场面
- 扮猪吃虎的爽感
- 从被轻视到被仰望的转变
- 成长过程中的人情冷暖`,
    tags: ['逆袭', '成长', '崛起']
  },

  // 悬疑/推理
  mystery: {
    id: 'mystery',
    name: '悬疑/推理',
    description: '谜团重重、抽丝剥茧、真相大白',
    weight: 1.0,
    systemPrompt: `【重要元素 - 悬疑/推理】
- 各种谜团和悬念贯穿全篇
- 细节描写暗示真相
- 抽丝剥茧的推理过程
- 反转不断，引人入胜
- 真相大白时的恍然大悟`,
    tags: ['悬疑', '推理', '烧脑']
  }
};

/**
 * 提示词组装器
 * 根据用户选择组合完整提示词
 */
export class PromptBuilder {
  constructor() {
    this.genre = GENRE_PRESETS.cultivation;
    this.style = STYLE_PRESETS.webNovel;
    this.elements = [];
    // 自定义选项
    this.customGenre = null;
    this.customStyle = null;
    this.customElements = null;
  }

  /**
   * 设置自定义题材
   */
  setCustomGenre(customText) {
    this.customGenre = customText;
    return this;
  }

  /**
   * 设置自定义风格
   */
  setCustomStyle(customText) {
    this.customStyle = customText;
    return this;
  }

  /**
   * 设置自定义元素
   */
  setCustomElements(customText) {
    this.customElements = customText;
    return this;
  }

  /**
   * 设置题材
   */
  setGenre(genreId) {
    if (GENRE_PRESETS[genreId]) {
      this.genre = GENRE_PRESETS[genreId];
    }
    return this;
  }

  /**
   * 设置风格
   */
  setStyle(styleId) {
    if (STYLE_PRESETS[styleId]) {
      this.style = STYLE_PRESETS[styleId];
    }
    return this;
  }

  /**
   * 添加元素
   */
  addElement(elementId) {
    if (ELEMENT_PRESETS[elementId] && !this.elements.find(e => e.id === elementId)) {
      this.elements.push(ELEMENT_PRESETS[elementId]);
    }
    return this;
  }

  /**
   * 设置多个元素
   */
  setElements(elementIds) {
    this.elements = [];
    for (const id of elementIds) {
      this.addElement(id);
    }
    return this;
  }

  /**
   * 构建完整系统提示词
   */
  buildSystemPrompt(worldName, isOpening, wordMin, wordMax, perspective) {
    const parts = [];

    // 1. 题材核心设定（支持自定义）
    if (this.customGenre) {
      parts.push(`【自定义题材】\n${this.customGenre}`);
    } else if (this.genre?.systemPrompt) {
      parts.push(this.genre.systemPrompt);
    }

    // 2. 叙事风格（支持自定义）
    if (this.customStyle) {
      parts.push(`【自定义风格】\n${this.customStyle}`);
    } else if (this.style?.systemPrompt) {
      parts.push(this.style.systemPrompt);
    }

    // 3. 故事元素侧重（支持自定义）
    if (this.customElements) {
      parts.push(`\n【自定义元素】\n${this.customElements}`);
    } else if (this.elements.length > 0) {
      parts.push('\n【故事元素侧重】');
      for (const element of this.elements) {
        if (element.systemPrompt) {
          parts.push(element.systemPrompt);
        }
      }
    }

    // 4. 主视角约束
    if (perspective) {
      parts.push(`\n【主视角】\n故事必须以"${perspective}"为主视角展开。`);
    }

    // 5. 通用创作要求
    parts.push(this.buildCommonRequirements(wordMin, wordMax));

    // 6. 开篇/续写指令
    if (isOpening) {
      parts.push(this.buildOpeningInstruction());
    } else {
      parts.push(this.buildContinueInstruction());
    }

    return parts.join('\n\n');
  }

  /**
   * 通用创作要求
   */
  buildCommonRequirements(wordMin, wordMax) {
    return `================================================================================
【🚨 强制要求 - 必须遵守 🚨】
================================================================================
你的回复必须包含两部分，缺一不可！

第一部分：小说正文（${wordMin}-${wordMax}字）

第二部分：JSON元数据（必须使用\`\`\`json代码块包裹）

【重要】回复的最后必须以\`\`\`json代码块结束，代码块之后不要再写任何内容！

【JSON格式 -严格遵守】
\`\`\`json
{
  "chapterTitle": "章节标题",
  "summary": "本章摘要（100字内）",
  "yearRange": {"start": 起始年份, "end": 结束年份},
  "currentYear": 当前年份,
  "newCharacters": [
    {
      "name": "角色名",
      "gender": "男/女",
      "age": 年龄,
      "realm": "境界/身份",
      "storyRole": "protagonist/antagonist/supporting",
      "storyImportance": 1-10,
      "firstAppearance": true/false,
      "appearance": "外貌描述",
      "personality": "性格特点",
      "background": "背景故事"
    }
  ],
  "newEvents": [
    {
      "year": 年份,
      "title": "事件标题",
      "description": "事件描述",
      "significance": "major/normal/minor",
      "category": "event/key_decision/promise/relationship"
    }
  ],
  "newFactions": [
    {
      "name": "势力名称",
      "type": "门派/家族/帝国/其他",
      "leader": "首领名",
      "territory": "势力范围"
    }
  ]
}
\`\`\`

【强制规则 - 违反将导致输出无效】
1. 必须包含所有字段newCharacters、newEvents、newFactions，即使为空也要[]
2. 如果小说中出现了新角色，必须在newCharacters中列出
3. 如果发生了新事件，必须在newEvents中列出
4. 如果涉及新势力，必须在newFactions中列出
5. JSON必须是有效的JSON格式
6. 回复的最后一部分必须是\`\`\`json代码块包裹的JSON
7. 所有字段都要用双引号包裹
8. 数组和对象要有正确的括号匹配
9. 【章节标题必须有意义】chapterTitle必须是具体的中文标题（如"沈墨拜师"、"血战魔窟"），不能只是"第X章"

================================================================================`;
  }

  /**
   * 开篇指令
   */
  buildOpeningInstruction() {
    return `【开篇创作】
请创作第一章开篇，需要：
1. 设定时代背景
2. 引入主要人物（1-3个核心角色）
3. 建立世界规则
4. 埋下第一个悬念/伏笔

【🚨 时间标记要求 - 重要 🚨】
开篇章节请在正文开头标注故事开始的年份：
` + '`[时间:第1年]`' + `

例如开头可以写："天地初开，万物初生，这是修真纪元的第1年..."或者在交代背景后加"` + '`[时间:第1年]`' + `"

JSON中的yearRange和currentYear必须正确反映开篇的年份（第1年）。

请直接开始创作小说正文。`;
  }

  /**
   * 续写指令
   */
  buildContinueInstruction() {
    return `【章节续写】
请基于前文续写下一章，要求：
1. 自然承接上文情节
2. 聚焦于一个核心事件或人物互动
3. 保持人物性格一致
4. 适当埋下新的伏笔

【🚨 时间标记要求 - 重要 🚨】
在正文中需要标注时间推进时，请在适当位置插入时间标记：

【格式】在章节正文中，当故事时间发生明显推进时，在该处插入：
` + '`[时间:第X年]`' + `

例如：
- 闭关修炼后："如此这般，沈墨在洞府中闭关修行，转眼已是五年。` + '`[时间:第6年]`' + `"
- 外出历练："离开宗门后，沈墨在外游历，` + '`[时间:第8年]`' + `这日来到一处古镇..."

【规则】：
- 如果故事只发生在同一天内，不需要标记
- 如果故事跨越数天或数月，可以用"数月后"、"一年后"等表达，并在章节末尾标记最终时间
- 如果时间跨度较大（超过1年），必须在正文中明确标记
- 标记只用于需要时才添加，不要每段都加
- JSON中的yearRange和currentYear必须与正文中的时间标记一致

请开始续写章节正文。`;
  }

  /**
   * 获取当前配置摘要
   */
  getSummary() {
    return {
      genre: this.genre?.name || '未设置',
      style: this.style?.name || '未设置',
      elements: this.elements.map(e => e.name)
    };
  }
}

/**
 * 获取所有预设选项
 */
export function getAllPresets() {
  return {
    genres: Object.values(GENRE_PRESETS),
    styles: Object.values(STYLE_PRESETS),
    elements: Object.values(ELEMENT_PRESETS)
  };
}