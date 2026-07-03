/**
 * 提示词审查器
 * 基于设计方案v2.2的审查机制
 * 支持用户自定义AI配置
 */

class PromptReviewer {
  constructor() {
    this.openai = null;
    this.config = null;
  }

  /**
   * 配置审查器
   */
  configure(config) {
    this.config = config;
    this.openai = null;
  }

  /**
   * 初始化OpenAI客户端
   */
  async initClient() {
    if (!this.config?.apiKey) {
      this.mockMode = true;
      return;
    }

    this.mockMode = false;
    
    const OpenAI = (await import('openai')).default;
    this.openai = new OpenAI({
      apiKey: this.config.apiKey,
      baseURL: this.config.baseUrl || undefined
    });
  }

  /**
   * 审查提示词
   * @param {string} userPrompt - 用户设定的内容
   * @param {object} worldContext - 世界上下文
   * @param {boolean} isLongTerm - 是否为长期设定
   */
  async reviewPrompt(userPrompt, worldContext, isLongTerm = false) {
    await this.initClient();
    
    const { currentYear = 1, recentEventsSummary = '', perspectiveCharacter = '', longTermSettings = [] } = worldContext;
    
    // 构建长期设定列表
    let settingsList = '';
    if (longTermSettings && longTermSettings.length > 0) {
      settingsList = '\n【已确立的长期设定】：\n';
      for (const s of longTermSettings) {
        const mark = s.priority === 'critical' ? '❌禁止' : 
                     s.priority === 'high' ? '⚠️重要' : '📌';
        settingsList += `${mark} ${s.text}\n`;
      }
    }
    
    const settingType = isLongTerm ? '长期设定' : '短期设定';
    const typeNote = isLongTerm 
      ? '长期设定将永久生效，会影响整个故事的走向。'
      : '短期设定将在1-2章内落实后自动删除。';
    
    const systemPrompt = `你是修真世界"${worldContext.worldName || '修真世界'}"（当前第${currentYear}年）的世界观守护者。

你的职责：
1. 评估用户的${settingType}是否与当前世界设定兼容
2. 识别潜在风险（逻辑矛盾、世界观冲突、过强干预等）
3. 提供建设性修改建议
${typeNote}

评估标准：
- compatible: 是否与当前世界核心设定矛盾
- risk: low(安全) / medium(需要关注) / high(强烈不建议)
- reason: 评估说明（50字以内）
- suggestion: 如果 risk ≥ medium，给出具体修改建议`;

    const userPrompt2 = `用户的${settingType}： "${userPrompt}"${settingsList}

当前世界状态：
- 当前年份：第${currentYear}年
- 主视角人物：${perspectiveCharacter || '无'}
- 近期事件：${recentEventsSummary || '暂无'}

请评估这个${settingType}（返回JSON格式）：
{
  "compatible": true/false,
  "risk": "low"/"medium"/"high",
  "reason": "评估说明",
  "suggestion": "修改建议（可选）"
}`;

    if (this.mockMode) {
      return this.mockReview(userPrompt, worldContext);
    }

    try {
      const completion = await this.openai.chat.completions.create({
        model: this.config.model || 'glm-4-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt2 }
        ],
        temperature: 0.6,
        max_tokens: 500
      });

      const response = completion.choices[0].message.content;
      return this.parseReviewResponse(response);
    } catch (error) {
      console.error('审查失败:', error);
      return this.mockReview(userPrompt, worldContext);
    }
  }

  /**
   * 解析审查响应
   */
  parseReviewResponse(response) {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      throw new Error('无法解析JSON');
    } catch (e) {
      return {
        compatible: true,
        risk: 'medium',
        reason: '审查服务异常，使用默认评估',
        suggestion: '请谨慎使用此设定'
      };
    }
  }

  /**
   * 模拟审查结果
   */
  mockReview(userPrompt, worldContext) {
    const dangerousPatterns = [
      { pattern: /一周|七天|立即|马上/g, risk: 'high', reason: '与"修仙文明以千年计"矛盾', suggestion: '使用"千年内"或"未来某个时代"' },
      { pattern: /无敌|全能|秒杀/g, risk: 'high', reason: '破坏故事张力', suggestion: '设定相对强大的实力' },
      { pattern: /消灭.*族|屠杀/g, risk: 'high', reason: '涉及大规模杀戮', suggestion: '考虑更温和的解决方式' }
    ];

    const warningPatterns = [
      { pattern: /突然|意外/g, risk: 'medium', reason: '突然性过高可能影响剧情连贯性', suggestion: '增加过渡情节' },
      { pattern: /所有|全部/g, risk: 'medium', reason: '过于绝对，可能限制剧情发展', suggestion: '改为"大部分"或"某些"' }
    ];

    for (const p of dangerousPatterns) {
      if (p.pattern.test(userPrompt)) {
        return {
          compatible: false,
          risk: p.risk,
          reason: p.reason,
          suggestion: p.suggestion
        };
      }
    }

    for (const p of warningPatterns) {
      if (p.pattern.test(userPrompt)) {
        return {
          compatible: true,
          risk: p.risk,
          reason: p.reason,
          suggestion: p.suggestion
        };
      }
    }

    return {
      compatible: true,
      risk: 'low',
      reason: '设定与世界观兼容',
      suggestion: ''
    };
  }
}

export default PromptReviewer;