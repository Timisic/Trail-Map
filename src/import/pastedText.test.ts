import { describe, expect, it } from "vitest";
import { parsePastedConversation } from "./pastedText";

describe("parsePastedConversation", () => {
  it("parses role-prefixed pasted conversation text", () => {
    const turns = parsePastedConversation("用户: 方法是什么？\nAssistant: 方法是注意力机制。");

    expect(turns).toHaveLength(2);
    expect(turns[0].role).toBe("user");
    expect(turns[1].role).toBe("assistant");
  });
});
