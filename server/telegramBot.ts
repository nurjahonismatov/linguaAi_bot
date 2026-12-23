import { SUPPORTED_LANGUAGES, getLanguage, findLanguageByQuery } from '../shared/languages.ts';
import { t, type UILang } from '../shared/i18n.ts';
import { db } from './db.ts';
import {
  translateText,
  transcribeAndTranslateVoice,
  ocrAndTranslateImage,
  translateDocument,
  synthesizeSpeech,
} from './geminiService.ts';

interface TelegramBotInfo {
  id: number;
  username: string;
  first_name: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from?: { id: number; username?: string; first_name?: string };
    chat: { id: number };
    text?: string;
    caption?: string;
    voice?: { file_id: string; duration?: number; file_size?: number };
    audio?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
    photo?: Array<{ file_id: string; file_size?: number; width: number; height: number }>;
    document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
  };
  callback_query?: {
    id: string;
    from: { id: number; username?: string; first_name?: string };
    message?: { chat: { id: number }; message_id: number };
    data?: string;
  };
}

const LANGS_PER_PAGE = 8;
const RATE_LIMIT_MS = 1200;

let activeToken: string | null = null;
let botInfo: TelegramBotInfo | null = null;
let polling = false;
let pollOffset = 0;
let pollAbortController: AbortController | null = null;
let lastError: string | null = null;
let connectedAt: string | null = null;

// In-memory user conversational state (e.g. searching language or awaiting broadcast)
const userModes = new Map<number, 'search_lang' | 'admin_broadcast' | 'none'>();
const lastRequestAt = new Map<number, number>();
// Short-lived cache mapping message translation IDs for inline buttons
const translationCache = new Map<string, { text: string; targetLang: string }>();

