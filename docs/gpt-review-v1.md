
# 结论

当前问题的主因在 **抽取契约 + `modelApplier` 接受策略**，展示层只是放大了问题。

`src/model/deepseekClient.ts` 现在明确要求“每个用户问题如果对应回答包含多个主题，应输出 3–8 个 nodes”，这会鼓励模型把一轮回答拆成多个横向分支；`src/domain/modelApplier.ts` 又会把同一个 `questionTurnId` 下的多个 model nodes 直接 `flatMap` 成多个顶层节点，只做基于 `dimension + intent + refinedText + turnId + conversationId` 的窄口径 top-level 去重，无法处理“同一句 sourceQuote 被包装成多个标题”的情况。  

建议的产品方向是：**默认回到视觉 mind-map，但使用“六维度分区 + 聚合卡片 + 隐藏计数”的 compact mind-map；数据层先合并重复节点，展示层再做保底 cap。** options 页保留现有 reading-outline 作为“详细列表/阅读模式”，默认视图改为 compact map。现有 `NodeSourceRef` 已有 `rawSnapshot` 和 `textAnchor`，`ReadingTrailNode` 已有 `needsMergeConfirmation`，MVP 阶段可以先不做大 schema migration。

# 1. 应改的架构边界

| 边界                                         | 职责              | 具体处理                                                                      |   |               |
| ------------------------------------------ | --------------- | ------------------------------------------------------------------------- | - | ------------- |
| `deepseekClient.ts` prompt/contract        | 第一层约束，减少模型乱拆    | 从“3–8 nodes”改成“默认 1–2 个主节点，最多 3 个；同一 sourceQuote 只能服务一个节点；细节进入 keyPoints” |   |               |
| `contracts.ts`                             | 约束模型输出语义        | 继续保持现有字段即可；可选新增 `importance?: 1                                           | 2 | 3`，但第一阶段不必强依赖 |
| `modelApplier.ts`                          | **最终准入层**       | 增加 source-span 去重、同义标题合并、keyPoints 去重、per-question/per-dimension hard cap |   |               |
| `mapGenerator.ts` / `keyPoints.ts`         | 本地兜底生成          | 继续作为 fallback，但复用同一套 child dedupe，避免 bullet/paragraph 重复                  |   |               |
| `mapPresentation.ts`                       | 展示 shaping      | 保留 outline cap；新增 map overview cap 与排序/隐藏计数                               |   |               |
| `options/main.tsx` + `styles.css`          | 视觉 mind-map     | 新增默认 compact mind-map 组件；现有 reading-outline 变成“列表/详情”模式                   |   |               |
| `content/index.ts` / `deepseek/adapter.ts` | source jump 稳定性 | 不改核心跳转链路，只做回归测试                                                           |   |               |

# 2. 具体改造方案

## 2.1 修改模型提示词：停止鼓励“横向拆爆”

当前 `generateMapWithDeepSeek()` 的 system/user prompt 让模型“把一轮长回答拆成多个横向分支”，且规则要求“每个用户问题如果对应回答包含多个主题，应输出 3–8 个 nodes”。这是节点爆炸的直接诱因。

建议把规则改成：

```ts
extractionRules: [
  "每个用户问题默认输出 1 个 node；只有当回答中存在明确不同的高价值主题时才输出 2-3 个 nodes，硬上限 3。",
  "同一 questionTurnId 下，同一 dimension 最多 1 个 node；相近主题必须合并为同一个 node。",
  "sourceQuote 必须是助手回答中的连续原文，8-80 字；同一个 sourceQuote 不得被多个 nodes 或多个 sibling keyPoints 重复使用。",
  "refinedQuestion 写成 8-18 字的聚合标题，表达一个 top-level claim / meaningful subclaim；不要把短语、术语、句子碎片单独成节点。",
  "keyPoints 每个 node 1-3 个；用于承载细节、证据、限定条件。能作为同一 claim 的细节必须放入 keyPoints，不要升级成 node。",
  "如果多个候选节点依赖同一句 sourceQuote，只保留最能概括该句的一个 node，其余信息合并进 keyPoints。",
  "低价值内容不输出：寒暄、重复解释、过渡句、仅改写用户问题的句子、没有独立信息增量的短语。"
]
```

