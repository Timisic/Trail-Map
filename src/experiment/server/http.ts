import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { exportAnalysisCsv, exportCompensationCsv, exportRawJson } from "../exporters.js";
import { finalizeParticipant } from "../flow.js";
import { validateParticipantProfile } from "../profile.js";
import type { ExperimentProgress, ParticipantRecord, ValidDataStatus } from "../types.js";
import { JsonExperimentRepository } from "./repository.js";

export interface ExperimentServerOptions {
  dataDir: string;
  staticDir: string;
  adminPasscode: string;
  now?: () => string;
}

export function createExperimentServer(options: ExperimentServerOptions) {
  const repo = new JsonExperimentRepository(options.dataDir);
  const now = options.now ?? (() => new Date().toISOString());

  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (url.pathname.startsWith("/api/")) {
        await handleApi(request, response, url, repo, options.adminPasscode, now);
        return;
      }
      await serveStatic(response, options.staticDir, url.pathname);
    } catch (error) {
      sendJson(response, 500, { error: "internal_error", message: error instanceof Error ? error.message : String(error) });
    }
  });
}

async function handleApi(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  repo: JsonExperimentRepository,
  adminPasscode: string,
  now: () => string
): Promise<void> {
  if (request.method === "GET" && url.pathname === "/api/health") {
    return sendJson(response, 200, { service: "tree-mvp-experiment", ok: true });
  }

  if (request.method === "POST" && url.pathname === "/api/participants") {
    const body = await readJson(request);
    const validation = validateParticipantProfile((body.profile && typeof body.profile === "object" ? body.profile : body) as Record<string, unknown>);
    if (!validation.ok || !validation.profile) return sendJson(response, 400, { errors: validation.errors });
    const record = await repo.register(validation.profile, now());
    return sendJson(response, 201, { participant: publicParticipant(record), participantToken: record.participantToken });
  }

  if (request.method === "POST" && url.pathname === "/api/participants/resume") {
    const body = await readJson(request) as { participantId?: unknown };
    const participantId = normalizeParticipantId(body.participantId);
    if (!participantId) return sendJson(response, 400, { error: "invalid_participant_id" });
    const record = await repo.getParticipant(participantId);
    if (!record) return sendJson(response, 404, { error: "not_found" });
    return sendJson(response, 200, { participant: publicParticipant(record), participantToken: record.participantToken });
  }

  const participantMatch = url.pathname.match(/^\/api\/participants\/([^/]+)$/);
  if (participantMatch && request.method === "GET") {
    const record = await repo.getParticipant(participantMatch[1]);
    if (!record) return sendJson(response, 404, { error: "not_found" });
    if (!authorizeParticipant(request, record)) return sendJson(response, 403, { error: "forbidden" });
    return sendJson(response, 200, { participant: record });
  }

  const progressMatch = url.pathname.match(/^\/api\/participants\/([^/]+)\/progress$/);
  if (progressMatch && request.method === "PUT") {
    const record = await repo.getParticipant(progressMatch[1]);
    if (!record) return sendJson(response, 404, { error: "not_found" });
    if (!authorizeParticipant(request, record)) return sendJson(response, 403, { error: "forbidden" });
    const body = await readJson(request) as { progress?: ExperimentProgress };
    if (!body.progress) return sendJson(response, 400, { error: "missing_progress" });
    const saved = await repo.saveParticipant(finalizeParticipant({ ...record, progress: body.progress, updatedAt: now() }, now()));
    return sendJson(response, 200, { participant: saved });
  }

  if (url.pathname === "/api/admin/participants" && request.method === "GET") {
    if (!authorizeAdmin(request, adminPasscode)) return sendJson(response, 403, { error: "forbidden" });
    return sendJson(response, 200, { participants: await repo.listParticipants() });
  }

  const validityMatch = url.pathname.match(/^\/api\/admin\/participants\/([^/]+)\/validity$/);
  if (validityMatch && request.method === "PUT") {
    if (!authorizeAdmin(request, adminPasscode)) return sendJson(response, 403, { error: "forbidden" });
    const body = await readJson(request) as { validDataStatus?: ValidDataStatus };
    if (!body.validDataStatus || !["pending_review", "valid", "invalid"].includes(body.validDataStatus)) return sendJson(response, 400, { error: "invalid_status" });
    return sendJson(response, 200, { participant: await repo.updateValidity(validityMatch[1], body.validDataStatus, now()) });
  }

  if (url.pathname === "/api/admin/export/analysis.csv" && request.method === "GET") {
    if (!authorizeAdmin(request, adminPasscode)) return sendJson(response, 403, { error: "forbidden" });
    return sendText(response, 200, exportAnalysisCsv(await repo.listParticipants()), "text/csv; charset=utf-8");
  }

  if (url.pathname === "/api/admin/export/compensation.csv" && request.method === "GET") {
    if (!authorizeAdmin(request, adminPasscode)) return sendJson(response, 403, { error: "forbidden" });
    return sendText(response, 200, exportCompensationCsv(await repo.listParticipants()), "text/csv; charset=utf-8");
  }

  if (url.pathname === "/api/admin/export/raw.json" && request.method === "GET") {
    if (!authorizeAdmin(request, adminPasscode)) return sendJson(response, 403, { error: "forbidden" });
    return sendText(response, 200, exportRawJson(await repo.listParticipants()), "application/json; charset=utf-8");
  }

  sendJson(response, 404, { error: "not_found" });
}

