import { makeId } from "../domain/hash";
import type { NormalizedTurn } from "../domain/types";

export function parsePastedConversation(text: string, url = "pasted://conversation"): NormalizedTurn[] {
  const blocks = text
    .split(/\n(?=(?:用户|User|我|AI|Assistant|DeepSeek)[:：])/i)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.map((block, index) => {
    const role = /^(用户|User|我)[:：]/i.test(block) ? "user" : /^(AI|Assistant|DeepSeek)[:：]/i.test(block) ? "assistant" : "unknown";
    const clean = block.replace(/^(用户|User|我|AI|Assistant|DeepSeek)[:：]\s*/i, "").trim();
    const messageHash = makeId("msg", `${index}:${clean}`);
    return {
      id: messageHash,
      role,
      text: clean,
      markdown: clean,
      createdAt: new Date().toISOString(),
      source: {
        url,
        conversationId: "pasted",
        messageIndex: index,
        messageHash,
        textQuote: clean.slice(0, 80)
      }
    };
  });
}