`outputSchema` 也要改文案：

```ts
nodes: [
  {
    questionTurnId: "用户问题 turn id",
    dimension: "概述|方法|实验|结果|讨论|应用",
    intent: "看懂|理清|评判|会用",
    refinedQuestion: "8-18 字聚合标题",
    sourceQuote: "助手回答中唯一、连续、可定位的证据原文",
    keyPoints: [
      {
        text: "1 个细节/证据/限定条件，避免和 sibling 同义",
        sourceQuote: "不得与 sibling 或 parent 完全相同，除非只有一个 keyPoint"
      }
    ]
  }
]
```

同时在 `normalizeModelNodes()` 中增加轻量清洗：空标题丢弃，`refinedQuestion` 截到 36 字，`keyPoints` 先截到 3 个，过短或和标题完全相同的 keyPoint 丢弃。现有 `normalizeModelNodes()` 已经负责过滤合法 `dimension`、`intent`、`questionTurnId`，适合扩展这些规则。

## 2.2 新增 `src/domain/nodeDedupe.ts`：把重复控制放到 domain 层

不建议把去重只放在 `mapPresentation.ts`。展示层 cap 只能隐藏混乱，导出 Markdown、PNG、后续同步和批注仍会继承重复数据。`modelApplier.ts` 是模型输出进入 reading trail map 的准入点，应做强去重；`mapGenerator.ts` 的本地兜底也应复用同一 helper。当前 `generateReadingTrailMap()` 已经会合并相似问题并标记 `needsMergeConfirmation`，但 answer child 只按 `rawText` 精确归一去重，source-span 重复和同义文本仍会漏掉。 

建议新增：

```ts
// src/domain/nodeDedupe.ts

export const MAX_MODEL_BRANCHES_PER_QUESTION = 3;
export const MAX_MODEL_BRANCHES_PER_DIMENSION = 1;
export const MAX_MODEL_KEYPOINTS_PER_NODE = 3;

export function normalizedSemanticText(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/[，。！？；：、,.!?;:()[\]（）【】"'“”‘’]/g, "")
    .trim()
    .toLowerCase();
}

export function sourceSpanKey(ref?: NodeSourceRef): string | undefined {
  if (!ref) return undefined;
  const anchor = ref.textAnchor;
  if (typeof anchor?.start === "number" && typeof anchor?.end === "number") {
    return `${ref.locator.conversationId}:${ref.turnId}:${anchor.start}:${anchor.end}`;
  }
  const quote = normalizedSemanticText(anchor?.exact ?? ref.rawSnapshot ?? "");
  return quote.length >= 8 ? `${ref.locator.conversationId}:${ref.turnId}:${quote}` : undefined;
}

export function semanticSimilarity(left: string, right: string): number {
  // 复用 mapGenerator 里的 char bigram / jaccard 思路，抽出来给 modelApplier 和 mapGenerator 共用。
}

export function areDuplicateNodes(a: ReadingTrailNode, b: ReadingTrailNode): boolean {
  const aSpan = sourceSpanKey(a.sourceRefs[0]);
  const bSpan = sourceSpanKey(b.sourceRefs[0]);
  if (aSpan && bSpan && aSpan === bSpan) return true;

  const sameTurn = a.sourceRefs[0]?.turnId && a.sourceRefs[0]?.turnId === b.sourceRefs[0]?.turnId;
  const titleScore = semanticSimilarity(a.refinedText || a.title, b.refinedText || b.title);
  const quoteScore = semanticSimilarity(a.sourceRefs[0]?.rawSnapshot ?? "", b.sourceRefs[0]?.rawSnapshot ?? "");
  return Boolean(sameTurn && (titleScore >= 0.78 || quoteScore >= 0.82));
}

export function dedupeChildren(children: ReadingTrailNode[]): ReadingTrailNode[] {
  // 优先 sourceSpanKey，再按 semantic text；重复时合并 sourceRefs，保留信息量更高的 title/refinedText。
}

export function dedupeTopLevelReadingNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  // 替代 modelApplier.ts 里的 dedupeTopLevelNodes。
}
```

