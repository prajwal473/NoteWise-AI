import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type { SectionName } from '../../types/study';

interface SectionRegenerateControlProps {
  section: SectionName;
  label: string;
  isRegenerating: boolean;
  disabled?: boolean;
  onRegenerate: (section: SectionName, feedback?: string) => Promise<void>;
}

export function SectionRegenerateControl({
  section,
  label,
  isRegenerating,
  disabled = false,
  onRegenerate,
}: SectionRegenerateControlProps) {
  const [showHint, setShowHint] = useState(false);
  const [hint, setHint] = useState('');

  async function handleSubmit() {
    await onRegenerate(section, hint.trim() || undefined);
    setHint('');
    setShowHint(false);
  }

  return (
    <div className="relative inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onRegenerate(section)}
        disabled={isRegenerating || disabled}
        aria-label={`Regenerate ${label}`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isRegenerating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
        )}
        <span>{isRegenerating ? 'Regenerating...' : 'Regenerate'}</span>
      </button>

      <button
        type="button"
        onClick={() => setShowHint((prev) => !prev)}
        disabled={isRegenerating || disabled}
        aria-label={`Customize regeneration for ${label}`}
        title="Add optional refinement instruction"
        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-500 transition hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50"
      >
        + Hint
      </button>

      {showHint && (
        <div className="absolute right-0 top-10 z-20 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <label htmlFor={`hint-${section}`} className="block text-xs font-medium text-slate-700">
            Optional refinement (source-grounded)
          </label>
          <input
            id={`hint-${section}`}
            type="text"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            maxLength={300}
            placeholder="e.g., Keep analogies concise"
            className="mt-1.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <div className="mt-2 flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setShowHint(false)}
              className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isRegenerating}
              className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
