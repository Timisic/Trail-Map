export type MockRole = "user" | "assistant";
export type MockDimension = "概述" | "方法" | "实验" | "结果" | "讨论" | "应用";
export type MockModule = "泛泛概览" | "聚焦追问" | "深度剖析" | "批判评价" | "拓展迁移";

export interface MockTurn {
  id: string;
  role: MockRole;
  text: string;
  html?: string;
}

export interface MockQuestion {
  id: string;
  turnId: string;
  title: string;
  refinedTitle?: string;
  dimension: MockDimension;
  module: MockModule;
}

export interface MockConversation {
  id: string;
  title: string;
  sourceUrl: string;
  file: {
    name: string;
    size: string;
  };
  exportedAt: string;
  turns: MockTurn[];
  questions: MockQuestion[];
}
