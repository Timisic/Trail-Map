import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { CONTENT_DIMENSIONS, type ContentDimension, type LiteratureSession, type NodeSourceRef, type ReadingTrailNode } from "../domain/types";
import {
  countVisibleMapPresentationNodes,
  hiddenMapTopLevelNodeCount,
  visibleMapChildNodes,
  visibleMapTopLevelNodes
} from "../domain/mapPresentation";
import { bestSourceRef, jumpQuoteForSourceRef } from "../domain/sourceBinding";
import { exportSessionMarkdown } from "../export/markdown";
import { createDefaultRepository, DEFAULT_MODEL_SETTINGS, type StoredModelSettings } from "../storage/repository";
import "./styles.css";

const repo = createDefaultRepository();
const DIMENSION_META: Record<ContentDimension, { color: string }> = {
  概述: { color: "#2563eb" },
  方法: { color: "#0891b2" },
  实验: { color: "#7c3aed" },
  结果: { color: "#16a34a" },
  讨论: { color: "#dc2626" },
  应用: { color: "#ca8a04" }
};

function App() {
  const [sessions, setSessions] = useState<LiteratureSession[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(() => new URLSearchParams(window.location.search).get("sessionId") ?? undefined);
  const [activeDimension, setActiveDimension] = useState<ContentDimension | "全部">("全部");
  const [expandedDimensions, setExpandedDimensions] = useState<Set<ContentDimension>>(() => new Set());
  const [modelSettings, setModelSettings] = useState<StoredModelSettings>(DEFAULT_MODEL_SETTINGS);
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const selected = sessions.find((session) => session.id === selectedId) ?? sessions[0];
  const visibleDimensions = useMemo(
    () => CONTENT_DIMENSIONS.filter((dimension) => activeDimension === "全部" || activeDimension === dimension),
    [activeDimension]
  );

  useEffect(() => {
    void refresh();
    void refreshModelSettings();
  }, []);

  async function refresh() {
    const next = await repo.listSessions();
    setSessions(next);
    setSelectedId((current) => current && next.some((session) => session.id === current) ? current : next[0]?.id);
  }

  async function refreshModelSettings() {
    const next = await repo.getModelSettings();
    setModelSettings(next);
    setApiKeyDraft(next.apiKey ?? "");
  }

  async function saveModelSettings(patch: Partial<StoredModelSettings>) {
    const next = await repo.saveModelSettings({ ...modelSettings, ...patch });
    setModelSettings(next);
    setApiKeyDraft(next.apiKey ?? "");
  }

  async function toggleStar(session: LiteratureSession) {
    await repo.upsertSession({ ...session, starred: !session.starred });
    await refresh();
  }

  async function repairSelectedSession(session: LiteratureSession) {
    await repo.repairSession(session.id);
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
    const ref = bestSourceRef(node.sourceRefs);
    if (!ref) return;
    await jumpToRef(ref, fallbackQuoteForNode(node));
  }

  async function jumpToRef(ref: NodeSourceRef, quote?: string) {
    await chrome.runtime.sendMessage({
      type: "JUMP_TO_SOURCE",
      payload: {
        locator: ref.locator,
        textQuote: jumpQuoteForSourceRef(ref, quote).slice(0, 120),
        textAnchor: ref.textAnchor,
        scrollBehavior: "if-needed"
      }
    });
  }

  function toggleDimensionExpanded(dimension: ContentDimension) {
    setExpandedDimensions((current) => {
      const next = new Set(current);
      if (next.has(dimension)) {
        next.delete(dimension);
      } else {
        next.add(dimension);
      }
      return next;
    });
  }

  return (
    <main className="map-page">
      <aside className="session-rail" aria-label="文献会话与维度">
        <div className="brand-block">
          <span>Tree MVP</span>
          <strong>{selected?.title ?? "暂无会话"}</strong>
        </div>
        <select value={selected?.id ?? ""} onChange={(event) => setSelectedId(event.target.value)} aria-label="选择文献会话">
          {sessions.map((session) => (
            <option key={session.id} value={session.id}>
              {session.title}
            </option>
          ))}
        </select>
        <nav className="dimension-nav">
          {(["全部", ...CONTENT_DIMENSIONS] as Array<ContentDimension | "全部">).map((dimension) => {
            const count = selected ? countTopLevelNodes(selected.nodes, dimension) : 0;
            return (
              <button
                key={dimension}
                className={activeDimension === dimension ? "active" : ""}
                aria-pressed={activeDimension === dimension}
                onClick={() => setActiveDimension(dimension)}
              >
                <span>{dimension}</span>
                <strong>{count}</strong>
              </button>
            );
          })}
        </nav>
        <section className="model-settings" aria-label="DeepSeek 模型设置">
          <h2>模型抽取设置</h2>
          <p>默认导入不调用 API；只有点「模型增强抽取」才会使用这里的 key。</p>
          <label>
            API Key
            <input
              type="password"
              value={apiKeyDraft}
              placeholder="sk-..."
              onChange={(event) => setApiKeyDraft(event.target.value)}
              onBlur={() => void saveModelSettings({ apiKey: apiKeyDraft })}
            />
          </label>
          <label>
            模型
            <select value={modelSettings.model} onChange={(event) => void saveModelSettings({ model: event.target.value })}>
              <option value="deepseek-v4-flash">deepseek-v4-flash</option>
              <option value="deepseek-v4-pro">deepseek-v4-pro</option>
            </select>
          </label>
          <label>
            max_tokens
            <input
              type="number"
              min={256}
              max={4000}
              value={modelSettings.maxTokens}
              onChange={(event) => void saveModelSettings({ maxTokens: Number(event.target.value) })}
            />
          </label>
          <label className="checkbox-line">
            <input
              type="checkbox"
              checked={modelSettings.disableThinking}
              onChange={(event) => void saveModelSettings({ disableThinking: event.target.checked })}
            />
            禁用 thinking
          </label>
          {modelSettings.lastUsage && (
            <p className="usage-line">
              最近 usage：hit {modelSettings.lastUsage.promptCacheHitTokens ?? "-"} / miss {modelSettings.lastUsage.promptCacheMissTokens ?? "-"} / out{" "}
              {modelSettings.lastUsage.completionTokens ?? "-"}
            </p>
          )}
        </section>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <h1>{activeDimension === "全部" ? "阅读脉络" : `${activeDimension}脉络`}</h1>
            <p>{selected ? `${selected.title} · ${selected.sources.length} 来源 · ${countVisibleMapPresentationNodes(selected.nodes, visibleDimensions, expandedDimensions)} 可见节点 · ${formatDate(selected.updatedAt)}` : "暂无会话"}</p>
          </div>
          <div className="controls">
            {selected && (
              <>
                <button
                  aria-label={selected.starred ? "取消星标" : "设为星标"}
                  title={selected.starred ? "取消星标" : "设为星标"}
                  aria-pressed={selected.starred}
                  onClick={() => toggleStar(selected)}
                >
                  {selected.starred ? "★" : "☆"}
                </button>
                <button onClick={() => repairSelectedSession(selected)}>修复结构</button>
                <button onClick={() => exportMarkdown(selected)}>Markdown</button>
              </>
            )}
          </div>
        </header>

        {selected ? (
          <MindMapOverview
            session={selected}
            visibleDimensions={visibleDimensions}
            expandedDimensions={expandedDimensions}
            onToggleExpanded={toggleDimensionExpanded}
            onJump={jumpToNode}
          />
        ) : (
          <p className="empty">暂无会话</p>
        )}
      </section>
    </main>
  );
}

function MindMapOverview({
  session,
  visibleDimensions,
  expandedDimensions,
  onToggleExpanded,
  onJump
}: {
  session: LiteratureSession;
  visibleDimensions: ContentDimension[];
  expandedDimensions: ReadonlySet<ContentDimension>;
  onToggleExpanded: (dimension: ContentDimension) => void;
  onJump: (node: ReadingTrailNode) => void;
}) {
  const visibleCount = countVisibleMapPresentationNodes(session.nodes, visibleDimensions, expandedDimensions);
  return (
    <section className="mind-map-overview" aria-label="阅读脉络思维导图">
      <div className="map-center">
        <strong>{session.title}</strong>
        <span>{visibleCount} 个可见节点</span>
      </div>
      <div className="map-branch-grid">
        {visibleDimensions.map((dimension) => (
          <MapDimensionBranch
            key={dimension}
            dimension={dimension}
            session={session}
            expanded={expandedDimensions.has(dimension)}
            onToggleExpanded={onToggleExpanded}
            onJump={onJump}
          />
        ))}
      </div>
    </section>
  );
}

function MapDimensionBranch({
  dimension,
  session,
  expanded,
  onToggleExpanded,
  onJump
}: {
  dimension: ContentDimension;
  session: LiteratureSession;
  expanded: boolean;
  onToggleExpanded: (dimension: ContentDimension) => void;
  onJump: (node: ReadingTrailNode) => void;
}) {
  const meta = DIMENSION_META[dimension];
  const totalNodes = countTopLevelNodes(session.nodes, dimension);
  const nodes = visibleMapTopLevelNodes(session.nodes, dimension, expanded);
  const hiddenNodes = hiddenMapTopLevelNodeCount(session.nodes, dimension, expanded);
  const listId = `map-dimension-${dimension}-nodes`;
  return (
    <section className="map-dimension-branch" style={{ "--dimension-color": meta.color } as React.CSSProperties}>
      <button className="map-branch-head" aria-expanded={expanded} aria-controls={listId} onClick={() => onToggleExpanded(dimension)}>
        <span>{dimension}</span>
        <strong>{totalNodes} 组</strong>
      </button>
      <div className="map-node-stack" id={listId}>
        {nodes.length === 0 && <span className="empty-pill">暂无</span>}
        {nodes.map((node) => {
          const children = visibleMapChildNodes(node, expanded);
          return (
            <article className="map-node-card" key={node.id}>
              <button className="map-node-title" onClick={() => onJump(node)}>
                <strong>{displayTextForNode(node)}</strong>
                <span>{node.intent} · {countActiveChildren(node)} 要点</span>
              </button>
              {children.length > 0 && (
                <div className="map-child-stack">
                  {children.map((child) => (
                    <button className="map-child-node" key={child.id} onClick={() => onJump(child)}>
                      {displayTextForNode(child)}
                    </button>
                  ))}
                </div>
              )}
            </article>
          );
        })}
        {hiddenNodes > 0 && (
          <button className="more-node" aria-expanded={expanded} aria-controls={listId} onClick={() => onToggleExpanded(dimension)}>
            展开余下 {hiddenNodes} 组
          </button>
        )}
      </div>
    </section>
  );
}

function fallbackQuoteForNode(node: ReadingTrailNode): string {
  return (node.refinedText || node.title || node.rawText).replace(/\s+/g, " ").trim();
}

function displayTextForNode(node: ReadingTrailNode): string {
  const text = (node.refinedText || node.title || node.rawText).replace(/\s+/g, " ").trim();
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
}

function countTopLevelNodes(nodes: ReadingTrailNode[], dimension: ContentDimension | "全部"): number {
  return nodes.filter((node) => !node.deleted && (dimension === "全部" || node.dimension === dimension)).length;
}

function countActiveChildren(node: ReadingTrailNode): number {
  return node.children.filter((child) => !child.deleted && child.dimension === node.dimension).length;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

createRoot(document.getElementById("root")!).render(<App />);
