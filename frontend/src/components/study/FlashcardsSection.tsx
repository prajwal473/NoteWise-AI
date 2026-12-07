import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  RotateCw,
  Shuffle,
} from 'lucide-react';
import type { Flashcard, SectionName } from '../../types/study';
import {
  downloadTextFile,
  formatFlashcardsCsv,
  formatFlashcardsJson,
} from '../../utils/export';
import { decodeHtmlEntities } from '../../utils/textFormat';
import { CopyButton } from '../common/CopyButton';
import { SectionRegenerateControl } from './SectionRegenerateControl';

interface FlashcardsSectionProps {
  title: string;
  flashcards: Flashcard[];
  isRegenerating: boolean;
  anyRegenerating: boolean;
  onRegenerate: (section: SectionName, feedback?: string) => Promise<void>;
}

export function FlashcardsSection({
  title,
  flashcards,
  isRegenerating,
  anyRegenerating,
  onRegenerate,
}: FlashcardsSectionProps) {
  const [cards, setCards] = useState<Flashcard[]>(flashcards);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setCards(flashcards);
    setCurrentIndex(0);
    setIsFlipped(false);
  }, [flashcards]);

  const activeCard = cards[currentIndex];

  function handlePrev() {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev === 0 ? cards.length - 1 : prev - 1));
  }

  function handleNext() {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev === cards.length - 1 ? 0 : prev + 1));
  }

  function handleShuffle() {
    const copy = [...cards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setCards(copy);
    setCurrentIndex(0);
    setIsFlipped(false);
  }

  const copyPayload = cards
    .map(
      (c, idx) =>
        `${idx + 1}. Q: ${decodeHtmlEntities(c.question)}\n   A: ${decodeHtmlEntities(c.answer)}`
    )
    .join('\n\n');

  return (
    <section
      id="section-flashcards"
      aria-labelledby="heading-flashcards"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <h2 id="heading-flashcards" className="text-base font-semibold text-slate-900">
              Flashcards
            </h2>
            <p className="text-xs text-slate-500">
              {cards.length} interactive study cards · click card to reveal answer
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={copyPayload} label="Copy Cards" />
          <button
            type="button"
            onClick={() =>
              downloadTextFile(`${title}-flashcards`, 'csv', formatFlashcardsCsv(cards), 'text/csv')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `${title}-flashcards`,
                'json',
                formatFlashcardsJson(cards),
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>JSON</span>
          </button>
          <SectionRegenerateControl
            section="flashcards"
            label="Flashcards"
            isRegenerating={isRegenerating}
            disabled={anyRegenerating && !isRegenerating}
            onRegenerate={onRegenerate}
          />
        </div>
      </div>

      {isRegenerating ? (
        <div className="mt-5 h-56 animate-pulse rounded-2xl bg-slate-100" aria-busy="true" />
      ) : !activeCard ? null : (
        <div className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700">
              Card {currentIndex + 1} of {cards.length}
              {activeCard.topic ? ` · ${activeCard.topic}` : ''}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50"
              >
                <Shuffle className="h-3 w-3" />
                <span>Shuffle</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="rounded-md border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50"
              >
                {showAll ? 'Interactive Deck' : 'Show All'}
              </button>
            </div>
          </div>

          {!showAll ? (
            <>
              <button
                type="button"
                onClick={() => setIsFlipped((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    handleNext();
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    handlePrev();
                  }
                }}
                aria-pressed={isFlipped}
                aria-label={isFlipped ? 'Showing answer. Click to show question.' : 'Showing question. Click to reveal answer.'}
                className={`group flex min-h-52 w-full flex-col justify-between rounded-2xl border p-6 text-left transition focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                  isFlipped
                    ? 'border-indigo-200 bg-indigo-50/70'
                    : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
                  <span className={isFlipped ? 'text-indigo-700' : 'text-slate-500'}>
                    {isFlipped ? 'Answer' : 'Question'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium normal-case text-slate-500">
                    <RotateCw className="h-3.5 w-3.5" />
                    {isFlipped ? 'Click to view question' : 'Click to flip'}
                  </span>
                </div>

                <p className="my-4 text-base font-medium leading-relaxed text-slate-900 sm:text-lg">
                  {decodeHtmlEntities(isFlipped ? activeCard.answer : activeCard.question)}
                </p>

                <span className="text-xs text-slate-400">
                  Tip: Use left/right arrow keys to switch cards
                </span>
              </button>

              <div className="mt-4 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handlePrev}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFlipped((prev) => !prev)}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  {isFlipped ? 'Show Question' : 'Reveal Answer'}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {cards.map((card, idx) => (
                <div key={`${idx}-${card.question}`} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Card {idx + 1}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {decodeHtmlEntities(card.question)}
                  </p>
                  <p className="mt-2 border-t border-slate-200/70 pt-2 text-sm text-slate-700">
                    {decodeHtmlEntities(card.answer)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
