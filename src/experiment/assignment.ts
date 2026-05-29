import type { AssignmentState, ExperimentCondition } from "./types.js";

export function conditionFromParticipantId(participantId: string): ExperimentCondition {
  const match = /^P(\d{3})$/.exec(participantId);
  if (!match) throw new Error(`Invalid participant ID: ${participantId}`);
  const numeric = Number(match[1]);
  return numeric % 2 === 0 ? "plugin" : "no-plugin";
}

export function createInitialAssignmentState(): AssignmentState {
  return { pendingConditions: [], usedParticipantIds: [] };
}

export function assignParticipantId(
  state: AssignmentState,
  random: () => number = Math.random
): { participantId: string; condition: ExperimentCondition; nextState: AssignmentState } {
  const pendingConditions = state.pendingConditions.length > 0 ? [...state.pendingConditions] : nextConditionBlock(random);
  const condition = pendingConditions.shift()!;
  const participantId = generateParticipantIdForCondition(condition, new Set(state.usedParticipantIds), random);

  return {
    participantId,
    condition,
    nextState: {
      pendingConditions,
      usedParticipantIds: [...state.usedParticipantIds, participantId]
    }
  };
}

function nextConditionBlock(random: () => number): ExperimentCondition[] {
  const block: ExperimentCondition[] = ["no-plugin", "plugin"];
  return random() < 0.5 ? block : [...block].reverse();
}

function generateParticipantIdForCondition(condition: ExperimentCondition, usedIds: Set<string>, random: () => number): string {
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const numeric = randomThreeDigitWithParity(condition === "plugin" ? 0 : 1, random);
    const id = `P${numeric}`;
    if (!usedIds.has(id)) return id;
  }
  throw new Error("Unable to generate unique participant ID");
}

function randomThreeDigitWithParity(parity: 0 | 1, random: () => number): number {
  const candidates: number[] = [];
  for (let value = 137; value <= 986; value += 1) {
    if (value % 2 === parity) candidates.push(value);
  }
  return candidates[Math.floor(random() * candidates.length)];
}
