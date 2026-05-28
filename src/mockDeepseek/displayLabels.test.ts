import { describe, expect, it } from "vitest";
import { mockConversation } from "./fixture-5rg51ibx2pl7gnkt2f";
import { questionLabel } from "./displayLabels";

describe("mock question display labels", () => {
  it("keeps raw mode source-faithful for jumping", () => {
    const longQuestion = mockConversation.questions[13];
    expect(questionLabel(longQuestion, "raw")).toBe(longQuestion.title);
  });

  it("uses refined labels only for long map readability", () => {
    const longQuestion = mockConversation.questions[13];
    expect(questionLabel(longQuestion, "refined")).toBe("为何基尼下降仍是负面结果");
    expect(questionLabel(longQuestion, "refined").length).toBeLessThan(longQuestion.title.length);
  });

  it("does not rewrite short questions without a refined label", () => {
    const shortQuestion = mockConversation.questions[1];
    expect(questionLabel(shortQuestion, "refined")).toBe(shortQuestion.title);
  });
});
