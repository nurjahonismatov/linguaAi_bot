import { useState, useEffect, useCallback } from 'react';
import {
  Languages,
  Globe,
  History,
  Radio,
  Code2,
  Download,
  Menu,
  X,
  Volume2,
} from 'lucide-react';
import { getLanguage } from '../shared/languages.ts';
import { api } from './api.ts';
import type { NavTab, UILang, UserSettings } from './types.ts';
import { LanguagePickerModal } from './components/LanguagePickerModal.tsx';
import { TranslatorView } from './components/TranslatorView.tsx';
import { LanguagesView } from './components/LanguagesView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { LiveBotView } from './components/LiveBotView.tsx';
import { PythonProjectView } from './components/PythonProjectView.tsx';

const UI_LABELS: Record<UILang, Record<string, string>> = {
  en: {
    translator: 'Translator',
    languages: 'Languages',
    history: 'History',
    liveBot: 'Live Bot',
    python: 'Python Code',
    download: 'Download Bot',
    autoTts: 'Auto TTS',
  },
  uz: {
    translator: 'Tarjimon',
    languages: 'Tillar',
    history: 'Tarix',
    liveBot: 'Jonli Bot',
    python: 'Python Kod',
    download: 'Yuklab olish',
    autoTts: 'Avto TTS',
  },
  ru: {
    translator: 'Переводчик',
    languages: 'Языки',
    history: 'История',
    liveBot: 'Живой бот',
    python: 'Код Python',
    download: 'Скачать бота',
    autoTts: 'Авто TTS',
  },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('translator');
  const [settings, setSettings] = useState<UserSettings>({
    userId: 'web-studio-user',
    targetLang: 'en',
    uiLang: 'en',
    autoTts: false,
    dailyCount: 0,
    dailyResetDate: new Date().toISOString().slice(0, 10),
  });
  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [historyRefreshToken, setHistoryRefreshToken] = useState(0);
  const [botConnected, setBotConnected] = useState(false);

  const loadInitial = useCallback(async () => {
    try {
      const [sRes, bRes] = await Promise.all([api.getSettings(), api.getTelegramStatus()]);
      setSettings(sRes.settings);
      setBotConnected(bRes.connected);
    } catch {
      /* retain defaults until backend responds */
    }
  }, []);

  useEffect(() => {
    void loadInitial();
    const id = window.setInterval(() => {
      void api.getTelegramStatus().then((st) => setBotConnected(st.connected)).catch(() => undefined);
    }, 10000);
    return () => window.clearInterval(id);
  }, [loadInitial]);

  async function handleSelectTargetLang(code: string) {
    const res = await api.updateSettings({ targetLang: code });
    setSettings(res.settings);
  }

  async function handleSelectUiLang(uiLang: UILang) {
    const res = await api.updateSettings({ uiLang });
    setSettings(res.settings);
  }

  async function handleToggleAutoTts() {
    const res = await api.updateSettings({ autoTts: !settings.autoTts });
    setSettings(res.settings);
  }

  const labels = UI_LABELS[settings.uiLang];
  const targetInfo = getLanguage(settings.targetLang);

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Languages }> = [
    { id: 'translator', label: labels.translator, icon: Languages },
    { id: 'languages', label: labels.languages, icon: Globe },
    { id: 'history', label: labels.history, icon: History },
    { id: 'live-bot', label: labels.liveBot, icon: Radio },
    { id: 'python', label: labels.python, icon: Code2 },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Translator';

  return (
    <div className="min-h-screen flex bg-[#08101E] text-[#F8FAFC]">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[240px] flex flex-col border-r border-white/[0.08] bg-[#0A1324] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-6 border-b border-white/[0.06]">
          <button
            onClick={() => setActiveTab('translator')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap"
          >
            POLYGLOT
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded p-1 text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#14B8A6]/15 text-[#2DD4BF]'
                    : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'live-bot' && botConnected && (
                  <span className="h-2 w-2 rounded-full bg-[#2DD4BF]" aria-label="Bot connected" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar footer: Auto-TTS & UI Language (EN / UZ / RU) */}
        <div className="border-t border-white/[0.06] p-4 space-y-3">
          <button
            onClick={() => void handleToggleAutoTts()}
            className="flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-[#0D1729] px-3 py-2 text-xs text-slate-300 hover:bg-[#111E35] transition-colors"
          >
            <span className="flex items-center gap-2">
              <Volume2 className="h-3.5 w-3.5 text-slate-400" />
              {labels.autoTts}
            </span>
            <span className={settings.autoTts ? 'font-medium text-[#2DD4BF]' : 'text-slate-500'}>
              {settings.autoTts ? 'On' : 'Off'}
            </span>
          </button>

          <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.07] bg-[#0D1729] p-1">
            {(['en', 'uz', 'ru'] as UILang[]).map((lang) => (
              <button
                key={lang}
                onClick={() => void handleSelectUiLang(lang)}
                className={`rounded py-1 text-[11px] font-medium uppercase transition-colors ${
                  settings.uiLang === lang ? 'bg-[#14B8A6] text-[#041219]' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#08101E]/95 px-5 lg:px-8 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-300 hover:bg-white/5"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm text-slate-400 truncate">
              POLYGLOT <span className="mx-1.5 text-slate-600">/</span>{' '}
              <span className="font-medium text-white">{activeNavLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setLangPickerOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#0D1729] px-3 py-1.5 text-xs font-medium text-white hover:border-[#14B8A6]/50 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{targetInfo.flag}</span>
              <span className="hidden sm:inline">{targetInfo.name}</span>
              <span className="sm:hidden uppercase">{targetInfo.code}</span>
            </button>

            <a
              href="/api/python-project/download"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-1.5 text-xs font-semibold text-[#041219] hover:bg-[#2DD4BF] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{labels.download}</span>
            </a>
          </div>
        </header>

        <main className="flex-1 px-5 py-6 lg:px-8 lg:py-8 max-w-[1280px] w-full mx-auto">
          {activeTab === 'translator' && (
            <TranslatorView
              targetLang={settings.targetLang}
              onOpenLangPicker={() => setLangPickerOpen(true)}
              onHistoryChanged={() => setHistoryRefreshToken((n) => n + 1)}
              autoTts={settings.autoTts}
            />
          )}
          {activeTab === 'languages' && (
            <LanguagesView
              targetLang={settings.targetLang}
              onSelectTarget={(code) => void handleSelectTargetLang(code)}
            />
          )}
          {activeTab === 'history' && <HistoryView refreshToken={historyRefreshToken} />}
          {activeTab === 'live-bot' && <LiveBotView />}
          {activeTab === 'python' && <PythonProjectView />}
        </main>
      </div>

      <LanguagePickerModal
        open={langPickerOpen}
        selectedCode={settings.targetLang}
        onSelect={(code) => void handleSelectTargetLang(code)}
        onClose={() => setLangPickerOpen(false)}
      />
    </div>
  );
}
