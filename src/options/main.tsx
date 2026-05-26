import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { CONTENT_DIMENSIONS, type ContentDimension, type LiteratureSession, type NodeSourceRef, type ReadingTrailNode } from "../domain/types";
import { exportSessionMarkdown } from "../export/markdown";
import { createDefaultRepository } from "../storage/repository";
import "./styles.css";

const repo = createDefaultRepository();
const DIMENSION_META: Record<ContentDimension, { color: string; side: "left" | "right" }> = {
  概述: { color: "#f59e0b", side: "left" },
  方法: { color: "#fb923c", side: "left" },
  实验: { color: "#ef4444", side: "left" },
  结果: { color: "#f97316", side: "right" },
  讨论: { color: "#d97706", side: "right" },
  应用: { color: "#10b981", side: "right" }
};
const MAX_CHILDREN_PER_NODE = 4;

function App() {
  const [sessions, setSessions] = useState<LiteratureSession[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(() => new URLSearchParams(window.location.search).get("sessionId") ?? undefined);
  const [activeDimension, setActiveDimension] = useState<ContentDimension | "全部">("全部");
  const selected = sessions.find((session) => session.id === selectedId) ?? sessions[0];
  const visibleDimensions = useMemo(
    () => CONTENT_DIMENSIONS.filter((dimension) => activeDimension === "全部" || activeDimension === dimension),
    [activeDimension]
  );

  useEffect(() => {
    void refresh();
  }, []);

  async function refresh() {
    const next = await repo.listSessions();
    setSessions(next);
    setSelectedId((current) => current && next.some((session) => session.id === current) ? current : next[0]?.id);
  }

  async function toggleStar(session: LiteratureSession) {
    await repo.upsertSession({ ...session, starred: !session.starred });
    await refresh();
  }

  async function deleteSession(sessionId: string) {
    if (!window.confirm("删除这篇文献会话？原始 DeepSeek 对话不会被删除。")) return;
    await repo.deleteSession(sessionId);
    setSelectedId(undefined);
    await refresh();
  }

  async function clearRaw(sessionId: string) {
    await repo.removeRawSnapshots(sessionId);
    await refresh();
  }

  async function clearAll() {
    if (!window.confirm("清除 Tree MVP 的所有本地数据？")) return;
    await repo.clearAll();
    setSelectedId(undefined);
    await refresh();
  }

  function exportMarkdown(session: LiteratureSession) {
    const blob = new Blob([exportSessionMarkdown(session)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${session.title}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function jumpToNode(node: ReadingTrailNode) {
    const ref = node.sourceRefs[0];
    if (!ref) return;
    await jumpToRef(ref, sourceQuoteForNode(node));
  }

  async function jumpToRef(ref: NodeSourceRef, quote?: string) {
    await chrome.runtime.sendMessage({
      type: "JUMP_TO_SOURCE",
      payload: {
        locator: ref.locator,
        textQuote: quote?.slice(0, 120) || ref.rawSnapshot?.slice(0, 120) || ref.locator.textQuote,
        textAnchor: ref.textAnchor
      }
    });
  }

  return (
    <main className="map-page">
      <aside className="dimension-rail" aria-label="导图维度">
        {(["全部", ...CONTENT_DIMENSIONS] as Array<ContentDimension | "全部">).map((dimension) => (
          <button key={dimension} className={activeDimension === dimension ? "active" : ""} onClick={() => setActiveDimension(dimension)}>
            {dimension}
          </button>
        ))}
      </aside>

      <section className="canvas">
        <header className="topbar">
          <div>
            <h1>{selected?.title ?? "Tree MVP"}</h1>
            <p>
              {selected
                ? `${selected.sources.length} 来源 · ${countVisibleMapNodes(selected.nodes, visibleDimensions)} 可见节点 · ${formatDate(selected.updatedAt)}`
                : "暂无会话"}
            </p>
          </div>
          <div className="controls">
            <select value={selected?.id ?? ""} onChange={(event) => setSelectedId(event.target.value)} aria-label="选择文献会话">
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.title}
                </option>
              ))}
            </select>
            {selected && (
              <>
                <button onClick={() => toggleStar(selected)}>{selected.starred ? "★" : "☆"}</button>
                <button onClick={() => exportMarkdown(selected)}>Markdown</button>
                <button onClick={() => clearRaw(selected.id)}>清快照</button>
                <button className="danger" onClick={() => deleteSession(selected.id)}>
                  删除
                </button>
              </>
            )}
            <button className="danger" onClick={clearAll}>
              清空
            </button>
          </div>
        </header>

        {selected ? (
          <section className="mindmap-stage" aria-label="横向阅读脉络导图">
            <div className="branch-column left">
              {visibleDimensions
                .filter((dimension) => DIMENSION_META[dimension].side === "left")
                .map((dimension) => (
                  <Branch key={dimension} dimension={dimension} session={selected} onJump={jumpToNode} />
                ))}
            </div>
            <div className="root-node">
              <span>Tree MVP</span>
              <strong>{selected.title}</strong>
            </div>
            <div className="branch-column right">
              {visibleDimensions
                .filter((dimension) => DIMENSION_META[dimension].side === "right")
                .map((dimension) => (
                  <Branch key={dimension} dimension={dimension} session={selected} onJump={jumpToNode} />
                ))}
            </div>
          </section>
        ) : (
          <p className="empty">暂无会话</p>
        )}
      </section>
    </main>
  );
}

function Branch({
  dimension,
  session,
  onJump
}: {
  dimension: ContentDimension;
  session: LiteratureSession;
  onJump: (node: ReadingTrailNode) => void;
}) {
  const nodes = session.nodes.filter((node) => node.dimension === dimension && !node.deleted);
  const meta = DIMENSION_META[dimension];
  return (
    <article className={`branch ${meta.side}`} style={{ "--branch-color": meta.color } as React.CSSProperties}>
      <h2>{dimension}</h2>
      <div className="node-stack">
        {nodes.length === 0 && <span className="empty-pill">暂无</span>}
        {nodes.map((node) => (
          <div className="map-node-group" key={node.id}>
            <button className="map-node" onClick={() => onJump(node)}>
              {displayTextForNode(node)}
            </button>
            {visibleChildren(node).map((child) => (
              <button className="leaf-node" key={child.id} onClick={() => onJump(child)}>
                {displayTextForNode(child)}
              </button>
            ))}
          </div>
        ))}
      </div>
    </article>
  );
}

function sourceQuoteForNode(node: ReadingTrailNode): string {
  const sourceQuote = node.sourceRefs[0]?.rawSnapshot?.replace(/\s+/g, " ").trim();
  if (sourceQuote && sourceQuote.length <= 180) return sourceQuote;
  return (node.refinedText || node.title || node.rawText).replace(/\s+/g, " ").trim();
}

function displayTextForNode(node: ReadingTrailNode): string {
  const text = (node.type === "question" ? node.title || node.refinedText : node.refinedText || node.title || node.rawText).replace(/\s+/g, " ").trim();
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
}

function visibleChildren(node: ReadingTrailNode): ReadingTrailNode[] {
  return node.children.filter((child) => !child.deleted).slice(0, MAX_CHILDREN_PER_NODE);
}

function countVisibleMapNodes(nodes: ReadingTrailNode[], dimensions: ContentDimension[]): number {
  const dimensionSet = new Set(dimensions);
  return nodes
    .filter((node) => !node.deleted && dimensionSet.has(node.dimension))
    .reduce((count, node) => count + 1 + visibleChildren(node).length, 0);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

createRoot(document.getElementById("root")!).render(<App />);
