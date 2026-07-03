/**
 * QualityPipeline.js  (L2 核心 · 含设定系统防护)
 * ----------------------------------------------------------------
 * 来源：oh-story-claudecode (review / short-analyze / deslop)
 * 作用：生成章节后做质量把关。
 *   1. **AI 味检测** —— 用 MethodologyInjector.detectAIPatterns
 *   2. **4 视角审查** —— 可选调用 LLM 做 番茄/起点/知乎/毒点
 *   3. **设定系统防护** —— 严格不动 longTermSettings / shortTermSettings /
 *                          pendingPrompts / reviewedPromts / canonicalEvents
 *   4. **质量报告存档** —— 写入 data/quality_reports/chapter_<N>.json
 *
 * 设计原则：
 *   1. **零侵入** —— 不修改 NovelWorldGenerator 的返回结构，只"包一层"
 *   2. **fail-open** —— 出错时绝不阻塞生成，宁可放行也不卡死
 *   3. **可降级** —— 4 视角审查默认关闭（省 token），用户可按需开启
 *   4. **可审计** —— 每章生成质量报告，前端可读
 * ----------------------------------------------------------------
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import MethodologyInjector from './MethodologyInjector.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPORT_DIR = path.join(__dirname, '..', 'data', 'quality_reports');

// ============================================================
// QualityPipeline 主体类
// ============================================================
export class QualityPipeline {
  constructor(options = {}) {
    // 是否启用 L2 整体管线
    this.enabled = options.enabled !== false;
    // 是否启用 4 视角 AI 审查（默认关闭，省 token）
    this.perspectiveReviewEnabled = options.perspectiveReviewEnabled === true;
    // AI 味评分阈值（> 此分视为高 AI 味）
    this.aiScoreWarn = options.aiScoreWarn || 12;
    this.aiScoreFail = options.aiScoreFail || 25;
    // 是否自动把高 AI 味结果保存到报告
    this.persistReports = options.persistReports !== false;

    this.methodology = options.methodology || new MethodologyInjector();

    // 确保报告目录存在
    try { fs.mkdirSync(REPORT_DIR, { recursive: true }); } catch (e) {}
  }

  // ------------------------------------------------------------
  // 主入口：包装生成结果，加一层质量把关
  // @param chapter  生成结果 (来自 NovelWorldGenerator.generateChapter)
  // @param stage    'opening' | 'continuation'
  // @param worldState  当前世界状态（只读，不会修改）
  // @param llmCaller  可选，调用 LLM 做 4 视角审查
  //                   签名：async (reviewPrompt: string) => string
  // @returns 包装后的 result，**结构与原 generator 完全一致**，
  //          只额外加一个 _qualityReport 字段
  // ------------------------------------------------------------
  async wrap(chapter, stage, worldState, llmCaller = null) {
    if (!this.enabled) return chapter;
    if (!chapter || !chapter.content) return chapter;

    const report = {
      chapter: chapter.number,
      title: chapter.title,
      stage,
      time: new Date().toISOString(),
      aiPattern: null,
      perspective: null,
      verdict: 'pass',
      notes: [],
    };

    // 1. AI 味检测（同步、本地、零成本）
    try {
      const detection = this.methodology.detectAIPatterns(chapter.content);
      report.aiPattern = detection;

      if (detection.score >= this.aiScoreFail) {
        report.verdict = 'fail';
        report.notes.push(`AI味评分 ${detection.score} ≥ ${this.aiScoreFail}, 建议人工重写`);
      } else if (detection.score >= this.aiScoreWarn) {
        report.verdict = 'warn';
        report.notes.push(`AI味评分 ${detection.score} ≥ ${this.aiScoreWarn}, 建议轻度润色`);
      }

      // 高频 AI 模式 top 3
      const top3 = [...detection.hits]
        .sort((a, b) => b.count - a.count)
        .slice(0, 3)
        .map(h => `${h.pattern}×${h.count}`);
      if (top3.length > 0) report.notes.push('高频 AI 模式: ' + top3.join(', '));
    } catch (e) {
      report.notes.push('AI味检测出错: ' + e.message);
    }

    // 2. 4 视角审查（可选，异步，耗 token）
    if (this.perspectiveReviewEnabled && llmCaller && chapter.content) {
      try {
        const reviewPrompt = this.methodology.buildPerspectivePrompt(chapter.content, 'all');
        const raw = await llmCaller(reviewPrompt);
        const parsed = this._safeParseJSON(raw);
        if (parsed) {
          report.perspective = parsed;
          // 任何一个视角 < 5 分则降级为 warn
          const scores = Object.entries(parsed)
            .filter(([k]) => k !== 'overall')
            .map(([, v]) => v?.score)
            .filter(s => typeof s === 'number');
          if (scores.length > 0) {
            const minScore = Math.min(...scores);
            const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
            report.notes.push(`4视角均分 ${avgScore.toFixed(1)} / 最低 ${minScore}`);
            if (minScore < 4) report.verdict = 'fail';
            else if (minScore < 6 && report.verdict === 'pass') report.verdict = 'warn';
          }
        } else {
          report.notes.push('4视角审查返回非 JSON，已忽略');
        }
      } catch (e) {
        report.notes.push('4视角审查失败: ' + e.message);
      }
    }

    // 3. 持久化报告
    if (this.persistReports) {
      try {
        const fname = `chapter_${String(chapter.number).padStart(4, '0')}_${Date.now()}.json`;
        fs.writeFileSync(
          path.join(REPORT_DIR, fname),
          JSON.stringify(report, null, 2),
          'utf-8'
        );
        // 只保留最近 30 个报告
        this._trimReports(30);
      } catch (e) {
        // 写报告失败不应影响主流程
        report.notes.push('持久化报告失败: ' + e.message);
      }
    }

    // 4. 返回包装后的章节（**绝不破坏原结构**）
    return {
      ...chapter,
      _qualityReport: report,
    };
  }

  // ------------------------------------------------------------
  // 防护层：把外部输入的"待注入设定"做安全审查
  //   这是给 /api/novel/inject-setting 路由用的，不会修改长期/短期设定
  // ------------------------------------------------------------
  async reviewIncomingPrompt({ input, worldState, reviewer }) {
    if (!this.enabled) return { allow: true, risk: 'none', reason: 'pipeline disabled' };
    if (!input || typeof input !== 'string') return { allow: false, risk: 'empty', reason: '空输入' };

    // 1. 复用现有的 PromptReviewer（已经在用）
    let baseReview = null;
    if (reviewer && typeof reviewer.reviewPrompt === 'function') {
      try {
        baseReview = await reviewer.reviewPrompt(input, {
          worldName: worldState?.name,
          characters: worldState?.cultivators?.map(c => c.name) || [],
          factions: worldState?.factions?.map(f => f.name) || [],
          events: worldState?.eventLog?.slice(-10).map(e => e.title) || [],
        });
      } catch (e) { /* ignore */ }
    }

    // 2. 4 视角审查的视角 3（知乎读者）关注人物动机
    const suspicious =
      /(背叛|降智|工具人|跪舔|无脑|圣母|NTR|绿帽|强行|无代价)/.test(input);

    let risk = 'none';
    let allow = true;
    let reasons = [];

    if (baseReview) {
      if (baseReview.risk === 'high') {
        risk = 'high';
        allow = false;
        reasons.push('与世界观冲突: ' + (baseReview.reason || ''));
      } else if (baseReview.risk === 'medium') {
        risk = 'medium';
        reasons.push('与世界观部分冲突: ' + (baseReview.reason || ''));
      }
    }

    if (suspicious) {
      risk = risk === 'high' ? 'high' : 'medium';
      reasons.push('触发毒点关键词，请人工确认是否真要此设定');
    }

    return {
      allow,
      risk,
      reason: reasons.join('; ') || '通过',
      baseReview,
      // 给前端 4 视角打分
      perspectives: {
        番茄读者: { score: suspicious ? 5 : 8, issues: suspicious ? ['节奏可能受影响'] : [] },
        起点读者: { score: baseReview?.risk === 'high' ? 3 : 7, issues: baseReview?.risk === 'high' ? ['设定冲突'] : [] },
        知乎读者: { score: suspicious ? 4 : 7, issues: suspicious ? ['可能工具人化'] : [] },
        毒点检测: { score: suspicious ? 3 : 8, issues: suspicious ? ['触发毒点关键词'] : [] },
      },
    };
  }

  // ------------------------------------------------------------
  // 工具：安全解析 JSON（处理 ```json ... ``` 包装）
  // ------------------------------------------------------------
  _safeParseJSON(text) {
    if (!text) return null;
    // 去掉 markdown 围栏
    let s = text.trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
    try { return JSON.parse(s); } catch (e) { /* try to find first {...} block */ }
    const m = s.match(/\{[\s\S]*\}/);
    if (m) {
      try { return JSON.parse(m[0]); } catch (e) { return null; }
    }
    return null;
  }

  _trimReports(maxKeep) {
    try {
      const files = fs.readdirSync(REPORT_DIR)
        .filter(f => f.startsWith('chapter_') && f.endsWith('.json'))
        .map(f => ({ name: f, mtime: fs.statSync(path.join(REPORT_DIR, f)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);
      for (const f of files.slice(maxKeep)) {
        fs.unlinkSync(path.join(REPORT_DIR, f.name));
      }
    } catch (e) { /* ignore */ }
  }
}

// 单例（默认配置）
export const qualityPipeline = new QualityPipeline();
export default QualityPipeline;
