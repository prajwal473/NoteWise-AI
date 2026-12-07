import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Code2, XCircle } from 'lucide-react';
import type { PromptComparisonSide } from '../../types/promptsEval';
import {
  cleanSummaryLine,
  decodeHtmlEntities,
  formatPreservedTerms,
} from '../../utils/textFormat';
import { CopyButton } from '../common/CopyButton';

interface ComparisonSideCardProps {
  title: string;
  accent?: 'neutral' | 'optimized';
  side: PromptComparisonSide;
}

export function ComparisonSideCard({
  title,
  accent = 'neutral',
  side,
}: ComparisonSideCardProps) {
  const [viewMode, setViewMode] = useState<'parsed' | 'raw' | 'prompt'>(
    side.parsed_study_pack ? 'parsed' : 'raw'
  );

  const borderClass =
    accent === 'optimized' ? 'border-indigo-200 bg-white' : 'border-slate-200 bg-white';

  return (
    <article className={`flex flex-col rounded-2xl border p-5 shadow-xs ${borderClass}`}>
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Strategy: <span className="font-mono uppercase">{side.strategy}</span> ·{' '}
            {Math.round(side.latency_ms)} ms
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
              side.structured_valid
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {side.structured_valid ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            <span>{side.structured_valid ? 'Valid JSON' : 'Invalid Schema'}</span>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
              side.five_line_compliant
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            <span>5-Line Summary: {side.summary_line_count}/5</span>
          </span>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
        <div>
          <p className="font-semibold text-slate-900">{side.concept_count}</p>
          <p className="text-slate-500">Concepts</p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">{side.key_term_count}</p>
          <p className="text-slate-500">Key Terms</p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">{side.flashcard_count}</p>
          <p className="text-slate-500">Flashcards</p>
        </div>
      </div>

      {side.validation_errors.length > 0 && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            <span>Structural Validation Issues</span>
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {side.validation_errors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* View Switcher */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          {side.parsed_study_pack && (
            <button
              type="button"
              onClick={() => setViewMode('parsed')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'parsed'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Structured View
            </button>
          )}
          <button
            type="button"
            onClick={() => setViewMode('raw')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              viewMode === 'raw'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Raw Output
          </button>
          <button
            type="button"
            onClick={() => setViewMode('prompt')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
              viewMode === 'prompt'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="h-3 w-3" />
            <span>Prompt</span>
          </button>
        </div>

        <CopyButton
          text={viewMode === 'prompt' ? side.prompt_used : side.raw_output}
          label={viewMode === 'prompt' ? 'Copy Prompt' : 'Copy Output'}
        />
      </div>

      {/* Body */}
      <div className="mt-3 flex-1">
        {viewMode === 'parsed' && side.parsed_study_pack ? (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
              <p className="font-semibold text-indigo-900">Five-Line Summary</p>
              <ol className="mt-1.5 space-y-1 text-slate-700">
                {side.parsed_study_pack.five_line_summary.map((line, i) => (
                  <li key={i}>
                    <span className="font-semibold text-indigo-700">{i + 1}.</span>{' '}
                    {cleanSummaryLine(line, i)}
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-slate-800">
                Simplified Notes ({side.parsed_study_pack.simplified_notes.length})
              </p>
              {side.parsed_study_pack.simplified_notes.map((c, idx) => {
                const termsText = formatPreservedTerms(c.preserved_terms);
                return (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                    <p className="font-semibold text-slate-900">{decodeHtmlEntities(c.heading)}</p>
                    <p className="mt-1 text-slate-700">{decodeHtmlEntities(c.source_explanation)}</p>
                    {c.illustrative_example && (
                      <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-900">
                        <span className="font-semibold">Illustrative Example: </span>
                        {decodeHtmlEntities(c.illustrative_example)}
                      </p>
                    )}
                    {termsText && (
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        <span className="font-medium">Preserved terms:</span> {termsText}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div>
              <p className="font-semibold text-slate-800">
                Key Terms ({side.parsed_study_pack.key_terms.length})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {side.parsed_study_pack.key_terms.map((k) => (
                  <span
                    key={k.term}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-700"
                    title={k.definition}
                  >
                    {k.term}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-950 p-3.5 text-xs leading-relaxed text-slate-100">
            {viewMode === 'prompt' ? side.prompt_used : side.raw_output}
          </pre>
        )}
      </div>
    </article>
  );
}
