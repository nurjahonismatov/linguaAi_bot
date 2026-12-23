import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import { SUPPORTED_LANGUAGES, isSupportedLanguageCode } from './shared/languages.ts';
import { db, type TranslationType } from './server/db.ts';
import {
  translateText,
  transcribeAndTranslateVoice,
  ocrAndTranslateImage,
  translateDocument,
  synthesizeSpeech,
  isGeminiConfigured,
} from './server/geminiService.ts';
import {
  connectTelegramBot,
  disconnectTelegramBot,
  getTelegramStatus,
  broadcastMessage,
  autoConnectFromEnv,
} from './server/telegramBot.ts';

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '5mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const PYTHON_PROJECT_DIR = path.resolve(process.cwd(), 'polyglot_bot');

function walkProjectFiles(dir: string, baseDir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__pycache__' || entry.name === '.git' || entry.name.endsWith('.pyc')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkProjectFiles(full, baseDir));
    } else {
      results.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

// --- Languages & Preferences ---
app.get('/api/languages', (_req, res) => {
  res.json({ languages: SUPPORTED_LANGUAGES });
});

app.get('/api/settings', (_req, res) => {
  const settings = db.getUserSettings(db.WEB_USER_ID);
  res.json({ settings });
});

app.put('/api/settings', (req, res) => {
  const { targetLang, uiLang, autoTts } = req.body ?? {};
  const patch: { targetLang?: string; uiLang?: 'en' | 'uz' | 'ru'; autoTts?: boolean } = {};
  if (typeof targetLang === 'string' && isSupportedLanguageCode(targetLang)) {
    patch.targetLang = targetLang.toLowerCase();
  }
  if (uiLang === 'en' || uiLang === 'uz' || uiLang === 'ru') {
    patch.uiLang = uiLang;
  }
  if (typeof autoTts === 'boolean') {
    patch.autoTts = autoTts;
  }
  const settings = db.updateUserSettings(db.WEB_USER_ID, patch);
  res.json({ settings });
});

// --- Live Translation Endpoints ---
app.post('/api/translate/text', async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const targetLang =
      typeof req.body?.targetLang === 'string' && isSupportedLanguageCode(req.body.targetLang)
        ? req.body.targetLang
        : db.getUserSettings(db.WEB_USER_ID).targetLang;

    if (!text.trim()) {
      res.status(400).json({ error: 'Please enter some text to translate.' });
      return;
    }

    const result = await translateText(text, targetLang);
    const record = db.addTranslation({
      userId: db.WEB_USER_ID,
      channel: 'web',
      type: 'text',
      sourceLang: result.sourceLang,
      sourceLangName: result.sourceLangName,
      sourceConfidence: result.sourceConfidence,
      targetLang: result.targetLang,
      targetLangName: result.targetLangName,
      originalText: result.originalText,
      translatedText: result.translatedText,
    });
    res.json({ result, record });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Translation failed.';
    db.logError('api-text', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/translate/voice', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please upload or record an audio file.' });
      return;
    }
    const targetLang =
      typeof req.body?.targetLang === 'string' && isSupportedLanguageCode(req.body.targetLang)
        ? req.body.targetLang
        : db.getUserSettings(db.WEB_USER_ID).targetLang;

    const result = await transcribeAndTranslateVoice(req.file.buffer, req.file.originalname || 'voice.webm', targetLang);
    if (result.noSpeech) {
      res.json({ result, record: null });
      return;
    }
    const record = db.addTranslation({
      userId: db.WEB_USER_ID,
      channel: 'web',
      type: 'voice',
      sourceLang: result.sourceLang,
      sourceLangName: result.sourceLangName,
      sourceConfidence: result.sourceConfidence,
      targetLang: result.targetLang,
      targetLangName: result.targetLangName,
      originalText: result.originalText,
      translatedText: result.translatedText,
      fileName: req.file.originalname,
    });
    res.json({ result, record });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Voice translation failed.';
    db.logError('api-voice', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/translate/image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please upload an image file.' });
      return;
    }
    if (!req.file.mimetype.startsWith('image/')) {
      res.status(400).json({ error: 'Unsupported file type. Upload PNG, JPG, or WEBP.' });
      return;
    }
    const targetLang =
      typeof req.body?.targetLang === 'string' && isSupportedLanguageCode(req.body.targetLang)
        ? req.body.targetLang
        : db.getUserSettings(db.WEB_USER_ID).targetLang;

    const result = await ocrAndTranslateImage(req.file.buffer, req.file.mimetype, targetLang);
    if (result.noText) {
      res.json({ result, record: null });
      return;
    }
    const record = db.addTranslation({
      userId: db.WEB_USER_ID,
      channel: 'web',
      type: 'image',
      sourceLang: result.sourceLang,
      sourceLangName: result.sourceLangName,
      sourceConfidence: result.sourceConfidence,
      targetLang: result.targetLang,
      targetLangName: result.targetLangName,
      originalText: result.originalText,
      translatedText: result.translatedText,
      fileName: req.file.originalname,
    });
    res.json({ result, record });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Image OCR translation failed.';
    db.logError('api-image', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/translate/document', upload.single('document'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please upload a PDF, DOCX, or TXT file.' });
      return;
    }
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (!['.pdf', '.docx', '.txt'].includes(ext)) {
      res.status(400).json({ error: 'Unsupported document format. Use PDF, DOCX, or TXT.' });
      return;
    }
    const targetLang =
      typeof req.body?.targetLang === 'string' && isSupportedLanguageCode(req.body.targetLang)
        ? req.body.targetLang
        : db.getUserSettings(db.WEB_USER_ID).targetLang;

    const result = await translateDocument(req.file.buffer, req.file.originalname, req.file.mimetype, targetLang);
    const record = db.addTranslation({
      userId: db.WEB_USER_ID,
      channel: 'web',
      type: 'document',
      sourceLang: result.sourceLang,
      sourceLangName: result.sourceLangName,
      sourceConfidence: result.sourceConfidence,
      targetLang: result.targetLang,
      targetLangName: result.targetLangName,
      originalText: result.originalText.slice(0, 3000),
      translatedText: result.translatedText.slice(0, 3000),
      fileName: req.file.originalname,
    });
    res.json({ result, record });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Document translation failed.';
    db.logError('api-document', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/tts', async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const targetLang =
      typeof req.body?.targetLang === 'string' && isSupportedLanguageCode(req.body.targetLang)
        ? req.body.targetLang
        : 'en';
    const audio = await synthesizeSpeech(text, targetLang);
    res.json(audio);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Speech synthesis failed.';
    db.logError('api-tts', message);
    res.status(500).json({ error: message });
  }
});

