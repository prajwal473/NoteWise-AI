# NoteWise AI — Revised Architecture & Milestone Plan

**Problem Statement:** P01 – Lecture-Notes Simplifier  
**Subject:** Prompt Engineering (3-Member College Mini-Project)  
**Design Principle:** Modular, clean, and right-sized for a 3-person student team—prioritizing prompt engineering rigor, source fidelity, and reliable evaluation over unnecessary infrastructure complexity.

---

## 1. Revised System Architecture

```text
+-------------------------------------------------------------------------+
|               React + Vite + Tailwind CSS (Responsive SPA)              |
|  Dashboard | Notes Input | Study Workspace | Prompt Lab | Evaluation    |
|  (Copy, MD/CSV/JSON Export, Single-Section Regen, Error & Load States)  |
+------------------------------------+------------------------------------+
                                     | REST / JSON + Multipart Upload
                                     v
+-------------------------------------------------------------------------+
|                     FastAPI Backend (Python + Pydantic)                 |
|                                                                         |
|  [1] Ingestion Layer (Milestone 1)                                      |
|      - PyPDF text extraction + TXT/Paste normalization                  |
|      - File validation & insufficient-source detection                  |
|                                                                         |
|  [2] Prompt Engineering Engine (Milestone 2)                            |
|      - 5 explicit strategies: Basic, Role, Few-Shot, Structured, CLEAR  |
|      - Identical-input Basic vs. Optimized comparison                   |
|                                                                         |
|  [3] Study Generator & Source-Fidelity Layer (Milestone 3)              |
|      - Difficulty calibration (Beginner / Intermediate / Advanced)        |
|      - Strict Pydantic schemas (exact 5-line summary)                   |
|      - Separates source-grounded explanation vs. illustrative examples  |
|      - Individual section regeneration endpoint                         |
|                                                                         |
|  [4] Human-Verified Evaluation Suite (Milestone 3 & 6)                  |
|      - 3 subject test cases with human-verified reference answers       |
|      - Objective structural/readability checks + manual rubric/audit    |
|                                                                         |
|  [5] Optional Quiz Mode (Milestone 6 — after mandatory P01 complete)    |
+------------------------------------+------------------------------------+
                                     | HTTPS (GEMINI_API_KEY via .env)
                                     v
                       +---------------------------+
                       |     Google Gemini API     |
                       +---------------------------+
```

### Simplicity & Modularity Choices
- **No external database**: Evaluation datasets, human-verified reference answers, and audit templates live as versioned JSON/Markdown under `backend/data/`. User study history lives in browser `localStorage` with `.md`, `.csv`, and `.json` downloads.
- **No unverified AI grading**: Objective code-computed metrics (JSON validity, exact 5-line compliance, Flesch-Kincaid readability, term presence) are strictly separated from human-scored rubric metrics (Accuracy, Relevance, Completeness, Manual Hallucination Audit).

---

## 2. Source Fidelity & Anti-Hallucination Design

1. **No Invented Facts**: Optimized prompts restrict claims strictly to the supplied lecture notes.
2. **Terminology Preservation**: Key technical terms from the source text are preserved verbatim in Simplified Notes and Key Terms.
3. **Source vs. Example Separation**: Every concept block outputs separate `source_explanation` (strictly derived from notes) and `illustrative_example` (clearly labeled in the UI as an illustrative aid, or omitted if not helpful).
4. **Insufficient Source Handling**:
   - Ingestion flags inputs below minimum length/information density (`is_sufficient: false`, `insufficient_reason`).
   - Generation returns explicit `insufficient_source` warnings/gaps instead of padding with outside knowledge.

---

## 3. Revised API Endpoint Plan

