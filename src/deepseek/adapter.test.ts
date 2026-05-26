import { describe, expect, it } from "vitest";
import { candidateTextMatchesQuote, cleanDeepSeekUserQuestionText, getDeepSeekConversationId, sourceMatchesCurrentConversation, shouldScrollIntoView } from "./adapter";

describe("DeepSeek source identity", () => {
  it("uses the shared conversation slug instead of volatile query parameters", () => {
    const first = locationLike("/a/chat/s/68d8ffda-0a6f-4a83-9907-4b881ae7cf12", "?from=reload");
    const second = locationLike("/a/chat/s/68d8ffda-0a6f-4a83-9907-4b881ae7cf12", "");

    expect(getDeepSeekConversationId(first)).toBe(getDeepSeekConversationId(second));
  });

  it("matches imported sources by conversation id or canonical URL path", () => {
    const current = locationLike("/a/chat/s/current-paper", "?temporary=1");

    expect(sourceMatchesCurrentConversation({ conversationId: getDeepSeekConversationId(current) }, current)).toBe(true);
    expect(sourceMatchesCurrentConversation({ conversationId: "older", url: "https://chat.deepseek.com/a/chat/s/current-paper" }, current)).toBe(true);
    expect(sourceMatchesCurrentConversation({ conversationId: "other", url: "https://chat.deepseek.com/a/chat/s/other-paper" }, current)).toBe(false);
  });
});

describe("source jump scrolling", () => {
  it("does not scroll when the caller requests highlight-only behavior", () => {
    expect(shouldScrollIntoView(rect(120, 220), { width: 1000, height: 800 }, "never")).toBe(false);
  });

  it("does not scroll when the target is already visible", () => {
    expect(shouldScrollIntoView(rect(120, 220), { width: 1000, height: 800 }, "if-needed")).toBe(false);
  });

  it("scrolls when the target is offscreen and scrolling is allowed", () => {
    expect(shouldScrollIntoView(rect(1200, 1320), { width: 1000, height: 800 }, "if-needed")).toBe(true);
  });
});

describe("source jump quote matching", () => {
  it("rejects stale indexed messages when their text does not contain the requested quote", () => {
    expect(candidateTextMatchesQuote("方法是分层索引。", "结果是准确率提升23%")).toBe(false);
  });

  it("matches quotes across punctuation differences before accepting an indexed message", () => {
    expect(candidateTextMatchesQuote("分层助手在“核对来源”任务上准确率提升23%。", "在核对来源任务上准确率提升23%")).toBe(true);
  });
});

describe("DeepSeek user question cleanup", () => {
  it("removes uploaded-file labels before storing the original question", () => {
    expect(cleanDeepSeekUserQuestionText("paper-name (1).pdf PDF 4.17MB 总结文章内容")).toBe("总结文章内容");
    expect(cleanDeepSeekUserQuestionText("1-s2.0-S1364661325001524-main-3.pdf PDF 924.95KB 翻译第8-9页")).toBe("翻译第8-9页");
  });
});

function locationLike(pathname: string, search = ""): Location {
  return { pathname, search } as Location;
}

function rect(top: number, bottom: number): DOMRect {
  return { top, bottom, left: 0, right: 100, width: 100, height: bottom - top } as DOMRect;
}
