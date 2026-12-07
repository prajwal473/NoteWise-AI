# NoteWise AI

**Problem Statement:** P01 – Lecture-Notes Simplifier (Prompt Engineering Mini-Project)

NoteWise AI is a modular learning assistant that transforms complex lecture notes into structured, source-faithful study material while making Prompt Engineering techniques (Basic, Role, Few-Shot, Structured Output, CLEAR Framework, and Basic vs. Optimized comparisons) transparent and measurable.

See [docs/architecture_and_milestones.md](docs/architecture_and_milestones.md) for the full architecture and milestone plan.

## Milestone 1 Setup (Backend & Document Ingestion)

1. Create a virtual environment and install dependencies:

   ```bash
   cd backend
   python -m venv .venv
   # Windows PowerShell:
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Configure environment variables (never hardcode or commit API keys):

   ```bash
   cp .env.example .env
   ```

3. Run the Milestone 1 server:

   ```bash
   uvicorn app.main:app --reload
   ```

4. Run Milestone 1 tests:

   ```bash
   pytest -v
   ```
