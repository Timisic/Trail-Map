import { describe, expect, it } from "vitest";
import { createEmptySession, createSource, generateReadingTrailMap } from "./mapGenerator";
import { applyModelMapResponse } from "./modelApplier";
import type { ModelMapResponse } from "../model/contracts";
import type { NormalizedTurn, ReadingTrailNode } from "./types";

describe("applyModelMapResponse", () => {
  it("updates the matching original question with model classification and refined text", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv");
    const turns = [turn("u1", "user", "这个结论可信吗，有什么局限？", 0), turn("a1", "assistant", "有样本局限。", 1)];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = { usedModel: true, nodes: [{ questionTurnId: "u1", dimension: "讨论", explorationModule: "批判评价", refinedQuestion: "结论可信度局限" }] };

    const [node] = applyModelMapResponse(local.nodes, response, source, turns);

    expect(node).toMatchObject({ id: local.nodes[0].id, dimension: "讨论", explorationModule: "批判评价", refinedText: "结论可信度局限" });
    expect(node.rawText).toBe("这个结论可信吗，有什么局限？");
    expect(node.children).toEqual([]);
    expect(node.answerContexts?.[0].turnId).toBe("a1");
  });

  it("does not split one user question into multiple map nodes", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv");
    const turns = [turn("u1", "user", "请解释论文的问题、方法和应用。", 0)];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        { questionTurnId: "u1", dimension: "方法", explorationModule: "深度剖析", refinedQuestion: "方法机制解释" },
        { questionTurnId: "u1", dimension: "应用", explorationModule: "拓展迁移", refinedQuestion: "应用场景迁移" }
      ]
    };

    const applied = applyModelMapResponse(local.nodes, response, source, turns);

    expect(applied).toHaveLength(1);
    expect(applied[0]).toMatchObject({ dimension: "方法", explorationModule: "深度剖析" });
  });

  it("respects user-edited classification fields", () => {
    const node = baseNode({ dimension: "概述", explorationModule: "泛泛概览", userEditedFields: ["dimension", "explorationModule"] });
    const response: ModelMapResponse = { usedModel: true, nodes: [{ questionTurnId: "u1", dimension: "讨论", explorationModule: "批判评价", refinedQuestion: "批判局限" }] };

    const [applied] = applyModelMapResponse([node], response, createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv"), []);

    expect(applied.dimension).toBe("概述");
    expect(applied.explorationModule).toBe("泛泛概览");
    expect(applied.refinedText).toBe("批判局限");
  });
});

function turn(id: string, role: NormalizedTurn["role"], text: string, messageIndex: number): NormalizedTurn {
  return {
    id,
    role,
    text,
    createdAt: "2026-05-26T00:00:00.000Z",
    source: { url: "https://chat.deepseek.com/a/chat/s/test", conversationId: "conv", messageIndex, messageHash: id }
  };
}

function baseNode(overrides: Partial<ReadingTrailNode> = {}): ReadingTrailNode {
  return {
    id: "q1",
    type: "question",
    dimension: "概述",
    explorationModule: "泛泛概览",
    intent: "看懂",
    state: "分析中",
    title: "raw question",
    rawText: "raw question",
    refinedText: "raw question",
    sourceRefs: [{ sourceId: "source", turnId: "u1", locator: { url: "https://chat.deepseek.com/a", conversationId: "conv", messageIndex: 0, messageHash: "u1" } }],
    children: [],
    starred: false,
    annotation: "",
    deleted: false,
    userEditedFields: [],
    createdAt: "2026-05-26T00:00:00.000Z",
    updatedAt: "2026-05-26T00:00:00.000Z",
    ...overrides
  };
}
