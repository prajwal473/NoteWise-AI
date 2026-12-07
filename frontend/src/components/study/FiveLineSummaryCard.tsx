import { ListOrdered } from 'lucide-react';
import type { SectionName } from '../../types/study';
import { cleanSummaryLine } from '../../utils/textFormat';
import { CopyButton } from '../common/CopyButton';
import { SectionRegenerateControl } from './SectionRegenerateControl';

interface FiveLineSummaryCardProps {
  lines: string[];
  isRegenerating: boolean;
  anyRegenerating: boolean;
  onRegenerate: (section: SectionName, feedback?: string) => Promise<void>;
}

export function FiveLineSummaryCard({
  lines,
  isRegenerating,
  anyRegenerating,
  onRegenerate,
}: FiveLineSummaryCardProps) {
  const normalizedLines = lines.slice(0, 5).map((line, idx) => cleanSummaryLine(line, idx));
  const copyPayload = normalizedLines.map((line, idx) => `${idx + 1}. ${line}`).join('\n');

  return (
    <section
      id="section-summary"
      aria-labelledby="heading-five-line-summary"
      className="rounded-2xl border border-indigo-200/80 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <ListOrdered className="h-4 w-4" />
          </div>
          <div>
            <h2 id="heading-five-line-summary" className="text-base font-semibold text-slate-900">
              Five-Line Summary
            </h2>
            <p className="text-xs text-slate-500">Exact 5-line synthesis grounded in your notes</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={copyPayload} label="Copy Summary" />
          <SectionRegenerateControl
            section="five_line_summary"
            label="Five-Line Summary"
            isRegenerating={isRegenerating}
            disabled={anyRegenerating && !isRegenerating}
            onRegenerate={onRegenerate}
          />
        </div>
      </div>

      {isRegenerating ? (
        <div className="mt-4 space-y-2.5" aria-busy="true" aria-label="Regenerating five-line summary">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-7 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : (
        <ol className="mt-4 space-y-2.5">
          {normalizedLines.map((line, idx) => (
            <li
              key={`${idx}-${line.slice(0, 16)}`}
              className="flex items-start gap-3 rounded-xl bg-slate-50/80 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-semibold text-white">
                {idx + 1}
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
