import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { jumpToMockQuestion, questionDomId } from "../mockDeepseek/jumpController.js";
import type { MockTurn } from "../mockDeepseek/types.js";
import { clearSession, fetchAdminParticipants, loadSession, registerParticipant, resumeParticipant, resumeParticipantById, saveProgress, saveSession, updateValidity } from "./api.js";
import { FAMILIARIZATION_MS, FAMILIARIZATION_PROMPT, INQUIRY_MODES, READING_STRUCTURE_DIMENSIONS, RETROSPECTIVE_SCALE_ITEMS, SCALE_CHOICES, SUS_SCALE_ITEMS, TASK_QUESTIONS } from "./config.js";
import { experimentConversation, type ExperimentQuestionNode } from "./conversation.js";
import { clickMapDimension, clickMapNode, completeFamiliarization, markInterrupted, openMap, saveAnswer, saveRetrospectiveScores, saveSusScores, startAnswer, startFamiliarization, startRetrieval } from "./flow.js";
import { validateParticipantProfile } from "./profile.js";
import type { ExperimentProgress, ParticipantProfile, ParticipantRecord, ValidDataStatus } from "./types.js";
import "../mockDeepseek/styles.css";
import "./styles.css";

function App() {
  return window.location.pathname.startsWith("/admin") ? <AdminApp /> : <ParticipantApp />;
}

function ParticipantApp() {
  const [record, setRecord] = useState<ParticipantRecord>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      setLoading(false);
      return;
    }
    resumeParticipant(session.participantId, session.token)
      .then((participant) => restoreParticipant(participant, setRecord, setError))
      .catch(() => clearSession())
      .finally(() => setLoading(false));
  }, []);

  async function onRegister(profile: ParticipantProfile) {
    setError("");
    try {
      const response = await registerParticipant(profile);
      saveSession(response.participant.participantId, response.participantToken);
      setRecord({ ...response.participant, participantToken: response.participantToken });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function onResumeById(participantId: string) {
    setError("");
    try {
      const response = await resumeParticipantById(participantId);
      saveSession(response.participant.participantId, response.participantToken);
      restoreParticipant({ ...response.participant, participantToken: response.participantToken }, setRecord, setError);
    } catch {
      setError("未找到该实验编号，请检查编号是否完整，例如 P248。");
    }
  }

  function startNewParticipant() {
    clearSession();
    setRecord(undefined);
    setError("");
  }

  if (loading) return <ShellCard title="加载中">正在恢复实验进度……</ShellCard>;
  if (!record) return <RegistrationPage onRegister={onRegister} onResumeById={onResumeById} error={error} />;

  const progress = record.progress;
  const persistProgress = (next: ExperimentProgress) => persist(record, next, setRecord, setError);

  if (progress.stage === "plugin-introduction") {
    return <PluginIntroduction onNext={() => persistProgress({ ...progress, stage: "familiarization" })} />;
  }
  if (progress.stage === "familiarization") {
    if (!progress.familiarizationStartedAt) return <FamiliarizationPrompt onStart={() => persistProgress(startFamiliarization(progress, new Date().toISOString()))} />;
    return <FamiliarizationConversation record={record} onProgress={persistProgress} />;
  }
  if (progress.stage === "question") return <QuestionPage record={record} onProgress={persistProgress} />;
  if (progress.stage === "retrieval") return <RetrievalPage record={record} onProgress={persistProgress} />;
  if (progress.stage === "answer") return <AnswerPage record={record} onProgress={persistProgress} />;
  if (progress.stage === "retrospective-scale") return <ScalePage title="回溯体验量表" items={RETROSPECTIVE_SCALE_ITEMS} onSubmit={(scores) => persistProgress(saveRetrospectiveScores(progress, scores, record.condition))} />;
  if (progress.stage === "sus-scale") return <ScalePage title="系统可用性量表（SUS）" items={SUS_SCALE_ITEMS} onSubmit={(scores) => persistProgress(saveSusScores(progress, scores))} />;
  return <CompletionPage record={record} onNewParticipant={startNewParticipant} />;
}

function restoreParticipant(record: ParticipantRecord, setRecord: (record: ParticipantRecord) => void, setError: (error: string) => void): void {
  const restored = record.progress.stage === "retrieval"
    ? { ...record, progress: markInterrupted(record.progress) }
    : record;
  setRecord(restored);
  if (restored !== record) void persist(restored, restored.progress, setRecord, setError);
}

async function persist(record: ParticipantRecord, progress: ExperimentProgress, setRecord: (record: ParticipantRecord) => void, setError: (error: string) => void) {
  setError("");
  const local = { ...record, progress };
  setRecord(local);
  try {
    setRecord(await saveProgress(record, progress));
  } catch (err) {
    setError(err instanceof Error ? err.message : String(err));
  }
}

function RegistrationPage({ onRegister, onResumeById, error }: { onRegister: (profile: ParticipantProfile) => void; onResumeById: (participantId: string) => void; error: string }) {
  const [form, setForm] = useState({ nickname: "", gender: "男", age: "", major: "" });
  const [resumeId, setResumeId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <ShellCard title="欢迎参加本次实验" compact>
      <p>在本次实验中，您将首先浏览一份 AI 阅读文献的对话，熟悉与了解对话内容，随后回答 4 道与对话相关的问题，最后完成问卷。</p>
      <p>整个实验大约持续20–25分钟。完成实验且在检验数据正常后，您将收到20元的报酬。</p>
      <form className="experiment-form" onSubmit={(event) => {
        event.preventDefault();
        const validation = validateParticipantProfile(form);
        setErrors(validation.errors);
        if (validation.profile) void onRegister(validation.profile);
      }}>
        <label>昵称<input value={form.nickname} onChange={(event) => setForm({ ...form, nickname: event.target.value })} />{errors.nickname && <span>{errors.nickname}</span>}</label>
        <label>性别<select value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })}><option>男</option><option>女</option></select>{errors.gender && <span>{errors.gender}</span>}</label>
        <label>年龄<input value={form.age} onChange={(event) => setForm({ ...form, age: event.target.value })} inputMode="numeric" />{errors.age && <span>{errors.age}</span>}</label>
        <label>专业<input value={form.major} onChange={(event) => setForm({ ...form, major: event.target.value })} />{errors.major && <span>{errors.major}</span>}</label>
        {error && <p className="form-error">{error}</p>}
        <button className="experiment-primary">开始实验</button>
      </form>
      <section className="resume-panel" aria-label="继续已有实验">
        <h2>已有实验编号？</h2>
        <p>如果之前不小心关闭页面，可输入实验编号继续；新被试请直接填写上方信息。</p>
        <div className="resume-row">
          <input aria-label="实验编号" placeholder="例如 P248" value={resumeId} onChange={(event) => setResumeId(event.target.value.toUpperCase())} />
          <button type="button" className="experiment-secondary" onClick={() => onResumeById(resumeId)}>继续实验</button>
        </div>
      </section>
    </ShellCard>
  );
}

