import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { JsonExperimentRepository } from "./repository.js";

const dirs: string[] = [];
async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), "tree-mvp-exp-"));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("JSON experiment repository", () => {
  it("persists one participant per file and resumes records", async () => {
    const repo = new JsonExperimentRepository(await tempDir());
    const record = await repo.register({ nickname: "小王", gender: "男", age: 22, major: "心理学" }, "2026-01-01T00:00:00.000Z", () => 0.1);
    const resumed = await repo.getParticipant(record.participantId);
    expect(resumed?.participantId).toBe(record.participantId);
    expect(await repo.listParticipants()).toHaveLength(1);
  });

  it("serializes concurrent registrations through repository writes", async () => {
    const repo = new JsonExperimentRepository(await tempDir());
    await Promise.all([
      repo.register({ nickname: "A", gender: "男", age: 20, major: "心理学" }, "2026-01-01T00:00:00.000Z", () => 0.1),
      repo.register({ nickname: "B", gender: "女", age: 21, major: "人机交互" }, "2026-01-01T00:00:01.000Z", () => 0.9)
    ]);
    const records = await repo.listParticipants();
    expect(records).toHaveLength(2);
    expect(new Set(records.map((record) => record.condition))).toEqual(new Set(["no-plugin", "plugin"]));
  });

  it("updates validity status", async () => {
    const repo = new JsonExperimentRepository(await tempDir());
    const record = await repo.register({ nickname: "A", gender: "男", age: 20, major: "心理学" }, "2026-01-01T00:00:00.000Z", () => 0.1);
    const updated = await repo.updateValidity(record.participantId, "valid", "2026-01-01T00:01:00.000Z");
    expect(updated.validDataStatus).toBe("valid");
  });
});
