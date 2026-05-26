import { extractDeepSeekTurns, getDeepSeekConversationId, jumpToLocator } from "../deepseek/adapter";
import { CONTENT_DIMENSIONS, type DisplayMode, type LiteratureSession, type MapViewMode, type ReadingTrailNode } from "../domain/types";
import { applyModelMapResponse } from "../domain/modelApplier";
import { createEmptySession, createSource, generateReadingTrailMap } from "../domain/mapGenerator";
import { exportSessionMarkdown } from "../export/markdown";
import { exportSessionPng } from "../export/png";
import type { ModelMapResponse } from "../model/contracts";
import { createDefaultRepository } from "../storage/repository";

const ROOT_ID = "tree-mvp-root";
const repo = createDefaultRepository();
const PREVIEW_NODE_LIMIT = 8;

interface ContentState {
  open: boolean;
  sessions: LiteratureSession[];
  activeSessionId?: string;
  titleDraft: string;
  noticeAccepted: boolean;
  listening: boolean;
  selectedDimension: string;
  displayMode: DisplayMode;
  viewMode: MapViewMode;
  lastMessage: string;
  importing: boolean;
  panelLeft?: number;
  panelTop?: number;
  panelWidth?: number;
  panelHeight?: number;
}

const state: ContentState = {
  open: false,
  sessions: [],
  titleDraft: "",
  noticeAccepted: false,
  listening: false,
  selectedDimension: "全部",
  displayMode: "refined",
  viewMode: "map",
  lastMessage: "未绑定",
  importing: false
};

void bootstrap();

chrome.runtime.onMessage.addListener((message: { type?: string; payload?: { selector?: string; textQuote?: string; textAnchor?: ReadingTrailNode["sourceRefs"][number]["textAnchor"] } }, _sender, sendResponse) => {
  if (message?.type !== "TREE_MVP_JUMP_TO_LOCATOR") return false;
  const ok = jumpToLocator(message.payload?.selector, message.payload?.textQuote, message.payload?.textAnchor);
  state.lastMessage = ok ? "已回跳到来源消息" : "未找到来源位置";
  render();
  sendResponse({ ok });
  return false;
});

async function bootstrap(): Promise<void> {
  if (document.getElementById(ROOT_ID)) return;
  state.sessions = await repo.listSessions();
  state.activeSessionId = inferActiveSession(state.sessions);
  state.listening = Boolean(state.activeSessionId);
  render();
  window.setInterval(() => {
    if (state.listening && state.activeSessionId) {
      void importCurrentPage(false);
    }
  }, 8000);
}

function render(): void {
  applyDockState();
  const host = getOrCreateHost();
  const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  root.innerHTML = `${styles()}${mascotTemplate()}${state.open ? drawerTemplate() : ""}`;
  bind(root);
}

function applyDockState(): void {
  document.documentElement.classList.remove("tree-mvp-docked");
}

function getOrCreateHost(): HTMLElement {
  const existing = document.getElementById(ROOT_ID);
  if (existing) return existing;
  const host = document.createElement("div");
  host.id = ROOT_ID;
  document.documentElement.append(host);
  return host;
}

function mascotTemplate(): string {
  const catUrl = chrome.runtime.getURL("assets/cat.jpg");
  return `
    <button class="pet pet-${state.listening ? "listening" : "idle"} ${state.open ? "pet-docked" : ""}" data-action="toggle-drawer" title="Tree MVP" aria-label="Tree MVP">
      <img src="${catUrl}" alt="Tree MVP cat" />
      <span class="status-dot" aria-hidden="true"></span>
    </button>
  `;
}

function drawerTemplate(): string {
  const session = getActiveSession();
  const style = panelStyle();
  return `
    <aside class="drawer" style="${style}" aria-label="Tree MVP floating controls">
      <header class="drawer-head" data-drag-handle>
        <div>
          <strong>Tree MVP</strong>
          <span>${escapeHtml(state.lastMessage)}</span>
        </div>
        <button data-action="toggle-drawer" class="icon-btn" title="关闭">×</button>
      </header>
      ${session ? boundTemplate(session) : onboardingTemplate()}
    </aside>
  `;
}

