import { describe, expect, it } from "vitest";
import { ensureDiscussionCoverage } from "./discussionCoverage";
import type { ModelMapResponse } from "./contracts";
import type { NormalizedTurn } from "../domain/types";

describe("ensureDiscussionCoverage", () => {
  it("adds a discussion node when the answer has discussion evidence but the model missed it", () => {
    const nodes: ModelMapResponse["nodes"] = [
      {
        questionTurnId: "u1",
        dimension: "方法",
        intent: "理清",
        refinedQuestion: "实验设计方式",
        sourceQuote: "材料与方法：1692名参与者",
        keyPoints: []
      }
    ];

    const covered = ensureDiscussionCoverage(nodes, [
      turn("u1", "user", "翻译第8-9页。", 0),
      turn("a1", "assistant", "讨论：合作动机因博弈变体而异，线性博弈由互惠驱动。材料与方法：1692名参与者。", 1)
    ]);

    expect(covered.map((node) => node.dimension)).toEqual(["方法", "讨论"]);
    expect(covered[1]).toMatchObject({
      questionTurnId: "u1",
      intent: "评判",
      sourceQuote: "讨论：合作动机因博弈变体而异，线性博弈由互惠驱动。"
    });
  });

  it("does not duplicate an existing discussion branch", () => {
    const nodes: ModelMapResponse["nodes"] = [
      {
        questionTurnId: "u1",
        dimension: "讨论",
        intent: "评判",
        refinedQuestion: "样本局限",
        sourceQuote: "局限是样本较小。",
        keyPoints: []
      }
    ];

    expect(ensureDiscussionCoverage(nodes, [turn("u1", "user", "有什么局限？", 0), turn("a1", "assistant", "局限是样本较小。", 1)])).toHaveLength(1);
  });
});

function turn(id: string, role: NormalizedTurn["role"], text: string, messageIndex: number): NormalizedTurn {
  return {
    id,
    role,
    text,
    createdAt: "2026-05-26T00:00:00.000Z",
    source: {
      url: "https://chat.deepseek.com/a/chat/s/test",
      conversationId: "conv",
      messageIndex,
      messageHash: id
    }
  };
}
