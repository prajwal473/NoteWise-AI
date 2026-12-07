import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  GitCompare,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import { ApiError } from '../api/client';
import { promptEvalApi } from '../api/promptEvalApi';
import { CopyButton } from '../components/common/CopyButton';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { ComparisonSideCard } from '../components/prompts/ComparisonSideCard';
import type {
  EvaluationSubject,
  PromptComparisonResponse,
  PromptRunResponse,
  PromptStrategyInfo,
} from '../types/promptsEval';
import type { DifficultyLevel, PromptStrategyId } from '../types/study';

export function PromptLabPage() {
  const [strategies, setStrategies] = useState<PromptStrategyInfo[]>([]);
  const [sampleSubjects, setSampleSubjects] = useState<EvaluationSubject[]>([]);
  const [selectedStrategyId, setSelectedStrategyId] = useState<PromptStrategyId>('clear');
  const [notesText, setNotesText] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('intermediate');

  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [isRunningSingle, setIsRunningSingle] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [singleResult, setSingleResult] = useState<PromptRunResponse | null>(null);
  const [comparisonResult, setComparisonResult] = useState<PromptComparisonResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      promptEvalApi.getStrategies(),
      promptEvalApi.getEvaluationCatalog().catch(() => ({ subjects: [], rubric: [] })),
    ])
      .then(([strats, catalog]) => {
        if (!mounted) return;
        setStrategies(strats);
        setSampleSubjects(catalog.subjects);
      })
      .catch((err) => {
        if (!mounted) return;
        setErrorMessage(err instanceof ApiError ? err.message : 'Failed to load prompt strategies.');
      })
      .finally(() => {
        if (mounted) setIsLoadingMeta(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const selectedStrategy =
    strategies.find((s) => s.id === selectedStrategyId) ?? strategies[0] ?? null;

  async function handleRunSelected() {
    setErrorMessage(null);
    if (!notesText.trim()) {
      setErrorMessage('Enter or load lecture notes before running a prompt strategy.');
      return;
    }
    setIsRunningSingle(true);
    try {
      const res = await promptEvalApi.runStrategy({
        text: notesText,
        difficulty,
        strategy: selectedStrategyId,
      });
      setSingleResult(res);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Prompt execution failed.');
    } finally {
      setIsRunningSingle(false);
    }
  }

  async function handleCompareBasicVsClear() {
    setErrorMessage(null);
    if (!notesText.trim()) {
      setErrorMessage('Enter or load lecture notes before comparing Basic vs. CLEAR.');
      return;
    }
    setIsComparing(true);
    try {
      const res = await promptEvalApi.compareBasicVsClear({
        text: notesText,
        difficulty,
      });
      setComparisonResult(res);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Prompt comparison failed.');
    } finally {
      setIsComparing(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <FlaskConical className="h-3.5 w-3.5" />
          <span>Prompt Engineering Lab</span>
        </div>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
          Inspect, Test & Compare Prompt Strategies
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-slate-600">
          Explore all five prompt engineering techniques—Basic, Role, Few-Shot, Structured Output,
          and the optimized CLEAR framework—and compare Basic vs. CLEAR side-by-side using identical
          lecture notes and difficulty settings.
        </p>
      </header>

      {errorMessage && (
        <ErrorBanner
          title="Prompt Lab error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      {/* Strategy Explorer */}
      <section aria-labelledby="heading-strategy-explorer" className="space-y-4">
        <h2 id="heading-strategy-explorer" className="text-lg font-semibold text-slate-900">
          1. Five Prompt Engineering Strategies
        </h2>

        {isLoadingMeta ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/60" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {strategies.map((strat) => {
                const active = strat.id === selectedStrategyId;
                return (
                  <button
                    key={strat.id}
                    type="button"
                    onClick={() => setSelectedStrategyId(strat.id)}
                    aria-pressed={active}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <span className="font-mono text-[11px] font-semibold uppercase text-indigo-600">
                        {strat.id}
                      </span>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{strat.name}</p>
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      {strat.uses_structured_schema ? 'JSON Schema Locked' : 'Unstructured Baseline'}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedStrategy && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {selectedStrategy.name}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">{selectedStrategy.description}</p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {selectedStrategy.techniques_applied.map((tech) => (
                        <span
                          key={tech}
                          className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>

                  <CopyButton
                    text={selectedStrategy.sample_prompt_preview}
                    label="Copy Template"
                  />
                </div>

                {selectedStrategy.clear_breakdown && (
                  <div className="mt-5 grid gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 sm:grid-cols-2 lg:grid-cols-5">
                    {[
                      ['C — Context', selectedStrategy.clear_breakdown.context],
                      ['L — Length & Format', selectedStrategy.clear_breakdown.length_and_format],
                      ['E — Examples', selectedStrategy.clear_breakdown.examples],
                      ['A — Audience & Tone', selectedStrategy.clear_breakdown.audience_and_tone],
                      ['R — Rules & Guardrails', selectedStrategy.clear_breakdown.rules_and_guardrails],
                    ].map(([label, desc]) => (
                      <div key={label} className="rounded-lg bg-white p-3 text-xs shadow-2xs">
                        <p className="font-semibold text-indigo-800">{label}</p>
                        <p className="mt-1 leading-relaxed text-slate-600">{desc}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Prompt Template Representation
                  </p>
                  <pre className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs leading-relaxed text-slate-100">
                    {selectedStrategy.sample_prompt_preview}
                  </pre>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Experiment Runner */}
      <section aria-labelledby="heading-lab-runner" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="heading-lab-runner" className="text-lg font-semibold text-slate-900">
              2. Interactive Prompt Experiment & Basic vs. CLEAR Comparison
            </h2>
            <p className="text-xs text-slate-500">
              Test the selected strategy alone or compare Basic vs. CLEAR on the exact same input.
            </p>
          </div>

          {sampleSubjects.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500">Load sample:</span>
              {sampleSubjects.map((subj) => (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => setNotesText(subj.source_notes)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {subj.subject}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="prompt-lab-notes" className="block text-xs font-semibold text-slate-700">
              Source Lecture Notes
            </label>
            <textarea
              id="prompt-lab-notes"
              rows={6}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder="Paste lecture notes or load a sample subject above..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="lab-difficulty" className="text-xs font-semibold text-slate-700">
                Difficulty:
              </label>
              <select
                id="lab-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRunSelected}
                disabled={isRunningSingle || isComparing}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {isRunningSingle ? (
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                ) : (
                  <Play className="h-4 w-4 text-indigo-600" />
                )}
                <span>
                  {isRunningSingle
                    ? 'Running Strategy...'
                    : `Run Selected (${selectedStrategyId.toUpperCase()})`}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCompareBasicVsClear}
                disabled={isComparing || isRunningSingle}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {isComparing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <GitCompare className="h-4 w-4" />
                )}
                <span>{isComparing ? 'Comparing Prompts...' : 'Compare Basic vs CLEAR'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Single Strategy Result */}
      {singleResult && (
        <section aria-label="Single strategy output" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Single Strategy Output ({singleResult.result.strategy.toUpperCase()})
            </h3>
            <span className="text-xs text-slate-500">
              {singleResult.input_word_count} source words · {singleResult.difficulty}
            </span>
          </div>
          <ComparisonSideCard
            title={`Output — ${singleResult.result.strategy.toUpperCase()}`}
            accent={singleResult.result.strategy === 'clear' ? 'optimized' : 'neutral'}
            side={singleResult.result}
          />
        </section>
      )}

      {/* Side-by-Side Comparison */}
      {comparisonResult && (
        <section aria-labelledby="heading-comparison-results" className="space-y-4">
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="heading-comparison-results" className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <span>Basic vs. CLEAR Side-by-Side Comparison</span>
              </h3>
              <span className="text-xs text-slate-600">
                Identical Input: {comparisonResult.input_word_count} words ·{' '}
                {comparisonResult.difficulty}
              </span>
            </div>

            <ul className="mt-2.5 space-y-1 text-xs text-slate-700">
              {comparisonResult.comparison_summary.notes.map((note) => (
                <li key={note} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <ComparisonSideCard
              title="Baseline — Basic Prompting"
              accent="neutral"
              side={comparisonResult.basic}
            />
            <ComparisonSideCard
              title="Optimized — CLEAR Framework"
              accent="optimized"
              side={comparisonResult.optimized_clear}
            />
          </div>
        </section>
      )}
    </div>
  );
}
