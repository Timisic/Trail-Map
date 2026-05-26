export function extractKeyPoints(answer: string, limit = 4): string[] {
  const lines = answer
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const structured = lines
    .filter((line) => /^#{1,4}\s+/.test(line) || /^[-*+]\s+/.test(line) || /^\d+[.)]\s+/.test(line))
    .map((line) => line.replace(/^#{1,4}\s+/, "").replace(/^[-*+]\s+/, "").replace(/^\d+[.)]\s+/, "").trim())
    .filter((line) => line.length > 0);

  const hasTable = lines.some((line) => /^\|.+\|$/.test(line));
  const paragraphs = answer
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter((paragraph) => paragraph.length > 0 && paragraph.length < 260);

  const points = [...structured];
  if (hasTable) {
    points.push("表格内容/结果数据：原回答包含表格，已保留为来源引用。");
  }
  points.push(...paragraphs);

  return unique(points).slice(0, limit);
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
