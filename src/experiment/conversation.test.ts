import { describe, expect, it } from "vitest";
import { experimentConversation } from "./conversation.js";

describe("experiment conversation", () => {
  it("removes the control prompt from participant-visible turns and map nodes", () => {
    const visibleText = experimentConversation.turns.map((turn) => turn.text).join("\n");
    expect(visibleText).not.toContain("每个问题用不多于700字回答");
    expect(experimentConversation.questions.map((question) => question.title)).not.toContain("阅读这篇文献，接下来我将依次问你15个问题，每个问题用不多于700字回答");
  });
});
