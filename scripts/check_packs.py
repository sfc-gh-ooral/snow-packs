"""Check every pack in packs.json: links load, and its repo has the files the publishing standard asks for.

Broken links (pagesUrl, demoUrl, repoUrl) exit non-zero. Missing LICENSE, README.md, or BUILD-GUIDE.md
are warnings only. Uses only the standard library; set GITHUB_TOKEN to avoid API rate limits.

    python scripts/check_packs.py
"""

import http.client
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STANDARD_FILES = ["LICENSE", "README.md", "BUILD-GUIDE.md"]
IN_ACTIONS = os.environ.get("GITHUB_ACTIONS") == "true"


def status(url):
    """HTTP status after redirects, or 0 if the request failed. Retries 429, 5xx and dropped connections."""
    code = 0
    for attempt in range(3):
        if attempt:
            time.sleep(2 * attempt)
        code = 0
        for method in ("HEAD", "GET"):  # some hosts reject HEAD or rate-limit it
            request = urllib.request.Request(url, method=method, headers={"User-Agent": "snow-packs-check"})
            try:
                with urllib.request.urlopen(request, timeout=20) as response:
                    return response.status
            except urllib.error.HTTPError as error:
                code = error.code
                if method == "GET" or error.code not in (403, 405, 429) and error.code < 500:
                    break
            except (OSError, http.client.HTTPException):
                code = 0
        if code and code != 429 and code < 500:
            return code
    return code


def repo_files(repo_url):
    """Names in the repo's root directory, or None if the API call failed."""
    owner_repo = repo_url.removeprefix("https://github.com/").strip("/")
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "snow-packs-check"}
    if os.environ.get("GITHUB_TOKEN"):
        headers["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"
    request = urllib.request.Request(f"https://api.github.com/repos/{owner_repo}/contents/", headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return {item["name"] for item in json.load(response)}
    except (OSError, http.client.HTTPException, ValueError):
        return None


MONOREPO_TREE = "https://github.com/sfc-gh-ooral/snow-packs/tree/main/"


def monorepo_folder(repo_url):
    """Folder on disk for a repoUrl that points inside this repository, else None."""
    if repo_url.startswith(MONOREPO_TREE):
        return ROOT / repo_url.removeprefix(MONOREPO_TREE).strip("/")
    return None


def check(pack):
    errors, warnings = [], []
    for key in ("pagesUrl", "demoUrl", "repoUrl"):
        url = pack.get(key)
        if url:
            code = status(url)
            if code != 200:
                errors.append(f"{key} returned {code or 'no response'}: {url}")
    local = monorepo_folder(pack.get("repoUrl", ""))
    if local is not None:
        # Packs inside this repo: check the folder on disk. LICENSE comes from the repo root.
        if not local.is_dir():
            errors.append(f"no folder {local.relative_to(ROOT)} for repoUrl {pack['repoUrl']}")
        else:
            present = {path.name for path in local.iterdir()} | {"LICENSE"}
            warnings += [f"pack folder has no {name}" for name in STANDARD_FILES if name not in present]
    elif pack.get("repoUrl", "").startswith("https://github.com/"):
        files = repo_files(pack["repoUrl"])
        if files is None:
            warnings.append("could not list repo files")
        else:
            warnings += [f"repo has no {name}" for name in STANDARD_FILES if name not in files]
    return pack["id"], errors, warnings


def report(level, pack_id, message):
    print(f"::{level} title={pack_id}::{message}" if IN_ACTIONS else f"{level.upper():7} {pack_id}: {message}")


def main():
    packs = [pack for pack in json.loads((ROOT / "packs.json").read_text()) if not pack.get("workInProgress")]
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(check, packs))
    broken = 0
    for pack_id, errors, warnings in results:
        for message in errors:
            report("error", pack_id, message)
        for message in warnings:
            report("warning", pack_id, message)
        broken += bool(errors)
    print(f"{len(packs)} packs checked: {broken} with broken links, "
          f"{sum(bool(w) for _, _, w in results)} with standard warnings.")
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
