import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createEmptySession, createSource, generateReadingTrailMap } from "../domain/mapGenerator";
import { CONTENT_DIMENSIONS, type DisplayMode, type LiteratureSession, type NormalizedTurn, type ReadingTrailNode } from "../domain/types";
import { exportSessionMarkdown } from "../export/markdown";
import "./styles.css";

const sampleTurns: NormalizedTurn[] = [
  turn("u1", "user", "这篇论文主要解决什么问题？", 0),
  turn(
    "a1",
    "assistant",
    "## 概述\n- 论文关注长上下文推理中的信息遗忘问题。\n- 核心贡献是提出一个分层检索增强结构。\n- 作者希望降低多轮阅读时反复回看原文的成本。",
    1
  ),
  turn("u2", "user", "它的方法和模型架构是什么？", 2),
  turn(
    "a2",
    "assistant",
    "方法包含三步：\n1. 先把论文内容切成段落级证据块。\n2. 再用问题意图选择相关证据。\n3. 最后生成结构化回答。\n\n| 模块 | 作用 |\n| --- | --- |\n| Retriever | 找证据 |\n| Reader | 生成解释 |",
    3
  ),
  turn("u3", "user", "实验结果可信吗，有什么局限？", 4),
  turn(
    "a3",
    "assistant",
    "- 结果显示在长问答任务上有提升。\n- 局限是数据集规模偏小，且没有充分比较真实研究生阅读场景。\n- 需要更多跨论文、跨领域的用户实验。",
    5
  ),
  turn("u4", "user", "如果我要做课程项目，可以怎么应用？", 6),
  turn("a4", "assistant", "可以把它改成文献阅读助手：保留问题、答案、证据来源和用户批注，再导出为 Markdown 大纲。", 7)
];

