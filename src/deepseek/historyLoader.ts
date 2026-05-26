import { extractDeepSeekTurns } from "./adapter";
import type { NormalizedTurn, SourceLocator, TextAnchorSelector } from "../domain/types";

export interface HistoryLoadProgress {
  round: number;
  turnCount: number;
  newTurnCount: number;
  scrollTop: number;
  reason?: HistoryStopReason;
}

export type HistoryStopReason = "top-reached" | "stable" | "max-rounds" | "target-found" | "no-scroll-target";

export interface HistoryScrollTarget {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  setScrollTop(top: number): void;
}

export interface HistoryLoadOptions {
  maxRounds?: number;
  stableRounds?: number;
  waitMs?: number;
  restoreScroll?: boolean;
  scrollTarget?: HistoryScrollTarget;
  extractTurns?: () => NormalizedTurn[];
  waitForIdle?: (waitMs: number, root: ParentNode) => Promise<void>;
  onProgress?: (progress: HistoryLoadProgress) => void;
}

export interface HistoryLoadResult {
  turns: NormalizedTurn[];
  rounds: number;
  reason: HistoryStopReason;
}

export interface HistorySeekOptions extends Omit<HistoryLoadOptions, "extractTurns" | "restoreScroll"> {
  tryJump: () => boolean;
  extractTurns?: () => NormalizedTurn[];
  url?: string;
}

interface ContinueState {
  round: number;
  maxRounds: number;
  noNewRounds: number;
  stableRounds: number;
  atTop: boolean;
}

const DEFAULT_MAX_ROUNDS = 28;
const DEFAULT_STABLE_ROUNDS = 2;
const DEFAULT_WAIT_MS = 650;
const MIN_SCROLL_STEP_PX = 520;

export async function loadDeepSeekHistory(
  root: ParentNode = document,
  url = window.location.href,
  options: HistoryLoadOptions = {}
): Promise<HistoryLoadResult> {
  const target = options.scrollTarget ?? toHistoryScrollTarget(chooseDeepSeekScrollElement(root));
  if (!target) return { turns: normalizeMergedTurns(options.extractTurns?.() ?? extractDeepSeekTurns(root, url), url), rounds: 1, reason: "no-scroll-target" };

  const maxRounds = options.maxRounds ?? DEFAULT_MAX_ROUNDS;
  const stableRounds = options.stableRounds ?? DEFAULT_STABLE_ROUNDS;
  const waitMs = options.waitMs ?? DEFAULT_WAIT_MS;
  const waitForIdle = options.waitForIdle ?? waitForHistoryDomIdle;
  const extractTurnsForRound = options.extractTurns ?? (() => extractDeepSeekTurns(root, url));
  const originalScrollTop = target.scrollTop;
  let mergedTurns: NormalizedTurn[] = [];
  let rounds = 0;
  let noNewRounds = 0;
  let reason: HistoryStopReason = "max-rounds";

  try {
    for (let round = 1; round <= maxRounds; round += 1) {
      rounds = round;
      const beforeCount = mergedTurns.length;
      mergedTurns = mergeTurnWindows(mergedTurns, extractTurnsForRound());
      const newTurnCount = Math.max(0, mergedTurns.length - beforeCount);
      noNewRounds = newTurnCount === 0 ? noNewRounds + 1 : 0;

      const atTop = target.scrollTop <= 2;
      reason = stopReasonForHistoryLoad({ round, maxRounds, noNewRounds, stableRounds, atTop });
      options.onProgress?.({ round, turnCount: mergedTurns.length, newTurnCount, scrollTop: target.scrollTop, reason });
      if (reason !== "max-rounds") break;

      const nextTop = previousScrollTop(target);
      if (nextTop === target.scrollTop && atTop) {
        reason = "top-reached";
        break;
      }
      target.setScrollTop(nextTop);
      await waitForIdle(waitMs, root);
    }
  } finally {
    if (options.restoreScroll !== false) {
      target.setScrollTop(originalScrollTop);
    }
  }

  return { turns: normalizeMergedTurns(mergedTurns, url), rounds, reason };
}

