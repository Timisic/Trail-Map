import { explorationModuleFromLegacyIntent } from "./classifier";
import { dedupeTopLevelReadingNodes } from "./nodeDedupe";
import type { AnswerContext, ContentDimension, LiteratureSession, ReadingTrailNode } from "./types";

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
  const repairedNodes = session.nodes.filter((node) => node.type === "question").map((node) => repairQuestionNode(node, report, now));
  const nextNodes = dedupeTopLevelReadingNodes(repairedNodes);
  const nextSession = report.changed ? { ...session, nodes: nextNodes, updatedAt: now } : session;
  return { session: nextSession, report };
}

function repairQuestionNode(node: ReadingTrailNode, report: SessionRepairReport, now: string): ReadingTrailNode {
  const textRepaired = repairNodeText(node, report, now);
  const legacyAnswerContexts = textRepaired.children.filter((child) => !child.deleted).map(toAnswerContext);
  const missingModule = !textRepaired.explorationModule;
  const hasLegacyChildren = textRepaired.children.length > 0;
  if (missingModule || hasLegacyChildren) report.changed = true;
  if (hasLegacyChildren) report.promotedCrossDimensionChildren += textRepaired.children.filter((child) => !child.deleted && child.dimension !== textRepaired.dimension).length;
  return {
    ...textRepaired,
    explorationModule: textRepaired.explorationModule ?? explorationModuleFromLegacyIntent(textRepaired.intent),
    answerContexts: mergeAnswerContexts(textRepaired.answerContexts ?? [], legacyAnswerContexts),
    children: [],
    updatedAt: missingModule || hasLegacyChildren ? now : textRepaired.updatedAt
  };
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

function toAnswerContext(child: ReadingTrailNode): AnswerContext {
  return {
    turnId: child.sourceRefs[0]?.turnId ?? child.id,
    text: child.rawText || child.title || child.refinedText
  };
}

function mergeAnswerContexts(existing: AnswerContext[], additions: AnswerContext[]): AnswerContext[] {
  const byKey = new Map<string, AnswerContext>();
  for (const item of [...existing, ...additions]) {
    byKey.set(`${item.turnId}:${item.text}`, item);
  }
  return [...byKey.values()];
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
    (count, node) => count + node.children.filter((child) => !child.deleted && child.dimension !== node.dimension).length + countCrossDimensionChildren(node.children),
    0
  );
}

export function dimensionCoverage(nodes: ReadingTrailNode[]): Record<ContentDimension, number> {
  return nodes.reduce(
    (coverage, node) => {
      if (!node.deleted && node.type === "question") coverage[node.dimension] += 1;
      return coverage;
    },
    { 概述: 0, 方法: 0, 实验: 0, 结果: 0, 讨论: 0, 应用: 0 } satisfies Record<ContentDimension, number>
  );
}