关键点：`sourceSpanKey()` 优先使用 `textAnchor.start/end`。因为 `createTextAnchor()` 已经会解析 quote 并生成 `exact/prefix/suffix/start/end`，它比单纯比较 `sourceQuote` 字符串更稳定；同一句原文被模型换一种摘要文本包装，也会落在同一个 source span。 

## 2.3 改 `modelApplier.ts`：先合并，再 cap，再落库

当前 `applyModelMapResponse()` 逻辑是：

1. 按 `questionTurnId` 收集 model nodes；
2. 对每个已有 question node，用 `modelNodes.map()` 生成多个顶层节点；
3. 最后 `dedupeTopLevelNodes()`，但 key 包含 `dimension`、`intent`、`refinedText`，所以同一句 sourceQuote 被不同标题/维度包装时不会合并。 

建议调整成：

```ts
export function applyModelMapResponse(...) {
  if (!response.usedModel || response.nodes.length === 0) return nodes;

  const modeledNodes = nodes.flatMap((node) => {
    if (node.type !== "question") return node;

    const modelNodes = ...;
    if (!modelNodes?.length) return node;

    const answerTurn = ...;

    const candidates = modelNodes.map((modelNode, index) =>
      applyModelNode(node, modelNode, index, source, answerTurn ?? questionTurn)
    );

    return compactModelBranchesForQuestion(candidates);
  });

  return dedupeTopLevelReadingNodes(modeledNodes);
}
```

新增 `compactModelBranchesForQuestion()`：

```ts
function compactModelBranchesForQuestion(candidates: ReadingTrailNode[]): ReadingTrailNode[] {
  const mergedBySpan = mergeDuplicateNodes(candidates);
  const mergedChildren = mergedBySpan.map((node) => ({
    ...node,
    children: dedupeChildren(node.children).slice(0, MAX_MODEL_KEYPOINTS_PER_NODE)
  }));

  return capBranchesByQuestion(mergedChildren, {
    maxTotal: MAX_MODEL_BRANCHES_PER_QUESTION,
    maxPerDimension: MAX_MODEL_BRANCHES_PER_DIMENSION
  });
}
```

合并规则：

* **同一 `sourceSpanKey`：安全合并。** 选择更短、更像聚合标题的节点作为 parent；其他节点的标题如果有信息增量，降级成 keyPoint。
* **同一 turn + 高标题相似度：合并。** 标题相似度高于 0.78 或 quote 相似度高于 0.82 时合并。
* **不同 source span + 不同 dimension：保留。** 这是防止过度合并的重要护栏。
* **无法定位 quote 的节点降权。** `rawSnapshot` 为空或 `textAnchor` 为空时，不作为优先节点；只有在节点数不足时保留。

`createModelChild()` 也要改：当前 child id 用 `${parent.id}:${index}:${point.text}`，重复 keyPoint 只要 index 不同就会不同。建议改成使用 source span 或 normalized text：

```ts
id: makeId("model_a", `${parent.id}:${sourceSpanKey(ref) ?? normalizedSemanticText(point.text)}`)
```

这里需要先构造 `ref`，再生成 id。

`applyModelNode()` 里的 `modelNode.keyPoints.slice(0, 5)` 应改为 `slice(0, MAX_MODEL_KEYPOINTS_PER_NODE)`，并放到 `dedupeChildren()` 之后。

## 2.4 改 `mapGenerator.ts` 与 `keyPoints.ts`：本地兜底也不能制造碎节点

本地规则 `extractKeyPoints(answer, limit = 4)` 会从结构化行、表格提示、短段落中收集 points，再做大小写级别的 `unique()`；它无法发现“bullet 与 paragraph 表达同一句”或“同一 anchor 的重复”。

建议：

