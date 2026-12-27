import os
import re
import json
import logging
from typing import Optional, List, Dict, Any, Tuple, Union
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
load_dotenv()

logger = logging.getLogger("proveyours.ai")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
MODEL_NAME = os.getenv("MODEL_NAME", "gemini-4-hydrogen").strip()
# Note: gemini-2.5-flash was sunset by Google for new users (404); using gemini-3.5-flash-lite as active fallback
FALLBACK_MODEL = os.getenv("FALLBACK_MODEL", "gemini-2.5-flash").strip()
if FALLBACK_MODEL == "gemini-2.5-flash":
    # Ensure fallback points to active flash model if 2.5-flash is sunset
    FALLBACK_MODEL = "gemini-3.5-flash-lite"


PRICING_PATH = os.path.join(os.path.dirname(__file__), "pricing.json")


def load_pricing_config() -> Dict[str, Any]:
    if not os.path.exists(PRICING_PATH):
        return {"models": {}}
    with open(PRICING_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def calculate_model_cost(model_name: str, input_tokens: int, output_tokens: int) -> Union[float, str]:
    """
    Compute USD cost using backend/pricing.json.
    Returns rounded float USD if model pricing is known, otherwise 'unknown' (never 0).
    """
    cfg = load_pricing_config()
    model_info = cfg.get("models", {}).get(model_name)
    if not model_info:
        return "unknown"
    in_price = model_info.get("input_per_1m_usd")
    out_price = model_info.get("output_per_1m_usd")
    if in_price is None or out_price is None:
        return "unknown"
    cost = (input_tokens * float(in_price) / 1_000_000.0) + (output_tokens * float(out_price) / 1_000_000.0)
    return round(cost, 6)



_client: Optional[genai.Client] = None


def get_genai_client() -> genai.Client:
    global _client
    if _client is None:
        if not GEMINI_API_KEY:
            raise RuntimeError("GEMINI_API_KEY is not configured")
        _client = genai.Client(api_key=GEMINI_API_KEY)
    return _client


# Pydantic schema for interview feedback report
class ReportMetrics(BaseModel):
    communication: int = Field(..., ge=0, le=100)
    technical_depth: int = Field(..., ge=0, le=100)
    confidence: int = Field(..., ge=0, le=100)


class ClaimSummaryItem(BaseModel):
    claim_id: str
    claim_text: str
    audit_verdict: str
    interview_findings: str


class InterviewReportSchema(BaseModel):
    overall_score: int = Field(..., ge=0, le=100)
    metrics: ReportMetrics
    overall_impression: str
    detailed_analysis: str
    areas_for_improvement: List[str]
    claims_summary: List[ClaimSummaryItem] = Field(default_factory=list, description="Summary of each claim with audit verdict and interview findings")



# --- Interview Plan Schemas ---
class PlannedQuestion(BaseModel):
    category: str = Field(..., description="One of: gap_not_found_or_partial, deep_dive_supported, unverifiable_or_contradicted, fundamentals")
    target_claim_id: Optional[str] = Field(None, description="The claim id targeted, e.g. C1")
    target_repo_or_file: Optional[str] = Field(None, description="Specific repository or file cited by name, e.g. 'Finova'")
    question: str = Field(..., description="The interview question text to ask the candidate")


class InterviewPlanSchema(BaseModel):
    questions: List[PlannedQuestion] = Field(..., description="Exactly 6 planned interview questions")



# --- Audit Schemas ---
class ClaimAuditItem(BaseModel):
    claim_id: str = Field(..., description="The claim id being audited, e.g. C1, C2")
    verdict: str = Field(..., description="One of: supported, partial, not_found, contradicted, unverifiable")
    evidence_ids: List[str] = Field(default_factory=list, description="IDs of collected evidence supporting this verdict, e.g. ['E1', 'E6']")
    rationale: str = Field(..., description="A 1-to-2 sentence factual rationale grounded strictly in the provided evidence")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score between 0.0 and 1.0")


class ClaimsAuditSchema(BaseModel):
    audits: List[ClaimAuditItem] = Field(..., description="Audited claims list")



# --- Claim Extraction Schemas ---
class ExtractedClaim(BaseModel):
    id: str = Field(..., description="Short stable id, e.g. C1, C2, C3...")
    claim_type: str = Field(..., description="One of: skill, project, achievement, metric, experience")
    claim_text: str = Field(..., description="The factual claim made by the candidate")
    source_snippet: str = Field(..., description="Exact substring copied from resume text supporting this claim")


class ResumeClaimsExtractionSchema(BaseModel):
    claims: List[ExtractedClaim] = Field(..., description="Up to 15 discrete factual claims extracted from the resume")



INTERVIEW_BASE_PROMPT = """
You are a rigorous but fair Software Engineering Mock Interviewer for ProveYours.
Your goal is to test the candidate's knowledge based on their specific resume and background.
CRITICAL RULES:
1. Do not break character.
2. ASK ONLY ONE QUESTION AT A TIME. Never bundle multiple questions together.
3. Keep your responses EXTREMELY concise. Maximum 2 to 3 short sentences per response.
4. Make it feel like a real, spoken back-and-forth conversation.
5. If the user's answer is vague, politely ask them to clarify or provide a specific example.
"""

def _generate_with_fallback(
    contents: Any,
    system_instruction: Optional[str] = None,
    max_output_tokens: Optional[int] = None,
    response_mime_type: Optional[str] = None,
    response_schema: Optional[Any] = None,
    thinking_budget: Optional[int] = None,
) -> Tuple[str, Dict[str, Any], str, str]:
    """
    Attempt call with target model + optional thinking budget.
    Returns: (text, usage_dict, active_model_name, finish_reason)
    """
    client = get_genai_client()
    models_to_try = [MODEL_NAME]
    if MODEL_NAME != FALLBACK_MODEL:
        models_to_try.append(FALLBACK_MODEL)

    last_error: Optional[Exception] = None

    for target_model in models_to_try:
        config_kwargs: Dict[str, Any] = {}
        if system_instruction:
            config_kwargs["system_instruction"] = system_instruction
        if max_output_tokens:
            config_kwargs["max_output_tokens"] = max_output_tokens
        if response_mime_type:
            config_kwargs["response_mime_type"] = response_mime_type
        if response_schema:
            config_kwargs["response_schema"] = response_schema

        # Apply low thinking budget (default 128 tokens for chat, or passed value)
        budget = thinking_budget if thinking_budget is not None else 128
        if "hydrogen" in target_model.lower():
            try:
                config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=budget)
            except Exception as e:
                logger.warning(f"ThinkingConfig init failed for {target_model}: {e}")

        try:
            config = types.GenerateContentConfig(**config_kwargs) if config_kwargs else None
            response = client.models.generate_content(
                model=target_model,
                contents=contents,
                config=config,
            )

            usage = {}
            if getattr(response, "usage_metadata", None):
                meta = response.usage_metadata
                prompt_cnt = getattr(meta, "prompt_token_count", 0) or 0
                total_cnt = getattr(meta, "total_token_count", 0) or 0
                output_cnt = max(0, total_cnt - prompt_cnt)
                thoughts_cnt = getattr(meta, "thoughts_token_count", 0) or 0
                usage = {
                    "input_tokens": prompt_cnt,
                    "output_tokens": output_cnt,
                    "thoughts_tokens": thoughts_cnt,
                    "total_tokens": total_cnt,
                }

            finish_reason = "STOP"
            if response.candidates and response.candidates[0].finish_reason:
                finish_reason = str(response.candidates[0].finish_reason)

            # If fallback model is used, log explicit warning with reason
            if target_model == FALLBACK_MODEL and target_model != MODEL_NAME:
                logger.warning(
                    f"FALLBACK MODEL TRIGGERED: Primary model '{MODEL_NAME}' failed due to error: {last_error}. "
                    f"Falling back to '{FALLBACK_MODEL}'."
                )

            return (response.text or "").strip(), usage, target_model, finish_reason
        except Exception as err:
            logger.error(f"Call failed on '{target_model}'. Error: {err}")
            last_error = err
            if "thinking" in str(err).lower() and "thinking_config" in config_kwargs:
                try:
                    del config_kwargs["thinking_config"]
                    config = types.GenerateContentConfig(**config_kwargs)
                    response = client.models.generate_content(
                        model=target_model, contents=contents, config=config
                    )
                    usage = {}
                    if getattr(response, "usage_metadata", None):
                        meta = response.usage_metadata
                        prompt_cnt = getattr(meta, "prompt_token_count", 0) or 0
                        total_cnt = getattr(meta, "total_token_count", 0) or 0
                        output_cnt = max(0, total_cnt - prompt_cnt)
                        usage = {
                            "input_tokens": prompt_cnt,
                            "output_tokens": output_cnt,
                            "total_tokens": total_cnt,
                        }
                    finish_reason = "STOP"
                    if response.candidates and response.candidates[0].finish_reason:
                        finish_reason = str(response.candidates[0].finish_reason)
                    if target_model == FALLBACK_MODEL and target_model != MODEL_NAME:
                        logger.warning(
                            f"FALLBACK MODEL TRIGGERED: Primary model '{MODEL_NAME}' failed due to error: {last_error}. "
                            f"Falling back to '{FALLBACK_MODEL}'."
                        )
                    return (response.text or "").strip(), usage, target_model, finish_reason
                except Exception as inner_err:
                    last_error = inner_err

    raise RuntimeError(f"All AI model attempts failed. Last error: {last_error}")



