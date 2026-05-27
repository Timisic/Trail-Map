import { afterEach, describe, expect, it } from "vitest";
import { activateDeepSeekQuestionNavigation, candidateTextMatchesQuote, cleanDeepSeekUserQuestionText, extractDeepSeekTurns, findLocatorTarget, getDeepSeekConversationId, sourceMatchesCurrentConversation, shouldScrollIntoView } from "./adapter";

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


  it("uses DeepSeek's native right rail instead of the long conversation-history sidebar", () => {
    installDomGlobals();
    const historyItems = Array.from({ length: 40 }, (_, index) =>
      fakeElement("button", "history-item", [], `什么是历史侧栏问题${index + 1}？`)
    );
    const nativeItems = [
      "总结文章内容",
      "文章和风险投资有什么关系？",
      "翻译文章除参考文献外的全部内容",
      "翻译The dynamics of cooperation in asymmetric public goods games文献8-9页的内容，不用翻译参考文献",
      "生活中有哪些公共物品博弈的例子？",
      "什么是公共物品博弈？",
      "为了直观理解个体在这些不同情景下的激励，我们首先比较博弈的纳什均衡(44)。也就是说，我们探究哪些博弈结果具有没有任何单方面偏离的动机的属性。这句是什么意思？",
      "分条目总结文章在均衡分析中的内容",
      "图2中的彩色和灰色区域中的每个点意味着什么？",
      "为什么完全背叛也在彩色区域？",
      "什么是均衡点？",
      "为什么说“在阈值公共品博弈中，社会最优结果在一次性（非重复）博弈中就已经可以实现。”",
    ];
    const root = fakeRoot([
      fakeElement("aside", "conversation-sidebar", historyItems, "开启新对话\n昨天\n7 天内\n30 天内", 0),
      fakeElement("aside", "deepseek-right-question-nav", nativeItems.map((text) => fakeElement("button", "right-rail-item", [], text)), "", 900)
    ]);

    const turns = extractDeepSeekTurns(root as unknown as ParentNode, "https://chat.deepseek.com/share/test");

    expect(turns.map((turn) => turn.text)).toEqual(nativeItems);
  });

  it("keeps every native right-rail prompt even when a user prompt is imperative or pasted text", () => {
    installDomGlobals();
    const longPastedPrompt =
      "我们的分析表明，合作或不合作的动机在不同的博弈变体中可能有很大差异。在线性公共品博弈中，合作是由互惠驱动的；相比之下，在阈值公共品博弈中，互惠在维持合作方面作用有限。相反，群体面临协调问题。请根据这一段总结结论。";
    const nativeItems = [
      "为什么在阈值博弈中，全背叛不是纳什均衡点？",
      "简要列出文章的实验结果",
      "什么是Gini coefficient",
      longPastedPrompt,
      "将上述分条概括翻译英文，尽量使用文章中的原词或原短语",
      "基尼系数如何计算，三种处理中，该系数都下降意味着什么？"
    ];
    const root = fakeRoot([
      fakeElement("aside", "deepseek-right-question-nav", nativeItems.map((text) => fakeElement("button", "right-rail-item", [], text)), "", 900),
      fakeElement("main", "chat-message-list", [
        fakeElement("article", "message assistant", [], "以下是详细的解析：1. 核心差异：一次性博弈的激励结构。")
      ])
    ]);

    const turns = extractDeepSeekTurns(root as unknown as ParentNode, "https://chat.deepseek.com/share/test");

    expect(turns.map((turn) => turn.text)).toEqual(nativeItems);
  });

  it("rejects long declarative AI-answer paragraphs from the native right rail", () => {
    installDomGlobals();
    const longAnswerParagraph =
      "我们的分析表明，合作或不合作的动机在不同的博弈变体中可能有很大差异。在线性公共品博弈中，合作是由互惠驱动的：如果其他人合作，参与者也会合作。因此，参与者可以实现完全合作，其中每个人都贡献全部资源禀赋。由于所有参与者获得相同的收益，完全合作的结果似乎特别公平。当存在对齐的不平等时，完全合作产生的总剩余最高。相比之下，在阈值公共品博弈中，互惠在维持合作方面作用有限。";
    const nativeItems = [
      "什么是Gini coefficient",
      longAnswerParagraph,
      "将上述分条概括翻译英文，尽量使用文章中的原词或原短语"
    ];
    const root = fakeRoot([
      fakeElement("aside", "deepseek-right-question-nav", nativeItems.map((text) => fakeElement("button", "right-rail-item", [], text)), "", 900)
    ]);

    const turns = extractDeepSeekTurns(root as unknown as ParentNode, "https://chat.deepseek.com/share/test");

    expect(turns.map((turn) => turn.text)).toEqual(["什么是Gini coefficient", "将上述分条概括翻译英文，尽量使用文章中的原词或原短语"]);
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

  it("uses visible conversation turns as the source of truth when they cover the right rail", () => {
    installDomGlobals();
    const firstQuestion = fakeElement("article", "message user", [], "总结文章内容");
    const answerWithQuestionHeading = fakeElement("article", "message assistant", [], "为什么这不是用户原始提问？这是 AI 回答中的小标题。");
    const secondQuestion = fakeElement("article", "message user", [], "什么是公共物品博弈？");
    const root = fakeRoot([
      fakeElement("aside", "deepseek-right-question-nav", [
        fakeElement("button", "right-rail-item", [], "总结文章内容"),
        fakeElement("button", "right-rail-item", [], "什么是公共物品博弈？")
      ], "", 900),
      fakeElement("main", "chat-message-list", [firstQuestion, answerWithQuestionHeading, secondQuestion])
    ]);

    const turns = extractDeepSeekTurns(root as unknown as ParentNode, "https://chat.deepseek.com/share/test");

    expect(turns.filter((turn) => turn.role === "user").map((turn) => turn.text)).toEqual(["总结文章内容", "什么是公共物品博弈？"]);
    expect(turns.find((turn) => turn.text.includes("不是用户原始提问"))?.role).toBe("assistant");
    expect(firstQuestion.getAttribute("data-tree-mvp-message-id")).toBe(turns[0]?.id);
    expect(secondQuestion.getAttribute("data-tree-mvp-message-id")).toBe(turns[2]?.id);
  });

  it("keeps long explicit user prompts from the visible conversation", () => {
    installDomGlobals();
    const longPastedPrompt =
      "我们的分析表明，合作或不合作的动机在不同的博弈变体中可能有很大差异。在线性公共品博弈中，合作是由互惠驱动的；相比之下，在阈值公共品博弈中，互惠在维持合作方面作用有限。相反，群体面临协调问题。请根据这一段总结结论。";
    const root = fakeRoot([fakeElement("main", "chat-message-list", [fakeElement("article", "message user", [], longPastedPrompt)])]);

    const turns = extractDeepSeekTurns(root as unknown as ParentNode, "https://chat.deepseek.com/share/test");

    expect(turns.map((turn) => turn.text)).toEqual([longPastedPrompt]);
    expect(turns[0]?.role).toBe("user");
  });

  it("uses the visible chat question as the source locator when the right rail supplies missing questions", () => {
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

  it("does not resolve a source jump to DeepSeek's native right rail when the original question is not visible", () => {
    installDomGlobals();
    const railItem = fakeElement("div", "right-rail-item", [], "什么是公共物品博弈？");
    const rail = fakeElement("aside", "deepseek-right-question-nav", [railItem], "", 900, { "data-tree-mvp-question-nav-root": "true" });
    (globalThis as unknown as { document: unknown }).document = fakeDocument([rail]);

    expect(findLocatorTarget(undefined, "什么是公共物品博弈？")).toBeUndefined();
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
  parentElement: FakeElement | null = null;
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
    this.children.forEach((child) => {
      child.parentElement = this;
    });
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

  closest<T = FakeElement>(selector: string): T | null {
    let current: FakeElement | null = this;
    while (current) {
      if (current.matchesAny(selector)) return current as T;
      current = current.parentElement;
    }
    return null;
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

function fakeDocument(children: FakeElement[]): { title: string; querySelector: () => null; querySelectorAll: (selector: string) => FakeElement[] } {
  const root = fakeRoot(children);
  return {
    title: "DeepSeek - Test",
    querySelector: () => null,
    querySelectorAll: root.querySelectorAll
  };
}
