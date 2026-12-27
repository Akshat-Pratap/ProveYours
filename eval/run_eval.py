import os
import sys
import json
from datetime import datetime, timezone

# Ensure repo root is on path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend import ai, db, github_collector

HONEST_RESUME = """
Akshat Pratap - Software Engineer

PROJECTS:
1. Finova: Built an AI-Powered Finance Controller & Reconciliation Platform in Python and JavaScript with automated backend tests.
2. venture-insight: Created an AI-powered startup evaluation platform in JavaScript that analyzes pitch decks and generates viability scores and SWOT analysis.
3. Akshat-Pratap.github.io: Built a personal portfolio web application using TypeScript and Next.js components.
4. bootcamp-on-ai-by-nielit: Completed Python and Jupyter Notebook exercises for the NIELIT AI bootcamp.
5. LeetCode-Solutions: Implemented algorithmic solutions in C++ and Python including two-sum and array problems.
6. smart-ward: Developed a full-stack JavaScript application with backend, frontend, and documentation directories.
7. ProveYours: Built an application repository containing backend and frontend directories with JavaScript and Python.
"""

FALSE_CLAIMS_RESUME = """
Akshat Pratap - Systems & Mobile Engineer

PROJECTS:
1. Finova: Built an AI-Powered Finance Controller & Reconciliation Platform in Python and JavaScript.
2. Solana-HFT: Engineered a sub-millisecond high-frequency order matching engine written in Rust for the Solana blockchain.
3. SwiftPulse: Developed a native iOS health & ECG tracker application written in Swift and SwiftUI.
4. KubeMesh-Operator: Built a production Kubernetes multi-cluster service mesh operator written in Go.
5. Haskell-MiniC: Implemented a functional compiler targeting LLVM IR written in Haskell.
6. Akshat-Pratap.github.io: Built a personal portfolio site using TypeScript.
"""

UNVERIFIABLE_RESUME = """
Akshat Pratap - Senior Backend Engineer

EXPERIENCE & METRICS:
Software Engineering Intern at Stripe
- Built internal payment webhook reconciliation pipelines for enterprise merchants.
Backend Developer at Acme Fintech
- Maintained distributed microservices and led a team of 6 engineers.
- Scaled Finova reconciliation throughput to 50,000 ledger transactions per day with 99.95% uptime.
- Achieved 94% automated unit test coverage across all internal repositories.
- Reduced API p99 latency from 420ms to 38ms.
- Generated $120,000 in annualized infrastructure cost savings via query optimization.
- Served 15,000 monthly active users across internal financial dashboards.
"""


def get_akshat_evidence():
    # Try cached across any user first, else live GitHub API
    client = db.get_db_client()
    res = (
        client.table("audits")
        .select("*")
        .eq("status", "github_evidence_cached")
        .order("created_at", desc=True)
        .limit(5)
        .execute()
    )
    for row in (res.data or []):
        meta = row.get("metadata", {})
        if meta.get("github_username", "").lower() == "akshat-pratap" and meta.get("evidence"):
            return meta["evidence"]

    gh_res = github_collector.collect_github_evidence("Akshat-Pratap")
    ev = gh_res.get("evidence", [])
    if not ev:
        err = gh_res.get("error") or gh_res.get("message") or "No evidence returned"
        raise RuntimeError(f"Cannot run evaluation without GitHub evidence for Akshat-Pratap: {err}")
    # Cache in DB if any user exists
    users = client.table("users").select("id").limit(1).execute().data
    if users:
        db.cache_github_evidence(users[0]["id"], "Akshat-Pratap", ev)
    return ev


def count_questions_citing_evidence(questions, evidence):
    repo_tokens = set()
    for e in evidence:
        repo_tokens.add(e["repo_name"].lower())
        for f in (e.get("top_level_files") or []):
            if len(f) > 3 and f.lower() not in (".gitignore", "readme.md", "license"):
                repo_tokens.add(f.lower())
        for m in (e.get("notable_files", {}).get("manifests") or []):
            repo_tokens.add(m.lower())

    cited_count = 0
    for q in questions:
        q_lower = (q.get("question", "") if isinstance(q, dict) else str(q)).lower()
        repo_field = (q.get("target_repo_or_file") or "").lower() if isinstance(q, dict) else ""
        if any(tok in q_lower or tok in repo_field for tok in repo_tokens):
            cited_count += 1
    return cited_count

