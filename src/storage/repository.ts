import type { LiteratureSession } from "../domain/types";
import type { DeepSeekModelSettings, DeepSeekUsage } from "../model/contracts";
import { repairSessionStructure, type SessionRepairReport } from "../domain/sessionRepair";

const SESSIONS_KEY = "treeMvp.sessions.v1";
const MODEL_SETTINGS_KEY = "treeMvp.modelSettings.v1";

export interface StoredModelSettings extends DeepSeekModelSettings {
  lastUsage?: DeepSeekUsage;
  lastUsageAt?: string;
}

export const DEFAULT_MODEL_SETTINGS: StoredModelSettings = {
  apiKey: "",
  model: "deepseek-v4-flash",
  maxTokens: 1600,
  disableThinking: true
};

export interface StorageDriver {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
}

export class ChromeStorageDriver implements StorageDriver {
  async get<T>(key: string): Promise<T | undefined> {
    const result = await chrome.storage.local.get(key);
    return result[key] as T | undefined;
  }

  async set<T>(key: string, value: T): Promise<void> {
    await chrome.storage.local.set({ [key]: value });
  }

  async remove(key: string): Promise<void> {
    await chrome.storage.local.remove(key);
  }

  async clear(): Promise<void> {
    await chrome.storage.local.clear();
  }
}

export class InMemoryStorageDriver implements StorageDriver {
  private readonly values = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | undefined> {
    return this.values.get(key) as T | undefined;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.values.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.values.delete(key);
  }

  async clear(): Promise<void> {
    this.values.clear();
  }
}

export class LiteratureRepository {
  constructor(private readonly driver: StorageDriver) {}

  async listSessions(): Promise<LiteratureSession[]> {
    const sessions = (await this.driver.get<LiteratureSession[]>(SESSIONS_KEY)) ?? [];
    return sessions.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  async getSession(sessionId: string): Promise<LiteratureSession | undefined> {
    return (await this.listSessions()).find((session) => session.id === sessionId);
  }

  async upsertSession(session: LiteratureSession): Promise<void> {
    const sessions = await this.listSessions();
    const index = sessions.findIndex((item) => item.id === session.id);
    const next = { ...session, updatedAt: new Date().toISOString() };
    if (index >= 0) {
      sessions[index] = next;
    } else {
      sessions.push(next);
    }
    await this.driver.set(SESSIONS_KEY, sessions);
  }

  async deleteSession(sessionId: string): Promise<void> {
    const sessions = await this.listSessions();
    await this.driver.set(
      SESSIONS_KEY,
      sessions.filter((session) => session.id !== sessionId)
    );
  }

  async clearAll(): Promise<void> {
    await this.driver.remove(SESSIONS_KEY);
  }

  async removeRawSnapshots(sessionId: string): Promise<LiteratureSession | undefined> {
    const session = await this.getSession(sessionId);
    if (!session) return undefined;
    const cleaned: LiteratureSession = {
      ...session,
      nodes: session.nodes.map(stripSnapshots)
    };
    await this.upsertSession(cleaned);
    return cleaned;
  }

  async repairSession(sessionId: string): Promise<{ session: LiteratureSession; report: SessionRepairReport } | undefined> {
    const session = await this.getSession(sessionId);
    if (!session) return undefined;
    const repaired = repairSessionStructure(session);
    if (repaired.report.changed) {
      await this.upsertSession(repaired.session);
    }
    return repaired;
  }

  async getModelSettings(): Promise<StoredModelSettings> {
    const stored = await this.driver.get<Partial<StoredModelSettings>>(MODEL_SETTINGS_KEY);
    return normalizeModelSettings(stored);
  }

  async saveModelSettings(settings: Partial<StoredModelSettings>): Promise<StoredModelSettings> {
    const next = normalizeModelSettings(settings);
    await this.driver.set(MODEL_SETTINGS_KEY, next);
    return next;
  }

  async saveLastModelUsage(usage: DeepSeekUsage): Promise<StoredModelSettings> {
    const current = await this.getModelSettings();
    const next = { ...current, lastUsage: usage, lastUsageAt: new Date().toISOString() };
    await this.driver.set(MODEL_SETTINGS_KEY, next);
    return next;
  }
}

function normalizeModelSettings(settings?: Partial<StoredModelSettings>): StoredModelSettings {
  return {
    ...DEFAULT_MODEL_SETTINGS,
    ...settings,
    apiKey: typeof settings?.apiKey === "string" ? settings.apiKey.trim() : DEFAULT_MODEL_SETTINGS.apiKey,
    model: typeof settings?.model === "string" && settings.model.trim() ? settings.model.trim() : DEFAULT_MODEL_SETTINGS.model,
    maxTokens: clampInteger(settings?.maxTokens, 256, 4000, DEFAULT_MODEL_SETTINGS.maxTokens),
    disableThinking: settings?.disableThinking ?? DEFAULT_MODEL_SETTINGS.disableThinking
  };
}

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(min, Math.min(max, Math.round(numeric)));
}

function stripSnapshots(node: LiteratureSession["nodes"][number]): LiteratureSession["nodes"][number] {
  return {
    ...node,
    sourceRefs: node.sourceRefs.map((ref) => ({ ...ref, rawSnapshot: undefined, textAnchor: undefined })),
    children: node.children.map(stripSnapshots)
  };
}

export function createDefaultRepository(): LiteratureRepository {
  return new LiteratureRepository(new ChromeStorageDriver());
}