export async function seekDeepSeekLocator(root: ParentNode = document, options: HistorySeekOptions): Promise<HistoryLoadResult> {
  const target = options.scrollTarget ?? toHistoryScrollTarget(chooseDeepSeekScrollElement(root));
  if (!target) return { turns: [], rounds: 0, reason: "no-scroll-target" };

  const maxRounds = options.maxRounds ?? DEFAULT_MAX_ROUNDS;
  const stableRounds = options.stableRounds ?? Math.max(DEFAULT_STABLE_ROUNDS, 4);
  const waitMs = options.waitMs ?? DEFAULT_WAIT_MS;
  const waitForIdle = options.waitForIdle ?? waitForHistoryDomIdle;
  const url = options.url ?? currentHref();
  const extractTurnsForRound = options.extractTurns ?? (() => extractDeepSeekTurns(root, url));
  let mergedTurns: NormalizedTurn[] = [];
  let noNewRounds = 0;
  let rounds = 0;

  for (let round = 1; round <= maxRounds; round += 1) {
    rounds = round;
    const visibleTurns = extractTurnsForRound();
    if (options.tryJump()) {
      return { turns: normalizeMergedTurns(mergedTurns, url), rounds, reason: "target-found" };
    }

    const beforeCount = mergedTurns.length;
    mergedTurns = mergeTurnWindows(mergedTurns, visibleTurns);
    const newTurnCount = Math.max(0, mergedTurns.length - beforeCount);
    noNewRounds = newTurnCount === 0 ? noNewRounds + 1 : 0;
    const atTop = target.scrollTop <= 2;
    const stopReason = stopReasonForHistoryLoad({ round, maxRounds, noNewRounds, stableRounds, atTop });
    options.onProgress?.({ round, turnCount: mergedTurns.length, newTurnCount, scrollTop: target.scrollTop, reason: stopReason });
    if (stopReason !== "max-rounds") return { turns: normalizeMergedTurns(mergedTurns, url), rounds, reason: stopReason };

    target.setScrollTop(previousScrollTop(target));
    await waitForIdle(waitMs, root);
  }

  return { turns: normalizeMergedTurns(mergedTurns, url), rounds, reason: "max-rounds" };
}

export function stopReasonForHistoryLoad(state: ContinueState): HistoryStopReason {
  if (state.round >= state.maxRounds) return "max-rounds";
  if (state.noNewRounds >= state.stableRounds) return "stable";
  if (state.atTop && state.round > 1 && state.noNewRounds > 0) return "top-reached";
  return "max-rounds";
}

export function mergeTurnWindows(existing: NormalizedTurn[], incoming: NormalizedTurn[]): NormalizedTurn[] {
  const existingKeys = new Set(existing.map(turnFingerprint));
  if (existing.length === 0) return incoming.slice();
  const firstOverlap = incoming.findIndex((turn) => existingKeys.has(turnFingerprint(turn)));

  if (firstOverlap < 0) {
    return [...incoming.filter((turn) => !existingKeys.has(turnFingerprint(turn))), ...existing];
  }

  const before = incoming.slice(0, firstOverlap).filter((turn) => !existingKeys.has(turnFingerprint(turn)));
  const after = incoming.slice(firstOverlap + 1).filter((turn) => !existingKeys.has(turnFingerprint(turn)));
  return [...before, ...existing, ...after];
}

export function chooseDeepSeekScrollElement(root: ParentNode = document): Element | undefined {
  const ownerDocument = root instanceof Document ? root : root.ownerDocument;
  const candidates = scrollCandidates(root, ownerDocument);
  return candidates.sort((left, right) => scoreScrollElement(right) - scoreScrollElement(left))[0] ?? ownerDocument?.scrollingElement ?? undefined;
}

