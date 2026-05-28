import type { MockConversation, MockQuestion } from "./types";

export const QUESTION_DOM_PREFIX = "mock-question";

export interface JumpDocument {
  getElementById(id: string): JumpElement | null;
}

export interface JumpElement {
  scrollIntoView(options?: ScrollIntoViewOptions): void;
  classList: {
    add(className: string): void;
    remove(className: string): void;
  };
  focus?(options?: FocusOptions): void;
}

export function questionDomId(questionId: string): string {
  return `${QUESTION_DOM_PREFIX}-${questionId}`;
}

export function findQuestion(conversation: Pick<MockConversation, "questions">, questionId: string): MockQuestion | undefined {
  return conversation.questions.find((question) => question.id === questionId);
}

export function visibleQuestionCount(conversation: Pick<MockConversation, "questions">): number {
  return conversation.questions.filter((question) => question.title.trim()).length;
}

export function jumpToMockQuestion(questionId: string, doc: JumpDocument = document): boolean {
  const target = doc.getElementById(questionDomId(questionId));
  if (!target) return false;
  target.scrollIntoView({ block: "center", behavior: "instant" });
  target.classList.add("is-jump-highlighted");
  target.focus?.({ preventScroll: true });
  globalThis.setTimeout(() => target.classList.remove("is-jump-highlighted"), 1400);
  return true;
}
