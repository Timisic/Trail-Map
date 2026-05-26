import { extractDeepSeekTurns, getDeepSeekConversationId, jumpToLocator, sourceMatchesCurrentConversation, type SourceJumpScrollBehavior } from "../deepseek/adapter";
import { loadDeepSeekHistory } from "../deepseek/historyLoader";
import { CONTENT_DIMENSIONS, type LiteratureSession, type NormalizedTurn, type ReadingTrailNode } from "../domain/types";
import { applyModelMapResponse } from "../domain/modelApplier";
import { stableHash } from "../domain/hash";
import { createEmptySession, createSource, generateReadingTrailMap } from "../domain/mapGenerator";
import { bindSourceToSession, jumpQuoteForSourceRef, rankSourceRefs } from "../domain/sourceBinding";
import { exportSessionMarkdown } from "../export/markdown";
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
  lastMessage: string;
  importing: boolean;
  panelLeft?: number;
  panelTop?: number;
  panelWidth?: number;
  panelHeight?: number;
  lastImportFingerprint?: string;
  lastModelFingerprint?: string;
}

const state: ContentState = {
  open: false,
  sessions: [],
  titleDraft: "",
  noticeAccepted: false,
  listening: false,
  selectedDimension: "全部",
  lastMessage: "未绑定",
  importing: false
};

void bootstrap();

chrome.runtime.onMessage.addListener((message: { type?: string; payload?: { selector?: string; textQuote?: string; textAnchor?: ReadingTrailNode["sourceRefs"][number]["textAnchor"]; scrollBehavior?: SourceJumpScrollBehavior; messageIndex?: number } }, _sender, sendResponse) => {
  if (message?.type !== "TREE_MVP_JUMP_TO_LOCATOR") return false;
  void jumpToIncomingLocator(message.payload)
    .then((ok) => {
      setStatusMessage(ok ? "已回跳到来源消息" : "未找到来源位置，可尝试先深度导入历史");
      sendResponse({ ok });
    })
    .catch((error: unknown) => {
      const detail = error instanceof Error ? error.message : "unknown jump error";
      setStatusMessage(`回跳失败：${detail}`);
      sendResponse({ ok: false, error: detail });
    });
  return true;
});

async function bootstrap(): Promise<void> {
  if (document.getElementById(ROOT_ID)) return;
  state.sessions = await repo.listSessions();
  state.activeSessionId = inferActiveSession(state.sessions);
  state.listening = Boolean(state.activeSessionId);
  if (state.activeSessionId) state.lastMessage = "已恢复已导入来源";
  render();
  if (!state.activeSessionId) {
    scheduleSessionRecovery();
  }
  window.setInterval(() => {
    if (state.listening && state.activeSessionId) {
      void importCurrentPage(false, { model: false });
    }
  }, 8000);
}

function scheduleSessionRecovery(attempt = 1): void {
  if (attempt > 10 || state.activeSessionId) return;
  window.setTimeout(() => {
    void recoverActiveSession(attempt);
  }, attempt * 500);
}

async function recoverActiveSession(attempt: number): Promise<void> {
  state.sessions = await repo.listSessions();
  const recoveredId = inferActiveSession(state.sessions);
  if (recoveredId) {
    state.activeSessionId = recoveredId;
    state.listening = true;
    state.lastMessage = "已恢复已导入来源";
    render();
    return;
  }
  scheduleSessionRecovery(attempt + 1);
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
    <button class="pet pet-${state.listening ? "listening" : "idle"} ${state.open ? "pet-docked" : ""}" data-action="toggle-drawer" title="Reading Trail Map" aria-label="Reading Trail Map">
      <img src="${catUrl}" alt="Reading Trail Map cat" />
      <span class="status-dot" aria-hidden="true"></span>
    </button>
  `;
}

function drawerTemplate(): string {
  const session = getActiveSession();
  const style = panelStyle();
  return `
    <aside class="drawer" style="${style}" aria-label="Reading Trail Map floating controls">
      <header class="drawer-head" data-drag-handle>
        <div>
          <strong>Reading Trail Map</strong>
          <span data-status-line>${escapeHtml(state.lastMessage)}</span>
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
      <button data-action="deep-import-current" title="自动向上加载 DeepSeek 历史并导入">深度导入历史</button>
      <button data-action="model-import-current" title="仅点击时调用 DeepSeek API 分类问题并精简标题">AI 分类/精简</button>
      <button data-action="open-options">打开导图</button>
      <button data-action="repair-session">修复结构</button>
      <button data-action="toggle-listening">${state.listening ? "暂停" : "继续监听"}</button>
      <button data-action="export-md">导出 Markdown</button>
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
          ? "<p class='empty'>导入当前页后，在 Reading Trail Map 页面查看横向导图。</p>"
          : items.map((node) => compactNodeTemplate(node)).join("")
      }
    </section>
  `;
}

function compactNodeTemplate(node: ReadingTrailNode): string {
  const text = node.refinedText || node.title || node.rawText;
  return `
    <button class="preview-node" data-action="node-jump" data-node-id="${node.id}" title="回跳来源">
      <span>${escapeHtml(node.dimension)} · ${escapeHtml(node.intent)}</span>
      <strong>${escapeHtml(text)}</strong>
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
      void bindHistorySessionToCurrentPage(element.dataset.sessionId);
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
    await importCurrentPage(true, { model: false });
  } else if (action === "deep-import-current") {
    await importCurrentPage(true, { deep: true, model: false });
  } else if (action === "model-import-current") {
    await importCurrentPage(true, { model: true });
  } else if (action === "toggle-listening") {
    state.listening = !state.listening;
    state.lastMessage = state.listening ? "已继续监听" : "已暂停";
  } else if (action === "toggle-session-star") {
    await updateSession((session) => ({ ...session, starred: !session.starred }));
  } else if (action === "repair-session") {
    await repairActiveSession();
  } else if (action === "export-md") {
    downloadText(`${getActiveSession()?.title ?? "tree"}.md`, exportSessionMarkdown(getActiveSessionOrThrow()));
  } else if (action === "open-options") {
    chrome.runtime.sendMessage({ type: "OPEN_OPTIONS", payload: { sessionId: state.activeSessionId } });
  } else if (action.startsWith("node-")) {
    const shouldRender = await handleNodeAction(action, target.dataset.nodeId ?? "");
    if (!shouldRender) return;
  }
  render();
}

