import { describe, expect, it } from "vitest";
import { FAMILIARIZATION_PROMPT, INQUIRY_MODES, READING_STRUCTURE_DIMENSIONS, RETROSPECTIVE_SCALE_ITEMS, SCALE_CHOICES, SUS_SCALE_ITEMS, TASK_QUESTIONS } from "./config.js";

describe("experiment configuration", () => {
  it("defines the four fixed task questions in order", () => {
    expect(TASK_QUESTIONS.map((question) => question.id)).toEqual(["q1", "q2", "q3", "q4"]);
    expect(TASK_QUESTIONS).toHaveLength(4);
    expect(TASK_QUESTIONS.every((question) => question.instruction.includes("作答问题"))).toBe(true);
    expect(TASK_QUESTIONS[0].text).toContain("双人阈值公共物品博弈实验的行为机制");
    expect(TASK_QUESTIONS[3].text).toContain("基尼系数下降");
  });

  it("uses conversation wording rather than original-text wording", () => {
    expect(FAMILIARIZATION_PROMPT).toContain("对话");
    expect(FAMILIARIZATION_PROMPT).not.toContain("原文");
  });

  it("defines raw five-point scales", () => {
    expect(RETROSPECTIVE_SCALE_ITEMS).toHaveLength(6);
    expect(SUS_SCALE_ITEMS).toHaveLength(10);
    expect(SCALE_CHOICES.map((choice) => choice.value)).toEqual([1, 2, 3, 4, 5]);
  });

  it("uses the current four-by-four map taxonomy", () => {
    expect(READING_STRUCTURE_DIMENSIONS).toEqual(["概述与引言", "方法与实验", "数据与结果", "讨论与迁移"]);
    expect(INQUIRY_MODES).toEqual(["宽泛概览", "聚焦追问", "剖析批判", "拓展迁移"]);
    expect(INQUIRY_MODES).not.toContain("泛泛概览");
    expect(INQUIRY_MODES).not.toContain("深度剖析");
    expect(INQUIRY_MODES).not.toContain("批判评价");
  });
});
