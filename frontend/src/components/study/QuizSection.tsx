import { useState, type FormEvent } from 'react';
import { Award, CheckCircle2, HelpCircle, Loader2, Play, RotateCcw, XCircle } from 'lucide-react';
import { ApiError } from '../../api/client';
import { studyApi } from '../../api/studyApi';
import type {
  DifficultyLevel,
  Flashcard,
  QuizGradeResponse,
  QuizQuestion,
} from '../../types/study';
import { ErrorBanner } from '../common/ErrorBanner';

interface QuizSectionProps {
  sourceText: string;
  difficulty: DifficultyLevel;
  flashcards: Flashcard[];
}

export function QuizSection({ sourceText, difficulty, flashcards }: QuizSectionProps) {
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [gradeResult, setGradeResult] = useState<QuizGradeResponse | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleGenerateQuiz() {
    setErrorMessage(null);
    setGradeResult(null);
    setAnswers({});
    setIsGenerating(true);
    try {
      const res = await studyApi.generateQuiz({
        text: sourceText,
        difficulty,
        num_questions: 5,
        flashcards,
      });
      setQuestions(res.questions);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Could not generate practice quiz.');
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSubmitQuiz(e: FormEvent) {
    e.preventDefault();
    if (questions.length === 0) return;
    setErrorMessage(null);
    setIsGrading(true);
    try {
      const res = await studyApi.gradeQuiz({ questions, answers });
      setGradeResult(res);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Could not grade quiz.');
    } finally {
      setIsGrading(false);
    }
  }

  return (
    <section
      id="section-quiz"
      aria-labelledby="heading-quiz-mode"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <HelpCircle className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 id="heading-quiz-mode" className="text-base font-semibold text-slate-900">
                Practice Quiz
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Optional
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Multiple-choice check grounded strictly in your lecture notes
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerateQuiz}
          disabled={isGenerating}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Generating Quiz...</span>
            </>
          ) : questions.length > 0 ? (
            <>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>New Quiz</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" />
              <span>Start Practice Quiz</span>
            </>
          )}
        </button>
      </div>

      {errorMessage && (
        <div className="mt-4">
          <ErrorBanner
            title="Quiz error"
            message={errorMessage}
            onDismiss={() => setErrorMessage(null)}
          />
        </div>
      )}

      {questions.length === 0 && !isGenerating ? (
        <p className="mt-4 text-xs text-slate-500">
          Ready to test your understanding? Click &ldquo;Start Practice Quiz&rdquo; to generate
          multiple-choice questions with explanations tied directly to your lecture notes.
        </p>
      ) : isGenerating ? (
        <div className="mt-4 space-y-3" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <form onSubmit={handleSubmitQuiz} className="mt-5 space-y-5">
          {gradeResult && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm"
            >
              <div className="flex items-center gap-2 font-semibold text-indigo-900">
                <Award className="h-5 w-5 text-indigo-600" />
                <span>
                  Final Score: {gradeResult.score} / {gradeResult.total} ({gradeResult.percentage}%)
                </span>
              </div>
              <span className="text-xs text-indigo-700">
                Review grounded explanations below
              </span>
            </div>
          )}

          {questions.map((q, qIdx) => {
            const fb = gradeResult?.feedback.find((f) => f.question_id === q.id);
            return (
              <fieldset
                key={q.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <legend className="text-sm font-semibold text-slate-900">
                  {qIdx + 1}. {q.question}
                </legend>
                <div className="mt-3 space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const checked = answers[q.id] === optIdx;
                    const isCorrectOpt = fb && q.correct_option_index === optIdx;
                    const isWrongSelected =
                      fb && checked && !fb.is_correct;

                    return (
                      <label
                        key={`${q.id}-${optIdx}`}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
                          isCorrectOpt
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                            : isWrongSelected
                              ? 'border-rose-300 bg-rose-50 text-rose-900'
                              : checked
                                ? 'border-indigo-400 bg-indigo-50/60 text-slate-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`quiz-${q.id}`}
                          checked={checked}
                          disabled={Boolean(gradeResult)}
                          onChange={() =>
                            setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className="text-indigo-600"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>

                {fb && (
                  <div
                    className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${
                      fb.is_correct
                        ? 'bg-emerald-50 text-emerald-900'
                        : 'bg-amber-50 text-amber-950'
                    }`}
                  >
                    {fb.is_correct ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    )}
                    <div>
                      <span className="font-semibold">
                        {fb.is_correct ? 'Correct: ' : 'Grounded Explanation: '}
                      </span>
                      <span>{fb.grounded_explanation}</span>
                    </div>
                  </div>
                )}
              </fieldset>
            );
          })}

          {!gradeResult && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isGrading}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {isGrading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Submit Quiz Answers</span>
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
