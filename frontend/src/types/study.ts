export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';
export type PromptStrategyId = 'basic' | 'role' | 'few_shot' | 'structured' | 'clear';
export type SectionName = 'simplified_notes' | 'key_terms' | 'flashcards' | 'five_line_summary';
export type SourceType = 'paste' | 'txt' | 'pdf';

export interface HealthResponse {
  status: 'ok';
  app_name: string;
  version: string;
  gemini_configured: boolean;
}

export interface IngestResponse {
  source_type: SourceType;
  filename: string | null;
  extracted_text: string;
  char_count: number;
  word_count: number;
  page_count: number | null;
  was_truncated: boolean;
  is_sufficient: boolean;
  insufficiency_reason: string | null;
  warnings: string[];
}

export interface SimplifiedConcept {
  heading: string;
  source_explanation: string;
  illustrative_example: string | null;
  preserved_terms: string[];
}

export interface KeyTerm {
  term: string;
  definition: string;
  source_context: string | null;
}

export interface Flashcard {
  question: string;
  answer: string;
  topic: string | null;
}

export interface StudyPackOutput {
  is_source_sufficient: boolean;
  source_gaps: string[];
  simplified_notes: SimplifiedConcept[];
  key_terms: KeyTerm[];
  flashcards: Flashcard[];
  five_line_summary: [string, string, string, string, string] | string[];
}

export interface StudyGenerateRequest {
  text: string;
  difficulty: DifficultyLevel;
  prompt_strategy?: PromptStrategyId;
  title?: string | null;
}

export interface StudyGenerateResponse {
  title: string | null;
  difficulty: DifficultyLevel;
  prompt_strategy: PromptStrategyId;
  input_word_count: number;
  input_char_count: number;
  study_pack: StudyPackOutput;
  source_fidelity_notes: string[];
  latency_ms: number;
}

export interface RegenerateSectionRequest {
  text: string;
  difficulty: DifficultyLevel;
  section: SectionName;
  prompt_strategy?: PromptStrategyId;
  existing_study_pack?: StudyPackOutput | null;
  feedback_instruction?: string | null;
}

export interface RegenerateSectionResponse {
  section: SectionName;
  difficulty: DifficultyLevel;
  prompt_strategy: PromptStrategyId;
  simplified_notes: SimplifiedConcept[] | null;
  key_terms: KeyTerm[] | null;
  flashcards: Flashcard[] | null;
  five_line_summary: string[] | null;
  latency_ms: number;
}

export interface ApiErrorPayload {
  error_code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface StudySession {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  sourceType: SourceType;
  filename: string | null;
  sourceText: string;
  difficulty: DifficultyLevel;
  studyResponse: StudyGenerateResponse;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: [string, string, string, string] | string[];
  correct_option_index: number;
  grounded_explanation: string;
}

export interface QuizGenerateResponse {
  difficulty: DifficultyLevel;
  questions: QuizQuestion[];
  latency_ms: number;
}

export interface QuizQuestionFeedback {
  question_id: string;
  question: string;
  selected_option_index: number | null;
  correct_option_index: number;
  is_correct: boolean;
  grounded_explanation: string;
}

export interface QuizGradeResponse {
  score: number;
  total: number;
  percentage: number;
  feedback: QuizQuestionFeedback[];
}
