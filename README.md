# ProveYours

ProveYours is an evidence-based technical interview preparation and skill-auditing platform that extracts structured factual claims from a candidate's resume PDF, verifies them against public GitHub repositories using an LLM judge constrained by deterministic code validators for the provided username, conducts a targeted multi-turn mock interview focused on unverified gaps and concrete repository artifacts, and produces a grounded scorecard combining the audit and interview transcript.

---

## Live Demo & Video

- **Frontend App (Vercel)**: `<ADD_VERCEL_URL_HERE>`
- **Backend API (Render)**: `<ADD_RENDER_URL_HERE>`
- **Demo Video**: `<ADD_DEMO_VIDEO_URL_HERE>`

---

## What Existed Before (`v1-baseline`) vs. Hackathon Build

- **Before (`git tag v1-baseline` — SkillSync v1)**:
  - In-memory Python dictionaries (`users_db`, `chat_sessions`) with plain-text passwords and no persistence across restarts.
  - Raw PDF upload (`pypdf`) feeding an unstructured prompt (`google-generativeai` / `gemini-2.5-flash`) to generate a free-text blueprint.
  - Stateful in-memory chat session and markdown-fence-stripped JSON report parsing.
- **Built During the ForgeHacks December 2026 Hackathon**:
  1. **Database & Security Foundation (`db/schema.sql`, `backend/auth.py`, `backend/db.py`)**: 7-table Postgres schema in Supabase with Row Level Security (RLS) enabled on all 7 tables, Argon2id password hashing, 24-hour HS256 JWT bearer authentication (`backend/auth.py`), and cross-user session ownership enforcement.
  2. **Deterministic GitHub Evidence Collector (`backend/github_collector.py`)**: Public GitHub REST API client fetching up to 8 non-fork repositories (`E1`–`E8`), language byte counts, ~2,000-character README excerpts, last 20 user commits, and file-tree/manifest signals, cached for 24 hours in Supabase.
  3. **Structured Claim Extraction & Code-Validated Audit (`backend/ai.py`, `backend/auditor.py`)**: `google-genai` SDK pipeline extracting up to 15 claims (verified against verbatim resume snippets), auditing claims strictly against `E1`–`E8` with deterministic validators, and generating a 6-question interview plan.
  4. **Stateless Interviewer & Grounded Scorecard (`backend/main.py`, `backend/ai.py`)**: Stateless turn persistence in `turns` (capped at 12 turns per session in `backend/main.py`), adaptive follow-ups citing real repository/file names, and Pydantic-validated reports grounded in stored turns and audit verdicts (`claims_summary`).
  5. **Frontend & Evaluation (`frontend/src/App.js`, `eval/`)**: Rebranded UI with bearer token auth, GitHub verification form, expandable Claims-vs-Evidence table, resume-only fallback (`unverified`), scorecard `claims_summary`, unit tests (`backend/tests/test_foundation.py`), and synthetic evaluation (`eval/run_eval.py`).

---

## Architecture

```mermaid
flowchart TD
    UI["React Frontend (frontend/src/App.js)"] -->|PDF + GitHub Username + Bearer JWT| API["FastAPI Backend (backend/main.py)"]
    API --> AUTH["JWT & Argon2 Auth (backend/auth.py)"]
    API --> PIPE["Sequential Auditor Pipeline (backend/auditor.py)"]

    PIPE -->|1. Extract <=15 claims + snippet check| LLM1["google-genai Model (backend/ai.py)"]
    PIPE -->|2. Fetch <=8 public repos, 24h cache| GH["GitHub REST Collector (backend/github_collector.py)"]
    PIPE -->|3. Audit claims vs E1..E8 + code validator| LLM2["google-genai Audit + Validator (backend/ai.py)"]
    PIPE -->|4. Build 6-question interview plan| LLM3["google-genai Planner (backend/ai.py)"]

    PIPE --> DB[("Supabase Postgres with RLS: users, claims, evidence, audits")]
    UI -->|5. Interview turns| CHAT["Stateless /api/chat (backend/main.py)"]
    CHAT -->|Rebuild history + plan| LLM4["google-genai Interviewer"]
    CHAT --> DB2[("Supabase Postgres: interview_sessions, turns")]
    UI -->|6. End & Analyze session_id| REP["/api/analyze_interview (backend/main.py)"]
    REP -->|Stored turns + audit| LLM5["google-genai Report + Pydantic"]
    REP --> DB3[("Supabase Postgres: reports")]
```

