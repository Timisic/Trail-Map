import type { ModelMapResponse } from "./contracts";
import type { NormalizedTurn } from "../domain/types";

const DISCUSSION_SIGNAL =
  /讨论|局限|不足|未来|启示|假设|边界|威胁|反驳|可信|合理|原因|协调失败|公平|discussion|limitation|future work|threat|validity|coordination failure/i;

export function ensureDiscussionCoverage(nodes: ModelMapResponse["nodes"], turns: NormalizedTurn[]): ModelMapResponse["nodes"] {
  const coveredQuestionIds = new Set(nodes.filter((node) => node.dimension === "讨论").map((node) => node.questionTurnId));
  const additions: ModelMapResponse["nodes"] = [];

  for (const turn of turns) {
    if (turn.role !== "assistant") continue;
    const quote = firstDiscussionQuote(turn.text);
    if (!quote) continue;
    const question = previousUserTurn(turns, turn);
    if (!question || coveredQuestionIds.has(question.id)) continue;
    coveredQuestionIds.add(question.id);
    additions.push({
      questionTurnId: question.id,
      dimension: "讨论",
      intent: "评判",
      refinedQuestion: discussionTitle(quote),
      sourceQuote: quote,
      keyPoints: [{ text: discussionPointText(quote), sourceQuote: quote }]
    });
  }

  return additions.length > 0 ? [...nodes, ...additions] : nodes;
}

function firstDiscussionQuote(text: string): string | undefined {
  const segments = text
    .split(/\n+|(?<=[。！？!?；;])\s*/)
    .map((segment) => segment.replace(/\s+/g, " ").trim())
    .filter((segment) => segment.length >= 8);
  const segment = segments.find((item) => DISCUSSION_SIGNAL.test(item));
  if (!segment) return undefined;
  return segment.length > 120 ? segment.slice(0, 120) : segment;
}

function previousUserTurn(turns: NormalizedTurn[], assistantTurn: NormalizedTurn): NormalizedTurn | undefined {
  const index = turns.findIndex((turn) => turn.id === assistantTurn.id);
  if (index <= 0) return undefined;
  return turns.slice(0, index).reverse().find((turn) => turn.role === "user");
}

function discussionTitle(quote: string): string {
  const cleaned = discussionPointText(quote)
    .replace(/^讨论[：:]\s*/, "")
    .replace(/^局限[：:]\s*/, "")
    .replace(/^原因[：:]\s*/, "")
    .trim();
  return cleaned.length > 18 ? cleaned.slice(0, 18) : cleaned;
}

function discussionPointText(quote: string): string {
  return quote.replace(/\s+/g, " ").trim().slice(0, 80);
}
