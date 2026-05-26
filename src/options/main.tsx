import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  CONTENT_DIMENSIONS,
  EXPLORATION_MODULES,
  type ContentDimension,
  type DisplayMode,
  type ExplorationModule,
  type LiteratureSession,
  type NodeSourceRef,
  type ReadingTrailNode
} from "../domain/types";
import { countVisibleMapPresentationNodes, getNodeExplorationModule, hiddenMapTopLevelNodeCount, visibleMapTopLevelNodes } from "../domain/mapPresentation";
import { bestSourceRef, jumpQuoteForSourceRef } from "../domain/sourceBinding";
import { exportSessionMarkdown } from "../export/markdown";
import { createDefaultRepository, DEFAULT_MODEL_SETTINGS, type StoredModelSettings } from "../storage/repository";
import "./styles.css";

const repo = createDefaultRepository();
const MODULE_META: Record<ExplorationModule, { color: string }> = {
  泛泛概览: { color: "#f59e0b" },
  聚焦追问: { color: "#f97316" },
  深度剖析: { color: "#d97706" },
  批判评价: { color: "#ea580c" },
  拓展迁移: { color: "#10b981" }
};

function App() {
  const [sessions, setSessions] = useState<LiteratureSession[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(() => new URLSearchParams(window.location.search).get("sessionId") ?? undefined);
  const [activeDimension, setActiveDimension] = useState<ContentDimension | "全部">("全部");
  const [expandedModules, setExpandedModules] = useState<Set<ExplorationModule>>(() => new Set());
  const [displayMode, setDisplayMode] = useState<DisplayMode>("refined");
  const [modelSettings, setModelSettings] = useState<StoredModelSettings>(DEFAULT_MODEL_SETTINGS);
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const selected = sessions.find((session) => session.id === selectedId) ?? sessions[0];
  const visibleModules = useMemo(() => [...EXPLORATION_MODULES], []);

  useEffect(() => {
    void refresh();
    void refreshModelSettings();
  }, []);

  useEffect(() => {
    if (selected) setDisplayMode(selected.displayMode);
  }, [selected?.id]);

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

  async function changeDisplayMode(session: LiteratureSession, mode: DisplayMode) {
    setDisplayMode(mode);
    await repo.upsertSession({ ...session, displayMode: mode });
    await refresh();
  }

  function exportMarkdown(session: LiteratureSession) {
    const blob = new Blob([exportSessionMarkdown(session, displayMode)], { type: "text/markdown;charset=utf-8" });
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

  function toggleModuleExpanded(module: ExplorationModule) {
    setExpandedModules((current) => {
      const next = new Set(current);
      if (next.has(module)) {
        next.delete(module);
      } else {
        next.add(module);
      }
      return next;
    });
  }

  return (
    <main className="map-page">
      <aside className="session-rail" aria-label="文献会话与维度">
        <div className="brand-block">
          <span>Reading Trail Map</span>
          <strong>{selected?.title ?? "暂无会话"}</strong>
        </div>
        <select value={selected?.id ?? ""} onChange={(event) => setSelectedId(event.target.value)} aria-label="选择文献会话">
          {sessions.map((session) => (
            <option key={session.id} value={session.id}>
              {session.title}
            </option>
          ))}
        </select>
        <nav className="dimension-nav" aria-label="内容维度聚焦">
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
        <section className="model-settings" aria-label="DeepSeek AI 分类/精简设置">
          <h2>AI 分类/精简设置</h2>
          <p>默认导入不调用 API；只有点「AI 分类/精简」才会发送用户原始问题，不发送 AI 回答。</p>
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
              max={2000}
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
            <h1>{activeDimension === "全部" ? "阅读脉络" : `${activeDimension}聚焦`}</h1>
            <p>
              {selected
                ? `${selected.title} · ${selected.sources.length} 来源 · ${countVisibleMapPresentationNodes(selected.nodes, visibleModules, expandedModules)} 可见问题 · ${formatDate(selected.updatedAt)}`
                : "暂无会话"}
            </p>
          </div>
          <div className="controls">
            {selected && (
              <>
                <button className={displayMode === "raw" ? "active" : ""} onClick={() => changeDisplayMode(selected, "raw")}>原始问题</button>
                <button className={displayMode === "refined" ? "active" : ""} onClick={() => changeDisplayMode(selected, "refined")}>精简问题</button>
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
            modules={visibleModules}
            expandedModules={expandedModules}
            activeDimension={activeDimension}
            displayMode={displayMode}
            onToggleExpanded={toggleModuleExpanded}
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
  modules,
  expandedModules,
  activeDimension,
  displayMode,
  onToggleExpanded,
  onJump
}: {
  session: LiteratureSession;
  modules: ExplorationModule[];
  expandedModules: ReadonlySet<ExplorationModule>;
  activeDimension: ContentDimension | "全部";
  displayMode: DisplayMode;
  onToggleExpanded: (module: ExplorationModule) => void;
  onJump: (node: ReadingTrailNode) => void;
}) {
  const visibleCount = countVisibleMapPresentationNodes(session.nodes, modules, expandedModules);
  return (
    <section className="mind-map-overview" aria-label="阅读脉络思维导图">
      <div className="map-center">
        <strong>{session.title}</strong>
        <span>{visibleCount} 个问题 · 左侧维度用于聚焦高亮</span>
      </div>
      <div className="map-branch-grid">
        {modules.map((module) => (
          <MapModuleBranch
            key={module}
            module={module}
            session={session}
            expanded={expandedModules.has(module)}
            activeDimension={activeDimension}
            displayMode={displayMode}
            onToggleExpanded={onToggleExpanded}
            onJump={onJump}
          />
        ))}
      </div>
    </section>
  );
}

function MapModuleBranch({
  module,
  session,
  expanded,
  activeDimension,
  displayMode,
  onToggleExpanded,
  onJump
}: {
  module: ExplorationModule;
  session: LiteratureSession;
  expanded: boolean;
  activeDimension: ContentDimension | "全部";
  displayMode: DisplayMode;
  onToggleExpanded: (module: ExplorationModule) => void;
  onJump: (node: ReadingTrailNode) => void;
}) {
  const meta = MODULE_META[module];
  const totalNodes = countModuleNodes(session.nodes, module);
  const nodes = visibleMapTopLevelNodes(session.nodes, module, expanded);
  const hiddenNodes = hiddenMapTopLevelNodeCount(session.nodes, module, expanded);
  const listId = `map-module-${module}-nodes`;
  return (
    <section className="map-dimension-branch" style={{ "--dimension-color": meta.color } as React.CSSProperties}>
      <button className="map-branch-head" aria-expanded={expanded} aria-controls={listId} onClick={() => onToggleExpanded(module)}>
        <span>{module}</span>
        <strong>{totalNodes} 问</strong>
      </button>
      <div className="map-node-stack" id={listId}>
        {nodes.length === 0 && <span className="empty-pill">暂无</span>}
        {nodes.map((node) => {
          const dimmed = activeDimension !== "全部" && node.dimension !== activeDimension;
          return (
            <article className={`map-node-card${dimmed ? " is-dimmed" : ""}`} key={node.id}>
              <button className="map-node-title" onClick={() => onJump(node)}>
                <strong>{displayTextForNode(node, displayMode)}</strong>
                <span>{node.dimension} · {getNodeExplorationModule(node)}</span>
              </button>
            </article>
          );
        })}
        {hiddenNodes > 0 && (
          <button className="more-node" aria-expanded={expanded} aria-controls={listId} onClick={() => onToggleExpanded(module)}>
            展开余下 {hiddenNodes} 问
          </button>
        )}
      </div>
    </section>
  );
}

function fallbackQuoteForNode(node: ReadingTrailNode): string {
  return node.rawText.replace(/\s+/g, " ").trim();
}

function displayTextForNode(node: ReadingTrailNode, displayMode: DisplayMode): string {
  const text = (displayMode === "raw" ? node.rawText : node.refinedText || node.title || node.rawText).replace(/\s+/g, " ").trim();
  return text.length > 56 ? `${text.slice(0, 55)}…` : text;
}

function countTopLevelNodes(nodes: ReadingTrailNode[], dimension: ContentDimension | "全部"): number {
  return nodes.filter((node) => node.type === "question" && !node.deleted && (dimension === "全部" || node.dimension === dimension)).length;
}

function countModuleNodes(nodes: ReadingTrailNode[], module: ExplorationModule): number {
  return nodes.filter((node) => node.type === "question" && !node.deleted && getNodeExplorationModule(node) === module).length;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

createRoot(document.getElementById("root")!).render(<App />);