function getAdminIds(): Set<number> {
  const raw = process.env.ADMIN_TELEGRAM_IDS || '';
  const ids = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return new Set(ids);
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function telegramApiUrl(token: string, method: string): string {
  return `https://api.telegram.org/bot${token}/${method}`;
}

async function callTelegram<T = unknown>(token: string, method: string, body?: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const res = await fetch(telegramApiUrl(token, method), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  const json = (await res.json()) as { ok: boolean; result?: T; description?: string };
  if (!json.ok) {
    throw new Error(json.description || `Telegram API error on ${method}`);
  }
  return json.result as T;
}

async function downloadTelegramFile(token: string, fileId: string): Promise<{ buffer: Buffer; filePath: string }> {
  const fileInfo = await callTelegram<{ file_path?: string; file_size?: number }>(token, 'getFile', { file_id: fileId });
  if (!fileInfo.file_path) {
    throw new Error('Could not resolve Telegram file path.');
  }
  const downloadUrl = `https://api.telegram.org/file/bot${token}/${fileInfo.file_path}`;
  const res = await fetch(downloadUrl);
  if (!res.ok) {
    throw new Error(`Telegram file download failed (${res.status}).`);
  }
  const arr = await res.arrayBuffer();
  return { buffer: Buffer.from(arr), filePath: fileInfo.file_path };
}

async function sendTelegramMultipart(
  token: string,
  method: string,
  chatId: number,
  fieldName: string,
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
  caption?: string
): Promise<void> {
  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (caption) {
    form.append('caption', caption.slice(0, 1000));
    form.append('parse_mode', 'HTML');
  }
  const blob = new Blob([new Uint8Array(fileBuffer)], { type: mimeType });
  form.append(fieldName, blob, fileName);
  const res = await fetch(telegramApiUrl(token, method), {
    method: 'POST',
    body: form,
  });
  const json = (await res.json()) as { ok: boolean; description?: string };
  if (!json.ok) {
    throw new Error(json.description || `Telegram upload failed (${method})`);
  }
}

function mainMenuReplyKeyboard(ui: UILang) {
  return {
    keyboard: [
      [{ text: t(ui, 'menu_text') }, { text: t(ui, 'menu_voice') }],
      [{ text: t(ui, 'menu_image') }, { text: t(ui, 'menu_doc') }],
      [{ text: t(ui, 'menu_lang') }, { text: t(ui, 'menu_history') }],
      [{ text: t(ui, 'menu_fav') }, { text: t(ui, 'menu_settings') }],
      [{ text: t(ui, 'menu_help') }],
    ],
    resize_keyboard: true,
  };
}

function languageInlineKeyboard(page: number, currentLang: string, ui: UILang) {
  const totalPages = Math.ceil(SUPPORTED_LANGUAGES.length / LANGS_PER_PAGE);
  const safePage = Math.max(1, Math.min(totalPages, page));
  const slice = SUPPORTED_LANGUAGES.slice((safePage - 1) * LANGS_PER_PAGE, safePage * LANGS_PER_PAGE);
  const rows: Array<Array<{ text: string; callback_data: string }>> = [];

  for (let i = 0; i < slice.length; i += 2) {
    const row = slice.slice(i, i + 2).map((l) => ({
      text: `${l.code === currentLang ? '✅ ' : ''}${l.flag} ${l.name}`,
      callback_data: `setlang:${l.code}`,
    }));
    rows.push(row);
  }

  const nav: Array<{ text: string; callback_data: string }> = [];
  if (safePage > 1) nav.push({ text: t(ui, 'btn_prev'), callback_data: `langpage:${safePage - 1}` });
  nav.push({ text: t(ui, 'btn_search'), callback_data: 'langsearch' });
  if (safePage < totalPages) nav.push({ text: t(ui, 'btn_next'), callback_data: `langpage:${safePage + 1}` });
  rows.push(nav);

  return { inline_keyboard: rows };
}

function translationResultButtons(recordId: string, ui: UILang, isFav = false) {
  return {
    inline_keyboard: [
      [
        { text: t(ui, 'btn_listen'), callback_data: `tts:${recordId}` },
        { text: t(ui, 'btn_copy'), callback_data: `copy:${recordId}` },
      ],
      [
        { text: isFav ? t(ui, 'btn_saved') : t(ui, 'btn_save'), callback_data: `fav:${recordId}` },
        { text: t(ui, 'btn_again'), callback_data: `again:${recordId}` },
      ],
      [{ text: t(ui, 'btn_change_lang'), callback_data: 'langpage:1' }],
    ],
  };
}

function settingsKeyboard(ui: UILang, autoTts: boolean) {
  return {
    inline_keyboard: [
      [{ text: t(ui, 'btn_change_lang'), callback_data: 'langpage:1' }],
      [
        { text: `${ui === 'en' ? '✅ ' : ''}🇬🇧 English`, callback_data: 'setui:en' },
        { text: `${ui === 'uz' ? '✅ ' : ''}🇺🇿 O'zbek`, callback_data: 'setui:uz' },
        { text: `${ui === 'ru' ? '✅ ' : ''}🇷🇺 Русский`, callback_data: 'setui:ru' },
      ],
      [{ text: `🔊 Auto TTS: ${autoTts ? 'ON' : 'OFF'}`, callback_data: 'toggle_tts' }],
    ],
  };
}

async function sendText(token: string, chatId: number, text: string, replyMarkup?: unknown): Promise<void> {
  // Telegram caps messages at 4096 chars
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += 3900) {
    chunks.push(text.slice(i, i + 3900));
  }
  for (let i = 0; i < chunks.length; i++) {
    await callTelegram(token, 'sendMessage', {
      chat_id: chatId,
      text: chunks[i],
      parse_mode: 'HTML',
      reply_markup: i === chunks.length - 1 ? replyMarkup : undefined,
      disable_web_page_preview: true,
    });
  }
}

async function handleCallback(token: string, cb: NonNullable<TelegramUpdate['callback_query']>): Promise<void> {
  const tgId = cb.from.id;
  const chatId = cb.message?.chat.id ?? tgId;
  const data = cb.data || '';
  const user = db.getOrCreateUser({ telegramId: tgId, username: cb.from.username, firstName: cb.from.first_name });
  const settings = db.getUserSettings(user.id);
  const ui = settings.uiLang;

  await callTelegram(token, 'answerCallbackQuery', { callback_query_id: cb.id }).catch(() => undefined);

  if (user.isBlocked) {
    await sendText(token, chatId, t(ui, 'blocked_msg'));
    return;
  }

  if (data.startsWith('langpage:')) {
    const page = Number(data.split(':')[1]) || 1;
    const totalPages = Math.ceil(SUPPORTED_LANGUAGES.length / LANGS_PER_PAGE);
    const cur = getLanguage(settings.targetLang);
    await sendText(
      token,
      chatId,
      t(ui, 'select_lang', { page, total: totalPages, flag: cur.flag, lang: cur.name }),
      languageInlineKeyboard(page, settings.targetLang, ui)
    );
    return;
  }

  if (data === 'langsearch') {
    userModes.set(tgId, 'search_lang');
    await sendText(token, chatId, t(ui, 'search_lang_prompt'));
    return;
  }

  if (data.startsWith('setlang:')) {
    const code = data.split(':')[1];
    const lang = getLanguage(code);
    db.updateUserSettings(user.id, { targetLang: lang.code });
    userModes.set(tgId, 'none');
    db.logBotActivity('out', `@${user.username}`, 'lang', `Target language set to ${lang.name}`);
    await sendText(token, chatId, t(ui, 'lang_updated', { flag: lang.flag, lang: lang.name }), mainMenuReplyKeyboard(ui));
    return;
  }

  if (data.startsWith('setui:')) {
    const nextUi = data.split(':')[1] as UILang;
    if (nextUi === 'en' || nextUi === 'uz' || nextUi === 'ru') {
      db.updateUserSettings(user.id, { uiLang: nextUi });
      await sendText(token, chatId, t(nextUi, 'ui_lang_updated'), mainMenuReplyKeyboard(nextUi));
    }
    return;
  }

  if (data === 'toggle_tts') {
    const updated = db.updateUserSettings(user.id, { autoTts: !settings.autoTts });
    const cur = getLanguage(updated.targetLang);
    await sendText(
      token,
      chatId,
      t(ui, 'settings_title', {
        flag: cur.flag,
        lang: cur.name,
        ui: updated.uiLang.toUpperCase(),
        tts: updated.autoTts ? 'ON' : 'OFF',
      }),
      settingsKeyboard(ui, updated.autoTts)
    );
    return;
  }

  if (data.startsWith('tts:')) {
    const id = data.slice(4);
    const rec = db.getTranslationById(id, user.id);
    const text = rec?.translatedText || translationCache.get(id)?.text;
    const tgt = rec?.targetLang || translationCache.get(id)?.targetLang || settings.targetLang;
    if (!text) {
      await sendText(token, chatId, t(ui, 'tts_failed'));
      return;
    }
    await callTelegram(token, 'sendChatAction', { chat_id: chatId, action: 'record_voice' }).catch(() => undefined);
    try {
      const audio = await synthesizeSpeech(text, tgt);
      const buf = Buffer.from(audio.audioBase64, 'base64');
      await sendTelegramMultipart(token, 'sendAudio', chatId, 'audio', buf, `polyglot_${tgt}.wav`, 'audio/wav', `🔊 ${getLanguage(tgt).name}`);
    } catch (err) {
      db.logError('telegram-tts', err instanceof Error ? err.message : 'TTS failed');
      await sendText(token, chatId, t(ui, 'tts_failed'));
    }
    return;
  }

  if (data.startsWith('copy:')) {
    const id = data.slice(5);
    const rec = db.getTranslationById(id, user.id);
    const text = rec?.translatedText || translationCache.get(id)?.text;
    if (text) {
      await sendText(token, chatId, t(ui, 'copy_hint', { text: escapeHtml(text.slice(0, 3500)) }));
    }
    return;
  }

  if (data.startsWith('fav:')) {
    const id = data.slice(4);
    const updated = db.toggleFavorite(id, user.id);
    if (updated) {
      await sendText(token, chatId, updated.isFavorite ? '⭐ Added to favorites.' : 'Removed from favorites.');
    }
    return;
  }

  if (data.startsWith('again:')) {
    const id = data.slice(6);
    const rec = db.getTranslationById(id, user.id);
    if (!rec) return;
    try {
      const res = await translateText(rec.originalText, settings.targetLang);
      const saved = db.addTranslation({
        userId: user.id,
        channel: 'telegram',
        type: rec.type,
        sourceLang: res.sourceLang,
        sourceLangName: res.sourceLangName,
        sourceConfidence: res.sourceConfidence,
        targetLang: res.targetLang,
        targetLangName: res.targetLangName,
        originalText: res.originalText,
        translatedText: res.translatedText,
      });
      translationCache.set(saved.id, { text: saved.translatedText, targetLang: saved.targetLang });
      const msg =
        `${t(ui, 'detected_text_header', {
          src_flag: res.sourceFlag,
          src_lang: res.sourceLangName,
          tgt_flag: res.targetFlag,
          tgt_lang: res.targetLangName,
        })}\n\n` +
        `<b>${escapeHtml(res.translatedText)}</b>`;
      await sendText(token, chatId, msg, translationResultButtons(saved.id, ui, saved.isFavorite));
    } catch (err) {
      db.logError('telegram-again', err instanceof Error ? err.message : 'failed');
      await sendText(token, chatId, t(ui, 'error_generic'));
    }
    return;
  }

  if (data === 'clear_history') {
    db.clearHistory(user.id);
    await sendText(token, chatId, t(ui, 'history_cleared'));
  }
}

async function handleMessage(token: string, message: NonNullable<TelegramUpdate['message']>): Promise<void> {
  const from = message.from;
  if (!from) return;
  const tgId = from.id;
  const chatId = message.chat.id;
  const user = db.getOrCreateUser({ telegramId: tgId, username: from.username, firstName: from.first_name });
  const settings = db.getUserSettings(user.id);
  const ui = settings.uiLang;

  if (user.isBlocked) {
    await sendText(token, chatId, t(ui, 'blocked_msg'));
    return;
  }

  // Throttling
  const now = Date.now();
  const prev = lastRequestAt.get(tgId) || 0;
  if (now - prev < RATE_LIMIT_MS && !message.text?.startsWith('/')) {
    await sendText(token, chatId, t(ui, 'rate_limit'));
    return;
  }
  lastRequestAt.set(tgId, now);

  const text = (message.text || '').trim();
  const isAdmin = getAdminIds().has(tgId);

  // Admin broadcast mode
  if (isAdmin && userModes.get(tgId) === 'admin_broadcast' && text && !text.startsWith('/')) {
    userModes.set(tgId, 'none');
    const result = await broadcastMessage(text);
    await sendText(token, chatId, `✅ Broadcast delivered to ${result.sent}/${result.total} users.`);
    return;
  }

  // Language search mode
  if (userModes.get(tgId) === 'search_lang' && text) {
    if (text === '/cancel') {
      userModes.set(tgId, 'none');
      await sendText(token, chatId, 'Cancelled.', mainMenuReplyKeyboard(ui));
      return;
    }
    const matches = findLanguageByQuery(text).slice(0, 8);
    if (matches.length === 0) {
      await sendText(token, chatId, t(ui, 'search_lang_empty', { query: escapeHtml(text) }));
      return;
    }
    const rows = matches.map((l) => [{ text: `${l.flag} ${l.name} (${l.nativeName})`, callback_data: `setlang:${l.code}` }]);
    await sendText(token, chatId, `Found ${matches.length} language(s):`, { inline_keyboard: rows });
    return;
  }

  // Commands & menu buttons
  if (text === '/start') {
    const cur = getLanguage(settings.targetLang);
    db.logBotActivity('in', `@${user.username}`, 'command', '/start');
    await sendText(token, chatId, t(ui, 'welcome', { flag: cur.flag, lang: cur.name }), mainMenuReplyKeyboard(ui));
    return;
  }

  if (text === '/help' || text === t(ui, 'menu_help')) {
    await sendText(token, chatId, t(ui, 'help_text'), mainMenuReplyKeyboard(ui));
    return;
  }

  if (text === '/lang' || text === t(ui, 'menu_lang')) {
    const cur = getLanguage(settings.targetLang);
    const totalPages = Math.ceil(SUPPORTED_LANGUAGES.length / LANGS_PER_PAGE);
    await sendText(
      token,
      chatId,
      t(ui, 'select_lang', { page: 1, total: totalPages, flag: cur.flag, lang: cur.name }),
      languageInlineKeyboard(1, settings.targetLang, ui)
    );
    return;
  }

  if (text === t(ui, 'menu_text')) {
    const cur = getLanguage(settings.targetLang);
    await sendText(token, chatId, t(ui, 'prompt_text', { flag: cur.flag, lang: cur.name }));
    return;
  }
  if (text === t(ui, 'menu_voice')) {
    const cur = getLanguage(settings.targetLang);
    await sendText(token, chatId, t(ui, 'prompt_voice', { flag: cur.flag, lang: cur.name }));
    return;
  }
  if (text === t(ui, 'menu_image')) {
    const cur = getLanguage(settings.targetLang);
    await sendText(token, chatId, t(ui, 'prompt_image', { flag: cur.flag, lang: cur.name }));
    return;
  }
  if (text === t(ui, 'menu_doc')) {
    await sendText(token, chatId, t(ui, 'prompt_doc'));
    return;
  }

  if (text === '/history' || text === t(ui, 'menu_history')) {
    const items = db.listHistory({ userId: user.id, limit: 8 });
    if (items.length === 0) {
      await sendText(token, chatId, t(ui, 'history_empty'));
      return;
    }
    const lines = items.map(
      (item, i) =>
        `${i + 1}. [${item.type}] ${getLanguage(item.sourceLang).flag} → ${getLanguage(item.targetLang).flag}\n` +
        `<i>${escapeHtml(item.originalText.slice(0, 80))}</i>\n` +
        `<b>${escapeHtml(item.translatedText.slice(0, 100))}</b>`
    );
    await sendText(token, chatId, `${t(ui, 'history_title', { count: items.length })}\n\n${lines.join('\n\n')}`, {
      inline_keyboard: [[{ text: t(ui, 'btn_clear_history'), callback_data: 'clear_history' }]],
    });
    return;
  }

  if (text === '/favorites' || text === t(ui, 'menu_fav')) {
    const items = db.listHistory({ userId: user.id, favoritesOnly: true, limit: 10 });
    if (items.length === 0) {
      await sendText(token, chatId, t(ui, 'fav_empty'));
      return;
    }
    const lines = items.map(
      (item, i) =>
        `${i + 1}. ${getLanguage(item.sourceLang).flag} → ${getLanguage(item.targetLang).flag}: <b>${escapeHtml(item.translatedText.slice(0, 120))}</b>`
    );
    await sendText(token, chatId, `${t(ui, 'fav_title', { count: items.length })}\n\n${lines.join('\n\n')}`);
    return;
  }

  if (text === '/settings' || text === t(ui, 'menu_settings')) {
    const cur = getLanguage(settings.targetLang);
    await sendText(
      token,
      chatId,
      t(ui, 'settings_title', {
        flag: cur.flag,
        lang: cur.name,
        ui: settings.uiLang.toUpperCase(),
        tts: settings.autoTts ? 'ON' : 'OFF',
      }),
      settingsKeyboard(ui, settings.autoTts)
    );
    return;
  }

  if (text === '/admin') {
    if (!isAdmin) {
      await sendText(token, chatId, 'Access denied. Administrator IDs are configured via ADMIN_TELEGRAM_IDS.');
      return;
    }
    const stats = db.getStats();
    await sendText(
      token,
      chatId,
      `<b>POLYGLOT Admin Panel</b>\n\n` +
        `Users: <b>${stats.totalUsers}</b> (Active today: ${stats.dailyUsers})\n` +
        `Translations: <b>${stats.totalTranslations}</b>\n` +
        `Text: ${stats.byType.text} · Voice: ${stats.byType.voice} · Image: ${stats.byType.image} · Doc: ${stats.byType.document}\n` +
        `Daily limit/user: ${stats.adminSettings.dailyLimitPerUser}\n` +
        `Error logs: ${stats.errorLogs.length}\n\n` +
        `Send /broadcast to message all Telegram users.`
    );
    return;
  }

  if (text === '/broadcast' && isAdmin) {
    userModes.set(tgId, 'admin_broadcast');
    await sendText(token, chatId, 'Send the broadcast message to deliver to all Telegram users.');
    return;
  }

  // Voice / Audio translation
  if (message.voice || message.audio) {
    const usage = db.incrementUsage(user.id);
    if (!usage.allowed) {
      await sendText(token, chatId, `Daily limit reached (${usage.limit}). Please try again tomorrow.`);
      return;
    }
    const fileId = message.voice ? message.voice.file_id : message.audio!.file_id;
    const extHint = message.voice ? 'oga' : message.audio?.file_name || 'mp3';
    db.logBotActivity('in', `@${user.username}`, 'voice', 'Received voice/audio message');
    await sendText(token, chatId, t(ui, 'processing_voice'));
    await callTelegram(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => undefined);

    try {
      const { buffer } = await downloadTelegramFile(token, fileId);
      const res = await transcribeAndTranslateVoice(buffer, extHint, settings.targetLang);
      if (res.noSpeech) {
        await sendText(token, chatId, t(ui, 'voice_failed'));
        return;
      }
      const saved = db.addTranslation({
        userId: user.id,
        channel: 'telegram',
        type: 'voice',
        sourceLang: res.sourceLang,
        sourceLangName: res.sourceLangName,
        sourceConfidence: res.sourceConfidence,
        targetLang: res.targetLang,
        targetLangName: res.targetLangName,
        originalText: res.originalText,
        translatedText: res.translatedText,
      });
      translationCache.set(saved.id, { text: saved.translatedText, targetLang: saved.targetLang });
      const uncertain = res.isUncertain ? t(ui, 'uncertain_note', { conf: res.sourceConfidence }) : '';
      const reply =
        `${t(ui, 'detected_voice_header', { src_lang: res.sourceLangName, src_flag: res.sourceFlag })}${uncertain}\n\n` +
        `${t(ui, 'recognized_speech')}\n"${escapeHtml(res.originalText)}"\n\n` +
        `${t(ui, 'translation_label', { tgt_lang: res.targetLangName })}\n<b>"${escapeHtml(res.translatedText)}"</b>`;
      await sendText(token, chatId, reply, translationResultButtons(saved.id, ui, saved.isFavorite));
      db.logBotActivity('out', `@${user.username}`, 'voice', `${res.sourceLangName} → ${res.targetLangName}`);

      if (settings.autoTts) {
        const audio = await synthesizeSpeech(res.translatedText, res.targetLang).catch(() => null);
        if (audio) {
          await sendTelegramMultipart(
            token,
            'sendAudio',
            chatId,
            'audio',
            Buffer.from(audio.audioBase64, 'base64'),
            `polyglot_${res.targetLang}.wav`,
            'audio/wav'
          ).catch(() => undefined);
        }
      }
    } catch (err) {
      db.logError('telegram-voice', err instanceof Error ? err.message : 'Voice processing failed');
      await sendText(token, chatId, t(ui, 'voice_failed'));
    }
    return;
  }

  // Image OCR translation
  if (message.photo && message.photo.length > 0) {
    const usage = db.incrementUsage(user.id);
    if (!usage.allowed) {
      await sendText(token, chatId, `Daily limit reached (${usage.limit}). Please try again tomorrow.`);
      return;
    }
    const largest = message.photo[message.photo.length - 1];
    db.logBotActivity('in', `@${user.username}`, 'image', 'Received photo for OCR translation');
    await sendText(token, chatId, t(ui, 'processing_image'));

    try {
      const { buffer } = await downloadTelegramFile(token, largest.file_id);
      const res = await ocrAndTranslateImage(buffer, 'image/jpeg', settings.targetLang);
      if (res.noText) {
        await sendText(token, chatId, t(ui, 'image_no_text'));
        return;
      }
      const saved = db.addTranslation({
        userId: user.id,
        channel: 'telegram',
        type: 'image',
        sourceLang: res.sourceLang,
        sourceLangName: res.sourceLangName,
        sourceConfidence: res.sourceConfidence,
        targetLang: res.targetLang,
        targetLangName: res.targetLangName,
        originalText: res.originalText,
        translatedText: res.translatedText,
      });
      translationCache.set(saved.id, { text: saved.translatedText, targetLang: saved.targetLang });
      const reply =
        `${t(ui, 'detected_text_header', {
          src_flag: res.sourceFlag,
          src_lang: res.sourceLangName,
          tgt_flag: res.targetFlag,
          tgt_lang: res.targetLangName,
        })}\n\n` +
        `${t(ui, 'extracted_text')}\n${escapeHtml(res.originalText.slice(0, 1200))}\n\n` +
        `${t(ui, 'translation_label', { tgt_lang: res.targetLangName })}\n<b>${escapeHtml(res.translatedText)}</b>`;
      await sendText(token, chatId, reply, translationResultButtons(saved.id, ui, saved.isFavorite));
      db.logBotActivity('out', `@${user.username}`, 'image', `${res.sourceLangName} → ${res.targetLangName}`);
    } catch (err) {
      db.logError('telegram-image', err instanceof Error ? err.message : 'OCR failed');
      await sendText(token, chatId, t(ui, 'error_generic'));
    }
    return;
  }

  // Document translation
  if (message.document) {
    const doc = message.document;
    const maxBytes = db.getAdminSettings().maxFileSizeMb * 1024 * 1024;
    const fileName = doc.file_name || 'document.txt';
    const allowedExt = ['.pdf', '.docx', '.txt'];
    const lower = fileName.toLowerCase();
    if (!allowedExt.some((ext) => lower.endsWith(ext)) || (doc.file_size && doc.file_size > maxBytes)) {
      await sendText(token, chatId, t(ui, 'doc_invalid'));
      return;
    }
    const usage = db.incrementUsage(user.id);
    if (!usage.allowed) {
      await sendText(token, chatId, `Daily limit reached (${usage.limit}). Please try again tomorrow.`);
      return;
    }
    db.logBotActivity('in', `@${user.username}`, 'document', fileName);
    await sendText(token, chatId, t(ui, 'processing_doc'));

    try {
      const { buffer } = await downloadTelegramFile(token, doc.file_id);
      const res = await translateDocument(buffer, fileName, doc.mime_type || 'application/octet-stream', settings.targetLang);
      db.addTranslation({
        userId: user.id,
        channel: 'telegram',
        type: 'document',
        sourceLang: res.sourceLang,
        sourceLangName: res.sourceLangName,
        sourceConfidence: res.sourceConfidence,
        targetLang: res.targetLang,
        targetLangName: res.targetLangName,
        originalText: res.originalText.slice(0, 2000),
        translatedText: res.translatedText.slice(0, 2000),
        fileName,
      });
      await sendTelegramMultipart(
        token,
        'sendDocument',
        chatId,
        'document',
        Buffer.from(res.outputBase64, 'base64'),
        res.outputFileName,
        res.outputMimeType,
        t(ui, 'doc_done', {
          src_flag: res.sourceFlag,
          src_lang: res.sourceLangName,
          tgt_flag: res.targetFlag,
          tgt_lang: res.targetLangName,
        })
      );
      db.logBotActivity('out', `@${user.username}`, 'document', `Sent ${res.outputFileName}`);
    } catch (err) {
      db.logError('telegram-doc', err instanceof Error ? err.message : 'Document translation failed');
      await sendText(token, chatId, t(ui, 'error_generic'));
    }
    return;
  }

  // Regular text message translation
  if (text) {
    const usage = db.incrementUsage(user.id);
    if (!usage.allowed) {
      await sendText(token, chatId, `Daily limit reached (${usage.limit}). Please try again tomorrow.`);
      return;
    }
    db.logBotActivity('in', `@${user.username}`, 'text', text.slice(0, 80));
    await callTelegram(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => undefined);

    try {
      const res = await translateText(text, settings.targetLang);
      const saved = db.addTranslation({
        userId: user.id,
        channel: 'telegram',
        type: 'text',
        sourceLang: res.sourceLang,
        sourceLangName: res.sourceLangName,
        sourceConfidence: res.sourceConfidence,
        targetLang: res.targetLang,
        targetLangName: res.targetLangName,
        originalText: res.originalText,
        translatedText: res.translatedText,
      });
      translationCache.set(saved.id, { text: saved.translatedText, targetLang: saved.targetLang });
      const reply =
        `${t(ui, 'detected_text_header', {
          src_flag: res.sourceFlag,
          src_lang: res.sourceLangName,
          tgt_flag: res.targetFlag,
          tgt_lang: res.targetLangName,
        })}\n\n` +
        `Original text:\n${escapeHtml(res.originalText)}\n\n` +
        `Translation:\n<b>${escapeHtml(res.translatedText)}</b>`;
      await sendText(token, chatId, reply, translationResultButtons(saved.id, ui, saved.isFavorite));
      db.logBotActivity('out', `@${user.username}`, 'text', `${res.sourceLangName} → ${res.targetLangName}`);
      if (settings.autoTts) {
        const audio = await synthesizeSpeech(res.translatedText, res.targetLang).catch(() => null);
        if (audio) {
          await sendTelegramMultipart(
            token,
            'sendAudio',
            chatId,
            'audio',
            Buffer.from(audio.audioBase64, 'base64'),
            `polyglot_${res.targetLang}.wav`,
            'audio/wav'
          ).catch(() => undefined);
        }
      }
    } catch (err) {
      db.logError('telegram-text', err instanceof Error ? err.message : 'Text translation failed');
      await sendText(token, chatId, t(ui, 'error_generic'));
    }
  }
}

async function pollLoop(token: string): Promise<void> {
  while (polling && activeToken === token) {
    pollAbortController = new AbortController();
    try {
      const updates = await callTelegram<TelegramUpdate[]>(
        token,
        'getUpdates',
        {
          offset: pollOffset,
          timeout: 25,
          allowed_updates: ['message', 'callback_query'],
        },
        pollAbortController.signal
      );
      lastError = null;
      for (const upd of updates || []) {
        pollOffset = upd.update_id + 1;
        if (upd.callback_query) {
          handleCallback(token, upd.callback_query).catch((err) => {
            db.logError('telegram-cb', err instanceof Error ? err.message : 'callback failed');
          });
        } else if (upd.message) {
          handleMessage(token, upd.message).catch((err) => {
            db.logError('telegram-msg', err instanceof Error ? err.message : 'message failed');
          });
        }
      }
    } catch (err) {
      if (!polling) break;
      const msg = err instanceof Error ? err.message : 'Polling interrupted';
      if (!msg.includes('aborted')) {
        lastError = msg;
        db.logError('telegram-poll', msg);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
}

export async function connectTelegramBot(token: string): Promise<{ ok: true; bot: TelegramBotInfo }> {
  const cleanToken = token.trim();
  if (!/^\d{6,}:[A-Za-z0-9_-]{25,}$/.test(cleanToken)) {
    throw new Error('Invalid Telegram Bot token format. Copy the exact token from @BotFather.');
  }

  // Stop any existing polling first
  disconnectTelegramBot();

  const me = await callTelegram<TelegramBotInfo>(cleanToken, 'getMe');
  // Delete webhook if previously set so long-polling works reliably
  await callTelegram(cleanToken, 'deleteWebhook', { drop_pending_updates: false }).catch(() => undefined);

  activeToken = cleanToken;
  botInfo = me;
  polling = true;
  pollOffset = 0;
  lastError = null;
  connectedAt = new Date().toISOString();

  db.logBotActivity('system', `@${me.username}`, 'connected', 'Live Telegram bot connected via long-polling');
  void pollLoop(cleanToken);
  return { ok: true, bot: me };
}

export function disconnectTelegramBot(): void {
  const prevName = botInfo?.username;
  polling = false;
  if (pollAbortController) {
    pollAbortController.abort();
    pollAbortController = null;
  }
  activeToken = null;
  botInfo = null;
  connectedAt = null;
  if (prevName) {
    db.logBotActivity('system', `@${prevName}`, 'disconnected', 'Live Telegram bot disconnected');
  }
}

export function getTelegramStatus() {
  return {
    connected: Boolean(polling && activeToken && botInfo),
    bot: botInfo,
    connectedAt,
    lastError,
    envTokenPresent: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_TOKEN.trim().length > 0),
    adminIdsCount: getAdminIds().size,
  };
}

export async function broadcastMessage(text: string): Promise<{ total: number; sent: number }> {
  if (!activeToken || !polling) {
    throw new Error('Telegram bot is not currently connected.');
  }
  const tgUsers = db.listUsers().filter((u) => u.telegramId !== null && !u.isBlocked);
  let sent = 0;
  for (const u of tgUsers) {
    try {
      await sendText(activeToken, u.telegramId!, escapeHtml(text));
      sent += 1;
    } catch {
      /* user may have blocked bot */
    }
  }
  db.logBotActivity('system', 'admin', 'broadcast', `Delivered to ${sent}/${tgUsers.length} users`);
  return { total: tgUsers.length, sent };
}

export async function autoConnectFromEnv(): Promise<void> {
  const envToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (envToken) {
    try {
      await connectTelegramBot(envToken);
      console.log(`[POLYGLOT] Connected live Telegram bot @${botInfo?.username}`);
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Auto-connect failed';
      console.error('[POLYGLOT] Failed to auto-connect TELEGRAM_BOT_TOKEN:', lastError);
    }
  }
}
