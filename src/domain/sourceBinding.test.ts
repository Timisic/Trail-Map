import { describe, expect, it } from "vitest";
import { createEmptySession, createSource } from "./mapGenerator";
import { bestSourceRef, bindSourceToSession, jumpQuoteForSourceRef, rankSourceRefs } from "./sourceBinding";
import type { NodeSourceRef } from "./types";

describe("bindSourceToSession", () => {
  it("attaches the current page source when a historical session is selected", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a/chat/s/current", "conv-current");

    const bound = bindSourceToSession(session, source, (item) => item.conversationId === "conv-current");

    expect(bound.sources).toHaveLength(1);
    expect(bound.sources[0].conversationId).toBe("conv-current");
  });

  it("updates an existing source instead of duplicating it", () => {
    const oldSource = createSource("current-page", "Old", "https://chat.deepseek.com/a/chat/s/current", "old-conv");
    const session = { ...createEmptySession("Paper"), sources: [oldSource] };
    const nextSource = { ...oldSource, title: "New", conversationId: "new-conv" };

    const bound = bindSourceToSession(session, nextSource, (item) => item.url === nextSource.url);

    expect(bound.sources).toHaveLength(1);
    expect(bound.sources[0].title).toBe("New");
    expect(bound.sources[0].conversationId).toBe("new-conv");
  });
});

describe("source ref jump selection", () => {
  it("prefers a precise current-conversation anchor over stale weaker refs", () => {
    const stale = ref("stale", "old", { rawSnapshot: "整段回答很长".repeat(30) });
    const currentPrecise = ref("current", "now", {
      rawSnapshot: "准确率提升23%",
      textAnchor: { exact: "准确率提升23%", start: 20, end: 28 }
    });
    const currentWeak = ref("current-weak", "now", { rawSnapshot: "回答" });

    const ranked = rankSourceRefs([stale, currentWeak, currentPrecise], (locator) => locator.conversationId === "now");

    expect(ranked.map((item) => item.sourceId)).toEqual(["current", "current-weak", "stale"]);
    expect(bestSourceRef([stale, currentPrecise])?.sourceId).toBe("current");
  });

  it("uses the selected source ref quote instead of the node's first stale quote", () => {
    const stale = ref("stale", "old", { rawSnapshot: "旧对话里的相似片段" });
    const currentPrecise = ref("current", "now", {
      rawSnapshot: "当前 AI 回答里的准确来源片段",
      textAnchor: { exact: "当前 AI 回答里的准确来源片段", start: 8, end: 22 }
    });

    const selected = bestSourceRef([stale, currentPrecise], (locator) => locator.conversationId === "now");

    expect(jumpQuoteForSourceRef(selected, "旧对话里的相似片段")).toBe("当前 AI 回答里的准确来源片段");
  });
});

function ref(sourceId: string, conversationId: string, overrides: Partial<NodeSourceRef>): NodeSourceRef {
  return {
    sourceId,
    turnId: `${sourceId}-turn`,
    locator: {
      url: `https://chat.deepseek.com/a/chat/s/${conversationId}`,
      conversationId,
      messageIndex: 1,
      messageHash: `${sourceId}-hash`,
      selector: `[data-tree-mvp-message-id="${sourceId}"]`,
      textQuote: "quote"
    },
    ...overrides
  };
}
