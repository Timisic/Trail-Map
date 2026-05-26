# DeepSeek Sample Conversations

日期：2026-05-25

这些链接用于后续开发和手动 QA，重点验证 DeepSeek 分享页/当前页解析、用户问题节点生成、双分类/精简、Markdown/表格证据预览和回跳相关能力。

## Samples

| 场景 | 链接 | 用途 |
| --- | --- | --- |
| 短对话 | https://chat.deepseek.com/share/8iiw8snyk46p86v0y9 | 快速验证基本解析链路：用户问题、AI 回答、本地问题节点、双分类/精简字段、消息级来源。 |
| Markdown / 表格回答 | https://chat.deepseek.com/share/1ori4hix5mzwdaxhji | 验证 Markdown 标题、列表、表格文本可作为本地证据预览保留，不生成正式回答节点。 |
| 长对话 | https://chat.deepseek.com/share/x3ttrni419i7r83ltz | 测试较长历史、滚动加载、较多轮问答下的性能、节点去重和导图拥挤度。 |

## Still Needed

- 当前登录态 DeepSeek 页面样例：用于测试插件在真实当前会话页面中的 DOM 抽取和消息级回跳。

## QA Notes

- 分享链接导入属于 best-effort，不应作为唯一导入路径。
- 如果分享链接解析失败，插件应提示用户打开链接页面后使用“导入当前页面”，或改用粘贴文本导入。
- 这些样例优先用于验证用户问题捕获、归一化、双分类/精简字段、结构生成和导出；DeepSeek API 只评估问题分类与精简质量。
