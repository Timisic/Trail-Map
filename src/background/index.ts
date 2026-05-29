import { generateMapWithDeepSeek } from "../model/deepseekClient";
import type { GenerateMapMessage } from "../model/contracts";
import type { SourceLocator, TextAnchorSelector } from "../domain/types";
import type { SourceJumpScrollBehavior } from "../deepseek/adapter";
import { findExistingOptionsTab, optionsUrl, sameDeepSeekConversationTab } from "./tabRouting";
import { createDefaultRepository } from "../storage/repository";

const repo = createDefaultRepository();

interface OpenOptionsMessage {
  type: "OPEN_OPTIONS";
  payload?: { sessionId?: string };
}

interface JumpToSourceMessage {
  type: "JUMP_TO_SOURCE";
  payload: { locator: SourceLocator; textQuote?: string; textAnchor?: TextAnchorSelector; scrollBehavior?: SourceJumpScrollBehavior };
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setTitle({ title: "Reading Trail Map" });
});

chrome.runtime.onMessage.addListener((message: GenerateMapMessage | OpenOptionsMessage | JumpToSourceMessage | { type?: string }, _sender, sendResponse) => {
  if (message?.type === "OPEN_OPTIONS") {
    const sessionId = (message as OpenOptionsMessage).payload?.sessionId;
    void openOrReuseOptions(sessionId);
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
    void generateModelMap(message.payload)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({ nodes: [], usedModel: false, error: error instanceof Error ? error.message : "Unknown model error" });
      });
    return true;
  }
  return false;
});

async function openOrReuseOptions(sessionId?: string): Promise<void> {
  const baseUrl = chrome.runtime.getURL("pages/options.html");
  const url = optionsUrl(baseUrl, sessionId);
  const existing = findExistingOptionsTab(await chrome.tabs.query({}), baseUrl);
  if (existing?.id) {
    await chrome.tabs.update(existing.id, { active: true, url });
    if (existing.windowId !== undefined) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url });
}

async function generateModelMap(payload: GenerateMapMessage["payload"]) {
  const settings = await repo.getModelSettings();
  const response = await generateMapWithDeepSeek(payload, settings);
  if (response.usage) {
    await repo.saveLastModelUsage(response.usage);
  }
  return response;
}

async function jumpToSource(payload: JumpToSourceMessage["payload"]): Promise<{ ok: boolean; tabId?: number; error?: string }> {
  const targetUrl = payload.locator.url;
  const tabs = await chrome.tabs.query({ url: ["https://chat.deepseek.com/*", "https://*.deepseek.com/*"] });
  const existing = tabs.find((tab) => Boolean(tab.url && sameDeepSeekConversationTab(tab.url, targetUrl)));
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
          messageIndex: payload.locator.messageIndex,
          textQuote: payload.textQuote || payload.locator.textQuote,
          textAnchor: payload.textAnchor,
          scrollBehavior: payload.scrollBehavior ?? "if-needed"
        }
      });
    } catch (error) {
      await sleep(250);
      if (attempt === 7) return { ok: false, error: error instanceof Error ? error.message : "Content script unavailable" };
    }
  }
  return { ok: false, error: "Content script unavailable" };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

function isGenerateMapMessage(message: GenerateMapMessage | { type?: string } | undefined): message is GenerateMapMessage {
  return message?.type === "CLASSIFY_QUESTIONS_WITH_MODEL";
}
