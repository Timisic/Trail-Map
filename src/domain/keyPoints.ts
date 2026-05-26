export function extractKeyPoints(answer: string, limit = 8): string[] {
  const lines = answer
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const structured = lines
    .filter((line) => /^#{1,4}\s+/.test(line) || /^[-*+]\s+/.test(line) || /^\d+[.)]\s+/.test(line))
    .flatMap((line) => sourceBackedSegments(stripListSyntax(line)))
    .filter((line) => !isLowValuePoint(line));

  const tableRows = lines.filter(isContentTableRow).flatMap((line) => sourceBackedSegments(stripTableSyntax(line))).filter((line) => !isLowValuePoint(line));
  const paragraphs = answer
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .flatMap(sourceBackedSegments)
    .filter(
      (paragraph) =>
        paragraph.length > 0 &&
        paragraph.length <= 140 &&
        !/(^|\s)(#{1,4}|[-*+]|\d+[.)])\s+/.test(paragraph) &&
        !isLowValuePoint(paragraph)
    );

  const points = [...structured];
  points.push(...tableRows);
  points.push(...paragraphs);

  return unique(points).slice(0, limit);
}

function sourceBackedSegments(value: string): string[] {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned || isLowValuePoint(cleaned)) return [];
  const sentences = cleaned
    .split(/(?<=[。！？!?；;])\s*|\n+/)
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (sentences.length <= 1) return splitLongSegment(cleaned);
  return sentences.flatMap(splitLongSegment);
}

function splitLongSegment(value: string): string[] {
  if (value.length <= 140) return [value];
  return value
    .split(/[；;。.!?！？]\s*/)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length >= 8 && segment.length <= 140);
}

function stripListSyntax(value: string): string {
  return value.replace(/^#{1,4}\s+/, "").replace(/^[-*+]\s+/, "").replace(/^\d+[.)]\s+/, "").trim();
}

function isContentTableRow(value: string): boolean {
  return /^\|.+\|$/.test(value) && !/^\|\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(value);
}

function stripTableSyntax(value: string): string {
  return value
    .split("|")
    .map((cell) => cell.trim())
    .filter(Boolean)
    .join(" / ");
}

export function isLowValuePoint(value: string): boolean {
  const normalized = value
    .replace(/\*\*/g, "")
    .replace(/^#{1,4}\s+/, "")
    .replace(/^[-*+]\s+/, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/^[一二三四五六七八九十]+[、.．]\s*/, "")
    .replace(/^[#\-\s[\]【】]+|[#\-\s[\]【】：:]+$/g, "")
    .trim();
  if (!normalized) return true;
  if (/^[-—–]+$/.test(normalized)) return true;
  if (/^第?\d+\s*页$/i.test(normalized)) return true;
  if (/^(结果|讨论|方法|实验|应用|概述)$/i.test(normalized)) return true;
  if (isHeadingOnlyFragment(normalized)) return true;
  return false;
}

function isHeadingOnlyFragment(value: string): boolean {
  if (/[：:]/.test(value) && !/[：:]$/.test(value)) return false;
  if (/[，。；;,.!?！？=<>%0-9]/.test(value)) return false;
  if (/(提升|降低|导致|表明|说明|意味|代表|驱动|影响|失败|成功|最优|最高|最低|知道|清楚|投入|合作)/.test(value)) return false;
  return value.length <= 12 && /(背景|意义|材料|方法|设定|目的|设计|组成|部分|映射|关系|含义|结论|发现|差异|条目|框架|骨架|内容)$/i.test(value);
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
