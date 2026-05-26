import { describe, expect, it } from "vitest";
import { createEmptySession, createSource, generateReadingTrailMap } from "./mapGenerator";
import type { NormalizedTurn } from "./types";

describe("generateReadingTrailMap", () => {
  it("creates question-primary nodes with answer key-point children", () => {
    const session = createEmptySession("Attention Is All You Need");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("u1", "user", "这篇论文的方法是什么？", 0),
      turn("a1", "assistant", "## 方法\n- 使用 self-attention\n- 使用多头注意力\n\n整体架构是 encoder-decoder。", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].dimension).toBe("方法");
    expect(result.nodes[0].intent).toBe("看懂");
    expect(result.nodes[0].children.length).toBeGreaterThanOrEqual(2);
    expect(result.nodes[0].children[0].parentId).toBe(result.nodes[0].id);
    expect(result.nodes[0].children[0].sourceRefs[0].rawSnapshot).toBe(result.nodes[0].children[0].rawText);
  });

  it("marks similar repeated questions for confirmation instead of dropping source refs", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const first = generateReadingTrailMap(session, source, [turn("u1", "user", "这篇论文的实验设置是什么？", 0)]);
    const updated = { ...session, nodes: first.nodes };
    const second = generateReadingTrailMap(updated, source, [turn("u2", "user", "这篇论文实验设置是什么？", 1)]);

    expect(second.nodes).toHaveLength(1);
    expect(second.needsConfirmationNodeIds).toContain(second.nodes[0].id);
    expect(second.nodes[0].sourceRefs).toHaveLength(2);
  });

  it("recovers a user-assistant pair when DeepSeek exposes no role markers", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("unknown-question", "unknown", "请解释这篇论文解决什么问题？", 0),
      turn("unknown-answer", "unknown", "- 信息过载\n- 缺少分层阅读", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].sourceRefs[0].turnId).toBe("unknown-question");
    expect(result.nodes[0].children.length).toBeGreaterThan(0);
  });

  it("recovers a user-assistant pair when DeepSeek labels every visible block as assistant", () => {
    const session = createEmptySession("Paper");
    const source = createSource("current-page", "DeepSeek", "https://chat.deepseek.com/a", "conv1");
    const turns: NormalizedTurn[] = [
      turn("assistant-question", "assistant", "请总结它的方法和实验设计。", 0),
      turn("assistant-answer", "assistant", "- 方法：分层索引\n- 实验：对比基线", 1)
    ];

    const result = generateReadingTrailMap(session, source, turns);

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].sourceRefs[0].turnId).toBe("assistant-question");
    expect(result.nodes[0].children.length).toBeGreaterThan(0);
  });
});

function turn(id: string, role: NormalizedTurn["role"], text: string, messageIndex: number): NormalizedTurn {
  return {
    id,
    role,
    text,
    markdown: text,
    createdAt: "2026-05-25T00:00:00.000Z",
    source: {
      url: "https://chat.deepseek.com/a",
      conversationId: "conv1",
      messageIndex,
      messageHash: id
    }
  };
}
