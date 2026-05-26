import { describe, expect, it } from "vitest";
import { createEmptySession, createSource, generateReadingTrailMap } from "../domain/mapGenerator";
import { InMemoryStorageDriver, LiteratureRepository } from "./repository";
import type { NormalizedTurn } from "../domain/types";

describe("LiteratureRepository", () => {
  it("persists sessions and removes raw snapshots while preserving map structure", async () => {
    const repo = new LiteratureRepository(new InMemoryStorageDriver());
    const session = createEmptySession("Local First");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv");
    const turn: NormalizedTurn = {
      id: "u1",
      role: "user",
      text: "概述是什么？",
      createdAt: "2026-05-25T00:00:00.000Z",
      source: { url: "https://chat.deepseek.com/a", conversationId: "conv", messageIndex: 0, messageHash: "u1" }
    };
    const withNodes = { ...session, sources: [source], nodes: generateReadingTrailMap(session, source, [turn]).nodes };

    await repo.upsertSession(withNodes);
    expect(await repo.getSession(session.id)).toBeTruthy();

    const cleaned = await repo.removeRawSnapshots(session.id);
    expect(cleaned?.nodes).toHaveLength(1);
    expect(cleaned?.nodes[0].sourceRefs[0].rawSnapshot).toBeUndefined();
    expect(cleaned?.nodes[0].sourceRefs[0].textAnchor).toBeUndefined();

    await repo.deleteSession(session.id);
    expect(await repo.listSessions()).toHaveLength(0);
  });
});
