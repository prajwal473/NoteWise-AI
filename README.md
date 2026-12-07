# NoteWise AI

**Problem Statement:** P01 – Lecture-Notes Simplifier (Prompt Engineering College Mini-Project)

NoteWise AI is a full-stack AI learning assistant that transforms dense college lecture notes (pasted text, `.txt`, or `.pdf`) into structured, source-faithful study material—while making Prompt Engineering strategies and evaluation benchmarks transparent and measurable.

---

## 1. Features & Capabilities

- **Multi-Format Lecture Ingestion**: Paste raw notes or upload `.pdf` (via `pypdf`) and `.txt` files with automatic text normalization, size/type checks, scanned/encrypted PDF rejection, truncation warnings, and insufficient-source detection.
- **Difficulty-Calibrated Study Packs**: Generate **Simplified Notes** (separating source-grounded explanations from illustrative examples while preserving technical terms), **Key Terms**, **Interactive Flashcards**, and an **Exact Five-Line Summary** tailored to **Beginner**, **Intermediate**, or **Advanced** levels.
- **Study Workspace Productivity**: Copy-to-clipboard buttons, `.md`/`.txt` study-pack exports, `.csv`/`.json` flashcard exports, individual section regeneration (`POST /api/study/regenerate-section`), and browser `localStorage` session history.
- **Prompt Engineering Lab**: Inspect and run all five strategies (**Basic**, **Role**, **Few-Shot**, **Structured Output**, **CLEAR Framework**) and run side-by-side **Basic vs. CLEAR** comparisons on identical inputs.
- **3-Subject Evaluation Dashboard**: Run reproducible Basic vs. CLEAR benchmarks across **Computer Science (Operating Systems)**, **Biological Sciences (Molecular Genetics)**, and **Economics (Macroeconomics)** with automated structural/readability checks and a **Human Rubric & Manual Hallucination Audit** workflow.
- **Optional Practice Quiz Mode**: Generate multiple-choice questions from source notes, submit answers, and view scores with explanations grounded strictly in the original notes.

---

## 2. Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons, Vitest + React Testing Library
- **Backend**: Python 3.14, FastAPI, Pydantic v2, `pydantic-settings`, `pypdf`, Uvicorn, `pytest`
- **AI Integration**: Google Gemini API via the official `google-genai` Python SDK

---

## 3. Architecture Overview

```text
+-----------------------------------------------------------------------+
|          React + Vite + TypeScript + Tailwind CSS (Frontend)          |
|  Dashboard | Notes Input | Study Workspace | Prompt Lab | Evaluation  |
+-----------------------------------+-----------------------------------+
                                    | REST (JSON + Multipart Upload)
                                    v
+-----------------------------------------------------------------------+
|                    FastAPI Backend (Python + Pydantic)                |
|  Ingestion (PyPDF) -> Prompt Engine (5 Strategies + CLEAR) -> Gemini  |
|  Study Generator & Section Regen -> 3-Subject Evaluator & Quiz Mode   |
+-----------------------------------+-----------------------------------+
                                    | HTTPS (GEMINI_API_KEY via .env)
                                    v
                     +-----------------------------+
                     |      Google Gemini API      |
                     +-----------------------------+
```

- Detailed architecture & milestones: [docs/architecture_and_milestones.md](docs/architecture_and_milestones.md)
- Prompt engineering design report: [docs/prompt_engineering_report.md](docs/prompt_engineering_report.md)
- Evaluation rubric & methodology: [docs/evaluation_rubric.md](docs/evaluation_rubric.md)

---

## 4. Installation Instructions (Windows)

### Prerequisites
- **Python 3.11+** (verified on Python `3.14.5`)
- **Node.js 20+** and **npm** (verified on Node `v24.16.0`, npm `11.13.0`)
- A **Google Gemini API Key** (from Google AI Studio) for live AI generation

### Backend Setup (PowerShell)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

### Frontend Setup (PowerShell)

```powershell
cd frontend
npm install
copy .env.example .env
```

---

## 5. Gemini API Configuration

1. Open `backend/.env` (created from `backend/.env.example`) and set your key:

   ```env
   GEMINI_API_KEY=your_real_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
   ```

2. Never hardcode API keys in source files and never commit `.env` files (ignored via `.gitignore`).
3. The frontend (`frontend/.env`) only stores `VITE_API_BASE_URL=http://localhost:8000` and never holds AI credentials.

---

## 6. Running the Application

Start both servers in separate PowerShell terminals from the project root:

- **Backend (FastAPI on port `8000`)**:

  ```powershell
  backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000
  ```

