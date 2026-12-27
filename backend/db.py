import os
import asyncio
from datetime import datetime, timezone, timedelta

from typing import Optional, Dict, Any, List
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

_client: Optional[Client] = None


def get_db_client() -> Client:
    """Return singleton Supabase client using service role key."""
    global _client
    if _client is None:
        if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
            raise RuntimeError("SUPABASE_URL or SUPABASE_SERVICE_KEY is missing in environment")
        _client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
    return _client


# --- Users ---

def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    client = get_db_client()
    res = client.table("users").select("*").eq("email", email.lower().strip()).limit(1).execute()
    return res.data[0] if res.data else None


def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    client = get_db_client()
    res = client.table("users").select("*").eq("id", str(user_id)).limit(1).execute()
    return res.data[0] if res.data else None


def create_user(email: str, password_hash: str, name: str) -> Dict[str, Any]:
    client = get_db_client()
    row = {
        "email": email.lower().strip(),
        "password_hash": password_hash,
        "name": name.strip(),
        "phone": "",
        "college": "",
        "job_preference": "",
        "blueprint": "",
    }
    res = client.table("users").insert(row).execute()
    return res.data[0]


def update_user_profile(
    user_id: str,
    name: str,
    phone: str,
    college: str,
    job_preference: str,
    password_hash: Optional[str] = None,
) -> Dict[str, Any]:
    client = get_db_client()
    updates: Dict[str, Any] = {
        "name": name.strip(),
        "phone": phone.strip(),
        "college": college.strip(),
        "job_preference": job_preference.strip(),
    }
    if password_hash:
        updates["password_hash"] = password_hash
    res = client.table("users").update(updates).eq("id", str(user_id)).execute()
    return res.data[0]


def update_user_blueprint(user_id: str, blueprint: str) -> Dict[str, Any]:
    client = get_db_client()
    res = client.table("users").update({"blueprint": blueprint}).eq("id", str(user_id)).execute()
    return res.data[0]


# --- Interview Sessions & Turns ---

