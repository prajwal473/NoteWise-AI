import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ApiError } from '../api/client';
import { studyApi } from '../api/studyApi';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { useStudy } from '../context/StudyContext';
import type { DifficultyLevel, IngestResponse, SourceType } from '../types/study';

const DIFFICULTY_OPTIONS: {
  id: DifficultyLevel;
  label: string;
  description: string;
}[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    description: 'Plain-language explanations with step-by-step intuition while retaining key terms.',
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    description: 'Balanced academic clarity and conceptual connections for exam preparation.',
  },
  {
    id: 'advanced',
    label: 'Advanced',
    description: 'Full technical rigor and dense synthesis without watering down terminology.',
  },
];

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function countWords(text: string): number {
  const matches = text.trim().match(/\b\w+\b/g);
  return matches ? matches.length : 0;
}

export function NotesInputPage() {
  const navigate = useNavigate();
  const { saveNewSession } = useStudy();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [notesText, setNotesText] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('intermediate');
  const [sourceType, setSourceType] = useState<SourceType>('paste');
  const [selectedFilename, setSelectedFilename] = useState<string | null>(null);
  const [ingestMeta, setIngestMeta] = useState<IngestResponse | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wordCount = countWords(notesText);
  const charCount = notesText.trim().length;

  async function handleFileSelected(file: File) {
    setErrorMessage(null);
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf') && !lowerName.endsWith('.txt')) {
      setErrorMessage('Unsupported file type. Please upload a .pdf or .txt file.');
      return;
    }
    if (file.size === 0) {
      setErrorMessage(`The file "${file.name}" is empty.`);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setErrorMessage(`The file "${file.name}" exceeds the 10 MB upload limit.`);
      return;
    }

    setIsExtracting(true);
    try {
      const extracted = await studyApi.extractNotes({ file });
      setNotesText(extracted.extracted_text);
      setSourceType(extracted.source_type);
      setSelectedFilename(extracted.filename);
      setIngestMeta(extracted);
      if (!title.trim() && extracted.filename) {
        setTitle(extracted.filename.replace(/\.(pdf|txt)$/i, ''));
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to extract text from the uploaded file.');
      }
    } finally {
      setIsExtracting(false);
    }
  }

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const trimmed = notesText.trim();
    if (!trimmed) {
      setErrorMessage('Please paste lecture notes or upload a PDF/TXT file before generating.');
      return;
    }

    if (wordCount < 20 || charCount < 120) {
      setErrorMessage(
        `Your notes are too brief (${wordCount} words, ${charCount} chars). Provide at least 20 words and 120 characters so NoteWise AI does not guess missing details.`
      );
      return;
    }

    const derivedTitle =
      title.trim() ||
      selectedFilename?.replace(/\.(pdf|txt)$/i, '') ||
      trimmed.split(/\s+/).slice(0, 6).join(' ');

    setIsGenerating(true);
    try {
      const response = await studyApi.generateStudyPack({
        text: trimmed,
        difficulty,
        prompt_strategy: 'clear',
        title: derivedTitle,
      });

      saveNewSession({
        title: response.title || derivedTitle,
        sourceType,
        filename: selectedFilename,
        sourceText: trimmed,
        difficulty,
        studyResponse: response,
      });

      navigate('/study');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to generate study pack. Please try again.');
      }
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notes Input</h1>
        <p className="mt-1 text-sm text-slate-600">
          Paste raw lecture notes or upload a PDF/TXT document, choose your target difficulty, and
          generate a structured study pack.
        </p>
      </div>

      {errorMessage && (
        <ErrorBanner
          title="Could not process lecture notes"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Title & File Upload */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div>
            <label htmlFor="session-title" className="block text-sm font-semibold text-slate-800">
              Study Pack Title <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="session-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              placeholder="e.g., Operating Systems — Virtual Memory"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="mt-5">
            <span className="block text-sm font-semibold text-slate-800">
              Upload PDF or TXT <span className="font-normal text-slate-400">(optional, max 10 MB)</span>
            </span>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-2 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/50'
                  : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
              }`}
            >
              {isExtracting ? (
                <div className="flex items-center gap-2 text-sm font-medium text-indigo-700">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Extracting text from document...</span>
                </div>
              ) : (
                <>
                  <FileUp className="h-7 w-7 text-slate-400" />
                  <p className="mt-2 text-sm text-slate-700">
                    Drag and drop a <span className="font-medium">.pdf</span> or{' '}
                    <span className="font-medium">.txt</span> file here, or
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Choose File</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,application/pdf,text/plain"
                    aria-label="Upload PDF or TXT lecture notes"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                </>
              )}
            </div>

            {ingestMeta && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="font-semibold">Extracted: {ingestMeta.filename}</span>
                  <span>· {ingestMeta.word_count} words</span>
                  {ingestMeta.page_count && <span>· {ingestMeta.page_count} page(s)</span>}
                </div>
                {ingestMeta.warnings.map((warning) => (
                  <p key={warning} className="mt-1.5 flex items-start gap-1.5 text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{warning}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between">
              <label htmlFor="lecture-notes-text" className="block text-sm font-semibold text-slate-800">
                Lecture Notes Content
              </label>
              <span className="text-xs text-slate-500">
                {wordCount} words · {charCount.toLocaleString()} chars
              </span>
            </div>
            <textarea
              id="lecture-notes-text"
              rows={10}
              value={notesText}
              onChange={(e) => {
                setNotesText(e.target.value);
                if (sourceType !== 'paste' && e.target.value !== ingestMeta?.extracted_text) {
                  setSourceType('paste');
                }
              }}
              placeholder="Paste your lecture notes here (at least 20 words and 120 characters)..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Difficulty Selector */}
        <fieldset className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <legend className="text-sm font-semibold text-slate-800">Select Difficulty Level</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {DIFFICULTY_OPTIONS.map((option) => {
              const selected = difficulty === option.id;
              return (
                <label
                  key={option.id}
                  className={`cursor-pointer rounded-xl border p-4 transition ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{option.label}</span>
                    <input
                      type="radio"
                      name="difficulty"
                      value={option.id}
                      checked={selected}
                      onChange={() => setDifficulty(option.id)}
                      className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                    />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{option.description}</p>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Submit */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            Generated notes preserve technical terminology and separate illustrative examples from source facts.
          </p>
          <button
            type="submit"
            disabled={isGenerating || isExtracting}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating Study Pack...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Generate Study Pack</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