function PluginIntroduction({ onNext }: { onNext: () => void }) {
  return (
    <ShellCard title="插件功能介绍">
      <div className="plugin-intro-card">
        <div className="plugin-screenshot"><img src="/assets/cat.jpg" alt="插件截图" /><button>打开导图</button></div>
        <p>可以通过点击“打开导图”，查看问题的思维导图。</p>
      </div>
      <button className="experiment-primary" onClick={onNext}>下一页</button>
    </ShellCard>
  );
}

function FamiliarizationPrompt({ onStart }: { onStart: () => void }) {
  return <ShellCard title="阅读对话"><p>{FAMILIARIZATION_PROMPT}</p><button className="experiment-primary" onClick={onStart}>下一页</button></ShellCard>;
}

function FamiliarizationConversation({ record, onProgress }: { record: ParticipantRecord; onProgress: (progress: ExperimentProgress) => void }) {
  const [now, setNow] = useState(Date.now());
  const started = Date.parse(record.progress.familiarizationStartedAt!);
  const remaining = Math.max(0, FAMILIARIZATION_MS - (now - started));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (remaining <= 0) onProgress(completeFamiliarization(record.progress, new Date().toISOString()));
  }, [remaining, record.progress, onProgress]);

  return <ConversationPage condition={record.condition} mode="familiarization" banner={`熟悉阶段剩余 ${formatTime(remaining)}`} />;
}

