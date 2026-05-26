import { describe, expect, it } from "vitest";
import { createEmptySession, createSource, generateReadingTrailMap } from "../domain/mapGenerator";
import { exportSessionMarkdown } from "./markdown";
import type { NormalizedTurn } from "../domain/types";

describe("exportSessionMarkdown", () => {
  it("emits a five-module hierarchy with dimension metadata and source links", () => {
    const session = createEmptySession("测试论文");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv");
    const turn: NormalizedTurn = {
      id: "u1",
      role: "user",
      text: "方法是什么？",
      createdAt: "2026-05-25T00:00:00.000Z",
      source: { url: "https://chat.deepseek.com/a", conversationId: "conv", messageIndex: 0, messageHash: "u1" }
    };
    const nodes = generateReadingTrailMap(session, source, [turn]).nodes.map((node) => ({
      ...node,
      answerContexts: [{ turnId: "a1", text: "这是 AI 回答，不应该出现在导出内容中。" }]
    }));
    const markdown = exportSessionMarkdown({ ...session, sources: [source], nodes });

    expect(markdown).toContain("# 测试论文");
    expect(markdown).toContain("## 泛泛概览");
    expect(markdown).toContain("## 拓展迁移");
    expect(markdown).toContain("维度:方法");
    expect(markdown).toContain("来源: https://chat.deepseek.com/a#u1");
    expect(markdown).not.toContain("这是 AI 回答");
    expect(markdown).not.toContain("回答上下文");
  });
});