1. `extractKeyPoints()` 的默认 limit 从 4 改成 3。
2. 在 `createAnswerNodes()` 生成 textAnchor 后调用 `dedupeChildren()`。
3. `mergeAnswerChildren()` 从 `normalizeForHash(child.rawText)` 改成 source-span + semantic 去重。
4. 只在本地 fallback 中保留“表格内容/结果数据”这个 synthetic point，且一个 answer 只允许一个。

修改点：

```ts
function createAnswerNodes(...): ReadingTrailNode[] {
  const children = extractKeyPoints(answer.markdown ?? answer.text, 3).map(...);
  return dedupeChildren(children);
}

function mergeAnswerChildren(question, source, answer) {
  question.children = dedupeChildren([
    ...question.children,
    ...createAnswerNodes(...)
  ]);
  question.state = "已完成";
}
```

这样即使模型不可用，本地规则也不会把相近句子扩成多个子节点。

# 3. 保留 mind-map 的 UI 方案

当前 `options/main.tsx` 只渲染 `reading-outline`，`DimensionSection` 以列表行展示维度、顶层 node 和 child chips；`mapPresentation.ts` 已经提供默认 top-level 4、children 2、expanded children 5 的 cap。 

建议 options 页变成双视图：

* 默认：`map`，compact mind-map overview。
* 备用：`tree`，现有 reading-outline 作为详细阅读/批注模式。

`types.ts` 已经有 `MapViewMode = "tree" | "map"`，content 侧也已有 `viewMode: "map"`，因此 options 页可以复用这个概念。 

## 3.1 `options/main.tsx` 新增状态与切换

```tsx
const [viewMode, setViewMode] = useState<MapViewMode>("map");
```

topbar controls 新增：

```tsx
<div className="view-switch" role="group" aria-label="切换视图">
  <button
    className={viewMode === "map" ? "active" : ""}
    aria-pressed={viewMode === "map"}
    onClick={() => setViewMode("map")}
  >
    导图
  </button>
  <button
    className={viewMode === "tree" ? "active" : ""}
    aria-pressed={viewMode === "tree"}
    onClick={() => setViewMode("tree")}
  >
    列表
  </button>
</div>
```

渲染改为：

```tsx
{selected ? (
  viewMode === "map" ? (
    <MindMapOverview
      session={selected}
      visibleDimensions={visibleDimensions}
      expandedDimensions={expandedDimensions}
      onToggleExpanded={toggleDimensionExpanded}
      onJump={jumpToNode}
    />
  ) : (
    <section className="reading-outline" aria-label="阅读脉络列表">
      ...
    </section>
  )
) : (
  <p className="empty">暂无会话</p>
)}
```

## 3.2 新增 `MindMapOverview` 组件

建议视觉结构：

```tsx
function MindMapOverview(...) {
  return (
    <section className="mind-map-overview" aria-label="阅读脉络思维导图">
      <button className="map-center" onClick={...}>
        <strong>{session.title}</strong>
        <span>{countVisiblePresentationNodes(...)} 个可见节点</span>
      </button>

      <div className="map-branch-grid">
        {visibleDimensions.map((dimension) => (
          <MapDimensionBranch ... />
        ))}
      </div>
    </section>
  );
}
```

`MapDimensionBranch`：

* 每个维度是一张 branch card，保留 mind-map 的“中心主题 → 六维度 → 节点”整体结构。
* 每个维度默认显示最多 3 个顶层节点。
* 每个顶层节点只显示标题 + 最重要 1 个 child 摘要或 `N 要点`。
* 多余节点显示 `+N 组`，多余 child 显示 `+N 要点`。
* 点击 branch title 展开该维度，点击 node/child 继续走现有 `jumpToNode()`。

## 3.3 `mapPresentation.ts` 新增 map-specific cap

现有 outline cap 可以保留，避免影响已有测试。新增函数：

