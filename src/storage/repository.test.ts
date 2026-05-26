import { describe, expect, it } from "vitest";
import { createEmptySession, createSource, generateReadingTrailMap } from "../domain/mapGenerator";
import { InMemoryStorageDriver, LiteratureRepository } from "./repository";
import type { NormalizedTurn, ReadingTrailNode } from "../domain/types";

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

  it("repairs a stored legacy session in place", async () => {
    const repo = new LiteratureRepository(new InMemoryStorageDriver());
    const session = createEmptySession("Legacy");
    const legacy: ReadingTrailNode = {
      id: "overview",
      type: "question",
      dimension: "概述",
      intent: "看懂",
      state: "已完成",
      title: "overview",
      rawText: "overview",
      refinedText: "overview",
      sourceRefs: [],
      children: [
        {
          id: "method-child",
          type: "answer-key-point",
          parentId: "overview",
          dimension: "方法",
          intent: "理清",
          state: "已完成",
          title: "method",
          rawText: "method",
          refinedText: "method",
          sourceRefs: [],
          children: [],
          starred: false,
          annotation: "",
          deleted: false,
          userEditedFields: [],
          createdAt: "2026-05-26T00:00:00.000Z",
          updatedAt: "2026-05-26T00:00:00.000Z"
        }
      ],
      starred: false,
      annotation: "",
      deleted: false,
      userEditedFields: [],
      createdAt: "2026-05-26T00:00:00.000Z",
      updatedAt: "2026-05-26T00:00:00.000Z"
    };

    await repo.upsertSession({ ...session, nodes: [legacy] });
    const repaired = await repo.repairSession(session.id);
    const stored = await repo.getSession(session.id);

    expect(repaired?.report.promotedCrossDimensionChildren).toBe(1);
    expect(stored?.nodes.map((node) => node.dimension)).toEqual(["概述"]);
    expect(stored?.nodes[0].children).toEqual([]);
    expect(stored?.nodes[0].answerContexts?.[0].text).toBe("method");
  });

  it("keeps model settings in local storage with safe low-cost defaults", async () => {
    const repo = new LiteratureRepository(new InMemoryStorageDriver());

    expect(await repo.getModelSettings()).toMatchObject({
      apiKey: "",
      model: "deepseek-v4-flash",
      maxTokens: 1000,
      disableThinking: true
    });

    await repo.saveModelSettings({ apiKey: " sk-test ", model: "deepseek-v4-pro", maxTokens: 99999, disableThinking: false });
    await repo.saveLastModelUsage({ promptCacheHitTokens: 8, promptCacheMissTokens: 2, completionTokens: 3 });
    const stored = await repo.getModelSettings();

    expect(stored.apiKey).toBe("sk-test");
    expect(stored.maxTokens).toBe(2000);
    expect(stored.lastUsage).toMatchObject({ promptCacheHitTokens: 8, promptCacheMissTokens: 2, completionTokens: 3 });
  });
});
