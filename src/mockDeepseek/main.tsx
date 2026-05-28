import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { mockConversation } from "./fixture-5rg51ibx2pl7gnkt2f";
import { questionLabel, type QuestionLabelMode } from "./displayLabels";
import { jumpToMockQuestion, questionDomId } from "./jumpController";
import type { MockDimension, MockModule, MockQuestion, MockTurn } from "./types";
import "./styles.css";

const DIMENSIONS: MockDimension[] = ["概述", "方法", "实验", "结果", "讨论", "应用"];
const MODULES: MockModule[] = ["泛泛概览", "聚焦追问", "深度剖析", "批判评价", "拓展迁移"];
const BRANCH_PATHS: Record<MockModule, string> = {
  泛泛概览: "M50 13 C39 16 28 19 19 24",
  聚焦追问: "M50 13 C61 16 72 19 81 24",
  深度剖析: "M50 13 C45 25 37 31 32 39",
  批判评价: "M50 13 C55 25 63 31 68 40",
  拓展迁移: "M50 13 C50 28 50 45 50 60"
};

function App() {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [mapOpen, setMapOpen] = useState(false);
  const [activeDimension, setActiveDimension] = useState<MockDimension | "全部">("全部");
  const [questionLabelMode, setQuestionLabelMode] = useState<QuestionLabelMode>("refined");
  const [jumpMessage, setJumpMessage] = useState("已加载：所有历史问题都在页面中，可瞬间跳转");

  const questionByTurn = useMemo(() => new Map(mockConversation.questions.map((question) => [question.turnId, question])), []);
  const focusedDimension = activeDimension === "全部" ? undefined : activeDimension;
  const questionStateClass = (question: MockQuestion) => {
    if (!focusedDimension) return "";
    return question.dimension === focusedDimension ? "is-focused" : "is-dimmed";
  };

  function jump(question: MockQuestion) {
    const ok = jumpToMockQuestion(question.id);
    setJumpMessage(ok ? `已瞬间跳转：${question.title}` : `跳转失败：缺少 ${question.id} 的本地锚点`);
  }

  function jumpFromMap(question: MockQuestion) {
    setMapOpen(false);
    window.requestAnimationFrame(() => jump(question));
  }

  function reportCompleteHistory() {
    setJumpMessage("当前样例已包含完整历史，无需补全");
  }

  function reportClassified() {
    setJumpMessage("当前样例已完成 AI 分类：每个问题都有内容维度和追问模块");
  }

  return (
    <div className="mock-shell">
      <aside className="mock-sidebar" aria-label="DeepSeek 会话列表">
        <div className="brand-row"><span className="whale">◈</span><span>deepseek</span></div>
        <button className="new-chat">＋ 开启新对话</button>
        <p className="period">7 天内</p>
        <a>分层检索阅读助手解析</a>
        <a>多模态学生情绪识别论文模拟</a>
        <a className="active">DeepSeek - 探索未至之境</a>
        <p className="period">30 天内</p>
        <a>Transformer解决序列模型问题</a>
        <a>Codex 403 错误解决</a>
        <div className="profile">杰</div>
      </aside>

      <main className="conversation-column">
        <header className="conversation-header">
          <div>
            <strong>来自分享的对话</strong>
            <span>⚡ 快速模式 · {mockConversation.questions.length} 个原始提问</span>
          </div>
          <a href={mockConversation.sourceUrl} target="_blank" rel="noreferrer">原始 share 链接</a>
        </header>

        <section className="conversation-stream" aria-label="完整 DeepSeek 对话">
          <div className="share-note">该对话来自分享，由 AI 生成，请仔细甄别。</div>
          <div className="file-card"><span>📄</span><div><strong>{mockConversation.file.name}</strong><small>{mockConversation.file.size}</small></div></div>
          {mockConversation.turns.map((turn) => (
            <TurnView key={turn.id} turn={turn} question={questionByTurn.get(turn.id)} onJump={jump} />
          ))}
          <div className="composer-mock">给 DeepSeek 发送消息 <span>深度思考</span><span>智能搜索</span></div>
        </section>
      </main>

      <button className={`pet pet-listening ${drawerOpen ? "pet-docked" : ""}`} aria-label="Reading Trail Map" onClick={() => setDrawerOpen((open) => !open)}>
        <img src="/assets/cat.jpg" alt="Reading Trail Map cat" />
        <span className="status-dot" aria-hidden="true" />
      </button>
      {drawerOpen && (
        <section className="rtm-drawer" aria-label="Reading Trail Map 控制面板">
          <header>
            <div><strong>Reading Trail Map</strong><p>{jumpMessage}</p></div>
            <button onClick={() => setDrawerOpen(false)}>×</button>
          </header>
          <div className="session-line"><button>☆</button><strong>{mockConversation.title}</strong><span>{mockConversation.questions.length} 个原始提问</span></div>
          <div className="drawer-actions">
            <button onClick={reportCompleteHistory}>补全历史</button>
            <button onClick={reportClassified}>AI 分类</button>
            <button className="primary" onClick={() => setMapOpen(true)}>打开导图</button>
          </div>
          <div className="question-list">
            <span>原始提问</span>
            {mockConversation.questions.map((question, index) => (
              <button key={question.id} onClick={() => jump(question)}><b>{index + 1}</b>{question.title}</button>
            ))}
          </div>
        </section>
      )}

      {mapOpen && (
        <section className="map-modal" aria-label="Reading Trail Map 导图">
          <div className="map-toolbar">
            <div>
              <h1>Reading Trail Map</h1>
              <p>{mockConversation.title}</p>
            </div>
            <div className="map-toolbar-actions">
              <button
                className="mode-toggle"
                onClick={() => setQuestionLabelMode((mode) => mode === "raw" ? "refined" : "raw")}
              >
                {questionLabelMode === "raw" ? "精简问题" : "显示原文"}
              </button>
              <button onClick={() => setMapOpen(false)}>关闭</button>
            </div>
          </div>
          <div className="map-body">
            <nav className="dimension-tabs" aria-label="内容维度聚焦">
              <button className={activeDimension === "全部" ? "active" : ""} onClick={() => setActiveDimension("全部")}>全部 {mockConversation.questions.length}</button>
              {DIMENSIONS.map((dimension) => {
                const count = mockConversation.questions.filter((question) => question.dimension === dimension).length;
                return <button key={dimension} className={activeDimension === dimension ? "active" : ""} onClick={() => setActiveDimension(dimension)}>{dimension} {count}</button>;
              })}
            </nav>
            <div className="map-canvas">
              <div className="root-node">📚 DeepSeek - 探索未至之境<br /><span>{mockConversation.questions.length} 个问题 · 点击任意节点回到原文</span></div>
              <svg className="branch-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {MODULES.map((module, index) => {
                  const hasFocusedQuestion = focusedDimension
                    ? mockConversation.questions.some((question) => question.module === module && question.dimension === focusedDimension)
                    : true;
                  const branchState = focusedDimension
                    ? hasFocusedQuestion ? "is-active" : "is-soft"
                    : "";
                  return <path key={module} className={`branch branch-${index + 1} ${branchState}`} d={BRANCH_PATHS[module]} />;
                })}
              </svg>
              <div className="module-grid">
                {MODULES.map((module) => {
                  const questions = mockConversation.questions.filter((question) => question.module === module);
                  const focusedCount = focusedDimension
                    ? questions.filter((question) => question.dimension === focusedDimension).length
                    : questions.length;
                  const moduleState = focusedDimension && focusedCount === 0 ? "is-soft" : "";
                  return (
                    <section key={module} className={`module-card ${questions.length ? "" : "muted"} ${moduleState}`}>
                      <h2>{module} <span>{questions.length} 问</span></h2>
                      {questions.length ? questions.map((question) => (
                        <button
                          key={question.id}
                          className={questionStateClass(question)}
                          onClick={() => jumpFromMap(question)}
                        >
                          {questionLabel(question, questionLabelMode)}
                        </button>
                      )) : <p>暂无</p>}
                    </section>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function TurnView({ turn, question, onJump }: { turn: MockTurn; question?: MockQuestion; onJump: (question: MockQuestion) => void }) {
  if (turn.role === "user") {
    return (
      <article id={question ? questionDomId(question.id) : undefined} tabIndex={question ? -1 : undefined} className="turn user-turn" data-question-id={question?.id}>
        <div className="user-bubble">{turn.text}</div>
        {question && <button className="mini-jump" onClick={() => onJump(question)}>定位此问</button>}
      </article>
    );
  }
  return (
    <article className="turn assistant-turn">
      <div className="assistant-content" dangerouslySetInnerHTML={{ __html: turn.html ?? escapeFallback(turn.text) }} />
    </article>
  );
}

function escapeFallback(text: string) {
  return text.split(/\n{2,}/).map((paragraph) => `<p>${paragraph.replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char] ?? char)}</p>`).join("");
}

createRoot(document.getElementById("root")!).render(<App />);