function publicParticipant(record: ParticipantRecord): ParticipantRecord {
  return record;
}

function normalizeParticipantId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toUpperCase();
  return /^P\d{3}$/.test(normalized) ? normalized : undefined;
}

function authorizeParticipant(request: IncomingMessage, record: ParticipantRecord): boolean {
  return request.headers["x-participant-token"] === record.participantToken;
}

function authorizeAdmin(request: IncomingMessage, passcode: string): boolean {
  return Boolean(passcode) && request.headers["x-admin-passcode"] === passcode;
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  sendText(response, status, JSON.stringify(body), "application/json; charset=utf-8");
}

function sendText(response: ServerResponse, status: number, body: string, contentType: string): void {
  response.writeHead(status, { "content-type": contentType });
  response.end(body);
}

async function serveStatic(response: ServerResponse, staticDir: string, pathname: string): Promise<void> {
  const safePath = normalize(decodeURIComponent(pathname)).replace(/^(\.\.(\/|\\|$))+/, "");
  const resolved = await firstExistingFile(staticFileCandidates(staticDir, safePath));
  if (!resolved) return sendText(response, 404, "Not found", "text/plain; charset=utf-8");
  response.writeHead(200, { "content-type": contentType(resolved) });
  createReadStream(resolved).pipe(response);
}

function staticFileCandidates(staticDir: string, safePath: string): string[] {
  const requestPath = safePath === "/" ? "pages/experiment.html" : safePath;
  const relativePath = requestPath.replace(/^[/\\]+/, "");
  const candidates = [join(staticDir, relativePath)];
  const alias = legacyPageAlias(relativePath);
  if (alias) candidates.push(join(staticDir, alias));
  candidates.push(join(staticDir, "pages/experiment.html"));
  return [...new Set(candidates)];
}

function legacyPageAlias(relativePath: string): string | undefined {
  const aliases: Record<string, string> = {
    "demo.html": "pages/demo.html",
    "experiment.html": "pages/experiment.html",
    "index.html": "pages/index.html",
    "mock-deepseek.html": "pages/mock-deepseek.html",
    "options.html": "pages/options.html"
  };
  return aliases[relativePath];
}

async function firstExistingFile(paths: string[]): Promise<string | undefined> {
  for (const path of paths) {
    const existing = await existingFile(path);
    if (existing) return existing;
  }
  return undefined;
}

async function existingFile(path: string): Promise<string | undefined> {
  try {
    const item = await stat(path);
    return item.isFile() ? path : undefined;
  } catch {
    return undefined;
  }
}

function contentType(path: string): string {
  return {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml"
  }[extname(path)] ?? "application/octet-stream";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4173);
  const host = process.env.HOST;
  const dataDir = process.env.EXPERIMENT_DATA_DIR ?? "data/experiment";
  const staticDir = process.env.EXPERIMENT_STATIC_DIR ?? "dist";
  const adminPasscode = process.env.EXPERIMENT_ADMIN_PASSCODE;
  if (!adminPasscode) {
    console.error("EXPERIMENT_ADMIN_PASSCODE is required to start the experiment server.");
    process.exit(1);
  }
  const server = createExperimentServer({ dataDir, staticDir, adminPasscode });
  const onListening = () => console.log(`Experiment server listening on http://${host ?? "localhost"}:${port}`);
  if (host) server.listen(port, host, onListening);
  else server.listen(port, onListening);
}