function onboardingTemplate(): string {
  return `
    <section class="panel">
      <h2>绑定当前 DeepSeek 对话</h2>
      <label class="notice">
        <input type="checkbox" data-field="notice" ${state.noticeAccepted ? "checked" : ""} />
        <span>我知道插件会读取当前页面可见对话，并把节点引用到的片段保存在本地。第一轮不会发送到模型服务。</span>
      </label>
      <input class="title-input" data-field="title" value="${escapeAttr(state.titleDraft)}" placeholder="输入文献标题" />
      <button data-action="create-session" class="primary" ${state.noticeAccepted ? "" : "disabled"}>创建并开始监听</button>
      ${historyMiniTemplate()}
    </section>
  `;
}

function boundTemplate(session: LiteratureSession): string {
  return `
    <section class="toolbar">
      <button data-action="import-current" class="primary">导入当前页</button>
      <button data-action="open-options">打开导图</button>
      <button data-action="toggle-listening">${state.listening ? "暂停" : "继续监听"}</button>
      <button data-action="export-md">导出 Markdown</button>
      <button data-action="export-png">导出 PNG</button>
    </section>
    <section class="session-line">
      <button data-action="toggle-session-star" title="星标文献">${session.starred ? "★" : "☆"}</button>
      <strong>${escapeHtml(session.title)}</strong>
        <span>${session.sources.length} 来源 · ${countNodes(session.nodes)} 节点</span>
    </section>
    <section class="mini-dimensions">
      ${CONTENT_DIMENSIONS.map((dimension) => {
        const count = countDimensionNodes(session.nodes, dimension);
        return `<button data-dimension="${dimension}" class="${state.selectedDimension === dimension ? "active" : ""}"><span>${dimension}</span><strong>${count}</strong></button>`;
      }).join("")}
    </section>
    ${compactPreviewTemplate(session)}
  `;
}

function compactPreviewTemplate(session: LiteratureSession): string {
  const visible = flattenNodes(session.nodes).filter(
    (node) => !node.deleted && (state.selectedDimension === "全部" || node.dimension === state.selectedDimension)
  );
  const items = visible.slice(0, PREVIEW_NODE_LIMIT);
  return `
    <section class="preview">
      <div class="preview-head">
        <strong>来源节点</strong>
        <button data-dimension="全部" class="${state.selectedDimension === "全部" ? "active" : ""}">全部</button>
      </div>
      ${
        items.length === 0
          ? "<p class='empty'>导入当前页后，在 Tree MVP 页面查看横向导图。</p>"
          : items.map((node) => compactNodeTemplate(node)).join("")
      }
    </section>
  `;
}

function compactNodeTemplate(node: ReadingTrailNode): string {
  const text = state.displayMode === "raw" ? node.rawText : node.refinedText || node.title;
  return `
    <button class="preview-node" data-action="node-jump" data-node-id="${node.id}" title="回跳来源">
      <span>${escapeHtml(node.dimension)} · ${escapeHtml(node.intent)}</span>
      <strong>${escapeHtml(text)}</strong>
    </button>
  `;
}

function treeTemplate(session: LiteratureSession): string {
  return `
    <section class="tree">
      ${CONTENT_DIMENSIONS.map((dimension) => dimensionTemplate(session, dimension)).join("")}
      ${deletedTemplate(session)}
    </section>
  `;
}

function mindMapTemplate(session: LiteratureSession): string {
  return `
    <section class="mindmap" aria-label="阅读脉络导图">
      <div class="map-root">${escapeHtml(session.title)}</div>
      <div class="map-branches">
        ${CONTENT_DIMENSIONS.map((dimension) => mapBranchTemplate(session, dimension)).join("")}
      </div>
    </section>
  `;
}

