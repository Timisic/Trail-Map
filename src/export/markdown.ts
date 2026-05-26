import { EXPLORATION_MODULES, type DisplayMode, type ExplorationModule, type LiteratureSession, type ReadingTrailNode } from "../domain/types";
import { getNodeExplorationModule } from "../domain/mapPresentation";

export function exportSessionMarkdown(session: LiteratureSession, displayMode: DisplayMode = session.displayMode): string {
  const lines = [`# ${session.title}`, ""];
  if (session.note.trim()) {
    lines.push(`> ${session.note.trim()}`, "");
  }
  lines.push(`- 更新时间: ${session.updatedAt}`);
  lines.push(`- 来源数量: ${session.sources.length}`);
  lines.push(`- 问题数量: ${countVisibleQuestions(session.nodes)}`, "");

  for (const module of EXPLORATION_MODULES) {
    lines.push(`## ${module}`, "");
    const nodes = session.nodes.filter((node) => node.type === "question" && getNodeExplorationModule(node) === module && !node.deleted);
    if (nodes.length === 0) {
      lines.push("- 暂无问题", "");
      continue;
    }
    for (const node of nodes) {
      appendQuestion(lines, node, module, displayMode);
    }
    lines.push("");
  }

  return `${lines.join("\n").trim()}\n`;
}

function appendQuestion(lines: string[], node: ReadingTrailNode, module: ExplorationModule, displayMode: DisplayMode): void {
  const title = displayMode === "raw" ? node.rawText : node.refinedText || node.title;
  const meta = [`维度:${node.dimension}`, `模块:${module}`, `状态:${node.state}`];
  if (node.starred) meta.push("★");
  if (node.annotation.trim()) meta.push(`批注:${node.annotation.trim()}`);
  lines.push(`- ${title} (${meta.join(" · ")})`);
  for (const ref of node.sourceRefs) {
    lines.push(`  - 来源: ${ref.locator.url}#${ref.locator.messageHash}`);
  }
  for (const context of node.answerContexts ?? []) {
    const preview = context.text.replace(/\s+/g, " ").trim().slice(0, 80);
    if (preview) lines.push(`  - 回答上下文: ${preview}`);
  }
}

function countVisibleQuestions(nodes: ReadingTrailNode[]): number {
  return nodes.filter((node) => node.type === "question" && !node.deleted).length;
}
