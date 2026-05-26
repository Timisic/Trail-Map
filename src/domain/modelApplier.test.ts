import { describe, expect, it } from "vitest";
import { createEmptySession, createSource, generateReadingTrailMap } from "./mapGenerator";
import { applyModelMapResponse } from "./modelApplier";
import type { NormalizedTurn } from "./types";
import type { ModelMapResponse } from "../model/contracts";

describe("applyModelMapResponse", () => {
  it("splits one answered question into multiple dimension branches", () => {
    const session = createEmptySession("分层检索增强阅读助手");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/test", "conv1");
    const turns = [
      turn("u1", "user", "请解释论文的问题、方法、实验和应用。", 0),
      turn("a1", "assistant", "问题是读者难以定位层级信息。方法是分层索引。实验比较检索准确率。应用是论文阅读助手。", 1)
    ];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        { questionTurnId: "u1", dimension: "概述", intent: "看懂", refinedQuestion: "解决什么阅读问题", keyPoints: [{ text: "读者难以定位层级信息" }] },
        { questionTurnId: "u1", dimension: "方法", intent: "理清", refinedQuestion: "分层索引怎么做", keyPoints: [{ text: "方法是分层索引" }] },
        { questionTurnId: "u1", dimension: "应用", intent: "会用", refinedQuestion: "能用在哪些场景", keyPoints: [{ text: "应用是论文阅读助手" }] }
      ]
    };

    const applied = applyModelMapResponse(local.nodes, response, source, turns);

    expect(applied).toHaveLength(3);
    expect(applied.map((node) => node.dimension)).toEqual(["概述", "方法", "应用"]);
    expect(new Set(applied.map((node) => node.id)).size).toBe(3);
  });

  it("keeps repeated model imports idempotent by semantic source", () => {
    const session = createEmptySession("分层检索增强阅读助手");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/test", "conv1");
    const turns = [
      turn("u1", "user", "请解释论文的问题、方法、实验和应用。", 0),
      turn("a1", "assistant", "问题是读者难以定位层级信息。方法是分层索引。实验比较检索准确率。应用是论文阅读助手。", 1)
    ];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        { questionTurnId: "u1", dimension: "概述", intent: "看懂", refinedQuestion: "解决什么阅读问题", keyPoints: [{ text: "读者难以定位层级信息" }] },
        { questionTurnId: "u1", dimension: "方法", intent: "理清", refinedQuestion: "分层索引怎么做", keyPoints: [{ text: "方法是分层索引" }] },
        { questionTurnId: "u1", dimension: "应用", intent: "会用", refinedQuestion: "能用在哪些场景", keyPoints: [{ text: "应用是论文阅读助手" }] }
      ]
    };

    const first = applyModelMapResponse(local.nodes, response, source, turns);
    const second = applyModelMapResponse([...first, ...first], response, source, turns);

    expect(second).toHaveLength(3);
    expect(second.map((node) => node.dimension)).toEqual(["概述", "方法", "应用"]);
  });

  it("points modeled branches and key points at the assistant answer turn", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/test", "conv1");
    const turns = [
      turn("u1", "user", "这篇论文的方法是什么？", 0),
      turn("a1", "assistant", "方法是先构造分层索引，再做跨层检索。", 1)
    ];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        {
          questionTurnId: "u1",
          dimension: "方法",
          intent: "理清",
          refinedQuestion: "分层索引流程",
          sourceQuote: "方法是先构造分层索引",
          keyPoints: [
            { text: "先构造分层索引", sourceQuote: "先构造分层索引" },
            { text: "再做跨层检索", sourceQuote: "再做跨层检索" }
          ]
        }
      ]
    };

    const [node] = applyModelMapResponse(local.nodes, response, source, turns);

    expect(node.sourceRefs[0].turnId).toBe("a1");
    expect(node.rawText).toBe("分层索引流程");
    expect(node.sourceRefs[0].rawSnapshot).toBe("方法是先构造分层索引");
    expect(node.children[0].sourceRefs[0].turnId).toBe("a1");
    expect(node.children[0].sourceRefs[0].rawSnapshot).toBe("先构造分层索引");
  });

  it("keeps concise source quotes usable when punctuation differs from the answer", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/test", "conv1");
    const turns = [
      turn("u1", "user", "实验结果是什么？", 0),
      turn("a1", "assistant", "主要结果（模拟）：分层助手在“核对来源”任务上准确率提升23%，认知负荷降低18%。", 1)
    ];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        {
          questionTurnId: "u1",
          dimension: "结果",
          intent: "看懂",
          refinedQuestion: "实验获得了哪些主要结果？",
          sourceQuote: "实验获得了哪些主要结果？",
          keyPoints: [{ text: "在核对来源任务上准确率提升23%。", sourceQuote: "在核对来源任务上准确率提升23%" }]
        }
      ]
    };

    const [node] = applyModelMapResponse(local.nodes, response, source, turns);

    expect(node.children[0].sourceRefs[0].turnId).toBe("a1");
    expect(node.children[0].sourceRefs[0].rawSnapshot).toBe("在“核对来源”任务上准确率提升23%");
    expect(node.children[0].sourceRefs[0].textAnchor?.prefix).toContain("主要结果");
  });
});

function turn(id: string, role: NormalizedTurn["role"], text: string, messageIndex: number): NormalizedTurn {
  return {
    id,
    role,
    text,
    markdown: text,
    createdAt: "2026-05-25T00:00:00.000Z",
    source: {
      url: "https://chat.deepseek.com/a/chat/s/test",
      conversationId: "conv1",
      messageIndex,
      messageHash: id,
      selector: `[data-tree-mvp-message-id="${id}"]`,
      textQuote: text.slice(0, 100)
    }
  };
}
