# Tree MVP

Tree MVP 当前工作树的主线是 **AI 阅读对话实验平台**：通过本地静态页面 + 轻量 Node 后端，在 mock DeepSeek 对话界面上跑被试实验，随机分配有/无插件条件，记录答题内容、检索反应时、问卷和插件使用日志。

注意：当前实验不依赖真实 Chrome 插件。仓库中仍保留早期 Chrome 插件 MVP 代码和文档，用于历史参考或后续扩展，但它不是本轮被试实验的运行前提。

## 快速启动实验平台

推荐直接运行：

```bash
npm install
npm run experiment:start
```

脚本会自动：

1. 构建前端和实验服务端。
2. 启动本地实验服务器。
3. 在 macOS 上自动打开被试页面。

默认地址：

- 被试页面：<http://localhost:4173/experiment.html>
- 管理页面：<http://localhost:4173/admin>
- 管理口令：`reading_trail_map`
- 本地数据目录：`data/experiment/`

如果 4173 或附近端口已被同一个实验平台后端占用，脚本会通过 `/api/health` / 管理 API 指纹确认后直接复用，不再重复启动；如果只是静态预览或其他服务占用，脚本会自动改用下一个可用端口，并在终端打印实际地址。

停止服务器：在终端按 `Ctrl+C`。

如果要换端口或管理口令：

```bash
PORT=4276 EXPERIMENT_ADMIN_PASSCODE=reading_trail_map npm run experiment:start
```

如果不想自动打开浏览器：

```bash
OPEN_BROWSER=0 npm run experiment:start
```

如果确认想另起一个新实例而不是复用已有实验平台：

```bash
EXPERIMENT_FORCE_NEW=1 npm run experiment:start
```

如需清空本地测试数据后重新开始：

```bash
rm -rf data/experiment
npm run experiment:start
```

> 注意：清空 `data/experiment` 会删除本地已收集的被试记录，仅用于测试环境。


## 云服务器部署（trail.timisic.cc）

部署形态：**Vite 静态页面 + Node 实验后端同源服务 + Nginx 反向代理**。前端页面、`/api/*`、`/admin` 都走同一个域名，所以不需要额外 CORS 配置。Node 进程在服务器上只监听 `127.0.0.1:4173`，公网只暴露 Nginx 的 80/443。

默认域名已经写入脚本：`trail.timisic.cc`。首次真正部署前，需要先准备：

1. 一台 Ubuntu 云服务器（建议 22.04/24.04），安全组打开 80 和 443。
2. DNS 中给 `trail.timisic.cc` 添加 A/AAAA 记录指向服务器公网 IP。
3. 管理员口令当前固定为：`reading_trail_map`，用于保护 `/admin` 和导出接口。

### 首次初始化服务器

如果 DNS 还没生效，可以先不申请 HTTPS：

```bash
DEPLOY_HOST=root@<server-ip> \
npm run deploy:setup
```

如果 DNS 已经指到服务器，并且要同时配置 HTTPS：

```bash
DEPLOY_HOST=root@<server-ip> \
ENABLE_TLS=1 \
CERTBOT_EMAIL='<你的邮箱>' \
npm run deploy:setup
```

初始化会安装 Node.js、Nginx、systemd 服务，写入：

- 应用目录：`/opt/tree-mvp-experiment`
- 数据目录：`/var/lib/tree-mvp-experiment`
- 环境文件：`/etc/tree-mvp-experiment.env`
- systemd 服务：`tree-mvp-experiment`
- Nginx 站点：`trail.timisic.cc`

> 注意：`/etc/tree-mvp-experiment.env` 内含 `EXPERIMENT_ADMIN_PASSCODE=reading_trail_map`，权限会设置为 0600。若之后要改口令，可重新运行 `DEPLOY_ADMIN_PASSCODE=新口令 npm run deploy:setup` 或直接编辑服务器上的环境文件后重启服务。