export function scoreScrollElement(element: Element): number {
  const htmlElement = element as HTMLElement;
  const overflow = Math.max(0, htmlElement.scrollHeight - htmlElement.clientHeight);
  const messageCount = htmlElement.querySelectorAll?.(messageSelector()).length ?? 0;
  const tagScore = /^(main|section)$/i.test(element.tagName) ? 80 : 0;
  const classScore = /chat|conversation|message|scroll|list/i.test(htmlElement.className) ? 40 : 0;
  return overflow + messageCount * 120 + tagScore + classScore;
}

export function locatorNeedsHistorySeek(locator: Partial<SourceLocator>, textQuote?: string, textAnchor?: TextAnchorSelector): boolean {
  return Boolean(locator.selector || locator.messageIndex !== undefined || textQuote || locator.textQuote || textAnchor?.exact);
}

function normalizeMergedTurns(turns: NormalizedTurn[], url: string): NormalizedTurn[] {
  return turns.map((turn, index) => ({
    ...turn,
    id: turn.id,
    source: {
      ...turn.source,
      url,
      messageIndex: index,
      textQuote: turn.source.textQuote || turn.text.slice(0, 100)
    }
  }));
}

function previousScrollTop(target: Pick<HistoryScrollTarget, "scrollTop" | "clientHeight">): number {
  const step = Math.max(MIN_SCROLL_STEP_PX, Math.round(target.clientHeight * 0.9));
  return Math.max(0, target.scrollTop - step);
}

function turnFingerprint(turn: NormalizedTurn): string {
  return `${turn.role}:${turn.text.replace(/\s+/g, " ").trim()}`;
}

function scrollCandidates(root: ParentNode, ownerDocument?: Document | null): Element[] {
  const selectors = ["main", "section", "[class*='chat']", "[class*='conversation']", "[class*='scroll']", "[role='main']", "div"];
  const elements = selectors.flatMap((selector) => [...root.querySelectorAll<Element>(selector)]);
  const unique = [...new Set(elements)];
  const scrollable = unique.filter((element) => {
    const htmlElement = element as HTMLElement;
    return htmlElement.scrollHeight > htmlElement.clientHeight + 80;
  });
  if (ownerDocument?.scrollingElement) scrollable.push(ownerDocument.scrollingElement);
  return [...new Set(scrollable)];
}

function toHistoryScrollTarget(element?: Element): HistoryScrollTarget | undefined {
  if (!element) return undefined;
  const htmlElement = element as HTMLElement;
  return {
    get scrollTop() {
      return htmlElement.scrollTop;
    },
    get scrollHeight() {
      return htmlElement.scrollHeight;
    },
    get clientHeight() {
      return htmlElement.clientHeight || globalThis.window?.innerHeight || 720;
    },
    setScrollTop(top: number) {
      htmlElement.scrollTo({ top, behavior: "instant" as ScrollBehavior });
      htmlElement.scrollTop = top;
    }
  };
}

function messageSelector(): string {
  return ["[data-message-author-role]", "[data-testid*='conversation-turn']", "article", "[class*='message']"].join(",");
}

async function waitForHistoryDomIdle(waitMs: number, root: ParentNode): Promise<void> {
  await sleep(waitMs);
  await waitForMutationQuiet(root, Math.min(450, waitMs), Math.max(900, waitMs * 2));
}

function waitForMutationQuiet(root: ParentNode, quietMs: number, maxMs: number): Promise<void> {
  if (typeof MutationObserver === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    let quietTimer = 0;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(quietTimer);
      window.clearTimeout(maxTimer);
      observer.disconnect();
      resolve();
    };
    const observer = new MutationObserver(() => {
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(finish, quietMs);
    });
    const maxTimer = window.setTimeout(finish, maxMs);
    quietTimer = window.setTimeout(finish, quietMs);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function currentHref(): string {
  return globalThis.window?.location?.href ?? "";
}
