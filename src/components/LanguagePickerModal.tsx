import { useState, useMemo } from 'react';
import { Search, X, Check } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../../shared/languages.ts';

interface Props {
  open: boolean;
  selectedCode: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}

export function LanguagePickerModal({ open, selectedCode, onSelect, onClose }: Props) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Select target language"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-white/10 bg-[#0D1729] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Select target language</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Source language is always detected automatically across all 35 supported languages.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-white/[0.08] px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language by name, native script, or ISO code..."
              autoFocus
              className="w-full rounded-lg border border-white/10 bg-[#08101E] py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-[#14B8A6] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid max-h-[380px] grid-cols-2 sm:grid-cols-3 gap-1.5 overflow-y-auto p-4">
          {filtered.map((lang) => {
            const active = lang.code === selectedCode;
            return (
              <button
                key={lang.code}
                onClick={() => {
                  onSelect(lang.code);
                  onClose();
                }}
                className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#14B8A6]/60 bg-[#14B8A6]/12 text-white'
                    : 'border-white/[0.06] bg-[#111E35]/60 text-slate-200 hover:border-white/15 hover:bg-[#162642]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="text-base shrink-0">{lang.flag}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium leading-tight">{lang.name}</span>
                    <span className="block truncate text-[11px] text-slate-400">{lang.nativeName}</span>
                  </span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#2DD4BF]" />}
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="col-span-full py-10 text-center text-sm text-slate-400">
              No supported language matches &ldquo;{query}&rdquo;.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
