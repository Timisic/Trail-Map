import { classifyDimension, classifyExplorationModule, classifyIntent } from "./classifier";
import { makeId, normalizeForHash, stableHash } from "./hash";
import type { AnswerContext, DeepSeekSource, LiteratureSession, MapGenerationResult, NormalizedTurn, ReadingTrailNode } from "./types";

export function generateReadingTrailMap(
  session: LiteratureSession,
  source: DeepSeekSource,
  turns: NormalizedTurn[]
): MapGenerationResult {
  const normalizedTurns = normalizeConversationRoles(turns);
  const userTurns = normalizedTurns.filter((turn) => turn.role === "user" && turn.text.trim());
  const partialShareQuestionWindow = isPartialShareQuestionWindow(session, source, userTurns);
  const nextNodes = session.nodes.map(cloneNode).filter((node) => shouldKeepExistingNode(node, source, userTurns, partialShareQuestionWindow));
  const addedNodeIds: string[] = [];
  const mergedNodeIds: string[] = [];
  const needsConfirmationNodeIds: string[] = [];

  for (let index = 0; index < normalizedTurns.length; index += 1) {
    const turn = normalizedTurns[index];
    if (turn.role !== "user" || !turn.text.trim()) continue;

    const answer = findNextAssistantTurn(normalizedTurns, index);
    const questionId = makeId("q", `${session.id}:${turn.source.messageHash}`);
    const matchingExisting = findMatchingQuestions(nextNodes, questionId, turn.text);

    if (matchingExisting.length > 0) {
      for (const existing of matchingExisting) {
        const alreadyBoundToTurn = existing.sourceRefs.some((ref) => ref.turnId === turn.id);
        mergeSourceRef(existing, source, turn);
        if (alreadyBoundToTurn || existing.id === questionId) refreshQuestionText(existing, turn);
        if (answer) mergeAnswerContext(existing, answer);
        existing.updatedAt = new Date().toISOString();
        mergedNodeIds.push(existing.id);
        if (existing.id !== questionId && !isSameQuestionText(existing.rawText, turn.text)) {
          existing.needsMergeConfirmation = true;
          existing.state = "需确认";
          needsConfirmationNodeIds.push(existing.id);
        }
      }
      continue;
    }

    const node = createQuestionNode(session.id, source, turn, answer);
    nextNodes.push(node);
    addedNodeIds.push(node.id);
  }

  return {
    nodes: partialShareQuestionWindow
      ? orderNodesByExistingSequence(session.nodes, nextNodes, userTurns)
      : orderNodesByCurrentUserTurns(nextNodes, userTurns),
    addedNodeIds,
    mergedNodeIds,
    needsConfirmationNodeIds
  };
}

function isPartialShareQuestionWindow(session: LiteratureSession, source: DeepSeekSource, userTurns: NormalizedTurn[]): boolean {
  if (!isSharePageSource(source) || userTurns.length === 0) return false;
  const existingQuestions = session.nodes.filter((node) => isCurrentConversationQuestion(node, source));
  if (existingQuestions.length === 0) return false;
  const hasMissingExisting = existingQuestions.some((node) => !userTurns.some((turn) => nodeMatchesTurn(node, turn)));
  const hasIncomingNew = userTurns.some((turn) => !existingQuestions.some((node) => nodeMatchesTurn(node, turn)));
  return hasMissingExisting || (hasIncomingNew && existingQuestions.length >= userTurns.length);
}

function isCurrentConversationQuestion(node: ReadingTrailNode, source: DeepSeekSource): boolean {
  if (node.type !== "question" || node.deleted) return false;
  return node.sourceRefs.some((ref) => ref.sourceId === source.id || ref.locator.conversationId === source.conversationId);
}

function orderNodesByExistingSequence(previousNodes: ReadingTrailNode[], nodes: ReadingTrailNode[], userTurns: NormalizedTurn[]): ReadingTrailNode[] {
  const currentWindowNodes = currentWindowQuestionNodes(nodes, userTurns);
  const hasOverlap = currentWindowNodes.some((currentNode) => previousNodes.some((previousNode) => previousNode.id === currentNode.id));
  const ordered = previousNodes.map((previousNode) => nodes.find((node) => node.id === previousNode.id)).filter((node): node is ReadingTrailNode => Boolean(node));
  let cursor = hasOverlap ? 0 : ordered.length;

  for (const currentNode of currentWindowNodes) {
    const existingIndex = ordered.findIndex((node) => node.id === currentNode.id);
    if (existingIndex >= 0) {
      cursor = existingIndex + 1;
      continue;
    }
    ordered.splice(cursor, 0, currentNode);
    cursor += 1;
  }

  const orderedIds = new Set(ordered.map((node) => node.id));
  return [...ordered, ...nodes.filter((node) => !orderedIds.has(node.id))];
}

