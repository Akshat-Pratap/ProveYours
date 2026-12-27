# ProveYours Auditor Evaluation Report

**Account Evaluated**: `Akshat-Pratap` (8 public GitHub repositories collected via REST API)  
**Model**: `gemini-4-hydrogen` (`thinking_budget` low, structured JSON output with Pydantic validation)  
**Pricing Config**: [`backend/pricing.json`](../backend/pricing.json) (`$1.50 / 1M` input tokens, `$7.50 / 1M` output tokens including thinking tokens; unconfigured models return `unknown`)  
**Source Data**: [`eval/results.json`](./results.json) and [`eval/verdicts_table.md`](./verdicts_table.md) (`2026-12-27T04:33:49Z`)

> **Methodology Disclosure**: All three test resumes (`HONEST_RESUME`, `FALSE_CLAIMS_RESUME`, and `UNVERIFIABLE_RESUME`) are **synthetic resumes authored by the same AI assistant that built the system**, evaluated solely against the public GitHub profile `Akshat-Pratap`.

---

## 1. Test Suites (`22` Total Claims Evaluated)
1. **Honest Suite (`7` claims)**: Claims describing `Finova`, `venture-insight`, `Akshat-Pratap.github.io`, `bootcamp-on-ai-by-nielit`, `LeetCode-Solutions`, `smart-ward`, and `ProveYours`.
2. **Planted False Suite (`6` claims: `2` real anchors + `4` planted falsehoods)**: Planted false projects/technologies absent from `Akshat-Pratap`'s GitHub (`Solana-HFT` in Rust, `SwiftPulse` in Swift/SwiftUI, `KubeMesh-Operator` in Go, `Haskell-MiniC` in Haskell).
3. **Unverifiable Suite (`9` claims)**: Employer-scoped work (`Stripe`, `Acme Fintech`), nested Stripe sub-bullet (`Built internal payment webhook reconciliation pipelines for enterprise merchants`), team size (`6 engineers`), and operational/test metrics (`50,000 tx/day`, `99.95% uptime`, `94% test coverage`, `420ms -> 38ms` p99 latency, `$120,000` savings, `15,000` MAU).

---

## 2. Quantitative Metrics (Traceable to `eval/results.json`)

| Metric | Result (with Counts) | Notes |
|---|---|---|
| **Cited Evidence IDs That Exist** | **100%** (`9/9`) | Zero hallucinated evidence IDs (`E1`–`E8` only) |
| **Schema-Valid Rate** | **100%** (`9/9` LLM calls) | All extraction, audit, and plan calls returned `FinishReason.STOP` and passed Pydantic validation |
| **Honest Claims (`supported` or `partial`)** | **100%** (`7/7`) | `6/7` `supported`, `1/7` `partial` (`LeetCode-Solutions` language bytes recorded C++ only, not Python) |
| **Planted False Claims Caught (`not_found` / `contradicted`)** | **100%** (`4/4`) | All `4/4` planted falsehoods marked `not_found`; `0/4` wrongly marked `supported` or `partial` |
| **Unverifiable Claims Marked `unverifiable`** | **100%** (`9/9`) | Employer-scoping preserved across sub-bullets (`at Stripe`, `at Acme Fintech`); previously misclassified Stripe reconciliation claim now `unverifiable` |
| **v2 Questions Citing Real Repo or File** | **83.3%** (`15/18`) | Across all 3 suites (`6` questions each) |
| **Avg Tokens & Cost per Audit** | **`9,896` tokens** (`6,373` in / `3,523` out) · **`$0.035982`** | Averaged over `honest` (`$0.038204`), `planted_false` (`$0.032964`), and `unverifiable` (`$0.036777`) |
| **Full Session Tokens & Cost** *(Audit + 6-Turn Interview + Report)* | **`21,758` tokens** (`14,940` in / `6,818` out) · **`$0.073546`** | Measured end-to-end on the `honest` suite (`gemini-4-hydrogen`) |

---

## 3. Token & Cost Breakdown per Call (`gemini-4-hydrogen`)

