import { describe, expect, it } from "vitest";
import { createEmptySession } from "./mapGenerator";
import { countCrossDimensionChildren, dimensionCoverage, repairSessionStructure } from "./sessionRepair";
import type { ContentDimension, ReadingTrailNode } from "./types";

describe("repairSessionStructure", () => {
  it("promotes legacy cross-dimension children into their own dimension branch", () => {
    const session = createEmptySession("Paper");
    const overview = node("overview", "概述", [
      node("overview-child", "概述"),
      node("method-child", "方法"),
      node("result-child", "结果")
    ]);

    const { session: repaired, report } = repairSessionStructure({ ...session, nodes: [overview] }, "2026-05-26T00:00:00.000Z");

    expect(report.promotedCrossDimensionChildren).toBe(2);
    expect(countCrossDimensionChildren(repaired.nodes)).toBe(0);
    expect(repaired.nodes.map((item) => item.dimension)).toEqual(["方法", "结果", "概述"]);
    expect(repaired.nodes.find((item) => item.id === "overview")?.children.map((child) => child.id)).toEqual(["overview-child"]);
    expect(dimensionCoverage(repaired.nodes)).toMatchObject({ 概述: 2, 方法: 1, 结果: 1 });
  });

  it("shortens legacy answer-like titles without changing raw text", () => {
    const session = createEmptySession("Paper");
    const raw = "这是一个非常敏锐的观察。完全背叛也在彩色区域内，这恰恰揭示了博弈论中一个核心且反直觉的道理，并进一步说明稳定结果未必等于集体最优。";
    const legacy = { ...node("legacy", "讨论"), title: raw, refinedText: raw, rawText: raw };

    const { session: repaired, report } = repairSessionStructure({ ...session, nodes: [legacy] }, "2026-05-26T00:00:00.000Z");

    expect(report.shortenedTitles).toBe(1);
    expect(repaired.nodes[0].title.length).toBeLessThanOrEqual(48);
    expect(repaired.nodes[0].rawText).toBe(raw);
  });
});

function node(id: string, dimension: ContentDimension, children: ReadingTrailNode[] = []): ReadingTrailNode {
  return {
    id,
    type: "question",
    dimension,
    intent: "看懂",
    state: "已完成",
    title: id,
    rawText: id,
    refinedText: id,
    sourceRefs: [
      {
        sourceId: "source",
        turnId: id,
        locator: { url: "https://chat.deepseek.com/a/chat/s/test", conversationId: "conv", messageIndex: 1, messageHash: id },
        rawSnapshot: id
      }
    ],
    children: children.map((child) => ({ ...child, type: "answer-key-point", parentId: id })),
    starred: false,
    annotation: "",
    deleted: false,
    userEditedFields: [],
    createdAt: "2026-05-26T00:00:00.000Z",
    updatedAt: "2026-05-26T00:00:00.000Z"
  };
}
