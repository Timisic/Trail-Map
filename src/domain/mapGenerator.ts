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
  const nextNodes = session.nodes.map(cloneNode).filter((node) => shouldKeepExistingNode(node, source, userTurns));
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

  return { nodes: nextNodes, addedNodeIds, mergedNodeIds, needsConfirmationNodeIds };
}

function refreshQuestionText(node: ReadingTrailNode, turn: NormalizedTurn): void {
  if (isSameQuestionText(node.rawText, turn.text)) return;
  if (!node.sourceRefs.some((ref) => ref.turnId === turn.id)) return;
  node.rawText = turn.text;
  if (!node.userEditedFields.includes("title")) node.title = refineTitle(turn.text);
  if (!node.userEditedFields.includes("refinedText")) node.refinedText = refineText(turn.text);
}

function shouldKeepExistingNode(node: ReadingTrailNode, source: DeepSeekSource, userTurns: NormalizedTurn[]): boolean {
  const currentRefs = node.sourceRefs.filter((ref) => ref.sourceId === source.id || ref.locator.conversationId === source.conversationId);
  const userTurnIds = new Set(userTurns.map((turn) => turn.id));
  if (node.sourceRefs.some((ref) => userTurnIds.has(ref.turnId))) return true;
  const userTexts = new Set(userTurns.map((turn) => normalizeForHash(turn.text)));
  const matchesVisibleUserQuestion = userTexts.has(normalizeForHash(node.rawText)) || userTurns.some((turn) => isSimilarQuestion(node.rawText, turn.text));
  if (matchesVisibleUserQuestion) return true;
  if (currentRefs.length === 0 && !isSharePageSource(source)) return true;
  return false;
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
  if (node.sourceRefs.some((ref) => ref.turnId === turn.id)) return;
  node.sourceRefs.push(toSourceRef(source, turn));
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