function orderNodesByCurrentUserTurns(nodes: ReadingTrailNode[], userTurns: NormalizedTurn[]): ReadingTrailNode[] {
  if (userTurns.length === 0) return nodes;
  const remaining = [...nodes];
  const ordered: ReadingTrailNode[] = [];

  for (const turn of userTurns) {
    for (let index = 0; index < remaining.length; ) {
      const node = remaining[index];
      if (nodeMatchesTurn(node, turn)) {
        ordered.push(node);
        remaining.splice(index, 1);
        continue;
      }
      index += 1;
    }
  }

  return [...ordered, ...remaining];
}

function currentWindowQuestionNodes(nodes: ReadingTrailNode[], userTurns: NormalizedTurn[]): ReadingTrailNode[] {
  const remaining = [...nodes];
  const ordered: ReadingTrailNode[] = [];
  for (const turn of userTurns) {
    const index = remaining.findIndex((node) => nodeMatchesTurn(node, turn));
    if (index < 0) continue;
    ordered.push(remaining[index]);
    remaining.splice(index, 1);
  }
  return ordered;
}

function nodeMatchesTurn(node: ReadingTrailNode, turn: NormalizedTurn): boolean {
  if (node.type !== "question" || node.deleted) return false;
  if (node.sourceRefs.some((ref) => ref.turnId === turn.id)) return true;
  return isSameQuestionText(node.rawText, turn.text) || isSimilarQuestion(node.rawText, turn.text);
}

function refreshQuestionText(node: ReadingTrailNode, turn: NormalizedTurn): void {
  if (isSameQuestionText(node.rawText, turn.text)) return;
  if (!node.sourceRefs.some((ref) => ref.turnId === turn.id)) return;
  node.rawText = turn.text;
  if (!node.userEditedFields.includes("title")) node.title = refineTitle(turn.text);
  if (!node.userEditedFields.includes("refinedText")) node.refinedText = refineText(turn.text);
}

function shouldKeepExistingNode(node: ReadingTrailNode, source: DeepSeekSource, userTurns: NormalizedTurn[], keepCurrentConversationQuestions = false): boolean {
  const currentRefs = node.sourceRefs.filter((ref) => ref.sourceId === source.id || ref.locator.conversationId === source.conversationId);
  const userTurnIds = new Set(userTurns.map((turn) => turn.id));
  if (node.sourceRefs.some((ref) => userTurnIds.has(ref.turnId))) return true;
  const userTexts = new Set(userTurns.map((turn) => normalizeForHash(turn.text)));
  const matchesVisibleUserQuestion = userTexts.has(normalizeForHash(node.rawText)) || userTurns.some((turn) => isSimilarQuestion(node.rawText, turn.text));
  if (matchesVisibleUserQuestion) return true;
  if (keepCurrentConversationQuestions && currentRefs.length > 0 && node.type === "question" && !node.deleted) return isLikelyOriginalQuestionNodeText(node.rawText);
  if (currentRefs.length === 0 && !isSharePageSource(source)) return true;
  return false;
}

function isLikelyOriginalQuestionNodeText(text: string): boolean {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length < 4 || compact.length > 1200) return false;
  if (/[？?]/.test(compact)) return true;
  if (/^(总结|翻译|解释|分析|比较|列出|分条目|帮我|请|什么是|为什么|如何|怎么|为了|给我|简要|概括|提炼|改写|将上述)/.test(compact)) return true;
  return /(?:请|帮我|给我|将上述|总结|翻译|解释|比较|列出|概括|提炼|改写).{0,80}$/.test(compact);
}

