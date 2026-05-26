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
