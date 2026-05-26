# DeepSeek Sample Conversations

日期：2026-05-25

这些链接用于后续开发和手动 QA，重点验证 DeepSeek 分享页/当前页解析、节点生成、Markdown/表格保真和回跳相关能力。

## Samples

| 场景 | 链接 | 用途 |
| --- | --- | --- |
| 短对话 | https://chat.deepseek.com/share/8iiw8snyk46p86v0y9 | 快速验证基本解析链路：用户问题、AI 回答、问题节点、回答关键点、消息级来源。 |
| Markdown / 表格回答 | https://chat.deepseek.com/share/1ori4hix5mzwdaxhji | 验证 Markdown 标题、列表、表格文本保真，以及“表格内容/结果数据”类节点生成。 |
| 长对话 | https://chat.deepseek.com/share/x3ttrni419i7r83ltz | 测试较长历史、滚动加载、较多轮问答下的性能、节点去重和导图拥挤度。 |

## Still Needed

- 当前登录态 DeepSeek 页面样例：用于测试插件在真实当前会话页面中的 DOM 抽取和消息级回跳。

## QA Notes

- 分享链接导入属于 best-effort，不应作为唯一导入路径。
- 如果分享链接解析失败，插件应提示用户打开链接页面后使用“导入当前页面”，或改用粘贴文本导入。
- 第一轮实现使用 mock 输出和本地规则；这些样例优先用于验证抽取、归一化、结构生成和导出，不要求真实模型质量。
