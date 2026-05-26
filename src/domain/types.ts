import type { TextAnchorSelector as AnchorSelector } from "./textAnchor";

export type TextAnchorSelector = AnchorSelector;

export const CONTENT_DIMENSIONS = ["概述", "方法", "实验", "结果", "讨论", "应用"] as const;
export const COGNITIVE_STAGES = ["看懂", "理清", "评判", "会用"] as const;
export const EXPLORATION_MODULES = ["泛泛概览", "聚焦追问", "深度剖析", "批判评价", "拓展迁移"] as const;
export const NODE_STATES = ["分析中", "已完成", "需确认"] as const;

export type ContentDimension = (typeof CONTENT_DIMENSIONS)[number];
export type CognitiveStage = (typeof COGNITIVE_STAGES)[number];
export type ExplorationModule = (typeof EXPLORATION_MODULES)[number];
export type NodeState = (typeof NODE_STATES)[number];
export type ConversationRole = "user" | "assistant" | "system" | "unknown";
export type DisplayMode = "raw" | "refined";
export type MapViewMode = "tree" | "map";

export interface SourceLocator {
  url: string;
  conversationId: string;
  messageIndex: number;
  messageHash: string;
  selector?: string;
  textQuote?: string;
}

export interface NormalizedTurn {
  id: string;
  role: ConversationRole;
  text: string;
  markdown?: string;
  createdAt: string;
  source: SourceLocator;
}

export interface DeepSeekSource {
  id: string;
  kind: "current-page" | "share-link" | "pasted-text";
  title: string;
  url?: string;
  conversationId: string;
  createdAt: string;
  updatedAt: string;
  status: "active" | "paused" | "imported" | "failed";
  error?: string;
}

export interface NodeSourceRef {
  sourceId: string;
  turnId: string;
  locator: SourceLocator;
  rawSnapshot?: string;
  textAnchor?: TextAnchorSelector;
}

export interface AnswerContext {
  turnId: string;
  text: string;
  markdown?: string;
}

export interface ReadingTrailNode {
  id: string;
  type: "question" | "answer-key-point";
  parentId?: string;
  dimension: ContentDimension;
  explorationModule?: ExplorationModule;
  /** @deprecated Legacy cognitive-stage label kept for stored session compatibility. */
  intent: CognitiveStage;
  state: NodeState;
  title: string;
  rawText: string;
  refinedText: string;
  sourceRefs: NodeSourceRef[];
  answerContexts?: AnswerContext[];
  children: ReadingTrailNode[];
  starred: boolean;
  annotation: string;
  deleted: boolean;
  needsMergeConfirmation?: boolean;
  userEditedFields: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LiteratureSession {
  id: string;
  title: string;
  note: string;
  starred: boolean;
  sources: DeepSeekSource[];
  nodes: ReadingTrailNode[];
  displayMode: DisplayMode;
  privacyAccepted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MapGenerationResult {
  nodes: ReadingTrailNode[];
  addedNodeIds: string[];
  mergedNodeIds: string[];
  needsConfirmationNodeIds: string[];
}
