import { useState, useMemo } from 'react';
import { Search, Check } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../../shared/languages.ts';

interface Props {
  targetLang: string;
  onSelectTarget: (code: string) => void;
}

const ITEMS_PER_PAGE = 12;

export function LanguagesView({ targetLang, onSelectTarget }: Props) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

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

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Supported Languages</h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {SUPPORTED_LANGUAGES.length} languages with provider compatibility matrix. Click any row to set your default target language.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search language or ISO code..."
            className="w-full rounded-lg border border-white/10 bg-[#0D1729] py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-[#14B8A6] focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0D1729]">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
              <th className="px-4 py-3">Language</th>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Gemini</th>
              <th className="px-4 py-3">Google Free</th>
              <th className="px-4 py-3">DeepL</th>
              <th className="px-4 py-3">Whisper STT</th>
              <th className="px-4 py-3">Edge TTS</th>
              <th className="px-4 py-3">Tesseract</th>
              <th className="px-4 py-3 text-right">Target</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {pageItems.map((lang) => {
              const isSelected = lang.code === targetLang;
              return (
                <tr
                  key={lang.code}
                  onClick={() => onSelectTarget(lang.code)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#14B8A6]/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base">{lang.flag}</span>
                      <div>
                        <span className="font-medium text-white">{lang.name}</span>
                        <span className="ml-2 text-xs text-slate-400">{lang.nativeName}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">{lang.code}</td>
                  <td className="px-4 py-3 text-xs text-[#2DD4BF]">{lang.providers.gemini ? 'Yes' : '—'}</td>
                  <td className="px-4 py-3 text-xs text-[#2DD4BF]">{lang.providers.googleFree ? 'Yes' : '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{lang.providers.deepl ? 'Yes' : 'No'}</td>
                  <td className="px-4 py-3 text-xs text-[#2DD4BF]">{lang.providers.whisper ? 'Yes' : '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{lang.providers.edgeTts ? 'Yes' : 'No'}</td>
                  <td className="px-4 py-3 text-xs text-[#2DD4BF]">{lang.providers.tesseract ? 'Yes' : '—'}</td>
                  <td className="px-4 py-3 text-right">
                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2DD4BF]">
                        <Check className="h-3.5 w-3.5" />
                        Selected
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 hover:text-white">Set default</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="tabular-nums">
          Page {safePage} of {totalPages} · {filtered.length} languages
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            className="rounded-lg border border-white/10 bg-[#0D1729] px-3 py-1.5 text-slate-200 hover:bg-[#162642] disabled:opacity-40 transition-colors"
          >
            Previous
          </button>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
            className="rounded-lg border border-white/10 bg-[#0D1729] px-3 py-1.5 text-slate-200 hover:bg-[#162642] disabled:opacity-40 transition-colors"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
