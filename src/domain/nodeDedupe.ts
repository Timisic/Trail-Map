import type { NodeSourceRef, ReadingTrailNode } from "./types";

export const MAX_MODEL_BRANCHES_PER_QUESTION = 6;
export const MAX_MODEL_BRANCHES_PER_DIMENSION = 2;
export const MAX_MODEL_KEYPOINTS_PER_NODE = 8;

export function normalizedSemanticText(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/[，。！？；：、,.!?;:()[\]（）【】"'“”‘’]/g, "")
    .trim()
    .toLowerCase();
}

export function sourceSpanKey(ref?: NodeSourceRef): string | undefined {
  if (!ref) return undefined;
  const anchor = ref.textAnchor;
  if (typeof anchor?.start === "number" && typeof anchor?.end === "number") {
    return `${ref.locator.conversationId}:${ref.turnId}:${anchor.start}:${anchor.end}`;
  }
  const quote = normalizedSemanticText(anchor?.exact ?? ref.rawSnapshot ?? "");
  return quote.length >= 8 ? `${ref.locator.conversationId}:${ref.turnId}:${quote}` : undefined;
}

export function semanticSimilarity(left: string, right: string): number {
  const a = normalizedSemanticText(left);
  const b = normalizedSemanticText(right);
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  return Math.max(jaccard(tokens(a), tokens(b)), jaccard(characterGrams(a), characterGrams(b)));
}

export function areDuplicateNodes(a: ReadingTrailNode, b: ReadingTrailNode): boolean {
  if (a.type === "question" && b.type === "question" && a.dimension !== b.dimension) return false;
  const aSpan = sourceSpanKey(a.sourceRefs[0]);
  const bSpan = sourceSpanKey(b.sourceRefs[0]);
  if (aSpan && bSpan && aSpan === bSpan) return true;

  const aRef = a.sourceRefs[0];
  const bRef = b.sourceRefs[0];
  const sameTurn = Boolean(aRef?.turnId && aRef.turnId === bRef?.turnId && aRef.locator.conversationId === bRef?.locator.conversationId);
  if (!sameTurn) return false;
  if (sourceRangesOverlap(aRef, bRef)) return true;

  const titleScore = semanticSimilarity(a.refinedText || a.title, b.refinedText || b.title);
  const quoteScore = semanticSimilarity(aRef?.rawSnapshot ?? "", bRef?.rawSnapshot ?? "");
  return titleScore >= 0.78 || quoteScore >= 0.82;
}

export function dedupeChildren(children: ReadingTrailNode[]): ReadingTrailNode[] {
  return dedupeChildrenShallow(children);
}

export function dedupeTopLevelReadingNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  return mergeDuplicateNodes(nodes);
}

export function mergeDuplicateNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  const merged: ReadingTrailNode[] = [];
  for (const node of nodes) {
    const existingIndex = merged.findIndex((candidate) => areDuplicateNodes(candidate, node));
    if (existingIndex === -1) {
      merged.push({ ...node, sourceRefs: uniqueSourceRefs(node.sourceRefs), children: dedupeChildrenShallow(node.children) });
      continue;
    }
    merged[existingIndex] = mergeNodes(merged[existingIndex], node);
  }
  return merged;
}

function mergeNodes(a: ReadingTrailNode, b: ReadingTrailNode): ReadingTrailNode {
  const base = nodeQualityScore(b) > nodeQualityScore(a) ? b : a;
  const other = base === a ? b : a;
  const children = maybeAddTitleAsChild([...base.children, ...other.children], base, other);
  return {
    ...base,
    sourceRefs: uniqueSourceRefs([...base.sourceRefs, ...other.sourceRefs]),
    children: dedupeChildrenShallow(children),
    needsMergeConfirmation: base.needsMergeConfirmation || other.needsMergeConfirmation || sameSpanDifferentLabel(base, other),
    updatedAt: latestIso(base.updatedAt, other.updatedAt)
  };
}

function maybeAddTitleAsChild(children: ReadingTrailNode[], parent: ReadingTrailNode, duplicate: ReadingTrailNode): ReadingTrailNode[] {
  const duplicateText = duplicate.refinedText || duplicate.title || duplicate.rawText;
  const parentText = parent.refinedText || parent.title || parent.rawText;
  if (!duplicateText || semanticSimilarity(duplicateText, parentText) >= 0.78) return children;
  if (children.some((child) => semanticSimilarity(child.refinedText || child.title || child.rawText, duplicateText) >= 0.78)) return children;
  return [
    ...children,
    {
      ...duplicate,
      id: `${parent.id}:merged:${children.length}`,
      type: "answer-key-point",
      parentId: parent.id,
      title: duplicateText,
      rawText: duplicateText,
      refinedText: duplicateText,
      children: []
    }
  ];
}

