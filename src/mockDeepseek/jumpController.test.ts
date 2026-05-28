import { describe, expect, it, vi } from "vitest";
import { mockConversation } from "./fixture-5rg51ibx2pl7gnkt2f";
import { findQuestion, jumpToMockQuestion, questionDomId, visibleQuestionCount, type JumpDocument, type JumpElement } from "./jumpController";

describe("mock DeepSeek deterministic jump", () => {
  it("keeps one stable DOM id per user question", () => {
    expect(visibleQuestionCount(mockConversation)).toBe(16);
    expect(questionDomId("question-03")).toBe("mock-question-question-03");
    expect(findQuestion(mockConversation, "question-03")?.title).toBe("生活中有哪些公共物品博弈的例子？");
  });

  it("jumps by id without scanning text or history", () => {
    vi.useFakeTimers();
    const add = vi.fn();
    const remove = vi.fn();
    const scrollIntoView = vi.fn();
    const focus = vi.fn();
    const element: JumpElement = { scrollIntoView, focus, classList: { add, remove } };
    const doc: JumpDocument = {
      getElementById: vi.fn((id: string) => (id === questionDomId("question-10") ? element : null))
    };

    expect(jumpToMockQuestion("question-10", doc)).toBe(true);
    expect(doc.getElementById).toHaveBeenCalledWith("mock-question-question-10");
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "instant" });
    expect(add).toHaveBeenCalledWith("is-jump-highlighted");
    vi.runAllTimers();
    expect(remove).toHaveBeenCalledWith("is-jump-highlighted");
    vi.useRealTimers();
  });

  it("reports a failed jump when the fixed anchor is absent", () => {
    const doc: JumpDocument = { getElementById: () => null };
    expect(jumpToMockQuestion("missing", doc)).toBe(false);
  });
});
