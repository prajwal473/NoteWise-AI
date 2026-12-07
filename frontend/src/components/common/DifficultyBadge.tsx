import type { DifficultyLevel } from '../../types/study';

const BADGE_STYLES: Record<DifficultyLevel, string> = {
  beginner: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  intermediate: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  advanced: 'bg-amber-50 text-amber-800 border-amber-200',
};

const LABELS: Record<DifficultyLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export function DifficultyBadge({ difficulty }: { difficulty: DifficultyLevel }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE_STYLES[difficulty]}`}
    >
      {LABELS[difficulty]}
    </span>
  );
}
