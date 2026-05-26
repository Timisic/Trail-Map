import { CONTENT_DIMENSIONS, type LiteratureSession } from "../domain/types";

export async function exportSessionPng(session: LiteratureSession): Promise<Blob> {
  const width = 1600;
  const rowHeight = 34;
  const rows = CONTENT_DIMENSIONS.flatMap((dimension) => [
    { text: dimension, level: 0 },
    ...session.nodes
      .filter((node) => node.dimension === dimension && !node.deleted)
      .flatMap((node) => [
        { text: node.refinedText || node.title, level: 1 },
        ...node.children.filter((child) => !child.deleted).map((child) => ({ text: child.refinedText || child.title, level: 2 }))
      ])
  ]);
  const height = Math.max(600, rows.length * rowHeight + 120);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  ctx.fillStyle = "#fbfaf7";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#1f2937";
  ctx.font = "700 34px system-ui, sans-serif";
  ctx.fillText(session.title, 48, 58);

  rows.forEach((row, index) => {
    const y = 112 + index * rowHeight;
    ctx.font = row.level === 0 ? "700 24px system-ui, sans-serif" : "500 18px system-ui, sans-serif";
    ctx.fillStyle = row.level === 0 ? "#0f766e" : row.level === 1 ? "#1f2937" : "#4b5563";
    ctx.fillText(`${row.level === 0 ? "" : row.level === 1 ? "• " : "  - "}${clip(row.text, row.level === 0 ? 38 : 92)}`, 48 + row.level * 34, y);
  });

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to render PNG"));
    }, "image/png");
  });
}

function clip(text: string, length: number): string {
  return text.length <= length ? text : `${text.slice(0, length - 1)}…`;
}
