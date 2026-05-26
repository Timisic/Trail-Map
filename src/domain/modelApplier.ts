import { makeId } from "./hash";
import {
  MAX_MODEL_BRANCHES_PER_DIMENSION,
  MAX_MODEL_BRANCHES_PER_QUESTION,
  MAX_MODEL_KEYPOINTS_PER_NODE,
  dedupeChildren,
  dedupeTopLevelReadingNodes,
  normalizedSemanticText,
  sourceSpanKey
} from "./nodeDedupe";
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

    return groupModelNodesByDimension(compactModelNodesForQuestion(modelNodes)).map((modelGroup, index) =>
      applyModelBranch(node, modelGroup, index, source, answerTurn ?? questionTurn)
    );
  });
  return dedupeTopLevelReadingNodes(modeledNodes);
}

function applyModelBranch(
  node: ReadingTrailNode,
  modelNodes: ModelMapResponse["nodes"],
  index: number,
  source: DeepSeekSource,
  turn?: NormalizedTurn
): ReadingTrailNode {
  const now = new Date().toISOString();
  const primary = modelNodes[0];
  const branchId = index === 0 ? node.id : makeId("model_q", `${node.id}:${primary.dimension}`);
  const modeled: ReadingTrailNode = {
    ...node,
    id: branchId,
    dimension: node.userEditedFields.includes("dimension") ? node.dimension : primary.dimension,
    intent: node.userEditedFields.includes("intent") ? node.intent : primary.intent,
    children: [],
    state: "已完成",
    updatedAt: now
  };
  const modelChildren = modelNodes.flatMap((modelNode, modelIndex) => {
    const points =
      modelNode.keyPoints.length > 0
        ? modelNode.keyPoints
        : [{ text: modelNode.refinedQuestion, sourceQuote: modelNode.sourceQuote } satisfies ModelKeyPoint];
    return points.map((point, childIndex) => createModelChild(modeled, modelNode, point, `${modelIndex}:${childIndex}`, source, turn));
  });
  modeled.children = dedupeChildren(modelChildren).slice(0, MAX_MODEL_KEYPOINTS_PER_NODE);
  return modeled;
}

function createModelChild(
  parent: ReadingTrailNode,
  modelNode: ModelMapResponse["nodes"][number],
  point: ModelKeyPoint,
  index: string,
  source: DeepSeekSource,
  turn?: NormalizedTurn
): ReadingTrailNode {
  const now = new Date().toISOString();
  const fallbackRef = parent.sourceRefs[0];
  const ref = turn ? toSourceRef(source, turn, point.sourceQuote, point.text) : fallbackRef;
  const childKey = (sourceSpanKey(ref) ?? normalizedSemanticText(point.text)) || String(index);
  const displayText = sourceBackedNodeText(point, ref);
  return {
    id: makeId("model_a", `${parent.id}:${childKey}`),
    type: "answer-key-point",
    parentId: parent.id,
    dimension: modelNode.dimension,
    intent: modelNode.intent,
    state: "已完成",
    title: displayText,
    rawText: displayText,
    refinedText: displayText,
    sourceRefs: [ref],
    children: [],
    starred: false,
    annotation: "",
    deleted: false,
    userEditedFields: [],
    createdAt: now,
    updatedAt: now
  };
}

function sourceBackedNodeText(point: ModelKeyPoint, ref: NodeSourceRef): string {
  const exact = ref.rawSnapshot?.replace(/\s+/g, " ").trim();
  if (exact && exact.length <= 100) return exact;
  return point.text.replace(/\s+/g, " ").trim();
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

function compactModelNodesForQuestion(modelNodes: ModelMapResponse["nodes"]): ModelMapResponse["nodes"] {
  const byDimension = new Map<string, number>();
  const compacted: ModelMapResponse["nodes"] = [];
  const seen = new Set<string>();
  for (const node of modelNodes) {
    if (compacted.length >= MAX_MODEL_BRANCHES_PER_QUESTION) break;
    const dimensionCount = byDimension.get(node.dimension) ?? 0;
    if (dimensionCount >= MAX_MODEL_BRANCHES_PER_DIMENSION) continue;
    const key = `${node.questionTurnId}:${node.dimension}:${normalizedSemanticText(node.sourceQuote ?? node.refinedQuestion)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    compacted.push(node);
    byDimension.set(node.dimension, dimensionCount + 1);
  }
  return compacted;
}

function groupModelNodesByDimension(modelNodes: ModelMapResponse["nodes"]): ModelMapResponse["nodes"][] {
  const groups = new Map<string, ModelMapResponse["nodes"]>();
  for (const node of modelNodes) {
    const current = groups.get(node.dimension) ?? [];
    current.push(node);
    groups.set(node.dimension, current);
  }
  return [...groups.values()];
}
