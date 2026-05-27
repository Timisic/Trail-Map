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

  it("does not choose DeepSeek's left conversation-history sidebar as the history scroll target", () => {
    const pageScroller = fakeElement({
      tagName: "HTML",
      className: "",
      scrollHeight: 5200,
      clientHeight: 900,
      messageCount: 8,
      text: "来自分享的对话 给 DeepSeek 发送消息 内容由 AI 生成"
    });
    const leftHistorySidebar = fakeElement({
      tagName: "DIV",
      className: "sidebar conversation-history",
      scrollHeight: 12000,
      clientHeight: 900,
      messageCount: 0,
      text: "开启新对话 昨天 7 天内 30 天内 2026-04 Codex 403 错误解决 用户询问Agent任务清晰度"
    });

    expect(scoreScrollElement(pageScroller)).toBeGreaterThan(scoreScrollElement(leftHistorySidebar));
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
  it("can be cancelled while scanning and returns the turns found so far", async () => {
    const target = fakeTarget(1200, 3000, 600);
    const controller = new AbortController();
    let calls = 0;

    const result = await loadDeepSeekHistory({} as ParentNode, "https://chat.deepseek.com/a/chat/s/test", {
      scrollTarget: target,
      maxRounds: 8,
      waitForIdle: async () => {
        controller.abort();
      },
      signal: controller.signal,
      extractTurns: () => {
        calls += 1;
        return [turn("user", `question ${calls}`)];
      }
    });

    expect(result.reason).toBe("cancelled");
    expect(result.turns.map((item) => item.text)).toEqual(["question 1"]);
    expect(target.scrollTop).toBe(1200);
  });

  it("collects both earlier and later DeepSeek right-rail windows from the current viewport", async () => {
    const target = fakeTarget(600, 1800, 600);

    const result = await loadDeepSeekHistory({} as ParentNode, "https://chat.deepseek.com/a/chat/s/test", {
      scrollTarget: target,
      maxRounds: 8,
      stableRounds: 2,
      waitForIdle: async () => undefined,
      extractTurns: () => {
        if (target.scrollTop < 300) return [turn("user", "old question"), turn("user", "middle question")];
        if (target.scrollTop < 900) return [turn("user", "middle question")];
        return [turn("user", "middle question"), turn("user", "new question")];
      }
    });

    expect(result.turns.map((item) => item.text)).toEqual(["old question", "middle question", "new question"]);
    expect(target.scrollTop).toBe(600);
  });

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

function fakeElement(options: { tagName: string; className: string; scrollHeight: number; clientHeight: number; messageCount: number; text?: string }): Element {
  return {
    tagName: options.tagName,
    className: options.className,
    textContent: options.text ?? "",
    innerText: options.text ?? "",
    scrollHeight: options.scrollHeight,
    clientHeight: options.clientHeight,
    getAttribute(name: string) {
      if (name === "class") return options.className;
      return "";
    },
    querySelectorAll: () => ({ length: options.messageCount })
  } as unknown as Element;
}
