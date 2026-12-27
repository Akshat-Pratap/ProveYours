# ProveYours Auditor Evaluation Report

**Account Evaluated**: `Akshat-Pratap` (8 public GitHub repositories collected via REST API)  
**Model**: `gemini-4-hydrogen` (`thinking_budget` low, structured JSON output with Pydantic validation)  
**Run Timestamp**: `2026-12-27T03:58:40Z`

---

## 1. Test Suites
Three synthetic resumes were evaluated against the live public GitHub evidence for `Akshat-Pratap`:
1. **Honest Resume (7 claims)**: Claims accurately describing `Finova`, `venture-insight`, `Akshat-Pratap.github.io`, `bootcamp-on-ai-by-nielit`, `LeetCode-Solutions`, `smart-ward`, and `ProveYours`.
2. **Planted False Resume (6 claims: 2 real anchors + 4 planted falsehoods)**: Planted false projects/technologies absent from `Akshat-Pratap`'s GitHub (`Solana-HFT` in Rust, `SwiftPulse` in Swift/SwiftUI, `KubeMesh-Operator` in Go, `Haskell-MiniC` in Haskell).
3. **Unverifiable Metrics & Employment Resume (10 claims)**: Employer claims (`Stripe`, `Acme Fintech`), team size (`6 engineers`), and operational/test metrics (`50,000 tx/day`, `99.95% uptime`, `94% test coverage`, `420ms -> 38ms` p99 latency, `$120k savings`, `15,000 MAU`).

Full per-claim output table for manual verification: [`eval/verdicts_table.md`](./verdicts_table.md).

---

## 2. Quantitative Results

| Metric | Measured Result | Target / Notes |
|---|---|---|
| **Cited Evidence IDs That Exist** | **100%** (`10/10`) | Zero hallucinated evidence IDs (`E1`–`E8` only) |
| **Schema-Valid Rate** | **100%** (`9/9` LLM calls) | All extraction, audit, and plan calls returned `FinishReason.STOP` and passed Pydantic validation on attempt 1 |
| **Honest Claims (`supported` or `partial`)** | **100%** (`7/7`) | `6` `supported`, `1` `partial` (`LeetCode-Solutions` language bytes listed C++ only, not Python) |
| **Planted False Claims Caught (`not_found` / `contradicted`)** | **100%** (`4/4`) | All 4 planted claims marked `not_found`; **0** wrongly marked `supported` or `partial` |
| **Unverifiable Claims Marked `unverifiable`** | **90%** (`9/10`) | See Failure Analysis below for the 1 missed claim (`C3`) |
| **Avg Tokens per Full Audit** | **10,193 tokens** (`6,268` input / `3,925` output incl. thinking) | Honest: `10,377`, Planted False: `9,352`, Unverifiable: `10,851` |
| **Estimated Cost per Audit** | **$0.00** (Free Tier) / **~$0.00165 USD** (Flash-tier ref) | Calculated at `$0.075 / 1M` input and `$0.30 / 1M` output |
| **Questions Citing Real Repo or File (v2 vs v1)** | **v2: 88.9%** (`16/18`) vs **v1: 66.7%** (`4/6` when resume names repos) | v1 also blindly trusted unverified claims as *"Proven experience"* and had no file-tree awareness |

---

## 3. Honest Failure & Observation Analysis

1. **Over-attribution on Internal Stripe Claim (`unverifiable` suite, `C3` — 9/10)**:
   - **What happened**: The claim *"Built internal payment webhook reconciliation pipelines for enterprise merchants"* (extracted as a `project` claim from the Stripe bullet) was marked **`partial`** citing **`E6` (`Finova`)**, instead of `unverifiable`.
   - **Why**: Claim extraction decoupled the sub-bullet from its parent employer (`Stripe`), and the auditor matched the word *"reconciliation"* against `Finova` (`AI-Powered Finance Controller & Reconciliation Platform`).
   - **Takeaway**: Preserving parent context (e.g., `"At Stripe: Built internal payment webhook..."`) during claim extraction would prevent cross-attributing proprietary employer bullets to public personal projects.
2. **v1 Prompt Truncation Bug Discovered & Fixed**:
   - During the first eval run, v1's `generate_resume_blueprint` hit `FinishReason.MAX_TOKENS` at `1000` output tokens (`thinking_budget=256`), cutting off mid-question before a `?`. Raising `max_output_tokens` to `1800` resolved this (`FinishReason.STOP`).
3. **v1 vs. v2 Question Grounding**:
   - On resumes that already name repos, v1 echoes those repo names (`3/3`) but asks generic architectural questions without inspecting actual files, tests, or languages. On resumes with unverified metrics/employers, v1 uncritically treats claims as *"Proven experience"*, whereas v2 explicitly cites real files (`next.config.ts`, `backend/requirements.txt`, `frontend/package.json`) and targets gaps (`not_found` / `unverifiable`) directly.
