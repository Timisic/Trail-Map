import { describe, expect, it } from "vitest";
import { RETROSPECTIVE_SCALE_ITEMS, SUS_SCALE_ITEMS, TASK_QUESTIONS } from "./config.js";
import { computeQualityFlags } from "./quality.js";
import type { ParticipantRecord } from "./types.js";

function record(overrides: Partial<Omit<ParticipantRecord, "progress">> & { progress?: Partial<ParticipantRecord["progress"]> } = {}): ParticipantRecord {
  const base: ParticipantRecord = {
    participantId: "P248",
    participantToken: "token",
    condition: "plugin",
    profile: { nickname: "小王", gender: "男", age: 22, major: "心理学" },
    status: "completed",
    validDataStatus: "pending_review",
    registeredAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:10:00.000Z",
    completedAt: "2026-01-01T00:10:00.000Z",
    progress: {
      stage: "complete",
      currentQuestionIndex: 3,
      trials: TASK_QUESTIONS.map((question) => ({ questionId: question.id, questionText: question.text, answerText: "答案", retrievalReactionTimeMs: 5000 })),
      retrospectiveScores: Object.fromEntries(RETROSPECTIVE_SCALE_ITEMS.map((item) => [item.id, 5])),
      susScores: Object.fromEntries(SUS_SCALE_ITEMS.map((item) => [item.id, 4])),
      qualityFlags: []
    }
  };
  return { ...base, ...overrides, progress: { ...base.progress, ...overrides.progress } };
}

describe("data quality flags", () => {
  it("keeps valid completed records unflagged", () => {
    expect(computeQualityFlags(record())).toEqual([]);
  });

  it("flags missing answer, missing scale item, and timing anomalies", () => {
    const flagged = record({
      progress: {
        trials: [
          { questionId: "q1", questionText: "q1", answerText: " ", retrievalReactionTimeMs: 2000 },
          { questionId: "q2", questionText: "q2", answerText: "答案", retrievalReactionTimeMs: 601000 },
          { questionId: "q3", questionText: "q3", answerText: "答案", retrievalReactionTimeMs: 5000 },
          { questionId: "q4", questionText: "q4", answerText: "答案", retrievalReactionTimeMs: 5000 }
        ],
        susScores: {},
        qualityFlags: ["interruptedTrial"]
      }
    });
    expect(computeQualityFlags(flagged)).toEqual(expect.arrayContaining(["missingAnswer", "missingScaleItem", "veryShortRetrieval", "veryLongRetrieval", "interruptedTrial"]));
  });

  it("flags duplicate participant profiles without auto-invalidating", () => {
    const a = record({ participantId: "P137", condition: "no-plugin" });
    const b = record({ participantId: "P248" });
    expect(computeQualityFlags(a, [a, b])).toContain("duplicateParticipantProfile");
    expect(a.validDataStatus).toBe("pending_review");
  });
});
