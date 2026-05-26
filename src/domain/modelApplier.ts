import { makeId } from "./hash";
import { createTextAnchor } from "./textAnchor";
import type { ModelKeyPoint, ModelMapResponse } from "../model/contracts";
import type { DeepSeekSource, NodeSourceRef, NormalizedTurn, ReadingTrailNode } from "./types";

export function applyModelMapResponse(
  nodes: ReadingTrailNode[],
  response: ModelMapResponse,
  source: DeepSeekSource,
  turns: NormalizedTurn[]
): ReadingTrailNode[] {
  if (!response.usedModel || response.nodes.length === 0) return nodes;
  const turnsById = new Map(turns.map((turn) => [turn.id, turn]));
  const modelNodesByQuestion = new Map<string, ModelMapResponse["nodes"]>();
  for (const modelNode of response.nodes) {
    const current = modelNodesByQuestion.get(modelNode.questionTurnId) ?? [];
    current.push(modelNode);
    modelNodesByQuestion.set(modelNode.questionTurnId, current);
  }

  const modeledNodes = nodes.flatMap((node) => {
    if (node.type !== "question") return node;
    const questionTurnId = node.sourceRefs[0]?.turnId;
    const modelNodes = questionTurnId ? modelNodesByQuestion.get(questionTurnId) : undefined;
    if (!modelNodes?.length) return node;
    const questionTurn = questionTurnId ? turnsById.get(questionTurnId) : undefined;
    const answerTurn = questionTurn ? findNextAssistantTurn(turns, questionTurn.source.messageIndex) : undefined;

    return modelNodes.map((modelNode, index) => applyModelNode(node, modelNode, index, source, answerTurn ?? questionTurn));
  });
  return dedupeTopLevelNodes(modeledNodes);
}

function applyModelNode(
  node: ReadingTrailNode,
  modelNode: ModelMapResponse["nodes"][number],
  index: number,
  source: DeepSeekSource,
  turn?: NormalizedTurn
): ReadingTrailNode {
  const now = new Date().toISOString();
  const modeledId = index === 0 ? node.id : makeId("model_q", `${node.id}:${index}:${modelNode.dimension}:${modelNode.refinedQuestion}`);
  const modeled: ReadingTrailNode = {
    ...node,
    id: modeledId,
    dimension: node.userEditedFields.includes("dimension") ? node.dimension : modelNode.dimension,
    intent: node.userEditedFields.includes("intent") ? node.intent : modelNode.intent,
    refinedText: node.userEditedFields.includes("refinedText") ? node.refinedText : modelNode.refinedQuestion || node.refinedText,
    title: node.userEditedFields.includes("title") ? node.title : modelNode.refinedQuestion || node.title,
    rawText: modelNode.refinedQuestion || node.refinedText || node.title,
    sourceRefs: turn ? [toSourceRef(source, turn, modelNode.sourceQuote, modelNode.refinedQuestion)] : node.sourceRefs,
    children: [],
    state: "已完成",
    updatedAt: now
  };
  return {
    ...modeled,
    children: modelNode.keyPoints.length > 0 ? modelNode.keyPoints.slice(0, 5).map((point, childIndex) => createModelChild(modeled, point, childIndex, source, turn)) : node.children
  };
}

function createModelChild(parent: ReadingTrailNode, point: ModelKeyPoint, index: number, source: DeepSeekSource, turn?: NormalizedTurn): ReadingTrailNode {
  const now = new Date().toISOString();
  const fallbackRef = parent.sourceRefs[0];
  return {
    id: makeId("model_a", `${parent.id}:${index}:${point.text}`),
    type: "answer-key-point",
    parentId: parent.id,
    dimension: parent.dimension,
    intent: parent.intent,
    state: "已完成",
    title: point.text,
    rawText: point.text,
    refinedText: point.text,
    sourceRefs: [
      turn
        ? {
            ...toSourceRef(source, turn, point.sourceQuote, point.text)
          }
        : fallbackRef
    ],
    children: [],
    starred: false,
    annotation: "",
    deleted: false,
    userEditedFields: [],
    createdAt: now,
    updatedAt: now
  };
}

function toSourceRef(source: DeepSeekSource, turn: NormalizedTurn, preferred?: string, fallback?: string): NodeSourceRef {
  const textAnchor = createTextAnchor(turn.text, preferred, fallback);
  return {
    sourceId: source.id,
    turnId: turn.id,
    locator: turn.source,
    rawSnapshot: textAnchor?.exact,
    textAnchor
  };
}

function findNextAssistantTurn(turns: NormalizedTurn[], questionIndex: number): NormalizedTurn | undefined {
  return turns.slice(questionIndex + 1).find((turn) => turn.role === "assistant" && turn.text.trim());
}

function dedupeTopLevelNodes(nodes: ReadingTrailNode[]): ReadingTrailNode[] {
  const byKey = new Map<string, ReadingTrailNode>();
  for (const node of nodes) {
    const key = nodeSemanticKey(node);
    const existing = byKey.get(key);
    if (!existing || sourcePrecisionScore(node) >= sourcePrecisionScore(existing)) {
      byKey.set(key, node);
    }
  }
  return [...byKey.values()];
}

function nodeSemanticKey(node: ReadingTrailNode): string {
  const ref = node.sourceRefs[0];
  return [
    node.type,
    node.dimension,
    node.intent,
    normalizeText(node.refinedText || node.title || node.rawText),
    ref?.turnId ?? "",
    ref?.locator.conversationId ?? ""
  ].join("|");
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 160);
}

function sourcePrecisionScore(node: ReadingTrailNode): number {
  const length = node.sourceRefs[0]?.rawSnapshot?.length ?? 0;
  if (length >= 8 && length <= 140) return 3;
  if (length > 0 && length <= 220) return 2;
  return 1;
}
