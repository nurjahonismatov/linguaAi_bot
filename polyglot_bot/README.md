# POLYGLOT — Multilingual Telegram Translator Bot

Production-ready Telegram bot built with **Python 3.11+**, **aiogram 3.x**, **SQLAlchemy 2.x async + SQLite**, and a modular provider abstraction layer supporting **35 languages** across text, voice, image (OCR), document (PDF/DOCX/TXT), and text-to-speech translation.

---

## 1. Create the Bot with @BotFather

1. Open Telegram and message **@BotFather**.
2. Send `/newbot`.
3. Enter a display name (e.g., `POLYGLOT Translator`).
4. Enter a unique username ending in `bot` (e.g., `my_polyglot_translator_bot`).
5. Copy the returned `BOT_TOKEN`.
6. Optional recommended commands via `/setcommands`:
   ```
   start - Main menu
   lang - Select target language
   history - Translation history
   favorites - Saved translations
   settings - Preferences
   help - Help guide
   ```
7. Get your numeric Telegram user ID from **@userinfobot** and place it in `ADMIN_IDS`.

---

## 2. Installation (Windows PowerShell)

```powershell
# 1. Open the project folder
cd polyglot_bot

# 2. Create and activate a virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 3. Install dependencies
python -m pip install --upgrade pip
pip install -r requirements.txt

# 4. Copy environment template and configure keys
Copy-Item .env.example .env
notepad .env
```

### Install FFmpeg (required for Telegram voice note conversion)

```powershell
winget install Gyan.FFmpeg
# Restart PowerShell and verify:
ffmpeg -version
```

### Optional: Install Tesseract OCR (for offline OCR fallback)

```powershell
winget install UB-Mannheim.TesseractOCR
# Set TESSERACT_CMD in .env to:
# C:\Program Files\Tesseract-OCR\tesseract.exe
```

### Run the Bot

```powershell
python bot.py
```

---

## 3. Providers: Free vs Paid Tiers

POLYGLOT uses a provider abstraction layer so you can swap engines in `.env` without modifying handlers:

| Capability | Free / Free-Tier Option | Paid / High-Volume Option | Notes |
| --- | --- | --- | --- |
| **Translation (35 langs)** | `google_free` (via `deep-translator`) or Gemini free tier | `GEMINI_API_KEY` or `DEEPL_API_KEY` (26/35 langs) | `google_free` works for testing without a key but has rate limits; Gemini covers all 35 languages including Uzbek, Kazakh, Kyrgyz, Azerbaijani. |
| **Speech Recognition (STT)** | `STT_PROVIDER=local_whisper` (free, runs locally via `faster-whisper`) or Groq free tier | `GROQ_API_KEY` (`whisper-large-v3`) or `OPENAI_API_KEY` (`whisper-1`) | Always performs automatic spoken language detection. |
| **Image OCR** | `tesseract` (offline, free) or `ocr_space` (free tier) | `GEMINI_API_KEY` (best for mixed scripts, screenshots, and handwriting) | Scanned PDFs automatically fall back to OCR. |
| **Text-to-Speech (TTS)** | `edge_tts` (free Microsoft neural voices, covers 34/35 languages) | `OPENAI_API_KEY` (`tts-1`) | Kyrgyz gracefully falls back with an explanatory message if unavailable. |

> **Important:** No public third-party API guarantees unlimited free usage. For production traffic, enable billing on your preferred provider and configure `DAILY_USER_LIMIT` in `.env`.

---

## 4. Testing Checklist

1. **Auto-detected Voice Translation (Core Test):**
   - Run `/lang` and pick **English**.
   - Send a voice message in **Uzbek** (`"Men bugun yangi loyiha boshlamoqchiman."`).
   - Verify the bot detects Uzbek, transcribes verbatim, and translates to English.
   - Repeat with **Russian**, **Turkish**, **Arabic**, and **German** voice messages.
   - Switch target language to **Uzbek** and send an **English** voice message. Verify it never confuses source and target languages.
2. **Persistence Test:**
   - Select **German** as your target language.
   - Stop (`Ctrl+C`) and restart `python bot.py`.
   - Send text directly — verify it still translates to **German**.
3. **Image & Document Tests:**
   - Send a screenshot containing printed text.
   - Send a blank photo — verify the friendly no-text message.
   - Send a `.txt`, `.docx`, and `.pdf` (digital and scanned). Verify a translated file is returned.
4. **History, Favorites & Admin:**
   - Tap **Save**, **Listen**, **Copy Text**, and **Translate Again**.
   - Open `/history` and `/favorites`, test deletion.
   - Run `/admin` from your `ADMIN_IDS` account and verify non-admin accounts are denied.

---

## 5. Project Structure

```
polyglot_bot/
├── bot.py
├── config.py
├── requirements.txt
├── .env.example
├── .gitignore
├── README.md
├── handlers/        # start, text, voice, image, document, languages, history, favorites, settings, admin
├── services/        # languages, translator, language_detector, speech_recognition, text_to_speech, ocr, document_processor, audio_processor
├── database/        # models, database, queries
├── keyboards/       # main_menu, languages, inline
├── middlewares/     # throttling
├── utils/           # helpers, validators, logger, i18n
└── locales/         # uz.json, en.json, ru.json
```