### A. Per-Audit Cost Across the 3 Suites
| Suite | Extraction (`in / out`) | Audit (`in / out`) | Plan (`in / out`) | Total Tokens (`in / out / sum`) | Cost (USD) |
|---|---|---|---|---|---|
| `honest` | `802 / 1,117` (`$0.009580`) | `2,828 / 1,477` (`$0.015319`) | `2,839 / 1,206` (`$0.013303`) | `6,469 / 3,800 / 10,269` | **`$0.038204`** |
| `planted_false` | `759 / 1,083` (`$0.009261`) | `2,778 / 1,111` (`$0.012500`) | `2,609 / 972` (`$0.011203`) | `6,146 / 3,166 / 9,312` | **`$0.032964`** |
| `unverifiable` | `765 / 1,163` (`$0.009870`) | `2,826 / 1,251` (`$0.013621`) | `2,912 / 1,189` (`$0.013286`) | `6,503 / 3,603 / 10,106` | **`$0.036777`** |

### B. Full Session Cost Breakdown (`honest` Suite)
| Stage | Input Tokens | Output Tokens (incl. thinking) | Total Tokens | Cost (USD) |
|---|---|---|---|---|
| **Audit Stage** (`extraction` + `audit` + `plan`) | `6,469` | `3,800` | `10,269` | `$0.038204` |
| **6-Question Interview** (Turn 1: `704/58`, Turn 2: `793/133`, Turn 3: `857/58`, Turn 4: `953/198`, Turn 5: `1,054/326`, Turn 6: `1,137/76`) | `5,498` | `849` | `6,347` | `$0.014615` |
| **Final Scorecard Report** | `2,973` | `2,169` | `5,142` | `$0.020727` |
| **Full Session Total** | **`14,940`** | **`6,818`** | **`21,758`** | **`$0.073546`** |

---

## 4. Qualitative Comparison: v1 vs. v2 Interviewer
A direct percentage comparison on "repo/file citation rate" between v1 and v2 is intentionally omitted because the two versions do not share an evidence source:
- **v1 (Resume-only Blueprint)**: Receives only raw resume text with zero GitHub API access. When a resume mentions a project name like `Finova`, v1 echoes that name back (`"In Finova..."`) without knowing whether the repository exists, what files it contains, or what languages are actually present. On unverified metrics and employer claims, v1 uncritically treats them as *"Proven experience"* (e.g., asking how the candidate achieved a `94%` coverage or `$120,000` savings claim without questioning whether evidence supports it). On fabricated projects (like `Solana-HFT`), v1 assumes the project is real.
- **v2 (GitHub-Audited Interviewer)**: Queries the public GitHub REST API, separates claims into `supported`, `partial`, `not_found`, `contradicted`, and `unverifiable`, and builds a targeted 6-question interview plan. v2 cites real repository structure and files discovered only from GitHub (such as `next.config.ts`, `backend/requirements.txt`, `frontend/package.json`, and `bootcamp_session_1.ipynb`), probes missing/fabricated projects as gaps (`not_found`), and challenges `unverifiable` operational metrics directly.

---

## 5. Failure Analysis & Fixes Verified
- **Earlier Parent-Context Failure Fixed**: In an earlier run (`03:58:40Z`), a nested Stripe bullet (*"Built internal payment webhook reconciliation pipelines for enterprise merchants"*) lost its parent `"Stripe"` context during extraction and was cross-attributed to `E6` (`Finova`, verdict `partial`, making the unverifiable suite `9/10`). Adding employer-context preservation to `extract_resume_claims` plus an employer-scoping validator in `audit_claims_against_evidence` resolved this: in the current run, the claim was extracted as *"Built internal payment webhook reconciliation pipelines for enterprise merchants at Stripe"* and marked **`unverifiable`** (`9/9` on the unverifiable suite).
- **Remaining Limitations**: Evaluation uses `3` synthetic resumes (`22` claims total) against `1` GitHub profile (`Akshat-Pratap`); real-world resumes with non-standard layouts or multi-column PDFs should be evaluated next.
