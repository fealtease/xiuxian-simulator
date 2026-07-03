# data/methodology/ 目录说明

> 这是 oh-story-claudecode 与本项目有机融合的 **L1 方法论注入** 的可编辑层。
> MethodologyInjector 会自动读取本目录所有 .md 文件，拼接到 systemPrompt 尾部。

## 目录结构

```
data/methodology/
├── opening/        # 开篇阶段会注入到这里的方法论
├── continuation/   # 续写阶段会注入到这里的方法论
├── deslop/         # 任意阶段都会注入到这里的方法论（去 AI 化）
└── review/         # 4 视角审查用的方法论（默认不会注入 prompt，仅供审查调用）
```

## 使用规则

1. **任何 .md 文件** 都会被自动加载，文件名仅用于显示
2. **3 秒缓存** —— 修改文件后最多 3 秒内生效，无需重启
3. **字符截断** —— 所有方法论总字符数 > 1800 时会被截断（节省 token）
4. **优先级** —— data/methodology/ 下的内容会拼在内置方法论之后

## 自定义建议

- 修真开篇钩子：放在 `opening/`
- 修真伏笔技巧：放在 `continuation/`
- 自定义的"禁忌词"或"鼓励风格"：放在 `deslop/`
- 自家的"风格守则"：放在任意子目录，文件名用 `MY_STYLE.md` 即可

## 关闭方法论注入

如需临时关闭（节省 token / A/B 测试），有三种方式：
1. 改 `server/MethodologyInjector.js`：`this.enabled = false`
2. 在 `server/index.js` 中：`methodologyInjector.enabled = false`
3. 删除本目录所有文件（仅保留 README.md）