async function repairActiveSession(): Promise<void> {
  if (!state.activeSessionId) return;
  const result = await repo.repairSession(state.activeSessionId);
  state.sessions = await repo.listSessions();
  state.lastMessage = result?.report.changed
    ? `已修复：提升 ${result.report.promotedCrossDimensionChildren} 个跨维度节点，缩短 ${result.report.shortenedTitles} 个标题`
    : "结构无需修复";
}

async function bindHistorySessionToCurrentPage(sessionId?: string): Promise<void> {
  if (!sessionId) return;
  const session = state.sessions.find((item) => item.id === sessionId);
  if (!session) return;
  const source = currentSourceForSession(session, getDeepSeekConversationId());
  await repo.upsertSession(bindSourceToSession(session, source, sourceMatchesCurrentConversation));
  state.sessions = await repo.listSessions();
  state.activeSessionId = sessionId;
  state.listening = true;
  state.lastMessage = "已绑定当前页";
  render();
}

async function createAndBindSession(): Promise<void> {
  const session = createEmptySession(state.titleDraft);
  state.activeSessionId = session.id;
  state.listening = true;
  state.lastMessage = "已创建文献会话";
  await repo.upsertSession(session);
  state.sessions = await repo.listSessions();
  await importCurrentPage(true, { model: false });
}

async function importCurrentPage(showMessage: boolean, options: { deep?: boolean; model?: boolean } = {}): Promise<void> {
  if (state.importing) return;
  const session = getActiveSession();
  if (!session) return;
  state.importing = true;
  if (showMessage) {
    state.lastMessage = options.deep ? "深度导入中：正在向上加载历史..." : options.model ? "AI 分类/精简中..." : "本地导入中...";
    render();
  }
  try {
    const conversationId = getDeepSeekConversationId();
    const source = currentSourceForSession(session, conversationId);
    const turns = options.deep
      ? (
          await loadDeepSeekHistory(document, window.location.href, {
            onProgress(progress) {
              setStatusMessage(`深度导入中：第 ${progress.round} 轮，已发现 ${progress.turnCount} 条消息`);
            }
          })
        ).turns
      : extractDeepSeekTurns(document, window.location.href);
    const fingerprint = conversationFingerprint(session.id, turns);
    const modelFingerprint = questionFingerprint(session.id, turns);
    if (!showMessage && !options.deep && !options.model && state.lastImportFingerprint === fingerprint) {
      return;
    }
    const result = generateReadingTrailMap(session, source, turns);
    const shouldRequestModel = Boolean(options.model && state.lastModelFingerprint !== modelFingerprint);
    const modelResponse = shouldRequestModel
      ? await requestModelMap(session.title, turns)
      : {
          nodes: [],
          usedModel: false,
          error: options.model && state.lastModelFingerprint === modelFingerprint ? "问题未变化，已跳过重复 AI 请求" : undefined
        };
    const nodes = modelResponse.usedModel ? applyModelMapResponse(result.nodes, modelResponse, source, turns) : result.nodes;
    const nextSession = {
      ...session,
      title: shouldAdoptCurrentTitle(session, turns.length) ? cleanDeepSeekTitle(document.title) : session.title,
      sources: bindSourceToSession(session, source, sourceMatchesCurrentConversation).sources,
      nodes,
      updatedAt: new Date().toISOString()
    };
    await repo.upsertSession(nextSession);
    state.sessions = await repo.listSessions();
    state.lastImportFingerprint = fingerprint;
    if (modelResponse.usedModel) state.lastModelFingerprint = modelFingerprint;
    state.lastMessage = showMessage
      ? importStatusMessage(modelResponse, turns.length, result.addedNodeIds.length, result.mergedNodeIds.length, options.deep, options.model)
      : state.lastMessage;
  } finally {
    state.importing = false;
  }
}