function mapBranchTemplate(session: LiteratureSession, dimension: string): string {
  const nodes = session.nodes.filter((node) => node.dimension === dimension && !node.deleted);
  const dimSelected = state.selectedDimension === "全部" || state.selectedDimension === dimension;
  return `
    <article class="map-branch ${dimSelected ? "" : "muted"}">
      <h3>${escapeHtml(dimension)}<span>${nodes.length}</span></h3>
      <div class="map-nodes">
        ${nodes.length === 0 ? "<p class='empty'>暂无节点</p>" : nodes.map(mapNodeTemplate).join("")}
      </div>
    </article>
  `;
}

function mapNodeTemplate(node: ReadingTrailNode): string {
  const text = state.displayMode === "raw" ? node.rawText : node.refinedText || node.title;
  return `
    <button class="map-node ${node.needsMergeConfirmation ? "needs-confirm" : ""}" data-action="node-jump" data-node-id="${node.id}" title="回跳到来源消息">
      <strong>${escapeHtml(text)}</strong>
      <span>${escapeHtml(node.intent)} · ${node.children.filter((child) => !child.deleted).length} 要点</span>
    </button>
  `;
}

function historyMiniTemplate(): string {
  if (state.sessions.length === 0) return "";
  return `
    <div class="history-mini">
      <strong>最近文献</strong>
      ${state.sessions
        .slice(0, 3)
        .map((session) => `<button data-session-id="${session.id}">${escapeHtml(session.title)} <span>${session.nodes.length} 节点</span></button>`)
        .join("")}
    </div>
  `;
}

function dimensionTemplate(session: LiteratureSession, dimension: string): string {
  const nodes = session.nodes.filter((node) => node.dimension === dimension && !node.deleted);
  const dimSelected = state.selectedDimension === "全部" || state.selectedDimension === dimension;
  return `
    <div class="dimension ${dimSelected ? "" : "muted"}">
      <h3>${dimension}<span>${nodes.length}</span></h3>
      ${nodes.length === 0 ? "<p class='empty'>暂无节点</p>" : nodes.map((node) => nodeTemplate(node, session.displayMode)).join("")}
    </div>
  `;
}

function nodeTemplate(node: ReadingTrailNode, displayMode: DisplayMode): string {
  const text = displayMode === "raw" ? node.rawText : node.refinedText || node.title;
  return `
    <article class="node ${node.needsMergeConfirmation ? "needs-confirm" : ""}" data-node-id="${node.id}">
      <div class="node-main">
        <button data-action="node-star" data-node-id="${node.id}" title="星标">${node.starred ? "★" : "☆"}</button>
        <button data-action="node-jump" data-node-id="${node.id}" title="回跳">↩</button>
        <div>
          <strong>${escapeHtml(text)}</strong>
          <p><span>${escapeHtml(node.dimension)}</span><span>${escapeHtml(node.intent)}</span><span>${escapeHtml(node.state)}</span>${node.annotation ? `<span>批注</span>` : ""}</p>
        </div>
      </div>
      <div class="node-actions">
        <button data-action="node-edit" data-node-id="${node.id}">编辑</button>
        <button data-action="node-note" data-node-id="${node.id}">批注</button>
        ${
          node.deleted
            ? `<button data-action="node-recover" data-node-id="${node.id}">恢复</button>`
            : `<button data-action="node-delete" data-node-id="${node.id}">删除</button>`
        }
      </div>
      ${node.children.length ? `<div class="children">${node.children.filter((child) => !child.deleted).map((child) => nodeTemplate(child, displayMode)).join("")}</div>` : ""}
    </article>
  `;
}

function deletedTemplate(session: LiteratureSession): string {
  const deletedNodes = flattenNodes(session.nodes).filter((node) => node.deleted);
  if (deletedNodes.length === 0) return "";
  return `
    <div class="dimension deleted">
      <h3>已删除<span>${deletedNodes.length}</span></h3>
      ${deletedNodes.map((node) => nodeTemplate(node, session.displayMode)).join("")}
    </div>
  `;
}

