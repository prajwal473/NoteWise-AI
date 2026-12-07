import { describe, expect, it } from 'vitest';
import {
  formatFlashcardsCsv,
  formatFlashcardsJson,
  formatStudyPackMarkdown,
  formatStudyPackText,
} from '../utils/export';
import { MOCK_STUDY_RESPONSE } from './fixtures';

describe('export formatting utilities', () => {
  it('formats study pack as Markdown with all four sections and separated example', () => {
    const md = formatStudyPackMarkdown('Virtual Memory Basics', MOCK_STUDY_RESPONSE);
    expect(md).toContain('# Virtual Memory Basics');
    expect(md).toContain('## Five-Line Summary');
    expect(md).toContain('## Simplified Notes');
    expect(md).toContain('Illustrative Example:');
    expect(md).toContain('## Key Terms');
    expect(md).toContain('## Flashcards');
  });

  it('formats study pack as plain text', () => {
    const txt = formatStudyPackText('Virtual Memory Basics', MOCK_STUDY_RESPONSE);
    expect(txt).toContain('VIRTUAL MEMORY BASICS');
    expect(txt).toContain('FIVE-LINE SUMMARY');
    expect(txt).toContain('KEY TERMS');
  });

  it('escapes CSV values cleanly and formats flashcards JSON', () => {
    const csv = formatFlashcardsCsv([
      {
        question: 'What is "TLB", and why use it?',
        answer: 'Caches recent translations, saving lookups.',
        topic: 'OS',
      },
    ]);
    expect(csv).toBe(
      'Question,Answer,Topic\n"What is ""TLB"", and why use it?","Caches recent translations, saving lookups.",OS'
    );

    const parsed = JSON.parse(formatFlashcardsJson(MOCK_STUDY_RESPONSE.study_pack.flashcards));
    expect(parsed).toHaveLength(2);
    expect(parsed[0].question).toContain('MMU');
  });
});