- `GET /api/health` *(Milestone 1)* — Service status & configuration check.
- `POST /api/ingest/extract` *(Milestone 1)* — Extract & validate text from PDF (`pypdf`), `.txt`, or pasted notes; returns sufficiency status and warnings.
- `POST /api/study/generate` *(Milestone 3)* — Generate full study pack (5-line summary, simplified notes, key terms, flashcards) using selected difficulty and prompt strategy.
- `POST /api/study/regenerate-section` *(Milestone 3)* — Regenerate a single section (`five_line_summary`, `simplified_notes`, `key_terms`, or `flashcards`) independently.
- `GET /api/prompts/strategies` *(Milestone 2)* — Inspect all 5 prompt strategies and CLEAR framework metadata.
- `POST /api/prompts/compare` *(Milestone 2)* — Run Basic vs. Optimized (CLEAR) on identical notes & difficulty.
- `GET /api/evaluation/subjects` *(Milestone 3)* — Retrieve 3 subjects + human-verified reference answers.
- `POST /api/evaluation/run-objective` *(Milestone 3)* — Run identical-input Basic vs. Optimized generation + objective structural/readability checks (never labeled as accuracy scores).
- `POST /api/evaluation/audit` *(Milestone 3)* — Save human rubric scores & manual hallucination audit results.
- `POST /api/quiz/generate` & `POST /api/quiz/grade` *(Optional Milestone 6)* — Quiz Mode from flashcards.

---

## 4. Revised Development Milestones (One Milestone at a Time)

| Milestone | Scope | Mandatory / Optional | Verification |
| :--- | :--- | :--- | :--- |
| **M1: Foundation & Document Ingestion** | `.env.example`, `.gitignore`, FastAPI skeleton, `pypdf` & TXT/paste extraction, error handling, insufficient-source detection | **Mandatory** | `pytest` unit & API tests for ingestion & health |
| **M2: Gemini Client & Prompt Engine** | `gemini_client.py`, strict Pydantic schemas (exact 5-line summary), all 5 strategies (Basic, Role, Few-Shot, Structured, CLEAR), identical-input comparison | **Mandatory** | `pytest` schema, prompt-builder & mocked API error tests |
| **M3: Study Generator & Evaluation Core** | Full & single-section regeneration, source-vs-example separation, 3-subject dataset + human-verified reference answers + audit/rubric backend | **Mandatory** | `pytest` study generation, section regen & evaluator tests |
| **M4: Frontend Core & Study Workspace** | Responsive SaaS UI: Dashboard, Notes Input, Generated Notes (5-Line Summary, Simplified Notes, Key Terms, Interactive Flashcards), copy-to-clipboard, MD/CSV/JSON downloads, single-section regen, loading & error states | **Mandatory** | `npm run build` + UI integration verification |
| **M5: Prompt Engineering Lab & Evaluation UI** | Visible Lab for Basic, Role, Few-Shot, Structured, CLEAR + Basic-vs-Optimized comparison; Evaluation page with human rubric & hallucination audit workflow | **Mandatory** | `npm run build` + end-to-end Lab & Evaluation checks |
| **M6: Evaluation Execution, Docs & Optional Quiz** | Complete 3-subject human-verified evaluation & `docs/prompt_engineering_report.md`; **only after all mandatory P01 items pass**, add optional Quiz Mode | **Mandatory Docs/QA + Optional Quiz** | Full `pytest`, `npm run build`, E2E walkthrough |

---

## 5. Three-Member Team Split

- **Member 1 (Backend & Ingestion Lead)**: Milestone 1 ingestion & validation, Gemini API error resilience, single-section regeneration endpoint, `pytest` suite, optional Quiz backend.
- **Member 2 (Prompt Engineering & Evaluation Lead)**: 5 prompt strategies + CLEAR design, Pydantic source-fidelity schemas, 3-subject human-verified reference answers, manual hallucination audit rubric, `docs/prompt_engineering_report.md`.
- **Member 3 (Frontend & UX Lead)**: Responsive SaaS layout, Notes Input, Study Workspace (copy, downloads, section regen, interactive flashcards), Prompt Lab UI, Evaluation Rubric UI, optional Quiz UI.
