import type { ScaleItem, TaskQuestion } from "./types.js";

export const FAMILIARIZATION_MS = 10 * 60 * 1000;
export const VERY_SHORT_RETRIEVAL_MS = 3000;
export const VERY_LONG_RETRIEVAL_MS = 10 * 60 * 1000;

export const READING_STRUCTURE_DIMENSIONS = ["概述与引言", "方法与实验", "数据与结果", "讨论与迁移"] as const;
export const INQUIRY_MODES = ["宽泛概览", "聚焦追问", "剖析批判", "拓展迁移"] as const;

export type ReadingStructureDimension = (typeof READING_STRUCTURE_DIMENSIONS)[number];
export type InquiryMode = (typeof INQUIRY_MODES)[number];

export const SCALE_CHOICES = [
  { value: 1, label: "非常不同意" },
  { value: 2, label: "不同意" },
  { value: 3, label: "一般" },
  { value: 4, label: "同意" },
  { value: 5, label: "非常同意" }
] as const;

export const FAMILIARIZATION_PROMPT = "接下来，您有10分钟时间阅读一段AI辅助阅读文献的对话，请了解并熟悉对话内容。10分钟后，您需要完成4道有关对话的题目，答案均可以在对话中找到。";

export const TASK_QUESTIONS: TaskQuestion[] = [
  {
    id: "q1",
    text: "你在做PPT时，想用一句话概括双人阈值公共物品博弈实验的行为机制",
    instruction: "请在对话页面复制答案后，点击“作答问题”，将答案粘贴至答题框中"
  },
  {
    id: "q2",
    text: "在组会报告中，同门对公共物品博弈的“回报规则”不理解，请用一句话解释",
    instruction: "请在对话页面复制答案后，点击“作答问题”，将答案粘贴至答题框中"
  },
  {
    id: "q3",
    text: "你在给导师讲解这篇文章的结果时，导师不了解图2中“完全合作”的意义，请用一句话说明“完全合作”的内涵。",
    instruction: "请在对话页面复制答案后，点击“作答问题”，将答案粘贴至答题框中"
  },
  {
    id: "q4",
    text: "你在思考这篇文章结果是否可以用在其他领域，想找到关于“基尼系数下降”方面的启示。",
    instruction: "请在对话页面复制答案后，点击“作答问题”，将答案粘贴至答题框中"
  }
];

export const RETROSPECTIVE_SCALE_ITEMS: ScaleItem[] = [
  { id: "retro1", text: "我能很快找到对话中之前讨论过的某个问题" },
  { id: "retro2", text: "寻找历史内容时，我不需要来回滚动很久" },
  { id: "retro3", text: "我几乎没有因为找不到内容而重新提问的需求" },
  { id: "retro4", text: "即使问题分布在对话的不同位置，我也能轻松整合理解" },
  { id: "retro5", text: "我能快速判断每个问题属于什么主题" },
  { id: "retro6", text: "我能快速理解每个问题在整体阅读逻辑中的位置" }
];

export const SUS_SCALE_ITEMS: ScaleItem[] = [
  { id: "sus1", text: "我愿意经常使用这个产品。" },
  { id: "sus2", text: "我认为这个产品没必要这么复杂。" },
  { id: "sus3", text: "我认为这个产品很容易使用。" },
  { id: "sus4", text: "我觉得需要技术支持才能使用这个产品。" },
  { id: "sus5", text: "我觉得产品的功能整合得很好。" },
  { id: "sus6", text: "我觉得产品存在太多不一致之处。" },
  { id: "sus7", text: "我认为大多数人能快速学会使用这个产品。" },
  { id: "sus8", text: "我觉得产品使用起来很麻烦。" },
  { id: "sus9", text: "我在使用过程中感到很自信。" },
  { id: "sus10", text: "使用前我需要学习很多东西。" }
];
