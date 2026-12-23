import { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Upload,
  Copy,
  Check,
  Volume2,
  Star,
  RotateCcw,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Download,
  Globe,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { getLanguage } from '../../shared/languages.ts';
import { api } from '../api.ts';
import type { TranslationRecord, TranslationResult, TranslationType } from '../types.ts';

interface Props {
  targetLang: string;
  onOpenLangPicker: () => void;
  onHistoryChanged: () => void;
  autoTts: boolean;
}

const SAMPLE_TEXTS = [
  { label: 'Uzbek', text: 'Salom, bugun ob-havo juda yaxshi. Men yangi loyiha boshlamoqchiman.' },
  { label: 'Russian', text: 'Здравствуйте! Подскажите, пожалуйста, где находится ближайшая станция метро?' },
  { label: 'Turkish', text: 'Bugün toplantımız saat üçte başlıyor, lütfen belgeleri hazırlayın.' },
  { label: 'Japanese', text: '新しい多言語翻訳アシスタントの開発を進めています。' },
  { label: 'Arabic', text: 'مرحباً، أود ترجمة هذا المستند إلى اللغة المختارة بدقة عالية.' },
];

export function TranslatorView({ targetLang, onOpenLangPicker, onHistoryChanged, autoTts }: Props) {
  const [mode, setMode] = useState<TranslationType>('text');
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [record, setRecord] = useState<TranslationRecord | null>(null);
  const [copied, setCopied] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const targetInfo = getLanguage(targetLang);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
    };
  }, [selectedImagePreview]);

  async function playTts(text: string, langCode: string) {
    setTtsLoading(true);
    setError(null);
    try {
      const { audioBase64, mimeType } = await api.synthesizeSpeech(text, langCode);
      const src = `data:${mimeType};base64,${audioBase64}`;
      if (audioElRef.current) {
        audioElRef.current.src = src;
        await audioElRef.current.play();
      } else {
        const audio = new Audio(src);
        await audio.play();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audio playback is unavailable right now.');
    } finally {
      setTtsLoading(false);
    }
  }

  async function handleTranslateText(overrideText?: string) {
    const text = (overrideText ?? inputText).trim();
    if (!text) {
      setError('Enter or paste text to translate.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.translateText(text, targetLang);
      setResult(res.result);
      setRecord(res.record);
      onHistoryChanged();
      if (autoTts && res.result.translatedText) {
        void playTts(res.result.translatedText, res.result.targetLang);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecordingSeconds(0);
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setError('Recording was too short. Hold and speak clearly, then stop.');
          return;
        }
        await processVoiceBlob(blob, 'recording.webm');
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    } catch {
      setError('Microphone access denied. You can also upload an audio file (OGG, MP3, WAV, M4A).');
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  async function processVoiceBlob(blob: Blob, fileName: string) {
    setLoading(true);
    setError(null);
    setSelectedFileName(fileName);
    try {
      const res = await api.translateVoice(blob, fileName, targetLang);
      setResult(res.result);
      setRecord(res.record);
      if (res.result.noSpeech) {
        setError('Could not clearly recognize speech from that recording. Please try again in a quieter environment.');
      } else {
        onHistoryChanged();
        if (autoTts && res.result.translatedText) {
          void playTts(res.result.translatedText, res.result.targetLang);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice translation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleImageFile(file: File | undefined) {
    if (!file) return;
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
    setSelectedImagePreview(URL.createObjectURL(file));
    setSelectedFileName(file.name);
    setLoading(true);
    setError(null);
    try {
      const res = await api.translateImage(file, targetLang);
      setResult(res.result);
      setRecord(res.record);
      if (res.result.noText) {
        setError('No readable text was detected in this image. Try a clearer photo or screenshot.');
      } else {
        onHistoryChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image translation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDocumentFile(file: File | undefined) {
    if (!file) return;
    setSelectedFileName(file.name);
    setLoading(true);
    setError(null);
    try {
      const res = await api.translateDocument(file, targetLang);
      setResult(res.result);
      setRecord(res.record);
      onHistoryChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document translation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleFavorite() {
    if (!record) return;
    try {
      const { record: updated } = await api.toggleFavorite(record.id);
      setRecord(updated);
      onHistoryChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update favorite.');
    }
  }

  function handleCopy() {
    if (!result?.translatedText) return;
    void navigator.clipboard.writeText(result.translatedText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadTranslatedDoc() {
    if (!result?.outputBase64 || !result.outputFileName) return;
    const binary = atob(result.outputBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: result.outputMimeType || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.outputFileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tabs: Array<{ id: TranslationType; label: string; icon: typeof MessageSquare }> = [
    { id: 'text', label: 'Text', icon: MessageSquare },
    { id: 'voice', label: 'Voice', icon: Mic },
    { id: 'image', label: 'Image OCR', icon: ImageIcon },
    { id: 'document', label: 'Document', icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <audio ref={audioElRef} className="hidden" />

      {/* Toolbar: mode segmented switch + auto-detect / target summary */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0D1729] p-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setMode(tab.id);
                  setError(null);
                }}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-[#14B8A6] text-[#041219]' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span>Source: Auto-detect</span>
          <span aria-hidden="true">→</span>
          <button
            onClick={onOpenLangPicker}
            className="inline-flex items-center gap-1.5 font-medium text-[#2DD4BF] hover:text-teal-300 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{targetInfo.flag}</span>
            <span>{targetInfo.name}</span>
            <Globe className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main 2-column translation workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Left: Input pane */}
        <section className="flex flex-col rounded-xl border border-white/[0.08] bg-[#0D1729] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
            <span className="text-xs font-medium text-slate-300">
              {mode === 'text' && 'Input text · Automatic language detection'}
              {mode === 'voice' && 'Voice message · Auto speech recognition'}
              {mode === 'image' && 'Photo or screenshot · OCR extraction'}
              {mode === 'document' && 'Document · PDF, DOCX, TXT (up to 15 MB)'}
            </span>
            {mode === 'text' && inputText && (
              <button
                onClick={() => setInputText('')}
                className="text-xs text-slate-400 hover:text-white transition-colors"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 p-5 flex flex-col">
            {mode === 'text' && (
              <>
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      void handleTranslateText();
                    }
                  }}
                  placeholder="Type or paste text in Uzbek, Russian, Turkish, Arabic, Japanese, or any of the 35 supported languages..."
                  className="min-h-[210px] w-full flex-1 resize-none bg-transparent text-[15px] leading-relaxed text-white placeholder-slate-500 focus:outline-none"
                />

                <div className="mt-4 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>Try:</span>
                    {SAMPLE_TEXTS.map((s) => (
                      <button
                        key={s.label}
                        onClick={() => {
                          setInputText(s.text);
                          void handleTranslateText(s.text);
                        }}
                        className="text-slate-300 underline decoration-white/20 underline-offset-4 hover:text-[#2DD4BF] hover:decoration-[#2DD4BF] transition-colors"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => void handleTranslateText()}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-sm font-semibold text-[#041219] hover:bg-[#2DD4BF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Translate
                  </button>
                </div>
              </>
            )}

            {mode === 'voice' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 py-8 text-center">
                <button
                  onClick={isRecording ? stopRecording : () => void startRecording()}
                  disabled={loading}
                  className={`flex h-20 w-20 items-center justify-center rounded-full border transition-all ${
                    isRecording
                      ? 'border-red-400/60 bg-red-500/20 text-red-300 hover:bg-red-500/30'
                      : 'border-[#14B8A6]/50 bg-[#14B8A6]/15 text-[#2DD4BF] hover:bg-[#14B8A6]/25'
                  }`}
                  aria-label={isRecording ? 'Stop recording' : 'Start voice recording'}
                >
                  {isRecording ? <Square className="h-7 w-7 fill-current" /> : <Mic className="h-8 w-8" />}
                </button>

                <div>
                  <p className="text-sm font-medium text-white">
                    {loading
                      ? 'Transcribing and translating voice...'
                      : isRecording
                        ? `Recording · ${recordingSeconds}s — tap to translate`
                        : 'Record a voice message in any language'}
                  </p>
                  <p className="mt-1 text-xs text-slate-400 max-w-sm">
                    Never choose a source language manually. Speech is converted via FFmpeg, transcribed, identified, and translated to {targetInfo.name}.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-[#111E35] px-4 py-2 text-xs font-medium text-slate-200 hover:border-white/20 hover:bg-[#162642] transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  Upload audio (OGG, MP3, WAV, M4A)
                  <input
                    type="file"
                    accept="audio/*,.oga,.ogg,.mp3,.wav,.m4a,.webm"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void processVoiceBlob(f, f.name);
                      e.target.value = '';
                    }}
                  />
                </label>

                {selectedFileName && !loading && (
                  <p className="text-xs text-slate-500 font-mono">{selectedFileName}</p>
                )}
              </div>
            )}

            {mode === 'image' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 py-6 text-center">
                {selectedImagePreview ? (
                  <img
                    src={selectedImagePreview}
                    alt="Uploaded image for OCR"
                    className="max-h-52 rounded-lg border border-white/10 object-contain"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-white/10 bg-[#111E35] text-[#2DD4BF]">
                    <ImageIcon className="h-7 w-7" />
                  </div>
                )}

                <div>
                  <p className="text-sm font-medium text-white">
                    {loading ? 'Extracting text with OCR...' : 'Upload a screenshot, photo, or document capture'}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Supports printed text, screenshots, phone photos, and clear handwriting.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-[#041219] hover:bg-[#2DD4BF] transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  Choose image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleImageFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            )}

            {mode === 'document' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 py-8 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-white/10 bg-[#111E35] text-[#2DD4BF]">
                  <FileText className="h-7 w-7" />
                </div>

                <div>
                  <p className="text-sm font-medium text-white">
                    {loading ? 'Translating full document...' : 'Upload PDF, DOCX, or TXT document'}
                  </p>
                  <p className="mt-1 text-xs text-slate-400 max-w-sm">
                    Handles long documents without truncation, preserves headings and paragraphs, and reads scanned PDFs via OCR.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-[#041219] hover:bg-[#2DD4BF] transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  Choose document
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,application/pdf,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      void handleDocumentFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>

                {selectedFileName && (
                  <p className="text-xs font-mono text-slate-400">{selectedFileName}</p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right: Output pane */}
        <section className="flex flex-col rounded-xl border border-white/[0.08] bg-[#0D1729] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
            <span className="text-xs font-medium text-slate-300">
              {result && !result.noSpeech && !result.noText ? (
                <span>
                  {result.sourceFlag} {result.sourceLangName}
                  <span className="mx-2 text-slate-500">·</span>
                  <span className="tabular-nums text-slate-400">{result.sourceConfidence}% confidence</span>
                  <span className="mx-2 text-slate-500">→</span>
                  {result.targetFlag} {result.targetLangName}
                </span>
              ) : (
                <span>Translation output · {targetInfo.flag} {targetInfo.name}</span>
              )}
            </span>
          </div>

          <div className="flex-1 p-5 flex flex-col">
            {error && (
              <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-400/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="flex flex-1 flex-col justify-center gap-3 py-10">
                <div className="h-4 w-3/4 animate-pulse rounded bg-white/10" />
                <div className="h-4 w-full animate-pulse rounded bg-white/10" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-white/10" />
              </div>
            ) : result && !result.noSpeech && !result.noText ? (
              <div className="flex flex-1 flex-col justify-between gap-5">
                <div className="space-y-4">
                  {(mode === 'voice' || mode === 'image' || mode === 'document') && result.originalText && (
                    <div className="border-b border-white/[0.06] pb-3.5">
                      <p className="text-xs text-slate-400 mb-1.5">
                        {mode === 'voice' ? 'Recognized speech' : mode === 'image' ? 'Extracted text' : 'Original preview'}
                      </p>
                      <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                        {result.originalText}
                      </p>
                    </div>
                  )}

                  {result.isUncertain && (
                    <p className="text-xs text-amber-300">
                      Language detection confidence is moderate ({result.sourceConfidence}%). Double-check the detected source language.
                    </p>
                  )}

                  <div
                    dir={getLanguage(result.targetLang).rtl ? 'rtl' : 'ltr'}
                    className="text-[16px] leading-relaxed text-white whitespace-pre-wrap max-h-64 overflow-y-auto"
                  >
                    {result.translatedText}
                  </div>
                </div>

                {/* Inline bot-equivalent actions */}
                <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111E35] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#162642] transition-colors whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[#2DD4BF]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>

                  <button
                    onClick={() => void playTts(result.translatedText, result.targetLang)}
                    disabled={ttsLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111E35] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#162642] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {ttsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Volume2 className="h-3.5 w-3.5" />}
                    Listen
                  </button>

                  {record && (
                    <button
                      onClick={() => void handleToggleFavorite()}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        record.isFavorite
                          ? 'border-[#14B8A6]/50 bg-[#14B8A6]/15 text-[#2DD4BF]'
                          : 'border-white/10 bg-[#111E35] text-slate-200 hover:bg-[#162642]'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${record.isFavorite ? 'fill-current' : ''}`} />
                      {record.isFavorite ? 'Saved' : 'Save'}
                    </button>
                  )}

                  {result.originalText && (
                    <button
                      onClick={() => void handleTranslateText(result.originalText)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111E35] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#162642] transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Translate Again
                    </button>
                  )}

                  <button
                    onClick={onOpenLangPicker}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111E35] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#162642] transition-colors whitespace-nowrap"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Change Language
                  </button>

                  {result.outputBase64 && result.outputFileName && (
                    <button
                      onClick={handleDownloadTranslatedDoc}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-[#041219] hover:bg-[#2DD4BF] transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download {result.outputFileName}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <p className="text-sm text-slate-400">
                  Translation will appear here with detected source language, confidence score, audio playback, and save controls.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
