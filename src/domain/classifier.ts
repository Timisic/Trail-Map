import { COGNITIVE_STAGES, CONTENT_DIMENSIONS, type CognitiveStage, type ContentDimension } from "./types";

const dimensionRules: Array<[ContentDimension, RegExp]> = [
  ["讨论", /讨论|局限|不足|可信|合理|为什么|原因|公平|协调失败|未来工作|边界|威胁|反驳|limitation|discussion|why|convincing|valid|future work|threat/i],
  ["方法", /方法|模型|算法|架构|公式|损失|训练|机制|how|method|model|algorithm|architecture/i],
  ["实验", /实验|数据集|设置|基线|消融|指标|复现|dataset|baseline|ablation|metric|experiment/i],
  ["结果", /结果|表现|性能|提升|下降|表格|图\d*|accuracy|result|performance|table|figure/i],
  ["应用", /应用|使用|迁移|改进|落地|场景|怎么用|apply|application|adapt|improve/i],
  ["概述", /背景|摘要|贡献|是什么|解决什么|overview|abstract|contribution|problem/i]
];

const intentRules: Array<[CognitiveStage, RegExp]> = [
  ["评判", /是否|可信|合理|局限|缺陷|对比|优缺点|critic|convincing|valid|limitation/i],
  ["会用", /怎么用|复现|实现|迁移|应用|改进|落地|adapt|apply|implement|reproduce/i],
  ["理清", /为什么|如何|怎么|关系|流程|机制|推导|how|why|pipeline|mechanism/i],
  ["看懂", /是什么|解释|含义|定义|概念|公式|术语|what|explain|definition/i]
];

export function classifyDimension(text: string): ContentDimension {
  return dimensionRules.find(([, rule]) => rule.test(text))?.[0] ?? CONTENT_DIMENSIONS[0];
}

export function classifyIntent(text: string): CognitiveStage {
  return intentRules.find(([, rule]) => rule.test(text))?.[0] ?? COGNITIVE_STAGES[0];
}
