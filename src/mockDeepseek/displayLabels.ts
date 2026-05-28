import type { MockQuestion } from "./types";

export type QuestionLabelMode = "raw" | "refined";

export function questionLabel(question: MockQuestion, mode: QuestionLabelMode): string {
  if (mode === "raw") return question.title;
  const refined = question.refinedTitle?.trim();
  return refined || question.title;
}
