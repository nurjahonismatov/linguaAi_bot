import type { LanguageInfo } from '../shared/languages.ts';
import type { UILang } from '../shared/i18n.ts';

export type NavTab = 'translator' | 'languages' | 'history' | 'live-bot' | 'python';
export type TranslationType = 'text' | 'voice' | 'image' | 'document';

export interface UserSettings {
  userId: string;
  targetLang: string;
  uiLang: UILang;
  autoTts: boolean;
  dailyCount: number;
  dailyResetDate: string;
}

export interface TranslationResult {
  sourceLang: string;
  sourceLangName: string;
  sourceFlag: string;
  sourceConfidence: number;
  targetLang: string;
  targetLangName: string;
  targetFlag: string;
  originalText: string;
  translatedText: string;
  isUncertain: boolean;
  noSpeech?: boolean;
  noText?: boolean;
  outputFileName?: string;
  outputMimeType?: string;
  outputBase64?: string;
  chunksTranslated?: number;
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

export interface BotActivityEvent {
  id: string;
  direction: 'in' | 'out' | 'system';
  userLabel: string;
  type: string;
  summary: string;
  createdAt: string;
}

export interface ErrorLogEntry {
  id: string;
  source: string;
  message: string;
  createdAt: string;
}

export interface AdminSettings {
  dailyLimitPerUser: number;
  maxFileSizeMb: number;
  allowNewUsers: boolean;
}

export interface TelegramStatus {
  connected: boolean;
  bot: { id: number; username: string; first_name: string } | null;
  connectedAt: string | null;
  lastError: string | null;
  envTokenPresent: boolean;
  adminIdsCount: number;
  geminiConfigured: boolean;
  stats: {
    totalUsers: number;
    telegramUsers: number;
    activeUsers: number;
    dailyUsers: number;
    totalTranslations: number;
    favoritesCount: number;
    byType: { text: number; voice: number; image: number; document: number };
    errorLogs: ErrorLogEntry[];
    botActivity: BotActivityEvent[];
    adminSettings: AdminSettings;
  };
}

export interface AdminUser {
  id: string;
  telegramId: number | null;
  username: string;
  firstName: string;
  isBlocked: boolean;
  createdAt: string;
  lastActiveAt: string;
  translationCount: number;
  settings: UserSettings;
}

export type { LanguageInfo, UILang };
