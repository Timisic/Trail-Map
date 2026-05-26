import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDeepSeekErrorText, generateMapWithDeepSeek } from "./deepseekClient";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("formatDeepSeekErrorText", () => {
  it("turns DeepSeek JSON errors into a readable local-fallback reason", () => {
    expect(
      formatDeepSeekErrorText('{"message":"Insufficient Balance","type":"unknown_error","param":null,"code":"invalid_request_error"}')
    ).toBe("Insufficient Balance (invalid_request_error)");
  });
});

describe("generateMapWithDeepSeek request safety", () => {
  it("does not call the API when no runtime API key is configured", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    const result = await generateMapWithDeepSeek({ sessionTitle: "paper", questions: [] });

    expect(result.usedModel).toBe(false);
    expect(result.error).toBe("Missing API key");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses runtime settings to disable thinking, cap output, and record usage", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ nodes: [] }) } }],
          usage: {
            prompt_tokens: 10,
            completion_tokens: 5,
            total_tokens: 15,
            prompt_cache_hit_tokens: 7,
            prompt_cache_miss_tokens: 3
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const result = await generateMapWithDeepSeek(
      { sessionTitle: "paper", questions: [{ id: "u1", text: "方法是什么？" }] },
      { apiKey: "runtime-key", model: "deepseek-v4-flash", maxTokens: 1200, disableThinking: true }
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));

    expect(body.model).toBe("deepseek-v4-flash");
    expect(body.thinking).toEqual({ type: "disabled" });
    expect(body.max_tokens).toBe(1200);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "Bearer runtime-key" });
    expect(result.usage).toMatchObject({ promptCacheHitTokens: 7, promptCacheMissTokens: 3, completionTokens: 5 });
  });
});


describe("generateMapWithDeepSeek input minimization", () => {
  it("sends only user questions, not turns or assistant answers", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ nodes: [] }) } }] }), { status: 200, headers: { "Content-Type": "application/json" } })
    );

    await generateMapWithDeepSeek(
      { sessionTitle: "paper", questions: [{ id: "u1", text: "方法是什么？" }] },
      { apiKey: "runtime-key", model: "deepseek-v4-flash", maxTokens: 1200, disableThinking: true }
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    const userPayload = JSON.parse(body.messages[1].content);

    expect(userPayload.questions).toEqual([{ id: "u1", text: "方法是什么？" }]);
    expect(userPayload.turns).toBeUndefined();
  });
});
