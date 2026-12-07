import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { StudyProvider } from '../context/StudyContext';
import type {
  EvaluationCatalogResponse,
  EvaluationRun,
  PromptComparisonResponse,
  PromptRunResponse,
  PromptStrategyInfo,
} from '../types/promptsEval';
import { MOCK_STUDY_RESPONSE, SAMPLE_SOURCE_TEXT } from './fixtures';

const MOCK_STRATEGIES: PromptStrategyInfo[] = [
  {
    id: 'basic',
    name: 'Basic Zero-Shot',
    description: 'Minimal baseline instruction without schema lock.',
    uses_structured_schema: false,
    techniques_applied: ['Zero-shot instruction'],
    clear_breakdown: null,
    sample_prompt_preview: 'Simplify these lecture notes...',
  },
  {
    id: 'role',
    name: 'Role Prompting',
    description: 'Assigns an instructional designer persona.',
    uses_structured_schema: true,
    techniques_applied: ['Persona framing'],
    clear_breakdown: null,
    sample_prompt_preview: 'You are an expert Academic Instructional Designer...',
  },
  {
    id: 'few_shot',
    name: 'Few-Shot Prompting',
    description: 'Includes curated input-output exemplars.',
    uses_structured_schema: true,
    techniques_applied: ['In-context exemplars'],
    clear_breakdown: null,
    sample_prompt_preview: 'EXAMPLE INPUT: ...',
  },
  {
    id: 'structured',
    name: 'Structured Output Prompting',
    description: 'Enforces explicit JSON field contract.',
    uses_structured_schema: true,
    techniques_applied: ['Explicit JSON contract'],
    clear_breakdown: null,
    sample_prompt_preview: 'REQUIRED JSON SCHEMA CONTRACT...',
  },
  {
    id: 'clear',
    name: 'CLEAR Framework (Optimized)',
    description: 'Combines Context, Length, Examples, Audience, and Rules.',
    uses_structured_schema: true,
    techniques_applied: ['Context boundaries', 'Anti-hallucination guardrails'],
    clear_breakdown: {
      context: 'Source lecture notes are sole factual authority.',
      length_and_format: 'Exact 5-line summary and structured JSON.',
      examples: 'Curated few-shot exemplar.',
      audience_and_tone: 'Calibrated for target difficulty.',
      rules_and_guardrails: 'No invented facts; preserve terms.',
    },
    sample_prompt_preview: '[C - CONTEXT] ... [R - RULES & GUARDRAILS]',
  },
];

const MOCK_CATALOG: EvaluationCatalogResponse = {
  subjects: [
    {
      id: 'cs_operating_systems',
      subject: 'Computer Science',
      topic: 'Operating Systems — Virtual Memory',
      source_notes: SAMPLE_SOURCE_TEXT,
      human_verified_reference: {
        verified_by: 'Team Verified v1',
        reference_summary_points: ['Line 1', 'Line 2', 'Line 3', 'Line 4', 'Line 5'],
        reference_key_terms: [
          { term: 'Page Table', reference_definition: 'Maps virtual pages to frames.' },
        ],
        core_concepts: ['Pages vs frames', 'TLB caching'],
      },
    },
    {
      id: 'bio_molecular_genetics',
      subject: 'Biological Sciences',
      topic: 'Molecular Genetics',
      source_notes: SAMPLE_SOURCE_TEXT,
      human_verified_reference: {
        verified_by: 'Team Verified v1',
        reference_summary_points: ['Line 1', 'Line 2', 'Line 3', 'Line 4', 'Line 5'],
        reference_key_terms: [{ term: 'Transcription', reference_definition: 'DNA to mRNA.' }],
        core_concepts: ['Transcription', 'Translation'],
      },
    },
    {
      id: 'econ_macroeconomics',
      subject: 'Economics',
      topic: 'Macroeconomics',
      source_notes: SAMPLE_SOURCE_TEXT,
      human_verified_reference: {
        verified_by: 'Team Verified v1',
        reference_summary_points: ['Line 1', 'Line 2', 'Line 3', 'Line 4', 'Line 5'],
        reference_key_terms: [{ term: 'Monetary policy', reference_definition: 'Central bank actions.' }],
        core_concepts: ['Policy rate transmission'],
      },
    },
  ],
  rubric: [
    {
      metric: 'Structured Output Validity',
      scale: 'Pass/Fail',
      measurement_type: 'automated_programmatic',
      description: 'Valid JSON schema check.',
    },
    {
      metric: 'Accuracy (Rubric)',
      scale: '1–5',
      measurement_type: 'human_reviewed',
      description: 'Human factual alignment check.',
    },
  ],
};

