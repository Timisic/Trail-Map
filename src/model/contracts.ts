import type { CognitiveStage, ContentDimension, NormalizedTurn } from "../domain/types";

export interface ModelMapRequest {
  sessionTitle: string;
  turns: NormalizedTurn[];
}

export interface ModelKeyPoint {
  text: string;
  sourceQuote?: string;
}

export interface ModelQuestionNode {
  questionTurnId: string;
  dimension: ContentDimension;
  intent: CognitiveStage;
  refinedQuestion: string;
  sourceQuote?: string;
  keyPoints: ModelKeyPoint[];
}

export interface ModelMapResponse {
  nodes: ModelQuestionNode[];
  usedModel: boolean;
  error?: string;
}

export interface GenerateMapMessage {
  type: "GENERATE_MAP_WITH_MODEL";
  payload: ModelMapRequest;
}