function QuestionPage({ record, onProgress }: { record: ParticipantRecord; onProgress: (progress: ExperimentProgress) => void }) {
  const question = TASK_QUESTIONS[record.progress.currentQuestionIndex];
  return (
    <ShellCard title={`问题 ${record.progress.currentQuestionIndex + 1} / ${TASK_QUESTIONS.length}`}>
      <h2>{question.text}</h2>
      <p>{question.instruction}</p>
      <button className="experiment-primary" onClick={() => onProgress(startRetrieval(record.progress, new Date().toISOString()))}>跳转到对话页面</button>
    </ShellCard>
  );
}

function RetrievalPage({ record, onProgress }: { record: ParticipantRecord; onProgress: (progress: ExperimentProgress) => void }) {
  useEffect(() => window.scrollTo({ top: 0, behavior: "auto" }), [record.progress.currentQuestionIndex]);
  return (
    <ConversationPage
      condition={record.condition}
      mode="retrieval"
      progress={record.progress}
      onProgress={onProgress}
      banner={`问题 ${record.progress.currentQuestionIndex + 1} 检索中：找到答案后点击“作答问题”`}
    />
  );
}

function AnswerPage({ record, onProgress }: { record: ParticipantRecord; onProgress: (progress: ExperimentProgress) => void }) {
  const [answer, setAnswer] = useState(record.progress.trials[record.progress.currentQuestionIndex].answerText ?? "");
  const question = TASK_QUESTIONS[record.progress.currentQuestionIndex];
  const canSubmit = answer.trim().length > 0;
  return (
    <ShellCard title={`作答问题 ${record.progress.currentQuestionIndex + 1}`}>
      <div className="original-question"><strong>原始问题</strong><p>{question.text}</p></div>
      <label className="answer-box-label">答案<textarea value={answer} onChange={(event) => setAnswer(event.target.value)} rows={8} /></label>
      {!canSubmit && <p className="form-hint">请先粘贴或输入答案后再继续。</p>}
      <button className="experiment-primary" disabled={!canSubmit} onClick={() => onProgress(saveAnswer(record.progress, answer))}>{record.progress.currentQuestionIndex === TASK_QUESTIONS.length - 1 ? "提交并进入问卷" : "下一题"}</button>
    </ShellCard>
  );
}

function ScalePage({ title, items, onSubmit }: { title: string; items: Array<{ id: string; text: string }>; onSubmit: (scores: Record<string, number>) => void }) {
  const [scores, setScores] = useState<Record<string, number>>({});
  const complete = items.every((item) => scores[item.id]);
  return (
    <ShellCard title={title} wide>
      <div className="scale-list">
        {items.map((item, index) => (
          <fieldset key={item.id} className="scale-item">
            <legend>{index + 1}. {item.text}</legend>
            {SCALE_CHOICES.map((choice) => (
              <label key={choice.value}><input type="radio" name={item.id} value={choice.value} checked={scores[item.id] === choice.value} onChange={() => setScores({ ...scores, [item.id]: choice.value })} />{choice.value} {choice.label}</label>
            ))}
          </fieldset>
        ))}
      </div>
      <button className="experiment-primary" disabled={!complete} onClick={() => onSubmit(scores)}>提交</button>
    </ShellCard>
  );
}

function CompletionPage({ record, onNewParticipant }: { record: ParticipantRecord; onNewParticipant: () => void }) {
  return (
    <ShellCard title="实验完成">
      <p>您已完成本次实验，感谢参与！</p>
      <p>实验数据将在检查完整性与有效性后进行确认。若数据检验正常，您将收到20元报酬。</p>
      <p>请保留您的实验编号：<strong>{record.participantId}</strong></p>
      <p>完成时间（北京时间）：{formatBeijingTime(record.completedAt ?? new Date().toISOString())}</p>
      <p>请勿重复提交。</p>
      <button className="experiment-secondary" onClick={onNewParticipant}>新的被试开始实验</button>
    </ShellCard>
  );
}