function bind(root: ShadowRoot): void {
  root.querySelectorAll<HTMLElement>("[data-action]").forEach((element) => {
    element.addEventListener("click", (event) => {
      const target = event.currentTarget as HTMLElement;
      void handleAction(target.dataset.action ?? "", target);
    });
  });
  root.querySelectorAll<HTMLElement>("[data-dimension]").forEach((element) => {
    element.addEventListener("click", () => {
      state.selectedDimension = element.dataset.dimension ?? "全部";
      render();
    });
  });
  root.querySelectorAll<HTMLElement>("[data-session-id]").forEach((element) => {
    element.addEventListener("click", () => {
      state.activeSessionId = element.dataset.sessionId;
      state.listening = true;
      state.lastMessage = "已绑定历史文献";
      render();
    });
  });
  root.querySelector<HTMLInputElement>("[data-field='notice']")?.addEventListener("change", (event) => {
    state.noticeAccepted = (event.target as HTMLInputElement).checked;
    render();
  });
  root.querySelector<HTMLInputElement>("[data-field='title']")?.addEventListener("input", (event) => {
    state.titleDraft = (event.target as HTMLInputElement).value;
  });
  bindPanelDrag(root);
}

async function handleAction(action: string, target: HTMLElement): Promise<void> {
  if (action === "toggle-drawer") {
    state.open = !state.open;
  } else if (action === "create-session") {
    await createAndBindSession();
  } else if (action === "import-current") {
    await importCurrentPage(true);
  } else if (action === "toggle-listening") {
    state.listening = !state.listening;
    state.lastMessage = state.listening ? "已继续监听" : "已暂停";
  } else if (action === "toggle-display") {
    await updateSession((session) => ({ ...session, displayMode: session.displayMode === "refined" ? "raw" : "refined" }));
  } else if (action === "toggle-view") {
    state.viewMode = state.viewMode === "map" ? "tree" : "map";
  } else if (action === "toggle-session-star") {
    await updateSession((session) => ({ ...session, starred: !session.starred }));
  } else if (action === "export-md") {
    downloadText(`${getActiveSession()?.title ?? "tree"}.md`, exportSessionMarkdown(getActiveSessionOrThrow()));
  } else if (action === "export-png") {
    await downloadPng(getActiveSessionOrThrow());
  } else if (action === "open-options") {
    chrome.runtime.sendMessage({ type: "OPEN_OPTIONS", payload: { sessionId: state.activeSessionId } });
  } else if (action.startsWith("node-")) {
    await handleNodeAction(action, target.dataset.nodeId ?? "");
  }
  render();
}

async function createAndBindSession(): Promise<void> {
  const session = createEmptySession(state.titleDraft);
  state.activeSessionId = session.id;
  state.displayMode = session.displayMode;
  state.listening = true;
  state.lastMessage = "已创建文献会话";
  await repo.upsertSession(session);
  state.sessions = await repo.listSessions();
  await importCurrentPage(true);
}

async function importCurrentPage(showMessage: boolean): Promise<void> {
  if (state.importing) return;
  const session = getActiveSession();
  if (!session) return;
  state.importing = true;
  if (showMessage) {
    state.lastMessage = "模型抽取中...";
    render();
  }
  try {
    const conversationId = getDeepSeekConversationId();
    const source =
      session.sources.find((item) => item.conversationId === conversationId) ??
      createSource("current-page", document.title || "DeepSeek 当前页", window.location.href, conversationId);
    const turns = extractDeepSeekTurns(document, window.location.href);
    const result = generateReadingTrailMap({ ...session, sources: upsertSource(session.sources, source) }, source, turns);
    const modelResponse = await requestModelMap(session.title, turns);
    const nodes = modelResponse.usedModel ? applyModelMapResponse(result.nodes, modelResponse, source, turns) : result.nodes;
    const nextSession = {
      ...session,
      title: shouldAdoptCurrentTitle(session, turns.length) ? cleanDeepSeekTitle(document.title) : session.title,
      sources: upsertSource(session.sources, source),
      nodes,
      updatedAt: new Date().toISOString()
    };
    await repo.upsertSession(nextSession);
    state.sessions = await repo.listSessions();
    state.lastMessage = showMessage ? importStatusMessage(modelResponse, turns.length, result.addedNodeIds.length) : state.lastMessage;
  } finally {
    state.importing = false;
  }
}

