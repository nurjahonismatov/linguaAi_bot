import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { UILang } from '../shared/i18n.ts';

export type TranslationType = 'text' | 'voice' | 'image' | 'document';

export interface BotUser {
  id: string;
  telegramId: number | null;
  username: string;
  firstName: string;
  isBlocked: boolean;
  createdAt: string;
  lastActiveAt: string;
}

export interface UserSettings {
  userId: string;
  targetLang: string;
  uiLang: UILang;
  autoTts: boolean;
  dailyCount: number;
  dailyResetDate: string;
}

export interface TranslationRecord {
  id: string;
  userId: string;
  channel: 'web' | 'telegram';
  type: TranslationType;
  sourceLang: string;
  sourceLangName: string;
  sourceConfidence: number;
  targetLang: string;
  targetLangName: string;
  originalText: string;
  translatedText: string;
  fileName?: string;
  isFavorite: boolean;
  createdAt: string;
}

export interface ErrorLogEntry {
  id: string;
  source: string;
  message: string;
  createdAt: string;
}

export interface BotActivityEvent {
  id: string;
  direction: 'in' | 'out' | 'system';
  userLabel: string;
  type: string;
  summary: string;
  createdAt: string;
}

export interface AdminSettings {
  dailyLimitPerUser: number;
  maxFileSizeMb: number;
  allowNewUsers: boolean;
}

interface DatabaseState {
  users: BotUser[];
  settings: UserSettings[];
  history: TranslationRecord[];
  errorLogs: ErrorLogEntry[];
  botActivity: BotActivityEvent[];
  adminSettings: AdminSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'polyglot_db.json');

const WEB_USER_ID = 'web-studio-user';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function defaultState(): DatabaseState {
  return {
    users: [
      {
        id: WEB_USER_ID,
        telegramId: null,
        username: 'studio_user',
        firstName: 'Studio User',
        isBlocked: false,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      },
    ],
    settings: [
      {
        userId: WEB_USER_ID,
        targetLang: 'en',
        uiLang: 'en',
        autoTts: false,
        dailyCount: 0,
        dailyResetDate: todayIso(),
      },
    ],
    history: [],
    errorLogs: [],
    botActivity: [],
    adminSettings: {
      dailyLimitPerUser: 200,
      maxFileSizeMb: 15,
      allowNewUsers: true,
    },
  };
}

let state: DatabaseState = defaultState();

function loadDb(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const base = defaultState();
      state = {
        users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : base.users,
        settings: Array.isArray(parsed.settings) && parsed.settings.length > 0 ? parsed.settings : base.settings,
        history: Array.isArray(parsed.history) ? parsed.history : [],
        errorLogs: Array.isArray(parsed.errorLogs) ? parsed.errorLogs : [],
        botActivity: Array.isArray(parsed.botActivity) ? parsed.botActivity : [],
        adminSettings: {
          ...base.adminSettings,
          ...(parsed.adminSettings ?? {}),
        },
      };
    } else {
      persistDb();
    }
  } catch {
    state = defaultState();
  }
}

function persistDb(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.error('[db] Failed to persist:', err instanceof Error ? err.message : 'unknown error');
  }
}

loadDb();