function ConversationPage({ condition, mode, progress, onProgress, banner }: { condition: "plugin" | "no-plugin"; mode: "familiarization" | "retrieval"; progress?: ExperimentProgress; onProgress?: (progress: ExperimentProgress) => void; banner: string }) {
  const [mapOpen, setMapOpen] = useState(false);
  const [activeDimension, setActiveDimension] = useState<typeof READING_STRUCTURE_DIMENSIONS[number] | "全部">("全部");
  const [labelMode, setLabelMode] = useState<"raw" | "refined">("refined");
  const questionByTurn = useMemo(() => new Map(experimentConversation.questions.map((question) => [question.turnId, question])), []);
  const pluginEnabled = condition === "plugin";
  const activeQuestion = mode === "retrieval" && progress ? TASK_QUESTIONS[progress.currentQuestionIndex] : undefined;

  function mutate(next: ExperimentProgress) {
    onProgress?.(next);
  }

  function openMapForTrial() {
    setMapOpen(true);
    if (progress) mutate(openMap(progress, new Date().toISOString()));
  }

  function clickDimension(dimension: typeof READING_STRUCTURE_DIMENSIONS[number] | "全部") {
    setActiveDimension(dimension);
    if (progress && dimension !== "全部") mutate(clickMapDimension(progress));
  }

  function jump(question: ExperimentQuestionNode) {
    if (progress) mutate(clickMapNode(progress));
    setMapOpen(false);
    window.requestAnimationFrame(() => jumpToMockQuestion(question.id));
  }

  return (
    <div className={`experiment-conversation ${activeQuestion ? "has-question-panel" : ""}`}>
      <div className="experiment-banner">{banner}</div>
      {activeQuestion && progress && <aside className="retrieval-question-panel" aria-label="当前问题"><span>当前问题</span><strong>问题 {progress.currentQuestionIndex + 1}</strong><p>{activeQuestion.text}</p></aside>}
      <main className="conversation-column experiment-full-column">
        <header className="conversation-header"><div><strong>AI辅助阅读文献的对话</strong><span>{experimentConversation.questions.length} 个原始提问</span></div></header>
        <section className="conversation-stream">
          <div className="share-note">该对话来自分享，由 AI 生成，请仔细甄别。</div>
          <div className="file-card"><span>📄</span><div><strong>{experimentConversation.file.name}</strong><small>{experimentConversation.file.size}</small></div></div>
          {experimentConversation.turns.map((turn) => <TurnView key={turn.id} turn={turn} question={questionByTurn.get(turn.id)} />)}
        </section>
      </main>
      {pluginEnabled && <button className="experiment-map-entry" onClick={openMapForTrial}>打开导图</button>}
      {mode === "retrieval" && progress && <button className="answer-question-button" onClick={() => onProgress?.(startAnswer(progress, new Date().toISOString()))}>作答问题</button>}
      {mapOpen && <MapModal activeDimension={activeDimension} labelMode={labelMode} onSetLabelMode={setLabelMode} onSetDimension={clickDimension} onClose={() => setMapOpen(false)} onJump={jump} />}
    </div>
  );
}

function MapModal({ activeDimension, labelMode, onSetLabelMode, onSetDimension, onClose, onJump }: {
  activeDimension: typeof READING_STRUCTURE_DIMENSIONS[number] | "全部";
  labelMode: "raw" | "refined";
  onSetLabelMode: (mode: "raw" | "refined") => void;
  onSetDimension: (dimension: typeof READING_STRUCTURE_DIMENSIONS[number] | "全部") => void;
  onClose: () => void;
  onJump: (question: ExperimentQuestionNode) => void;
}) {
  const focusedDimension = activeDimension === "全部" ? undefined : activeDimension;
  return (
    <section className="map-modal" aria-label="Reading Trail Map 导图">
      <div className="map-toolbar"><div><h1>Reading Trail Map</h1><p>{experimentConversation.title}</p></div><div className="map-toolbar-actions"><button className="mode-toggle" onClick={() => onSetLabelMode(labelMode === "raw" ? "refined" : "raw")}>{labelMode === "raw" ? "精简问题" : "显示原文"}</button><button onClick={onClose}>关闭</button></div></div>
      <div className="map-body">
        <nav className="dimension-tabs" aria-label="阅读结构维度聚焦"><button className={activeDimension === "全部" ? "active" : ""} onClick={() => onSetDimension("全部")}>全部 {experimentConversation.questions.length}</button>{READING_STRUCTURE_DIMENSIONS.map((dimension) => <button key={dimension} className={activeDimension === dimension ? "active" : ""} onClick={() => onSetDimension(dimension)}>{dimension} {experimentConversation.questions.filter((question) => question.dimension === dimension).length}</button>)}</nav>
        <div className="map-canvas experiment-map-canvas"><div className="root-node">📚 DeepSeek - 探索未至之境<br /><span>{experimentConversation.questions.length} 个问题 · 点击任意节点回到对话</span></div><div className="module-grid experiment-module-grid">{INQUIRY_MODES.map((mode) => {
          const questions = experimentConversation.questions.filter((question) => question.inquiryMode === mode);
          return <section key={mode} className="module-card experiment-module-card"><h2>{mode} <span>{questions.length} 问</span></h2>{questions.map((question) => <button key={question.id} className={focusedDimension && question.dimension !== focusedDimension ? "is-dimmed" : ""} onClick={() => onJump(question)}>{labelMode === "raw" ? question.title : (question.refinedTitle ?? question.title)}</button>)}</section>;
        })}</div></div>
      </div>
    </section>
  );
}

