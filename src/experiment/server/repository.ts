import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInitialAssignmentState } from "../assignment.js";
import { createParticipantRecord } from "../records.js";
import type { AssignmentState, ParticipantProfile, ParticipantRecord, ValidDataStatus } from "../types.js";

export class JsonExperimentRepository {
  private writeChain: Promise<unknown> = Promise.resolve();

  constructor(private readonly dataDir: string) {}

  async register(profile: ParticipantProfile, nowIso = new Date().toISOString(), random: () => number = Math.random): Promise<ParticipantRecord> {
    return this.withWriteLock(async () => {
      await this.ensureDirs();
      const assignmentState = await this.readAssignmentState();
      const { record, nextAssignmentState } = createParticipantRecord(profile, assignmentState, nowIso, random);
      await this.writeParticipant(record);
      await this.writeAssignmentState(nextAssignmentState);
      return record;
    });
  }

  async getParticipant(participantId: string): Promise<ParticipantRecord | undefined> {
    await this.ensureDirs();
    try {
      return JSON.parse(await readFile(this.participantPath(participantId), "utf8")) as ParticipantRecord;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  async listParticipants(): Promise<ParticipantRecord[]> {
    await this.ensureDirs();
    const files = await readdir(this.participantsDir()).catch(() => []);
    const records = await Promise.all(files.filter((file) => file.endsWith(".json")).map(async (file) => {
      return JSON.parse(await readFile(join(this.participantsDir(), file), "utf8")) as ParticipantRecord;
    }));
    return records.sort((a, b) => a.registeredAt.localeCompare(b.registeredAt));
  }

  async saveParticipant(record: ParticipantRecord): Promise<ParticipantRecord> {
    return this.withWriteLock(async () => {
      await this.ensureDirs();
      await this.writeParticipant(record);
      return record;
    });
  }

  async updateValidity(participantId: string, validDataStatus: ValidDataStatus, nowIso = new Date().toISOString()): Promise<ParticipantRecord> {
    return this.withWriteLock(async () => {
      const record = await this.getParticipant(participantId);
      if (!record) throw new Error("participant_not_found");
      const next = { ...record, validDataStatus, updatedAt: nowIso };
      await this.writeParticipant(next);
      return next;
    });
  }

  private async withWriteLock<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.writeChain.then(operation, operation);
    this.writeChain = next.catch(() => undefined);
    return next;
  }

  private async ensureDirs(): Promise<void> {
    await mkdir(this.participantsDir(), { recursive: true });
  }

  private async readAssignmentState(): Promise<AssignmentState> {
    try {
      return JSON.parse(await readFile(this.assignmentPath(), "utf8")) as AssignmentState;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return createInitialAssignmentState();
      throw error;
    }
  }

  private async writeAssignmentState(state: AssignmentState): Promise<void> {
    await writeFile(this.assignmentPath(), JSON.stringify(state, null, 2));
  }

  private async writeParticipant(record: ParticipantRecord): Promise<void> {
    await writeFile(this.participantPath(record.participantId), JSON.stringify(record, null, 2));
  }

  private participantsDir(): string {
    return join(this.dataDir, "participants");
  }

  private participantPath(participantId: string): string {
    return join(this.participantsDir(), `${participantId}.json`);
  }

  private assignmentPath(): string {
    return join(this.dataDir, "assignment.json");
  }
}