```ts
export const DEFAULT_MAP_TOP_LEVEL_NODES_PER_DIMENSION = 3;
export const DEFAULT_MAP_CHILDREN_PER_NODE = 1;
export const EXPANDED_MAP_CHILDREN_PER_NODE = 3;

export function visibleMapTopLevelNodes(nodes, dimension, expanded = false) {
  const candidates = sortPresentationNodes(
    nodes.filter((node) => node.dimension === dimension && !node.deleted)
  );
  return expanded
    ? candidates.slice(0, DEFAULT_TOP_LEVEL_NODES_PER_DIMENSION + 3)
    : candidates.slice(0, DEFAULT_MAP_TOP_LEVEL_NODES_PER_DIMENSION);
}

export function visibleMapChildNodes(node, expanded = false) {
  const children = sortPresentationNodes(node.children.filter((child) => !child.deleted));
  return children.slice(0, expanded ? EXPANDED_MAP_CHILDREN_PER_NODE : DEFAULT_MAP_CHILDREN_PER_NODE);
}
```

`sortPresentationNodes()` 建议排序：

1. `starred` 优先；
2. 有可定位 `textAnchor` / `rawSnapshot` 的优先；
3. children 较多的 parent 优先；
4. `needsMergeConfirmation` 靠后；
5. 最近更新靠前。

这样 map 默认呈现“最值得看的结构”，outline 仍可承载全部细节。

## 3.4 `styles.css`：用 CSS grid 做 compact mind-map，不引入依赖

已有 content panel 里有 `.mindmap`、`.map-root`、`.map-branch`、`.map-node` 的视觉语言，options 页可迁移思路，但要做大屏 grid 化。

新增样式方向：

```css
.mind-map-overview {
  min-height: calc(100vh - 76px);
  padding: 24px;
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 18px;
  background:
    radial-gradient(circle at 50% 80px, rgba(37, 99, 235, .08), transparent 34%),
    #f7f9fc;
}

.map-center {
  justify-self: center;
  max-width: 520px;
  padding: 14px 18px;
  border: 1px solid #c7d2fe;
  border-radius: 16px;
  background: #eef2ff;
  text-align: center;
}

.map-branch-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(240px, 1fr));
  gap: 16px;
  align-content: start;
}

.map-dimension-branch {
  position: relative;
  border: 1px solid #e0e6ef;
  border-top: 4px solid var(--dimension-color);
  border-radius: 14px;
  background: #fff;
  padding: 14px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, .04);
}

.map-dimension-branch::before {
  content: "";
  position: absolute;
  top: -18px;
  left: 50%;
  width: 1px;
  height: 18px;
  background: color-mix(in srgb, var(--dimension-color) 35%, #d7deea);
}

.map-node-card {
  width: 100%;
  display: grid;
  gap: 4px;
  text-align: left;
  border-color: #e3e8f0;
  background: #fbfcff;
}
```

小屏下 `grid-template-columns: 1fr`，保留现有 responsive 习惯。现有 `reading-outline`、`.dimension-section`、`.node-row` 可继续服务列表视图。

# 4. 分阶段 patch plan

## Phase 1：先止血，减少新数据污染

目标：模型不再主动产出 3–8 分支，`modelApplier` 拒绝重复 source span。

改动文件：

1. `src/model/deepseekClient.ts`

   * 改 system prompt 和 `extractionRules`。
   * `normalizeModelNodes()` 增加标题/keyPoint 清洗和 keyPoints 上限。
2. `src/domain/nodeDedupe.ts`

   * 新增 source-span key、semantic text、char-gram similarity、children/top-level dedupe helper。
3. `src/domain/modelApplier.ts`

   * 用 `compactModelBranchesForQuestion()` 包住 `applyModelNode()` 结果。
   * 替换 `dedupeTopLevelNodes()`。
   * child id 改为 source-span/semantic 稳定 id。
4. `src/domain/modelApplier.test.ts`

   * 增加重复 quote、同义 title、keyPoint 去重、cap 测试。
   * 保留现有“一个回答拆多个维度分支”“assistant turn/source anchor”测试，防止跳转退化。 

验收标准：

* 同一 `questionTurnId` 下 3 个相同 `sourceQuote` 的 model nodes，最终只剩 1 个 parent。
* 同一 parent 下多个 keyPoints 指向同一句，最终只剩 1 个 child。
* 一个长回答最多产生 3 个顶层 model branches。
* 现有 source jump anchor 测试仍通过。

