import { mockConversation } from "../mockDeepseek/fixture-5rg51ibx2pl7gnkt2f.js";
import type { ReadingStructureDimension, InquiryMode } from "./config.js";

export interface ExperimentQuestionNode {
  id: string;
  turnId: string;
  title: string;
  refinedTitle?: string;
  dimension: ReadingStructureDimension;
  inquiryMode: InquiryMode;
}

export interface ExperimentConversation {
  id: string;
  title: string;
  sourceUrl: string;
  file: { name: string; size: string };
  turns: typeof mockConversation.turns;
  questions: ExperimentQuestionNode[];
}

const QUESTION_OVERRIDES: Record<string, { dimension: ReadingStructureDimension; inquiryMode: InquiryMode }> = {
  "什么是公共物品博弈？": { dimension: "方法与实验", inquiryMode: "聚焦追问" },
  "生活中有哪些公共物品博弈的例子？": { dimension: "讨论与迁移", inquiryMode: "拓展迁移" },
  "总结文章内容": { dimension: "概述与引言", inquiryMode: "宽泛概览" },
  "翻译文章摘要": { dimension: "概述与引言", inquiryMode: "宽泛概览" },
  "文章提出问题的思路与逻辑是什么": { dimension: "概述与引言", inquiryMode: "剖析批判" },
  "简要列出文章的实验结果": { dimension: "数据与结果", inquiryMode: "宽泛概览" },
  "文章讨论部分讲了什么？理论意义和实践意义是什么？": { dimension: "讨论与迁移", inquiryMode: "宽泛概览" },
  "为什么完全背叛也在彩色区域？": { dimension: "数据与结果", inquiryMode: "剖析批判" },
  "什么是均衡点？": { dimension: "方法与实验", inquiryMode: "聚焦追问" },
  "图2中的彩色和灰色区域中的每个点意味着什么？": { dimension: "数据与结果", inquiryMode: "聚焦追问" },
  "模拟时会用到真人数据吗？": { dimension: "方法与实验", inquiryMode: "聚焦追问" },
  "阈值博弈中，参与者是否知道需要达到的阈值是多少？是否清楚对方的生产力和资源？": { dimension: "方法与实验", inquiryMode: "剖析批判" },
  "为什么阈值博弈“总体而言，这些结果表明了不平等资源禀赋的负面影响，无论它们是否与参与者的生产力对齐。”基尼系数明明也下降了": { dimension: "数据与结果", inquiryMode: "剖析批判" },
  "文章和风险投资有什么关系？": { dimension: "讨论与迁移", inquiryMode: "拓展迁移" },
  "这篇研究对于股票、基金投资者有什么启示？": { dimension: "讨论与迁移", inquiryMode: "拓展迁移" }
};

export const experimentConversation: ExperimentConversation = {
  ...mockConversation,
  turns: mockConversation.turns.filter((turn) => !["turn-01", "turn-02"].includes(turn.id)),
  questions: mockConversation.questions
    .filter((question) => question.turnId !== "turn-01")
    .map((question) => {
      const override = QUESTION_OVERRIDES[question.title];
      if (!override) throw new Error(`Missing experiment taxonomy for question: ${question.title}`);
      return { ...question, ...override };
    })
};
