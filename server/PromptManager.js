/**
 * 提示词管理器
 * 管理待融入提示词和审查记录
 */

export class PromptManager {
  constructor() {
    this.pendingPrompts = [];
    this.reviewedPrompts = [];
  }

  // 添加待融入提示词
  addPendingPrompt(prompt, reviewResult = null) {
    const promptObj = {
      id: `prompt_${Date.now()}`,
      text: prompt,
      reviewResult: reviewResult,
      addedAt: Date.now(),
      acknowledged: reviewResult ? (reviewResult.risk === 'low' || reviewResult.risk === 'medium') : true,
      used: false
    };
    this.pendingPrompts.push(promptObj);
    return promptObj;
  }

  // 标记提示词已使用
  markPromptUsed(promptId) {
    const prompt = this.pendingPrompts.find(p => p.id === promptId);
    if (prompt) {
      prompt.used = true;
    }
  }

  // 清除已使用的提示词
  clearUsedPrompts() {
    this.pendingPrompts = this.pendingPrompts.filter(p => !p.used);
  }

  // 获取未使用的提示词列表
  getPendingPrompts() {
    return this.pendingPrompts.filter(p => !p.used);
  }

  // 移除提示词
  removePrompt(promptId) {
    this.pendingPrompts = this.pendingPrompts.filter(p => p.id !== promptId);
  }

  // 更新提示词
  updatePrompt(promptId, newText) {
    const prompt = this.pendingPrompts.find(p => p.id === promptId);
    if (prompt) {
      prompt.text = newText;
      prompt.used = false;
    }
  }

  // 添加审查记录
  addReviewRecord(reviewResult, originalPrompt, finalPrompt) {
    this.reviewedPrompts.push({
      id: `review_${Date.now()}`,
      originalPrompt,
      finalPrompt: finalPrompt || originalPrompt,
      reviewResult,
      reviewedAt: Date.now()
    });
  }

  // 获取审查历史
  getReviewHistory() {
    return this.reviewedPrompts;
  }

  // 序列化
  toJSON() {
    return {
      pendingPrompts: this.pendingPrompts,
      reviewedPrompts: this.reviewedPrompts
    };
  }

  // 反序列化
  fromJSON(data) {
    if (data) {
      this.pendingPrompts = data.pendingPrompts || [];
      this.reviewedPrompts = data.reviewedPrompts || [];
    }
  }
}