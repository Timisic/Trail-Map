import { FAMILIARIZATION_MS, RETROSPECTIVE_SCALE_ITEMS, SUS_SCALE_ITEMS, TASK_QUESTIONS } from "./config.js";
import type { ExperimentCondition, ExperimentProgress, ParticipantRecord, QualityFlag, TaskQuestion, TrialPluginUseLog, TrialRecord } from "./types.js";

export function createInitialProgress(): ExperimentProgress {
  return {
    stage: "instruction",
    currentQuestionIndex: 0,
    trials: TASK_QUESTIONS.map((question) => createTrial(question)),
    retrospectiveScores: {},
    susScores: {},
    qualityFlags: []
  };
}

export function nextAfterRegistration(condition: ExperimentCondition, progress = createInitialProgress()): ExperimentProgress {
  return { ...progress, stage: condition === "plugin" ? "plugin-introduction" : "familiarization" };
}

export function startFamiliarization(progress: ExperimentProgress, nowIso: string): ExperimentProgress {
  return { ...progress, stage: "familiarization", familiarizationStartedAt: nowIso };
}

export function completeFamiliarization(progress: ExperimentProgress, nowIso: string): ExperimentProgress {
  if (!progress.familiarizationStartedAt) return progress;
  const elapsed = Date.parse(nowIso) - Date.parse(progress.familiarizationStartedAt);
  if (elapsed < FAMILIARIZATION_MS) return progress;
  return { ...progress, stage: "question", currentQuestionIndex: 0, familiarizationCompletedAt: nowIso };
}

export function startRetrieval(progress: ExperimentProgress, nowIso: string): ExperimentProgress {
  const trial = currentTrial(progress);
  const trials = replaceCurrentTrial(progress, {
    ...trial,
    openedConversationAt: nowIso,
    startedAnswerAt: undefined,
    retrievalReactionTimeMs: undefined,
    pluginUse: createPluginUseLog()
  });
  return { ...progress, stage: "retrieval", activeRetrievalStartedAt: nowIso, trials };
}

export function openMap(progress: ExperimentProgress, nowIso: string): ExperimentProgress {
  if (progress.stage !== "retrieval") return progress;
  const trial = currentTrial(progress);
  const pluginUse = trial.pluginUse ?? createPluginUseLog();
  const firstMapOpenedAt = pluginUse.firstMapOpenedAt ?? nowIso;
  return {
    ...progress,
    trials: replaceCurrentTrial(progress, {
      ...trial,
      pluginUse: {
        ...pluginUse,
        usedMapInTrial: true,
        mapOpenedCount: pluginUse.mapOpenedCount + 1,
        firstMapOpenedAt,
        firstMapOpenLatencyMs: pluginUse.firstMapOpenLatencyMs ?? latency(progress.activeRetrievalStartedAt, nowIso)
      }
    })
  };
}

export function clickMapNode(progress: ExperimentProgress): ExperimentProgress {
  return updatePluginUse(progress, (log) => ({ ...log, usedMapInTrial: true, mapNodeClickCount: log.mapNodeClickCount + 1 }));
}

export function clickMapDimension(progress: ExperimentProgress): ExperimentProgress {
  return updatePluginUse(progress, (log) => ({ ...log, usedMapInTrial: true, mapDimensionClickCount: log.mapDimensionClickCount + 1 }));
}

export function startAnswer(progress: ExperimentProgress, nowIso: string): ExperimentProgress {
  if (progress.stage !== "retrieval") return progress;
  const trial = currentTrial(progress);
  const openedConversationAt = trial.openedConversationAt ?? progress.activeRetrievalStartedAt;
  return {
    ...progress,
    stage: "answer",
    activeRetrievalStartedAt: undefined,
    trials: replaceCurrentTrial(progress, {
      ...trial,
      startedAnswerAt: nowIso,
      retrievalReactionTimeMs: latency(openedConversationAt, nowIso)
    })
  };
}

export function saveAnswer(progress: ExperimentProgress, answerText: string): ExperimentProgress {
  if (progress.stage !== "answer") return progress;
  if (!answerText.trim()) return progress;
  const trial = currentTrial(progress);
  const trials = replaceCurrentTrial(progress, { ...trial, answerText: answerText.trim() });
  const nextIndex = progress.currentQuestionIndex + 1;
  if (nextIndex >= TASK_QUESTIONS.length) {
    return { ...progress, trials, currentQuestionIndex: progress.currentQuestionIndex, stage: "retrospective-scale" };
  }
  return { ...progress, trials, currentQuestionIndex: nextIndex, stage: "question" };
}

