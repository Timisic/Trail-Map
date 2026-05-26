export interface TextAnchorSelector {
  exact: string;
  prefix?: string;
  suffix?: string;
  start?: number;
  end?: number;
}

interface IndexedChar {
  normalized: string;
  start: number;
  end: number;
}

interface AnchorRange {
  start: number;
  end: number;
  exact: string;
  score: number;
}

const DEFAULT_CONTEXT_LENGTH = 32;

export function createTextAnchor(sourceText: string, preferred?: string, fallback?: string): TextAnchorSelector | undefined {
  const candidates = [preferred, fallback]
    .map((value) => value?.replace(/\s+/g, " ").trim())
    .filter((value): value is string => Boolean(value && normalizeAnchorText(value).length >= 2));

  for (const candidate of candidates) {
    const range = resolveTextAnchor(sourceText, { exact: candidate });
    if (range) return rangeToAnchor(sourceText, range);
  }

  const sentence = bestSentenceMatch(sourceText, candidates[0] ?? "");
  if (!sentence) return undefined;
  const sentenceRange = resolveTextAnchor(sourceText, { exact: sentence });
  return sentenceRange ? rangeToAnchor(sourceText, sentenceRange) : undefined;
}

export function resolveTextAnchor(sourceText: string, selector: TextAnchorSelector | string): AnchorRange | undefined {
  const anchor = typeof selector === "string" ? { exact: selector } : selector;
  const normalizedExact = normalizeAnchorText(anchor.exact);
  if (!normalizedExact) return undefined;

  const indexed = buildIndex(sourceText);
  const normalizedSource = indexed.map((item) => item.normalized).join("");
  const matches = findAllMatches(normalizedSource, normalizedExact);
  if (matches.length === 0) return undefined;

  return matches
    .map((start) => {
      const end = start + normalizedExact.length;
      const actualStart = expandStartForEdgePunctuation(sourceText, indexed[start].start, anchor.exact);
      const actualEnd = expandEndForEdgePunctuation(sourceText, indexed[end - 1].end, anchor.exact);
      return {
        start: actualStart,
        end: actualEnd,
        exact: sourceText.slice(actualStart, actualEnd),
        score: scoreRange(sourceText, actualStart, actualEnd, anchor)
      };
    })
    .sort((left, right) => right.score - left.score || left.start - right.start)[0];
}

export function normalizeAnchorText(value: string): string {
  return [...value.toLowerCase()].filter((char) => /[\p{L}\p{N}]/u.test(char)).join("");
}

function rangeToAnchor(sourceText: string, range: AnchorRange): TextAnchorSelector {
  return {
    exact: range.exact,
    prefix: sourceText.slice(Math.max(0, range.start - DEFAULT_CONTEXT_LENGTH), range.start),
    suffix: sourceText.slice(range.end, Math.min(sourceText.length, range.end + DEFAULT_CONTEXT_LENGTH)),
    start: range.start,
    end: range.end
  };
}

function expandStartForEdgePunctuation(sourceText: string, start: number, exact: string): number {
  const leading = exact.match(/^[^\p{L}\p{N}]+/u)?.[0] ?? "";
  if (!leading) return start;
  const candidateStart = Math.max(0, start - leading.length);
  return sourceText.slice(candidateStart, start) === leading ? candidateStart : start;
}

function expandEndForEdgePunctuation(sourceText: string, end: number, exact: string): number {
  const trailing = exact.match(/[^\p{L}\p{N}]+$/u)?.[0] ?? "";
  if (!trailing) return end;
  return sourceText.slice(end, end + trailing.length) === trailing ? end + trailing.length : end;
}

function buildIndex(value: string): IndexedChar[] {
  const chars: IndexedChar[] = [];
  let offset = 0;
  for (const char of value) {
    const normalized = normalizeAnchorText(char);
    const end = offset + char.length;
    if (normalized) chars.push({ normalized, start: offset, end });
    offset = end;
  }
  return chars;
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

function scoreRange(sourceText: string, start: number, end: number, anchor: TextAnchorSelector): number {
  let score = normalizeAnchorText(anchor.exact).length * 10;
  if (anchor.prefix) score += commonSuffixLength(normalizeAnchorText(sourceText.slice(0, start)), normalizeAnchorText(anchor.prefix)) * 4;
  if (anchor.suffix) score += commonPrefixLength(normalizeAnchorText(sourceText.slice(end)), normalizeAnchorText(anchor.suffix)) * 4;
  if (typeof anchor.start === "number") score += Math.max(0, 32 - Math.min(32, Math.abs(start - anchor.start)));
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

function bestSentenceMatch(sourceText: string, hint: string): string | undefined {
  const sentences = sourceText
    .split(/(?<=[。！？!?；;])|\n+/)
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter((item) => item.length >= 8 && item.length <= 180);
  if (sentences.length === 0) return undefined;
  if (!hint) return sentences[0];
  const hintTokens = new Set(normalizeAnchorText(hint).split(""));
  return sentences
    .map((sentence) => ({ sentence, score: [...new Set(normalizeAnchorText(sentence).split(""))].filter((token) => hintTokens.has(token)).length }))
    .sort((left, right) => right.score - left.score)[0]?.sentence;
}
