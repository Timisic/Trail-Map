export type ExperimentCondition = "no-plugin" | "plugin";
export type Gender = "男" | "女";
export type ParticipantStatus = "in_progress" | "completed";
export type ValidDataStatus = "pending_review" | "valid" | "invalid";
export type QualityFlag =
  | "incompleteFlow"
  | "missingAnswer"
  | "missingScaleItem"
  | "veryShortRetrieval"
  | "veryLongRetrieval"
  | "duplicateParticipantProfile"
  | "pageRefreshOrBackNavigation"
  | "interruptedTrial";

export type ExperimentStage =
  | "instruction"
  | "plugin-introduction"
  | "familiarization"
  | "question"
  | "retrieval"
  | "answer"
  | "retrospective-scale"
  | "sus-scale"
  | "complete";

export interface ParticipantProfile {
  nickname: string;
  gender: Gender;
  age: number;
  major: string;
}

export interface TaskQuestion {
  id: "q1" | "q2" | "q3" | "q4";
  text: string;
  instruction: string;
}

export interface ScaleItem {
  id: string;
  text: string;
}

export interface TrialPluginUseLog {
  usedMapInTrial: boolean;
  mapOpenedCount: number;
  firstMapOpenedAt?: string;
  firstMapOpenLatencyMs?: number;
  mapNodeClickCount: number;
  mapDimensionClickCount: number;
}

export interface TrialRecord {
  questionId: TaskQuestion["id"];
  questionText: string;
  openedConversationAt?: string;
  startedAnswerAt?: string;
  retrievalReactionTimeMs?: number;
  answerText?: string;
  pluginUse?: TrialPluginUseLog;
}

export interface ExperimentProgress {
  stage: ExperimentStage;
  currentQuestionIndex: number;
  familiarizationStartedAt?: string;
  familiarizationCompletedAt?: string;
  activeRetrievalStartedAt?: string;
  trials: TrialRecord[];
  retrospectiveScores: Record<string, number>;
  susScores: Record<string, number>;
  qualityFlags: QualityFlag[];
}

export interface ParticipantRecord {
  participantId: string;
  participantToken: string;
  condition: ExperimentCondition;
  profile: ParticipantProfile;
  status: ParticipantStatus;
  validDataStatus: ValidDataStatus;
  registeredAt: string;
  updatedAt: string;
  completedAt?: string;
  progress: ExperimentProgress;
}

export interface AssignmentState {
  pendingConditions: ExperimentCondition[];
  usedParticipantIds: string[];
}
