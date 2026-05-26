import { explorationModuleFromLegacyIntent } from "./classifier";
import type { ExplorationModule, ReadingTrailNode } from "./types";

export const DEFAULT_MAP_TOP_LEVEL_NODES_PER_MODULE = 4;

export function getNodeExplorationModule(node: ReadingTrailNode): ExplorationModule {
  return node.explorationModule ?? explorationModuleFromLegacyIntent(node.intent);
}


export function allMapTopLevelNodes(nodes: ReadingTrailNode[], module: ExplorationModule): ReadingTrailNode[] {
  return sortPresentationNodes(nodes.filter((node) => node.type === "question" && getNodeExplorationModule(node) === module && !node.deleted));
}

export function visibleMapTopLevelNodes(nodes: ReadingTrailNode[], module: ExplorationModule, expanded = false): ReadingTrailNode[] {
  const candidates = allMapTopLevelNodes(nodes, module);
  return expanded ? candidates : candidates.slice(0, DEFAULT_MAP_TOP_LEVEL_NODES_PER_MODULE);
}

export function hiddenMapTopLevelNodeCount(nodes: ReadingTrailNode[], module: ExplorationModule, expanded = false): number {
  if (expanded) return 0;
  return Math.max(0, nodes.filter((node) => node.type === "question" && getNodeExplorationModule(node) === module && !node.deleted).length - DEFAULT_MAP_TOP_LEVEL_NODES_PER_MODULE);
}

export function visibleMapChildNodes(_node: ReadingTrailNode, _expanded = false): ReadingTrailNode[] {
  return [];
}

export function countVisibleMapPresentationNodes(
  nodes: ReadingTrailNode[],
  modules: ExplorationModule[],
  expandedModules: ReadonlySet<ExplorationModule>
): number {
  return modules.reduce((count, module) => count + visibleMapTopLevelNodes(nodes, module, expandedModules.has(module)).length, 0);
}

function sortPresentationNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  return [...nodes].sort((a, b) => presentationScore(b) - presentationScore(a) || b.updatedAt.localeCompare(a.updatedAt));
}

function presentationScore(node: ReadingTrailNode): number {
  const ref = node.sourceRefs[0];
  const hasSnapshot = Boolean(ref?.rawSnapshot);
  return (node.starred ? 1000 : 0) + (hasSnapshot ? 60 : 0) + Math.min(node.answerContexts?.length ?? 0, 5) * 8 - (node.needsMergeConfirmation ? 30 : 0);
}
