import { describe, expect, it } from "vitest";
import { assignParticipantId, conditionFromParticipantId, createInitialAssignmentState } from "./assignment.js";

describe("participant assignment", () => {
  it("maps strict odd and even participant IDs to conditions", () => {
    expect(conditionFromParticipantId("P137")).toBe("no-plugin");
    expect(conditionFromParticipantId("P248")).toBe("plugin");
    expect(() => conditionFromParticipantId("P")).toThrow("Invalid participant ID");
    expect(() => conditionFromParticipantId("user-248")).toThrow("Invalid participant ID");
  });

  it("creates one odd and one even assignment in each block", () => {
    let state = createInitialAssignmentState();
    const randomValues = [0.8, 0.1, 0.2, 0.1, 0.9, 0.1];
    const random = () => randomValues.shift() ?? 0.1;
    const first = assignParticipantId(state, random);
    state = first.nextState;
    const second = assignParticipantId(state, random);
    const conditions = [first.condition, second.condition].sort();
    expect(conditions).toEqual(["no-plugin", "plugin"]);
    expect(first.participantId).toMatch(/^P\d{3}$/);
    expect(second.participantId).toMatch(/^P\d{3}$/);
    expect(first.participantId).not.toMatch(/^P00[12]$/);
    expect(conditionFromParticipantId(first.participantId)).toBe(first.condition);
    expect(conditionFromParticipantId(second.participantId)).toBe(second.condition);
  });
});
