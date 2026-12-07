import type { DifficultyLevel, PromptStrategyId, StudyPackOutput } from './study';

export interface ClearBreakdown {
  context: string;
  length_and_format: string;
  examples: string;
  audience_and_tone: string;
  rules_and_guardrails: string;
}

export interface PromptStrategyInfo {
  id: PromptStrategyId;
  name: string;
  description: string;
  uses_structured_schema: boolean;
  techniques_applied: string[];
  clear_breakdown: ClearBreakdown | null;
  sample_prompt_preview: string;
}

export interface PromptComparisonSide {
  strategy: PromptStrategyId;
  prompt_used: string;
  raw_output: string;
  parsed_study_pack: StudyPackOutput | null;
  structured_valid: boolean;
  five_line_compliant: boolean;
  summary_line_count: number;
  concept_count: number;
  key_term_count: number;
  flashcard_count: number;
  examples_separated: boolean;
  validation_errors: string[];
  latency_ms: number;
}

export interface PromptRunResponse {
  difficulty: DifficultyLevel;
  input_word_count: number;
  input_char_count: number;
  is_input_sufficient: boolean;
  insufficiency_reason: string | null;
  result: PromptComparisonSide;
}

export interface ComparisonDelta {
  structured_schema_gain: boolean;
  five_line_compliance_gain: boolean;
  examples_separation_gain: boolean;
  notes: string[];
}

export interface PromptComparisonResponse {
  difficulty: DifficultyLevel;
  input_word_count: number;
  input_char_count: number;
  is_input_sufficient: boolean;
  insufficiency_reason: string | null;
  basic: PromptComparisonSide;
  optimized_clear: PromptComparisonSide;
  comparison_summary: ComparisonDelta;
}

export type EvaluatedStrategy = 'basic' | 'clear';
export type ReviewStatus = 'pending_human_review' | 'reviewed';

export interface RubricCriterion {
  metric: string;
  scale: string;
  measurement_type: 'automated_programmatic' | 'human_reviewed';
  description: string;
}

export interface ReferenceKeyTerm {
  term: string;
  reference_definition: string;
}

export interface HumanVerifiedReference {
  verified_by: string;
  reference_summary_points: string[];
  reference_key_terms: ReferenceKeyTerm[];
  core_concepts: string[];
}

export interface EvaluationSubject {
  id: string;
  subject: string;
  topic: string;
  source_notes: string;
  human_verified_reference: HumanVerifiedReference;
}

export interface EvaluationCatalogResponse {
  subjects: EvaluationSubject[];
  rubric: RubricCriterion[];
}

export interface AutomatedMetrics {
  structured_valid: boolean;
  five_line_compliant: boolean;
  summary_line_count: number;
  examples_separated: boolean;
  reference_term_coverage_pct: number;
  matched_reference_terms: string[];
  flesch_reading_ease: number;
  flesch_kincaid_grade: number;
  output_word_count: number;
  latency_ms: number;
}

export interface HumanReviewRecord {
  review_status: ReviewStatus;
  reviewer_name: string | null;
  reviewed_at: string | null;
  accuracy_score: number | null;
  relevance_score: number | null;
  completeness_score: number | null;
  readability_score: number | null;
  total_claims_audited: number | null;
  unsupported_claims_count: number | null;
  hallucination_rate_pct: number | null;
  audit_notes: string | null;
}

export interface EvaluatedPromptOutput {
  strategy: EvaluatedStrategy;
  raw_output: string;
  parsed_study_pack: StudyPackOutput | null;
  validation_errors: string[];
  automated_metrics: AutomatedMetrics;
  human_review: HumanReviewRecord;
}

export interface SubjectEvaluationResult {
  subject_id: string;
  subject: string;
  topic: string;
  basic: EvaluatedPromptOutput;
  clear: EvaluatedPromptOutput;
}

export interface StrategyAggregateStats {
  strategy: EvaluatedStrategy;
  total_subjects: number;
  structured_valid_rate_pct: number;
  five_line_compliance_rate_pct: number;
  examples_separated_rate_pct: number;
  avg_reference_term_coverage_pct: number;
  avg_flesch_reading_ease: number;
  avg_latency_ms: number;
  reviewed_count: number;
  avg_human_accuracy: number | null;
  avg_human_relevance: number | null;
  avg_human_completeness: number | null;
  avg_human_readability: number | null;
  avg_human_hallucination_rate_pct: number | null;
}

export interface EvaluationRun {
  run_id: string;
  created_at: string;
  difficulty: DifficultyLevel;
  subject_ids: string[];
  results: SubjectEvaluationResult[];
  basic_aggregate: StrategyAggregateStats;
  clear_aggregate: StrategyAggregateStats;
}

export interface HumanReviewSubmitRequest {
  subject_id: string;
  strategy: EvaluatedStrategy;
  reviewer_name: string;
  accuracy_score: number;
  relevance_score: number;
  completeness_score: number;
  readability_score: number;
  total_claims_audited: number;
  unsupported_claims_count: number;
  audit_notes?: string | null;
}