- **Frontend (Vite on port `5173`)**:

  ```powershell
  npm --prefix frontend run dev
  ```

Open `http://localhost:5173` in your browser. Interactive Swagger API docs are available at `http://localhost:8000/docs`.

---

## 7. Testing Instructions

All automated tests run offline with mocked Gemini responses (`AIModelClient` dependency injection / mocked `fetch`):

- **Backend Tests (`pytest`)**:

  ```powershell
  backend\.venv\Scripts\python.exe -m pytest backend\tests -c backend\pytest.ini -v
  ```

- **Evaluation-Specific Tests**:

  ```powershell
  backend\.venv\Scripts\python.exe -m pytest backend\tests\test_evaluator.py backend\tests\test_evaluation_api.py -c backend\pytest.ini -v
  ```

- **Frontend Tests (`vitest`) & Production Build (`tsc -b && vite build`)**:

  ```powershell
  npm --prefix frontend test
  npm --prefix frontend run build
  ```

---

## 8. API Endpoint Documentation

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend status and `gemini_configured` flag. |
| `POST` | `/api/ingest/extract` | Extract & normalize text from uploaded `.pdf`/`.txt` or pasted text; flags insufficient input. |
| `POST` | `/api/study/generate` | Generate simplified notes, key terms, flashcards, and exact 5-line summary (`beginner`/`intermediate`/`advanced`). |
| `POST` | `/api/study/regenerate-section` | Regenerate one section (`simplified_notes`, `key_terms`, `flashcards`, or `five_line_summary`). |
| `GET` | `/api/prompts/strategies` | Return metadata, CLEAR breakdown, and templates for all 5 prompt strategies. |
| `POST` | `/api/prompts/compare` | Run Basic vs. CLEAR side-by-side on identical notes and difficulty. |
| `POST` | `/api/prompts/run` | Execute any single prompt strategy (`basic`, `role`, `few_shot`, `structured`, `clear`) with structural checks. |
| `GET` | `/api/evaluation/subjects` | Return the 3 subject datasets, human-verified references, and rubric definitions. |
| `GET` | `/api/evaluation/runs` | List saved reproducible evaluation runs. |
| `POST` | `/api/evaluation/run` | Run Basic vs. CLEAR across 1–3 subjects and compute automated checks. |
| `POST` | `/api/evaluation/runs/{run_id}/review` | Submit human rubric scores (`1–5`) and manual hallucination claim audit counts. |
| `POST` | `/api/quiz/generate` | *(Optional)* Generate source-grounded multiple-choice questions. |
| `POST` | `/api/quiz/grade` | *(Optional)* Grade quiz answers and return per-question grounded explanations. |

---

## 9. Evaluation Methodology

NoteWise AI strictly separates **automated programmatic checks** from **human-reviewed quality judgments**:

- **Automated Programmatic Checks**:
  - `structured_valid` (valid JSON matching `StudyPackOutput`)
  - `five_line_compliant` (exact 5 non-empty lines)
  - `examples_separated` (`source_explanation` distinct from `illustrative_example`)
  - `reference_term_coverage_pct` (lexical presence of human-verified reference key terms)
  - `flesch_reading_ease` & `flesch_kincaid_grade`
- **Human-Reviewed Rubric & Manual Hallucination Audit**:
  - Human reviewers compare Basic and CLEAR outputs against the human-verified reference material in `backend/data/evaluation_subjects.json` and assign `1–5` scores for **Accuracy**, **Relevance**, **Completeness**, and **Readability**, plus claim-level **Hallucination Rate** (`unsupported_claims / total_claims_audited * 100`).
  - Unaudited runs remain explicitly marked as `pending_human_review` and are never filled with AI self-scores.

---

## 10. Limitations & Responsible AI Considerations

- **No OCR for Scanned PDFs**: Image-only or encrypted PDFs are rejected cleanly because `pypdf` extracts selectable text only.
- **Source-Bounded Generation**: Prompts instruct Gemini not to invent external facts, and the UI separates `Source-Grounded` explanations from `Illustrative Example` callouts; however, LLM outputs can still contain subtle phrasing drift and should be verified against original course materials.
- **Browser-Local Session History**: Study packs are saved in browser `localStorage` (no database/auth), so clearing site data removes saved packs unless exported as `.md`, `.txt`, `.csv`, or `.json`.
- **Automated Coverage Proxy**: Lexical term coverage checks surface-form matches rather than semantic correctness, so final accuracy and hallucination conclusions rely on human rubric review.
