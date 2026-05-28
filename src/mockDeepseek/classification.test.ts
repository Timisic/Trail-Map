import { describe, expect, it } from "vitest";
import { mockConversation } from "./fixture-5rg51ibx2pl7gnkt2f";
import type { MockDimension, MockModule } from "./types";

const DIMENSIONS: MockDimension[] = ["概述", "方法", "实验", "结果", "讨论", "应用"];
const MODULES: MockModule[] = ["泛泛概览", "聚焦追问", "深度剖析", "批判评价", "拓展迁移"];

function countBy<T extends string>(values: readonly T[], read: (index: number) => T) {
  return Object.fromEntries(values.map((value) => [value, mockConversation.questions.filter((_, index) => read(index) === value).length]));
}

describe("mock AI classification fixture", () => {
  it("keeps every user question classified on both map axes", () => {
    expect(mockConversation.questions).toHaveLength(16);
    expect(mockConversation.questions.every((question) => DIMENSIONS.includes(question.dimension))).toBe(true);
    expect(mockConversation.questions.every((question) => MODULES.includes(question.module))).toBe(true);
  });

  it("spreads questions across the six reading dimensions and five inquiry modules", () => {
    expect(countBy(DIMENSIONS, (index) => mockConversation.questions[index].dimension)).toEqual({
      "概述": 4,
      "方法": 3,
      "实验": 2,
      "结果": 3,
      "讨论": 1,
      "应用": 3
    });
    expect(countBy(MODULES, (index) => mockConversation.questions[index].module)).toEqual({
      "泛泛概览": 3,
      "聚焦追问": 4,
      "深度剖析": 4,
      "批判评价": 2,
      "拓展迁移": 3
    });
  });
});
