import { describe, expect, it } from "vitest";
import { CONTENT_DIMENSIONS, type ReadingTrailNode } from "./types";
import {
  countVisibleMapPresentationNodes,
  hiddenMapTopLevelNodeCount,
  visibleMapChildNodes,
  visibleMapTopLevelNodes
} from "./mapPresentation";

describe("map presentation", () => {
  it("uses tighter parent and child caps in the compact map overview", () => {
    const nodes = Array.from({ length: 8 }, (_, index) => node(`method-${index}`, "方法", 4));

    const visible = visibleMapTopLevelNodes(nodes, "方法");
    const expanded = visibleMapTopLevelNodes(nodes, "方法", true);

    expect(visible).toHaveLength(3);
    expect(expanded).toHaveLength(8);
    expect(visibleMapChildNodes(visible[0])).toHaveLength(3);
    expect(visibleMapChildNodes(visible[0], true)).toHaveLength(4);
    expect(hiddenMapTopLevelNodeCount(nodes, "方法")).toBe(5);
    expect(hiddenMapTopLevelNodeCount(nodes, "方法", true)).toBe(0);
  });

  it("counts map nodes with only selected dimensions expanded", () => {
    const nodes = [
      ...Array.from({ length: 6 }, (_, index) => node(`method-${index}`, "方法", 4)),
      ...Array.from({ length: 2 }, (_, index) => node(`result-${index}`, "结果", 2))
    ];

    const collapsedCount = countVisibleMapPresentationNodes(nodes, [...CONTENT_DIMENSIONS], new Set());
    const expandedCount = countVisibleMapPresentationNodes(nodes, [...CONTENT_DIMENSIONS], new Set(["方法"]));

    expect(collapsedCount).toBe(3 * 4 + 2 * 3);
    expect(expandedCount).toBe(6 * 5 + 2 * 3);
  });

  it("keeps cross-dimension children out of a dimension branch", () => {
    const overview = node("overview", "概述", 0);
    overview.children = [
      childNode("overview-child", "概述", overview.id),
      childNode("method-child", "方法", overview.id),
      { ...childNode("deleted-overview-child", "概述", overview.id), deleted: true }
    ];

    expect(visibleMapChildNodes(overview, true).map((child) => child.id)).toEqual(["overview-child"]);
    expect(countVisibleMapPresentationNodes([overview], ["概述"], new Set(["概述"]))).toBe(2);

    const noisy = node("noisy-overview", "概述", 0);
    noisy.children = Array.from({ length: 5 }, (_, index) => childNode(`method-child-${index}`, "方法", noisy.id));
    expect(visibleMapTopLevelNodes([noisy, overview], "概述", true).map((item) => item.id)).toEqual(["overview", "noisy-overview"]);
  });
});

function node(id: string, dimension: ReadingTrailNode["dimension"], childCount: number): ReadingTrailNode {
  return {
    id,
    type: "question",
    dimension,
    intent: "看懂",
    state: "已完成",
    title: id,
    rawText: id,
    refinedText: id,
    sourceRefs: [],
    children: Array.from({ length: childCount }, (_, index) => ({
      id: `${id}-child-${index}`,
      type: "answer-key-point",
      parentId: id,
      dimension,
      intent: "看懂",
      state: "已完成",
      title: `${id}-child-${index}`,
      rawText: `${id}-child-${index}`,
      refinedText: `${id}-child-${index}`,
      sourceRefs: [],
      children: [],
      starred: false,
      annotation: "",
      deleted: false,
      userEditedFields: [],
      createdAt: "2026-05-26T00:00:00.000Z",
      updatedAt: "2026-05-26T00:00:00.000Z"
    })),
    starred: false,
    annotation: "",
    deleted: false,
    userEditedFields: [],
    createdAt: "2026-05-26T00:00:00.000Z",
    updatedAt: "2026-05-26T00:00:00.000Z"
  };
}

function childNode(id: string, dimension: ReadingTrailNode["dimension"], parentId: string): ReadingTrailNode {
  return {
    id,
    type: "answer-key-point",
    parentId,
    dimension,
    intent: "看懂",
    state: "已完成",
    title: id,
    rawText: id,
    refinedText: id,
    sourceRefs: [],
    children: [],
    starred: false,
    annotation: "",
    deleted: false,
    userEditedFields: [],
    createdAt: "2026-05-26T00:00:00.000Z",
    updatedAt: "2026-05-26T00:00:00.000Z"
  };
}
