import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { createExperimentServer } from "./http";

const dirs: string[] = [];
async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), "tree-mvp-http-"));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("experiment HTTP service", () => {
  it("registers, resumes, protects admin, and exports CSV", async () => {
    const dataDir = await tempDir();
    const staticDir = await tempDir();
    const server = createExperimentServer({ dataDir, staticDir, adminPasscode: "secret", now: () => "2026-01-01T00:00:00.000Z" });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing address");
    const base = `http://127.0.0.1:${address.port}`;
    try {
      const health = await fetch(`${base}/api/health`);
      expect(health.status).toBe(200);
      expect(await health.json()).toMatchObject({ service: "tree-mvp-experiment", ok: true });

      const registration = await fetch(`${base}/api/participants`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile: { nickname: "小王", gender: "男", age: 22, major: "心理学" } })
      });
      expect(registration.status).toBe(201);
      const body = await registration.json() as { participant: { participantId: string }; participantToken: string };
      expect(body.participant.participantId).toMatch(/^P\d{3}$/);

      const forbidden = await fetch(`${base}/api/admin/participants`);
      expect(forbidden.status).toBe(403);

      const admin = await fetch(`${base}/api/admin/participants`, { headers: { "x-admin-passcode": "secret" } });
      expect(admin.status).toBe(200);
      expect((await admin.json() as { participants: unknown[] }).participants).toHaveLength(1);

      const resume = await fetch(`${base}/api/participants/${body.participant.participantId}`, { headers: { "x-participant-token": body.participantToken } });
      expect(resume.status).toBe(200);

      const tokenlessResume = await fetch(`${base}/api/participants/resume`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ participantId: body.participant.participantId.toLowerCase() })
      });
      expect(tokenlessResume.status).toBe(200);
      expect(await tokenlessResume.json()).toMatchObject({
        participant: { participantId: body.participant.participantId },
        participantToken: body.participantToken
      });

      const missingResume = await fetch(`${base}/api/participants/resume`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ participantId: "P999" })
      });
      expect(missingResume.status).toBe(404);

      const invalidResume = await fetch(`${base}/api/participants/resume`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ participantId: "01" })
      });
      expect(invalidResume.status).toBe(400);

      const csv = await fetch(`${base}/api/admin/export/analysis.csv`, { headers: { "x-admin-passcode": "secret" } });
      expect(csv.headers.get("content-type")).toContain("text/csv");
      expect(await csv.text()).toContain("participantId,condition");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
  it("serves organized page entries through legacy experiment URLs", async () => {
    const dataDir = await tempDir();
    const staticDir = await tempDir();
    await mkdir(join(staticDir, "pages"), { recursive: true });
    await writeFile(join(staticDir, "pages", "experiment.html"), "<!doctype html><title>AI 阅读对话实验平台</title>");
    const server = createExperimentServer({ dataDir, staticDir, adminPasscode: "secret" });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing address");
    const base = `http://127.0.0.1:${address.port}`;
    try {
      for (const path of ["/", "/experiment.html", "/admin"]) {
        const response = await fetch(`${base}${path}`);
        expect(response.status).toBe(200);
        expect(await response.text()).toContain("AI 阅读对话实验平台");
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

});
