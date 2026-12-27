# Architectural Decisions & Incident Log

- 2026-12-26: Created branch feat/foundation for ProveYours baseline hardening; preserving tag v1-baseline untouched.
- 2026-12-26: Created db/schema.sql defining users, claims, evidence, audits, interview_sessions, turns, reports with UUID PKs, timestamps, FKs, indexes, and RLS enabled.
- 2026-12-26: Implemented Argon2id password hashing and PyJWT token generation with 24-hour expiry in backend/auth.py.
- 2026-12-26: Created backend/db.py Supabase service-role client persisting users, sessions, turns, and reports with RLS.
- 2026-12-26: Secured /api/update_profile, /api/upload_resume, /api/chat, /api/analyze_interview with Bearer JWT tokens.
- 2026-12-26: Handled duplicate email with clear 400 error and invalid login with generic 401 error.
- 2026-12-26: Migrated from google-generativeai to google-genai SDK using gemini-4-hydrogen with fallback to gemini-2.5-flash and low thinking budget (1024 tokens).
- 2026-12-26: Hardened resume upload: 5 MB limit, 15-page limit, pypdf safe text extraction, never storing raw file, returning 400 on scanned/empty PDFs; blueprint temporarily stored on users table until future structured claims step.
- 2026-12-26: Made interview chat stateless by storing turns in turns table and reconstructing conversation history on each request; enforced 12 turn session cap and output token cap.
- 2026-12-26: Standardized report generation using google-genai structured JSON output validated via Pydantic InterviewReportSchema with 1 automatic retry.
- 2026-12-26: Offloaded blocking SDK, PDF, and database calls from async event loop using run_in_threadpool.
- 2026-12-26: Added ALLOWED_ORIGINS CORS configuration, /api/health endpoint, daily request rate cap (100 req/user), sanitized error responses, and pinned backend/requirements.txt.
- 2026-12-26: Grounded interview report generation strictly in stored database turns: client passes only session_id, and server builds transcript from turns table.
- 2026-12-26: Refined prompt so unaddressed interviewer questions are penalised as gaps, and topics not mentioned by candidate are never credited.
- 2026-12-26: Corrected token accounting across all calls: input_tokens = prompt_tokens, output_tokens = total_tokens - prompt_tokens (including thinking tokens).
- 2026-12-26: Resolved truncation in chat calls by increasing max_output_tokens to 1000 and setting low thinking_budget (128 tokens), ensuring models terminate with FinishReason.STOP and full sentences.
- 2026-12-26: Enforced multi-tenant isolation on sessions: requesting chat or reports across foreign session IDs validates ownership against authenticated token sub and returns 404.
- 2026-12-26: Updated frontend/src/App.js to persist signed JWT in localStorage, pass Bearer header on protected API calls, reset session on logout or 401 response, pass active session_id on /api/chat and /api/analyze_interview, and rebranded visible app titles to ProveYours.
- 2026-12-26: Executed full Playwright end-to-end browser walkthrough: verified user registration, token storage, PDF resume upload, multi-turn interview with clarification prompt for vague answers, report generation grounded in database turns, and detailed analytics rendering with 0 network failures.
- 2026-12-26: Created unit test suite in backend/tests/test_foundation.py verifying password hashing, token validation, report schema validation with mocked LLM, and protected route authorization.
- 2026-12-26: Authored deployment guides for Render (backend) and Vercel (frontend) in docs/deployment.md.
- 2026-12-26: Fixed frontend error handling so user is only signed out on HTTP 401; 404, 429, and 500 errors now render clear in-app error messages while keeping user signed in.
- 2026-12-26: Upgraded fallback logic: logged explicit WARNING whenever fallback model is invoked, persisted model_used in database report rows and chat records, and surfaced model_used in the report response.
- 2026-12-26: Created backend/github_collector.py implementing deterministic GitHub evidence collection capped at 8 non-fork repos with short stable IDs (E1, E2, ...).
- 2026-12-26: Added 24-hour database caching for GitHub evidence in the audits table and linking in the evidence table.
- 2026-12-26: Handled non-existent users, users with 0 public repos, API errors, and rate limit errors with informative reset times.
- 2026-12-26: Implemented extract_resume_claims in backend/ai.py extracting up to 15 structured claims (skills, projects, achievements, metrics, experiences) validated against verbatim resume snippets and excluding contact details.
- 2026-12-26: Added code validation to verify that every source_snippet exists in the resume text, dropping or repairing invalid snippets and storing structured claims in the claims table.
- 2026-12-26: Implemented audit_claims_against_evidence in backend/ai.py auditing claims strictly against public GitHub evidence with 5 distinct verdicts (supported, partial, not_found, contradicted, unverifiable).
- 2026-12-26: Added code validator enforcing that supported/partial verdicts cite only existing evidence IDs, unevidenced claims demote to not_found, and numerical metrics/offline employment classify as unverifiable; validator retries once on error before marking unverifiable.
- 2026-12-26: Built sequential auditor pipeline in backend/auditor.py orchestrating claim extraction, 24h cached GitHub evidence collection, auditing, 6-question interview plan generation, and resume-only fallback labeling claims unverified.
- 2026-12-26: Updated /api/chat and /api/analyze_interview to use the stored 6-question interview plan (citing real repo/file names) and generate grounded scorecards with claims_summary.
- 2026-12-26: Added GET /api/audit/latest and updated format_user_response to return latest_audit for persistent frontend rendering.
- 2026-12-26: Added verification UI to Dashboard (GitHub username field, own-account checkbox, audit progress state, expandable Claims-vs-Evidence table with GitHub links, disclaimer note, and unverified resume-only fallback).
- 2026-12-26: Added Claims Audit & Interview Findings summary table to AnalyticsPage detailed scorecard view.
- 2026-12-26: Verified full Step E flow in headless Chromium Playwright against live backend/Supabase/Gemini with 0 failed requests and 0 console errors.
- 2026-12-27: Added eval/ evaluation suite (run_eval.py, verdicts_table.md, results.json, report.md) benchmarking 23 claims across honest, planted-false, and unverifiable resumes against Akshat-Pratap's GitHub repos.
- 2026-12-27: Raised generate_resume_blueprint max_output_tokens from 1000 to 1800 after eval caught v1 blueprint truncation at MAX_TOKENS.
- 2026-12-27: Added backend/pricing.json ($1.50/1M input, $7.50/1M output incl. thinking for gemini-4-hydrogen; null/unknown for unpriced models) and recomputed audit ($0.035982 avg) and full-session ($0.073546) costs.
- 2026-12-27: Preserved parent employer/organisation context in extract_resume_claims and enforced employer-scoped unverifiable validation in audit_claims_against_evidence (unverifiable suite improved from 9/10 to 9/9).
- 2026-12-27: Replaced apples-to-oranges v1 vs v2 repo citation percentage with qualitative comparison and added synthetic-resume disclosure in eval/report.md.
- 2026-12-27: Wrote root README.md documenting ProveYours pitch, v1-baseline delta, Mermaid architecture, verdict rules, traceable eval numbers, pricing/cost breakdown, limitations, privacy, AI disclosure, setup/deploy notes, and MIT license.




- 2026-12-26: Created backend/.env template and synchronized .env.example with SUPABASE_URL, SUPABASE_SERVICE_KEY, JWT_SECRET, GEMINI_API_KEY, MODEL_NAME, ALLOWED_ORIGINS, and GITHUB_TOKEN.