## Phase 2：本地 fallback 同步去重

目标：模型不可用时也不产生过多 child。

改动文件：

1. `src/domain/keyPoints.ts`

   * 默认 limit 4 → 3。
   * `unique()` 保留，但不要把它当主要 dedupe。
2. `src/domain/mapGenerator.ts`

   * `createAnswerNodes()` 返回前调用 `dedupeChildren()`。
   * `mergeAnswerChildren()` 改成合并后统一 dedupe。
3. `src/domain/mapGenerator.test.ts`

   * 增加 bullet/paragraph 重复句测试。
   * 保留相似问题 merge confirmation 测试。

验收标准：

* 本地规则对同一句话的 bullet 与 paragraph 只保留一个 child。
* 相似问题仍合并到一个 question node，并保留两个 sourceRefs。

## Phase 3：恢复 options 默认 mind-map

目标：满足用户“直观、能看整体结构”的反馈，同时避免视觉混乱。

改动文件：

1. `src/domain/mapPresentation.ts`

   * 新增 map-specific cap 函数，不破坏现有 outline cap。
   * 增加 sorting helper。
2. `src/options/main.tsx`

   * 新增 `viewMode` 状态。
   * 新增 `MindMapOverview` / `MapDimensionBranch`。
   * 默认 `map`，现有 `reading-outline` 作为 `tree`。
   * 复用 `jumpToNode()`、`sourceQuoteForNode()`、`displayTextForNode()`。
3. `src/options/styles.css`

   * 新增 compact mind-map 样式。
   * 保留现有 outline 样式。
4. `src/domain/mapPresentation.test.ts`

   * 增加 map overview cap 测试。
   * 保留当前 outline cap 测试，避免回归。

验收标准：

* options 默认看到中心 session + 六个维度 branch。
* 每个维度默认最多 3 个 node，每个 node 最多 1 个 child 摘要。
* 维度有隐藏计数，可展开。
* 切到列表后仍可看完整 outline。

## Phase 4：Chrome QA 与回归锁定

目标：确保这次视觉/抽取修改不破坏已修好的行为。

必须手动验证：

1. DeepSeek 当前会话导入后，options 默认展示 compact mind-map。
2. 点击 map parent node，切回 DeepSeek 并高亮原回答。
3. 点击 map child node，定位到更精确的句子。
4. 展开某个维度后，只展开该维度，其他维度保持 compact。
5. 切换“导图/列表”，source jump 行为一致。
6. 刷新 DeepSeek 后仍恢复已导入来源。
7. 打开 options 时复用已有 tab。
8. content panel 滚动位置不因 source jump 被重渲染打断。

`content/index.ts` 现有跳转调用会把 `locator`、`textQuote`、`textAnchor` 和 `scrollBehavior: "if-needed"` 发送给 background/content script；`deepseek/adapter.ts` 也已有 selector、messageIndex、quote、textAnchor 的多级定位与高亮逻辑，这条链路应保持稳定，仅做回归。 

# 5. 测试计划

## Unit tests

### `modelApplier.test.ts`

新增用例：

1. **same sourceQuote collapse**

   * 输入 3 个 model nodes：

     * `refinedQuestion: "准确率提升"`
     * `refinedQuestion: "核对来源提升"`
     * `refinedQuestion: "验证任务效果"`
     * `sourceQuote` 全部相同。
   * 期望：最终 1 个 node，children 合并，sourceRefs 不重复。

2. **same quote sibling keyPoints collapse**

   * 一个 model node 内 3 个 keyPoints 指向同一句。
   * 期望：children 长度 1。

3. **semantic duplicate title collapse**

   * `sourceQuote` 略有差异，但 anchor 落到同一句，标题相似。
   * 期望：合并。

4. **do not over-merge different spans**

   * 同一 answerTurn 中方法句、结果句 source span 不同。
   * 期望：保留 2 个 node。

