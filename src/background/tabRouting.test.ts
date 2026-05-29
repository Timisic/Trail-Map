import { describe, expect, it } from "vitest";
import { findExistingOptionsTab, optionsUrl, sameDeepSeekConversationTab } from "./tabRouting";

describe("options tab routing", () => {
  const baseUrl = "chrome-extension://tree/pages/options.html";

  it("builds a session-specific options URL", () => {
    expect(optionsUrl(baseUrl, "session:one")).toBe("chrome-extension://tree/pages/options.html?sessionId=session%3Aone");
  });

  it("finds an existing options tab regardless of selected session query", () => {
    const tab = findExistingOptionsTab(
      [
        { id: 1, url: "https://chat.deepseek.com/a/chat/s/abc" },
        { id: 2, url: "chrome-extension://tree/pages/options.html?sessionId=old" }
      ],
      baseUrl
    );

    expect(tab?.id).toBe(2);
  });
});

describe("DeepSeek tab routing", () => {
  it("reuses the same conversation tab even when volatile query params differ", () => {
    expect(
      sameDeepSeekConversationTab(
        "https://chat.deepseek.com/a/chat/s/68d8ffda-0a6f-4a83-9907-4b881ae7cf12?from=reload",
        "https://chat.deepseek.com/a/chat/s/68d8ffda-0a6f-4a83-9907-4b881ae7cf12"
      )
    ).toBe(true);
  });

  it("does not reuse a different conversation slug", () => {
    expect(sameDeepSeekConversationTab("https://chat.deepseek.com/a/chat/s/first", "https://chat.deepseek.com/a/chat/s/second")).toBe(false);
  });
});
