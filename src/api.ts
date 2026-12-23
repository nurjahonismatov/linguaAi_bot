import type {
  AdminSettings,
  AdminUser,
  TelegramStatus,
  TranslationRecord,
  TranslationResult,
  TranslationType,
  UILang,
  UserSettings,
} from './types.ts';

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getSettings(): Promise<{ settings: UserSettings }> {
    return jsonRequest('/api/settings');
  },

  updateSettings(patch: Partial<{ targetLang: string; uiLang: UILang; autoTts: boolean }>): Promise<{ settings: UserSettings }> {
    return jsonRequest('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  },

  translateText(text: string, targetLang: string): Promise<{ result: TranslationResult; record: TranslationRecord }> {
    return jsonRequest('/api/translate/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLang }),
    });
  },

  translateVoice(audioBlob: Blob, fileName: string, targetLang: string): Promise<{ result: TranslationResult; record: TranslationRecord | null }> {
    const form = new FormData();
    form.append('audio', audioBlob, fileName);
    form.append('targetLang', targetLang);
    return jsonRequest('/api/translate/voice', { method: 'POST', body: form });
  },

  translateImage(file: File, targetLang: string): Promise<{ result: TranslationResult; record: TranslationRecord | null }> {
    const form = new FormData();
    form.append('image', file);
    form.append('targetLang', targetLang);
    return jsonRequest('/api/translate/image', { method: 'POST', body: form });
  },

  translateDocument(file: File, targetLang: string): Promise<{ result: TranslationResult; record: TranslationRecord }> {
    const form = new FormData();
    form.append('document', file);
    form.append('targetLang', targetLang);
    return jsonRequest('/api/translate/document', { method: 'POST', body: form });
  },

  synthesizeSpeech(text: string, targetLang: string): Promise<{ audioBase64: string; mimeType: string }> {
    return jsonRequest('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLang }),
    });
  },

  getHistory(params: { type?: TranslationType | 'all'; search?: string; favorites?: boolean }): Promise<{ items: TranslationRecord[] }> {
    const q = new URLSearchParams();
    if (params.type && params.type !== 'all') q.set('type', params.type);
    if (params.search) q.set('search', params.search);
    if (params.favorites) q.set('favorites', 'true');
    return jsonRequest(`/api/history?${q.toString()}`);
  },

  toggleFavorite(id: string): Promise<{ record: TranslationRecord }> {
    return jsonRequest(`/api/history/${encodeURIComponent(id)}/favorite`, { method: 'POST' });
  },

  deleteHistoryItem(id: string): Promise<{ ok: boolean }> {
    return jsonRequest(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  clearHistory(): Promise<{ removed: number }> {
    return jsonRequest('/api/history', { method: 'DELETE' });
  },

  getTelegramStatus(): Promise<TelegramStatus> {
    return jsonRequest('/api/telegram/status');
  },

  connectTelegram(token: string): Promise<{ ok: boolean; status: TelegramStatus }> {
    return jsonRequest('/api/telegram/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
  },

  disconnectTelegram(): Promise<{ ok: boolean; status: TelegramStatus }> {
    return jsonRequest('/api/telegram/disconnect', { method: 'POST' });
  },

  getAdminUsers(search = ''): Promise<{ users: AdminUser[] }> {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return jsonRequest(`/api/admin/users${q}`);
  },

  setUserBlocked(id: string, blocked: boolean): Promise<{ user: AdminUser }> {
    return jsonRequest(`/api/admin/users/${encodeURIComponent(id)}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blocked }),
    });
  },

  updateAdminSettings(patch: Partial<AdminSettings>): Promise<{ adminSettings: AdminSettings }> {
    return jsonRequest('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  },

  broadcast(message: string): Promise<{ total: number; sent: number }> {
    return jsonRequest('/api/admin/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
  },

  listPythonFiles(): Promise<{ files: string[] }> {
    return jsonRequest('/api/python-project/files');
  },

  readPythonFile(filePath: string): Promise<{ path: string; content: string }> {
    return jsonRequest(`/api/python-project/file?path=${encodeURIComponent(filePath)}`);
  },
};
