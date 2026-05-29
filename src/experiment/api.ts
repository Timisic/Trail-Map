import type { ExperimentProgress, ParticipantProfile, ParticipantRecord, ValidDataStatus } from "./types.js";

const TOKEN_KEY = "tree-mvp-experiment-token";
const ID_KEY = "tree-mvp-experiment-id";

export function saveSession(participantId: string, token: string): void {
  localStorage.setItem(ID_KEY, participantId);
  localStorage.setItem(TOKEN_KEY, token);
}

export function loadSession(): { participantId: string; token: string } | undefined {
  const participantId = localStorage.getItem(ID_KEY);
  const token = localStorage.getItem(TOKEN_KEY);
  return participantId && token ? { participantId, token } : undefined;
}

export function clearSession(): void {
  localStorage.removeItem(ID_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

export async function registerParticipant(profile: ParticipantProfile): Promise<{ participant: ParticipantRecord; participantToken: string }> {
  return request("/api/participants", { method: "POST", body: { profile } });
}

export async function resumeParticipant(participantId: string, token: string): Promise<ParticipantRecord> {
  const response = await request<{ participant: ParticipantRecord }>(`/api/participants/${participantId}`, { token });
  return response.participant;
}

export async function resumeParticipantById(participantId: string): Promise<{ participant: ParticipantRecord; participantToken: string }> {
  return request("/api/participants/resume", { method: "POST", body: { participantId } });
}

export async function saveProgress(record: ParticipantRecord, progress: ExperimentProgress): Promise<ParticipantRecord> {
  const response = await request<{ participant: ParticipantRecord }>(`/api/participants/${record.participantId}/progress`, {
    method: "PUT",
    token: record.participantToken,
    body: { progress }
  });
  return response.participant;
}

export async function fetchAdminParticipants(passcode: string): Promise<ParticipantRecord[]> {
  const response = await request<{ participants: ParticipantRecord[] }>("/api/admin/participants", { adminPasscode: passcode });
  return response.participants;
}

export async function updateValidity(participantId: string, validDataStatus: ValidDataStatus, passcode: string): Promise<ParticipantRecord> {
  const response = await request<{ participant: ParticipantRecord }>(`/api/admin/participants/${participantId}/validity`, {
    method: "PUT",
    adminPasscode: passcode,
    body: { validDataStatus }
  });
  return response.participant;
}

async function request<T>(path: string, options: { method?: string; token?: string; adminPasscode?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body) headers["content-type"] = "application/json";
  if (options.token) headers["x-participant-token"] = options.token;
  if (options.adminPasscode) headers["x-admin-passcode"] = options.adminPasscode;
  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}
