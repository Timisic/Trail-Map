import { dedupeTopLevelReadingNodes } from "./nodeDedupe";
import type { ModelMapResponse } from "../model/contracts";
import type { DeepSeekSource, NormalizedTurn, ReadingTrailNode } from "./types";

export function applyModelMapResponse(
  nodes: ReadingTrailNode[],
  response: ModelMapResponse,
  _source: DeepSeekSource,
  _turns: NormalizedTurn[]
): ReadingTrailNode[] {
  if (!response.usedModel || response.nodes.length === 0) return nodes;
  const modelNodesByQuestion = new Map<string, ModelMapResponse["nodes"][number]>();
  for (const modelNode of response.nodes) {
    if (!modelNodesByQuestion.has(modelNode.questionTurnId)) modelNodesByQuestion.set(modelNode.questionTurnId, modelNode);
  }
  return dedupeTopLevelReadingNodes(
    nodes.map((node) => {
      if (node.type !== "question") return node;
      const questionTurnId = node.sourceRefs[0]?.turnId;
      const modelNode = questionTurnId ? modelNodesByQuestion.get(questionTurnId) : undefined;
      if (!modelNode) return node;
      return applyModelClassification(node, modelNode);
    })
  );
}

function applyModelClassification(node: ReadingTrailNode, modelNode: ModelMapResponse["nodes"][number]): ReadingTrailNode {
  const now = new Date().toISOString();
  const title = node.userEditedFields.includes("title") ? node.title : modelNode.refinedQuestion;
  const refinedText = node.userEditedFields.includes("refinedText") ? node.refinedText : modelNode.refinedQuestion;
  return {
    ...node,
    dimension: node.userEditedFields.includes("dimension") ? node.dimension : modelNode.dimension,
    explorationModule: node.userEditedFields.includes("explorationModule") ? node.explorationModule : modelNode.explorationModule,
    title,
    refinedText,
    state: "已完成",
    children: [],
    updatedAt: now
  };
}