function currentSourceForSession(session: LiteratureSession, conversationId: string): LiteratureSession["sources"][number] {
  const existing = session.sources.find((item) => sourceMatchesCurrentConversation(item));
  if (!existing) return createSource("current-page", document.title || "DeepSeek 当前页", window.location.href, conversationId);
  return {
    ...existing,
    kind: "current-page",
    title: document.title || existing.title,
    url: window.location.href,
    conversationId,
    status: "active",
    updatedAt: new Date().toISOString()
  };
}

function importStatusMessage(
  modelResponse: Awaited<ReturnType<typeof requestModelMap>>,
  turnCount: number,
  addedNodeCount: number,
  refreshedNodeCount: number,
  deep = false,
  modelRequested = false
): string {
  const prefix = deep ? "深度导入完成" : "本地规则已生成";
  if (modelResponse.usedModel) {
    return `${deep ? "深度导入完成，" : ""}AI 已分类/精简：${turnCount} 条消息，更新 ${modelResponse.nodes.length} 个问题${usageSuffix(modelResponse.usage)}`;
  }
  const suffix = modelResponse.error ? `（${modelResponse.error}）` : "";
  if (modelRequested) return `本地规则已生成：${turnCount} 条消息，新增 ${addedNodeCount} 个节点，刷新 ${refreshedNodeCount} 个来源；AI 未使用${suffix}`;
  return `${prefix}：${turnCount} 条消息，新增 ${addedNodeCount} 个节点，刷新 ${refreshedNodeCount} 个来源${suffix}`;
}

function usageSuffix(usage: Awaited<ReturnType<typeof requestModelMap>>["usage"]): string {
  if (!usage) return "";
  const parts = [
    usage.promptCacheHitTokens !== undefined ? `缓存命中 ${usage.promptCacheHitTokens}` : undefined,
    usage.promptCacheMissTokens !== undefined ? `缓存未命中 ${usage.promptCacheMissTokens}` : undefined,
    usage.completionTokens !== undefined ? `输出 ${usage.completionTokens}` : undefined
  ].filter(Boolean);
  return parts.length > 0 ? `（${parts.join("，")} tokens）` : "";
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
      type: "CLASSIFY_QUESTIONS_WITH_MODEL",
      payload: { sessionTitle, questions: modelQuestionsFromTurns(turns) }
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown error";
    return { nodes: [], usedModel: false, error: `Model bridge unavailable: ${detail}` };
  }
}

function conversationFingerprint(sessionId: string, turns: ReturnType<typeof extractDeepSeekTurns>): string {
  return stableHash(`${sessionId}:${turns.map((turn) => `${turn.id}:${turn.role}:${turn.text}`).join("\n---\n")}`);
}

function questionFingerprint(sessionId: string, turns: ReturnType<typeof extractDeepSeekTurns>): string {
  return stableHash(`${sessionId}:${modelQuestionsFromTurns(turns).map((question) => `${question.id}:${question.text}`).join("\n---\n")}`);
}

function modelQuestionsFromTurns(turns: NormalizedTurn[]) {
  const questionTurns = turns.some((turn) => turn.role === "user") ? turns.filter((turn) => turn.role === "user") : turns.filter((_, index) => index % 2 === 0);
  return questionTurns.filter((turn) => turn.text.trim()).map((turn) => ({ id: turn.id, text: turn.text }));
}

async function handleNodeAction(action: string, nodeId: string): Promise<boolean> {
  const session = getActiveSessionOrThrow();
  if (action === "node-jump") {
    const node = findNode(session.nodes, nodeId);
    const refs = node ? rankSourceRefs(node.sourceRefs, locatorMatchesCurrentConversation) : [];
    ensurePageLocatorsIndexed();
    const ok = await jumpToAnyRef(refs, node);
    setStatusMessage(ok ? "已回跳到来源问题" : "未找到来源位置，请先深度导入历史后再试");
    return false;
  }
  return true;
}

async function jumpToAnyRef(refs: ReadingTrailNode["sourceRefs"][number][], node?: ReadingTrailNode): Promise<boolean> {
  for (const ref of refs) {
    if (await jumpToRef(ref, node)) return true;
  }
  return false;
}

