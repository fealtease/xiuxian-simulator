# 修真世界模拟器 (AI 修仙小说生成器)

> 一个由多 Agent 协作驱动的 AI 修真世界模拟器。在浏览器里搭世界、造门派、立角色，让 LLM 真正「写」出一本有伏笔、有节奏、不掉链子的修仙小说。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Vue 3](https://img.shields.io/badge/Vue-3.4-42b883)](https://vuejs.org/)
[![Node](https://img.shields.io/badge/Node-%E2%89%A518-339933)](https://nodejs.org)
[![OpenAI Compatible](https://img.shields.io/badge/LLM-OpenAI%20Compatible-412991)](https://openai.com)

---

> ## 📜 版权声明 ©
>
> **Copyright (c) 2026 贺成成 (Hè Chéngchéng)** — GitHub: [@fealtease](https://github.com/fealtease)
>
> 本项目基于 [MIT License](./LICENSE) 开源。
> **作者保留一切著作权**；LICENSE 仅为非商业与学习用途的有限许可。
> 未经作者书面授权：
> - 禁止将本仓库代码用于任何商业产品的训练数据集
> - 禁止在未标注原作者与本仓库链接的情况下进行代码再分发
> - **Original repo: https://github.com/fealtease/xiuxian-simulator**
>
> 使用本项目即视为同意上述条款。

---

## ✨ 项目亮点

- **多 Agent 协作架构**：世界 / 角色 / 门派 / 作者 四个 Agent 串行 + 互校对
- **质量流水线**：草稿 → 审稿 → 扩写 → 注入写作方法论 → 终稿
- **可持续生成**：保留伏笔、人物弧光、世界状态，支持长篇连载
- **可玩性强**：实时切换主角视角、干预剧情走向、自定义设定
- **多模型兼容**：支持 OpenAI / DeepSeek / 月之暗面 / 智谱等 OpenAI 兼容接口

---

## 🎬 项目演示

> 启动后，可以看到 4 个 Agent 在后台协作：世界 Agent 生成地图和势力、角色 Agent 分配属性和动机、门派 Agent 编织恩怨情仇、作者 Agent 在三者基础上落笔成章。

```
┌─ 世界 Agent ─┐    ┌─ 角色 Agent ─┐    ┌─ 门派 Agent ─┐    ┌─ 作者 Agent ─┐
│ 生成地图    │───▶│ 立人物       │───▶│ 编势力       │───▶│ 写正文       │
│ 排灵气潮汐  │    │ 设动机       │    │ 埋伏笔       │    │ 注入方法论   │
└─────────────┘    └──────────────┘    └──────────────┘    └──────────────┘
                                          ▲                    │
                                          └──── 审稿 + 扩写 ───┘
```

---

## 🛠 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | Vue 3 (Composition API) + Vite + Axios |
| 后端 | Node.js + Express (ESM) |
| AI 编排 | 原生多 Agent 串行调用 + 异步质量流水线 |
| LLM 接入 | OpenAI 官方 / 兼容协议（DeepSeek、Kimi、GLM、Qwen） |
| 桌面打包 | Electron + electron-builder + NSIS |
| 持久化 | 本地 JSON (saves.json / current_world.json) |

---

## 📂 目录结构

```
xiuxian-simulator/
├── src/                       # 前端 (Vue 3)
│   ├── components/            # 12 个业务面板 (角色/门派/编年史/视角切换...)
│   ├── services/api.js        # 与后端交互
│   └── store/worldState.js    # 世界状态管理
├── server/                    # 后端 (Node.js ESM)
│   ├── index.js               # Express 入口
│   ├── NovelWorldGenerator.js # 世界+角色+门派编排
│   ├── PromptManager.js       # Prompt 模板管理
│   ├── PromptReviewer.js      # 审稿 Agent
│   ├── Expander.js            # 扩写 Agent
│   ├── QualityPipeline.js     # 草稿→审稿→扩写→注入→终稿
│   ├── MethodologyInjector.js # 写作方法论注入
│   └── ...
├── electron/                  # 桌面端壳
├── data/methodology/          # 写作方法论素材
│   ├── opening/               # 开篇钩子
│   ├── continuation/          # 伏笔与悬念
│   └── deslop/                # 24 种 AI 写作模式
├── index.html                 # Vite 入口
├── vite.config.js
├── package.json
├── installer.nsi              # NSIS 安装脚本
├── .env.example               # 环境变量模板
└── LICENSE                    # MIT
```

---

## 🚀 快速开始

### 1. 准备环境

- **Node.js ≥ 18** ([下载地址](https://nodejs.org))
- 一个 OpenAI 兼容 API Key（推荐 [DeepSeek](https://platform.deepseek.com/) 或 [月之暗面](https://platform.moonshot.cn/)，性价比高）

### 2. 安装依赖

```bash
git clone https://github.com/你的用户名/xiuxian-simulator.git
cd xiuxian-simulator
npm install
```

### 3. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env，填入 OPENAI_API_KEY
```

如果你用 DeepSeek：
```env
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxx
OPENAI_API_BASE=https://api.deepseek.com/v1
OPENAI_MODEL=deepseek-chat
```

### 4. 启动开发模式（推荐）

打开两个终端：

```bash
# 终端 1：启动后端 (http://localhost:3001)
npm run server

# 终端 2：启动前端 (http://localhost:5173)
npm run dev
```

浏览器打开 `http://localhost:5173` 即可。

### 5. 桌面端打包（可选）

```bash
# Windows 64 位安装包输出到 release/
npm run dist
```

---

## 🎮 使用指南

| 操作 | 位置 |
| --- | --- |
| 创建新世界 | 顶部「世界管理」面板 |
| 注入设定（自定义天道规则） | 「设定注入」面板 |
| 调整主角 / NPC | 「角色面板」 |
| 编织门派关系 | 「门派面板」 |
| 切换视角（多主角） | 顶部视角切换器 |
| 实时直播 + 弹幕 | 「直播浮层」 |
| 查看审稿与扩写日志 | 「调试面板」 |
| 选 API 模型 / Key | 「API 设置」 |

写作方法论位于 `data/methodology/`，可按需扩展 `*.md` 文件。

---

## 🧠 核心实现：多 Agent 编排

`server/QualityPipeline.js` 是核心。它的执行顺序：

1. **草稿阶段**：`NovelWorldGenerator` 串行调用 世界 Agent → 角色 Agent → 门派 Agent → 作者 Agent
2. **审稿阶段**：`PromptReviewer` 检查伏笔一致性、人物动机、套路化表达
3. **扩写阶段**：`Expander` 对薄弱段落扩写，增强沉浸感
4. **注入阶段**：`MethodologyInjector` 把 `data/methodology/*.md` 作为方法论塞入 prompt
5. **终稿阶段**：落盘 + 状态持久化 (`data/saves.json`)

如果审稿不通过，会进入**自动重写循环**，最多 3 次。

---

## ⚠️ 安全提示

- **永远不要**提交 `.env` 到 Git（含真实 API Key）
- **永远不要**把 `node_modules/` 提交到仓库
- **生成的内容**可能受 API 提供商的内容政策约束，请合理使用
- 默认 token 限额保守，可在 `.env` 中按需调高

---

## 📜 License

本项目基于 [MIT](./LICENSE) 开源。

Copyright (c) 2024–present 贺成成

---

## 🙏 致谢

- 灵感来自 Andrej Karpathy 的 *vibe coding* 理念
- 写作方法论沉淀自网文创作社区
- 致敬所有把 AI 当成「写作杠杆」而非「写作替代品」的尝试