**Why code handles the deterministic parts and the model handles judgement**:
Deterministic Python code handles PDF size/page enforcement (`backend/main.py`), GitHub REST API collection and 24-hour caching (`backend/github_collector.py`), verbatim `source_snippet` substring validation (`backend/ai.py`), evidence-ID existence checks (`E1`–`E8`), employer-scoping enforcement, and metric classification (`backend/ai.py`). The LLM is reserved strictly for semantic judgement tasks: decomposing unstructured resume text into claims, assessing whether repository contents support a claim, adapting follow-up questions in conversation, and synthesizing grounded interview feedback.

---

## How Verdicts Work

Every extracted claim is assigned one of five verdicts by `audit_claims_against_evidence` (`backend/ai.py`):
- **`supported`**: Direct, conclusive evidence exists in the collected public GitHub repositories (e.g., repository name, primary language bytes, manifests, or README).
- **`partial`**: Related code or topics appear in public repositories, but do not verify the entire claim (e.g., claim mentions C++ and Python, while repository language bytes show C++ only).
- **`not_found`**: No matching public evidence appears in the collected repositories.
- **`contradicted`**: Collected public evidence directly conflicts with the claim.
- **`unverifiable`**: Cannot be verified from public GitHub data (e.g., numerical runtime/test-coverage metrics, private code, or employer-scoped work where no cited repository names that employer).

> **Core Auditing Rule**: Absence of public GitHub evidence is **not** proof that a claim is false. Unmatched claims are marked `not_found` (or `unverifiable` for employer/metric claims), never `contradicted`, and when GitHub is skipped or unavailable, every claim is labeled `unverified`.

---

## Evaluation

Evaluation was run via `eval/run_eval.py` against the public GitHub profile `Akshat-Pratap` (`8` repositories `E1`–`E8`). **All three test resumes are synthetic resumes written by the same AI assistant that built the system**, making this a small, controlled benchmark (`22` total claims across `3` resumes) rather than an independent real-world user study.

All counts below come directly from `eval/results.json` (`2026-12-27T04:33:49.332786+00:00`) and are listed row-by-row for manual inspection in `eval/verdicts_table.md`:

| Metric | Measured Result | Source |
|---|---|---|
| Total claims evaluated | `22` (`7` honest, `6` planted_false, `9` unverifiable) | `eval/results.json` |
| Cited evidence IDs that exist | `100%` (`9/9`) | `eval/results.json` |
| Schema-valid LLM calls (`FinishReason.STOP`) | `100%` (`9/9`) | `eval/results.json` |
| Honest claims marked `supported` or `partial` | `100%` (`7/7`: `6` supported, `1` partial) | `eval/results.json`, `eval/verdicts_table.md` |
| Planted false claims caught (`not_found` / `contradicted`) | `100%` (`4/4` `not_found`, `0` wrongly `supported`) | `eval/results.json`, `eval/verdicts_table.md` |
| Unverifiable claims marked `unverifiable` | `100%` (`9/9`) | `eval/results.json`, `eval/verdicts_table.md` |
| Audit questions citing a real repo or file | `83.3%` (`15/18`) | `eval/results.json` |

- **Honest Failure & Fix (`eval/report.md`)**: On an earlier evaluation run (`2026-12-27T03:58:40Z`), a nested Stripe bullet (*"Built internal payment webhook reconciliation pipelines for enterprise merchants"*) was extracted without its parent `"Stripe"` employer context and misclassified as `partial` against `Finova` (`9/10` on the unverifiable suite). Updating `extract_resume_claims` (`backend/ai.py`) to preserve employer/organisation names in `claim_text` and adding a deterministic employer-scoping check in `audit_claims_against_evidence` (`backend/ai.py`) corrected the verdict to `unverifiable` (`9/9` in `eval/results.json`).

---

## Cost & Token Usage

Token pricing is configured in `backend/pricing.json` (`gemini-4-hydrogen` at **`$1.50` per 1M input tokens** and **`$7.50` per 1M output tokens**; unconfigured models return `"unknown"`, never `0`). Output tokens are recorded as `total_token_count - prompt_token_count`, so **thinking tokens are included in output tokens**.

Measured usage from `eval/results.json` (`gemini-4-hydrogen`):
- **Average per audit** (`extraction` + `audit` + `plan` across all 3 suites): **`9,896` tokens** (`6,373` input / `3,523` output) = **`$0.035982 USD`**.
- **Measured full session** (`honest` suite: `1` audit + `6`-turn interview + `1` final report): **`21,758` tokens** (`14,940` input / `6,818` output) = **`$0.073546 USD`**:
  - Audit stage (`3` calls): `6,469` input / `3,800` output = `$0.038204` (`eval/results.json`)
  - 6-turn interview (`6` calls): `5,498` input / `849` output = `$0.014615` (`eval/results.json`)
  - Final report (`1` call): `2,973` input / `2,169` output = `$0.020727` (`eval/results.json`)

---

## Known Limitations