function isSharePageSource(source: DeepSeekSource): boolean {
  return Boolean(source.url && /\/share\//i.test(source.url));
}

function normalizeConversationRoles(turns: NormalizedTurn[]): NormalizedTurn[] {
  if (turns.some((turn) => turn.role === "user")) return turns;
  return turns.map((turn, index) => {
    return { ...turn, role: index % 2 === 0 ? "user" : "assistant" };
  });
}

function createQuestionNode(
  sessionId: string,
  source: DeepSeekSource,
  question: NormalizedTurn,
  answer?: NormalizedTurn
): ReadingTrailNode {
  const now = new Date().toISOString();
  const dimension = classifyDimension(question.text);
  const intent = classifyIntent(question.text);
  const explorationModule = classifyExplorationModule(question.text);
  const id = makeId("q", `${sessionId}:${question.source.messageHash}`);

  return {
    id,
    type: "question",
    dimension,
    explorationModule,
    intent,
    state: answer ? "已完成" : "分析中",
    title: refineTitle(question.text),
    rawText: question.text,
    refinedText: refineText(question.text),
    sourceRefs: [toSourceRef(source, question)],
    answerContexts: answer ? [toAnswerContext(answer)] : [],
    children: [],
    starred: false,
    annotation: "",
    deleted: false,
    userEditedFields: [],
    createdAt: now,
    updatedAt: now
  };
}

function mergeAnswerContext(question: ReadingTrailNode, answer: NormalizedTurn): void {
  const current = question.answerContexts ?? [];
  if (!current.some((item) => item.turnId === answer.id)) {
    question.answerContexts = [...current, toAnswerContext(answer)];
  }
  question.state = "已完成";
}

function toAnswerContext(answer: NormalizedTurn): AnswerContext {
  return {
    turnId: answer.id,
    text: answer.text,
    markdown: answer.markdown
  };
}

function mergeSourceRef(node: ReadingTrailNode, source: DeepSeekSource, turn: NormalizedTurn): void {
  const nextRef = toSourceRef(source, turn);
  const hasSameConversationSnapshot = node.sourceRefs.some((ref) => isSameConversationSnapshot(ref, turn));
  if (hasSameConversationSnapshot) {
    node.sourceRefs = [...node.sourceRefs.filter((ref) => !isSameConversationSnapshot(ref, turn)), nextRef];
    return;
  }
  if (node.sourceRefs.some((ref) => ref.turnId === turn.id)) return;
  node.sourceRefs.push(nextRef);
}

function isSameConversationSnapshot(ref: ReadingTrailNode["sourceRefs"][number], turn: NormalizedTurn): boolean {
  return ref.locator.conversationId === turn.source.conversationId && typeof ref.rawSnapshot === "string" && isSameQuestionText(ref.rawSnapshot, turn.text);
}

function findNextAssistantTurn(turns: NormalizedTurn[], questionIndex: number): NormalizedTurn | undefined {
  return turns.slice(questionIndex + 1).find((turn) => turn.role === "assistant" && turn.text.trim());
}

function findMatchingQuestions(nodes: ReadingTrailNode[], questionId: string, text: string): ReadingTrailNode[] {
  const exact = nodes.filter((node) => node.type === "question" && node.id === questionId);
  const similar = nodes.filter((node) => node.type === "question" && node.id !== questionId && isSimilarQuestion(node.rawText, text));
  return [...exact, ...similar];
}

function isSimilarQuestion(left: string, right: string): boolean {
  const normalized = normalizeForHash(right);
  const other = normalizeForHash(left);
  return other === normalized || similarity(other, normalized) > 0.68;
}

function isSameQuestionText(left: string, right: string): boolean {
  return normalizeForHash(left) === normalizeForHash(right);
}

function similarity(a: string, b: string): number {
  return Math.max(jaccard(tokens(a), tokens(b)), jaccard(characterGrams(a), characterGrams(b)));
}

function tokens(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

function characterGrams(value: string): string[] {
  const compact = value.replace(/\s+/g, "");
  if (compact.length <= 2) return [compact];
  return Array.from({ length: compact.length - 1 }, (_, index) => compact.slice(index, index + 2));
}

function jaccard(aValues: string[], bValues: string[]): number {
  const left = new Set(aValues);
  const right = new Set(bValues);
  const intersection = [...left].filter((item) => right.has(item)).length;
  const union = new Set([...left, ...right]).size;
  return union === 0 ? 0 : intersection / union;
}

function toSourceRef(source: DeepSeekSource, turn: NormalizedTurn) {
  return {
    sourceId: source.id,
    turnId: turn.id,
    locator: turn.source,
    rawSnapshot: turn.text
  };
}

function refineTitle(text: string): string {
  const firstLine = text.split(/\r?\n/).find(Boolean) ?? text;
  return firstLine.replace(/^#+\s*/, "").replace(/\s+/g, " ").trim().slice(0, 80);
}

function refineText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function cloneNode(node: ReadingTrailNode): ReadingTrailNode {
  return {
    ...node,
    sourceRefs: node.sourceRefs.map((ref) => ({ ...ref, locator: { ...ref.locator }, textAnchor: ref.textAnchor ? { ...ref.textAnchor } : undefined })),
    answerContexts: node.answerContexts?.map((item) => ({ ...item })),
    children: node.children.map(cloneNode)
  };
}

export function createEmptySession(title: string): LiteratureSession {
  const now = new Date().toISOString();
  return {
    id: `session_${stableHash(`${title}:${now}`)}`,
    title: title.trim() || "未命名文献",
    note: "",
    starred: false,
    sources: [],
    nodes: [],
    displayMode: "refined",
    privacyAccepted: true,
    createdAt: now,
    updatedAt: now
  };
}

export function createSource(kind: DeepSeekSource["kind"], title: string, url: string, conversationId: string): DeepSeekSource {
  const now = new Date().toISOString();
  return {
    id: `source_${stableHash(`${kind}:${conversationId}:${now}`)}`,
    kind,
    title: title.trim() || "DeepSeek 来源",
    url,
    conversationId,
    createdAt: now,
    updatedAt: now,
    status: kind === "current-page" ? "active" : "imported"
  };
}
