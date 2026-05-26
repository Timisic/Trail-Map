import type { ContentDimension, ExplorationModule } from "../domain/types";

export interface ModelQuestionInput {
  id: string;
  text: string;
}

export interface ModelMapRequest {
  sessionTitle: string;
  questions: ModelQuestionInput[];
}

export interface DeepSeekModelSettings {
  apiKey?: string;
  model: string;
  maxTokens: number;
  disableThinking: boolean;
}

export interface DeepSeekUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  promptCacheHitTokens?: number;
  promptCacheMissTokens?: number;
}

export interface ModelQuestionNode {
  questionTurnId: string;
  dimension: ContentDimension;
  explorationModule: ExplorationModule;
  refinedQuestion: string;
}

export interface ModelMapResponse {
  nodes: ModelQuestionNode[];
  usedModel: boolean;
  error?: string;
  usage?: DeepSeekUsage;
}

export interface GenerateMapMessage {
  type: "CLASSIFY_QUESTIONS_WITH_MODEL";
  payload: ModelMapRequest;
}
