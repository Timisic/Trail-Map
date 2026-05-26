import { describe, expect, it } from "vitest";
import { isLowValuePoint } from "./keyPoints";
import { createEmptySession, createSource, generateReadingTrailMap } from "./mapGenerator";
import { applyModelMapResponse } from "./modelApplier";
import { countVisibleMapPresentationNodes, visibleMapChildNodes, visibleMapTopLevelNodes } from "./mapPresentation";
import { sourceSpanKey } from "./nodeDedupe";
import { CONTENT_DIMENSIONS } from "./types";
import type { NormalizedTurn } from "./types";
import type { ModelMapResponse } from "../model/contracts";

describe("applyModelMapResponse", () => {
  it("keeps the user question as the primary node and adds modeled answer keypoints as children", () => {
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
    expect(applied.every((node) => node.type === "question" && node.sourceRefs[0].turnId === "u1")).toBe(true);
    expect(applied.every((node) => node.rawText === "请解释论文的问题、方法、实验和应用。")).toBe(true);
    expect(applied.every((node) => node.title === "请解释论文的问题、方法、实验和应用。")).toBe(true);
    expect(applied.every((node) => node.refinedText === "请解释论文的问题、方法、实验和应用。")).toBe(true);
    expect(applied.flatMap((node) => node.children).every((child) => child.sourceRefs[0].turnId === "a1")).toBe(true);
  });

  it("keeps repeated model imports idempotent by source span", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/test", "conv1");
    const turns = [turn("u1", "user", "实验有什么结果？", 0), turn("a1", "assistant", "主要结果是核对来源任务准确率提升23%，同时认知负荷降低18%。", 1)];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        {
          questionTurnId: "u1",
          dimension: "结果",
          intent: "看懂",
          refinedQuestion: "准确率提升",
          sourceQuote: "核对来源任务准确率提升23%",
          keyPoints: [{ text: "准确率提升23%", sourceQuote: "核对来源任务准确率提升23%" }]
        }
      ]
    };

    const first = applyModelMapResponse(local.nodes, response, source, turns);
    const second = applyModelMapResponse([...first, ...first], response, source, turns);

    expect(second).toHaveLength(1);
    expect(second[0].children).toHaveLength(1);
  });

  it("uses exact answer quotes as child node text for better jump matching", () => {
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

    expect(node.sourceRefs[0].turnId).toBe("u1");
    expect(node.children[0].rawText).toBe("先构造分层索引");
    expect(node.children[0].sourceRefs[0].rawSnapshot).toBe("先构造分层索引");
    expect(node.children[1].sourceRefs[0].rawSnapshot).toBe("再做跨层检索");
  });

  it("maps concise model quotes back across punctuation differences", () => {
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

    expect(node.children[0].sourceRefs[0].rawSnapshot).toBe("在“核对来源”任务上准确率提升23%");
    expect(node.children[0].sourceRefs[0].textAnchor?.prefix).toContain("主要结果");
  });

  it("collapses sibling keypoints that point at the same source quote", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/test", "conv1");
    const turns = [turn("u1", "user", "实验有什么结果？", 0), turn("a1", "assistant", "主要结果是核对来源任务准确率提升23%，同时认知负荷降低18%。", 1)];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        {
          questionTurnId: "u1",
          dimension: "结果",
          intent: "看懂",
          refinedQuestion: "准确率提升",
          sourceQuote: "主要结果是核对来源任务准确率提升23%",
          keyPoints: [
            { text: "准确率提升23%", sourceQuote: "核对来源任务准确率提升23%" },
            { text: "核对来源准确率提升", sourceQuote: "核对来源任务准确率提升23%" }
          ]
        }
      ]
    };

    const [node] = applyModelMapResponse(local.nodes, response, source, turns);

    expect(node.children).toHaveLength(1);
  });

  it("does not over-merge different source spans and caps modeled children", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/test", "conv1");
    const answer = "方法一是分层索引。方法二是跨层检索。结果一是准确率提升。结果二是负荷降低。讨论一是样本较小。应用一是论文阅读。";
    const turns = [turn("u1", "user", "请总结。", 0), turn("a1", "assistant", answer, 1)];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        modelNode("u1", "方法", "方法一", "方法一是分层索引"),
        modelNode("u1", "方法", "方法二", "方法二是跨层检索"),
        modelNode("u1", "结果", "结果一", "结果一是准确率提升"),
        modelNode("u1", "结果", "结果二", "结果二是负荷降低"),
        modelNode("u1", "讨论", "讨论一", "讨论一是样本较小"),
        modelNode("u1", "应用", "应用一", "应用一是论文阅读")
      ]
    };

    const applied = applyModelMapResponse(local.nodes, response, source, turns);

    expect(applied).toHaveLength(4);
    expect(applied.map((node) => node.dimension)).toEqual(["方法", "结果", "讨论", "应用"]);
    expect(applied.flatMap((node) => node.children).map((child) => child.rawText)).toEqual([
      "方法一是分层索引",
      "方法二是跨层检索",
      "结果一是准确率提升",
      "结果二是负荷降低",
      "讨论一是样本较小",
      "应用一是论文阅读"
    ]);
  });

  it("reviews every modeled share-style node for source binding, duplicates, and visibility", () => {
    const session = createEmptySession("The dynamics of cooperation in asymmetric public goods games");
    const source = createSource("share-link", "DeepSeek shared conversation", "https://chat.deepseek.com/share/x3ttrni419i7r83ltz", "share-x3ttrni419i7r83ltz");
    const turns = [
      turn("u1", "user", "生活中有哪些公共物品博弈的例子？", 0),
      turn(
        "a1",
        "assistant",
        "线性公共物品博弈中，公司团队奖金依赖所有成员共同努力。博弈点是如果同事很努力，你可能想偷偷懒，但每个人都这么想，项目质量下降。阈值公共品博弈中，邻里筹款安装路灯，若不达目标则失败，差距导致协调难。",
        1
      )
    ];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        {
          questionTurnId: "u1",
          dimension: "应用",
          intent: "会用",
          refinedQuestion: "团队奖金合作困境",
          sourceQuote: "线性公共物品博弈中，公司团队奖金依赖所有成员共同努力",
          keyPoints: [
            { text: "共同努力决定团队奖金", sourceQuote: "公司团队奖金依赖所有成员共同努力" },
            { text: "搭便车会降低项目质量", sourceQuote: "每个人都这么想，项目质量下降" },
            { text: "同事努力时个人可能偷懒", sourceQuote: "如果同事很努力，你可能想偷偷懒" }
          ]
        },
        {
          questionTurnId: "u1",
          dimension: "应用",
          intent: "会用",
          refinedQuestion: "邻里路灯阈值筹款",
          sourceQuote: "邻里筹款安装路灯，若不达目标则失败",
          keyPoints: [
            { text: "未达目标会导致失败", sourceQuote: "若不达目标则失败" },
            { text: "差距导致协调难", sourceQuote: "差距导致协调难" }
          ]
        }
      ]
    };

    const applied = applyModelMapResponse(local.nodes, response, source, turns);
    const allNodes = applied.flatMap((node) => [node, ...node.children]);
    const childSpanKeys = applied.flatMap((node) => node.children).map((node) => sourceSpanKey(node.sourceRefs[0])).filter((key): key is string => Boolean(key));
    const expanded = new Set(CONTENT_DIMENSIONS);
    const visibleParents = CONTENT_DIMENSIONS.flatMap((dimension) => visibleMapTopLevelNodes(applied, dimension, true));
    const visibleChildren = visibleParents.flatMap((node) => visibleMapChildNodes(node, true));

    expect(applied).toHaveLength(1);
    expect(allNodes.every((node) => node.sourceRefs.length > 0 && node.sourceRefs.every((ref) => ref.rawSnapshot))).toBe(true);
    expect(applied[0].sourceRefs[0].turnId).toBe("u1");
    expect(applied[0].children.every((child) => child.sourceRefs[0].turnId === "a1")).toBe(true);
    expect(allNodes.map((node) => node.title).filter(isLowValuePoint)).toEqual([]);
    expect(new Set(childSpanKeys).size).toBe(childSpanKeys.length);
    expect(countVisibleMapPresentationNodes(applied, [...CONTENT_DIMENSIONS], expanded)).toBe(visibleParents.length + visibleChildren.length);
    expect(visibleParents).toHaveLength(applied.length);
  });

  it("keeps multi-dimension model evidence visible under each relevant map dimension", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/test", "conv1");
    const turns = [
      turn("u1", "user", "请解释论文的问题、方法和应用。", 0),
      turn("a1", "assistant", "问题是读者难以定位信息。方法是分层索引。应用是论文阅读助手。", 1)
    ];
    const local = generateReadingTrailMap(session, source, turns);
    const response: ModelMapResponse = {
      usedModel: true,
      nodes: [
        modelNode("u1", "概述", "解决什么问题", "问题是读者难以定位信息"),
        modelNode("u1", "方法", "方法是什么", "方法是分层索引"),
        modelNode("u1", "应用", "应用在哪里", "应用是论文阅读助手")
      ]
    };

    const applied = applyModelMapResponse(local.nodes, response, source, turns);

    expect(visibleMapTopLevelNodes(applied, "概述", true)).toHaveLength(1);
    expect(visibleMapTopLevelNodes(applied, "方法", true)).toHaveLength(1);
    expect(visibleMapTopLevelNodes(applied, "应用", true)).toHaveLength(1);
  });
});

function modelNode(
  questionTurnId: string,
  dimension: ModelMapResponse["nodes"][number]["dimension"],
  refinedQuestion: string,
  sourceQuote: string
): ModelMapResponse["nodes"][number] {
  return {
    questionTurnId,
    dimension,
    intent: "看懂",
    refinedQuestion,
    sourceQuote,
    keyPoints: []
  };
}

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
