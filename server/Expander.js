/**
 * 详尽化生成器 - 人物传记生成
 */

class Expander {
  constructor() {
    this.config = null;
  }

  configure(config) {
    this.config = config;
  }

  /**
   * 调用AI API
   */
  async callAI(messages, temperature = 0.7, maxTokens = 8000) {
    const model = this.config?.model || 'glm-4-flash';
    const baseUrl = this.config?.baseUrl || 'https://open.bigmodel.cn/api/paas/v4';
    const apiKey = this.config?.apiKey;

    if (!apiKey) {
      throw new Error('未配置API密钥');
    }

    console.log('[Expander] 调用AI, baseUrl:', baseUrl);

    const response = await fetch(baseUrl + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: temperature,
        max_tokens: maxTokens
      })
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error('API调用失败: ' + error);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('AI返回内容为空');
    }
    return content;
  }

  /**
   * 生成人物传记
   */
  async expandCharacter(character, chapters, worldState) {
    console.log('[Expander] 生成传记, 人物:', character?.name);
    console.log('[Expander] 章节数量:', chapters?.length || 0);

    const name = character?.name || '未知人物';
    let debugInfo = '';

    // 构建章节内容
    let chapterContent = '';
    if (chapters && chapters.length > 0) {
      chapterContent = chapters
        .filter(ch => ch && ch.content)
        .map(ch => `【第${ch.number}章 ${ch.title || ''}】\n${ch.content}`)
        .join('\n\n');
    }

    if (!chapterContent || chapterContent.length < 50) {
      chapterContent = '（暂无章节内容，请基于人物基本信息合理推演）';
    }

    const charInfo = `姓名：${name}
境界：${character?.realm || '未知'}
角色定位：${character?.storyRole || '配角'}
外貌：${character?.appearance || '未知'}
性别：${character?.gender || '未知'}`;

    const systemPrompt = `你是修真小说传记作家。你只能为【${name}】撰写传记，禁止写其他任何人。`;

    const userPrompt = `【任务】为修真小说角色【${name}】撰写完整传记。

【人物信息】
${charInfo}

【小说章节】
${chapterContent}

【要求】
1. 传记必须以"${name}"为主语开头
2. 只写【${name}】的内容
3. 基于章节内容提取相关信息，没有则合理推演

【输出JSON格式】
{
  "biography": "${name}的完整传记，300字以上",
  "appearance": "${name}的外貌描写，100字以上",
  "personalityTraits": ["性格1", "性格2", "性格3"],
  "relationships": [{"name": "相关人物", "type": "关系", "description": "关系描述"}],
  "cultivationJourney": "${name}的修行历程，200字以上"
}`;

    debugInfo += '[请求]\n' + userPrompt + '\n';

    try {
      const response = await this.callAI([
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ], 0.3, 8000);

      console.log('[Expander] AI响应:', response?.substring(0, 200));
      debugInfo += '[响应]\n' + response + '\n';

      const result = this.parseResponse(response, name);
      debugInfo += '[解析]\n' + JSON.stringify(result, null, 2) + '\n';

      return { ...result, debugInfo };
    } catch (error) {
      console.error('[Expander] 错误:', error);
      debugInfo += '[错误]' + error.message + '\n';
      return {
        ...this.getMockData(name),
        debugInfo
      };
    }
  }

  /**
   * 解析AI响应
   */
  parseResponse(response, name) {
    if (!response || typeof response !== 'string') {
      return this.getMockData(name);
    }

    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        // 确保biography以名字开头
        if (parsed.biography && !parsed.biography.startsWith(name)) {
          parsed.biography = name + '，' + parsed.biography;
        }
        return parsed;
      }
    } catch (e) {
      console.log('[Expander] JSON解析失败');
    }

    return this.getMockData(name);
  }

  /**
   * 模拟数据
   */
  getMockData(name) {
    return {
      biography: name + '是修真世界中的一位修行者。',
      appearance: name + '气质不凡。',
      personalityTraits: ['坚毅', '果敢'],
      relationships: [],
      cultivationJourney: name + '的修行之路正在展开。'
    };
  }

  async expandEvent(event, chapters, worldState) {
    return { description: event.title + '的相关描述' };
  }

  async expandFaction(faction, chapters, worldState) {
    return { description: faction.name + '的相关描述' };
  }
}

export default Expander;
