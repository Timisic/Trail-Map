import { COGNITIVE_STAGES, CONTENT_DIMENSIONS } from "../domain/types";
import type { DeepSeekModelSettings, DeepSeekUsage, ModelMapRequest, ModelMapResponse } from "./contracts";
import { ensureDiscussionCoverage } from "./discussionCoverage";

const API_URL = "https://api.deepseek.com/chat/completions";
const MAX_ERROR_LENGTH = 180;
const REQUEST_TIMEOUT_MS = 20000;
const MAX_MODEL_KEYPOINTS_PER_NODE = 8;
const DEFAULT_SETTINGS: DeepSeekModelSettings = {
  apiKey: "",
  model: "deepseek-v4-flash",
  maxTokens: 1600,
  disableThinking: true
};

export async function generateMapWithDeepSeek(request: ModelMapRequest, settings: Partial<DeepSeekModelSettings> = {}): Promise<ModelMapResponse> {
  const resolvedSettings = normalizeSettings(settings);
  if (!resolvedSettings.apiKey) {
    return { nodes: [], usedModel: false, error: "Missing API key" };
  }

  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resolvedSettings.apiKey}`
      },
      body: JSON.stringify({
        model: resolvedSettings.model,
        response_format: { type: "json_object" },
        thinking: resolvedSettings.disableThinking ? { type: "disabled" } : { type: "enabled" },
        max_tokens: resolvedSettings.maxTokens,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "你是一个论文阅读脉络图抽取器。只输出严格 JSON 对象，不要 Markdown，不要代码块，不要解释。不要编造对话里没有的信息。dimension 必须是：概述、方法、实验、结果、讨论、应用。intent 必须是：看懂、理清、评判、会用。用户问题是主节点；回答要点要多、短、有意义，并且必须能用连续原文 sourceQuote 精确回跳。"
          },
          {
            role: "user",
            content: JSON.stringify({
              task: "从 DeepSeek 文献阅读多轮对话中生成问题主节点和回答要点。",
              extractionRules: [
                "每个用户问题通常输出 1-4 个 node；当回答覆盖多个明确主题时最多 6 个 node。",
                "同一 questionTurnId 下，同一 dimension 最多 2 个 node；相近主题合并，但不要把不同论点过度压缩。",
                "sourceQuote 必须是助手回答中的连续原文，8-100 字；同一个 sourceQuote 不得被多个 nodes 或多个 sibling keyPoints 重复使用。",
                "优先覆盖回答中真实出现的维度：研究问题/贡献用概述，算法/框架/流程用方法，数据/指标/对照用实验，发现/效果用结果，局限/反驳/威胁用讨论，落地/启发/使用场景用应用。",
                "只要回答出现讨论、局限、原因解释、协调失败、未来工作、有效性威胁或公平性反思，必须至少输出 1 个讨论 node；翻译段落里出现 Discussion/讨论 时，不要把它并入概述或方法。",
                "refinedQuestion 写成 6-18 字短标题，表达一个可复盘的论点或子问题；避免寒暄、纯章节名和重复用户原话。",
                "keyPoints 每个 node 3-8 个；每个 text 尽量直接使用或轻微压缩 sourceQuote，承载细节、证据、限定条件、例子或结论。",
                "如果多个候选节点依赖同一句 sourceQuote，只保留最能概括该句的一个 node，其余信息合并进 keyPoints。",
                "低价值内容不输出：寒暄、过渡句、仅改写用户问题的句子、纯章节标题、没有独立信息增量的短语。"
              ],
              outputSchema: {
                nodes: [
                  {
                    questionTurnId: "用户问题 turn id",
                    dimension: "概述|方法|实验|结果|讨论|应用",
                    intent: "看懂|理清|评判|会用",
                    refinedQuestion: "6-18 字短标题",
                    sourceQuote: "助手回答中唯一、连续、可定位的证据原文",
                    keyPoints: [
                      {
                        text: "1 个短的细节/证据/限定条件/例子，尽量贴近原文",
                        sourceQuote: "不得与 sibling 或 parent 完全相同，除非只有一个 keyPoint"
                      }
                    ]
                  }
                ]
              },
              sessionTitle: request.sessionTitle,
              turns: request.turns.map((turn) => ({
                id: turn.id,
                role: turn.role,
                text: turn.text.slice(0, 3000)
              }))
            })
          }
        ]
      })
    });
  } catch (error) {
    return {
      nodes: [],
      usedModel: false,
      error: error instanceof DOMException && error.name === "AbortError" ? "DeepSeek API timeout" : error instanceof Error ? error.message : "DeepSeek API error"
    };
  } finally {
    globalThis.clearTimeout(timeout);
  }

  if (!response.ok) {
    return { nodes: [], usedModel: false, error: `DeepSeek API ${response.status}: ${await safeErrorText(response)}` };
  }

  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }>; usage?: DeepSeekUsagePayload };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    return { nodes: [], usedModel: false, error: "Empty model response", usage: normalizeUsage(data.usage) };
  }

  try {
    const parsed = JSON.parse(extractJsonObject(content)) as ModelMapResponse;
    return {
      nodes: ensureDiscussionCoverage(normalizeModelNodes(parsed), request.turns),
      usedModel: true,
      usage: normalizeUsage(data.usage)
    };
  } catch (error) {
    return { nodes: [], usedModel: false, error: `Invalid JSON from model: ${error instanceof Error ? error.message : "unknown"}`, usage: normalizeUsage(data.usage) };
  }
}

interface DeepSeekUsagePayload {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  prompt_cache_hit_tokens?: number;
  prompt_cache_miss_tokens?: number;
}

function normalizeSettings(settings: Partial<DeepSeekModelSettings>): DeepSeekModelSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...settings,
    apiKey: typeof settings.apiKey === "string" ? settings.apiKey.trim() : DEFAULT_SETTINGS.apiKey,
    model: typeof settings.model === "string" && settings.model.trim() ? settings.model.trim() : DEFAULT_SETTINGS.model,
    maxTokens: clampInteger(settings.maxTokens, 256, 4000, DEFAULT_SETTINGS.maxTokens),
    disableThinking: settings.disableThinking ?? DEFAULT_SETTINGS.disableThinking
  };
}

function normalizeUsage(usage?: DeepSeekUsagePayload): DeepSeekUsage | undefined {
  if (!usage) return undefined;
  return {
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens,
    promptCacheHitTokens: usage.prompt_cache_hit_tokens,
    promptCacheMissTokens: usage.prompt_cache_miss_tokens
  };
}

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(min, Math.min(max, Math.round(numeric)));
}

function normalizeModelNodes(parsed: ModelMapResponse): ModelMapResponse["nodes"] {
  return (parsed.nodes ?? [])
    .map((node) => ({
      ...node,
      refinedQuestion: cleanText(String(node.refinedQuestion ?? ""), 36),
      sourceQuote: typeof node.sourceQuote === "string" ? node.sourceQuote.trim() : undefined,
      keyPoints: normalizeKeyPoints(node.keyPoints, String(node.refinedQuestion ?? ""))
    }))
    .filter(
      (node) =>
        CONTENT_DIMENSIONS.includes(node.dimension) &&
        COGNITIVE_STAGES.includes(node.intent) &&
        typeof node.questionTurnId === "string" &&
        node.questionTurnId.trim().length > 0 &&
        node.refinedQuestion.length > 0
    );
}

function normalizeKeyPoints(value: unknown, parentTitle: string): ModelMapResponse["nodes"][number]["keyPoints"] {
  if (!Array.isArray(value)) return [];
  const parentKey = semanticKey(parentTitle);
  const seen = new Set<string>();
  return value
    .map((point) => {
      if (typeof point === "string") return { text: cleanText(point, 80) };
      if (!point || typeof point !== "object") return undefined;
      const record = point as { text?: unknown; sourceQuote?: unknown };
      const text = String(record.text ?? "").trim();
      if (!text) return undefined;
      return {
        text: cleanText(text, 80),
        sourceQuote: typeof record.sourceQuote === "string" ? record.sourceQuote.trim() : undefined
      };
    })
    .filter((point): point is { text: string; sourceQuote?: string } => {
      if (!point?.text) return false;
      const key = semanticKey(point.sourceQuote ?? point.text);
      if (key.length < 2 || key === parentKey || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_MODEL_KEYPOINTS_PER_NODE);
}

function cleanText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function semanticKey(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/[，。！？；：、,.!?;:()[\]（）【】"'“”‘’]/g, "")
    .trim()
    .toLowerCase();
}

function extractJsonObject(content: string): string {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return content.trim();
  return content.slice(start, end + 1);
}

async function safeErrorText(response: Response): Promise<string> {
  const text = await response.text();
  return formatDeepSeekErrorText(text);
}

export function formatDeepSeekErrorText(text: string): string {
  try {
    const parsed = JSON.parse(text) as { message?: unknown; code?: unknown; type?: unknown };
    const message = typeof parsed.message === "string" ? parsed.message.trim() : "";
    const code = typeof parsed.code === "string" ? parsed.code.trim() : "";
    const type = typeof parsed.type === "string" ? parsed.type.trim() : "";
    const label = code || type;
    if (message && label) return `${message} (${label})`.slice(0, MAX_ERROR_LENGTH);
    if (message) return message.slice(0, MAX_ERROR_LENGTH);
  } catch {
    // Fall back to compact raw text below.
  }
  return text.replace(/\s+/g, " ").slice(0, MAX_ERROR_LENGTH);
}
