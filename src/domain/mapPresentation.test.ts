import { describe, expect, it } from "vitest";
import { allMapTopLevelNodes, countVisibleMapPresentationNodes, getNodeExplorationModule, hiddenMapTopLevelNodeCount, visibleMapChildNodes, visibleMapTopLevelNodes } from "./mapPresentation";
import type { ExplorationModule, ReadingTrailNode } from "./types";

describe("map presentation", () => {
  it("groups top-level question nodes by exploration module", () => {
    const nodes = Array.from({ length: 6 }, (_, index) => node(`m${index}`, "深度剖析"));

    expect(visibleMapTopLevelNodes(nodes, "深度剖析")).toHaveLength(4);
    expect(visibleMapTopLevelNodes(nodes, "深度剖析", true)).toHaveLength(6);
    expect(hiddenMapTopLevelNodeCount(nodes, "深度剖析")).toBe(2);
  });


  it("can present every original question in a module without collapsing the formal map", () => {
    const nodes = Array.from({ length: 6 }, (_, index) => node(`q${index}`, "聚焦追问"));

    expect(allMapTopLevelNodes(nodes, "聚焦追问")).toHaveLength(6);
  });

  it("counts visible question nodes across modules and ignores child nodes", () => {
    const nodes = [node("a", "泛泛概览"), node("b", "聚焦追问"), { ...node("c", "深度剖析"), children: [node("child", "深度剖析")] }];

    expect(countVisibleMapPresentationNodes(nodes, ["泛泛概览", "聚焦追问", "深度剖析"], new Set())).toBe(3);
    expect(visibleMapChildNodes(nodes[2], true)).toEqual([]);
  });

  it("falls back from legacy intent when explorationModule is missing", () => {
    const legacy = { ...node("legacy", "泛泛概览"), explorationModule: undefined, intent: "评判" as const };

    expect(getNodeExplorationModule(legacy)).toBe("批判评价");
  });
});

function node(id: string, module: ExplorationModule): ReadingTrailNode {
  return {
    id,
    type: "question",
    dimension: "方法",
    explorationModule: module,
    intent: "理清",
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
    updatedAt: `2026-05-26T00:00:0${id.length}.000Z`
  };
}
