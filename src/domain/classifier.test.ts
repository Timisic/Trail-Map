import { describe, expect, it } from "vitest";
import { classifyDimension, classifyIntent } from "./classifier";

describe("local classifier", () => {
  it("maps paper-reading language to content dimensions", () => {
    expect(classifyDimension("这个模型的方法和训练机制是什么")).toBe("方法");
    expect(classifyDimension("实验数据集和基线怎么设置")).toBe("实验");
    expect(classifyDimension("表格里的性能结果说明什么")).toBe("结果");
    expect(classifyDimension("这个结论可信吗，有什么局限")).toBe("讨论");
    expect(classifyDimension("第8-9页翻译：讨论与方法")).toBe("讨论");
    expect(classifyDimension("资源不平等为什么导致协调失败和公平分歧")).toBe("讨论");
    expect(classifyDimension("如何迁移到我的研究场景")).toBe("应用");
  });

  it("maps question language to cognitive stage labels", () => {
    expect(classifyIntent("这个公式是什么意思")).toBe("看懂");
    expect(classifyIntent("为什么这个机制有效")).toBe("理清");
    expect(classifyIntent("这个实验是否可信")).toBe("评判");
    expect(classifyIntent("怎么复现并应用")).toBe("会用");
  });
});