function TurnView({ turn, question }: { turn: MockTurn; question?: ExperimentQuestionNode }) {
  if (turn.role === "user") return <article id={question ? questionDomId(question.id) : undefined} tabIndex={question ? -1 : undefined} className="turn user-turn"><div className="user-bubble">{turn.text}</div></article>;
  return <article className="turn assistant-turn"><div className="assistant-content" dangerouslySetInnerHTML={{ __html: turn.html ?? escapeFallback(turn.text) }} /></article>;
}

function ShellCard({ title, children, wide = false, compact = false }: { title: string; children: ReactNode; wide?: boolean; compact?: boolean }) {
  return <main className={`experiment-shell-page ${wide ? "wide" : ""} ${compact ? "compact" : ""}`}><section className="experiment-card"><h1>{title}</h1>{children}</section></main>;
}

function AdminApp() {
  const [passcode, setPasscode] = useState("");
  const [records, setRecords] = useState<ParticipantRecord[]>([]);
  const [error, setError] = useState("");
  async function load() {
    setError("");
    try { setRecords(await fetchAdminParticipants(passcode)); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  }
  async function setValidity(participantId: string, validDataStatus: ValidDataStatus) {
    await updateValidity(participantId, validDataStatus, passcode);
    await load();
  }
  function download(path: string) {
    void fetch(path, { headers: { "x-admin-passcode": passcode } }).then(async (response) => {
      if (!response.ok) throw new Error(await response.text());
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = path.split("/").pop() ?? "export";
      a.click();
      URL.revokeObjectURL(url);
    }).catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }
  return <ShellCard title="实验管理端" wide><div className="admin-controls"><input type="password" placeholder="管理员口令" value={passcode} onChange={(event) => setPasscode(event.target.value)} /><button onClick={load}>加载数据</button><button onClick={() => download("/api/admin/export/analysis.csv")}>导出分析 CSV</button><button onClick={() => download("/api/admin/export/raw.json")}>导出 JSON</button><button onClick={() => download("/api/admin/export/compensation.csv")}>导出报酬核验表</button></div>{error && <p className="form-error">{error}</p>}<table className="admin-table"><thead><tr><th>ID</th><th>条件</th><th>昵称</th><th>状态</th><th>有效性</th><th>完成时间</th><th>操作</th></tr></thead><tbody>{records.map((record) => <tr key={record.participantId}><td>{record.participantId}</td><td>{record.condition}</td><td>{record.profile.nickname}</td><td>{record.status}</td><td>{record.validDataStatus}</td><td>{record.completedAt ?? "-"}</td><td><button onClick={() => setValidity(record.participantId, "valid")}>valid</button><button onClick={() => setValidity(record.participantId, "invalid")}>invalid</button></td></tr>)}</tbody></table></ShellCard>;
}

function formatTime(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function formatBeijingTime(iso: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(new Date(iso));
}

function escapeFallback(text: string) {
  return text.split(/\n{2,}/).map((paragraph) => `<p>${paragraph.replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char] ?? char)}</p>`).join("");
}

createRoot(document.getElementById("root")!).render(<App />);
