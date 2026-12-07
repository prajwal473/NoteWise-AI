import type { IngestResponse, StudyGenerateResponse } from '../types/study';

export const SAMPLE_SOURCE_TEXT =
  'Virtual memory decouples logical addresses used by processes from physical RAM frames. ' +
  'The Memory Management Unit (MMU) translates virtual pages via a page table, and the ' +
  'Translation Lookaside Buffer (TLB) caches recent translations to avoid extra memory lookups.';

export const MOCK_INGEST_RESPONSE: IngestResponse = {
  source_type: 'txt',
  filename: 'virtual_memory.txt',
  extracted_text: SAMPLE_SOURCE_TEXT,
  char_count: SAMPLE_SOURCE_TEXT.length,
  word_count: 37,
  page_count: null,
  was_truncated: false,
  is_sufficient: true,
  insufficiency_reason: null,
  warnings: [],
};

export const MOCK_STUDY_RESPONSE: StudyGenerateResponse = {
  title: 'Virtual Memory Basics',
  difficulty: 'beginner',
  prompt_strategy: 'clear',
  input_word_count: 37,
  input_char_count: SAMPLE_SOURCE_TEXT.length,
  latency_ms: 412,
  source_fidelity_notes: [
    'Source explanations, key terms, flashcards, and the 5-line summary are grounded strictly in your lecture notes.',
    'Any illustrative examples are displayed separately from source-supported explanations.',
  ],
  study_pack: {
    is_source_sufficient: true,
    source_gaps: [],
    simplified_notes: [
      {
        heading: 'Logical vs Physical Addressing',
        source_explanation:
          'Virtual memory separates the logical addresses a program uses from physical RAM frames.',
        illustrative_example:
          'Think of a library call number that stays the same even if books move shelves.',
        preserved_terms: ['Memory Management Unit (MMU)', 'page table'],
      },
    ],
    key_terms: [
      {
        term: 'Translation Lookaside Buffer (TLB)',
        definition: 'A cache that stores recent virtual-to-physical page translations.',
        source_context: 'Speeds up address translation by avoiding extra memory lookups.',
      },
      {
        term: 'Page Table',
        definition: 'Mapping structure consulted by the MMU to translate virtual pages.',
        source_context: null,
      },
    ],
    flashcards: [
      {
        question: 'What does the MMU use to translate virtual pages?',
        answer: 'A page table mapping virtual pages to physical RAM frames.',
        topic: 'Operating Systems',
      },
      {
        question: 'Why is a TLB used?',
        answer: 'To cache recent translations and reduce extra memory lookups.',
        topic: 'Operating Systems',
      },
    ],
    five_line_summary: [
      'Virtual memory separates logical process addresses from physical RAM frames.',
      'The MMU translates virtual pages into physical memory frames.',
      'A page table stores the mappings needed for address translation.',
      'The TLB caches recent page translations for faster access.',
      'Using the TLB avoids extra memory lookups during execution.',
    ],
  },
};
