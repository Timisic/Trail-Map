import { COGNITIVE_STAGES, CONTENT_DIMENSIONS } from "../domain/types";
import type { ModelMapRequest, ModelMapResponse } from "./contracts";

const API_URL = "https://api.deepseek.com/chat/completions";
const MAX_ERROR_LENGTH = 180;
const REQUEST_TIMEOUT_MS = 20000;

export async function generateMapWithDeepSeek(request: ModelMapRequest): Promise<ModelMapResponse> {
  if (!__DEEPSEEK_API_KEY__) {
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
        Authorization: `Bearer ${__DEEPSEEK_API_KEY__}`
      },
      body: JSON.stringify({
        model: __DEEPSEEK_MODEL__ || "deepseek-chat",
        response_format: { type: "json_object" },
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "你是一个论文阅读脉络图抽取器。只输出严格 JSON 对象，不要 Markdown，不要代码块，不要解释。不要编造对话里没有的信息。dimension 必须是：概述、方法、实验、结果、讨论、应用。intent 必须是：看懂、理清、评判、会用。把一轮长回答拆成多个横向分支，而不是只给一个概述节点。导图展示文本必须简洁，不要照抄用户长提示词。"
          },
          {
            role: "user",
            content: JSON.stringify({
              task: "从 DeepSeek 文献阅读多轮对话中生成问题主节点和回答要点。",
              extractionRules: [
                "每个用户问题如果对应回答包含多个主题，应输出 3-8 个 nodes，questionTurnId 可以相同。",
                "优先覆盖回答中真实出现的维度：研究问题/贡献用概述，算法/框架/流程用方法，数据/指标/对照用实验，发现/效果用结果，局限/反驳/威胁用讨论，落地/启发/使用场景用应用。",
                "refinedQuestion 写成 8-20 字短分支标题，概括用户意图，不要照抄用户原始提示词，也不要都写成概述。",
                "sourceQuote 必须是助手回答中连续出现的一小段原文，8-80 字，用来精确跳转；不要写摘要。",
                "keyPoints 使用对象数组，每个对象的 text 是导图展示的短要点，sourceQuote 是助手回答中连续出现的一小段原文，8-80 字；text 可以精炼，sourceQuote 必须可在原回答中找到。"
              ],
              outputSchema: {
                nodes: [
                  {
                    questionTurnId: "用户问题 turn id",
                    dimension: "概述|方法|实验|结果|讨论|应用",
                    intent: "看懂|理清|评判|会用",
                    refinedQuestion: "精炼后的问题标题",
                    sourceQuote: "助手回答中的连续短原文",
                    keyPoints: [{ text: "回答中对应该问题的 1-4 个关键要点", sourceQuote: "助手回答中的连续短原文" }]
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

  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    return { nodes: [], usedModel: false, error: "Empty model response" };
  }

  try {
    const parsed = JSON.parse(extractJsonObject(content)) as ModelMapResponse;
    return {
      nodes: normalizeModelNodes(parsed),
      usedModel: true
    };
  } catch (error) {
    return { nodes: [], usedModel: false, error: `Invalid JSON from model: ${error instanceof Error ? error.message : "unknown"}` };
  }
}

function normalizeModelNodes(parsed: ModelMapResponse): ModelMapResponse["nodes"] {
  return (parsed.nodes ?? [])
    .map((node) => ({
      ...node,
      refinedQuestion: String(node.refinedQuestion ?? "").trim(),
      sourceQuote: typeof node.sourceQuote === "string" ? node.sourceQuote.trim() : undefined,
      keyPoints: normalizeKeyPoints(node.keyPoints)
    }))
    .filter(
      (node) =>
        CONTENT_DIMENSIONS.includes(node.dimension) &&
        COGNITIVE_STAGES.includes(node.intent) &&
        typeof node.questionTurnId === "string" &&
        node.questionTurnId.trim().length > 0
    );
}

function normalizeKeyPoints(value: unknown): ModelMapResponse["nodes"][number]["keyPoints"] {
  if (!Array.isArray(value)) return [];
  return value
    .map((point) => {
      if (typeof point === "string") return { text: point.trim() };
      if (!point || typeof point !== "object") return undefined;
      const record = point as { text?: unknown; sourceQuote?: unknown };
      const text = String(record.text ?? "").trim();
      if (!text) return undefined;
      return {
        text,
        sourceQuote: typeof record.sourceQuote === "string" ? record.sourceQuote.trim() : undefined
      };
    })
    .filter((point): point is { text: string; sourceQuote?: string } => Boolean(point?.text));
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
  return text.replace(/\s+/g, " ").slice(0, MAX_ERROR_LENGTH);
}
