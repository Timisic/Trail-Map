import { makeId, stableHash } from "../domain/hash";
import { createTextAnchor, normalizeAnchorText } from "../domain/textAnchor";
import type { ConversationRole, NormalizedTurn, TextAnchorSelector } from "../domain/types";

export type SourceJumpScrollBehavior = "always" | "if-needed" | "never";

interface RawMessageCandidate {
  element: HTMLElement;
  role: ConversationRole;
  text: string;
}

export function getDeepSeekConversationId(locationLike: Location = window.location): string {
  const routeKey = canonicalDeepSeekConversationPath(locationLike.pathname) ?? `${locationLike.pathname}${locationLike.search}`;
  return stableHash(routeKey || document.title || "deepseek");
}

export function extractDeepSeekTurns(root: ParentNode = document, url = window.location.href): NormalizedTurn[] {
  const conversationId = getDeepSeekConversationId();
  const candidates = findMessageCandidates(root);
  return candidates.map((candidate, index) => {
    const messageHash = makeId("msg", `${conversationId}:${index}:${candidate.text}`);
    const locatorSelector = `data-tree-mvp-message-id="${messageHash}"`;
    candidate.element.setAttribute("data-tree-mvp-message-id", messageHash);
    candidate.element.setAttribute("data-tree-mvp-message-index", String(index));
    return {
      id: messageHash,
      role: candidate.role,
      text: candidate.text,
      markdown: candidate.text,
      createdAt: new Date().toISOString(),
      source: {
        url,
        conversationId,
        messageIndex: index,
        messageHash,
        selector: `[${locatorSelector}]`,
        textQuote: candidate.text.slice(0, 100)
      }
    };
  });
}

export function sourceMatchesCurrentConversation(
  source: { conversationId: string; url?: string },
  locationLike: Location = window.location
): boolean {
  const currentConversationId = getDeepSeekConversationId(locationLike);
  if (source.conversationId === currentConversationId) return true;
  const currentPath = canonicalDeepSeekConversationPath(locationLike.pathname);
  if (!currentPath || !source.url) return false;
  return canonicalDeepSeekConversationPathFromUrl(source.url) === currentPath;
}