const MOCK_RUN: EvaluationRun = {
  run_id: 'eval_run001',
  created_at: '2026-12-07T12:00:00Z',
  difficulty: 'intermediate',
  subject_ids: ['cs_operating_systems'],
  results: [
    {
      subject_id: 'cs_operating_systems',
      subject: 'Computer Science',
      topic: 'Operating Systems — Virtual Memory',
      basic: {
        strategy: 'basic',
        raw_output: 'Basic unstructured summary.',
        parsed_study_pack: null,
        validation_errors: ['Model output was not valid JSON.'],
        automated_metrics: {
          structured_valid: false,
          five_line_compliant: false,
          summary_line_count: 1,
          examples_separated: false,
          reference_term_coverage_pct: 50,
          matched_reference_terms: ['Page Table'],
          flesch_reading_ease: 48.2,
          flesch_kincaid_grade: 10.4,
          output_word_count: 40,
          latency_ms: 220,
        },
        human_review: {
          review_status: 'pending_human_review',
          reviewer_name: null,
          reviewed_at: null,
          accuracy_score: null,
          relevance_score: null,
          completeness_score: null,
          readability_score: null,
          total_claims_audited: null,
          unsupported_claims_count: null,
          hallucination_rate_pct: null,
          audit_notes: null,
        },
      },
      clear: {
        strategy: 'clear',
        raw_output: JSON.stringify(MOCK_STUDY_RESPONSE.study_pack),
        parsed_study_pack: MOCK_STUDY_RESPONSE.study_pack,
        validation_errors: [],
        automated_metrics: {
          structured_valid: true,
          five_line_compliant: true,
          summary_line_count: 5,
          examples_separated: true,
          reference_term_coverage_pct: 100,
          matched_reference_terms: ['Page Table'],
          flesch_reading_ease: 62.5,
          flesch_kincaid_grade: 8.1,
          output_word_count: 115,
          latency_ms: 350,
        },
        human_review: {
          review_status: 'pending_human_review',
          reviewer_name: null,
          reviewed_at: null,
          accuracy_score: null,
          relevance_score: null,
          completeness_score: null,
          readability_score: null,
          total_claims_audited: null,
          unsupported_claims_count: null,
          hallucination_rate_pct: null,
          audit_notes: null,
        },
      },
    },
  ],
  basic_aggregate: {
    strategy: 'basic',
    total_subjects: 1,
    structured_valid_rate_pct: 0,
    five_line_compliance_rate_pct: 0,
    examples_separated_rate_pct: 0,
    avg_reference_term_coverage_pct: 50,
    avg_flesch_reading_ease: 48.2,
    avg_latency_ms: 220,
    reviewed_count: 0,
    avg_human_accuracy: null,
    avg_human_relevance: null,
    avg_human_completeness: null,
    avg_human_readability: null,
    avg_human_hallucination_rate_pct: null,
  },
  clear_aggregate: {
    strategy: 'clear',
    total_subjects: 1,
    structured_valid_rate_pct: 100,
    five_line_compliance_rate_pct: 100,
    examples_separated_rate_pct: 100,
    avg_reference_term_coverage_pct: 100,
    avg_flesch_reading_ease: 62.5,
    avg_latency_ms: 350,
    reviewed_count: 0,
    avg_human_accuracy: null,
    avg_human_relevance: null,
    avg_human_completeness: null,
    avg_human_readability: null,
    avg_human_hallucination_rate_pct: null,
  },
};

function renderPage(route: string) {
  return render(
    <StudyProvider>
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </StudyProvider>
  );
}

