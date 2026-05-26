import { CONTENT_DIMENSIONS, EXPLORATION_MODULES } from "../domain/types";
import type { DeepSeekModelSettings, DeepSeekUsage, ModelMapRequest, ModelMapResponse } from "./contracts";

const API_URL = "https://api.deepseek.com/chat/completions";
const MAX_ERROR_LENGTH = 180;
const REQUEST_TIMEOUT_MS = 20000;
const DEFAULT_SETTINGS: DeepSeekModelSettings = {
  apiKey: "",
  model: "deepseek-v4-flash",
  maxTokens: 1000,
  disableThinking: true
};

export async function generateMapWithDeepSeek(request: ModelMapRequest, settings: Partial<DeepSeekModelSettings> = {}): Promise<ModelMapResponse> {
  const resolvedSettings = normalizeSettings(settings);
  if (!resolvedSettings.apiKey) {
    return { nodes: [], usedModel: false, error: "Missing API key" };
  }
  if (request.questions.length === 0) {
    return { nodes: [], usedModel: false, error: "No user questions to classify" };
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
        temperature: 0,
        messages: [
          {
            role: "system",
            content:
              "你是论文阅读问题分类器。只输出严格 JSON 对象，不要 Markdown，不要解释。只处理用户原始问题；不要生成导图结构、回答要点、sourceQuote 或 AI 回答摘要。dimension 必须是：概述、方法、实验、结果、讨论、应用。explorationModule 必须是：泛泛概览、聚焦追问、深度剖析、批判评价、拓展迁移。refinedQuestion 是 4-18 字中文短标题，保留问题核心和可识别词，不写答案，不新增结论。"
          },
          {
            role: "user",
            content: JSON.stringify({
              task: "为每个用户原始问题生成双分类和精简问题标题。",
              rules: [
                "每个输入 question 必须输出且最多输出 1 个 node，questionTurnId 必须等于输入 id。",
                "只根据用户问题文本和文献标题分类；不要使用或猜测 AI 回答内容。",
                "dimension 表示论文内容维度：概述=总结/翻译/背景/基本定义；方法=模型/机制/变量/公式/推导/研究方法；实验=实验设计/材料/流程/数据采集；结果=图表/发现/数值/均衡区域/结果解释；讨论=局限/可信度/矛盾/评价/为什么说法成立；应用=现实例子/迁移到其他领域/投资或实践关系。",
                "explorationModule 表示提问方式：泛泛概览=通读总结/翻译/整体理解；聚焦追问=单个概念、术语、参数或句子的定点追问；深度剖析=为什么/如何/机制/关系/推导的深入解释；批判评价=质疑、比较、限制、可信度、是否合理；拓展迁移=生活例子、跨领域应用、后续研究或实践迁移。",
                "refinedQuestion 只精简用户问题，优先保留名词和疑问焦点；不要新增答案、结论或证据；不要写成陈述句。"
              ],
              examples: [
                { text: "什么是公共物品博弈？", dimension: "概述", explorationModule: "聚焦追问", refinedQuestion: "公共物品博弈是什么" },
                { text: "图2中的彩色和灰色区域中的每个点意味着什么？", dimension: "结果", explorationModule: "聚焦追问", refinedQuestion: "图2区域点含义" },
                { text: "生活中有哪些公共物品博弈的例子？", dimension: "应用", explorationModule: "拓展迁移", refinedQuestion: "公共物品博弈例子" },
                { text: "为什么完全背叛也在彩色区域？", dimension: "讨论", explorationModule: "批判评价", refinedQuestion: "完全背叛为何入区" }
              ],
              outputSchema: {
                nodes: [
                  {
                    questionTurnId: "用户问题 id",
                    dimension: "概述|方法|实验|结果|讨论|应用",
                    explorationModule: "泛泛概览|聚焦追问|深度剖析|批判评价|拓展迁移",
                    refinedQuestion: "6-18 字精简问题"
                  }
                ]
              },
              sessionTitle: request.sessionTitle,
              questions: request.questions.map((question) => ({
                id: question.id,
                text: question.text.slice(0, 1200)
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
      nodes: normalizeModelNodes(parsed, new Set(request.questions.map((question) => question.id))),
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
    maxTokens: clampInteger(settings.maxTokens, 256, 2000, DEFAULT_SETTINGS.maxTokens),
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

function normalizeModelNodes(parsed: ModelMapResponse, allowedQuestionIds: ReadonlySet<string>): ModelMapResponse["nodes"] {
  const seen = new Set<string>();
  return (parsed.nodes ?? [])
    .map((node) => ({
      questionTurnId: String(node.questionTurnId ?? "").trim(),
      dimension: node.dimension,
      explorationModule: node.explorationModule,
      refinedQuestion: cleanText(String(node.refinedQuestion ?? ""), 36)
    }))
    .filter((node) => {
      if (!allowedQuestionIds.has(node.questionTurnId)) return false;
      if (!CONTENT_DIMENSIONS.includes(node.dimension)) return false;
      if (!EXPLORATION_MODULES.includes(node.explorationModule)) return false;
      if (!node.refinedQuestion) return false;
      if (seen.has(node.questionTurnId)) return false;
      seen.add(node.questionTurnId);
      return true;
    });
}

function cleanText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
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
