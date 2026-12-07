import { useMemo, useState } from 'react';
import { KeyRound, Search } from 'lucide-react';
import type { KeyTerm, SectionName } from '../../types/study';
import { decodeHtmlEntities } from '../../utils/textFormat';
import { CopyButton } from '../common/CopyButton';
import { SectionRegenerateControl } from './SectionRegenerateControl';

interface KeyTermsSectionProps {
  terms: KeyTerm[];
  isRegenerating: boolean;
  anyRegenerating: boolean;
  onRegenerate: (section: SectionName, feedback?: string) => Promise<void>;
}

export function KeyTermsSection({
  terms,
  isRegenerating,
  anyRegenerating,
  onRegenerate,
}: KeyTermsSectionProps) {
  const [query, setQuery] = useState('');

  const filteredTerms = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return terms;
    return terms.filter(
      (item) =>
        item.term.toLowerCase().includes(q) ||
        item.definition.toLowerCase().includes(q) ||
        (item.source_context?.toLowerCase().includes(q) ?? false)
    );
  }, [terms, query]);

  const copyPayload = terms
    .map(
      (t) =>
        `${decodeHtmlEntities(t.term)}: ${decodeHtmlEntities(t.definition)}${
          t.source_context ? ` (${decodeHtmlEntities(t.source_context)})` : ''
        }`
    )
    .join('\n');

  return (
    <section
      id="section-terms"
      aria-labelledby="heading-key-terms"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <h2 id="heading-key-terms" className="text-base font-semibold text-slate-900">
              Key Terms
            </h2>
            <p className="text-xs text-slate-500">{terms.length} extracted definitions</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={copyPayload} label="Copy Terms" />
          <SectionRegenerateControl
            section="key_terms"
            label="Key Terms"
            isRegenerating={isRegenerating}
            disabled={anyRegenerating && !isRegenerating}
            onRegenerate={onRegenerate}
          />
        </div>
      </div>

      {terms.length > 3 && !isRegenerating && (
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter key terms..."
            aria-label="Filter key terms"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
      )}

      {isRegenerating ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2" aria-busy="true" aria-label="Regenerating key terms">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : filteredTerms.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No key terms match "{query}".</p>
      ) : (
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {filteredTerms.map((item) => (
            <div
              key={item.term}
              className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 transition hover:border-slate-300"
            >
              <dt className="text-sm font-semibold text-slate-900">{decodeHtmlEntities(item.term)}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-slate-700">
                {decodeHtmlEntities(item.definition)}
              </dd>
              {item.source_context && (
                <p className="mt-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-600">Context:</span>{' '}
                  {decodeHtmlEntities(item.source_context)}
                </p>
              )}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