- **Public GitHub repositories only**: Private repositories, internal company codebases, and non-GitHub hosts are inaccessible (`backend/github_collector.py`).
- **Self-attested GitHub ownership**: The `"This is my own GitHub account"` checkbox (`frontend/src/App.js`) is self-attested and not verified via GitHub OAuth.
- **PDF constraints**: Rejects non-PDF files, files over `5` MB (`MAX_PDF_SIZE_BYTES`), PDFs over `15` pages (`MAX_PDF_PAGES`), and scanned/image-only PDFs with fewer than `50` extracted characters (`backend/main.py`).
- **Session & rate caps**: Interviews are capped at `12` user/model turn pairs per session (`MAX_TURNS_PER_SESSION = 12` in `backend/main.py`), and the per-user daily cap (`DAILY_REQUEST_CAP = 100` in `backend/main.py`) is stored in memory, so it resets on server restart.
- **Free-tier hosting**: Render free-tier web services spin down after inactivity, causing cold-start latency on the first request.
- **Employer and metric claims**: Work experience at companies not named in public repositories and runtime/coverage metrics remain `unverifiable` (`backend/ai.py`).

---

## Privacy & Data Handling

- **Stored in Supabase Postgres (`db/schema.sql`)**: User account fields (`users`: `name`, `email`, `phone`, `college`, `job_preference`, Argon2id `password_hash`, `blueprint`), extracted claims (`claims`), GitHub evidence summaries/URLs (`evidence`), audit metadata and 24-hour GitHub cache (`audits`), interview sessions (`interview_sessions`), conversation messages (`turns`), and structured scorecards (`reports`). All `7` tables have Row Level Security (RLS) enabled with no public policies.
- **Not stored**: Raw uploaded PDF files are parsed in memory (`io.BytesIO` in `backend/main.py`) and never saved to disk or object storage. Contact details (email, phone, physical address, social links) are excluded from extracted claims (`backend/ai.py`).

---

## AI Usage Disclosure

- **Models used inside the product**: Google Gemini via the `google-genai` SDK (`backend/ai.py`), configured for `gemini-4-hydrogen` (with low `thinking_budget`: `128` for chat, `256` for extraction, `384` for audit/plan, `512` for reports) and fallback to `gemini-3.5-flash-lite`.
- **AI tools used to build the project**: Built by Akshat Pratap using:
  - **Chat assistant (Claude)**: Helped with high-level architecture planning, prompt engineering, and writing audit/validation logic.
  - **Coding Agent (Cline)**: Used Gemini models to write, test, execute, and verify code implementations, unit tests, and Playwright browser walkthroughs across the monorepo. for architecture, code implementation, Playwright browser verification, and synthetic evaluation generation (`eval/`).

---

## Setup, Environment Variables & Deployment

### Environment Variables (`.env.example`)
- `SUPABASE_URL`: Supabase project URL
- `SUPABASE_SERVICE_KEY`: Supabase `service_role` secret key (backend only)
- `JWT_SECRET`: Secret key for signing HS256 JWT tokens (`24`-hour expiry in `backend/auth.py`)
- `GEMINI_API_KEY`: Google AI Studio API key
- `MODEL_NAME`: Primary Gemini model name (e.g., `gemini-4-hydrogen`)
- `ALLOWED_ORIGINS`: Comma-separated list of allowed frontend CORS origins
- `GITHUB_TOKEN`: Read-only GitHub Personal Access Token for public API quota
- `REACT_APP_API_URL` *(frontend only)*: Base URL of the deployed backend API

### Local Setup
1. Apply `db/schema.sql` in the Supabase SQL Editor.
2. Backend (from repo root):
   ```bash
   python -m venv .venv
   # Activate .venv, then:
   pip install -r backend/requirements.txt
   # Populate backend/.env from .env.example, then run:
   uvicorn backend.main:app --reload --port 8000
   `
   *(Note: Running uvicorn main:app directly from inside ackend/ fails with ModuleNotFoundError: No module named 'backend' because package imports assume execution from the repo root).*``
3. Run unit tests (`4` tests in `backend/tests/test_foundation.py`):
   ```bash
   python -m pytest -v backend/tests/test_foundation.py
   ```
4. Frontend (`frontend/`):
   ```bash
   cd frontend
   npm install
   npm start
   ```

### Deployment (`docs/deployment.md`)
- **Render (Backend Web Service)**: Root Directory `backend`, Build Command `pip install -r requirements.txt`, Start Command `uvicorn main:app --host 0.0.0.0 --port $PORT`, with all `7` backend environment variables configured.
- **Vercel (Frontend)**: Root Directory `frontend`, Build Command `npm run build`, Output Directory `build`, with `REACT_APP_API_URL` set to the Render backend URL.

---

## License

Licensed under the MIT License — see [`LICENSE`](./LICENSE).

