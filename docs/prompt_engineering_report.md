# NoteWise AI â€” Prompt Engineering Report

**Problem Statement:** P01 â€“ Lecture-Notes Simplifier
**Subject:** Prompt Engineering
**Objective:** Demonstrate how structured prompt engineeringâ€”progressing from a basic zero-shot prompt to the CLEAR frameworkâ€”improves structural reliability, summary exactness, difficulty calibration, and source fidelity when simplifying college lecture notes.

---

## 1. Prompt Design Progression

All five prompt strategies are implemented as modular builders in `backend/app/prompts/` and inspectable via `GET /api/prompts/strategies` and the **Prompt Lab** UI (`/prompt-lab`):

| Strategy ID | Module | Techniques Applied | Schema Locked | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `basic` | `basic_prompt.py` | Zero-shot instruction + source-fidelity rule | No | Baseline control to expose formatting drift, inconsistent line counts, and lack of audience calibration. |
| `role` | `role_prompt.py` | Academic Instructional Designer persona + difficulty profile | Yes | Grounds tone and pedagogical depth for `beginner`, `intermediate`, or `advanced` learners. |
| `few_shot` | `few_shot_prompt.py` | In-context inputâ†’output exemplar | Yes | Demonstrates verbatim technical term preservation and separation of `source_explanation` vs. `illustrative_example`. |
| `structured` | `structured_prompt.py` | Explicit JSON schema contract + `response_schema` | Yes | Guarantees machine-parseable JSON, `source_gaps` reporting, and exact 5-line `five_line_summary` array. |
| `clear` | `clear_prompt.py` | Full **CLEAR** framework | Yes | Combines all optimizations into one reproducible production prompt. |

---

## 2. CLEAR Framework Mapping

Implemented in `backend/app/prompts/clear_prompt.py`:

- **C â€” Context**: Declares the user-supplied lecture notes as the sole authoritative source of truth and specifies the active difficulty tier (`beginner`, `intermediate`, or `advanced`).
- **L â€” Length & Format**: Locks output to `StudyPackOutput` JSON (`2â€“6` concept blocks, `3â€“10` key terms, `3â€“8` flashcards, and an exact **5-line** `five_line_summary` validated by Pydantic's `validate_exact_five_lines`).
- **E â€” Examples**: Embeds a curated few-shot exemplar (`FEW_SHOT_EXEMPLAR`) modeling concise definitions, preserved terminology, and separated `illustrative_example` analogies.
- **A â€” Audience & Tone**: Calibrates vocabulary and rigor via `DIFFICULTY_PROFILES` (`beginner`: step-by-step plain language; `intermediate`: balanced formal + intuitive; `advanced`: dense technical synthesis).
- **R â€” Rules & Guardrails**: Enforces `SOURCE_FIDELITY_GUARDRAIL` (no invented facts, statistics, or citations; verbatim term preservation; strict separation of source claims from illustrative analogies; explicit `is_source_sufficient=false` and `source_gaps` reporting when notes are too sparse).

---

## 3. Basic vs. CLEAR Comparison Protocol

`POST /api/prompts/compare` (`compare_basic_vs_clear` in `backend/app/services/prompt_engine.py`) executes **Basic** and **CLEAR** on **identical normalized lecture notes and difficulty**:

- **Basic** runs without `response_schema` so baseline formatting failures (prose instead of JSON, non-5-line summaries, unseparated examples) are captured honestly in `validation_errors` and `summary_line_count`.
- **CLEAR** runs with `response_schema=StudyPackOutput` and strict Pydantic validation, guaranteeing schema compliance and exact 5-line summary enforcement before returning results.

---

## 4. Source Fidelity & Hallucination Prevention

1. **Preflight Sufficiency Guardrail**: `document_parser.evaluate_sufficiency` and `study_generator._validate_and_prepare_source` reject empty or overly brief notes (`< 20` words or `< 120` chars or `< 10` distinct terms) before calling Gemini.
2. **Schema-Level Separation**: `SimplifiedConcept` stores `source_explanation` separately from optional `illustrative_example` so students always distinguish lecture facts from AI analogies.
3. **Human-Verified Evaluation**: Accuracy, Relevance, Completeness, Readability, and Hallucination Rate (`unsupported_claims / total_claims`) are audited by human reviewers against [evaluation_subjects.json](file:///e:/Projects/NoteWise-AI/backend/data/evaluation_subjects.json) using [evaluation_rubric.md](file:///e:/Projects/NoteWise-AI/docs/evaluation_rubric.md).