### 一键构建并更新部署

每次本地改完代码后运行：

```bash
DEPLOY_HOST=root@<server-ip> npm run deploy:update
```

该命令会在本地依次执行测试、类型检查、构建，然后把 `dist/` 和 `server-dist/` 打包上传，切换远端 release，并重启 systemd 服务。

可选：临时跳过测试或类型检查（不推荐正式收数前使用）：

```bash
SKIP_TESTS=1 SKIP_TYPECHECK=1 DEPLOY_HOST=root@<server-ip> npm run deploy:update
```

### 部署后检查

```bash
DEPLOY_DOMAIN=trail.timisic.cc npm run deploy:check
```

应能访问：

- 被试页：<https://trail.timisic.cc/experiment.html>
- 管理页：<https://trail.timisic.cc/admin>
- 健康检查：<https://trail.timisic.cc/api/health>

如果还没有 HTTPS，可临时检查 HTTP：

```bash
DEPLOY_SCHEME=http DEPLOY_DOMAIN=trail.timisic.cc npm run deploy:check
```

### 回滚与数据备份

回滚到上一个 release：

```bash
DEPLOY_HOST=root@<server-ip> npm run deploy:rollback
```

把服务器上的实验数据备份到本地 `backups/`：

```bash
DEPLOY_HOST=root@<server-ip> npm run deploy:backup
```

管理端导出仍然在页面内完成：访问 `/admin`，输入管理员口令后可导出分析 CSV、原始 JSON 和报酬核验 CSV。请只通过 HTTPS 访问管理页，且不要把管理员口令分享给被试。

## 实验平台流程

被试侧完整流程如下：

1. **注册信息**：填写昵称、性别、年龄、专业。
2. **随机分组**：平台注册时自动分配条件；一组无插件，一组有插件。被试 ID 不是简单的 01/02，而是随机可读编号。
3. **插件介绍**：仅有插件组显示，提示可以通过“打开导图”查看问题结构。
4. **10 分钟熟悉阶段**：被试阅读 AI 辅助阅读文献的对话。该阶段强制满 10 分钟后自动进入答题；不提供提前答题按钮。
5. **4 道检索题**：每题依次经过：
   - 题目页：显示当前问题，点击“跳转到对话页面”。
   - 对话页：被试在 mock 对话中寻找答案；有插件组可打开导图。
   - 作答页：点击“作答问题”后进入，页面会同时展示原始问题和答题框。
6. **反应时记录**：每题记录从点击“跳转到对话页面”到点击“作答问题”的时间。
7. **问卷**：
   - 无插件组：只填写回溯体验量表。
   - 有插件组：填写回溯体验量表 + SUS 系统可用性量表。
8. **完成页**：显示实验编号和北京时间完成时间，提示等待数据完整性与有效性检查。

### 刷新、恢复与多人使用

- 同一浏览器刷新页面时，会优先用本机 `localStorage` 中保存的实验编号和 token 恢复该被试进度；所以已完成的被试刷新后仍会看到“实验完成”，这是为了避免重复提交。
- 不同设备、不同浏览器或不同无痕窗口的本地会话互相隔离；服务端每个被试也按独立 JSON 文件保存，不会因为多人同时访问同一网址而共用同一个进度。
- 如果同一台电脑要给下一位被试使用，在完成页点击“新的被试开始实验”，会清除本机保存的会话并回到注册页，不会删除服务端数据。
- 如果被试之前关闭了页面，可在注册页的“已有实验编号？”区域输入实验编号继续实验。

管理端用于查看被试状态、标记数据有效性，并导出：

- 分析 CSV
- 原始 JSON
- 报酬核验 CSV

## 当前实验内容

实验题目共 4 道：

