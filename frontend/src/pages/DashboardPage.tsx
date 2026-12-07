import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  Layers,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { DifficultyBadge } from '../components/common/DifficultyBadge';
import { useStudy } from '../context/StudyContext';
import { cleanSummaryLine } from '../utils/textFormat';

export function DashboardPage() {
  const navigate = useNavigate();
  const { sessions, activeSession, selectSession, deleteSession, clearHistory } = useStudy();

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const totalFlashcards = sessions.reduce(
    (sum, s) => sum + s.studyResponse.study_pack.flashcards.length,
    0
  );
  const totalTerms = sessions.reduce(
    (sum, s) => sum + s.studyResponse.study_pack.key_terms.length,
    0
  );

  function handleOpenSession(id: string) {
    selectSession(id);
    navigate('/study');
  }

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI-Powered Study Assistant</span>
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Turn dense lecture notes into clear, source-faithful study material.
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
              Paste your notes or upload a PDF/TXT file to generate difficulty-calibrated simplified
              explanations, preserved key terminology, interactive flashcards, and an exact
              five-line summary—without inventing facts outside your source material.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/input')}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <span>Start Studying</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            {activeSession && (
              <button
                type="button"
                onClick={() => navigate('/study')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <BookOpen className="h-4 w-4 text-slate-500" />
                <span>Open Active Pack</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Quick Stats */}
      <section aria-label="Study overview" className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Saved Study Packs</span>
            <FileText className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{sessions.length}</p>
          <p className="mt-1 text-xs text-slate-500">Stored locally in your browser</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Key Terms Extracted</span>
            <BookOpen className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalTerms}</p>
          <p className="mt-1 text-xs text-slate-500">Across all saved sessions</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Interactive Flashcards</span>
            <Layers className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalFlashcards}</p>
          <p className="mt-1 text-xs text-slate-500">Ready for review and export</p>
        </div>
      </section>

      {/* Recent Study Sessions */}
      <section aria-labelledby="heading-recent-sessions" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="heading-recent-sessions" className="text-lg font-semibold text-slate-900">
              Recent Study Sessions
            </h2>
            <p className="text-xs text-slate-500">Reopen, export, or manage your saved study packs</p>
          </div>

          {sessions.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear History</span>
            </button>
          )}
        </div>

        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <BookOpen className="mx-auto h-9 w-9 text-slate-300" />
            <h3 className="mt-3 text-sm font-semibold text-slate-800">No study sessions yet</h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              Upload a lecture PDF or paste your notes to create your first simplified study pack.
            </p>
            <button
              type="button"
              onClick={() => navigate('/input')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <span>Create First Study Pack</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {sessions.map((session) => (
              <article
                key={session.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="line-clamp-1 text-base font-semibold text-slate-900">
                      {session.title}
                    </h3>
                    <DifficultyBadge difficulty={session.difficulty} />
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {cleanSummaryLine(session.studyResponse.study_pack.five_line_summary[0] || '', 0)}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium uppercase text-slate-600">
                      {session.sourceType}
                    </span>
                    <span>{session.studyResponse.input_word_count} words</span>
                    <span>{session.studyResponse.study_pack.flashcards.length} flashcards</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(session.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleOpenSession(session.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    <span>Open Study Pack</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTargetId(session.id)}
                    aria-label={`Delete session ${session.title}`}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={deleteTargetId !== null}
        title="Delete study session?"
        description="This removes the saved study pack from your browser's local storage. This action cannot be undone."
        confirmLabel="Delete Session"
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId) {
            deleteSession(deleteTargetId);
          }
          setDeleteTargetId(null);
        }}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all study history?"
        description="All saved study sessions in your browser will be permanently removed."
        confirmLabel="Clear All"
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          clearHistory();
          setConfirmClearOpen(false);
        }}
      />
    </div>
  );
}
