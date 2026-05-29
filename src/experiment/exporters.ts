import { RETROSPECTIVE_SCALE_ITEMS, SUS_SCALE_ITEMS, TASK_QUESTIONS } from "./config.js";
import { computeQualityFlags } from "./quality.js";
import type { ParticipantRecord } from "./types.js";

export function exportAnalysisCsv(records: ParticipantRecord[]): string {
  const headers = [
    "participantId", "condition", "gender", "age", "major", "registeredAt", "completedAt", "completionStatus", "validDataStatus", "qualityFlags",
    ...TASK_QUESTIONS.flatMap((question, index) => {
      const n = index + 1;
      return [`q${n}Answer`, `q${n}RtMs`, `q${n}UsedMap`, `q${n}MapOpenedCount`, `q${n}MapNodeClickCount`, `q${n}MapDimensionClickCount`];
    }),
    ...RETROSPECTIVE_SCALE_ITEMS.map((item) => item.id),
    ...SUS_SCALE_ITEMS.map((item) => item.id)
  ];
  return toCsv(headers, records.map((record) => {
    const flags = computeQualityFlags(record, records);
    const row: Record<string, unknown> = {
      participantId: record.participantId,
      condition: record.condition,
      gender: record.profile.gender,
      age: record.profile.age,
      major: record.profile.major,
      registeredAt: record.registeredAt,
      completedAt: record.completedAt ?? "",
      completionStatus: record.status,
      validDataStatus: record.validDataStatus,
      qualityFlags: flags.join("|")
    };
    record.progress.trials.forEach((trial, index) => {
      const n = index + 1;
      row[`q${n}Answer`] = trial.answerText ?? "";
      row[`q${n}RtMs`] = trial.retrievalReactionTimeMs ?? "";
      row[`q${n}UsedMap`] = trial.pluginUse?.usedMapInTrial ?? false;
      row[`q${n}MapOpenedCount`] = trial.pluginUse?.mapOpenedCount ?? 0;
      row[`q${n}MapNodeClickCount`] = trial.pluginUse?.mapNodeClickCount ?? 0;
      row[`q${n}MapDimensionClickCount`] = trial.pluginUse?.mapDimensionClickCount ?? 0;
    });
    RETROSPECTIVE_SCALE_ITEMS.forEach((item) => { row[item.id] = record.progress.retrospectiveScores[item.id] ?? ""; });
    SUS_SCALE_ITEMS.forEach((item) => { row[item.id] = record.progress.susScores[item.id] ?? ""; });
    return row;
  }));
}

export function exportCompensationCsv(records: ParticipantRecord[]): string {
  const headers = ["participantId", "nickname", "completedAt", "validDataStatus"];
  return toCsv(headers, records.map((record) => ({
    participantId: record.participantId,
    nickname: record.profile.nickname,
    completedAt: record.completedAt ?? "",
    validDataStatus: record.validDataStatus
  })));
}

export function exportRawJson(records: ParticipantRecord[]): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), participants: records }, null, 2);
}

function toCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  return [headers.join(","), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(","))].join("\n");
}

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  if (!/[",\n\r]/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}