export function saveRetrospectiveScores(progress: ExperimentProgress, scores: Record<string, number>, condition: ExperimentCondition): ExperimentProgress {
  const next = { ...progress, retrospectiveScores: pickScores(scores, RETROSPECTIVE_SCALE_ITEMS.map((item) => item.id)) };
  return { ...next, stage: condition === "plugin" ? "sus-scale" : "complete" };
}

export function saveSusScores(progress: ExperimentProgress, scores: Record<string, number>): ExperimentProgress {
  return { ...progress, susScores: pickScores(scores, SUS_SCALE_ITEMS.map((item) => item.id)), stage: "complete" };
}

export function markInterrupted(progress: ExperimentProgress): ExperimentProgress {
  if (progress.stage !== "retrieval") return addQualityFlag(progress, "pageRefreshOrBackNavigation");
  return {
    ...addQualityFlag(addQualityFlag(progress, "pageRefreshOrBackNavigation"), "interruptedTrial"),
    stage: "question",
    activeRetrievalStartedAt: undefined
  };
}

export function isCompleteForCondition(progress: ExperimentProgress, condition: ExperimentCondition): boolean {
  if (progress.stage !== "complete") return false;
  if (progress.trials.some((trial) => !trial.answerText?.trim())) return false;
  if (!hasAllScores(progress.retrospectiveScores, RETROSPECTIVE_SCALE_ITEMS.map((item) => item.id))) return false;
  if (condition === "plugin" && !hasAllScores(progress.susScores, SUS_SCALE_ITEMS.map((item) => item.id))) return false;
  return true;
}

export function finalizeParticipant(record: ParticipantRecord, nowIso: string): ParticipantRecord {
  if (!isCompleteForCondition(record.progress, record.condition)) return { ...record, updatedAt: nowIso };
  return {
    ...record,
    status: "completed",
    validDataStatus: record.status === "completed" ? record.validDataStatus : "pending_review",
    completedAt: record.completedAt ?? nowIso,
    updatedAt: nowIso
  };
}

function currentTrial(progress: ExperimentProgress): TrialRecord {
  return progress.trials[progress.currentQuestionIndex];
}

function replaceCurrentTrial(progress: ExperimentProgress, trial: TrialRecord): TrialRecord[] {
  return progress.trials.map((item, index) => index === progress.currentQuestionIndex ? trial : item);
}

function createTrial(question: TaskQuestion): TrialRecord {
  return { questionId: question.id, questionText: question.text };
}

export function createPluginUseLog(): TrialPluginUseLog {
  return { usedMapInTrial: false, mapOpenedCount: 0, mapNodeClickCount: 0, mapDimensionClickCount: 0 };
}

function updatePluginUse(progress: ExperimentProgress, update: (log: TrialPluginUseLog) => TrialPluginUseLog): ExperimentProgress {
  if (progress.stage !== "retrieval") return progress;
  const trial = currentTrial(progress);
  const pluginUse = update(trial.pluginUse ?? createPluginUseLog());
  return { ...progress, trials: replaceCurrentTrial(progress, { ...trial, pluginUse }) };
}

function latency(startIso: string | undefined, endIso: string): number | undefined {
  if (!startIso) return undefined;
  return Math.max(0, Date.parse(endIso) - Date.parse(startIso));
}

function addQualityFlag(progress: ExperimentProgress, flag: QualityFlag): ExperimentProgress {
  if (progress.qualityFlags.includes(flag)) return progress;
  return { ...progress, qualityFlags: [...progress.qualityFlags, flag] };
}

function hasAllScores(scores: Record<string, number>, ids: string[]): boolean {
  return ids.every((id) => Number.isInteger(scores[id]) && scores[id] >= 1 && scores[id] <= 5);
}

function pickScores(scores: Record<string, number>, ids: string[]): Record<string, number> {
  const picked: Record<string, number> = {};
  ids.forEach((id) => {
    const value = scores[id];
    if (Number.isInteger(value) && value >= 1 && value <= 5) picked[id] = value;
  });
  return picked;
}
