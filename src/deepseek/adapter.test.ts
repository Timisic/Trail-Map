import { afterEach, describe, expect, it } from "vitest";
import { activateDeepSeekQuestionNavigation, candidateTextMatchesQuote, cleanDeepSeekUserQuestionText, extractDeepSeekTurns, getDeepSeekConversationId, sourceMatchesCurrentConversation, shouldScrollIntoView } from "./adapter";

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

describe("DeepSeek original question extraction", () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { document?: unknown }).document;
  });

  it("prefers DeepSeek's right-side question navigation over mixed visible answer text", () => {
    installDomGlobals();
    const root = fakeRoot([
      fakeElement("aside", "deepseek-right-question-nav", [
        fakeElement("button", "", [], "总结文章内容"),
        fakeElement("button", "", [], "文章和风险投资有什么关系？"),
        fakeElement("button", "", [], "分条目总结文章在均衡分析中的内容")
      ], "", 900),
      fakeElement("main", "chat-message-list", [
        fakeElement("article", "message assistant", [], "这篇文章研究的是公共物品博弈中的合作行为，包含大量 AI 回答文本。"),
        fakeElement("article", "message assistant", [], "以下是文章在均衡分析部分的核心内容分条目总结。")
      ])
    ]);

    const turns = extractDeepSeekTurns(root as unknown as ParentNode, "https://chat.deepseek.com/share/test");

    expect(turns.map((turn) => turn.text)).toEqual(["总结文章内容", "文章和风险投资有什么关系？", "分条目总结文章在均衡分析中的内容"]);
    expect(turns.every((turn) => turn.role === "user")).toBe(true);
    expect(turns.map((turn) => turn.text).join("\n")).not.toContain("公共物品博弈中的合作行为");
  });


  it("keeps DeepSeek's compact right rail ahead of AI answer headings that look like questions", () => {
    installDomGlobals();
    const root = fakeRoot([
      fakeElement("aside", "deepseek-right-question-nav", [
        fakeElement("button", "right-rail-item", [], "总结文章内容"),
        fakeElement("button", "right-rail-item", [], "图2中的彩色和灰色区域中的每个点意味着什么？")
      ], "", 900),
      fakeElement("div", "chat-message-list", [
        fakeElement("div", "answer-heading", [], "2. 为什么阈值博弈可以在单次中实现社会最优？"),
        fakeElement("div", "answer-heading", [], "为什么在阈值博弈中，全背叛不是纳什均衡点？"),
        fakeElement("div", "answer-heading", [], "1. 为什么全背叛是纳什均衡？"),
        fakeElement("div", "answer-heading", [], "能否达到阈值？")
      ], "", 200)
    ]);

    const turns = extractDeepSeekTurns(root as unknown as ParentNode, "https://chat.deepseek.com/share/test");

    expect(turns.map((turn) => turn.text)).toEqual(["总结文章内容", "图2中的彩色和灰色区域中的每个点意味着什么？"]);
  });

  it("uses the visible chat question as the source locator when the right rail supplies the question list", () => {
    installDomGlobals();
    const navButton = fakeElement("button", "right-rail-item", [], "什么是公共物品博弈？");
    const otherNavButton = fakeElement("button", "right-rail-item", [], "总结文章内容");
    const chatQuestion = fakeElement("article", "message user", [], "什么是公共物品博弈？");
    const root = fakeRoot([
      fakeElement("aside", "deepseek-right-question-nav", [otherNavButton, navButton], "", 900),
      fakeElement("main", "chat-message-list", [chatQuestion])
    ]);

    const turns = extractDeepSeekTurns(root as unknown as ParentNode, "https://chat.deepseek.com/share/test");

    expect(turns.map((turn) => turn.text)).toEqual(["总结文章内容", "什么是公共物品博弈？"]);
    const matchedTurn = turns.find((turn) => turn.text === "什么是公共物品博弈？");
    expect(matchedTurn).toBeDefined();
    expect(chatQuestion.getAttribute("data-tree-mvp-message-id")).toBe(matchedTurn?.id);
    expect(navButton.getAttribute("data-tree-mvp-message-id")).toBeNull();
  });

  it("can activate the DeepSeek question navigation before resolving a not-yet-visible source", () => {
    installDomGlobals();
    const first = fakeElement("button", "right-rail-item", [], "总结文章内容");
    const target = fakeElement("button", "right-rail-item", [], "图2中的彩色和灰色区域中的每个点意味着什么？");
    const root = fakeRoot([fakeElement("aside", "deepseek-right-question-nav", [first, target], "", 900)]);

    expect(activateDeepSeekQuestionNavigation("图2中的彩色和灰色区域", root as unknown as ParentNode)).toBe(true);
    expect(first.clickCount).toBe(0);
    expect(target.clickCount).toBe(1);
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

function installDomGlobals(): void {
  (globalThis as unknown as { window: unknown }).window = {
    location: { pathname: "/share/test", search: "" },
    innerWidth: 1200,
    getComputedStyle: () => ({ display: "block", visibility: "visible" })
  };
  (globalThis as unknown as { document: unknown }).document = { title: "DeepSeek - Test" };
}

class FakeElement {
  tagName: string;
  className: string;
  innerText: string;
  children: FakeElement[];
  private attributes: Record<string, string>;
  private rectLeft: number;
  clickCount = 0;

  constructor(tagName: string, className: string, children: FakeElement[] = [], innerText = "", rectLeft = 0, attributes: Record<string, string> = {}) {
    this.tagName = tagName.toUpperCase();
    this.className = className;
    this.children = children;
    this.innerText = innerText || children.map((child) => child.innerText).filter(Boolean).join("\n");
    this.rectLeft = rectLeft;
    this.attributes = { ...attributes };
  }

  querySelectorAll<T = FakeElement>(selector: string): T[] {
    const descendants = this.descendants();
    if (selector.trim() === "*") return descendants as T[];
    return descendants.filter((element) => element.matchesAny(selector)) as T[];
  }

  getAttribute(name: string): string | null {
    if (name === "class") return this.className;
    return this.attributes[name] ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }

  click(): void {
    this.clickCount += 1;
  }

  contains(other: FakeElement): boolean {
    return other === this || this.children.some((child) => child.contains(other));
  }

  getBoundingClientRect(): Pick<DOMRect, "left"> {
    return { left: this.rectLeft };
  }

  private descendants(): FakeElement[] {
    return this.children.flatMap((child) => [child, ...child.descendants()]);
  }

  private matchesAny(selector: string): boolean {
    return selector.split(",").map((item) => item.trim()).some((item) => this.matchesSimple(item));
  }

  private matchesSimple(selector: string): boolean {
    if (!selector) return false;
    if (selector.includes(" ")) return this.matchesSimple(selector.split(/\s+/).at(-1) ?? selector);
    if (selector === this.tagName.toLowerCase()) return true;
    const classContains = selector.match(/^\[class\*=['\"](.+)['\"]\]$/);
    if (classContains) return this.className.includes(classContains[1]);
    const attrExists = selector.match(/^\[([^=\]*]+)\]$/);
    if (attrExists) return this.getAttribute(attrExists[1]) !== null;
    const roleMatch = selector.match(/^\[role=['\"](.+)['\"]\]$/);
    if (roleMatch) return this.getAttribute("role") === roleMatch[1];
    const attrContains = selector.match(/^\[([^=\]*]+)\*=['\"](.+)['\"]\]$/);
    if (attrContains) return this.getAttribute(attrContains[1])?.includes(attrContains[2]) ?? false;
    return false;
  }
}

function fakeElement(tagName: string, className: string, children: FakeElement[] = [], innerText = "", rectLeft = 0, attributes: Record<string, string> = {}): FakeElement {
  return new FakeElement(tagName, className, children, innerText, rectLeft, attributes);
}

function fakeRoot(children: FakeElement[]): { querySelectorAll: (selector: string) => FakeElement[] } {
  return {
    querySelectorAll(selector: string): FakeElement[] {
      return children.flatMap((child) => [child, ...child.querySelectorAll<FakeElement>("*")]).filter((element) => (element as FakeElement)["matchesAny"](selector));
    }
  };
}
