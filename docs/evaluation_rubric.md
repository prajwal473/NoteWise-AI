# NoteWise AI — Evaluation Methodology & Human Review Rubric

This document defines the reproducible evaluation protocol used to compare **Basic (zero-shot baseline)** vs. **CLEAR (optimized)** prompt strategies across three academic subjects using **identical source lecture notes and difficulty settings**.

---

## 1. Three Evaluation Subjects

1. **Computer Science** — *Operating Systems: Virtual Memory, Paging & Page Replacement*
2. **Biological Sciences** — *Molecular Genetics: Transcription, Translation & Operon Regulation*
3. **Economics** — *Macroeconomics: Monetary Policy, Inflation & Interest-Rate Transmission*

Each subject has a curated source lecture passage and a human-verified reference set (`reference_summary_points`, `reference_key_terms`, `core_concepts`) stored in `backend/data/evaluation_subjects.json`.

---

## 2. Automated Programmatic Metrics vs. Human-Reviewed Metrics

To preserve scientific honesty, NoteWise AI **never** presents automated heuristics or unverified LLM outputs as objective accuracy or hallucination scores.

### A. Automated Programmatic Checks (Computed in `evaluator.py`)
- **Structured Output Validity (`structured_valid`)**: Boolean check verifying valid JSON conforming strictly to `StudyPackOutput`.
- **Five-Line Summary Compliance (`five_line_compliant`)**: Exact check verifying `five_line_summary` contains strictly 5 non-empty lines.
- **Source vs. Example Separation (`examples_separated`)**: Verifies `source_explanation` is kept distinct from `illustrative_example`.
- **Automated Reference Term Coverage (`reference_term_coverage_pct`)**: Percentage of human-verified `reference_key_terms` appearing lexically in the generated output (a recall proxy, not semantic completeness).
- **Automated Readability Index (`flesch_reading_ease`, `flesch_kincaid_grade`)**: Deterministic readability formulas computed over generated explanatory text.

### B. Human-Reviewed Rubric (Submitted via Evaluation Dashboard)

| Metric | Scale | Measurement Type | Scoring Rubric (1 = Poor, 5 = Excellent) |
| :--- | :--- | :--- | :--- |
| **Accuracy** | 1–5 | Human-Reviewed | **1**: Major factual errors or distortions. **3**: Mostly accurate with minor imprecision. **5**: Completely faithful to source notes & human reference. |
| **Relevance** | 1–5 | Human-Reviewed | **1**: Off-topic filler or bloat. **3**: Mostly focused with some tangential text. **5**: Tightly focused on essential lecture concepts. |
| **Completeness** | 1–5 | Human-Reviewed | **1**: Misses most core concepts. **3**: Covers primary ideas but omits secondary points. **5**: Covers all human-verified core concepts and key terms. |
| **Readability** | 1–5 | Human-Reviewed | **1**: Confusing or mismatched to difficulty tier. **3**: Readable but uneven. **5**: Clear, well-paced, and well-calibrated to selected difficulty. |
| **Hallucination Rate** | 0–100% | Manual Claim Audit | Reviewer counts total factual claims in `source_explanation`, `key_terms`, `flashcards`, and `five_line_summary` (`N`) and flags claims unsupported by the source notes (`U`). `Hallucination Rate = (U / N) * 100`. |