function App() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [noticeAccepted, setNoticeAccepted] = useState(false);
  const [title, setTitle] = useState("Attention Is All You Need 阅读");
  const [session, setSession] = useState<LiteratureSession | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("refined");
  const [selectedDimension, setSelectedDimension] = useState("全部");
  const [toast, setToast] = useState("未绑定");

  const visibleNodes = useMemo(() => session?.nodes.filter((node) => !node.deleted) ?? [], [session]);

  function createSession() {
    const next = createEmptySession(title);
    next.displayMode = displayMode;
    setSession(next);
    setToast("已创建文献会话，等待导入当前页");
  }

  function importCurrentPage() {
    const base = session ?? createEmptySession(title);
    const source = createSource("current-page", "DeepSeek Demo", window.location.href, "demo-conversation");
    const result = generateReadingTrailMap({ ...base, sources: [source] }, source, sampleTurns);
    setSession({ ...base, sources: [source], nodes: result.nodes, updatedAt: new Date().toISOString() });
    setToast(`已导入 ${sampleTurns.length} 条消息，生成 ${result.nodes.length} 个问题节点`);
  }

  function updateNode(nodeId: string, mutator: (node: ReadingTrailNode) => ReadingTrailNode) {
    if (!session) return;
    setSession({ ...session, nodes: session.nodes.map((node) => mutateNode(node, nodeId, mutator)), updatedAt: new Date().toISOString() });
  }

  function exportMarkdown() {
    if (!session) return;
    const markdown = exportSessionMarkdown(session, displayMode);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${session.title}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <main className="deepseek-shell">
        <aside className="deepseek-rail">
          <strong>DeepSeek</strong>
          <button>当前对话</button>
          <button>历史记录</button>
        </aside>
        <section className="chat">
          <header>
            <div>
              <h1>论文阅读对话 Demo</h1>
              <p>模拟 DeepSeek 页面，用来在 Codex App 浏览器里预览扩展主流程。</p>
            </div>
            <span>{visibleNodes.length} 个可见节点</span>
          </header>
          <div className="messages">
            {sampleTurns.map((item) => (
              <article key={item.id} id={`msg-${item.id}`} className={`message ${item.role}`}>
                <span>{item.role === "user" ? "我" : "DeepSeek"}</span>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
          <div className="composer">继续追问这篇论文...</div>
        </section>
      </main>

      <button className={`pet ${session ? "active" : ""}`} onClick={() => setDrawerOpen((value) => !value)}>
        <img src="/assets/cat.jpg" alt="Tree MVP cat" />
        <span>{session ? "监听中" : "未绑定"}</span>
      </button>

      {drawerOpen && (
        <aside className="drawer">
          <header className="drawer-head">
            <div>
              <strong>阅读脉络图</strong>
              <span>{toast}</span>
            </div>
            <button onClick={() => setDrawerOpen(false)} title="关闭">
              ×
            </button>
          </header>

          {!session ? (
            <section className="panel">
              <h2>绑定当前 DeepSeek 对话</h2>
              <label className="notice">
                <input checked={noticeAccepted} onChange={(event) => setNoticeAccepted(event.target.checked)} type="checkbox" />
                <span>我知道插件会读取当前页面可见对话，并把节点引用到的片段保存在本地。第一轮不会发送到模型服务。</span>
              </label>
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="输入文献标题" />
              <button className="primary" disabled={!noticeAccepted} onClick={createSession}>
                创建并开始监听
              </button>
            </section>
          ) : (
            <>
              <section className="toolbar">
                <button className="primary" onClick={importCurrentPage}>
                  导入当前页
                </button>
                <button onClick={() => setDisplayMode((mode) => (mode === "refined" ? "raw" : "refined"))}>{displayMode === "refined" ? "提炼" : "原文"}</button>
                <button onClick={exportMarkdown}>导出 Markdown</button>
              </section>
              <section className="session-line">
                <strong>{session.title}</strong>
                <span>{session.sources.length} 来源 · {countNodes(session.nodes)} 节点</span>
              </section>
              <section className="filters">
                {["全部", ...CONTENT_DIMENSIONS].map((dimension) => (
                  <button key={dimension} className={selectedDimension === dimension ? "selected" : ""} onClick={() => setSelectedDimension(dimension)}>
                    {dimension}
                  </button>
                ))}
              </section>
              <section className="tree">
                {CONTENT_DIMENSIONS.map((dimension) => {
                  const nodes = session.nodes.filter((node) => node.dimension === dimension && !node.deleted);
                  const muted = selectedDimension !== "全部" && selectedDimension !== dimension;
                  return (
                    <div className={`dimension ${muted ? "muted" : ""}`} key={dimension}>
                      <h3>
                        {dimension}
                        <span>{nodes.length}</span>
                      </h3>
                      {nodes.length === 0 ? <p className="empty">暂无节点</p> : nodes.map((node) => nodeView(node, displayMode, updateNode))}
                    </div>
                  );
                })}
                {session.nodes.some((node) => node.deleted) && (
                  <div className="dimension deleted">
                    <h3>已删除</h3>
                    {session.nodes.filter((node) => node.deleted).map((node) => nodeView(node, displayMode, updateNode))}
                  </div>
                )}
              </section>
            </>
          )}
        </aside>
      )}
    </>
  );
}

function nodeView(node: ReadingTrailNode, displayMode: DisplayMode, updateNode: (nodeId: string, mutator: (node: ReadingTrailNode) => ReadingTrailNode) => void) {
  const text = displayMode === "raw" ? node.rawText : node.refinedText || node.title;
  return (
    <article className={`node ${node.needsMergeConfirmation ? "needs-confirm" : ""}`} key={node.id}>
      <div className="node-main">
        <button onClick={() => updateNode(node.id, (item) => ({ ...item, starred: !item.starred }))}>{node.starred ? "★" : "☆"}</button>
        <a href={`#msg-${node.sourceRefs[0]?.turnId}`} title="回跳">
          ↩
        </a>
        <div>
          <strong>{text}</strong>
          <p>
            <span>{node.dimension}</span>
            <span>{node.intent}</span>
            <span>{node.state}</span>
            {node.annotation && <span>批注</span>}
          </p>
        </div>
      </div>
      <div className="node-actions">
        <button
          onClick={() => {
            const value = window.prompt("编辑提炼标题", node.refinedText);
            if (value !== null) updateNode(node.id, (item) => ({ ...item, refinedText: value, title: value, userEditedFields: [...item.userEditedFields, "refinedText"] }));
          }}
        >
          编辑
        </button>
        <button
          onClick={() => {
            const value = window.prompt("添加批注", node.annotation);
            if (value !== null) updateNode(node.id, (item) => ({ ...item, annotation: value }));
          }}
        >
          批注
        </button>
        <button onClick={() => updateNode(node.id, (item) => ({ ...item, deleted: !item.deleted }))}>{node.deleted ? "恢复" : "删除"}</button>
      </div>
      {node.children.filter((child) => !child.deleted).length > 0 && <div className="children">{node.children.filter((child) => !child.deleted).map((child) => nodeView(child, displayMode, updateNode))}</div>}
    </article>
  );
}

function mutateNode(node: ReadingTrailNode, nodeId: string, mutator: (node: ReadingTrailNode) => ReadingTrailNode): ReadingTrailNode {
  if (node.id === nodeId) return { ...mutator(node), updatedAt: new Date().toISOString() };
  return { ...node, children: node.children.map((child) => mutateNode(child, nodeId, mutator)) };
}

function countNodes(nodes: ReadingTrailNode[]): number {
  return nodes.reduce((count, node) => count + (node.deleted ? 0 : 1) + countNodes(node.children), 0);
}

function turn(id: string, role: "user" | "assistant", text: string, index: number): NormalizedTurn {
  return {
    id,
    role,
    text,
    markdown: text,
    createdAt: "2026-05-25T00:00:00.000Z",
    source: {
      url: window.location.href,
      conversationId: "demo-conversation",
      messageIndex: index,
      messageHash: id,
      selector: `#msg-${id}`,
      textQuote: text.slice(0, 80)
    }
  };
}

createRoot(document.getElementById("root")!).render(<App />);