function importStatusMessage(modelResponse: Awaited<ReturnType<typeof requestModelMap>>, turnCount: number, addedNodeCount: number): string {
  if (modelResponse.usedModel) {
    return `模型已抽取：${turnCount} 条消息，更新 ${modelResponse.nodes.length} 个模型节点`;
  }
  const suffix = modelResponse.error ? `（${modelResponse.error}）` : "";
  return `本地规则已生成：${turnCount} 条消息，新增 ${addedNodeCount} 个节点${suffix}`;
}

function shouldAdoptCurrentTitle(session: LiteratureSession, turnCount: number): boolean {
  return turnCount > 0 && session.nodes.length === 0 && Boolean(document.title.trim());
}

function cleanDeepSeekTitle(title: string): string {
  return title.replace(/\s*-\s*DeepSeek\s*$/i, "").trim() || title.trim();
}

async function requestModelMap(sessionTitle: string, turns: ReturnType<typeof extractDeepSeekTurns>): Promise<ModelMapResponse> {
  try {
    return await chrome.runtime.sendMessage({
      type: "GENERATE_MAP_WITH_MODEL",
      payload: { sessionTitle, turns }
    });
  } catch {
    return { nodes: [], usedModel: false, error: "Model bridge unavailable" };
  }
}

async function handleNodeAction(action: string, nodeId: string): Promise<void> {
  const session = getActiveSessionOrThrow();
  if (action === "node-jump") {
    const node = findNode(session.nodes, nodeId);
    const ref = node?.sourceRefs[0];
    const quote = node ? sourceQuoteForNode(node).slice(0, 140) : undefined;
    state.lastMessage = jumpToLocator(ref?.locator.selector, quote || ref?.rawSnapshot?.slice(0, 100) || ref?.locator.textQuote, ref?.textAnchor)
      ? "已回跳到来源消息"
      : "未找到来源位置，可能需要先导入当前页";
    return;
  }
  if (action === "node-edit") {
    const node = findNode(session.nodes, nodeId);
    const value = window.prompt("编辑提炼标题", node?.refinedText ?? "");
    if (value === null) return;
    await mutateNode(nodeId, (node) => ({
      ...node,
      refinedText: value,
      title: value,
      userEditedFields: [...new Set([...node.userEditedFields, "refinedText", "title"])]
    }));
  } else if (action === "node-note") {
    const node = findNode(session.nodes, nodeId);
    const value = window.prompt("添加批注", node?.annotation ?? "");
    if (value === null) return;
    await mutateNode(nodeId, (node) => ({ ...node, annotation: value }));
  } else if (action === "node-star") {
    await mutateNode(nodeId, (node) => ({ ...node, starred: !node.starred }));
  } else if (action === "node-delete") {
    await mutateNode(nodeId, (node) => ({ ...node, deleted: true }));
  } else if (action === "node-recover") {
    await mutateNode(nodeId, (node) => ({ ...node, deleted: false }));
  }
}

async function mutateNode(nodeId: string, mutator: (node: ReadingTrailNode) => ReadingTrailNode): Promise<void> {
  await updateSession((session) => ({ ...session, nodes: session.nodes.map((node) => mutateNodeRecursive(node, nodeId, mutator)) }));
}

function mutateNodeRecursive(node: ReadingTrailNode, nodeId: string, mutator: (node: ReadingTrailNode) => ReadingTrailNode): ReadingTrailNode {
  if (node.id === nodeId) return { ...mutator(node), updatedAt: new Date().toISOString() };
  return { ...node, children: node.children.map((child) => mutateNodeRecursive(child, nodeId, mutator)) };
}