5. **cap model branches**

   * 同一问题返回 8 个 nodes。
   * 期望：最多 3 个；同一 dimension 最多 1 个。

6. **assistant turn/source anchor preserved**

   * 复用现有测试，确认 parent 和 child 都指向 assistant answer turn。现有测试已经覆盖 `turnId === "a1"` 与 `rawSnapshot`。

### `mapGenerator.test.ts`

新增：

1. local fallback dedupes repeated child anchors。
2. similar repeated questions still set `needsMergeConfirmation` and preserve two sourceRefs。现有测试已有相似问题 merge confirmation，可保留并扩展。

### `mapPresentation.test.ts`

新增：

1. `visibleMapTopLevelNodes()` 默认每维度 3。
2. `visibleMapChildNodes()` 默认每 node 1。
3. expanded map branch 只扩展指定维度。
4. outline 现有 4/2 cap 不变。当前测试已经覆盖 outline 的 top-level 4、children 2、expanded children 5。

### `deepseekClient` prompt/normalize tests

如已有 fetch mock 测试基础，可断言 request body 包含：

* “默认输出 1 个 node”
* “硬上限 3”
* “同一个 sourceQuote 不得被多个 nodes 或 sibling keyPoints 重复使用”

没有现成 fetch mock 时，先用 `normalizeModelNodes()` 的纯函数测试；若函数目前未 export，可将清洗逻辑抽成 `normalizeModelMapResponseForTest` 或放到小 helper。

## Commands

每个 phase 后执行：

```bash
npm test
npm run typecheck
npm run build
git diff --check
```

然后做一次真实 Chrome smoke test。handoff 里之前已经确认这些命令和真实 Chrome 主线可用，因此本次仍沿用。

# 6. 风险与取舍

## 风险 1：过度合并导致信息丢失

同一句原文有时确实能支撑“方法”和“结果”两个角度。处理方式：只有 source span 相同且标题/quote 高相似时自动合并；若 source span 相同但标题差异较大，把较弱标题降级成 child keyPoint，并给 parent 设置 `needsMergeConfirmation = true`。现有数据模型已经有 `needsMergeConfirmation` 字段，可复用。

## 风险 2：节点减少后用户觉得“导图变空”

用 compact mind-map 默认显示高价值节点，同时保留列表模式和展开按钮。这样默认降低认知负荷，仍能查看完整内容。

## 风险 3：sourceQuote 无法精确定位

`createTextAnchor()` 当前会先尝试 preferred/fallback，再回退到 best sentence match；这对跳转友好，但也可能让错误 quote 落到相似句。处理方式：`modelApplier` 里给无 `textAnchor` 或 fallback 过长的节点降权，不让它挤掉可精确定位节点。

## 风险 4：UI 新增双视图增加复杂度

不引入 canvas、D3、ELK、React Flow 等依赖；只用 React + CSS grid。这样 patch 小，可 review，也符合 handoff 的“无新依赖，优先小改动”约束。

## 风险 5：source jump 回归

本次不重写 background/content/adapter 的跳转链路。options 新 map node 点击继续走 `jumpToNode()` → `jumpToRef()`；content 侧继续用 `jumpToLocator()`、`textAnchor` 和 `scrollBehavior: "if-needed"`。 

# 最小可落地版本

我建议第一轮 PR 控制在这些文件：

```txt
src/model/deepseekClient.ts
src/domain/nodeDedupe.ts
src/domain/modelApplier.ts
src/domain/keyPoints.ts
src/domain/mapGenerator.ts
src/domain/mapPresentation.ts
src/options/main.tsx
src/options/styles.css
src/domain/modelApplier.test.ts
src/domain/mapGenerator.test.ts
src/domain/mapPresentation.test.ts
```

PR 标题可以是：

```txt
Compact model extraction and restore visual mind-map overview
```

核心验收句：

> 同一个 DeepSeek 回答句子最多生成一个可见 map 节点；细节进入 keyPoints；options 默认显示六维度 compact mind-map，并可切换到列表详情；source jump、session recovery、options tab reuse 不回归。