1. 你在做PPT时，想用一句话概括双人阈值公共物品博弈实验的行为机制。
2. 在组会报告中，同门对公共物品博弈的“回报规则”不理解，请用一句话解释。
3. 你在给导师讲解这篇文章的结果时，导师不了解图2中“完全合作”的意义，请用一句话说明“完全合作”的内涵。
4. 你在思考这篇文章结果是否可以用在其他领域，想找到关于“基尼系数下降”方面的启示。

实验导图当前使用四个阅读结构维度：

- 概述与引言
- 方法与实验
- 数据与结果
- 讨论与迁移

以及四个提问方式维度：

- 宽泛概览
- 聚焦追问
- 剖析批判
- 拓展迁移

## 常规开发命令

```bash
npm test
npm run typecheck
npm run build
```

页面入口壳统一放在 `pages/`：

- `pages/experiment.html`：被试实验入口
- `pages/mock-deepseek.html`：mock DeepSeek 独立演示入口
- `pages/options.html`：历史 Chrome 插件配置页入口
- `pages/demo.html` / `pages/index.html`：早期演示入口

构建产物输出到 `dist/`；Vite 会把页面入口构建到 `dist/pages/`。实验服务端会继续兼容 `/experiment.html`，所以快速启动脚本打印的被试地址不变。实验服务端构建输出到 `server-dist/`。

Chrome 开发者模式加载未打包扩展时选择 `dist/` 目录。

## 历史 Chrome 插件 MVP 范围

- 平台：仅支持 DeepSeek。
- 入口：DeepSeek 页面内默认猫宠物入口，打开轻量半透明浮窗。
- 阅读脉络图：节点展示用户原始提问，支持 raw/refined 显示。
- 跳转：导图节点回跳到 DeepSeek 中对应的用户原始提问，并尽量让紧随其后的 AI 回答上下文出现在视野内。
- 存储：本地优先保存导图、必要消息快照和来源锚点。
- 导出：Markdown 和 PNG；OPML 作为后续 stretch goal。

DeepSeek API 配置读取 `.env`；`.env` 不进入版本库。API 请求只应包含需要处理的用户原始问题和文献/会话标题，不包含完整 AI 回答或整段对话。

## 手动验收主线：插件

1. 打开 DeepSeek 当前会话页。
2. 点击页面右下角猫入口，创建或绑定文献会话。
3. 点击“导入当前页”；长对话需要完整历史时，显式触发深度捕获并等待进度完成。
4. 打开 `chrome-extension://<extension-id>/pages/options.html` 查看横向导图。
5. 点击任意问题节点，确认 Chrome 切回 DeepSeek，滚动到对应用户原始提问并出现黄色高亮；若页面空间允许，应同时看到紧随其后的 AI 回答上下文。

重点回归行为：

- raw/refined 两种显示模式点击同一问题节点，都回跳到同一个用户原始提问。
- 左侧维度按钮只改变节点明暗，不隐藏节点、不改变模块布局。

## 文档

- [Map Decisions](docs/map-decisions.md)
- [PRD](docs/prd.md)
- [Context Glossary](CONTEXT.md)
- [Competitive And Interview Notes](docs/research/competitive-and-interview-notes.md)
- [Mascot And Map Brief](docs/ui/mascot-and-map-brief.md)
- [DeepSeek Sample Conversations](docs/testing/deepseek-sample-conversations.md)
- [DeepSeek Logged-In UI Reference](docs/testing/deepseek-logged-in-ui-reference.md)
- [Source Jump Anchors](docs/testing/source-jump-anchors.md)
- [Local Issue: Ready For Agent](docs/issues/001-tree-mvp-prd.md)

## 仓库状态

当前仓库已包含静态页面实验平台、轻量 Node 实验后端、Vitest 回归测试，以及早期 Chrome 扩展 MVP / DeepSeek API 问题分类链路等历史能力。当前实验主线优先看 `pages/`、`src/experiment/`、`src/mockDeepseek/`、`server-dist/` 与 `scripts/start-experiment.sh`。