async function updateSession(mutator: (session: LiteratureSession) => LiteratureSession): Promise<void> {
  const session = getActiveSessionOrThrow();
  await repo.upsertSession(mutator(session));
  state.sessions = await repo.listSessions();
}

function getActiveSession(): LiteratureSession | undefined {
  return state.sessions.find((session) => session.id === state.activeSessionId);
}

function getActiveSessionOrThrow(): LiteratureSession {
  const session = getActiveSession();
  if (!session) throw new Error("No active session");
  return session;
}

function inferActiveSession(sessions: LiteratureSession[]): string | undefined {
  const currentConversationId = getDeepSeekConversationId();
  return sessions.find((session) => session.sources.some((source) => source.conversationId === currentConversationId))?.id;
}

function upsertSource(sources: LiteratureSession["sources"], source: LiteratureSession["sources"][number]) {
  const exists = sources.some((item) => item.id === source.id || item.conversationId === source.conversationId);
  return exists ? sources.map((item) => (item.id === source.id || item.conversationId === source.conversationId ? source : item)) : [...sources, source];
}

function findNode(nodes: ReadingTrailNode[], nodeId: string): ReadingTrailNode | undefined {
  for (const node of nodes) {
    if (node.id === nodeId) return node;
    const child = findNode(node.children, nodeId);
    if (child) return child;
  }
  return undefined;
}

function countNodes(nodes: ReadingTrailNode[]): number {
  return nodes.reduce((count, node) => count + (node.deleted ? 0 : 1) + countNodes(node.children), 0);
}

function countDimensionNodes(nodes: ReadingTrailNode[], dimension: string): number {
  return flattenNodes(nodes).filter((node) => !node.deleted && node.dimension === dimension).length;
}

function flattenNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  return nodes.flatMap((node) => [node, ...flattenNodes(node.children)]);
}

function sourceQuoteForNode(node: ReadingTrailNode): string {
  const sourceQuote = node.sourceRefs[0]?.rawSnapshot?.replace(/\s+/g, " ").trim();
  if (sourceQuote && sourceQuote.length <= 180) return sourceQuote;
  return (node.refinedText || node.title || node.rawText).replace(/\s+/g, " ").trim();
}

function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  downloadBlob(filename, blob);
}

async function downloadPng(session: LiteratureSession): Promise<void> {
  downloadBlob(`${session.title}.png`, await exportSessionPng(session));
}

function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

function panelStyle(): string {
  const width = state.panelWidth ?? 360;
  const height = state.panelHeight ?? 510;
  const left = state.panelLeft ?? window.innerWidth - width - 26;
  const top = state.panelTop ?? Math.max(24, window.innerHeight - height - 96);
  return `left:${Math.max(12, Math.min(left, window.innerWidth - 80))}px;top:${Math.max(12, Math.min(top, window.innerHeight - 80))}px;width:${width}px;height:${height}px;`;
}

function bindPanelDrag(root: ShadowRoot): void {
  const drawer = root.querySelector<HTMLElement>(".drawer");
  const handle = root.querySelector<HTMLElement>("[data-drag-handle]");
  if (!drawer || !handle) return;
  handle.addEventListener("pointerdown", (event) => {
    if ((event.target as HTMLElement).closest("button")) return;
    const rect = drawer.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const originLeft = rect.left;
    const originTop = rect.top;
    drawer.setPointerCapture(event.pointerId);

    const onMove = (moveEvent: PointerEvent) => {
      const nextLeft = Math.max(8, Math.min(originLeft + moveEvent.clientX - startX, window.innerWidth - 88));
      const nextTop = Math.max(8, Math.min(originTop + moveEvent.clientY - startY, window.innerHeight - 88));
      state.panelLeft = nextLeft;
      state.panelTop = nextTop;
      state.panelWidth = drawer.offsetWidth;
      state.panelHeight = drawer.offsetHeight;
      drawer.style.left = `${nextLeft}px`;
      drawer.style.top = `${nextTop}px`;
    };

    const onUp = () => {
      state.panelWidth = drawer.offsetWidth;
      state.panelHeight = drawer.offsetHeight;
      drawer.removeEventListener("pointermove", onMove);
      drawer.removeEventListener("pointerup", onUp);
      drawer.removeEventListener("pointercancel", onUp);
    };

    drawer.addEventListener("pointermove", onMove);
    drawer.addEventListener("pointerup", onUp);
    drawer.addEventListener("pointercancel", onUp);
  });
}

