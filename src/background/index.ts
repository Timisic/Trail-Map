import { generateMapWithDeepSeek } from "../model/deepseekClient";
import type { GenerateMapMessage } from "../model/contracts";
import type { SourceLocator, TextAnchorSelector } from "../domain/types";

interface OpenOptionsMessage {
  type: "OPEN_OPTIONS";
  payload?: { sessionId?: string };
}

interface JumpToSourceMessage {
  type: "JUMP_TO_SOURCE";
  payload: { locator: SourceLocator; textQuote?: string; textAnchor?: TextAnchorSelector };
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setTitle({ title: "Tree MVP" });
});

chrome.runtime.onMessage.addListener((message: GenerateMapMessage | OpenOptionsMessage | JumpToSourceMessage | { type?: string }, _sender, sendResponse) => {
  if (message?.type === "OPEN_OPTIONS") {
    const sessionId = (message as OpenOptionsMessage).payload?.sessionId;
    const url = chrome.runtime.getURL(`options.html${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ""}`);
    void chrome.tabs.create({ url });
    return false;
  }
  if (message?.type === "JUMP_TO_SOURCE") {
    void jumpToSource((message as JumpToSourceMessage).payload)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : "Unknown jump error" });
      });
    return true;
  }
  if (isGenerateMapMessage(message)) {
    void generateMapWithDeepSeek(message.payload)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({ nodes: [], usedModel: false, error: error instanceof Error ? error.message : "Unknown model error" });
      });
    return true;
  }
  return false;
});

async function jumpToSource(payload: JumpToSourceMessage["payload"]): Promise<{ ok: boolean; tabId?: number; error?: string }> {
  const targetUrl = payload.locator.url;
  const tabs = await chrome.tabs.query({ url: ["https://chat.deepseek.com/*", "https://*.deepseek.com/*"] });
  const targetPath = safePath(targetUrl);
  const existing = tabs.find((tab) => tab.url === targetUrl || (tab.url && safePath(tab.url) === targetPath));
  const tab = existing?.id
    ? await chrome.tabs.update(existing.id, { active: true })
    : await chrome.tabs.create({ url: targetUrl, active: true });
  if (!tab?.id) return { ok: false, error: "No target tab id" };
  const response = await sendJumpMessage(tab.id, payload);
  return { ok: Boolean(response?.ok), tabId: tab.id, error: response?.error };
}

async function sendJumpMessage(tabId: number, payload: JumpToSourceMessage["payload"]): Promise<{ ok?: boolean; error?: string } | undefined> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await chrome.tabs.sendMessage(tabId, {
        type: "TREE_MVP_JUMP_TO_LOCATOR",
        payload: {
          selector: payload.locator.selector,
          textQuote: payload.textQuote || payload.locator.textQuote,
          textAnchor: payload.textAnchor
        }
      });
    } catch (error) {
      await sleep(250);
      if (attempt === 7) return { ok: false, error: error instanceof Error ? error.message : "Content script unavailable" };
    }
  }
  return { ok: false, error: "Content script unavailable" };
}

function safePath(value: string): string {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}${url.search}`;
  } catch {
    return value;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

function isGenerateMapMessage(message: GenerateMapMessage | { type?: string } | undefined): message is GenerateMapMessage {
  return message?.type === "GENERATE_MAP_WITH_MODEL";
}
