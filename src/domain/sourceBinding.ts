import type { DeepSeekSource, LiteratureSession, NodeSourceRef, SourceLocator } from "./types";

export function bindSourceToSession(
  session: LiteratureSession,
  source: DeepSeekSource,
  matchesCurrentSource: (source: DeepSeekSource) => boolean
): LiteratureSession {
  const sources = session.sources.some((item) => item.id === source.id || matchesCurrentSource(item))
    ? session.sources.map((item) => (item.id === source.id || matchesCurrentSource(item) ? source : item))
    : [...session.sources, source];
  return { ...session, sources, updatedAt: new Date().toISOString() };
}

export function rankSourceRefs(
  refs: NodeSourceRef[],
  matchesCurrentLocator: (locator: SourceLocator) => boolean = () => false
): NodeSourceRef[] {
  return refs
    .map((ref, index) => ({ ref, index, score: sourceRefJumpScore(ref, matchesCurrentLocator) }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map((item) => item.ref);
}

export function bestSourceRef(
  refs: NodeSourceRef[],
  matchesCurrentLocator?: (locator: SourceLocator) => boolean
): NodeSourceRef | undefined {
  return rankSourceRefs(refs, matchesCurrentLocator)[0];
}

export function jumpQuoteForSourceRef(ref?: NodeSourceRef, fallback = ""): string {
  return firstUsableQuote(ref?.rawSnapshot, ref?.textAnchor?.exact, ref?.locator.textQuote, fallback);
}

function sourceRefJumpScore(ref: NodeSourceRef, matchesCurrentLocator: (locator: SourceLocator) => boolean): number {
  return (
    (matchesCurrentLocator(ref.locator) ? 1000 : 0) +
    (hasPreciseTextAnchor(ref) ? 160 : ref.textAnchor?.exact ? 110 : 0) +
    snapshotScore(ref.rawSnapshot) +
    (ref.locator.selector ? 20 : 0) +
    (typeof ref.locator.messageIndex === "number" ? 10 : 0)
  );
}

function hasPreciseTextAnchor(ref: NodeSourceRef): boolean {
  return typeof ref.textAnchor?.start === "number" && typeof ref.textAnchor.end === "number";
}

function snapshotScore(snapshot?: string): number {
  const length = snapshot?.replace(/\s+/g, " ").trim().length ?? 0;
  if (length >= 8 && length <= 180) return 70;
  if (length > 0 && length <= 260) return 40;
  if (length > 0) return 10;
  return 0;
}

function firstUsableQuote(...values: Array<string | undefined>): string {
  for (const value of values) {
    const normalized = value?.replace(/\s+/g, " ").trim();
    if (!normalized) continue;
    if (normalized.length <= 180) return normalized;
  }
  return values.find((value) => value?.trim())?.replace(/\s+/g, " ").trim() ?? "";
}