export function jumpToLocator(
  selector?: string,
  textQuote?: string,
  textAnchor?: TextAnchorSelector,
  scrollBehavior: SourceJumpScrollBehavior = "if-needed",
  messageIndex?: number
): boolean {
  removePreviousHighlights();
  ensureHighlightStyles();
  const target = findLocatorTarget(selector, textQuote, messageIndex);
  if (!target) return false;
  const anchor = textAnchor ?? (textQuote ? { exact: textQuote } : undefined);
  const precise = anchor ? highlightTextAnchor(target, anchor) ?? highlightTextAnchor(document.body, anchor) : undefined;
  const scrollTarget = precise ?? target;
  if (shouldScrollIntoView(scrollTarget.getBoundingClientRect(), viewportSize(), scrollBehavior)) {
    scrollTarget.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  scrollTarget.animate(
    [
      { backgroundColor: "rgba(20, 184, 166, 0.24)" },
      { backgroundColor: "rgba(20, 184, 166, 0)" }
    ],
    { duration: 1600, easing: "ease-out" }
  );
  return true;
}

export function activateDeepSeekQuestionNavigation(textQuote?: string, root: ParentNode = document): boolean {
  const quote = textQuote?.replace(/\s+/g, " ").trim();
  if (!quote) return false;
  const navigation = bestQuestionNavigation(root);
  if (!navigation) return false;
  markQuestionNavigation(navigation.container, navigation.items);
  const target = navigation.items.find((item) => candidateTextMatchesQuote(item.text, quote) || candidateTextMatchesQuote(quote, item.text));
  if (!target) return false;
  target.element.click();
  return true;
}

export function shouldScrollIntoView(
  rect: Pick<DOMRect, "top" | "bottom">,
  viewport: { width: number; height: number },
  behavior: SourceJumpScrollBehavior
): boolean {
  if (behavior === "never") return false;
  if (behavior === "always") return true;
  const padding = Math.min(120, Math.max(48, viewport.height * 0.12));
  return rect.top < padding || rect.bottom > viewport.height - padding;
}

export function candidateTextMatchesQuote(candidateText: string, quote: string): boolean {
  const normalizedQuote = normalizeAnchorText(quote);
  return candidateText.replace(/\s+/g, " ").includes(quote) || normalizeAnchorText(candidateText).includes(normalizedQuote);
}

function viewportSize(): { width: number; height: number } {
  return { width: window.innerWidth, height: window.innerHeight };
}

function canonicalDeepSeekConversationPath(pathname: string): string | undefined {
  const match = pathname.match(/\/(?:a\/)?chat\/s\/([^/?#]+)/i);
  return match ? `/chat/s/${match[1]}` : undefined;
}

function canonicalDeepSeekConversationPathFromUrl(value: string): string | undefined {
  try {
    return canonicalDeepSeekConversationPath(new URL(value).pathname);
  } catch {
    return undefined;
  }
}

function findLocatorTarget(selector?: string, textQuote?: string, messageIndex?: number): HTMLElement | undefined {
  const quote = textQuote?.replace(/\s+/g, " ").trim();
  if (selector) {
    const selected = document.querySelector<HTMLElement>(selector);
    if (selected && quote && isInsideQuestionNavigation(selected)) {
      const visibleQuestion = findSmallestTextMatch(document, quote, { excludeQuestionNavigation: true });
      if (visibleQuestion) return visibleQuestion;
    }
    const matched = selected && quote ? findSmallestTextMatch(selected, quote) : selected;
    if (matched) return matched;
  }
  if (typeof messageIndex === "number") {
    const selected = document.querySelector<HTMLElement>(`[data-tree-mvp-message-index="${messageIndex}"]`);
    const indexedMatch = selected && quote ? findSmallestTextMatch(selected, quote, { excludeQuestionNavigation: true }) : selected;
    if (indexedMatch) return indexedMatch;
    const indexedMessages = [...document.querySelectorAll<HTMLElement>("[data-tree-mvp-message-index]")].filter((element) => !isInsideQuestionNavigation(element));
    const nearby = indexedMessages[Math.min(Math.max(0, messageIndex), indexedMessages.length - 1)];
    const nearbyMatch = nearby && quote ? findSmallestTextMatch(nearby, quote, { excludeQuestionNavigation: true }) : nearby;
    if (nearbyMatch) return nearbyMatch;
  }
  if (!quote) return undefined;
  return findSmallestTextMatch(document, quote, { excludeQuestionNavigation: true }) ?? findSmallestTextMatch(document, quote);
}

function findSmallestTextMatch(root: ParentNode, quote: string, options: { excludeQuestionNavigation?: boolean } = {}): HTMLElement | undefined {
  return [...root.querySelectorAll<HTMLElement>("div, section, article, p, li, h1, h2, h3, h4")]
    .filter((element) => !options.excludeQuestionNavigation || !isInsideQuestionNavigation(element))
    .filter((element) => candidateTextMatchesQuote(visibleText(element), quote))
    .sort((left, right) => visibleText(left).length - visibleText(right).length)[0];
}

interface IndexedChar {
  node: Text;
  offset: number;
}

function highlightTextAnchor(root: ParentNode, selector: TextAnchorSelector, allowFuzzyFallback = true): HTMLElement | undefined {
  const normalizedQuote = normalizeAnchorText(selector.exact);
  if (!normalizedQuote) return undefined;
  const index = buildTextIndex(root);
  const start = findBestMatch(index.text, normalizedQuote, selector);
  if (start === undefined) {
    if (!allowFuzzyFallback) return undefined;
    const fallbackAnchor = createTextAnchor(textContentForAnchor(root), selector.exact);
    if (!fallbackAnchor || normalizeAnchorText(fallbackAnchor.exact) === normalizedQuote) return undefined;
    return highlightTextAnchor(root, fallbackAnchor, false);
  }
  const end = start + normalizedQuote.length;
  const spans: HTMLElement[] = [];
  const affected = affectedTextNodes(index.positions, start, end);
  for (const item of affected.reverse()) {
    const range = document.createRange();
    range.setStart(item.node, item.startOffset);
    range.setEnd(item.node, item.endOffset);
    const span = document.createElement("mark");
    span.className = "tree-mvp-source-highlight";
    try {
      range.surroundContents(span);
      spans.unshift(span);
    } catch {
      const fallback = item.node.parentElement;
      if (fallback) fallback.classList.add("tree-mvp-source-highlight-fallback");
    }
  }
  return spans[0];
}

function textContentForAnchor(root: ParentNode): string {
  if (root instanceof HTMLElement) return visibleText(root);
  return root.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

function buildTextIndex(root: ParentNode): { text: string; positions: IndexedChar[] } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || parent.closest("#tree-mvp-root, .tree-mvp-source-highlight, script, style")) return NodeFilter.FILTER_REJECT;
      if (!node.textContent?.trim()) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  let text = "";
  const positions: IndexedChar[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const value = node.data;
    for (let offset = 0; offset < value.length; offset += 1) {
      const normalized = normalizeAnchorText(value[offset]);
      if (!normalized) continue;
      text += normalized;
      positions.push({ node, offset });
    }
  }
  return { text, positions };
}

function affectedTextNodes(positions: IndexedChar[], start: number, end: number): Array<{ node: Text; startOffset: number; endOffset: number }> {
  const slices = positions.slice(start, end);
  const byNode = new Map<Text, { node: Text; startOffset: number; endOffset: number }>();
  for (const position of slices) {
    const current = byNode.get(position.node);
    if (current) {
      current.startOffset = Math.min(current.startOffset, position.offset);
      current.endOffset = Math.max(current.endOffset, position.offset + 1);
    } else {
      byNode.set(position.node, { node: position.node, startOffset: position.offset, endOffset: position.offset + 1 });
    }
  }
  return [...byNode.values()];
}

function findBestMatch(normalizedText: string, normalizedQuote: string, selector: TextAnchorSelector): number | undefined {
  const matches = findAllMatches(normalizedText, normalizedQuote);
  if (matches.length === 0) return undefined;
  return matches
    .map((start) => ({ start, score: scoreMatch(normalizedText, start, start + normalizedQuote.length, selector) }))
    .sort((left, right) => right.score - left.score || left.start - right.start)[0]?.start;
}

function findAllMatches(source: string, query: string): number[] {
  const matches: number[] = [];
  let index = source.indexOf(query);
  while (index >= 0) {
    matches.push(index);
    index = source.indexOf(query, index + 1);
  }
  return matches;
}

function scoreMatch(normalizedText: string, start: number, end: number, selector: TextAnchorSelector): number {
  let score = normalizeAnchorText(selector.exact).length * 10;
  if (selector.prefix) score += commonSuffixLength(normalizedText.slice(0, start), normalizeAnchorText(selector.prefix)) * 4;
  if (selector.suffix) score += commonPrefixLength(normalizedText.slice(end), normalizeAnchorText(selector.suffix)) * 4;
  return score;
}

function commonPrefixLength(left: string, right: string): number {
  const length = Math.min(left.length, right.length);
  let index = 0;
  while (index < length && left[index] === right[index]) index += 1;
  return index;
}

function commonSuffixLength(left: string, right: string): number {
  const length = Math.min(left.length, right.length);
  let index = 0;
  while (index < length && left[left.length - 1 - index] === right[right.length - 1 - index]) index += 1;
  return index;
}

function ensureHighlightStyles(): void {
  if (document.getElementById("tree-mvp-source-highlight-style")) return;
  const style = document.createElement("style");
  style.id = "tree-mvp-source-highlight-style";
  style.textContent = `
    .tree-mvp-source-highlight,
    .tree-mvp-source-highlight-fallback {
      background: rgba(250, 204, 21, 0.55) !important;
      box-shadow: 0 0 0 3px rgba(250, 204, 21, 0.3), 0 6px 18px rgba(217, 119, 6, 0.22) !important;
      border-radius: 4px;
      transition: background 0.2s ease;
    }
  `;
  document.documentElement.append(style);
}

function removePreviousHighlights(): void {
  document.querySelectorAll("mark.tree-mvp-source-highlight").forEach((mark) => {
    mark.replaceWith(document.createTextNode(mark.textContent ?? ""));
  });
  document.querySelectorAll(".tree-mvp-source-highlight-fallback").forEach((element) => {
    element.classList.remove("tree-mvp-source-highlight-fallback");
  });
  document.body.normalize();
}

function findMessageCandidates(root: ParentNode): RawMessageCandidate[] {
  const navigationQuestions = findDeepSeekQuestionNavigationCandidates(root);
  if (navigationQuestions.length >= 2) return navigationQuestions;

  const selectors = [
    "[data-message-author-role]",
    "[data-testid*='conversation-turn']",
    "[class*='message']",
    "[class*='chat'] article",
    "article"
  ];
  const elements = uniqueElements(selectors.flatMap((selector) => [...root.querySelectorAll<HTMLElement>(selector)]));
  const candidates = elements
    .map((element) => toCandidate(element))
    .filter((candidate): candidate is RawMessageCandidate => Boolean(candidate && candidate.text.length >= 2));

  if (candidates.length >= 2) return dedupeNested(candidates);
  return fallbackCandidates(root);
}

function findDeepSeekQuestionNavigationCandidates(root: ParentNode): RawMessageCandidate[] {
  const best = bestQuestionNavigation(root);
  if (!best) return [];
  const items = dedupeByText(best.items);
  markQuestionNavigation(best.container, items);
  return items.map((item) => ({
    element: findVisibleChatQuestionElement(root, item.text, best.container) ?? item.element,
    role: "user",
    text: item.text
  }));
}

function bestQuestionNavigation(root: ParentNode): { container: HTMLElement; items: Array<{ element: HTMLElement; text: string }> } | undefined {
  const containerSelectors = [
    "aside",
    "nav",
    "[role='navigation']",
    "[class*='nav']",
    "[class*='toc']",
    "[class*='anchor']",
    "[class*='outline']",
    "[class*='catalog']",
    "[class*='context']",
    "[class*='side']",
    "[class*='right']",
    "div"
  ];
  const containers = uniqueElements(containerSelectors.flatMap((selector) => [...root.querySelectorAll<HTMLElement>(selector)]));
  return containers
    .map((container) => ({ container, items: questionNavigationItems(container), score: scoreQuestionNavigationContainer(container) }))
    .filter((candidate) => candidate.items.length >= 2 && candidate.score > 0)
    .sort((left, right) => right.score - left.score)[0];
}

function findVisibleChatQuestionElement(root: ParentNode, questionText: string, navigationRoot: HTMLElement): HTMLElement | undefined {
  const selectors = [
    "[data-message-author-role]",
    "[data-testid*='conversation-turn']",
    "[class*='message']",
    "[class*='chat'] article",
    "article",
    "main div",
    "main p"
  ];
  const questionKey = normalizeQuestionNavText(questionText);
  const candidates = uniqueElements(selectors.flatMap((selector) => [...root.querySelectorAll<HTMLElement>(selector)]))
    .filter((element) => element !== navigationRoot && !navigationRoot.contains(element) && !element.closest?.("#tree-mvp-root"))
    .map((element) => ({ element, text: cleanDeepSeekUserQuestionText(visibleText(element)), role: inferRole(element, visibleText(element)) }))
    .filter((candidate) => candidate.text && candidate.role !== "assistant")
    .map((candidate) => ({ ...candidate, score: scoreVisibleQuestionMatch(candidate.element, candidate.text, candidate.role, questionText, questionKey) }))
    .filter((candidate) => candidate.score > 0)
    .sort((left, right) => right.score - left.score || left.text.length - right.text.length);
  return candidates[0]?.element;
}

function scoreVisibleQuestionMatch(element: HTMLElement, candidateText: string, role: ConversationRole, questionText: string, questionKey: string): number {
  const candidateKey = normalizeQuestionNavText(candidateText);
  if (!candidateKey || candidateText.length > Math.max(420, questionText.length + 180)) return 0;
  let score = 0;
  if (candidateKey === questionKey) score += 1000;
  else if (candidateKey.includes(questionKey) || questionKey.includes(candidateKey)) score += 650;
  else if (candidateTextMatchesQuote(candidateText, questionText)) score += 420;
  if (score === 0) return 0;
  if (role === "user") score += 220;
  const attrs = `${element.getAttribute("data-message-author-role") ?? ""} ${element.getAttribute("class") ?? ""}`;
  if (/user|human|用户|我/.test(attrs)) score += 140;
  if (/article/i.test(element.tagName)) score += 40;
  return score;
}

function markQuestionNavigation(container: HTMLElement, items: Array<{ element: HTMLElement }>): void {
  container.setAttribute("data-tree-mvp-question-nav-root", "true");
  items.forEach((item) => item.element.setAttribute("data-tree-mvp-question-nav-item", "true"));
}

function isInsideQuestionNavigation(element: HTMLElement): boolean {
  return Boolean(element.closest?.("[data-tree-mvp-question-nav-root], [data-tree-mvp-question-nav-item]"));
}

function questionNavigationItems(container: HTMLElement): Array<{ element: HTMLElement; text: string }> {
  const items = uniqueElements([...container.querySelectorAll<HTMLElement>("button, a, li, div, span, p")]);
  const candidates = items
    .map((element) => ({ element, text: cleanDeepSeekUserQuestionText(visibleText(element)) }))
    .filter((item) => isQuestionNavigationLeaf(item.element, item.text));
  return candidates;
}

function isQuestionNavigationLeaf(element: HTMLElement, text: string): boolean {
  if (!isLikelyOriginalQuestionText(text)) return false;
  const childTexts = [...element.querySelectorAll<HTMLElement>("button, a, li, div, span, p")]
    .map((child) => cleanDeepSeekUserQuestionText(visibleText(child)))
    .filter(Boolean);
  return !childTexts.some((childText) => childText !== text && text.includes(childText));
}

function scoreQuestionNavigationContainer(container: HTMLElement): number {
  const items = questionNavigationItems(container);
  const uniqueQuestionCount = new Set(items.map((item) => normalizeQuestionNavText(item.text))).size;
  if (uniqueQuestionCount < 2) return 0;
  const text = visibleText(container);
  const attrs = `${container.tagName} ${container.getAttribute("class") ?? ""} ${container.getAttribute("role") ?? ""} ${container.getAttribute("aria-label") ?? ""}`;
  const noisyNavigationPenalty = /开启新对话|昨天|7 天内|30 天内|内容由 AI 生成|给 DeepSeek 发送消息/.test(text) ? 700 : 0;
  const chatContentPenalty = /message|chat|markdown|prose|answer|assistant|main/i.test(attrs) ? 720 : 0;
  const nestedAnswerPenalty = items.some((item) => /^\d+[.、]\s*为什么|^\d+[.、]\s*什么|^能否|^总结$/.test(item.text)) ? 260 : 0;
  const longParagraphPenalty = Math.floor(text.length / 700) * 180;
  const rect = typeof container.getBoundingClientRect === "function" ? container.getBoundingClientRect() : undefined;
  const rightRailBonus = rect && window.innerWidth > 0 && rect.left > window.innerWidth * 0.58 ? 1400 : 0;
  const semanticNavBonus = /aside|nav|toc|anchor|outline|catalog|context|side|right|navigation/i.test(attrs) ? 420 : 0;
  return uniqueQuestionCount * 120 + rightRailBonus + semanticNavBonus - noisyNavigationPenalty - chatContentPenalty - nestedAnswerPenalty - longParagraphPenalty;
}

function dedupeByText(items: Array<{ element: HTMLElement; text: string }>): Array<{ element: HTMLElement; text: string }> {
  const seen = new Set<string>();
  const result: Array<{ element: HTMLElement; text: string }> = [];
  for (const item of items) {
    const key = normalizeQuestionNavText(item.text);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

function isLikelyOriginalQuestionText(text: string): boolean {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length < 4 || compact.length > 360) return false;
  if (/^(DeepSeek|Reading Trail Map|AI\s*设置|同步问题|深度导入|补全历史|AI 分类|打开导图|暂无)$/i.test(compact)) return false;
  if (/[？?]/.test(compact)) return true;
  return /^(总结|翻译|解释|分析|比较|列出|分条目|帮我|请|什么是|为什么|如何|怎么|为了|给我)/.test(compact);
}

function normalizeQuestionNavText(text: string): string {
  return text.replace(/\s+/g, " ").replace(/[。.!！]+$/g, "").trim().toLowerCase();
}

function toCandidate(element: HTMLElement): RawMessageCandidate | undefined {
  const text = cleanDeepSeekUserQuestionText(visibleText(element));
  if (!text) return undefined;
  const role = inferRole(element, text);
  if (role === "unknown" && text.length > 1200) return undefined;
  return { element, role, text };
}

function inferRole(element: HTMLElement, text: string): ConversationRole {
  const attrs = `${element.getAttribute("data-message-author-role") ?? ""} ${element.getAttribute("class") ?? ""} ${element.getAttribute("aria-label") ?? ""}`;
  if (/user|human|用户|我/.test(attrs)) return "user";
  if (/assistant|ai|deepseek|bot|回答|助手/.test(attrs)) return "assistant";
  if (/^(我|用户|User)[:：]/i.test(text)) return "user";
  if (/^(DeepSeek|AI|Assistant)[:：]/i.test(text)) return "assistant";
  return "unknown";
}

function fallbackCandidates(root: ParentNode): RawMessageCandidate[] {
  const textBlocks = [...root.querySelectorAll<HTMLElement>("main p, main li, main pre, main table")]
    .map((element) => ({ element, text: cleanDeepSeekUserQuestionText(visibleText(element)) }))
    .filter((item) => item.text.length > 12 && item.text.length < 3000);
  return textBlocks.map((item, index) => ({
    element: item.element,
    role: index % 2 === 0 ? "user" : "assistant",
    text: item.text
  }));
}

function visibleText(element: HTMLElement): string {
  const style = window.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden") return "";
  return element.innerText.replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function cleanDeepSeekUserQuestionText(text: string): string {
  return text
    .replace(/\b[^\n]*?\.(?:pdf|docx?|pptx?|xlsx?|txt|md|png|jpe?g)\s+(?:PDF|DOCX?|PPTX?|XLSX?|TXT|MD|PNG|JPE?G)\s+\d+(?:\.\d+)?\s*(?:KB|MB|GB)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function uniqueElements(elements: HTMLElement[]): HTMLElement[] {
  return [...new Set(elements)];
}

function dedupeNested(candidates: RawMessageCandidate[]): RawMessageCandidate[] {
  return candidates.filter((candidate) => !candidates.some((other) => other !== candidate && candidate.element.contains(other.element)));
}