// --- History & Favorites ---
app.get('/api/history', (req, res) => {
  const type = req.query.type as TranslationType | 'all' | undefined;
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const favoritesOnly = req.query.favorites === 'true';
  const items = db.listHistory({ type: type || 'all', search, favoritesOnly, limit: 200 });
  res.json({ items });
});

app.post('/api/history/:id/favorite', (req, res) => {
  const updated = db.toggleFavorite(req.params.id);
  if (!updated) {
    res.status(404).json({ error: 'Translation entry not found.' });
    return;
  }
  res.json({ record: updated });
});

app.delete('/api/history/:id', (req, res) => {
  const ok = db.deleteHistoryItem(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Translation entry not found.' });
    return;
  }
  res.json({ ok: true });
});

app.delete('/api/history', (_req, res) => {
  const removed = db.clearHistory();
  res.json({ removed });
});

// --- Live Telegram Bot & Admin ---
app.get('/api/telegram/status', (_req, res) => {
  res.json({
    ...getTelegramStatus(),
    geminiConfigured: isGeminiConfigured(),
    stats: db.getStats(),
  });
});

app.post('/api/telegram/connect', async (req, res) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const connected = await connectTelegramBot(token);
    res.json({ ...connected, status: getTelegramStatus() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to connect Telegram bot.';
    db.logError('telegram-connect', message);
    res.status(400).json({ error: message });
  }
});

app.post('/api/telegram/disconnect', (_req, res) => {
  disconnectTelegramBot();
  res.json({ ok: true, status: getTelegramStatus() });
});

app.get('/api/admin/users', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  res.json({ users: db.listUsers(search) });
});

app.post('/api/admin/users/:id/block', (req, res) => {
  const blocked = Boolean(req.body?.blocked);
  const user = db.setUserBlocked(req.params.id, blocked);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user });
});

app.put('/api/admin/settings', (req, res) => {
  const updated = db.updateAdminSettings(req.body ?? {});
  res.json({ adminSettings: updated });
});

app.post('/api/admin/broadcast', async (req, res) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Broadcast message cannot be empty.' });
      return;
    }
    const result = await broadcastMessage(message);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Broadcast failed.' });
  }
});

// --- Python aiogram Project Explorer & Zip Export ---
app.get('/api/python-project/files', (_req, res) => {
  const files = walkProjectFiles(PYTHON_PROJECT_DIR, PYTHON_PROJECT_DIR);
  res.json({ files });
});

app.get('/api/python-project/file', (req, res) => {
  const rel = typeof req.query.path === 'string' ? req.query.path : '';
  if (!rel || rel.includes('\0')) {
    res.status(400).json({ error: 'Invalid file path.' });
    return;
  }
  const resolved = path.resolve(PYTHON_PROJECT_DIR, rel);
  if (!resolved.startsWith(PYTHON_PROJECT_DIR + path.sep) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const content = fs.readFileSync(resolved, 'utf-8');
  res.json({ path: rel.replace(/\\/g, '/'), content });
});

app.get('/api/python-project/download', async (_req, res) => {
  try {
    const zip = new JSZip();
    const files = walkProjectFiles(PYTHON_PROJECT_DIR, PYTHON_PROJECT_DIR);
    for (const rel of files) {
      const full = path.resolve(PYTHON_PROJECT_DIR, rel);
      if (full.startsWith(PYTHON_PROJECT_DIR + path.sep) && fs.existsSync(full)) {
        zip.file(`polyglot_bot/${rel}`, fs.readFileSync(full));
      }
    }
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="polyglot_bot.zip"');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to build zip archive.' });
  }
});

// Error handler for Multer upload limits
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'File exceeds the 15 MB upload limit.' });
    return;
  }
  next(err);
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[POLYGLOT] Live server listening on http://localhost:${PORT}`);
    void autoConnectFromEnv();
  });
}

void startServer();
