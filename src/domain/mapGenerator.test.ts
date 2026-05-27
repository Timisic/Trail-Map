import { describe, expect, it } from "vitest";
import { createEmptySession, createSource, generateReadingTrailMap } from "./mapGenerator";
import type { NormalizedTurn } from "./types";

describe("generateReadingTrailMap", () => {
  it("creates question-only nodes with two labels and answer context", () => {
    const session = createEmptySession("Attention Is All You Need");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("u1", "user", "这篇论文的方法是什么？", 0),
      turn("a1", "assistant", "## 方法\n- 使用 self-attention\n- 使用多头注意力", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0]).toMatchObject({ type: "question", dimension: "方法", explorationModule: "泛泛概览", intent: "看懂" });
    expect(result.nodes[0].children).toEqual([]);
    expect(result.nodes[0].answerContexts?.[0]).toMatchObject({ turnId: "a1" });
    expect(result.nodes[0].sourceRefs[0].rawSnapshot).toBe("这篇论文的方法是什么？");
  });

  it("marks similar repeated questions for confirmation instead of dropping source refs", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const first = generateReadingTrailMap(session, source, [turn("u1", "user", "这篇论文的实验设置是什么？", 0)]);
    const second = generateReadingTrailMap({ ...session, nodes: first.nodes }, source, [turn("u2", "user", "这篇论文实验设置是什么？", 1)]);

    expect(second.nodes).toHaveLength(1);
    expect(second.needsConfirmationNodeIds).toContain(second.nodes[0].id);
    expect(second.nodes[0].sourceRefs).toHaveLength(2);
  });

  it("merges answer contexts without generating answer-key-point children", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const first = generateReadingTrailMap(session, source, [turn("u1", "user", "实验结果是什么？", 0), turn("a1", "assistant", "准确率提升23%", 1)]);
    const second = generateReadingTrailMap({ ...session, nodes: first.nodes }, source, [turn("u1", "user", "实验结果是什么？", 0), turn("a2", "assistant", "认知负荷降低18%", 2)]);

    expect(second.nodes[0].children).toEqual([]);
    expect(second.nodes[0].answerContexts?.map((item) => item.turnId)).toEqual(["a1", "a2"]);
  });

  it("prunes legacy answer-derived nodes for the current conversation on re-sync", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const legacyAnswerNode = {
      ...generateReadingTrailMap(session, source, [turn("a1", "assistant", "16种实验条件，涉及2人组与4人组", 1)]).nodes[0],
      id: "legacy-answer-node",
      rawText: "16种实验条件，涉及2人组与4人组",
      sourceRefs: [
        {
          sourceId: source.id,
          turnId: "a1",
          locator: turn("a1", "assistant", "16种实验条件，涉及2人组与4人组", 1).source,
          rawSnapshot: "16种实验条件，涉及2人组与4人组"
        }
      ]
    };

    const synced = generateReadingTrailMap({ ...session, nodes: [legacyAnswerNode] }, source, [
      turn("u1", "user", "研究采用了怎样的实验设计？", 0),
      turn("a1", "assistant", "16种实验条件，涉及2人组与4人组", 1)
    ]);

    expect(synced.nodes).toHaveLength(1);
    expect(synced.nodes[0].rawText).toBe("研究采用了怎样的实验设计？");
    expect(synced.nodes[0].sourceRefs[0].turnId).toBe("u1");
  });

  it("prunes legacy answer-derived nodes on DeepSeek share-page re-sync", () => {
    const session = createEmptySession("Paper");
    const oldSource = createSource("current-page", "Old DeepSeek", "https://chat.deepseek.com/a/chat/s/original", "old-conv");
    const shareSource = createSource("current-page", "DeepSeek Share", "https://chat.deepseek.com/share/abc123", "share-conv");
    const legacyAnswerNode = {
      ...generateReadingTrailMap(session, oldSource, [turn("old-a1", "assistant", "这是模型回答里的研究背景长段落", 1, "old-conv")]).nodes[0],
      id: "legacy-share-answer-node",
      rawText: "这是模型回答里的研究背景长段落",
      sourceRefs: [
        {
          sourceId: oldSource.id,
          turnId: "old-a1",
          locator: turn("old-a1", "assistant", "这是模型回答里的研究背景长段落", 1, "old-conv").source,
          rawSnapshot: "这是模型回答里的研究背景长段落"
        }
      ]
    };

    const synced = generateReadingTrailMap({ ...session, nodes: [legacyAnswerNode] }, shareSource, [
      turn("share-u1", "user", "总结文章内容", 0, "share-conv"),
      turn("share-a1", "assistant", "这是模型回答里的研究背景长段落", 1, "share-conv")
    ]);

    expect(synced.nodes).toHaveLength(1);
    expect(synced.nodes[0].rawText).toBe("总结文章内容");
  });

  it("refreshes stale attachment-prefixed question text for the same user turn", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const stale = generateReadingTrailMap(session, source, [turn("u1", "user", "paper.pdf PDF 4.17MB 总结文章内容", 0)]).nodes[0];

    const refreshed = generateReadingTrailMap({ ...session, nodes: [stale] }, source, [turn("u1", "user", "总结文章内容", 0)]);

    expect(refreshed.nodes).toHaveLength(1);
    expect(refreshed.nodes[0].rawText).toBe("总结文章内容");
    expect(refreshed.nodes[0].title).toBe("总结文章内容");
  });

  it("refreshes same-conversation source locators when DeepSeek right rail exposes a different viewport window", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/share/test", "share-conv");
    const bottomWindow = generateReadingTrailMap(session, source, [turn("bottom-u1", "user", "什么是均衡点？", 0, "share-conv")]);

    const topWindow = generateReadingTrailMap({ ...session, nodes: bottomWindow.nodes }, source, [turn("top-u1", "user", "什么是均衡点？", 8, "share-conv")]);

    expect(topWindow.nodes).toHaveLength(1);
    expect(topWindow.nodes[0].sourceRefs).toHaveLength(1);
    expect(topWindow.nodes[0].sourceRefs[0].turnId).toBe("top-u1");
    expect(topWindow.nodes[0].sourceRefs[0].locator.messageIndex).toBe(8);
  });

  it("refreshes every split branch for the same question when re-importing the current page", () => {
    const session = createEmptySession("Paper");
    const oldSource = createSource("current-page", "Old DeepSeek", "https://chat.deepseek.com/a/chat/s/old", "old-conv");
    const currentSource = createSource("current-page", "Current DeepSeek", "https://chat.deepseek.com/a/chat/s/current", "current-conv");
    const oldQuestion = turn("old-u1", "user", "请解释论文的问题、方法和应用。", 0, "old-conv");
    const initial = generateReadingTrailMap(session, oldSource, [oldQuestion]);
    const splitBranches = [
      initial.nodes[0],
      { ...initial.nodes[0], id: `${initial.nodes[0].id}:method`, dimension: "方法" as const, children: [] },
      { ...initial.nodes[0], id: `${initial.nodes[0].id}:application`, dimension: "应用" as const, children: [] }
    ];
    const currentQuestion = turn("current-u1", "user", "请解释论文的问题、方法和应用。", 0, "current-conv");

    const refreshed = generateReadingTrailMap({ ...session, nodes: splitBranches }, currentSource, [currentQuestion]);

    expect(refreshed.addedNodeIds).toEqual([]);
    expect(refreshed.nodes).toHaveLength(3);
    expect(refreshed.nodes.every((node) => node.sourceRefs.some((ref) => ref.locator.conversationId === "current-conv"))).toBe(true);
  });


  it("reorders existing question nodes to match the latest DeepSeek native question rail order", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/share/test", "share-conv");
    const staleFirst = generateReadingTrailMap(session, source, [turn("stale-late", "user", "为了直观理解个体在这些不同情景下的激励，这句是什么意思？", 0, "share-conv")]).nodes[0];
    const staleSecond = generateReadingTrailMap(session, source, [turn("stale-first", "user", "总结文章内容", 1, "share-conv")]).nodes[0];

    const refreshed = generateReadingTrailMap({ ...session, nodes: [staleFirst, staleSecond] }, source, [
      turn("native-first", "user", "总结文章内容", 0, "share-conv"),
      turn("native-late", "user", "为了直观理解个体在这些不同情景下的激励，这句是什么意思？", 6, "share-conv")
    ]);

    expect(refreshed.nodes.map((node) => node.rawText)).toEqual([
      "总结文章内容",
      "为了直观理解个体在这些不同情景下的激励，这句是什么意思？"
    ]);
  });

  it("keeps earlier DeepSeek share rail questions when the native rail exposes a later virtualized window", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/share/test", "share-conv");
    const topWindow = generateReadingTrailMap(session, source, [
      turn("q1", "user", "总结文章内容", 0, "share-conv"),
      turn("q2", "user", "文章和风险投资有什么关系？", 1, "share-conv"),
      turn("q3", "user", "什么是公共物品博弈？", 2, "share-conv")
    ]);

    const laterWindow = generateReadingTrailMap({ ...session, nodes: topWindow.nodes }, source, [
      turn("q2-later", "user", "文章和风险投资有什么关系？", 0, "share-conv"),
      turn("q3-later", "user", "什么是公共物品博弈？", 1, "share-conv"),
      turn("q4-later", "user", "什么是均衡点？", 2, "share-conv")
    ]);

    expect(laterWindow.nodes.map((node) => node.rawText)).toEqual([
      "总结文章内容",
      "文章和风险投资有什么关系？",
      "什么是公共物品博弈？",
      "什么是均衡点？"
    ]);
  });

  it("prunes stale AI-answer-like nodes from the same DeepSeek share conversation during partial-window re-sync", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/share/test", "share-conv");
    const valid = generateReadingTrailMap(session, source, [turn("q1", "user", "总结文章内容", 0, "share-conv")]).nodes[0];
    const polluted = {
      ...valid,
      id: "polluted-answer-node",
      rawText:
        "我们的分析表明，合作或不合作的动机在不同的博弈变体中可能有很大差异。在线性公共品博弈中，合作是由互惠驱动的：如果其他人合作，参与者也会合作。因此，参与者可以实现完全合作。",
      title: "我们的分析表明，合作或不合作的动机在不同的博弈变体中可能有很大差异",
      sourceRefs: [
        {
          sourceId: source.id,
          turnId: "polluted-a1",
          locator: turn("polluted-a1", "assistant", "answer", 9, "share-conv").source,
          rawSnapshot:
            "我们的分析表明，合作或不合作的动机在不同的博弈变体中可能有很大差异。在线性公共品博弈中，合作是由互惠驱动的：如果其他人合作，参与者也会合作。因此，参与者可以实现完全合作。"
        }
      ]
    };

    const refreshed = generateReadingTrailMap({ ...session, nodes: [valid, polluted] }, source, [
      turn("q2", "user", "什么是公共物品博弈？", 1, "share-conv")
    ]);

    expect(refreshed.nodes.map((node) => node.rawText)).toEqual(["总结文章内容", "什么是公共物品博弈？"]);
  });

  it("inserts earlier DeepSeek share rail windows before an already-seen middle window", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/share/test", "share-conv");
    const middleWindow = generateReadingTrailMap(session, source, [
      turn("q7", "user", "为了直观理解个体在这些不同情景下的激励，这句是什么意思？", 6, "share-conv"),
      turn("q8", "user", "分条目总结文章在均衡分析中的内容", 7, "share-conv"),
      turn("q9", "user", "图2中的彩色和灰色区域中的每个点意味着什么？", 8, "share-conv")
    ]);

    const topWindow = generateReadingTrailMap({ ...session, nodes: middleWindow.nodes }, source, [
      turn("q1", "user", "总结文章内容", 0, "share-conv"),
      turn("q2", "user", "文章和风险投资有什么关系？", 1, "share-conv"),
      turn("q7-top", "user", "为了直观理解个体在这些不同情景下的激励，这句是什么意思？", 6, "share-conv")
    ]);

    expect(topWindow.nodes.map((node) => node.rawText)).toEqual([
      "总结文章内容",
      "文章和风险投资有什么关系？",
      "为了直观理解个体在这些不同情景下的激励，这句是什么意思？",
      "分条目总结文章在均衡分析中的内容",
      "图2中的彩色和灰色区域中的每个点意味着什么？"
    ]);
  });

  it("recovers a user-assistant pair when DeepSeek exposes no role markers", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [turn("unknown-question", "unknown", "请解释这篇论文解决什么问题？", 0), turn("unknown-answer", "unknown", "- 信息过载", 1)];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].sourceRefs[0].turnId).toBe("unknown-question");
    expect(result.nodes[0].answerContexts?.[0].turnId).toBe("unknown-answer");
  });

  it("recovers a user-assistant pair when DeepSeek labels every visible block as assistant", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [turn("assistant-question", "assistant", "请总结它的方法和实验设计。", 0), turn("assistant-answer", "assistant", "- 方法：分层索引", 1)];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].sourceRefs[0].turnId).toBe("assistant-question");
    expect(result.nodes[0].answerContexts?.[0].turnId).toBe("assistant-answer");
  });
});

function turn(id: string, role: NormalizedTurn["role"], text: string, messageIndex: number, conversationId = "conv1"): NormalizedTurn {
  return {
    id,
    role,
    text,
    markdown: text,
    createdAt: "2026-05-26T00:00:00.000Z",
    source: {
      url: `https://chat.deepseek.com/a/chat/s/${conversationId}`,
      conversationId,
      messageIndex,
      messageHash: id,
      selector: `[data-id='${id}']`,
      textQuote: text
    }
  };
}
