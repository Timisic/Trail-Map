import { describe, expect, it } from "vitest";
import { createTextAnchor, resolveTextAnchor } from "./textAnchor";

describe("text anchors", () => {
  it("maps a concise generated quote back to the original punctuation-bearing text", () => {
    const text = "主要结果（模拟）：分层助手在“核对来源”任务上准确率提升23%，认知负荷降低18%。";
    const anchor = createTextAnchor(text, "在核对来源任务上准确率提升23%");
    const resolved = anchor ? resolveTextAnchor(text, anchor) : undefined;

    expect(anchor?.exact).toBe("在“核对来源”任务上准确率提升23%");
    expect(resolved?.exact).toBe("在“核对来源”任务上准确率提升23%");
  });

  it("uses prefix and suffix context to disambiguate repeated text", () => {
    const text = "第一段：准确率提升23%，但延迟增加。第二段：准确率提升23%，且认知负荷降低。";
    const secondStart = text.indexOf("准确率提升23%", text.indexOf("第二段"));
    const anchor = {
      exact: "准确率提升23%",
      prefix: "第二段：",
      suffix: "，且认知负荷降低",
      start: secondStart,
      end: secondStart + "准确率提升23%".length
    };

    expect(resolveTextAnchor(text, anchor)?.start).toBe(secondStart);
  });

  it("falls back to the closest sentence when a model summary is not a contiguous quote", () => {
    const text = "实验设计：使用32名研究生。主要结果：核对来源任务更准确，认知负荷也降低。应用：论文阅读。";
    const anchor = createTextAnchor(text, "实验获得了哪些主要结果？");

    expect(anchor?.exact).toBe("主要结果：核对来源任务更准确，认知负荷也降低。");
  });

  it("maps a shortened node label back to the closest original answer sentence", () => {
    const text =
      "分层索引架构：将文档按三层次构建向量数据库。动态路由模块：基于用户行为（停留时间、高亮操作、追问类型）自动选择检索层级，或允许手动切换“速读/精读/验证模式”。实验设计：32名研究生。";
    const anchor = createTextAnchor(text, "动态路由模块：根据用户行为自动选择或手动切换速读/精读/验证模式。");

    expect(anchor?.exact).toBe(
      "动态路由模块：基于用户行为（停留时间、高亮操作、追问类型）自动选择检索层级，或允许手动切换“速读/精读/验证模式”。"
    );
  });
});
