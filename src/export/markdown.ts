import { CONTENT_DIMENSIONS, type DisplayMode, type LiteratureSession, type ReadingTrailNode } from "../domain/types";

export function exportSessionMarkdown(session: LiteratureSession, displayMode: DisplayMode = session.displayMode): string {
  const lines = [`# ${session.title}`, ""];
  if (session.note.trim()) {
    lines.push(`> ${session.note.trim()}`, "");
  }
  lines.push(`- 更新时间: ${session.updatedAt}`);
  lines.push(`- 来源数量: ${session.sources.length}`);
  lines.push(`- 节点数量: ${countVisibleNodes(session.nodes)}`, "");

  for (const dimension of CONTENT_DIMENSIONS) {
    lines.push(`## ${dimension}`, "");
    const nodes = session.nodes.filter((node) => node.dimension === dimension && !node.deleted);
    if (nodes.length === 0) {
      lines.push("- 暂无节点", "");
      continue;
    }
    for (const node of nodes) {
      appendNode(lines, node, displayMode, 0);
    }
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}

function appendNode(lines: string[], node: ReadingTrailNode, displayMode: DisplayMode, depth: number): void {
  const indent = "  ".repeat(depth);
  const title = displayMode === "raw" ? node.rawText : node.refinedText || node.title;
  const meta = [`意图:${node.intent}`, `状态:${node.state}`];
  if (node.starred) meta.push("★");
  if (node.annotation.trim()) meta.push(`批注:${node.annotation.trim()}`);
  lines.push(`${indent}- ${title} (${meta.join(" · ")})`);
  for (const ref of node.sourceRefs) {
    lines.push(`${indent}  - 来源: ${ref.locator.url}#${ref.locator.messageHash}`);
  }
  for (const child of node.children.filter((item) => !item.deleted)) {
    appendNode(lines, child, displayMode, depth + 1);
  }
}

function countVisibleNodes(nodes: ReadingTrailNode[]): number {
  return nodes.reduce((count, node) => {
    if (node.deleted) return count;
    return count + 1 + countVisibleNodes(node.children);
  }, 0);
}
