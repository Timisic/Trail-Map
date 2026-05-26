import {
  COGNITIVE_STAGES,
  CONTENT_DIMENSIONS,
  EXPLORATION_MODULES,
  type CognitiveStage,
  type ContentDimension,
  type ExplorationModule
} from "./types";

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

const moduleRules: Array<[ExplorationModule, RegExp]> = [
  ["批判评价", /是否|可信|合理|局限|缺陷|不足|反驳|评价|优缺点|critic|convincing|valid|limitation|weakness/i],
  ["拓展迁移", /怎么用|复现|实现|迁移|应用|改进|落地|启发|还能|推广|adapt|apply|implement|reproduce|extend/i],
  ["深度剖析", /为什么|如何|机制|原理|推导|公式|流程|架构|关系|how|why|mechanism|derive|architecture/i],
  ["聚焦追问", /具体|详细|展开|进一步|这部分|这个|其中|区别|对比|细节|detail|compare|specific/i],
  ["泛泛概览", /概述|总结|背景|贡献|是什么|解决什么|整体|overview|summary|abstract|contribution|what/i]
];

const legacyStageToModule: Record<CognitiveStage, ExplorationModule> = {
  看懂: "泛泛概览",
  理清: "深度剖析",
  评判: "批判评价",
  会用: "拓展迁移"
};

export function classifyDimension(text: string): ContentDimension {
  return dimensionRules.find(([, rule]) => rule.test(text))?.[0] ?? CONTENT_DIMENSIONS[0];
}

export function classifyIntent(text: string): CognitiveStage {
  return intentRules.find(([, rule]) => rule.test(text))?.[0] ?? COGNITIVE_STAGES[0];
}

export function classifyExplorationModule(text: string): ExplorationModule {
  return moduleRules.find(([, rule]) => rule.test(text))?.[0] ?? EXPLORATION_MODULES[0];
}

export function explorationModuleFromLegacyIntent(intent: CognitiveStage): ExplorationModule {
  return legacyStageToModule[intent] ?? EXPLORATION_MODULES[0];
}
