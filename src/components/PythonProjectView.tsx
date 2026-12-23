import { useState, useEffect } from 'react';
import { Download, Copy, Check, FileCode2, FolderOpen } from 'lucide-react';
import { api } from '../api.ts';

export function PythonProjectView() {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('bot.py');
  const [content, setContent] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'code' | 'setup'>('code');

  useEffect(() => {
    void api.listPythonFiles().then((res) => {
      setFiles(res.files);
      if (res.files.includes('bot.py')) {
        setSelectedFile('bot.py');
      } else if (res.files.length > 0) {
        setSelectedFile(res.files[0]);
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedFile) return;
    setLoadingFile(true);
    void api
      .readPythonFile(selectedFile)
      .then((res) => setContent(res.content))
      .finally(() => setLoadingFile(false));
  }, [selectedFile]);

  function handleCopy() {
    void navigator.clipboard.writeText(content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Python aiogram 3.x Bot Project</h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            Complete modular source tree ({files.length} files) · Syntax-verified with Python 3.11
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0D1729] p-1">
            <button
              onClick={() => setActiveSubTab('code')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeSubTab === 'code' ? 'bg-[#14B8A6] text-[#041219]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Source Explorer
            </button>
            <button
              onClick={() => setActiveSubTab('setup')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeSubTab === 'setup' ? 'bg-[#14B8A6] text-[#041219]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Setup & API Guide
            </button>
          </div>

          <a
            href="/api/python-project/download"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-[#041219] hover:bg-[#2DD4BF] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download .zip
          </a>
        </div>
      </div>

      {activeSubTab === 'code' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-white/[0.08] bg-[#0D1729] overflow-hidden min-h-[540px]">
          <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-white/[0.08] max-h-[580px] overflow-y-auto p-3">
            <div className="flex items-center gap-2 px-2 pb-2 text-xs font-medium text-slate-400">
              <FolderOpen className="h-3.5 w-3.5 text-[#2DD4BF]" />
              polyglot_bot/
            </div>
            <div className="space-y-0.5">
              {files.map((f) => {
                const active = f === selectedFile;
                return (
                  <button
                    key={f}
                    onClick={() => setSelectedFile(f)}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                      active ? 'bg-[#14B8A6]/15 text-[#2DD4BF]' : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <span className="truncate">{f}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="lg:col-span-9 flex flex-col min-w-0">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
              <span className="font-mono text-xs text-slate-300 truncate">polyglot_bot/{selectedFile}</span>
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#111E35] px-2.5 py-1 text-xs text-slate-200 hover:bg-[#162642] transition-colors shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#2DD4BF]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-[#08101E] p-4">
              {loadingFile ? (
                <p className="text-xs text-slate-500">Loading file...</p>
              ) : (
                <pre className="font-mono text-xs leading-relaxed text-slate-200 whitespace-pre">
                  <code>{content}</code>
                </pre>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-xl border border-white/[0.08] bg-[#0D1729] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">01. Windows PowerShell Installation</h3>
            <pre className="rounded-lg bg-[#08101E] p-3.5 font-mono text-xs leading-relaxed text-slate-200 overflow-x-auto">
{`cd polyglot_bot
python -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
winget install Gyan.FFmpeg
python bot.py`}
            </pre>
            <p className="text-xs text-slate-400">
              FFmpeg converts Telegram voice notes (.oga) into 16kHz mono WAV for accurate multilingual speech recognition.
            </p>
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#0D1729] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">02. BotFather Setup</h3>
            <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
              <li>Message <strong>@BotFather</strong> on Telegram and run <code>/newbot</code>.</li>
              <li>Pick a display name (POLYGLOT) and a unique username ending in <code>bot</code>.</li>
              <li>Copy the token into <code>BOT_TOKEN</code> in <code>.env</code> (or paste it in the <strong>Live Bot</strong> tab).</li>
              <li>Message <strong>@userinfobot</strong> to copy your numeric ID into <code>ADMIN_IDS</code>.</li>
            </ol>
          </section>

          <section className="lg:col-span-2 rounded-xl border border-white/[0.08] bg-[#0D1729] p-5 overflow-x-auto">
            <h3 className="text-sm font-semibold text-white mb-3">03. Free vs Paid Provider Guide</h3>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-slate-400">
                  <th className="py-2.5 pr-4">Feature</th>
                  <th className="py-2.5 pr-4">Free / Free-Tier Option</th>
                  <th className="py-2.5 pr-4">Production / Paid Option</th>
                  <th className="py-2.5">Coverage Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-slate-300">
                <tr>
                  <td className="py-3 pr-4 font-medium text-white">Translation</td>
                  <td className="py-3 pr-4 font-mono">google_free (deep-translator)</td>
                  <td className="py-3 pr-4 font-mono">GEMINI_API_KEY / DEEPL_API_KEY</td>
                  <td className="py-3">Gemini covers all 35 languages; DeepL covers 26/35 (no Uzbek/Kazakh/Kyrgyz).</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-white">Speech Recognition</td>
                  <td className="py-3 pr-4 font-mono">local_whisper (faster-whisper)</td>
                  <td className="py-3 pr-4 font-mono">GROQ_API_KEY / OPENAI_API_KEY</td>
                  <td className="py-3">Always runs automatic spoken language detection without forcing source language.</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-white">Image OCR</td>
                  <td className="py-3 pr-4 font-mono">tesseract / ocr_space</td>
                  <td className="py-3 pr-4 font-mono">GEMINI_API_KEY</td>
                  <td className="py-3">Gemini handles screenshots, photos, mixed scripts, and clear handwriting best.</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-white">Text-to-Speech</td>
                  <td className="py-3 pr-4 font-mono">edge_tts (Microsoft Neural)</td>
                  <td className="py-3 pr-4 font-mono">OPENAI_API_KEY (tts-1)</td>
                  <td className="py-3">edge_tts is free and covers 34/35 languages (Kyrgyz falls back gracefully).</td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
}