export const db = {
  WEB_USER_ID,

  getOrCreateUser(params: { id?: string; telegramId?: number | null; username?: string; firstName?: string }): BotUser {
    const id = params.id ?? (params.telegramId ? `tg-${params.telegramId}` : WEB_USER_ID);
    let user = state.users.find((u) => u.id === id);
    const now = new Date().toISOString();
    if (!user) {
      user = {
        id,
        telegramId: params.telegramId ?? null,
        username: params.username || (params.telegramId ? `user_${params.telegramId}` : 'studio_user'),
        firstName: params.firstName || 'User',
        isBlocked: false,
        createdAt: now,
        lastActiveAt: now,
      };
      state.users.push(user);
      state.settings.push({
        userId: id,
        targetLang: 'en',
        uiLang: 'en',
        autoTts: false,
        dailyCount: 0,
        dailyResetDate: todayIso(),
      });
      persistDb();
    } else {
      user.lastActiveAt = now;
      if (params.username) user.username = params.username;
      if (params.firstName) user.firstName = params.firstName;
      persistDb();
    }
    return user;
  },

  getUserSettings(userId: string): UserSettings {
    let s = state.settings.find((item) => item.userId === userId);
    if (!s) {
      s = {
        userId,
        targetLang: 'en',
        uiLang: 'en',
        autoTts: false,
        dailyCount: 0,
        dailyResetDate: todayIso(),
      };
      state.settings.push(s);
      persistDb();
    }
    if (s.dailyResetDate !== todayIso()) {
      s.dailyCount = 0;
      s.dailyResetDate = todayIso();
      persistDb();
    }
    return s;
  },

  updateUserSettings(userId: string, patch: Partial<Pick<UserSettings, 'targetLang' | 'uiLang' | 'autoTts'>>): UserSettings {
    const s = db.getUserSettings(userId);
    if (patch.targetLang) s.targetLang = patch.targetLang;
    if (patch.uiLang) s.uiLang = patch.uiLang;
    if (typeof patch.autoTts === 'boolean') s.autoTts = patch.autoTts;
    persistDb();
    return s;
  },

  incrementUsage(userId: string): { allowed: boolean; count: number; limit: number } {
    const s = db.getUserSettings(userId);
    const limit = state.adminSettings.dailyLimitPerUser;
    if (s.dailyCount >= limit && userId !== WEB_USER_ID) {
      return { allowed: false, count: s.dailyCount, limit };
    }
    s.dailyCount += 1;
    persistDb();
    return { allowed: true, count: s.dailyCount, limit };
  },

  addTranslation(input: Omit<TranslationRecord, 'id' | 'isFavorite' | 'createdAt'>): TranslationRecord {
    const record: TranslationRecord = {
      ...input,
      id: crypto.randomUUID(),
      isFavorite: false,
      createdAt: new Date().toISOString(),
    };
    state.history.unshift(record);
    if (state.history.length > 1000) {
      state.history = state.history.slice(0, 1000);
    }
    persistDb();
    return record;
  },

  getTranslationById(id: string, userId?: string): TranslationRecord | undefined {
    return state.history.find((h) => h.id === id && (!userId || h.userId === userId));
  },

  listHistory(options: { userId?: string; favoritesOnly?: boolean; type?: TranslationType | 'all'; search?: string; limit?: number } = {}): TranslationRecord[] {
    const q = (options.search || '').trim().toLowerCase();
    let items = state.history.filter((h) => {
      if (options.userId && h.userId !== options.userId) return false;
      if (options.favoritesOnly && !h.isFavorite) return false;
      if (options.type && options.type !== 'all' && h.type !== options.type) return false;
      if (q) {
        return (
          h.originalText.toLowerCase().includes(q) ||
          h.translatedText.toLowerCase().includes(q) ||
          h.sourceLangName.toLowerCase().includes(q) ||
          h.targetLangName.toLowerCase().includes(q) ||
          (h.fileName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
    if (options.limit) {
      items = items.slice(0, options.limit);
    }
    return items;
  },

  toggleFavorite(id: string, userId?: string): TranslationRecord | null {
    const item = state.history.find((h) => h.id === id && (!userId || h.userId === userId));
    if (!item) return null;
    item.isFavorite = !item.isFavorite;
    persistDb();
    return item;
  },

  deleteHistoryItem(id: string, userId?: string): boolean {
    const idx = state.history.findIndex((h) => h.id === id && (!userId || h.userId === userId));
    if (idx === -1) return false;
    state.history.splice(idx, 1);
    persistDb();
    return true;
  },

  clearHistory(userId?: string): number {
    const before = state.history.length;
    if (userId) {
      state.history = state.history.filter((h) => h.userId !== userId);
    } else {
      state.history = [];
    }
    persistDb();
    return before - state.history.length;
  },

  listUsers(search?: string): Array<BotUser & { settings: UserSettings; translationCount: number }> {
    const q = (search || '').trim().toLowerCase();
    return state.users
      .filter((u) => {
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          u.firstName.toLowerCase().includes(q) ||
          String(u.telegramId ?? '').includes(q)
        );
      })
      .map((u) => ({
        ...u,
        settings: db.getUserSettings(u.id),
        translationCount: state.history.filter((h) => h.userId === u.id).length,
      }));
  },

  setUserBlocked(userId: string, blocked: boolean): BotUser | null {
    const u = state.users.find((item) => item.id === userId || String(item.telegramId) === userId);
    if (!u) return null;
    u.isBlocked = blocked;
    persistDb();
    return u;
  },

  getAdminSettings(): AdminSettings {
    return { ...state.adminSettings };
  },

  updateAdminSettings(patch: Partial<AdminSettings>): AdminSettings {
    if (typeof patch.dailyLimitPerUser === 'number' && patch.dailyLimitPerUser >= 1 && patch.dailyLimitPerUser <= 10000) {
      state.adminSettings.dailyLimitPerUser = Math.floor(patch.dailyLimitPerUser);
    }
    if (typeof patch.maxFileSizeMb === 'number' && patch.maxFileSizeMb >= 1 && patch.maxFileSizeMb <= 20) {
      state.adminSettings.maxFileSizeMb = Math.floor(patch.maxFileSizeMb);
    }
    if (typeof patch.allowNewUsers === 'boolean') {
      state.adminSettings.allowNewUsers = patch.allowNewUsers;
    }
    persistDb();
    return { ...state.adminSettings };
  },

  logError(source: string, message: string): void {
    // Strip any potential token pattern from logs before storing
    const sanitized = message.replace(/\d{6,}:[A-Za-z0-9_-]{25,}/g, '[REDACTED_TOKEN]');
    state.errorLogs.unshift({
      id: crypto.randomUUID(),
      source,
      message: sanitized.slice(0, 400),
      createdAt: new Date().toISOString(),
    });
    if (state.errorLogs.length > 100) {
      state.errorLogs = state.errorLogs.slice(0, 100);
    }
    persistDb();
  },

  logBotActivity(direction: 'in' | 'out' | 'system', userLabel: string, type: string, summary: string): void {
    state.botActivity.unshift({
      id: crypto.randomUUID(),
      direction,
      userLabel,
      type,
      summary: summary.slice(0, 180),
      createdAt: new Date().toISOString(),
    });
    if (state.botActivity.length > 100) {
      state.botActivity = state.botActivity.slice(0, 100);
    }
    persistDb();
  },

  getStats() {
    const today = todayIso();
    const totalUsers = state.users.length;
    const telegramUsers = state.users.filter((u) => u.telegramId !== null).length;
    const dailyUsers = state.users.filter((u) => u.lastActiveAt.startsWith(today)).length;
    const activeUsers = state.users.filter((u) => !u.isBlocked).length;
    const totalTranslations = state.history.length;
    const byType = {
      text: state.history.filter((h) => h.type === 'text').length,
      voice: state.history.filter((h) => h.type === 'voice').length,
      image: state.history.filter((h) => h.type === 'image').length,
      document: state.history.filter((h) => h.type === 'document').length,
    };
    const favoritesCount = state.history.filter((h) => h.isFavorite).length;
    return {
      totalUsers,
      telegramUsers,
      activeUsers,
      dailyUsers,
      totalTranslations,
      favoritesCount,
      byType,
      errorLogs: state.errorLogs.slice(0, 25),
      botActivity: state.botActivity.slice(0, 40),
      adminSettings: state.adminSettings,
    };
  },
};
