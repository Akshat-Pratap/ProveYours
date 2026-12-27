import os
import json
import base64
import logging
import urllib.request
import urllib.error
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
load_dotenv()

logger = logging.getLogger("proveyours.github")

GITHUB_API_BASE = "https://api.github.com"
CACHE_DURATION_HOURS = 24


def _github_request(url: str) -> Tuple[Optional[Any], Optional[Dict[str, str]], Optional[str]]:
    headers = {
        "User-Agent": "ProveYours-Auditor",
        "Accept": "application/vnd.github.v3+json",
    }
    github_token = os.getenv("GITHUB_TOKEN")
    if github_token:
        headers["Authorization"] = f"Bearer {github_token}"

    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            resp_headers = dict(resp.headers)
            body = resp.read().decode("utf-8")
            data = json.loads(body) if body else {}
            return data, resp_headers, None
    except urllib.error.HTTPError as he:
        reset_time = he.headers.get("X-RateLimit-Reset")
        remaining = he.headers.get("X-RateLimit-Remaining")
        reset_msg = ""
        if reset_time:
            try:
                dt = datetime.fromtimestamp(int(reset_time), tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
                reset_msg = f" (Rate limit resets at {dt})"
            except Exception:
                pass

        if he.code == 404:
            return None, dict(he.headers), "GitHub user or resource not found."
        elif he.code == 403 and (remaining == "0" or "rate limit" in str(he.reason).lower()):
            return None, dict(he.headers), f"GitHub API rate limit exceeded.{reset_msg}"
        elif he.code == 403:
            return None, dict(he.headers), f"GitHub API access forbidden: {he.reason}.{reset_msg}"
        else:
            return None, dict(he.headers), f"GitHub API error {he.code}: {he.reason}."
    except Exception as e:
        return None, None, f"Network error connecting to GitHub: {str(e)}"



def collect_github_evidence(username: str) -> Dict[str, Any]:
    clean_username = username.strip()
    if not clean_username:
        return {"error": "Username cannot be empty.", "evidence": []}

    user_url = f"{GITHUB_API_BASE}/users/{clean_username}"
    user_data, user_headers, err = _github_request(user_url)
    if err:
        return {"error": err, "evidence": []}

    public_repos_count = user_data.get("public_repos", 0)
    if public_repos_count == 0:
        return {
            "error": None,
            "message": f"User '{clean_username}' exists but has 0 public repositories.",
            "evidence": []
        }

    repos_url = f"{GITHUB_API_BASE}/users/{clean_username}/repos?sort=pushed&per_page=30"
    repos_data, _, err = _github_request(repos_url)
    if err or not isinstance(repos_data, list):
        return {"error": err or "Failed to list repositories.", "evidence": []}

    non_forks = [r for r in repos_data if not r.get("fork")]
    forks = [r for r in repos_data if r.get("fork")]
    selected_repos = (non_forks + forks)[:8]

    evidence_list: List[Dict[str, Any]] = []
    fetched_at = datetime.now(timezone.utc).isoformat()

    for idx, repo in enumerate(selected_repos, start=1):
        eid = f"E{idx}"
        repo_name = repo.get("name", "")
        repo_full_name = repo.get("full_name", f"{clean_username}/{repo_name}")
        html_url = repo.get("html_url", f"https://github.com/{repo_full_name}")
        default_branch = repo.get("default_branch", "main")

        langs_url = f"{GITHUB_API_BASE}/repos/{repo_full_name}/languages"
        langs_data, _, _ = _github_request(langs_url)
        languages_dict = langs_data if isinstance(langs_data, dict) else {}

        readme_url = f"{GITHUB_API_BASE}/repos/{repo_full_name}/readme"
        readme_data, _, _ = _github_request(readme_url)
        readme_text = ""
        if isinstance(readme_data, dict) and "content" in readme_data:
            try:
                decoded = base64.b64decode(readme_data["content"]).decode("utf-8", errors="ignore")
                readme_text = decoded[:2000].strip()
            except Exception:
                readme_text = ""

        commits_url = f"{GITHUB_API_BASE}/repos/{repo_full_name}/commits?author={clean_username}&per_page=20"
        commits_data, _, _ = _github_request(commits_url)
        commits_list = []
        if isinstance(commits_data, list):
            for c in commits_data:
                commit_info = c.get("commit", {})
                author_info = commit_info.get("author", {})
                commits_list.append({
                    "date": author_info.get("date", ""),
                    "message": (commit_info.get("message", "") or "").split("\n")[0][:120],
                })

        tree_url = f"{GITHUB_API_BASE}/repos/{repo_full_name}/git/trees/{default_branch}?recursive=1"
        tree_data, _, _ = _github_request(tree_url)
        if not tree_data or "tree" not in tree_data:
            contents_url = f"{GITHUB_API_BASE}/repos/{repo_full_name}/contents"
            contents_data, _, _ = _github_request(contents_url)
            tree_entries = [item.get("name") for item in contents_data] if isinstance(contents_data, list) else []
            all_paths = tree_entries
        else:
            all_paths = [t.get("path", "") for t in tree_data.get("tree", []) if isinstance(t, dict)]
            tree_entries = [p for p in all_paths if "/" not in p]

        notable_files = {
            "has_tests": any("test" in p.lower() for p in all_paths),
            "has_ci": any(".github/workflows" in p.lower() for p in all_paths),
            "has_dockerfile": any("dockerfile" in p.lower() for p in all_paths),
            "manifests": [
                p for p in all_paths if any(
                    p.lower().endswith(m) for m in [
                        "requirements.txt", "package.json", "cargo.toml", "go.mod", "pyproject.toml", "pom.xml"
                    ]
                )
            ][:5],
        }

        lang_summary = ", ".join([f"{k} ({v} bytes)" for k, v in list(languages_dict.items())[:4]]) or repo.get("language") or "None"
        summary = (
            f"Repository: {repo_name} | Primary Language: {repo.get('language') or 'None'} | "
            f"Languages: {lang_summary} | Last Push: {repo.get('pushed_at', '')} | "
            f"Commits by user: {len(commits_list)} | "
            f"Notable: Tests={notable_files['has_tests']}, CI={notable_files['has_ci']}, Docker={notable_files['has_dockerfile']} | "
            f"Manifests: {', '.join(notable_files['manifests']) or 'None'}"
        )

        item = {
            "id": eid,
            "repo_name": repo_name,
            "full_name": repo_full_name,
            "description": repo.get("description") or "",
            "topics": repo.get("topics") or [],
            "primary_language": repo.get("language") or "",
            "languages": languages_dict,
            "last_push": repo.get("pushed_at") or "",
            "readme_excerpt": readme_text,
            "commits": commits_list,
            "top_level_files": tree_entries[:15],
            "notable_files": notable_files,
            "source_url": html_url,
            "summary": summary,
            "fetched_at": fetched_at,
        }
        evidence_list.append(item)

    return {
        "username": clean_username,
        "repo_count": len(evidence_list),
        "fetched_at": fetched_at,
        "evidence": evidence_list,
    }