function styles(): string {
  return `
    <style>
      :host { color-scheme: light; }
      * { box-sizing: border-box; }
      button, input { font: inherit; }
      .pet { position: fixed; right: 26px; bottom: 116px; z-index: 2147483600; width: 66px; min-height: 78px; border: 1px solid rgba(15, 118, 110, .22); background: rgba(255, 253, 248, .82); color: #134e4a; border-radius: 12px; box-shadow: 0 12px 30px rgba(15, 23, 42, .16); cursor: pointer; display: grid; place-items: center; gap: 3px; padding: 6px; backdrop-filter: blur(14px); }
      .pet-docked { opacity: .72; }
      .pet img { width: 46px; height: 58px; object-fit: contain; }
      .status-dot { position: absolute; right: 8px; bottom: 8px; width: 12px; height: 12px; border-radius: 999px; background: #94a3b8; border: 2px solid #fffdf8; box-shadow: 0 0 0 1px rgba(15, 23, 42, .12); }
      .pet-listening .status-dot { background: #22c55e; }
      .pet-listening { border-color: #14b8a6; }
      .drawer { position: fixed; z-index: 2147483599; min-width: 300px; min-height: 260px; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px); resize: both; background: rgba(255, 255, 255, .82); color: #1f2937; border: 1px solid rgba(148, 163, 184, .36); border-radius: 14px; box-shadow: 0 22px 60px rgba(15, 23, 42, .18); font: 14px/1.45 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; overflow: auto; backdrop-filter: blur(18px) saturate(1.1); }
      .drawer-head { position: sticky; top: 0; background: rgba(255, 255, 255, .72); backdrop-filter: blur(14px); display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 12px 14px; border-bottom: 1px solid rgba(226, 232, 240, .82); cursor: move; }
      .drawer-head strong { display: block; font-size: 16px; }
      .drawer-head span, .session-line span, .empty { color: #6b7280; font-size: 12px; }
      .icon-btn { width: 32px; height: 32px; border: 0; background: rgba(226, 232, 240, .82); border-radius: 8px; cursor: pointer; }
      .panel, .toolbar, .session-line, .filters, .tree { padding: 14px 16px; }
      .panel h2 { font-size: 18px; margin: 0 0 14px; }
      .notice { display: flex; gap: 8px; align-items: flex-start; padding: 10px; background: #f0ede6; border-radius: 8px; margin-bottom: 12px; }
      .title-input { width: 100%; height: 38px; border: 1px solid #d6d0c4; border-radius: 8px; padding: 0 10px; background: #fff; margin-bottom: 10px; }
      button { border: 1px solid #d6d0c4; background: #fff; color: #1f2937; border-radius: 8px; min-height: 32px; padding: 5px 10px; cursor: pointer; }
      button:disabled { opacity: .5; cursor: not-allowed; }
      .primary { background: #0f766e; color: #fff; border-color: #0f766e; }
      .toolbar, .filters { display: flex; flex-wrap: wrap; gap: 8px; padding-bottom: 8px; }
      .session-line { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 4px 10px; border-top: 1px solid rgba(226, 232, 240, .76); border-bottom: 1px solid rgba(226, 232, 240, .76); padding-top: 10px; padding-bottom: 10px; }
      .session-line span { grid-column: 2; }
      .filters button.active { background: #ccfbf1; border-color: #14b8a6; color: #115e59; }
      .mini-dimensions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 12px 16px 4px; }
      .mini-dimensions button { display: flex; justify-content: space-between; align-items: center; gap: 6px; min-width: 0; background: rgba(248, 250, 252, .78); border-color: rgba(203, 213, 225, .82); }
      .mini-dimensions button.active, .preview-head button.active { background: #dcfce7; border-color: #22c55e; color: #166534; }
      .mini-dimensions span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .mini-dimensions strong { font-size: 12px; color: #64748b; }
      .preview { padding: 10px 16px 16px; display: grid; gap: 8px; }
      .preview-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .preview-node { width: 100%; display: grid; gap: 4px; text-align: left; background: rgba(255, 255, 255, .76); border-color: rgba(203, 213, 225, .78); }
      .preview-node span { color: #0f766e; font-size: 11px; }
      .preview-node strong { font-size: 12px; line-height: 1.35; overflow-wrap: anywhere; }
      .dimension { padding: 10px 0 12px; border-bottom: 1px solid #ece7dc; }
      .dimension.muted { opacity: .36; }
      .dimension.deleted { border: 1px dashed #d6d3d1; border-radius: 8px; padding: 10px; margin-top: 12px; background: #f8fafc; }
      .dimension h3 { display: flex; justify-content: space-between; align-items: center; margin: 0 0 8px; font-size: 15px; }
      .dimension h3 span { color: #6b7280; font-weight: 500; }
      .node { background: #fff; border: 1px solid #e5e0d6; border-radius: 8px; padding: 10px; margin: 8px 0; }
      .node.needs-confirm { border-color: #f59e0b; }
      .node-main { display: grid; grid-template-columns: auto auto 1fr; gap: 6px; align-items: start; }
      .node-main button { width: 28px; min-height: 28px; padding: 0; }
      .node-main strong { display: block; font-size: 13px; line-height: 1.35; overflow-wrap: anywhere; }
      .node-main p { display: flex; gap: 5px; flex-wrap: wrap; margin: 6px 0 0; }
      .node-main p span { padding: 2px 6px; border-radius: 7px; background: #eef2f7; color: #475569; font-size: 11px; }
      .node-actions { margin-top: 8px; display: flex; gap: 6px; justify-content: flex-end; }
      .node-actions button { min-height: 26px; font-size: 12px; }
      .children { margin-left: 18px; border-left: 2px solid #e0f2f1; padding-left: 10px; }
      .history-mini { margin-top: 18px; display: grid; gap: 8px; }
      .history-mini button { text-align: left; display: flex; justify-content: space-between; gap: 8px; }
      .mindmap { padding: 16px; min-height: calc(100vh - 190px); background: radial-gradient(circle at 50% 12%, rgba(20, 184, 166, .08), transparent 30%); }
      .map-root { margin: 0 auto 18px; width: fit-content; max-width: 100%; border: 1px solid #0f766e; background: #ccfbf1; color: #134e4a; border-radius: 8px; padding: 10px 12px; font-weight: 700; text-align: center; overflow-wrap: anywhere; }
      .map-branches { display: grid; grid-template-columns: 1fr; gap: 10px; position: relative; }
      .map-branch { position: relative; border: 1px solid #e5e0d6; background: #fff; border-radius: 8px; padding: 10px; }
      .map-branch::before { content: ""; position: absolute; left: 50%; top: -11px; width: 1px; height: 10px; background: #99f6e4; }
      .map-branch.muted { opacity: .38; }
      .map-branch h3 { display: flex; justify-content: space-between; margin: 0 0 8px; font-size: 14px; color: #0f766e; }
      .map-nodes { display: grid; gap: 8px; }
      .map-node { display: grid; gap: 4px; width: 100%; text-align: left; border-color: #dbeafe; background: #f8fafc; }
      .map-node strong { font-size: 12px; line-height: 1.3; overflow-wrap: anywhere; }
      .map-node span { color: #64748b; font-size: 11px; }
    </style>
  `;
}
