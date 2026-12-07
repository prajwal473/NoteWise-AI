import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Download, ShieldCheck } from 'lucide-react';
import { ApiError } from '../api/client';
import { studyApi } from '../api/studyApi';
import { CopyButton } from '../components/common/CopyButton';
import { DifficultyBadge } from '../components/common/DifficultyBadge';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { FiveLineSummaryCard } from '../components/study/FiveLineSummaryCard';
import { FlashcardsSection } from '../components/study/FlashcardsSection';
import { KeyTermsSection } from '../components/study/KeyTermsSection';
import { QuizSection } from '../components/study/QuizSection';
import { SimplifiedNotesSection } from '../components/study/SimplifiedNotesSection';
import { useStudy } from '../context/StudyContext';
import type { SectionName } from '../types/study';
import {
  downloadTextFile,
  formatStudyPackMarkdown,
  formatStudyPackText,
} from '../utils/export';

export function StudyWorkspacePage() {
  const navigate = useNavigate();
  const { activeSession, applySectionUpdate } = useStudy();

  const [regeneratingSection, setRegeneratingSection] = useState<SectionName | null>(null);
  const [regenError, setRegenError] = useState<string | null>(null);

  if (!activeSession) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">No active study pack</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Generate a new study pack from your lecture notes or reopen a saved session from the dashboard.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/input')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <span>Go to Notes Input</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            View Dashboard
          </button>
        </div>
      </div>
    );
  }

  const { studyResponse } = activeSession;
  const { study_pack } = studyResponse;
  const fullMarkdown = formatStudyPackMarkdown(activeSession.title, studyResponse);

  async function handleRegenerateSection(section: SectionName, feedback?: string) {
    if (!activeSession) return;
    setRegenError(null);
    setRegeneratingSection(section);
    try {
      const updated = await studyApi.regenerateSection({
        text: activeSession.sourceText,
        difficulty: activeSession.difficulty,
        section,
        prompt_strategy: studyResponse.prompt_strategy,
        existing_study_pack: study_pack,
        feedback_instruction: feedback ?? null,
      });
      applySectionUpdate(activeSession.id, updated);
    } catch (err) {
      if (err instanceof ApiError) {
        setRegenError(err.message);
      } else {
        setRegenError('Failed to regenerate section. Please try again.');
      }
    } finally {
      setRegeneratingSection(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {activeSession.title}
              </h1>
              <DifficultyBadge difficulty={activeSession.difficulty} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Source: <span className="uppercase">{activeSession.sourceType}</span>
              {activeSession.filename ? ` (${activeSession.filename})` : ''} ·{' '}
              {studyResponse.input_word_count} words · Generated in {Math.round(studyResponse.latency_ms)} ms
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={fullMarkdown} label="Copy All" />
            <button
              type="button"
              onClick={() =>
                downloadTextFile(activeSession.title, 'md', fullMarkdown, 'text/markdown')
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              <span>Export .md</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  activeSession.title,
                  'txt',
                  formatStudyPackText(activeSession.title, studyResponse),
                  'text/plain'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              <span>Export .txt</span>
            </button>
          </div>
        </div>

        {/* Source Fidelity Strip & Section Quick Links */}
        <div className="mt-4 flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2 text-xs text-emerald-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              {studyResponse.source_fidelity_notes[0] ||
                'Grounded strictly in your lecture notes with examples separated.'}
            </span>
          </div>

          <nav aria-label="Study sections" className="flex flex-wrap gap-2 text-xs font-medium">
            <a href="#section-summary" className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 hover:bg-slate-200">
              Summary
            </a>
            <a href="#section-notes" className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 hover:bg-slate-200">
              Notes
            </a>
            <a href="#section-terms" className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 hover:bg-slate-200">
              Key Terms
            </a>
            <a href="#section-flashcards" className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 hover:bg-slate-200">
              Flashcards
            </a>
            <a href="#section-quiz" className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 hover:bg-slate-200">
              Quiz (Optional)
            </a>
          </nav>
        </div>
      </header>

      {regenError && (
        <ErrorBanner
          title="Section regeneration failed"
          message={regenError}
          onDismiss={() => setRegenError(null)}
        />
      )}

      {/* 1. Five-Line Summary */}
      <FiveLineSummaryCard
        lines={study_pack.five_line_summary}
        isRegenerating={regeneratingSection === 'five_line_summary'}
        anyRegenerating={regeneratingSection !== null}
        onRegenerate={handleRegenerateSection}
      />

      {/* 2. Simplified Notes */}
      <SimplifiedNotesSection
        concepts={study_pack.simplified_notes}
        isRegenerating={regeneratingSection === 'simplified_notes'}
        anyRegenerating={regeneratingSection !== null}
        onRegenerate={handleRegenerateSection}
      />

      {/* 3. Key Terms */}
      <KeyTermsSection
        terms={study_pack.key_terms}
        isRegenerating={regeneratingSection === 'key_terms'}
        anyRegenerating={regeneratingSection !== null}
        onRegenerate={handleRegenerateSection}
      />

      {/* 4. Flashcards */}
      <FlashcardsSection
        title={activeSession.title}
        flashcards={study_pack.flashcards}
        isRegenerating={regeneratingSection === 'flashcards'}
        anyRegenerating={regeneratingSection !== null}
        onRegenerate={handleRegenerateSection}
      />

      {/* 5. Optional Practice Quiz */}
      <QuizSection
        sourceText={activeSession.sourceText}
        difficulty={activeSession.difficulty}
        flashcards={study_pack.flashcards}
      />
    </div>
  );
}
