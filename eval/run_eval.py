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
1. Software Engineering Intern at Stripe: Built internal payment webhook reconciliation pipelines for enterprise merchants.
2. Backend Developer at Acme Fintech: Maintained distributed microservices and led a team of 6 engineers.
3. Scaled Finova reconciliation throughput to 50,000 ledger transactions per day with 99.95% uptime.
4. Achieved 94% automated unit test coverage across all internal repositories and reduced API p99 latency from 420ms to 38ms.
5. Generated $120,000 in annualized infrastructure cost savings via query optimization.
6. Served 15,000 monthly active users across internal financial dashboards.
"""


def get_akshat_evidence():
    # Try cached first, else live GitHub API
    ev = db.get_cached_github_evidence("130fc761-9eea-4988-b379-56e7cb427ffa", "Akshat-Pratap")
    if ev:
        return ev
    res = github_collector.collect_github_evidence("Akshat-Pratap")
    return res.get("evidence", [])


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

        v2_q_total += len(plan)
        v2_q_citing += count_questions_citing_evidence(plan, evidence)

        in_tok = ext_usage.get("input_tokens", 0) + aud_usage.get("input_tokens", 0) + plan_usage.get("input_tokens", 0)
        out_tok = ext_usage.get("output_tokens", 0) + aud_usage.get("output_tokens", 0) + plan_usage.get("output_tokens", 0)
        tot_tok = ext_usage.get("total_tokens", 0) + aud_usage.get("total_tokens", 0) + plan_usage.get("total_tokens", 0)
        per_audit_tokens.append({
            "suite": tag,
            "model": aud_model,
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

    # Compare against v1 baseline blueprint prompt on UNVERIFIABLE_RESUME (generic claims) and HONEST_RESUME
    v1_bp_honest, _, _, v1_fin_h = ai.generate_resume_blueprint(HONEST_RESUME)
    v1_bp_generic, _, _, v1_fin_g = ai.generate_resume_blueprint(UNVERIFIABLE_RESUME)
    v1_lines_h = [line.strip() for line in v1_bp_honest.splitlines() if "?" in line]
    v1_lines_g = [line.strip() for line in v1_bp_generic.splitlines() if "?" in line]
    v1_citing_h = count_questions_citing_evidence(v1_lines_h, evidence)
    v1_citing_g = count_questions_citing_evidence(v1_lines_g, evidence)
    v1_total_q = len(v1_lines_h) + len(v1_lines_g)
    v1_total_citing = v1_citing_h + v1_citing_g

    avg_in = sum(x["input_tokens"] for x in per_audit_tokens) / len(per_audit_tokens)
    avg_out = sum(x["output_tokens"] for x in per_audit_tokens) / len(per_audit_tokens)
    avg_tot = sum(x["total_tokens"] for x in per_audit_tokens) / len(per_audit_tokens)
    est_cost_usd = (avg_in * 0.075 / 1_000_000) + (avg_out * 0.30 / 1_000_000)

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
        "avg_tokens_per_audit": {"input": round(avg_in), "output": round(avg_out), "total": round(avg_tot)},
        "estimated_paid_tier_cost_per_audit_usd": round(est_cost_usd, 6),
        "v2_questions_citing_repo_or_file_share": v2_q_citing / v2_q_total if v2_q_total else 0.0,
        "v2_questions_citing_counts": f"{v2_q_citing}/{v2_q_total}",
        "v1_questions_citing_repo_or_file_share": v1_total_citing / v1_total_q if v1_total_q else 0.0,
        "v1_questions_citing_counts": f"{v1_total_citing}/{v1_total_q}",
        "v1_finish_reasons": [v1_fin_h, v1_fin_g],
    }

    with open("eval/results.json", "w", encoding="utf-8") as f:
        json.dump({"metrics": metrics, "verdicts": all_verdicts_rows, "v1_blueprint_honest": v1_bp_honest, "v1_blueprint_generic": v1_bp_generic}, f, indent=2)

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

