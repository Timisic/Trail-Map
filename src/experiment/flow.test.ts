import { describe, expect, it } from "vitest";
import { FAMILIARIZATION_MS, RETROSPECTIVE_SCALE_ITEMS, SUS_SCALE_ITEMS, TASK_QUESTIONS } from "./config.js";
import type { ExperimentProgress } from "./types.js";
import { clickMapDimension, clickMapNode, completeFamiliarization, createInitialProgress, finalizeParticipant, markInterrupted, openMap, saveAnswer, saveRetrospectiveScores, saveSusScores, startAnswer, startFamiliarization, startRetrieval } from "./flow.js";

const iso = (ms: number) => new Date(ms).toISOString();

describe("experiment flow", () => {
  it("gates familiarization until the full duration elapses", () => {
    let progress = startFamiliarization(createInitialProgress(), iso(0));
    progress = completeFamiliarization(progress, iso(FAMILIARIZATION_MS - 1));
    expect(progress.stage).toBe("familiarization");
    progress = completeFamiliarization(progress, iso(FAMILIARIZATION_MS));
    expect(progress.stage).toBe("question");
    expect(progress.currentQuestionIndex).toBe(0);
  });

  it("records retrieval reaction time only between conversation entry and 作答问题", () => {
    let progress = createInitialProgress();
    progress = { ...progress, stage: "question" };
    progress = startRetrieval(progress, iso(1000));
    progress = startAnswer(progress, iso(9000));
    expect(progress.stage).toBe("answer");
    expect(progress.trials[0].retrievalReactionTimeMs).toBe(8000);
    progress = saveAnswer(progress, "答案");
    expect(progress.stage).toBe("question");
    expect(progress.currentQuestionIndex).toBe(1);
  });

  it("does not advance when answer is blank", () => {
    let progress: ExperimentProgress = { ...createInitialProgress(), stage: "question" };
    progress = startRetrieval(progress, iso(1000));
    progress = startAnswer(progress, iso(3000));
    progress = saveAnswer(progress, "  ");
    expect(progress.stage).toBe("answer");
    expect(progress.currentQuestionIndex).toBe(0);
    expect(progress.trials[0].answerText).toBeUndefined();
  });

  it("moves through four fixed questions then condition-specific scales", () => {
    let progress: ExperimentProgress = { ...createInitialProgress(), stage: "question" };
    for (const [index, question] of TASK_QUESTIONS.entries()) {
      expect(progress.currentQuestionIndex).toBe(index);
      progress = startRetrieval(progress, iso(index * 10_000));
      progress = startAnswer(progress, iso(index * 10_000 + 5000));
      progress = saveAnswer(progress, `answer ${question.id}`);
    }
    expect(progress.stage).toBe("retrospective-scale");
    const retro = Object.fromEntries(RETROSPECTIVE_SCALE_ITEMS.map((item) => [item.id, 5]));
    progress = saveRetrospectiveScores(progress, retro, "plugin");
    expect(progress.stage).toBe("sus-scale");
    progress = saveSusScores(progress, Object.fromEntries(SUS_SCALE_ITEMS.map((item) => [item.id, 4])));
    expect(progress.stage).toBe("complete");
  });


  it("keeps retrospective and SUS score namespaces separate", () => {
    const mixedScores = {
      ...Object.fromEntries(RETROSPECTIVE_SCALE_ITEMS.map((item) => [item.id, 5])),
      ...Object.fromEntries(SUS_SCALE_ITEMS.map((item) => [item.id, 4]))
    };
    let progress: ExperimentProgress = { ...createInitialProgress(), stage: "retrospective-scale" };
    progress = saveRetrospectiveScores(progress, mixedScores, "plugin");
    expect(Object.keys(progress.retrospectiveScores).sort()).toEqual(RETROSPECTIVE_SCALE_ITEMS.map((item) => item.id).sort());
    progress = saveSusScores(progress, mixedScores);
    expect(Object.keys(progress.susScores).sort()).toEqual(SUS_SCALE_ITEMS.map((item) => item.id).sort());
  });

  it("captures lightweight plugin-use logs during retrieval", () => {
    let progress: ExperimentProgress = { ...createInitialProgress(), stage: "question" };
    progress = startRetrieval(progress, iso(1000));
    progress = openMap(progress, iso(2500));
    progress = openMap(progress, iso(4000));
    progress = clickMapNode(clickMapDimension(progress));
    expect(progress.trials[0].pluginUse).toMatchObject({
      usedMapInTrial: true,
      mapOpenedCount: 2,
      firstMapOpenedAt: iso(2500),
      firstMapOpenLatencyMs: 1500,
      mapNodeClickCount: 1,
      mapDimensionClickCount: 1
    });
  });

  it("resumes interrupted retrieval at the question page with flags", () => {
    let progress: ExperimentProgress = { ...createInitialProgress(), stage: "question" };
    progress = startRetrieval(progress, iso(1000));
    progress = markInterrupted(progress);
    expect(progress.stage).toBe("question");
    expect(progress.qualityFlags).toEqual(["pageRefreshOrBackNavigation", "interruptedTrial"]);
  });
  it("does not reset reviewed validity when a completed participant is saved again", () => {
    const progress: ExperimentProgress = {
      ...createInitialProgress(),
      stage: "complete",
      currentQuestionIndex: 3,
      trials: createInitialProgress().trials.map((trial) => ({ ...trial, answerText: "答案", retrievalReactionTimeMs: 5000 })),
      retrospectiveScores: Object.fromEntries(RETROSPECTIVE_SCALE_ITEMS.map((item) => [item.id, 5])),
      susScores: {}
    };
    const finalized = finalizeParticipant({
      participantId: "P137",
      participantToken: "token",
      condition: "no-plugin",
      profile: { nickname: "A", gender: "男", age: 22, major: "HCI" },
      status: "completed",
      validDataStatus: "valid",
      registeredAt: iso(0),
      updatedAt: iso(0),
      completedAt: iso(1000),
      progress
    }, iso(2000));
    expect(finalized.validDataStatus).toBe("valid");
  });

});