function dedupeChildrenShallow(children: ReadingTrailNode[]): ReadingTrailNode[] {
  const merged: ReadingTrailNode[] = [];
  for (const child of children) {
    const existingIndex = merged.findIndex((candidate) => areDuplicateChild(candidate, child));
    if (existingIndex === -1) {
      merged.push({ ...child, sourceRefs: uniqueSourceRefs(child.sourceRefs), children: [] });
      continue;
    }
    merged[existingIndex] = mergeChildNodes(merged[existingIndex], child);
  }
  return merged;
}

function areDuplicateChild(a: ReadingTrailNode, b: ReadingTrailNode): boolean {
  const aSpan = sourceSpanKey(a.sourceRefs[0]);
  const bSpan = sourceSpanKey(b.sourceRefs[0]);
  if (aSpan && bSpan && aSpan === bSpan) return true;

  const aRef = a.sourceRefs[0];
  const bRef = b.sourceRefs[0];
  const sameTurn = Boolean(aRef?.turnId && aRef.turnId === bRef?.turnId && aRef.locator.conversationId === bRef?.locator.conversationId);
  if (sameTurn && sourceRangesOverlap(aRef, bRef)) return true;
  const textScore = semanticSimilarity(a.refinedText || a.title || a.rawText, b.refinedText || b.title || b.rawText);
  const quoteScore = semanticSimilarity(aRef?.rawSnapshot ?? "", bRef?.rawSnapshot ?? "");
  return textScore >= 0.82 || (sameTurn && quoteScore >= 0.82);
}

function sourceRangesOverlap(a?: NodeSourceRef, b?: NodeSourceRef): boolean {
  if (typeof a?.textAnchor?.start !== "number" || typeof a.textAnchor.end !== "number") return false;
  if (typeof b?.textAnchor?.start !== "number" || typeof b.textAnchor.end !== "number") return false;
  const overlap = Math.min(a.textAnchor.end, b.textAnchor.end) - Math.max(a.textAnchor.start, b.textAnchor.start);
  const shorter = Math.min(a.textAnchor.end - a.textAnchor.start, b.textAnchor.end - b.textAnchor.start);
  return overlap > 0 && overlap / Math.max(1, shorter) >= 0.72;
}

function mergeChildNodes(a: ReadingTrailNode, b: ReadingTrailNode): ReadingTrailNode {
  const base = nodeQualityScore(b) > nodeQualityScore(a) ? b : a;
  const other = base === a ? b : a;
  return {
    ...base,
    sourceRefs: uniqueSourceRefs([...base.sourceRefs, ...other.sourceRefs]),
    updatedAt: latestIso(base.updatedAt, other.updatedAt)
  };
}

function uniqueSourceRefs(refs: NodeSourceRef[]): NodeSourceRef[] {
  const byKey = new Map<string, NodeSourceRef>();
  for (const ref of refs) {
    byKey.set(sourceSpanKey(ref) ?? `${ref.locator.conversationId}:${ref.turnId}:${normalizedSemanticText(ref.rawSnapshot ?? ref.locator.textQuote ?? "")}`, ref);
  }
  return [...byKey.values()];
}

function nodeQualityScore(node: ReadingTrailNode): number {
  const sourceScore = sourcePrecisionScore(node.sourceRefs[0]);
  const text = node.refinedText || node.title || node.rawText;
  const titleScore = text.length >= 4 && text.length <= 36 ? 2 : text.length <= 60 ? 1 : 0;
  return sourceScore * 10 + titleScore + Math.min(node.children.length, 3);
}

function sourcePrecisionScore(ref?: NodeSourceRef): number {
  if (typeof ref?.textAnchor?.start === "number" && typeof ref.textAnchor.end === "number") return 4;
  const length = ref?.rawSnapshot?.length ?? 0;
  if (length >= 8 && length <= 140) return 3;
  if (length > 0 && length <= 220) return 2;
  return 1;
}

function sameSpanDifferentLabel(a: ReadingTrailNode, b: ReadingTrailNode): boolean {
  const aSpan = sourceSpanKey(a.sourceRefs[0]);
  const bSpan = sourceSpanKey(b.sourceRefs[0]);
  if (!aSpan || aSpan !== bSpan) return false;
  return semanticSimilarity(a.refinedText || a.title, b.refinedText || b.title) < 0.78;
}

function latestIso(a: string, b: string): string {
  return a > b ? a : b;
}

function tokens(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

function characterGrams(value: string): string[] {
  const compact = value.replace(/\s+/g, "");
  if (compact.length <= 2) return compact ? [compact] : [];
  return Array.from({ length: compact.length - 1 }, (_, index) => compact.slice(index, index + 2));
}

function jaccard(aValues: string[], bValues: string[]): number {
  const left = new Set(aValues);
  const right = new Set(bValues);
  const intersection = [...left].filter((item) => right.has(item)).length;
  const union = new Set([...left, ...right]).size;
  return union === 0 ? 0 : intersection / union;
}