describe('Prompt Engineering Lab and Evaluation Dashboard', () => {
  it('displays all five strategies, CLEAR breakdown, single run, and Basic vs CLEAR comparison', async () => {
    const mockSingle: PromptRunResponse = {
      difficulty: 'intermediate',
      input_word_count: 37,
      input_char_count: SAMPLE_SOURCE_TEXT.length,
      is_input_sufficient: true,
      insufficiency_reason: null,
      result: {
        strategy: 'role',
        prompt_used: 'Role prompt',
        raw_output: JSON.stringify(MOCK_STUDY_RESPONSE.study_pack),
        parsed_study_pack: MOCK_STUDY_RESPONSE.study_pack,
        structured_valid: true,
        five_line_compliant: true,
        summary_line_count: 5,
        concept_count: 1,
        key_term_count: 2,
        flashcard_count: 2,
        examples_separated: true,
        validation_errors: [],
        latency_ms: 190,
      },
    };

    const mockCompare: PromptComparisonResponse = {
      difficulty: 'intermediate',
      input_word_count: 37,
      input_char_count: SAMPLE_SOURCE_TEXT.length,
      is_input_sufficient: true,
      insufficiency_reason: null,
      basic: {
        strategy: 'basic',
        prompt_used: 'Basic prompt',
        raw_output: 'Unstructured summary line 1\nLine 2',
        parsed_study_pack: null,
        structured_valid: false,
        five_line_compliant: false,
        summary_line_count: 2,
        concept_count: 0,
        key_term_count: 0,
        flashcard_count: 0,
        examples_separated: false,
        validation_errors: ['Model output was not valid JSON.'],
        latency_ms: 140,
      },
      optimized_clear: {
        ...mockSingle.result,
        strategy: 'clear',
      },
      comparison_summary: {
        structured_schema_gain: true,
        five_line_compliance_gain: true,
        examples_separation_gain: true,
        notes: [
          'CLEAR produced valid schema-compliant JSON while Basic failed schema validation.',
          'CLEAR enforced an exact 5-line summary (Basic produced 2 estimated lines).',
        ],
      },
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/api/health')) {
        return Promise.resolve(
          new Response(JSON.stringify({ status: 'ok', app_name: 'NoteWise AI', version: '0.1.0', gemini_configured: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (url.endsWith('/api/prompts/strategies')) {
        return Promise.resolve(
          new Response(JSON.stringify(MOCK_STRATEGIES), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (url.endsWith('/api/evaluation/subjects')) {
        return Promise.resolve(
          new Response(JSON.stringify(MOCK_CATALOG), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (url.endsWith('/api/prompts/run')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockSingle), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (url.endsWith('/api/prompts/compare')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockCompare), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    const user = userEvent.setup();
    renderPage('/prompt-lab');

    await waitFor(() => {
      expect(screen.getByText('Basic Zero-Shot')).toBeInTheDocument();
      expect(screen.getByText('C — Context')).toBeInTheDocument();
    });

    // Switch to Role Prompting and load sample notes
    await user.click(screen.getByRole('button', { name: /Role Prompting/i }));
    await user.click(screen.getByRole('button', { name: 'Computer Science' }));
    expect(screen.getByLabelText(/Source Lecture Notes/i)).toHaveValue(SAMPLE_SOURCE_TEXT);

    // Run selected strategy
    await user.click(screen.getByRole('button', { name: /Run Selected \(ROLE\)/i }));
    await waitFor(() => {
      expect(screen.getByText(/Output — ROLE/i)).toBeInTheDocument();
    });

    // Compare Basic vs CLEAR side-by-side
    await user.click(screen.getByRole('button', { name: /Compare Basic vs CLEAR/i }));
    await waitFor(() => {
      expect(screen.getByText(/Basic vs\. CLEAR Side-by-Side Comparison/i)).toBeInTheDocument();
      expect(screen.getByText(/Baseline — Basic Prompting/i)).toBeInTheDocument();
      expect(screen.getByText(/Optimized — CLEAR Framework/i)).toBeInTheDocument();
      expect(screen.getByText(/5-Line Summary: 2\/5/i)).toBeInTheDocument();
    });
  });

  it('runs 3-subject evaluation, renders charts/table, and submits human hallucination audit', async () => {
    const reviewedRun: EvaluationRun = {
      ...MOCK_RUN,
      results: [
        {
          ...MOCK_RUN.results[0],
          clear: {
            ...MOCK_RUN.results[0].clear,
            human_review: {
              review_status: 'reviewed',
              reviewer_name: 'Member 2',
              reviewed_at: '2026-12-07T12:05:00Z',
              accuracy_score: 5,
              relevance_score: 5,
              completeness_score: 5,
              readability_score: 5,
              total_claims_audited: 10,
              unsupported_claims_count: 0,
              hallucination_rate_pct: 0,
              audit_notes: 'Verified accurate.',
            },
          },
        },
      ],
      clear_aggregate: {
        ...MOCK_RUN.clear_aggregate,
        reviewed_count: 1,
        avg_human_accuracy: 5,
        avg_human_relevance: 5,
        avg_human_completeness: 5,
        avg_human_readability: 5,
        avg_human_hallucination_rate_pct: 0,
      },
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/api/health')) {
        return Promise.resolve(
          new Response(JSON.stringify({ status: 'ok', app_name: 'NoteWise AI', version: '0.1.0', gemini_configured: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (url.endsWith('/api/evaluation/subjects')) {
        return Promise.resolve(
          new Response(JSON.stringify(MOCK_CATALOG), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (url.endsWith('/api/evaluation/runs')) {
        return Promise.resolve(
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (url.endsWith('/api/evaluation/run')) {
        return Promise.resolve(
          new Response(JSON.stringify(MOCK_RUN), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (url.includes('/api/evaluation/runs/eval_run001/review')) {
        return Promise.resolve(
          new Response(JSON.stringify(reviewedRun), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    const user = userEvent.setup();
    renderPage('/evaluation');

    await waitFor(() => {
      expect(screen.getByText(/No evaluation runs recorded yet/i)).toBeInTheDocument();
      expect(screen.getByText(/Evaluation Integrity Policy/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Run Basic vs CLEAR Evaluation/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Automated Programmatic Checks/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: /Human-Reviewed Quality & Hallucination Audit/i })
      ).toBeInTheDocument();
      expect(screen.getAllByText(/Pending Human Review/i).length).toBeGreaterThanOrEqual(2);
    });

    // Open Human Review modal for CLEAR row (second Review / Audit button)
    const reviewButtons = screen.getAllByRole('button', { name: /Review \/ Audit/i });
    await user.click(reviewButtons[1]);

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Reviewer Name/i), 'Member 2');
    await user.click(within(dialog).getByRole('button', { name: /Save Human Review/i }));

    await waitFor(() => {
      expect(screen.getByText(/Reviewed \(Acc 5\/5, Halluc 0%\)/i)).toBeInTheDocument();
    });
  });
});
