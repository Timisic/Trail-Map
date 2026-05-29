import { assignParticipantId } from "./assignment.js";
import { createInitialProgress, nextAfterRegistration } from "./flow.js";
import type { AssignmentState, ParticipantProfile, ParticipantRecord } from "./types.js";

export function createParticipantRecord(
  profile: ParticipantProfile,
  assignmentState: AssignmentState,
  nowIso: string,
  random: () => number = Math.random
): { record: ParticipantRecord; nextAssignmentState: AssignmentState } {
  const assignment = assignParticipantId(assignmentState, random);
  const progress = nextAfterRegistration(assignment.condition, createInitialProgress());
  return {
    record: {
      participantId: assignment.participantId,
      participantToken: createToken(assignment.participantId, nowIso, random),
      condition: assignment.condition,
      profile,
      status: "in_progress",
      validDataStatus: "pending_review",
      registeredAt: nowIso,
      updatedAt: nowIso,
      progress
    },
    nextAssignmentState: assignment.nextState
  };
}

function createToken(participantId: string, nowIso: string, random: () => number): string {
  return `${participantId}-${Date.parse(nowIso).toString(36)}-${Math.floor(random() * Number.MAX_SAFE_INTEGER).toString(36)}`;
}