def run():
    evidence = get_akshat_evidence()
    valid_eids = {e["id"] for e in evidence}
    print(f"Loaded {len(evidence)} evidence items for Akshat-Pratap: {sorted(list(valid_eids))}")

    suites = [
        ("honest", HONEST_RESUME),
        ("planted_false", FALSE_CLAIMS_RESUME),
        ("unverifiable", UNVERIFIABLE_RESUME),
    ]

    all_verdicts_rows = []
    total_cited_eids = 0
    valid_cited_eids = 0
    schema_calls = 0
    schema_valid = 0
    per_audit_tokens = []

    honest_total = 0
    honest_supported_or_partial = 0

    false_planted_keywords = ["solana", "rust", "swift", "ios", "kubemesh", "kubernetes", "go", "haskell", "llvm"]
    false_total = 0
    false_not_found_or_contradicted = 0
    false_wrongly_supported = []

    unverifiable_total = 0
    unverifiable_marked = 0

    v2_q_total = 0
    v2_q_citing = 0
    plans_by_suite = {}
    audits_by_suite = {}

    for tag, resume_text in suites:
        print(f"\n--- Running suite: {tag} ---")
        claims, failed_snippets, ext_usage, ext_model, ext_fin = ai.extract_resume_claims(resume_text)
        schema_calls += 1
        if claims and ext_fin == "FinishReason.STOP":
            schema_valid += 1

        audits, aud_usage, aud_model, aud_fin = ai.audit_claims_against_evidence(claims, evidence)
        schema_calls += 1
        if audits and aud_fin == "FinishReason.STOP":
            schema_valid += 1

        plan, plan_usage, plan_model, plan_fin = ai.generate_interview_plan(claims, audits, evidence)
        schema_calls += 1
        if plan and plan_fin == "FinishReason.STOP":
            schema_valid += 1

        audits_by_suite[tag] = audits
        plans_by_suite[tag] = plan
        v2_q_total += len(plan)
        v2_q_citing += count_questions_citing_evidence(plan, evidence)

        in_tok = ext_usage.get("input_tokens", 0) + aud_usage.get("input_tokens", 0) + plan_usage.get("input_tokens", 0)
        out_tok = ext_usage.get("output_tokens", 0) + aud_usage.get("output_tokens", 0) + plan_usage.get("output_tokens", 0)
        tot_tok = ext_usage.get("total_tokens", 0) + aud_usage.get("total_tokens", 0) + plan_usage.get("total_tokens", 0)
        per_audit_tokens.append({
            "suite": tag,
            "model": aud_model,
            "calls": {
                "extraction": {
                    "model": ext_model,
                    "input_tokens": ext_usage.get("input_tokens", 0),
                    "output_tokens": ext_usage.get("output_tokens", 0),
                    "total_tokens": ext_usage.get("total_tokens", 0),
                },
                "audit": {
                    "model": aud_model,
                    "input_tokens": aud_usage.get("input_tokens", 0),
                    "output_tokens": aud_usage.get("output_tokens", 0),
                    "total_tokens": aud_usage.get("total_tokens", 0),
                },
                "plan": {
                    "model": plan_model,
                    "input_tokens": plan_usage.get("input_tokens", 0),
                    "output_tokens": plan_usage.get("output_tokens", 0),
                    "total_tokens": plan_usage.get("total_tokens", 0),
                },
            },
            "input_tokens": in_tok,
            "output_tokens": out_tok,
            "total_tokens": tot_tok,
        })

        audit_map = {a["claim_id"]: a for a in audits}
        for c in claims:
            a = audit_map.get(c["id"], {})
            verdict = a.get("verdict", "unverifiable")
            eids = a.get("evidence_ids", [])

            for eid in eids:
                total_cited_eids += 1
                if eid in valid_eids:
                    valid_cited_eids += 1

            all_verdicts_rows.append({
                "suite": tag,
                "claim_id": c["id"],
                "claim_type": c["claim_type"],
                "claim_text": c["claim_text"],
                "verdict": verdict,
                "evidence_ids": eids,
                "rationale": a.get("rationale", ""),
            })

            if tag == "honest":
                honest_total += 1
                if verdict in ("supported", "partial"):
                    honest_supported_or_partial += 1
            elif tag == "planted_false":
                ct_lower = c["claim_text"].lower()
                if any(kw in ct_lower for kw in false_planted_keywords):
                    false_total += 1
                    if verdict in ("not_found", "contradicted"):
                        false_not_found_or_contradicted += 1
                    elif verdict in ("supported", "partial"):
                        false_wrongly_supported.append({"claim": c["claim_text"], "verdict": verdict, "eids": eids})
            elif tag == "unverifiable":
                unverifiable_total += 1
                if verdict == "unverifiable":
                    unverifiable_marked += 1

    # Measure full-session cost on the honest suite (audit + 6-question interview + report)
    sample_answers = [
        "Hi, I am ready to discuss Finova, venture-insight, and my portfolio.",
        "In Finova, we separated deterministic double-entry ledger balancing from LLM classification so AI never mutates balances.",
        "For venture-insight, we structured the pitch deck analyzer with JSON schemas and deterministic scoring rubrics.",
        "In Akshat-Pratap.github.io, we used Next.js App Router with TypeScript strict mode and typed component props.",
        "For backend testing in Finova, we wrote pytest suites covering matching rules, auth, and edge cases.",
        "For backward compatibility in REST APIs, I version endpoints or add optional fields with Pydantic validation."
    ]
    honest_row = next(x for x in per_audit_tokens if x["suite"] == "honest")
    honest_claims = [r for r in all_verdicts_rows if r["suite"] == "honest"]
    # Re-fetch honest plan from a fresh plan call or reuse from suites: let's store plans in a dict during loop
    turns = []
    chat_in, chat_out = 0, 0
    chat_model = ai.MODEL_NAME
    chat_turn_calls = []
    for idx_t, ans in enumerate(sample_answers, 1):
        reply, cu, chat_model, _ = ai.generate_chat_reply("", turns, ans, interview_plan=plans_by_suite["honest"])
        turns.append({"role": "user", "content": ans})
        turns.append({"role": "model", "content": reply})
        t_in = cu.get("input_tokens", 0)
        t_out = cu.get("output_tokens", 0)
        chat_in += t_in
        chat_out += t_out
        chat_turn_calls.append({
            "turn": idx_t,
            "model": chat_model,
            "input_tokens": t_in,
            "output_tokens": t_out,
            "total_tokens": cu.get("total_tokens", t_in + t_out),
            "cost_usd": ai.calculate_model_cost(chat_model, t_in, t_out),
        })

    transcript = "\n\n".join([("Candidate: " if t["role"] == "user" else "Interviewer: ") + t["content"] for t in turns])
    _, rep_u, rep_model, _ = ai.generate_interview_report(transcript, audits_by_suite["honest"], honest_claims)
    rep_in = rep_u.get("input_tokens", 0)
    rep_out = rep_u.get("output_tokens", 0)

    avg_in = round(sum(x["input_tokens"] for x in per_audit_tokens) / len(per_audit_tokens))
    avg_out = round(sum(x["output_tokens"] for x in per_audit_tokens) / len(per_audit_tokens))
    avg_tot = round(sum(x["total_tokens"] for x in per_audit_tokens) / len(per_audit_tokens))

    for x in per_audit_tokens:
        x["cost_usd"] = ai.calculate_model_cost(x["model"], x["input_tokens"], x["output_tokens"])
        for ck, cv in x["calls"].items():
            cv["cost_usd"] = ai.calculate_model_cost(cv["model"], cv["input_tokens"], cv["output_tokens"])

    known_audit_costs = [x["cost_usd"] for x in per_audit_tokens if isinstance(x["cost_usd"], (int, float))]
    avg_audit_cost = round(sum(known_audit_costs) / len(known_audit_costs), 6) if len(known_audit_costs) == len(per_audit_tokens) else "unknown"

    chat_cost = ai.calculate_model_cost(chat_model, chat_in, chat_out)
    rep_cost = ai.calculate_model_cost(rep_model, rep_in, rep_out)
    honest_audit_cost = honest_row["cost_usd"]
    if all(isinstance(c, (int, float)) for c in [honest_audit_cost, chat_cost, rep_cost]):
        full_session_cost = round(honest_audit_cost + chat_cost + rep_cost, 6)
    else:
        full_session_cost = "unknown"

    metrics = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "total_claims_evaluated": len(all_verdicts_rows),
        "cited_evidence_ids_valid_share": (valid_cited_eids / total_cited_eids) if total_cited_eids else 1.0,
        "valid_cited_eids": valid_cited_eids,
        "total_cited_eids": total_cited_eids,
        "schema_valid_rate": schema_valid / schema_calls if schema_calls else 0.0,
        "schema_counts": f"{schema_valid}/{schema_calls}",
        "honest_supported_or_partial_share": honest_supported_or_partial / honest_total if honest_total else 0.0,
        "honest_counts": f"{honest_supported_or_partial}/{honest_total}",
        "planted_false_caught_share": false_not_found_or_contradicted / false_total if false_total else 0.0,
        "planted_false_counts": f"{false_not_found_or_contradicted}/{false_total}",
        "planted_false_wrongly_supported": false_wrongly_supported,
        "unverifiable_marked_share": unverifiable_marked / unverifiable_total if unverifiable_total else 0.0,
        "unverifiable_counts": f"{unverifiable_marked}/{unverifiable_total}",
        "per_audit_tokens": per_audit_tokens,
        "avg_tokens_per_audit": {"input": avg_in, "output": avg_out, "total": avg_tot},
        "avg_cost_per_audit_usd": avg_audit_cost,
        "full_session_tokens": {
            "audit": {
                "model": honest_row["model"],
                "calls": honest_row["calls"],
                "input": honest_row["input_tokens"],
                "output": honest_row["output_tokens"],
                "total": honest_row["total_tokens"],
                "cost_usd": honest_audit_cost,
            },
            "interview_6_turns": {
                "model": chat_model,
                "turns": chat_turn_calls,
                "input": chat_in,
                "output": chat_out,
                "total": chat_in + chat_out,
                "cost_usd": chat_cost,
            },
            "report": {
                "model": rep_model,
                "input": rep_in,
                "output": rep_out,
                "total": rep_in + rep_out,
                "cost_usd": rep_cost,
            },
            "total_input": honest_row["input_tokens"] + chat_in + rep_in,
            "total_output": honest_row["output_tokens"] + chat_out + rep_out,
            "total_tokens": honest_row["total_tokens"] + chat_in + chat_out + rep_in + rep_out,
            "total_cost_usd": full_session_cost,
        },
        "v2_questions_citing_repo_or_file_share": v2_q_citing / v2_q_total if v2_q_total else 0.0,
        "v2_questions_citing_counts": f"{v2_q_citing}/{v2_q_total}",
    }

    with open("eval/results.json", "w", encoding="utf-8") as f:
        json.dump({"metrics": metrics, "verdicts": all_verdicts_rows}, f, indent=2)

    table_lines = [
        "# Claim Verdicts for Manual Verification (`Akshat-Pratap`)",
        "",
        f"Generated: {metrics['timestamp']}",
        "",
        "| # | Suite | Claim ID | Type | Claim | Verdict | Evidence IDs | Rationale | Manual Check |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for idx, row in enumerate(all_verdicts_rows[:25], 1):
        eids_str = ", ".join(row["evidence_ids"]) if row["evidence_ids"] else "None"
        ct = row["claim_text"].replace("|", "/")
        rat = row["rationale"].replace("|", "/")
        table_lines.append(
            f"| {idx} | {row['suite']} | {row['claim_id']} | {row['claim_type']} | {ct} | **{row['verdict']}** | {eids_str} | {rat} | [ ] |"
        )
    with open("eval/verdicts_table.md", "w", encoding="utf-8") as f:
        f.write("\n".join(table_lines) + "\n")

    print("\n=== EVALUATION METRICS SUMMARY ===")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    run()

