import { dedupeTopLevelReadingNodes } from "./nodeDedupe";
import type { ContentDimension, LiteratureSession, ReadingTrailNode } from "./types";

export interface SessionRepairReport {
  changed: boolean;
  promotedCrossDimensionChildren: number;
  shortenedTitles: number;
}

export interface SessionRepairResult {
  session: LiteratureSession;
  report: SessionRepairReport;
}

const MAX_REPAIRED_TITLE_LENGTH = 48;

export function repairSessionStructure(session: LiteratureSession, now = new Date().toISOString()): SessionRepairResult {
  const report: SessionRepairReport = {
    changed: false,
    promotedCrossDimensionChildren: 0,
    shortenedTitles: 0
  };
  const usedIds = new Set(flattenNodes(session.nodes).map((node) => node.id));
  const repairedNodes: ReadingTrailNode[] = [];

  for (const node of session.nodes) {
    const repaired = repairNodeText(node, report, now);
    const sameDimensionChildren: ReadingTrailNode[] = [];

    for (const child of repaired.children) {
      const repairedChild = repairNodeText(child, report, now);
      if (repairedChild.deleted || repairedChild.dimension === repaired.dimension || repairedChild.userEditedFields.includes("dimension")) {
        sameDimensionChildren.push(repairedChild);
        continue;
      }
      report.changed = true;
      report.promotedCrossDimensionChildren += 1;
      repairedNodes.push(promoteChildToTopLevel(repairedChild, repaired, usedIds, now));
    }

    repairedNodes.push({ ...repaired, children: sameDimensionChildren });
  }

  const nextNodes = dedupeTopLevelReadingNodes(repairedNodes);
  const nextSession = report.changed ? { ...session, nodes: nextNodes, updatedAt: now } : session;
  return { session: nextSession, report };
}

function repairNodeText(node: ReadingTrailNode, report: SessionRepairReport, now: string): ReadingTrailNode {
  const title = (node.title || node.refinedText || node.rawText).replace(/\s+/g, " ").trim();
  const repairedTitle = conciseTitle(title);
  if (repairedTitle === title) return node;
  report.changed = true;
  report.shortenedTitles += 1;
  return {
    ...node,
    title: repairedTitle,
    refinedText: node.refinedText === node.title || node.refinedText.length > MAX_REPAIRED_TITLE_LENGTH ? repairedTitle : node.refinedText,
    updatedAt: now
  };
}

function promoteChildToTopLevel(
  child: ReadingTrailNode,
  parent: ReadingTrailNode,
  usedIds: Set<string>,
  now: string
): ReadingTrailNode {
  const baseId = `${child.id}:promoted`;
  const id = uniqueId(baseId, usedIds);
  return {
    ...child,
    id,
    type: "question",
    parentId: undefined,
    title: child.title || child.refinedText || child.rawText,
    rawText: child.rawText || child.title,
    refinedText: child.refinedText || child.title,
    sourceRefs: child.sourceRefs.length > 0 ? child.sourceRefs : parent.sourceRefs,
    children: [],
    updatedAt: now
  };
}

function uniqueId(baseId: string, usedIds: Set<string>): string {
  let id = baseId;
  let suffix = 1;
  while (usedIds.has(id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(id);
  return id;
}

function conciseTitle(value: string): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= MAX_REPAIRED_TITLE_LENGTH) return normalized;
  const sentence = normalized.split(/(?<=[。！？!?；;])\s*/).find((part) => part.length >= 6) ?? normalized;
  const withoutLeadIn = sentence
    .replace(/^以下是[^：:]{0,24}[：:]\s*/, "")
    .replace(/^这是一个[^，。；;：:]{0,24}[，。；;：:]\s*/, "")
    .replace(/^简单来说[，,：:]?\s*/, "")
    .trim();
  const source = withoutLeadIn || normalized;
  return source.length > MAX_REPAIRED_TITLE_LENGTH ? `${source.slice(0, MAX_REPAIRED_TITLE_LENGTH - 1)}…` : source;
}

export function countCrossDimensionChildren(nodes: ReadingTrailNode[]): number {
  return nodes.reduce(
    (count, node) =>
      count +
      node.children.filter((child) => !child.deleted && child.dimension !== node.dimension).length +
      countCrossDimensionChildren(node.children),
    0
  );
}

export function dimensionCoverage(nodes: ReadingTrailNode[]): Record<ContentDimension, number> {
  return nodes.reduce(
    (coverage, node) => {
      if (!node.deleted) coverage[node.dimension] += 1;
      for (const child of node.children) {
        if (!child.deleted) coverage[child.dimension] += 1;
      }
      return coverage;
    },
    { 概述: 0, 方法: 0, 实验: 0, 结果: 0, 讨论: 0, 应用: 0 } satisfies Record<ContentDimension, number>
  );
}

function flattenNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  return nodes.flatMap((node) => [node, ...flattenNodes(node.children)]);
}
