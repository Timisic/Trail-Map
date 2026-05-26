import { describe, expect, it } from "vitest";
import { createEmptySession, createSource, generateReadingTrailMap } from "./mapGenerator";
import type { NormalizedTurn } from "./types";

describe("generateReadingTrailMap", () => {
  it("creates question-primary nodes with answer key-point children", () => {
    const session = createEmptySession("Attention Is All You Need");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("u1", "user", "这篇论文的方法是什么？", 0),
      turn("a1", "assistant", "## 方法\n- 使用 self-attention\n- 使用多头注意力\n\n整体架构是 encoder-decoder。", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].dimension).toBe("方法");
    expect(result.nodes[0].intent).toBe("看懂");
    expect(result.nodes[0].children.length).toBeGreaterThanOrEqual(2);
    expect(result.nodes[0].children[0].parentId).toBe(result.nodes[0].id);
    expect(result.nodes[0].children[0].sourceRefs[0].rawSnapshot).toBe(result.nodes[0].children[0].rawText);
  });

  it("marks similar repeated questions for confirmation instead of dropping source refs", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const first = generateReadingTrailMap(session, source, [turn("u1", "user", "这篇论文的实验设置是什么？", 0)]);
    const updated = { ...session, nodes: first.nodes };
    const second = generateReadingTrailMap(updated, source, [turn("u2", "user", "这篇论文实验设置是什么？", 1)]);

    expect(second.nodes).toHaveLength(1);
    expect(second.needsConfirmationNodeIds).toContain(second.nodes[0].id);
    expect(second.nodes[0].sourceRefs).toHaveLength(2);
  });

  it("dedupes repeated fallback children when similar questions are merged", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const first = generateReadingTrailMap(session, source, [
      turn("u1", "user", "这篇论文的实验设置是什么？", 0),
      turn("a1", "assistant", "- 使用同一评测集\n\n使用同一评测集。", 1)
    ]);
    const updated = { ...session, nodes: first.nodes };
    const second = generateReadingTrailMap(updated, source, [
      turn("u2", "user", "这篇论文实验设置是什么？", 2),
      turn("a2", "assistant", "- 使用同一评测集\n\n使用同一评测集。", 3)
    ]);

    expect(second.nodes).toHaveLength(1);
    expect(second.nodes[0].sourceRefs).toHaveLength(2);
    expect(second.nodes[0].children).toHaveLength(1);
  });

  it("refreshes every split branch for the same question when re-importing the current page", () => {
    const session = createEmptySession("Paper");
    const oldSource = createSource("current-page", "Old DeepSeek", "https://chat.deepseek.com/a/chat/s/old", "old-conv");
    const currentSource = createSource("current-page", "Current DeepSeek", "https://chat.deepseek.com/a/chat/s/current", "current-conv");
    const oldQuestion = turn("old-u1", "user", "请解释论文的问题、方法和应用。", 0, "old-conv");
    const oldAnswer = turn("old-a1", "assistant", "- 问题是信息难定位\n- 方法是分层索引\n- 应用是论文阅读助手", 1, "old-conv");
    const initial = generateReadingTrailMap(session, oldSource, [oldQuestion, oldAnswer]);
    const splitBranches = [
      initial.nodes[0],
      { ...initial.nodes[0], id: `${initial.nodes[0].id}:method`, dimension: "方法" as const, children: [] },
      { ...initial.nodes[0], id: `${initial.nodes[0].id}:application`, dimension: "应用" as const, children: [] }
    ];
    const currentQuestion = turn("current-u1", "user", "请解释论文的问题、方法和应用。", 0, "current-conv");
    const currentAnswer = turn("current-a1", "assistant", "- 问题是信息难定位\n- 方法是分层索引\n- 应用是论文阅读助手", 1, "current-conv");

    const refreshed = generateReadingTrailMap({ ...session, nodes: splitBranches }, currentSource, [currentQuestion, currentAnswer]);

    expect(refreshed.addedNodeIds).toEqual([]);
    expect(refreshed.nodes).toHaveLength(3);
    expect(refreshed.nodes.every((node) => node.sourceRefs.some((ref) => ref.locator.conversationId === "current-conv"))).toBe(true);
  });

  it("keeps distinct fallback children from different answer claims", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("u1", "user", "实验结果是什么？", 0),
      turn("a1", "assistant", "- 准确率提升23%\n- 认知负荷降低18%", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes[0].children).toHaveLength(2);
  });

  it("extracts many concise source-backed answer nodes for jump matching", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const answer = [
      "- **场景**：公司团队奖金依赖所有成员共同努力。",
      "- **博弈点**：同事很努力时，个人可能想偷偷懒。",
      "- **后果**：如果每个人都这么想，项目质量就会下降。",
      "- **阈值例子**：邻里筹款安装路灯，若不达目标则失败。",
      "- **资源差异**：能力强者投入同样时间，产出更高。",
      "- **协调问题**：贫富差距会让目标分摊变得困难。"
    ].join("\n");
    const turns: NormalizedTurn[] = [turn("u1", "user", "生活中有哪些例子？", 0), turn("a1", "assistant", answer, 1)];

    const result = generateReadingTrailMap(session, source, turns);
    const children = result.nodes[0].children;

    expect(children).toHaveLength(6);
    expect(children.every((child) => child.rawText.length <= 80)).toBe(true);
    expect(children.every((child) => answer.includes(child.rawText))).toBe(true);
    expect(children.every((child) => child.sourceRefs[0].textAnchor?.exact && answer.includes(child.sourceRefs[0].textAnchor.exact))).toBe(true);
  });

  it("dedupes repeated fallback answer children from bullet and paragraph text", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("u1", "user", "实验结果是什么？", 0),
      turn("a1", "assistant", "- 核对来源任务准确率提升23%\n\n核对来源任务准确率提升23%。", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes[0].children).toHaveLength(1);
    expect(result.nodes[0].children[0].rawText).toContain("核对来源任务准确率提升23");
  });

  it("drops low-value fallback headings and separators", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("u1", "user", "请总结。", 0),
      turn("a1", "assistant", "---\n\n## 结果\n\n**[第8页]**\n\n- 对齐不平等总剩余最高\n- 阈值博弈资源不平等导致协调失败", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes[0].children.map((child) => child.rawText)).toEqual(["对齐不平等总剩余最高", "阈值博弈资源不平等导致协调失败"]);
  });

  it("drops heading-only fallback points from the shared-conversation style output", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("u1", "user", "请总结。", 0),
      turn(
        "a1",
        "assistant",
        "- 材料与方法\n- 基本设定\n- 研究目的\n- 三个组成部分\n- 基本映射关系\n- 差距 = 36 - 12 = 24\n- 对齐不平等总剩余最高",
        1
      )
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes[0].children.map((child) => child.rawText)).toEqual(["差距 = 36 - 12 = 24", "对齐不平等总剩余最高"]);
  });

  it("recovers a user-assistant pair when DeepSeek exposes no role markers", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("unknown-question", "unknown", "请解释这篇论文解决什么问题？", 0),
      turn("unknown-answer", "unknown", "- 信息过载\n- 缺少分层阅读", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].sourceRefs[0].turnId).toBe("unknown-question");
    expect(result.nodes[0].children.length).toBeGreaterThan(0);
  });

  it("recovers a user-assistant pair when DeepSeek labels every visible block as assistant", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("assistant-question", "assistant", "请总结它的方法和实验设计。", 0),
      turn("assistant-answer", "assistant", "- 方法：分层索引\n- 实验：对比基线", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].sourceRefs[0].turnId).toBe("assistant-question");
    expect(result.nodes[0].children.length).toBeGreaterThan(0);
  });
});

function turn(id: string, role: NormalizedTurn["role"], text: string, messageIndex: number, conversationId = "conv1"): NormalizedTurn {
  return {
    id,
    role,
    text,
    markdown: text,
    createdAt: "2026-05-25T00:00:00.000Z",
    source: {
      url: "https://chat.deepseek.com/a",
      conversationId,
      messageIndex,
      messageHash: id
    }
  };
}