async function jumpToRef(ref: ReadingTrailNode["sourceRefs"][number], node?: ReadingTrailNode): Promise<boolean> {
  const quote = jumpQuoteForSourceRef(ref, node ? fallbackQuoteForNode(node) : "").slice(0, 140);
  return jumpToIncomingLocator({
    selector: ref.locator.selector,
    textQuote: quote,
    textAnchor: ref.textAnchor,
    scrollBehavior: "if-needed",
    messageIndex: ref.locator.messageIndex
  });
}

async function jumpToIncomingLocator(payload?: {
  selector?: string;
  textQuote?: string;
  textAnchor?: ReadingTrailNode["sourceRefs"][number]["textAnchor"];
  scrollBehavior?: SourceJumpScrollBehavior;
  messageIndex?: number;
}): Promise<boolean> {
  ensurePageLocatorsIndexed();
  const direct = jumpToLocator(payload?.selector, payload?.textQuote, payload?.textAnchor, payload?.scrollBehavior, payload?.messageIndex);
  if (direct) return true;
  setStatusMessage("目标历史未加载；请点击“深度导入历史”后再回跳");
  return false;
}

function locatorMatchesCurrentConversation(locator: ReadingTrailNode["sourceRefs"][number]["locator"]): boolean {
  return sourceMatchesCurrentConversation({ conversationId: locator.conversationId, url: locator.url });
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
  return sessions.find((session) => session.sources.some((source) => sourceMatchesCurrentConversation(source)))?.id;
}

function setStatusMessage(message: string): void {
  state.lastMessage = message;
  const host = document.getElementById(ROOT_ID);
  const statusLine = host?.shadowRoot?.querySelector<HTMLElement>("[data-status-line]");
  if (statusLine) {
    statusLine.textContent = message;
  }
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
  return nodes.filter((node) => !node.deleted && node.type === "question").length;
}

function countDimensionNodes(nodes: ReadingTrailNode[], dimension: string): number {
  return nodes.filter((node) => !node.deleted && node.type === "question" && node.dimension === dimension).length;
}

function flattenNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  return nodes.filter((node) => node.type === "question");
}

function fallbackQuoteForNode(node: ReadingTrailNode): string {
  return node.rawText.replace(/\s+/g, " ").trim();
}

function ensurePageLocatorsIndexed(): void {
  extractDeepSeekTurns(document, window.location.href);
}

function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  downloadBlob(filename, blob);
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
      .panel, .toolbar, .session-line { padding: 14px 16px; }
      .panel h2 { font-size: 18px; margin: 0 0 14px; }
      .notice { display: flex; gap: 8px; align-items: flex-start; padding: 10px; background: #f0ede6; border-radius: 8px; margin-bottom: 12px; }
      .title-input { width: 100%; height: 38px; border: 1px solid #d6d0c4; border-radius: 8px; padding: 0 10px; background: #fff; margin-bottom: 10px; }
      button { border: 1px solid #d6d0c4; background: #fff; color: #1f2937; border-radius: 8px; min-height: 32px; padding: 5px 10px; cursor: pointer; }
      button:disabled { opacity: .5; cursor: not-allowed; }
      .primary { background: #0f766e; color: #fff; border-color: #0f766e; }
      .toolbar { display: flex; flex-wrap: wrap; gap: 8px; padding-bottom: 8px; }
      .session-line { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 4px 10px; border-top: 1px solid rgba(226, 232, 240, .76); border-bottom: 1px solid rgba(226, 232, 240, .76); padding-top: 10px; padding-bottom: 10px; }
      .session-line span { grid-column: 2; }
      .mini-dimensions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 12px 16px 4px; }
      .mini-dimensions button { display: flex; justify-content: space-between; align-items: center; gap: 6px; min-width: 0; background: rgba(248, 250, 252, .78); border-color: rgba(203, 213, 225, .82); }
      .mini-dimensions button.active, .preview-head button.active { background: #dcfce7; border-color: #22c55e; color: #166534; }
      .mini-dimensions span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .mini-dimensions strong { font-size: 12px; color: #64748b; }
      .preview { padding: 10px 16px 16px; display: grid; gap: 8px; }
      .preview-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .preview-node { width: 100%; display: grid; gap: 4px; text-align: left; background: rgba(255, 255, 255, .76); border-color: rgba(203, 213, 225, .78); }
      .preview-node span { color: #0f766e; font-size: 12px; }
      .preview-node strong { font-size: 13px; line-height: 1.35; overflow-wrap: anywhere; }
      .history-mini { margin-top: 18px; display: grid; gap: 8px; }
      .history-mini button { text-align: left; display: flex; justify-content: space-between; gap: 8px; }
    </style>
  `;
}
