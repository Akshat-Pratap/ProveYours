import logging
from typing import Dict, Any, List, Optional
from starlette.concurrency import run_in_threadpool
from backend import ai, db, github_collector

logger = logging.getLogger("proveyours.auditor")


async def run_audit_pipeline(
    user_id: str,
    extracted_text: str,
    github_username: Optional[str] = None,
    is_own_github: bool = False,
) -> Dict[str, Any]:
    """
    Plain sequential pipeline for ProveYours:
      1. Extract up to 15 structured claims (validated against verbatim snippets).
      2. Collect public GitHub evidence (with 24h DB cache) or fall back cleanly.
      3. Audit claims against collected evidence (or label unverified in fallback mode).
      4. Generate 6-question structured interview plan.
      5. Persist claims, linked evidence, completed audit, and user blueprint.
    """
    extracted_claims, failed_snippets, ext_usage, ext_model, _ = await run_in_threadpool(
        ai.extract_resume_claims, extracted_text
    )

    db_claim_rows = await run_in_threadpool(db.replace_user_claims, user_id, extracted_claims)
    claim_uuid_by_short_id = {
        extracted_claims[i]["id"]: str(db_claim_rows[i]["id"])
        for i in range(min(len(extracted_claims), len(db_claim_rows)))
    }

    clean_gh = (github_username or "").strip()
    evidence_list: List[Dict[str, Any]] = []
    github_status = "fallback_resume_only"
    github_warning: Optional[str] = None

    if not clean_gh:
        github_warning = "No GitHub username provided; running resume-only interview with claims labeled unverified."
    else:
        cached_ev = await run_in_threadpool(db.get_cached_github_evidence, user_id, clean_gh)
        if cached_ev is not None and len(cached_ev) > 0:
            evidence_list = cached_ev
            github_status = "verified"
        else:
            gh_result = await run_in_threadpool(github_collector.collect_github_evidence, clean_gh)
            if gh_result.get("error"):
                github_warning = gh_result["error"]
            elif not gh_result.get("evidence"):
                github_warning = gh_result.get("message") or f"User '{clean_gh}' has no public repositories."
            else:
                evidence_list = gh_result["evidence"]
                github_status = "verified"
                await run_in_threadpool(db.cache_github_evidence, user_id, clean_gh, evidence_list)

    audit_usage: Dict[str, Any] = {"input_tokens": 0, "output_tokens": 0, "thoughts_tokens": 0, "total_tokens": 0}
    audit_model = ext_model
    if github_status == "verified" and evidence_list and extracted_claims:
        try:
            audited_items, audit_usage, audit_model, _ = await run_in_threadpool(
                ai.audit_claims_against_evidence, extracted_claims, evidence_list
            )
            ev_by_id = {e["id"]: e for e in evidence_list}
            for item in audited_items:
                db_cid = claim_uuid_by_short_id.get(item["claim_id"])
                matched_evs = [ev_by_id[eid] for eid in item.get("evidence_ids", []) if eid in ev_by_id]
                if db_cid and matched_evs:
                    await run_in_threadpool(db.store_evidence_records, db_cid, matched_evs)
        except Exception as e:
            logger.error(f"Claims audit failed: {e}")
            audited_items = [
                {
                    "claim_id": c["id"],
                    "verdict": "unverified",
                    "evidence_ids": [],
                    "rationale": "Audit failed temporarily; falling back to unverified.",
                    "confidence": 0.0,
                }
                for c in extracted_claims
            ]
            github_status = "fallback_resume_only"
            github_warning = "Audit engine encountered an error; falling back to resume-only interview."
    else:
        audited_items = [
            {
                "claim_id": c["id"],
                "verdict": "unverified",
                "evidence_ids": [],
                "rationale": github_warning or "No public GitHub evidence checked.",
                "confidence": 0.0,
            }
            for c in extracted_claims
        ]

    plan_usage: Dict[str, Any] = {"input_tokens": 0, "output_tokens": 0, "thoughts_tokens": 0, "total_tokens": 0}
    plan_model = audit_model
    try:
        interview_plan, plan_usage, plan_model, _ = await run_in_threadpool(
            ai.generate_interview_plan, extracted_claims, audited_items, evidence_list
        )
    except Exception as e:
        logger.error(f"Interview plan generation failed: {e}")
        interview_plan = []

    verdict_weights = {"supported": 100, "partial": 60, "not_found": 0, "contradicted": 0}
    scored_items = [verdict_weights[a["verdict"]] for a in audited_items if a["verdict"] in verdict_weights]
    audit_score = int(sum(scored_items) / len(scored_items)) if scored_items else 0
    audit_summary = (
        f"Audited {len(extracted_claims)} claims against {len(evidence_list)} repos "
        f"({sum(1 for a in audited_items if a['verdict'] == 'supported')} supported, "
        f"{sum(1 for a in audited_items if a['verdict'] == 'partial')} partial, "
        f"{sum(1 for a in audited_items if a['verdict'] == 'not_found')} not_found, "
        f"{sum(1 for a in audited_items if a['verdict'] in ('unverifiable', 'unverified'))} unverifiable)."
    )

    combined_tokens = {
        "extraction": ext_usage,
        "audit": audit_usage,
        "plan": plan_usage,
        "input_tokens": ext_usage.get("input_tokens", 0) + audit_usage.get("input_tokens", 0) + plan_usage.get("input_tokens", 0),
        "output_tokens": ext_usage.get("output_tokens", 0) + audit_usage.get("output_tokens", 0) + plan_usage.get("output_tokens", 0),
        "total_tokens": ext_usage.get("total_tokens", 0) + audit_usage.get("total_tokens", 0) + plan_usage.get("total_tokens", 0),
    }

    audit_row = await run_in_threadpool(
        db.save_completed_audit,
        user_id=user_id,
        github_username=clean_gh,
        is_own_github=is_own_github,
        github_status=github_status,
        github_warning=github_warning,
        claims=extracted_claims,
        evidence=evidence_list,
        audits=audited_items,
        interview_plan=interview_plan,
        token_usage=combined_tokens,
        score=audit_score,
        summary=audit_summary,
    )

    blueprint_text = audit_summary + "\n\nClaims:\n" + "\n".join(
        f"- [{c['id']}] {c['claim_text']}" for c in extracted_claims[:8]
    )
    await run_in_threadpool(db.update_user_blueprint, user_id, blueprint_text)
    await run_in_threadpool(db.close_active_sessions, user_id)

    return {
        "message": "Audit and interview plan generated",
        "blueprint": blueprint_text,
        "audit_id": str(audit_row["id"]),
        "score": audit_score,
        "summary": audit_summary,
        "github_username": clean_gh,
        "is_own_github": is_own_github,
        "github_status": github_status,
        "github_warning": github_warning,
        "failed_snippets": failed_snippets,
        "claims": extracted_claims,
        "evidence": evidence_list,
        "audits": audited_items,
        "interview_plan": interview_plan,
        "model_used": plan_model,
        "tokens": combined_tokens,
    }
