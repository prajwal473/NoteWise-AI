import { useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import type {
  EvaluatedPromptOutput,
  EvaluatedStrategy,
  EvaluationSubject,
  HumanReviewSubmitRequest,
} from '../../types/promptsEval';

interface HumanReviewModalProps {
  open: boolean;
  subject: EvaluationSubject | null;
  strategy: EvaluatedStrategy;
  output: EvaluatedPromptOutput | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: HumanReviewSubmitRequest) => Promise<void>;
}

export function HumanReviewModal({
  open,
  subject,
  strategy,
  output,
  isSubmitting,
  onClose,
  onSubmit,
}: HumanReviewModalProps) {
  const existing = output?.human_review;

  const [reviewerName, setReviewerName] = useState(existing?.reviewer_name ?? '');
  const [accuracy, setAccuracy] = useState(existing?.accuracy_score ?? 4);
  const [relevance, setRelevance] = useState(existing?.relevance_score ?? 4);
  const [completeness, setCompleteness] = useState(existing?.completeness_score ?? 4);
  const [readability, setReadability] = useState(existing?.readability_score ?? 4);
  const [totalClaims, setTotalClaims] = useState(existing?.total_claims_audited ?? 10);
  const [unsupportedClaims, setUnsupportedClaims] = useState(
    existing?.unsupported_claims_count ?? 0
  );
  const [auditNotes, setAuditNotes] = useState(existing?.audit_notes ?? '');
  const [localError, setLocalError] = useState<string | null>(null);

  if (!open || !subject || !output) return null;

  const computedHallucinationPct =
    totalClaims > 0 ? ((unsupportedClaims / totalClaims) * 100).toFixed(2) : '0.00';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!reviewerName.trim() || reviewerName.trim().length < 2) {
      setLocalError('Enter your name (at least 2 characters) to record a human review.');
      return;
    }
    if (unsupportedClaims > totalClaims) {
      setLocalError('Unsupported claims cannot exceed total claims audited.');
      return;
    }
    await onSubmit({
      subject_id: subject!.id,
      strategy,
      reviewer_name: reviewerName.trim(),
      accuracy_score: accuracy,
      relevance_score: relevance,
      completeness_score: completeness,
      readability_score: readability,
      total_claims_audited: totalClaims,
      unsupported_claims_count: unsupportedClaims,
      audit_notes: auditNotes.trim() || null,
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="human-review-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 id="human-review-title" className="text-base font-semibold text-slate-900">
              Human Rubric Review & Manual Hallucination Audit — {subject.subject} (
              {strategy.toUpperCase()})
            </h3>
            <p className="text-xs text-slate-500">{subject.topic}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-6 lg:grid-cols-2">
          {/* Reference & Output Comparison */}
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <p className="font-semibold text-emerald-900">
                Human-Verified Reference Summary ({subject.human_verified_reference.verified_by})
              </p>
              <ol className="mt-1.5 space-y-1 text-slate-700">
                {subject.human_verified_reference.reference_summary_points.map((pt, i) => (
                  <li key={i}>
                    {i + 1}. {pt}
                  </li>
                ))}
              </ol>
              <p className="mt-2 font-semibold text-emerald-900">Core Concepts Required:</p>
              <ul className="mt-1 list-disc pl-4 text-slate-700">
                {subject.human_verified_reference.core_concepts.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>

            <div>
              <p className="font-semibold text-slate-800">Generated Output Under Audit</p>
              <pre className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-950 p-3 text-xs text-slate-100">
                {output.raw_output}
              </pre>
            </div>
          </div>

          {/* Rubric Form */}
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {localError && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">
                {localError}
              </p>
            )}

            <div>
              <label htmlFor="reviewer-name" className="block font-semibold text-slate-700">
                Reviewer Name
              </label>
              <input
                id="reviewer-name"
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="e.g., Prajwal (Team Member 2)"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                ['Accuracy (1–5)', accuracy, setAccuracy, 'review-accuracy'],
                ['Relevance (1–5)', relevance, setRelevance, 'review-relevance'],
                ['Completeness (1–5)', completeness, setCompleteness, 'review-completeness'],
                ['Readability (1–5)', readability, setReadability, 'review-readability'],
              ].map(([label, val, setter, id]) => (
                <div key={String(id)}>
                  <label htmlFor={String(id)} className="block font-semibold text-slate-700">
                    {String(label)}
                  </label>
                  <select
                    id={String(id)}
                    value={Number(val)}
                    onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
              <p className="font-semibold text-slate-800">Manual Hallucination Claim Audit</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="total-claims" className="block font-medium text-slate-700">
                    Total Claims Audited
                  </label>
                  <input
                    id="total-claims"
                    type="number"
                    min={1}
                    max={500}
                    value={totalClaims}
                    onChange={(e) => setTotalClaims(Math.max(1, Number(e.target.value)))}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="unsupported-claims" className="block font-medium text-slate-700">
                    Unsupported Claims
                  </label>
                  <input
                    id="unsupported-claims"
                    type="number"
                    min={0}
                    max={500}
                    value={unsupportedClaims}
                    onChange={(e) => setUnsupportedClaims(Math.max(0, Number(e.target.value)))}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <p className="text-slate-600">
                Computed Hallucination Rate:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {computedHallucinationPct}%
                </span>
              </p>
            </div>

            <div>
              <label htmlFor="audit-notes" className="block font-semibold text-slate-700">
                Audit Notes <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="audit-notes"
                rows={3}
                value={auditNotes}
                onChange={(e) => setAuditNotes(e.target.value)}
                placeholder="Document any factual gaps, terminology errors, or unsupported claims..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save Human Review</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
