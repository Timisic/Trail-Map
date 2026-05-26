# DeepSeek Logged-In UI Reference

日期：2026-05-25

来源：用户提供的当前登录态 DeepSeek 截图。

## Observed Layout

### Page Shell

- DeepSeek 使用深色主题。
- 左侧为固定会话侧边栏，顶部有 DeepSeek logo、搜索、侧边栏折叠按钮。
- 左侧侧边栏包含“开启新对话”按钮，并按时间分组展示历史会话。
- 左下角显示用户头像、用户名和更多菜单。
- 主对话区域居中，右侧留有页面滚动条。

### Conversation Header

- 主区域左上方显示当前会话标题。
- 标题下方显示当前模式，例如“快速模式”。
- 右上角有分享图标。

### Message Area

- 用户消息以右侧气泡形式呈现。
- AI 回答区域包含“已思考（用时 X 秒）”之类的状态行和可折叠图标。
- AI 回答正文支持 Markdown 标题、段落、列表和较长内容。
- 截图中可见二级标题“摘要”，正文自然分段。
- 页面底部附近有圆形“回到底部”按钮。

### Composer

- 输入框固定在底部中央区域。
- 输入框内部显示 placeholder，例如“给 DeepSeek 发送消息”。
- 输入框底部有模式按钮，例如“深度思考”“智能搜索”。
- 输入框右侧有附件按钮和发送按钮。

### Existing Floating Controls

- 右侧中下位置已有 DeepSeek 自带浮动按钮。
- 页面右侧还有滚动条和回到底部按钮。

## Product Implications

### Mascot Placement

- 默认猫 mascot 不应放在极右下角，因为会和 DeepSeek 自带浮动按钮、回到底部按钮、输入框右侧按钮冲突。
- 推荐默认放在右侧抽屉关闭时的右下区域上方，但要避开输入框和 DeepSeek 自带浮动按钮。
- 更稳的默认策略：贴近右边缘但位于输入框上方约 160-220px，且支持用户拖动。
- 需要记住站点级位置，避免用户每次都重新移动。

### Drawer Placement

- 右侧抽屉展开后应覆盖或推开主对话区域的一部分，但不应遮住左侧 DeepSeek 会话列表。
- 抽屉宽度应避免完全遮挡输入框，建议以 360-460px 作为 MVP 范围。
- 抽屉打开时，mascot 可以变为贴附在抽屉边缘的收起/状态入口。

### Message Extraction Anchors

开发时应优先识别以下页面元素语义，而不是依赖截图坐标：

- 当前会话标题。
- 用户消息气泡。
- AI 回答容器。
- AI 思考状态行。
- Markdown 正文容器。
- 页面滚动容器。
- 输入 composer。

### Jump-Back Behavior

- 消息级回跳应滚动到对应用户消息气泡或 AI 回答容器。
- 如果 AI 回答中能匹配到标题或段落文本，再做片段级高亮。
- 不应滚动到输入框或 DeepSeek 自带“回到底部”控件附近后停止。

### Long Conversation Import

- DeepSeek 登录态页面存在左侧历史会话列表和主对话滚动容器。
- 当前页面导入时需要区分浏览器页面滚动和主对话内容滚动。
- 导入当前页面时可以尝试加载当前会话可加载的历史，但实时监听期间不应主动打断用户滚动位置。

## Open QA Need

- 仍需要开发时用真实浏览器检查 DOM selector，因为截图只能提供视觉结构，不能确认元素属性。
- 长对话分享样例已记录在 `docs/testing/deepseek-sample-conversations.md`，但仍需要在真实登录态页面验证历史加载和回跳。
