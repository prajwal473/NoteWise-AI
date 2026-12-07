import { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  Loader2,
  Play,
} from 'lucide-react';
import { ApiError } from '../api/client';
import { promptEvalApi } from '../api/promptEvalApi';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { ComparisonBarChart } from '../components/evaluation/ComparisonBarChart';
import { HumanReviewModal } from '../components/evaluation/HumanReviewModal';
import type {
  EvaluatedPromptOutput,
  EvaluatedStrategy,
  EvaluationRun,
  EvaluationSubject,
  HumanReviewSubmitRequest,
  RubricCriterion,
} from '../types/promptsEval';
import type { DifficultyLevel } from '../types/study';

export function EvaluationPage() {
  const [subjects, setSubjects] = useState<EvaluationSubject[]>([]);
  const [rubric, setRubric] = useState<RubricCriterion[]>([]);
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [activeSubjectTab, setActiveSubjectTab] = useState<string>('');

  const [difficulty, setDifficulty] = useState<DifficultyLevel>('intermediate');
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRunningEval, setIsRunningEval] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [reviewTarget, setReviewTarget] = useState<{
    subject: EvaluationSubject;
    strategy: EvaluatedStrategy;
    output: EvaluatedPromptOutput;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([promptEvalApi.getEvaluationCatalog(), promptEvalApi.getEvaluationRuns()])
      .then(([catalog, savedRuns]) => {
        if (!mounted) return;
        setSubjects(catalog.subjects);
        setRubric(catalog.rubric);
        setSelectedSubjectIds(catalog.subjects.map((s) => s.id));
        setActiveSubjectTab(catalog.subjects[0]?.id ?? '');
        setRuns(savedRuns);
        setSelectedRunId(savedRuns[0]?.run_id ?? null);
      })
      .catch((err) => {
        if (!mounted) return;
        setErrorMessage(
          err instanceof ApiError ? err.message : 'Failed to load evaluation catalog and runs.'
        );
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const activeRun = runs.find((r) => r.run_id === selectedRunId) ?? runs[0] ?? null;

  function toggleSubjectSelection(id: string) {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleRunEvaluation() {
    setErrorMessage(null);
    if (selectedSubjectIds.length === 0) {
      setErrorMessage('Select at least one subject to run the evaluation.');
      return;
    }
    setIsRunningEval(true);
    try {
      const created = await promptEvalApi.runEvaluation({
        difficulty,
        subject_ids: selectedSubjectIds,
      });
      setRuns((prev) => [created, ...prev]);
      setSelectedRunId(created.run_id);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Evaluation run failed.');
    } finally {
      setIsRunningEval(false);
    }
  }

  async function handleReviewSubmit(payload: HumanReviewSubmitRequest) {
    if (!activeRun) return;
    setIsSubmittingReview(true);
    setErrorMessage(null);
    try {
      const updatedRun = await promptEvalApi.submitHumanReview(activeRun.run_id, payload);
      setRuns((prev) => prev.map((r) => (r.run_id === updatedRun.run_id ? updatedRun : r)));
      setReviewTarget(null);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to save human review.');
    } finally {
      setIsSubmittingReview(false);
    }
  }

  const activeReferenceSubject = subjects.find((s) => s.id === activeSubjectTab) ?? subjects[0];

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <BarChart3 className="h-3.5 w-3.5" />
          <span>3-Subject Evaluation Dashboard</span>
        </div>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
          Basic vs. CLEAR Evaluation & Human Audit
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-slate-600">
          Reproducible benchmark across Computer Science, Molecular Genetics, and Economics using
          identical source notes and human-verified reference answers.
        </p>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <div>
            <span className="font-semibold">Evaluation Integrity Policy: </span>
            Structural validity, 5-line compliance, reference term coverage, and Flesch readability
            are <span className="font-semibold">Automated Programmatic Checks</span>. Accuracy,
            Relevance, Completeness, and Hallucination Rate are{' '}
            <span className="font-semibold">Human-Reviewed Rubric Metrics</span> and remain marked
            as Pending until audited by a human reviewer.
          </div>
        </div>
      </header>

      {errorMessage && (
        <ErrorBanner
          title="Evaluation error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      {/* Run Benchmark Controls */}
      <section aria-labelledby="heading-run-eval" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 id="heading-run-eval" className="text-base font-semibold text-slate-900">
              Run Reproducible Benchmark
            </h2>
            <p className="text-xs text-slate-500">
              Executes Basic and CLEAR prompts on identical lecture notes for the selected subjects.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Evaluation difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>

            <button
              type="button"
              onClick={handleRunEvaluation}
              disabled={isRunningEval || isLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {isRunningEval ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>{isRunningEval ? 'Running Benchmark...' : 'Run Basic vs CLEAR Evaluation'}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {subjects.map((subj) => {
            const checked = selectedSubjectIds.includes(subj.id);
            return (
              <label
                key={subj.id}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  checked
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleSubjectSelection(subj.id)}
                  className="rounded text-indigo-600"
                />
                <span>{subj.subject}</span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Active Evaluation Run Dashboard */}
      {isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200/60" />
      ) : !activeRun ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <BarChart3 className="mx-auto h-9 w-9 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-800">No evaluation runs recorded yet</h3>
          <p className="mt-1 text-xs text-slate-500">
            Click &ldquo;Run Basic vs CLEAR Evaluation&rdquo; above to benchmark all three subjects
            and begin human rubric auditing.
          </p>
        </div>
      ) : (
        <section aria-labelledby="heading-eval-results" className="space-y-5">
          {/* Run Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="heading-eval-results" className="text-lg font-semibold text-slate-900">
                Evaluation Run Results
              </h2>
              <p className="text-xs text-slate-500">
                Run ID: <span className="font-mono">{activeRun.run_id}</span> · Difficulty:{' '}
                <span className="capitalize">{activeRun.difficulty}</span> · Human Reviews:{' '}
                {activeRun.basic_aggregate.reviewed_count + activeRun.clear_aggregate.reviewed_count} /{' '}
                {activeRun.results.length * 2} outputs audited
              </p>
            </div>

            {runs.length > 1 && (
              <select
                aria-label="Select saved evaluation run"
                value={activeRun.run_id}
                onChange={(e) => setSelectedRunId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                {runs.map((r) => (
                  <option key={r.run_id} value={r.run_id}>
                    {r.run_id} ({r.difficulty} · {new Date(r.created_at).toLocaleString()})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Charts */}
          <div className="grid gap-5 lg:grid-cols-2">
            <ComparisonBarChart
              title="Automated Programmatic Checks"
              subtitle="Deterministic structural, compliance, lexical coverage & readability metrics"
              items={[
                {
                  label: 'Structured JSON Valid',
                  basicValue: activeRun.basic_aggregate.structured_valid_rate_pct,
                  clearValue: activeRun.clear_aggregate.structured_valid_rate_pct,
                  unit: '%',
                  max: 100,
                  measurementTag: 'Automated',
                },
                {
                  label: 'Exact 5-Line Summary Compliance',
                  basicValue: activeRun.basic_aggregate.five_line_compliance_rate_pct,
                  clearValue: activeRun.clear_aggregate.five_line_compliance_rate_pct,
                  unit: '%',
                  max: 100,
                  measurementTag: 'Automated',
                },
                {
                  label: 'Source vs. Example Separation',
                  basicValue: activeRun.basic_aggregate.examples_separated_rate_pct,
                  clearValue: activeRun.clear_aggregate.examples_separated_rate_pct,
                  unit: '%',
                  max: 100,
                  measurementTag: 'Automated',
                },
                {
                  label: 'Automated Reference Term Coverage',
                  basicValue: activeRun.basic_aggregate.avg_reference_term_coverage_pct,
                  clearValue: activeRun.clear_aggregate.avg_reference_term_coverage_pct,
                  unit: '%',
                  max: 100,
                  measurementTag: 'Automated',
                },
              ]}
            />

            <ComparisonBarChart
              title="Human-Reviewed Quality & Hallucination Audit"
              subtitle="Aggregated strictly from submitted human rubric reviews (1–5 scale & %)"
              items={[
                {
                  label: 'Human Accuracy Score',
                  basicValue: activeRun.basic_aggregate.avg_human_accuracy,
                  clearValue: activeRun.clear_aggregate.avg_human_accuracy,
                  unit: '/5',
                  max: 5,
                  measurementTag: 'Human-Reviewed',
                },
                {
                  label: 'Human Relevance Score',
                  basicValue: activeRun.basic_aggregate.avg_human_relevance,
                  clearValue: activeRun.clear_aggregate.avg_human_relevance,
                  unit: '/5',
                  max: 5,
                  measurementTag: 'Human-Reviewed',
                },
                {
                  label: 'Human Completeness Score',
                  basicValue: activeRun.basic_aggregate.avg_human_completeness,
                  clearValue: activeRun.clear_aggregate.avg_human_completeness,
                  unit: '/5',
                  max: 5,
                  measurementTag: 'Human-Reviewed',
                },
                {
                  label: 'Manual Hallucination Rate',
                  basicValue: activeRun.basic_aggregate.avg_human_hallucination_rate_pct,
                  clearValue: activeRun.clear_aggregate.avg_human_hallucination_rate_pct,
                  unit: '%',
                  max: 100,
                  lowerIsBetter: true,
                  measurementTag: 'Human-Reviewed',
                },
              ]}
            />
          </div>

          {/* Subject-Wise Breakdown Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Subject-Wise Breakdown & Human Review Queue
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Subject & Topic</th>
                    <th className="px-4 py-3 font-semibold">Strategy</th>
                    <th className="px-4 py-3 font-semibold">JSON / 5-Line</th>
                    <th className="px-4 py-3 font-semibold">Term Cov. / Flesch</th>
                    <th className="px-4 py-3 font-semibold">Human Review</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeRun.results.flatMap((res) => {
                    const subjectObj = subjects.find((s) => s.id === res.subject_id);
                    return (['basic', 'clear'] as const).map((strat) => {
                      const side = res[strat];
                      const reviewed = side.human_review.review_status === 'reviewed';
                      return (
                        <tr key={`${res.subject_id}-${strat}`} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{res.subject}</p>
                            <p className="text-[11px] text-slate-500">{res.topic}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-md px-2 py-0.5 font-mono font-semibold uppercase ${
                                strat === 'clear'
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {strat}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-slate-800">
                              {side.automated_metrics.structured_valid ? 'Valid JSON' : 'Invalid'} ·{' '}
                              {side.automated_metrics.summary_line_count}/5 lines
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            {side.automated_metrics.reference_term_coverage_pct}% · Ease{' '}
                            {side.automated_metrics.flesch_reading_ease}
                          </td>
                          <td className="px-4 py-3">
                            {reviewed ? (
                              <div className="inline-flex items-center gap-1.5 text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>
                                  Reviewed (Acc {side.human_review.accuracy_score}/5, Halluc{' '}
                                  {side.human_review.hallucination_rate_pct}%)
                                </span>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 text-amber-700">
                                <Clock className="h-3.5 w-3.5" />
                                <span>Pending Human Review</span>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={!subjectObj}
                              onClick={() =>
                                subjectObj &&
                                setReviewTarget({
                                  subject: subjectObj,
                                  strategy: strat,
                                  output: side,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
                              <span>{reviewed ? 'Edit Audit' : 'Review / Audit'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    });
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Human-Verified Reference Material & Rubric */}
      <section aria-labelledby="heading-reference-catalog" className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 id="heading-reference-catalog" className="text-base font-semibold text-slate-900">
            Human-Verified Subject Reference Answers
          </h2>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {subjects.map((subj) => (
              <button
                key={subj.id}
                type="button"
                onClick={() => setActiveSubjectTab(subj.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeReferenceSubject?.id === subj.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {subj.subject}
              </button>
            ))}
          </div>

          {activeReferenceSubject && (
            <div className="mt-4 space-y-3 text-xs">
              <p className="font-semibold text-slate-900">{activeReferenceSubject.topic}</p>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="font-semibold text-slate-700">5 Reference Summary Points:</p>
                <ol className="mt-1 space-y-1 text-slate-600">
                  {activeReferenceSubject.human_verified_reference.reference_summary_points.map(
                    (pt, idx) => (
                      <li key={idx}>
                        {idx + 1}. {pt}
                      </li>
                    )
                  )}
                </ol>
              </div>
              <div>
                <p className="font-semibold text-slate-700">
                  Reference Key Terms ({activeReferenceSubject.human_verified_reference.reference_key_terms.length}):
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeReferenceSubject.human_verified_reference.reference_key_terms.map((k) => (
                    <span
                      key={k.term}
                      title={k.reference_definition}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-slate-700"
                    >
                      {k.term}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">Evaluation Rubric</h2>
          <div className="mt-3 space-y-2.5 text-xs">
            {rubric.map((item) => (
              <div key={item.metric} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {item.metric} ({item.scale})
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      item.measurement_type === 'automated_programmatic'
                        ? 'bg-sky-50 text-sky-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {item.measurement_type === 'automated_programmatic'
                      ? 'Automated Check'
                      : 'Human-Reviewed'}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <HumanReviewModal
        key={reviewTarget ? `${reviewTarget.subject.id}-${reviewTarget.strategy}` : 'closed'}
        open={reviewTarget !== null}
        subject={reviewTarget?.subject ?? null}
        strategy={reviewTarget?.strategy ?? 'clear'}
        output={reviewTarget?.output ?? null}
        isSubmitting={isSubmittingReview}
        onClose={() => setReviewTarget(null)}
        onSubmit={handleReviewSubmit}
      />
    </div>
  );
}
