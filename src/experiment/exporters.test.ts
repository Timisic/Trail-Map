import { describe, expect, it } from "vitest";
import { RETROSPECTIVE_SCALE_ITEMS, TASK_QUESTIONS } from "./config.js";
import { exportAnalysisCsv, exportCompensationCsv } from "./exporters.js";
import type { ParticipantRecord } from "./types.js";

const participant: ParticipantRecord = {
  participantId: "P137",
  participantToken: "token",
  condition: "no-plugin",
  profile: { nickname: "昵称,带逗号", gender: "女", age: 23, major: "人机交互" },
  status: "completed",
  validDataStatus: "pending_review",
  registeredAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:20:00.000Z",
  completedAt: "2026-01-01T00:20:00.000Z",
  progress: {
    stage: "complete",
    currentQuestionIndex: 3,
    trials: TASK_QUESTIONS.map((question, index) => ({
      questionId: question.id,
      questionText: question.text,
      answerText: index === 0 ? "第一题\n答案" : `答案${index + 1}`,
      retrievalReactionTimeMs: 5000 + index,
      pluginUse: { usedMapInTrial: false, mapOpenedCount: 0, mapNodeClickCount: 0, mapDimensionClickCount: 0 }
    })),
    retrospectiveScores: Object.fromEntries(RETROSPECTIVE_SCALE_ITEMS.map((item) => [item.id, 5])),
    susScores: {},
    qualityFlags: []
  }
};

describe("experiment exporters", () => {
  it("exports de-identified analysis CSV without nickname", () => {
    const csv = exportAnalysisCsv([participant]);
    const header = csv.split("\n")[0];
    expect(header.split(",")).not.toContain("nickname");
    expect(csv).toContain("P137");
    expect(csv).not.toContain("昵称,带逗号");
    expect(csv).toContain('"第一题\n答案"');
  });

  it("exports compensation CSV with nickname and validity status", () => {
    const csv = exportCompensationCsv([participant]);
    expect(csv.split("\n")[0]).toBe("participantId,nickname,completedAt,validDataStatus");
    expect(csv).toContain('"昵称,带逗号"');
    expect(csv).toContain("pending_review");
  });
});
