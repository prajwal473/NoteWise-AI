import { BookText, Lightbulb, ShieldCheck } from 'lucide-react';
import type { SectionName, SimplifiedConcept } from '../../types/study';
import {
  decodeHtmlEntities,
  formatPreservedTerms,
  normalizePreservedTerms,
} from '../../utils/textFormat';
import { CopyButton } from '../common/CopyButton';
import { SectionRegenerateControl } from './SectionRegenerateControl';

interface SimplifiedNotesSectionProps {
  concepts: SimplifiedConcept[];
  isRegenerating: boolean;
  anyRegenerating: boolean;
  onRegenerate: (section: SectionName, feedback?: string) => Promise<void>;
}

export function SimplifiedNotesSection({
  concepts,
  isRegenerating,
  anyRegenerating,
  onRegenerate,
}: SimplifiedNotesSectionProps) {
  const copyPayload = concepts
    .map((c) => {
      const parts = [`## ${decodeHtmlEntities(c.heading)}`, decodeHtmlEntities(c.source_explanation)];
      if (c.illustrative_example) {
        parts.push(`Illustrative Example: ${decodeHtmlEntities(c.illustrative_example)}`);
      }
      const formattedTerms = formatPreservedTerms(c.preserved_terms);
      if (formattedTerms) {
        parts.push(`Preserved Terms: ${formattedTerms}`);
      }
      return parts.join('\n\n');
    })
    .join('\n\n---\n\n');

  return (
    <section
      id="section-notes"
      aria-labelledby="heading-simplified-notes"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <BookText className="h-4 w-4" />
          </div>
          <div>
            <h2 id="heading-simplified-notes" className="text-base font-semibold text-slate-900">
              Simplified Notes
            </h2>
            <p className="text-xs text-slate-500">
              {concepts.length} concept {concepts.length === 1 ? 'section' : 'sections'} with preserved terminology
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={copyPayload} label="Copy Notes" />
          <SectionRegenerateControl
            section="simplified_notes"
            label="Simplified Notes"
            isRegenerating={isRegenerating}
            disabled={anyRegenerating && !isRegenerating}
            onRegenerate={onRegenerate}
          />
        </div>
      </div>

      {isRegenerating ? (
        <div className="mt-5 space-y-4" aria-busy="true" aria-label="Regenerating simplified notes">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {concepts.map((concept, idx) => {
            const cleanedTerms = normalizePreservedTerms(concept.preserved_terms);
            return (
              <article
                key={`${idx}-${concept.heading}`}
                className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    {decodeHtmlEntities(concept.heading)}
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    <ShieldCheck className="h-3 w-3" />
                    Source-Grounded
                  </span>
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                  {decodeHtmlEntities(concept.source_explanation)}
                </p>

                {concept.illustrative_example && (
                  <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/60 px-3.5 py-2.5 text-sm text-amber-950">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <span className="font-semibold">Illustrative Example: </span>
                      <span>{decodeHtmlEntities(concept.illustrative_example)}</span>
                    </div>
                  </div>
                )}

                {cleanedTerms.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-y-1.5 text-xs">
                    <span className="mr-1.5 font-medium text-slate-500">Preserved terms:{' '}</span>
                    {cleanedTerms.map((term, termIdx) => (
                      <span key={`${term}-${termIdx}`} className="inline-flex items-center">
                        {termIdx > 0 && (
                          <span aria-hidden="true" className="mx-1.5 text-slate-400">
                            {' \u00b7 '}
                          </span>
                        )}
                        <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700">
                          {term}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