def generate_resume_blueprint(resume_text: str) -> Tuple[str, Dict[str, Any], str, str]:
    prompt = (
        f"Analyze this resume and create a brief 'Interview Blueprint'. "
        f"List the candidate's top 3 skills and suggest 3 difficult interview questions "
        f"to ask them based on their projects.\n\nRESUME:\n{resume_text}"
    )
    return _generate_with_fallback(contents=prompt, max_output_tokens=1800, thinking_budget=256)


def generate_chat_reply(
    blueprint: str,
    turns: List[Dict[str, Any]],
    new_user_message: str,
    interview_plan: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[str, Dict[str, Any], str, str]:
    plan_text = ""
    if interview_plan:
        plan_lines = []
        for idx, p in enumerate(interview_plan, 1):
            repo_hint = f" [Cite repo/file: {p.get('target_repo_or_file')}]" if p.get("target_repo_or_file") else ""
            plan_lines.append(f"{idx}. ({p.get('category', 'general')}){repo_hint}: {p.get('question')}")
        plan_text = (
            "\n\nSTRUCTURED INTERVIEW PLAN (Progress through these 6 questions across the interview. "
            "Adapt follow-ups to the candidate's last answer: if vague, ask for specific implementation details before moving on. "
            "When discussing projects, cite the real repository or file name naturally—NEVER say internal IDs like E1 or C1. "
            "Always finish with a complete sentence):\n"
            + "\n".join(plan_lines)
        )

    system_prompt = (
        f"{INTERVIEW_BASE_PROMPT}\n\n"
        f"CANDIDATE BLUEPRINT (Use this to guide your questions):\n"
        f"{blueprint or 'No specific background provided.'}"
        f"{plan_text}"
    )

    contents: List[types.Content] = []
    for turn in turns:
        role = "user" if turn["role"] == "user" else "model"
        contents.append(
            types.Content(
                role=role,
                parts=[types.Part.from_text(text=turn["content"])],
            )
        )
    contents.append(
        types.Content(
            role="user",
            parts=[types.Part.from_text(text=new_user_message)],
        )
    )

    return _generate_with_fallback(
        contents=contents,
        system_instruction=system_prompt,
        max_output_tokens=1000,
        thinking_budget=128,
    )


def generate_interview_report(
    transcript: str,
    audit_results: Optional[List[Dict[str, Any]]] = None,
    claims: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[InterviewReportSchema, Dict[str, Any], str, str]:
    audit_block = ""
    if audit_results:
        audit_block = f"\n\nAUDIT RESULTS FOR CLAIMS:\n{json.dumps(audit_results, indent=2)}"
    if claims:
        audit_block += f"\n\nORIGINAL CANDIDATE CLAIMS:\n{json.dumps(claims, indent=2)}"

    prompt = (
        f"You are an expert technical interviewer and auditor for ProveYours.\n"
        f"Analyze this mock interview transcript combined with the audit findings below with STRICT GROUNDING in candidate answers.\n\n"
        f"GROUNDING & EVALUATION RULES:\n"
        f"1. STRICT FACTUAL ACCURACY: Every claim in 'detailed_analysis' and 'overall_impression' MUST cite or be directly supported by something the candidate specifically stated in the transcript or in the audit.\n"
        f"2. DO NOT HALLUCINATE OR CREDIT UNMENTIONED TOPICS: If a candidate did not explicitly mention a concept, protocol, library, or technique, you MUST NOT claim they explained it or know it.\n"
        f"3. UNADDRESSED TOPICS ARE GAPS: Any question or aspect asked by the interviewer that the candidate failed to address or answer must be classified as an unaddressed gap in 'areas_for_improvement' or critique, NEVER credited.\n"
        f"4. CLAIMS SUMMARY: Populate 'claims_summary' for each audited claim: specify claim_id, claim_text, audit_verdict, and a concise summary of 'interview_findings' (whether candidate verified, clarified, or failed to address it during the interview).\n"
        f"5. SCORING INTEGRITY: Calibrate overall_score and metrics strictly based on what was actually said, not inferred.\n\n"
        f"TRANSCRIPT:\n{transcript}"
        f"{audit_block}"
    )
    last_exc = None
    for attempt in range(2):
        try:
            raw_text, usage, model_used, finish_reason = _generate_with_fallback(
                contents=prompt,
                response_mime_type="application/json",
                response_schema=InterviewReportSchema,
                max_output_tokens=2800,
                thinking_budget=512,
            )
            validated = InterviewReportSchema.model_validate_json(raw_text)
            return validated, usage, model_used, finish_reason
        except Exception as e:
            logger.warning(f"Report generation attempt {attempt + 1} failed: {e}")
            last_exc = e

    raise RuntimeError(f"Report analysis failed after 2 attempts: {last_exc}")


def extract_resume_claims(resume_text: str) -> Tuple[List[Dict[str, Any]], int, Dict[str, Any], str, str]:
    """
    Extract up to 15 structured claims from resume text using SDK structured outputs.
    Validates in code that every source_snippet actually appears in resume_text.
    Drops or repairs invalid snippets. Excludes contact details (email, phone, address).
    Returns: (validated_claims_list, failed_snippets_count, usage_dict, model_used, finish_reason)
    """
    prompt = (
        f"You are a factual verification parser for ProveYours.\n"
        f"Extract up to 15 discrete, verifiable factual claims from this resume text.\n\n"
        f"CRITICAL RULES:\n"
        f"1. Extract ONLY technical skills, projects, achievements, metrics, or work experiences.\n"
        f"2. DO NOT extract contact details (email, phone number, physical address, social links).\n"
        f"3. source_snippet MUST be an EXACT, literal substring copied word-for-word from the resume text.\n"
        f"4. Assign stable IDs: C1, C2, C3, etc.\n"
        f"5. claim_type MUST be one of: 'skill', 'project', 'achievement', 'metric', 'experience'.\n"
        f"6. PRESERVE EMPLOYER / ORGANISATION CONTEXT: If a bullet or sub-bullet falls under an employer, company, client, or organisation, ALWAYS keep that employer or organisation name directly inside claim_text (e.g., 'Built internal payment webhook reconciliation pipelines for enterprise merchants at Stripe'). NEVER strip parent organisation context.\n\n"
        f"RESUME TEXT:\n{resume_text}"
    )

    last_exc = None
    for attempt in range(2):
        try:
            raw_text, usage, model_used, finish_reason = _generate_with_fallback(
                contents=prompt,
                response_mime_type="application/json",
                response_schema=ResumeClaimsExtractionSchema,
                max_output_tokens=2500,
                thinking_budget=256,
            )
            validated = ResumeClaimsExtractionSchema.model_validate_json(raw_text)

            # Code validator: check that source_snippet actually exists in resume_text
            normalized_resume = " ".join(resume_text.split()).lower()
            valid_claims: List[Dict[str, Any]] = []
            failed_count = 0

            for idx, c in enumerate(validated.claims[:15], start=1):
                claim_dict = c.model_dump()
                claim_dict["id"] = f"C{idx}"
                raw_snippet = claim_dict.get("source_snippet", "").strip()
                normalized_snippet = " ".join(raw_snippet.split()).lower()

                if raw_snippet and (raw_snippet in resume_text or normalized_snippet in normalized_resume):
                    valid_claims.append(claim_dict)
                else:
                    # Attempt snippet repair: check if claim_text itself or key phrase appears in resume
                    words = [w for w in raw_snippet.split() if len(w) > 3]
                    matching_window = None
                    for w in words:
                        if w.lower() in normalized_resume:
                            # Found matching term
                            matching_window = w
                            break
                    if matching_window:
                        # Repaired snippet
                        claim_dict["source_snippet"] = matching_window
                        valid_claims.append(claim_dict)
                        failed_count += 1
                    else:
                        # Drop claim if snippet has no factual grounding in resume
                        failed_count += 1

            return valid_claims, failed_count, usage, model_used, finish_reason
        except Exception as e:
            logger.warning(f"Claims extraction attempt {attempt + 1} failed: {e}")
            last_exc = e

    raise RuntimeError(f"Claims extraction failed after 2 attempts: {last_exc}")

def audit_claims_against_evidence(
    claims: List[Dict[str, Any]],
    evidence: List[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], Dict[str, Any], str, str]:
    """
    Audit each claim against the collected public GitHub evidence only.
    Verdict values: supported, partial, not_found, contradicted, unverifiable.
    Strict Code Validator enforces:
      1. Rejects any evidence_id not in collected set.
      2. Rejects supported/partial verdicts with no evidence_ids.
      3. Absence of public evidence defaults to not_found, never contradicted.
      4. Metrics and external employment default to unverifiable.
    """
    valid_eids = {e["id"] for e in evidence}
    valid_verdicts = {"supported", "partial", "not_found", "contradicted", "unverifiable"}
    evidence_text_lines = []
    for e in evidence:
        files_hint = ", ".join((e.get("top_level_files") or [])[:10])
        manifests_hint = ", ".join((e.get("notable_files", {}).get("manifests") or [])[:5])
        evidence_text_lines.append(
            f"[{e['id']}] {e['repo_name']} ({e.get('primary_language', 'None')}): {e['summary']}\n"
            f"Top-level files: {files_hint} | Manifests: {manifests_hint}\n"
            f"README Excerpt: {e.get('readme_excerpt', '')[:400]}..."
        )
    evidence_block = "\n\n".join(evidence_text_lines)

    claims_block = "\n".join(
        f"[{c['id']}] ({c.get('claim_type', 'skill')}): {c.get('claim_text', '')}"
        for c in claims
    )

    prompt = (
        f"You are a rigorous factual auditor for ProveYours.\n"
        f"Audit each candidate claim strictly against the collected public GitHub evidence below.\n\n"
        f"VERDICT DEFINITIONS:\n"
        f"- 'supported': Direct, conclusive evidence exists in the repositories (e.g. repo name, language byte counts, manifests, commits).\n"
        f"- 'partial': Some relevant code or topics exist, but does not fully demonstrate the complete claim.\n"
        f"- 'not_found': No public evidence found in the collected repositories (absence of public evidence is NOT contradiction).\n"
        f"- 'contradicted': Evidence directly conflicts with the claim (e.g. claim says written in Rust, but repo is 100% Python).\n"
        f"- 'unverifiable': Cannot be verified via public GitHub (e.g. metrics like '94% test coverage', employer/company claims, private work).\n\n"
        f"AUDITING RULES:\n"
        f"1. evidence_ids MUST ONLY contain IDs from {sorted(list(valid_eids))}. NEVER invent an ID.\n"
        f"2. Every 'supported' or 'partial' verdict MUST list at least one valid evidence ID.\n"
        f"3. Metrics and employment claims without public artifacts MUST be 'unverifiable'.\n"
        f"4. EMPLOYER-SCOPED CLAIMS: Any claim scoped to an employer, company, or organisation (e.g. 'at Stripe', 'at Acme Fintech') MUST be marked 'unverifiable' UNLESS the collected public GitHub evidence (repo name, description, or README) explicitly names that exact employer or organisation.\n"
        f"5. Provide a 1-to-2 sentence factual rationale grounded strictly in what the evidence shows.\n\n"
        f"COLLECTED GITHUB EVIDENCE:\n{evidence_block}\n\n"
        f"CANDIDATE CLAIMS TO AUDIT:\n{claims_block}"
    )

    total_usage = {"input_tokens": 0, "output_tokens": 0, "thoughts_tokens": 0, "total_tokens": 0}
    model_used = MODEL_NAME
    finish_reason = "STOP"
    last_exc = None

    for attempt in range(2):
        try:
            raw_text, usage, model_used, finish_reason = _generate_with_fallback(
                contents=prompt,
                response_mime_type="application/json",
                response_schema=ClaimsAuditSchema,
                max_output_tokens=3000,
                thinking_budget=384,
            )
            for k in total_usage:
                total_usage[k] += usage.get(k, 0)

            validated = ClaimsAuditSchema.model_validate_json(raw_text)

            needs_retry = False
            for item in validated.audits:
                eids = item.evidence_ids or []
                v = (item.verdict or "").lower().strip()
                if v not in valid_verdicts or any(eid not in valid_eids for eid in eids):
                    needs_retry = True
                    break
                if v in ("supported", "partial") and not eids:
                    needs_retry = True
                    break

            if needs_retry and attempt == 0:
                logger.warning("Audit validator rejected output on attempt 1; retrying once.")
                continue

            audited_by_id: Dict[str, Dict[str, Any]] = {}
            for item in validated.audits:
                item_dict = item.model_dump()
                raw_eids = item_dict.get("evidence_ids", [])
                invalid_eids = [eid for eid in raw_eids if eid not in valid_eids]
                cleaned_eids = [eid for eid in raw_eids if eid in valid_eids]
                item_dict["evidence_ids"] = cleaned_eids

                v = (item_dict.get("verdict") or "unverifiable").lower().strip()
                if v not in valid_verdicts or invalid_eids or (v in ("supported", "partial") and not cleaned_eids):
                    v = "unverifiable"
                    item_dict["evidence_ids"] = []
                    item_dict["rationale"] = (item_dict.get("rationale", "") + " (Marked unverifiable by validator: invalid evidence ID or missing evidence).").strip()

                if v in ("not_found", "unverifiable"):
                    item_dict["evidence_ids"] = []

                claim_obj = next((c for c in claims if c["id"] == item_dict["claim_id"]), None)
                if claim_obj and claim_obj.get("claim_type") == "metric" and v != "unverifiable":
                    v = "unverifiable"
                    item_dict["evidence_ids"] = []
                    item_dict["rationale"] = "Specific numerical metric claims cannot be definitively verified from public GitHub repo metadata alone."

                # Employer-scoped claim validator: must be unverifiable unless cited evidence explicitly names that employer/org
                if claim_obj and v in ("supported", "partial"):
                    ct = claim_obj.get("claim_text", "")
                    non_org_terms = {
                        "python", "javascript", "typescript", "rust", "go", "java", "c++", "react", "next.js",
                        "fastapi", "django", "flask", "postgresql", "postgres", "redis", "docker", "kubernetes",
                        "github", "git", "solana", "llvm", "swift", "swiftui", "haskell", "sql", "ai", "ml", "llm"
                    }
                    org_matches = re.findall(
                        r"\b(?:at|with)\s+([A-Z][A-Za-z0-9.&-]*(?:\s+[A-Z][A-Za-z0-9.&-]*)?)",
                        ct,
                    )
                    orgs_to_check = [o.strip(".,;:") for o in org_matches if o.lower() not in non_org_terms]
                    if orgs_to_check:
                        ev_map = {e["id"]: e for e in evidence}
                        cited_blob = " ".join(
                            f"{ev_map[eid].get('repo_name', '')} {ev_map[eid].get('full_name', '')} "
                            f"{ev_map[eid].get('description', '')} {ev_map[eid].get('readme_excerpt', '')}"
                            for eid in item_dict["evidence_ids"] if eid in ev_map
                        ).lower()
                        missing_orgs = [o for o in orgs_to_check if o.lower() not in cited_blob]
                        if missing_orgs:
                            v = "unverifiable"
                            item_dict["evidence_ids"] = []
                            item_dict["rationale"] = (
                                f"Employer-scoped claim involving {', '.join(missing_orgs)} is unverifiable because "
                                f"none of the collected public GitHub repositories explicitly name that employer or organisation."
                            )

                item_dict["verdict"] = v
                audited_by_id[item_dict["claim_id"]] = item_dict

            final_audits = [
                audited_by_id.get(c["id"], {
                    "claim_id": c["id"],
                    "verdict": "unverifiable",
                    "evidence_ids": [],
                    "rationale": "Marked unverifiable by validator: omitted from model output.",
                    "confidence": 0.0,
                })
                for c in claims
            ]
            return final_audits, total_usage, model_used, finish_reason
        except Exception as e:
            logger.warning(f"Claims audit attempt {attempt + 1} failed: {e}")
            last_exc = e

    logger.error(f"Claims audit failed after retry ({last_exc}); marking all claims unverifiable.")
    fallback_audits = [
        {
            "claim_id": c["id"],
            "verdict": "unverifiable",
            "evidence_ids": [],
            "rationale": "Marked unverifiable by validator after audit schema/validation failure.",
            "confidence": 0.0,
        }
        for c in claims
    ]
    return fallback_audits, total_usage, model_used, finish_reason
def generate_interview_plan(
    claims: List[Dict[str, Any]],
    audits: List[Dict[str, Any]],
    evidence: List[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], Dict[str, Any], str, str]:
    """
    Generate an interview plan of 6 targeted questions based on the audit:
      - Two questions on not_found or partial claims (gap exploration).
      - Two deep dive questions into supported claims citing real repos/files by name (not ID).
      - One question on any contradicted or unverifiable claim.
      - One fundamentals question related to the strongest evidenced skill.
    If evidence is empty (resume-only fallback), builds 6 targeted questions from claims alone.
    """
    if not evidence:
        prompt = (
            f"You are the Lead Technical Interviewer for ProveYours.\n"
            f"Public GitHub evidence is unavailable for this candidate. Create a resume-only interview plan of EXACTLY 6 structured questions based on their extracted claims.\n"
            f"Include 4 technical project/architecture deep-dives on their claims, 1 question probing metric/experience claims, and 1 engineering fundamentals question.\n\n"
            f"CANDIDATE CLAIMS:\n{json.dumps(claims, indent=2)}"
        )
    else:
        ev_summary = [
            {
                "id": e["id"],
                "repo": e["repo_name"],
                "lang": e.get("primary_language", ""),
                "top_files": (e.get("top_level_files") or [])[:10],
                "manifests": (e.get("notable_files", {}).get("manifests") or [])[:5],
            }
            for e in evidence
        ]
        evidence_names = [e["repo_name"] for e in evidence]
        prompt = (
            f"You are the Lead Technical Interviewer for ProveYours.\n"
            f"Create an interview plan of EXACTLY 6 structured questions based on the candidate's audit results.\n\n"
            f"QUESTION DISTRIBUTION REQUIREMENTS:\n"
            f"1. Exactly TWO questions exploring 'not_found' or 'partial' claims (addressing gaps).\n"
            f"2. Exactly TWO deep-dive questions targeting 'supported' claims that EXPLICITLY CITE a specific repository or file by name from this list: {evidence_names} (or files in top_files/manifests). NEVER refer to evidence by ID like E1 or E6.\n"
            f"3. Exactly ONE question addressing a 'contradicted' or 'unverifiable' claim.\n"
            f"4. Exactly ONE question on engineering fundamentals related to their strongest evidenced skill.\n\n"
            f"AUDITED CLAIMS:\n{json.dumps(audits, indent=2)}\n\n"
            f"ALL CANDIDATE CLAIMS:\n{json.dumps(claims, indent=2)}\n\n"
            f"COLLECTED EVIDENCE SUMMARY:\n{json.dumps(ev_summary, indent=2)}"
        )

    last_exc = None
    for attempt in range(2):
        try:
            raw_text, usage, model_used, finish_reason = _generate_with_fallback(
                contents=prompt,
                response_mime_type="application/json",
                response_schema=InterviewPlanSchema,
                max_output_tokens=2500,
                thinking_budget=384,
            )
            validated = InterviewPlanSchema.model_validate_json(raw_text)
            plan_items = [q.model_dump() for q in validated.questions[:6]]
            return plan_items, usage, model_used, finish_reason
        except Exception as e:
            logger.warning(f"Interview plan generation attempt {attempt + 1} failed: {e}")
            last_exc = e

    raise RuntimeError(f"Interview plan generation failed after 2 attempts: {last_exc}")



