import { RETROSPECTIVE_SCALE_ITEMS, SUS_SCALE_ITEMS, VERY_LONG_RETRIEVAL_MS, VERY_SHORT_RETRIEVAL_MS } from "./config.js";
import type { ParticipantRecord, QualityFlag } from "./types.js";

export function computeQualityFlags(record: ParticipantRecord, allRecords: ParticipantRecord[] = []): QualityFlag[] {
  const flags = new Set<QualityFlag>(record.progress.qualityFlags);
  if (record.status !== "completed" || record.progress.stage !== "complete") flags.add("incompleteFlow");
  if (record.progress.trials.some((trial) => !trial.answerText?.trim())) flags.add("missingAnswer");
  if (missingRequiredScales(record)) flags.add("missingScaleItem");
  if (record.progress.trials.some((trial) => typeof trial.retrievalReactionTimeMs === "number" && trial.retrievalReactionTimeMs < VERY_SHORT_RETRIEVAL_MS)) flags.add("veryShortRetrieval");
  if (record.progress.trials.some((trial) => typeof trial.retrievalReactionTimeMs === "number" && trial.retrievalReactionTimeMs > VERY_LONG_RETRIEVAL_MS)) flags.add("veryLongRetrieval");
  if (hasDuplicateProfile(record, allRecords)) flags.add("duplicateParticipantProfile");
  return [...flags];
}

function missingRequiredScales(record: ParticipantRecord): boolean {
  const retroMissing = RETROSPECTIVE_SCALE_ITEMS.some((item) => !isScore(record.progress.retrospectiveScores[item.id]));
  const susMissing = record.condition === "plugin" && SUS_SCALE_ITEMS.some((item) => !isScore(record.progress.susScores[item.id]));
  return retroMissing || susMissing;
}

function isScore(value: unknown): boolean {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5;
}

function hasDuplicateProfile(record: ParticipantRecord, allRecords: ParticipantRecord[]): boolean {
  return allRecords.some((other) => {
    if (other.participantId === record.participantId) return false;
    return other.profile.nickname.trim() === record.profile.nickname.trim()
      && other.profile.age === record.profile.age
      && other.profile.major.trim() === record.profile.major.trim();
  });
}
