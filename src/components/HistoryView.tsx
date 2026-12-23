import { useState, useEffect, useCallback } from 'react';
import { Search, Star, Trash2, Copy, Check } from 'lucide-react';
import { getLanguage } from '../../shared/languages.ts';
import { api } from '../api.ts';
import type { TranslationRecord, TranslationType } from '../types.ts';

interface Props {
  refreshToken: number;
}

export function HistoryView({ refreshToken }: Props) {
  const [items, setItems] = useState<TranslationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<TranslationType | 'all'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getHistory({ type: filterType, search, favorites: favoritesOnly });
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  }, [filterType, search, favoritesOnly]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  async function handleToggleFav(id: string) {
    const { record } = await api.toggleFavorite(id);
    setItems((prev) =>
      favoritesOnly && !record.isFavorite
        ? prev.filter((item) => item.id !== id)
        : prev.map((item) => (item.id === id ? record : item))
    );
  }

  async function handleDelete(id: string) {
    await api.deleteHistoryItem(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleClearAll() {
    await api.clearHistory();
    setItems([]);
    setConfirmClear(false);
  }

  function handleCopy(rec: TranslationRecord) {
    void navigator.clipboard.writeText(rec.translatedText);
    setCopiedId(rec.id);
    window.setTimeout(() => setCopiedId(null), 1500);
  }

  const filterButtons: Array<{ id: TranslationType | 'all'; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'text', label: 'Text' },
    { id: 'voice', label: 'Voice' },
    { id: 'image', label: 'Image' },
    { id: 'document', label: 'Document' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Translation History & Favorites</h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            Shared log across both Web Studio and live Telegram bot · {items.length} entries shown
          </p>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && !confirmClear && (
            <button
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1729] px-3 py-2 text-xs font-medium text-slate-300 hover:border-red-400/40 hover:text-red-300 transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear all
            </button>
          )}
          {confirmClear && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => void handleClearAll()}
                className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white hover:bg-red-400 transition-colors"
              >
                Confirm clear
              </button>
              <button
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0D1729] p-1">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                onClick={() => setFilterType(btn.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterType === btn.id ? 'bg-[#14B8A6] text-[#041219]' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              favoritesOnly
                ? 'border-[#14B8A6]/60 bg-[#14B8A6]/15 text-[#2DD4BF]'
                : 'border-white/[0.08] bg-[#0D1729] text-slate-300 hover:text-white'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-current' : ''}`} />
            Favorites only
          </button>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search text or language..."
            className="w-full rounded-lg border border-white/10 bg-[#0D1729] py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-[#14B8A6] focus:outline-none"
          />
        </div>
      </div>

      {/* Results list */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0D1729] divide-y divide-white/[0.06]">
        {loading ? (
          <div className="p-8 space-y-3">
            <div className="h-12 w-full animate-pulse rounded bg-white/5" />
            <div className="h-12 w-full animate-pulse rounded bg-white/5" />
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm text-slate-300">
              {favoritesOnly ? 'No saved favorites match your filter.' : 'No translation history yet.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Translations made in the Translator tab or via your connected Telegram bot will appear here automatically.
            </p>
          </div>
        ) : (
          items.map((rec) => {
            const src = getLanguage(rec.sourceLang);
            const tgt = getLanguage(rec.targetLang);
            return (
              <div key={rec.id} className="px-5 py-4 hover:bg-white/[0.02] transition-colors">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="capitalize text-slate-200">{rec.type}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {src.flag} {src.name} → {tgt.flag} {tgt.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{rec.channel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{new Date(rec.createdAt).toLocaleString()}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleCopy(rec)}
                      className="rounded p-1.5 text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
                      aria-label="Copy translation"
                    >
                      {copiedId === rec.id ? <Check className="h-3.5 w-3.5 text-[#2DD4BF]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      onClick={() => void handleToggleFav(rec.id)}
                      className={`rounded p-1.5 transition-colors ${
                        rec.isFavorite ? 'text-[#2DD4BF]' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                      }`}
                      aria-label="Toggle favorite"
                    >
                      <Star className={`h-3.5 w-3.5 ${rec.isFavorite ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      onClick={() => void handleDelete(rec.id)}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <p className="text-slate-400 whitespace-pre-wrap break-words line-clamp-3">{rec.originalText}</p>
                  <p className="text-white whitespace-pre-wrap break-words line-clamp-3">{rec.translatedText}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