def get_or_create_active_session(user_id: str, role: str = "General SWE") -> Dict[str, Any]:
    client = get_db_client()
    res = (
        client.table("interview_sessions")
        .select("*")
        .eq("user_id", str(user_id))
        .eq("status", "active")
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    if res.data:
        return res.data[0]
    new_session = {"user_id": str(user_id), "role": role, "status": "active", "turn_count": 0}
    res = client.table("interview_sessions").insert(new_session).execute()
    return res.data[0]


def close_active_sessions(user_id: str) -> None:
    client = get_db_client()
    client.table("interview_sessions").update({"status": "completed"}).eq("user_id", str(user_id)).eq("status", "active").execute()

def get_session_by_id(session_id: str) -> Optional[Dict[str, Any]]:
    client = get_db_client()
    res = client.table("interview_sessions").select("*").eq("id", str(session_id)).limit(1).execute()
    return res.data[0] if res.data else None


def close_session(session_id: str) -> None:
    client = get_db_client()
    client.table("interview_sessions").update({"status": "completed"}).eq("id", str(session_id)).execute()


def get_session_turns(session_id: str) -> List[Dict[str, Any]]:
    client = get_db_client()
    res = (
        client.table("turns")
        .select("*")
        .eq("session_id", str(session_id))
        .order("turn_order", desc=False)
        .execute()
    )
    return res.data or []


def record_turn(
    session_id: str,
    role: str,
    content: str,
    turn_order: int,
    model_used: Optional[str] = None,
    user_id: Optional[str] = None,
    tokens: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    client = get_db_client()
    row: Dict[str, Any] = {
        "session_id": str(session_id),
        "role": role,
        "content": content,
        "turn_order": turn_order,
    }
    if model_used:
        row["model_used"] = model_used

    stored_in_turns = False
    try:
        res = client.table("turns").insert(row).execute()
        stored_in_turns = True
    except Exception:
        if "model_used" in row:
            del row["model_used"]
        res = client.table("turns").insert(row).execute()

    turn_row = res.data[0]
    client.table("interview_sessions").update({"turn_count": turn_order}).eq("id", str(session_id)).execute()

    # Guarantee chat call model_used & token persistence even if turns table lacks model_used column
    if model_used and user_id and not stored_in_turns:
        client.table("audits").insert({
            "user_id": str(user_id),
            "status": "chat_call_log",
            "summary": f"Chat turn {turn_order} ({model_used})",
            "metadata": {
                "session_id": str(session_id),
                "turn_id": str(turn_row["id"]),
                "turn_order": turn_order,
                "model_used": model_used,
                "tokens": tokens or {},
            },
        }).execute()

    return turn_row



# --- Reports ---

def get_user_reports(user_id: str) -> List[Dict[str, Any]]:
    client = get_db_client()
    res = (
        client.table("reports")
        .select("*")
        .eq("user_id", str(user_id))
        .order("created_at", desc=True)
        .execute()
    )
    return res.data or []


def save_report(
    user_id: str,
    session_id: Optional[str],
    title: str,
    overall_score: int,
    content: Dict[str, Any],
    model_used: Optional[str] = None
) -> Dict[str, Any]:
    client = get_db_client()
    # Store model_used inside content jsonb so it is guaranteed persisted across all schemas
    if model_used and isinstance(content, dict):
        content["model_used"] = model_used

    row: Dict[str, Any] = {
        "user_id": str(user_id),
        "session_id": str(session_id) if session_id else None,
        "title": title,
        "overall_score": overall_score,
        "content": content,
    }
    if model_used:
        row["model_used"] = model_used

    try:
        res = client.table("reports").insert(row).execute()
    except Exception:
        # Fallback if column not yet added to DB
        if "model_used" in row:
            del row["model_used"]
            res = client.table("reports").insert(row).execute()

    return res.data[0]

# --- Audits & Evidence ---

def get_cached_github_evidence(user_id: str, username: str) -> Optional[List[Dict[str, Any]]]:
    """Retrieve evidence from audits metadata if cached within 24 hours."""
    client = get_db_client()
    res = (
        client.table("audits")
        .select("*")
        .eq("user_id", str(user_id))
        .eq("status", "github_evidence_cached")
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    if not res.data:
        return None

    audit_row = res.data[0]
    meta = audit_row.get("metadata", {})
    if meta.get("github_username", "").lower() != username.lower():
        return None

    created_at_str = audit_row.get("created_at")
    if created_at_str:
        try:
            created_at = datetime.fromisoformat(created_at_str.replace("Z", "+00:00"))
            if datetime.now(timezone.utc) - created_at < timedelta(hours=24):
                return meta.get("evidence", [])
        except Exception:
            pass
    return None


def cache_github_evidence(user_id: str, username: str, evidence_list: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Store collected GitHub evidence in audits metadata with a 24-hour cache entry."""
    client = get_db_client()
    row = {
        "user_id": str(user_id),
        "status": "github_evidence_cached",
        "summary": f"Cached {len(evidence_list)} GitHub evidence items for {username}",
        "metadata": {
            "github_username": username,
            "evidence": evidence_list,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        },
    }
    res = client.table("audits").insert(row).execute()
    return res.data[0]


def store_evidence_records(claim_id: str, evidence_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Insert evidence items linking to claim_id in the evidence table."""
    client = get_db_client()
    rows = []
    for item in evidence_items:
        rows.append({
            "claim_id": str(claim_id),
            "source_type": "github",
            "source_url": item.get("source_url", ""),
            "summary": item.get("summary", ""),
            "verified": True,
        })
    if not rows:
        return []
    res = client.table("evidence").insert(rows).execute()
    return res.data or []


def get_user_claims(user_id: str) -> List[Dict[str, Any]]:
    client = get_db_client()
    res = client.table("claims").select("*").eq("user_id", str(user_id)).order("created_at", desc=False).execute()
    return res.data or []


def store_claims(user_id: str, claims: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    client = get_db_client()
    rows = []
    for c in claims:
        rows.append({
            "user_id": str(user_id),
            "title": f"{c.get('id', '')}: {c.get('claim_text', '')[:100]}",
            "claim_type": c.get("claim_type", "skill"),
            "description": c.get("claim_text", ""),
            "confidence": 1.0,
        })
    res = client.table("claims").insert(rows).execute()
    return res.data or []

def replace_user_claims(user_id: str, claims: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Replace all stored claims for user_id and return inserted DB rows."""
    client = get_db_client()
    client.table("claims").delete().eq("user_id", str(user_id)).execute()
    if not claims:
        return []
    return store_claims(user_id, claims)


def save_completed_audit(
    user_id: str,
    github_username: str,
    is_own_github: bool,
    github_status: str,
    github_warning: Optional[str],
    claims: List[Dict[str, Any]],
    evidence: List[Dict[str, Any]],
    audits: List[Dict[str, Any]],
    interview_plan: List[Dict[str, Any]],
    token_usage: Dict[str, Any],
    score: int,
    summary: str,
) -> Dict[str, Any]:
    client = get_db_client()
    row = {
        "user_id": str(user_id),
        "status": "completed",
        "score": score,
        "summary": summary,
        "completed_at": datetime.now(timezone.utc).isoformat(),
        "metadata": {
            "github_username": github_username,
            "is_own_github": is_own_github,
            "github_status": github_status,
            "github_warning": github_warning,
            "claims": claims,
            "evidence": evidence,
            "audits": audits,
            "interview_plan": interview_plan,
            "token_usage": token_usage,
        },
    }
    res = client.table("audits").insert(row).execute()
    return res.data[0]


def get_latest_completed_audit(user_id: str) -> Optional[Dict[str, Any]]:
    client = get_db_client()
    res = (
        client.table("audits")
        .select("*")
        .eq("user_id", str(user_id))
        .eq("status", "completed")
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None





def format_user_response(user_row: Dict[str, Any], reports: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    """Shape user dict matching frontend expectations: NO password or password_hash."""
    user_id = str(user_row["id"])
    if reports is None:
        reports = get_user_reports(user_id)
    # Shape reports to match frontend { id, title, content }
    shaped_reports = [
        {"id": str(r["id"]), "title": r["title"], "content": r["content"]}
        for r in reports
    ]
    latest_audit_row = get_latest_completed_audit(user_id)
    latest_audit = None
    if latest_audit_row:
        meta = latest_audit_row.get("metadata", {})
        latest_audit = {
            "audit_id": str(latest_audit_row["id"]),
            "score": latest_audit_row.get("score"),
            "summary": latest_audit_row.get("summary", ""),
            "github_username": meta.get("github_username", ""),
            "is_own_github": meta.get("is_own_github", False),
            "github_status": meta.get("github_status", "fallback_resume_only"),
            "github_warning": meta.get("github_warning"),
            "claims": meta.get("claims", []),
            "evidence": meta.get("evidence", []),
            "audits": meta.get("audits", []),
            "interview_plan": meta.get("interview_plan", []),
        }

    return {
        "id": user_id,
        "name": user_row.get("name", ""),
        "email": user_row.get("email", ""),
        "phone": user_row.get("phone", ""),
        "college": user_row.get("college", ""),
        "job_preference": user_row.get("job_preference", ""),
        "blueprint": user_row.get("blueprint", ""),
        "reports": shaped_reports,
        "latest_audit": latest_audit,
    }
