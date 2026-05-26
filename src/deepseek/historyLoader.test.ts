import { describe, expect, it } from "vitest";
import { loadDeepSeekHistory, mergeTurnWindows, scoreScrollElement, seekDeepSeekLocator, stopReasonForHistoryLoad, type HistoryScrollTarget } from "./historyLoader";
import type { NormalizedTurn } from "../domain/types";

describe("DeepSeek history window merging", () => {
  it("prepends older loaded windows while preserving current newer turns", () => {
    const current = [turn("user", "new question"), turn("assistant", "new answer")];
    const olderWindow = [turn("user", "old question"), turn("assistant", "old answer"), turn("user", "new question")];

    expect(mergeTurnWindows(current, olderWindow).map((item) => item.text)).toEqual(["old question", "old answer", "new question", "new answer"]);
  });

  it("deduplicates fully overlapping windows", () => {
    const current = [turn("user", "question"), turn("assistant", "answer")];

    expect(mergeTurnWindows(current, current).map((item) => item.text)).toEqual(["question", "answer"]);
  });
});

describe("DeepSeek scroll target scoring", () => {
  it("prefers message-dense chat containers over generic scrollable wrappers", () => {
    const chatContainer = fakeElement({ tagName: "MAIN", className: "chat-list", scrollHeight: 1800, clientHeight: 700, messageCount: 6 });
    const genericWrapper = fakeElement({ tagName: "DIV", className: "layout", scrollHeight: 1700, clientHeight: 700, messageCount: 0 });

    expect(scoreScrollElement(chatContainer)).toBeGreaterThan(scoreScrollElement(genericWrapper));
  });
});

describe("DeepSeek history load stopping", () => {
  it("continues first round even when the page starts at top so lazy content can settle", () => {
    expect(stopReasonForHistoryLoad({ round: 1, maxRounds: 5, noNewRounds: 0, stableRounds: 2, atTop: true })).toBe("max-rounds");
  });

  it("stops on stable no-new rounds before exhausting the safety cap", () => {
    expect(stopReasonForHistoryLoad({ round: 3, maxRounds: 10, noNewRounds: 2, stableRounds: 2, atTop: false })).toBe("stable");
  });
});

describe("loadDeepSeekHistory", () => {
  it("collects older turns without requiring manual scrolling and restores position", async () => {
    const target = fakeTarget(1200, 2000, 600);
    const windows = [
      [turn("user", "latest question"), turn("assistant", "latest answer")],
      [turn("user", "older question"), turn("assistant", "older answer"), turn("user", "latest question")]
    ];
    let calls = 0;

    const result = await loadDeepSeekHistory({} as ParentNode, "https://chat.deepseek.com/a/chat/s/test", {
      scrollTarget: target,
      maxRounds: 3,
      stableRounds: 2,
      waitForIdle: async () => undefined,
      extractTurns: () => windows[Math.min(calls++, windows.length - 1)]
    });

    expect(result.turns.map((item) => item.text)).toEqual(["older question", "older answer", "latest question", "latest answer"]);
    expect(result.turns.map((item) => item.source.messageIndex)).toEqual([0, 1, 2, 3]);
    expect(target.scrollTop).toBe(1200);
  });
});

describe("seekDeepSeekLocator", () => {
  it("scrolls upward until a target can be jumped to", async () => {
    const target = fakeTarget(1200, 2400, 600);
    let attempts = 0;

    const result = await seekDeepSeekLocator({} as ParentNode, {
      scrollTarget: target,
      maxRounds: 4,
      waitForIdle: async () => undefined,
      extractTurns: () => [],
      tryJump: () => ++attempts >= 3
    });

    expect(result.reason).toBe("target-found");
    expect(result.rounds).toBe(3);
    expect(target.scrollTop).toBeLessThan(1200);
  });
});

function turn(role: NormalizedTurn["role"], text: string): NormalizedTurn {
  return {
    id: `${role}:${text}`,
    role,
    text,
    markdown: text,
    createdAt: "2026-05-26T00:00:00.000Z",
    source: {
      url: "https://chat.deepseek.com/a/chat/s/test",
      conversationId: "test",
      messageIndex: 0,
      messageHash: `${role}:${text}`,
      selector: `[data-id='${role}:${text}']`,
      textQuote: text
    }
  };
}

function fakeTarget(scrollTop: number, scrollHeight: number, clientHeight: number): HistoryScrollTarget {
  return {
    scrollTop,
    scrollHeight,
    clientHeight,
    setScrollTop(top: number) {
      this.scrollTop = top;
    }
  };
}

function fakeElement(options: { tagName: string; className: string; scrollHeight: number; clientHeight: number; messageCount: number }): Element {
  return {
    tagName: options.tagName,
    className: options.className,
    scrollHeight: options.scrollHeight,
    clientHeight: options.clientHeight,
    querySelectorAll: () => ({ length: options.messageCount })
  } as unknown as Element;
}
