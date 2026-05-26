import type { ContentDimension, ReadingTrailNode } from "./types";

export const DEFAULT_MAP_TOP_LEVEL_NODES_PER_DIMENSION = 3;
export const DEFAULT_MAP_CHILD_NODES_PER_PARENT = 3;

function visibleChildNodes(node: ReadingTrailNode, expanded = false): ReadingTrailNode[] {
  const children = sortPresentationNodes(node.children.filter((child) => !child.deleted && child.dimension === node.dimension));
  return expanded ? children : children.slice(0, DEFAULT_MAP_CHILD_NODES_PER_PARENT);
}

export function visibleMapTopLevelNodes(nodes: ReadingTrailNode[], dimension: ContentDimension, expanded = false): ReadingTrailNode[] {
  const candidates = sortPresentationNodes(nodes.filter((node) => node.dimension === dimension && !node.deleted));
  return expanded ? candidates : candidates.slice(0, DEFAULT_MAP_TOP_LEVEL_NODES_PER_DIMENSION);
}

export function hiddenMapTopLevelNodeCount(nodes: ReadingTrailNode[], dimension: ContentDimension, expanded = false): number {
  if (expanded) return 0;
  return Math.max(0, nodes.filter((node) => node.dimension === dimension && !node.deleted).length - DEFAULT_MAP_TOP_LEVEL_NODES_PER_DIMENSION);
}

export function visibleMapChildNodes(node: ReadingTrailNode, expanded = false): ReadingTrailNode[] {
  return visibleChildNodes(node, expanded);
}

export function countVisibleMapPresentationNodes(
  nodes: ReadingTrailNode[],
  dimensions: ContentDimension[],
  expandedDimensions: ReadonlySet<ContentDimension>
): number {
  return dimensions.reduce((count, dimension) => {
    const expanded = expandedDimensions.has(dimension);
    return (
      count +
      visibleMapTopLevelNodes(nodes, dimension, expanded).reduce((nodeCount, node) => nodeCount + 1 + visibleChildNodes(node, expanded).length, 0)
    );
  }, 0);
}

function sortPresentationNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  return [...nodes].sort((a, b) => presentationScore(b) - presentationScore(a) || b.updatedAt.localeCompare(a.updatedAt));
}

function presentationScore(node: ReadingTrailNode): number {
  const ref = node.sourceRefs[0];
  const hasAnchor = typeof ref?.textAnchor?.start === "number" && typeof ref.textAnchor.end === "number";
  const hasSnapshot = Boolean(ref?.rawSnapshot);
  return (
    (node.starred ? 1000 : 0) +
    (hasAnchor ? 120 : hasSnapshot ? 60 : 0) +
    Math.min(node.children.filter((child) => !child.deleted && child.dimension === node.dimension).length, 5) * 10 -
    (node.needsMergeConfirmation ? 30 : 0)
  );
}
