#!/usr/bin/env python3
"""Import one pack repo into packs/<id>/ of this repository, without git history.

    python scripts/import_pack.py <pack-id> [<pack-id> ...]
    python scripts/import_pack.py --all [--skip-existing]

What it does for each pack (the repo is found from packs.json repoUrl):
  1. shallow-clones the default branch and copies the tree into packs/<id>/ (no .git, .github,
     per-pack LICENSE, node_modules or build output; the repo root LICENSE covers every pack)
  2. rewrites the old repo's Pages and GitHub URLs, clone/cd steps and absolute paths to this repo
  3. Next.js packs: the hosted example's base path comes from the build (NEXT_PUBLIC_BASE_PATH,
     set from PAGES_BASE_PATH by scripts/build-hosted-example.mjs) and docs/try is gitignored
  4. adds the pack's CODEOWNERS line and points its packs.json entry and README row here
  5. prints anything it could not resolve so a person can finish it
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://sfc-gh-ooral.github.io/snow-packs"
REPO = "https://github.com/sfc-gh-ooral/snow-packs"
BACKUP_OWNER = "@sfc-gh-ooral"
TEXT_SUFFIXES = {".html", ".htm", ".md", ".txt", ".json", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".css", ".py",
                 ".sql", ".toml", ".yml", ".yaml", ".cfg", ".ini", ".sh", ".svg", ".ipynb", ".example"}
SKIP_DIRS = {".git", ".github", "node_modules", ".next", "out", "__pycache__", ".pytest_cache", ".venv", ".api-parked"}
SKIP_FILES = {".DS_Store", "LICENSE", "LICENSE.md", "LICENSE.txt"}
BASE_EXPR = '(process.env.NEXT_PUBLIC_BASE_PATH ?? "/try")'


def run(cmd, cwd=None, retries=4):
    """Run a command, retrying transient GitHub errors (502/503, dropped connections)."""
    import time
    for attempt in range(retries):
        try:
            return subprocess.run(cmd, cwd=cwd, check=True, capture_output=True, text=True).stdout
        except subprocess.CalledProcessError as error:
            transient = any(code in (error.stderr or "") for code in ("502", "503", "504", "Could not resolve", "Connection", "timed out"))
            if attempt == retries - 1 or not transient:
                raise
            time.sleep(3 * (attempt + 1))


def catalog():
    return json.loads((ROOT / "packs.json").read_text(encoding="utf-8"))


def old_location(pack):
    m = re.match(r"https://github\.com/([^/]+)/([^/]+)$", pack["repoUrl"])
    return (m.group(1), m.group(2)) if m else None


def copy_tree(src, dest, pid):
    next_pack = any(src.glob("next.config.*"))
    for path in sorted(src.rglob("*")):
        rel = path.relative_to(src)
        parts = rel.parts
        if any(part in SKIP_DIRS for part in parts) or path.name in SKIP_FILES and len(parts) == 1:
            continue
        if path.name == ".DS_Store" or path.name.endswith(".tsbuildinfo"):
            continue
        if path.name in {".nojekyll", "404.html"} and len(parts) <= 2:
            continue  # only meaningful at the root of a Pages site; the monorepo root has its own
        if next_pack and parts[:2] == ("docs", "try"):
            continue  # built in CI with the right base path
        if parts[0] == ".env" or (path.name.startswith(".env") and path.name != ".env.example"):
            continue
        if path.is_dir():
            continue
        target = dest / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, target)
    return next_pack


def is_text(path):
    return path.suffix.lower() in TEXT_SUFFIXES or path.name in {".gitignore", ".env.example"}


def rewrite_urls(folder, pid, owner, repo):
    o, r = re.escape(owner), re.escape(repo)
    rules = [
        (rf"https://{o}\.github\.io/{r}", f"{SITE}/packs/{pid}"),
        (rf"https://github\.com/{o}/{r}/blob/main/LICENSE(?:\.md|\.txt)?", f"{REPO}/blob/main/LICENSE"),
        (rf"https://github\.com/{o}/{r}/(blob|tree)/main/", rf"{REPO}/\1/main/packs/{pid}/"),
        (rf"git clone https://github\.com/{o}/{r}(?:\.git)?", f"git clone {REPO}"),
        (rf"https://github\.com/{o}/{r}\.git", f"{REPO}.git"),
        (rf"https://github\.com/{o}/{r}(?![\w.-])", f"{REPO}/tree/main/packs/{pid}"),
        (rf"\bcd {r}\b", f"cd snow-packs/packs/{pid}"),
        (rf"github\.com/{o}/{r}(?![\w.-])", f"github.com/sfc-gh-ooral/snow-packs/tree/main/packs/{pid}"),
        (rf"`/{r}/try`", f"`/snow-packs/packs/{pid}/try`"),
        # Anything that still names the old repo: its path on Pages, then the bare name.
        (rf"/{r}/try(?![\w-])", f"/snow-packs/packs/{pid}/try"),
        (rf"/{r}(?![\w.-])", f"/snow-packs/packs/{pid}"),
        (rf"(?<![\w-]){r}(?![\w-])", pid),
    ]
    changed, leftovers = [], []
    for path in folder.rglob("*"):
        if not path.is_file() or not is_text(path):
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        new = text
        for pattern, repl in rules:
            new = re.sub(pattern, repl, new)
        if new != text:
            path.write_text(new, encoding="utf-8")
            changed.append(str(path.relative_to(folder)))
    return changed


def patch_next(folder, pid, repo):
    """Make the hosted example's base path a build input. Returns (patched files, problems)."""
    base_lit = rf"""(?P<q>["'`])/{re.escape(repo)}/try(?P=q)"""
    patched, problems = [], []
    for path in folder.rglob("*"):
        if not path.is_file() or path.suffix not in {".ts", ".tsx", ".js", ".mjs", ".cjs"}:
            continue
        if "node_modules" in path.parts or path.parts[-2:-1] == ("try",) or "docs" in path.relative_to(folder).parts[:1]:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        new = re.sub(base_lit, BASE_EXPR, text)
        if new != text:
            path.write_text(new, encoding="utf-8")
            patched.append(str(path.relative_to(folder)))
    # Navigation code that strips the old base path with a regex literal, e.g. /^\/sfguide-x\/try/
    regex_old = "/^\\/" + repo + "\\/try/"
    regex_new = "new RegExp('^' + (process.env.NEXT_PUBLIC_BASE_PATH ?? '/try'))"
    for path in folder.rglob("*"):
        if (path.is_file() and path.suffix in {".ts", ".tsx", ".js", ".mjs"} and "node_modules" not in path.parts
                and path.relative_to(folder).parts[:1] != ("docs",)):
            text = path.read_text(encoding="utf-8", errors="ignore")
            if regex_old in text:
                path.write_text(text.replace(regex_old, regex_new), encoding="utf-8")
                patched.append(str(path.relative_to(folder)))
    script = folder / "scripts" / "build-hosted-example.mjs"
    if script.exists():
        text = script.read_text(encoding="utf-8")
        if "NEXT_PUBLIC_BASE_PATH" not in text:
            m = re.search(r"env:\s*\{\s*\.\.\.process\.env,\s*NEXT_PUBLIC_HOSTED_EXAMPLE:\s*(?P<q>[\"'])true(?P=q)\s*\}", text)
            if m:
                q = m.group("q")
                text = text.replace(m.group(0),
                                    f'env: {{ ...process.env, NEXT_PUBLIC_HOSTED_EXAMPLE: {q}true{q}, '
                                    f'NEXT_PUBLIC_BASE_PATH: (process.env.PAGES_BASE_PATH ?? "/try").replace(/\\/$/, "") }}')
                script.write_text(text, encoding="utf-8")
                patched.append("scripts/build-hosted-example.mjs")
            else:
                problems.append("build-hosted-example.mjs: env block not recognised")
    else:
        problems.append("no scripts/build-hosted-example.mjs")
    ignore = folder / ".gitignore"
    text = ignore.read_text(encoding="utf-8") if ignore.exists() else ""
    if "/docs/try/" not in text:
        ignore.write_text(text.rstrip("\n") + "\n\n# hosted example is built in CI with the Pages base path\n/docs/try/\n", encoding="utf-8")
        patched.append(".gitignore")
    return patched, problems


def prune_card_images(stage):
    """Card images live in this repo's assets/packs. Drop a pack's own copy (docs/catalog, docs/images/card)
    unless one of its pages still refers to that folder."""
    text = ""
    for path in stage.rglob("*"):
        if path.is_file() and path.suffix in {".html", ".css", ".js", ".mjs", ".md"} and "node_modules" not in path.parts:
            text += path.read_text(encoding="utf-8", errors="ignore")
    for folder, needle in ((stage / "docs" / "catalog", "catalog/"), (stage / "docs" / "images" / "card", "images/card/")):
        if folder.is_dir() and needle not in text:
            shutil.rmtree(folder)


def rename_package(folder, pid):
    """Give package.json / package-lock.json the pack id as name (the old repo name is gone)."""
    manifest = folder / "package.json"
    if not manifest.is_file():
        return
    old = json.loads(manifest.read_text(encoding="utf-8")).get("name")
    if not old or old == pid:
        return
    for name in ("package.json", "package-lock.json"):
        path = folder / name
        if path.is_file():
            text = path.read_text(encoding="utf-8")
            path.write_text(text.replace(f'"name": "{old}"', f'"name": "{pid}"'), encoding="utf-8")


def owners_for(old_repo_dir, owner):
    co = old_repo_dir / ".github" / "CODEOWNERS"
    handles = []
    if co.exists():
        for line in co.read_text(encoding="utf-8").splitlines():
            if line.strip() and not line.lstrip().startswith("#"):
                handles += re.findall(r"@[\w-]+(?:/[\w-]+)?", line)
    handles = list(dict.fromkeys(handles)) or [f"@{owner}"]
    if len(handles) < 2:
        handles.append(BACKUP_OWNER if BACKUP_OWNER not in handles else "@sfc-gh-ccordeiro")
    return handles


def update_codeowners(pid, handles):
    path = ROOT / ".github" / "CODEOWNERS"
    lines = path.read_text(encoding="utf-8").splitlines()
    lines = [l for l in lines if not l.startswith(f"/packs/{pid}/")]
    lines.append(f"/packs/{pid}/ " .ljust(46) + " ".join(handles))
    head = [l for l in lines if not l.startswith("/packs/")]
    packs = sorted(l for l in lines if l.startswith("/packs/"))
    path.write_text("\n".join(head).rstrip("\n") + "\n" + "\n".join(packs) + "\n", encoding="utf-8")


def update_catalog(pid, old_pages, old_repo_url):
    """Point the catalog entry and README row at the monorepo. Matches whole URLs only, so a repo whose
    name is a prefix of another's cannot damage it."""
    def swap(text):
        text = re.sub(re.escape(old_pages) + r"/try/", f"{SITE}/packs/{pid}/try/", text)
        text = re.sub(re.escape(old_pages) + r"(?![\w.-])/?", f"{SITE}/packs/{pid}/", text)
        return re.sub(re.escape(old_repo_url) + r"(?![\w.-])", f"{REPO}/tree/main/packs/{pid}", text)
    for name in ("packs.json", "README.md"):
        path = ROOT / name
        path.write_text(swap(path.read_text(encoding="utf-8")), encoding="utf-8")


def remaining_refs(folder, owner, repo):
    pat = re.compile(rf"{re.escape(repo)}|github\.io/{re.escape(repo)}")
    hits = {}
    for path in folder.rglob("*"):
        if path.is_file() and is_text(path) and "node_modules" not in path.parts:
            n = len(pat.findall(path.read_text(encoding="utf-8", errors="ignore")))
            if n:
                hits[str(path.relative_to(folder))] = n
    return hits


def import_pack(pack, force=False, source=None):
    pid = pack["id"]
    loc = tuple(source.split("/", 1)) if source else old_location(pack)
    if not loc:
        return {"id": pid, "status": "skipped: repoUrl is not a standalone repo"}
    owner, repo = loc
    dest = ROOT / "packs" / pid
    if dest.exists() and not force:
        return {"id": pid, "status": "skipped: already imported"}
    with tempfile.TemporaryDirectory() as tmp:
        clone = Path(tmp) / "src"
        run(["gh", "repo", "clone", f"{owner}/{repo}", str(clone), "--", "-q", "--depth", "1"])
        sha = run(["git", "rev-parse", "HEAD"], cwd=clone).strip()
        try:
            source = run(["gh", "api", f"repos/{owner}/{repo}/pages", "--jq", ".source.path"]).strip()
        except subprocess.CalledProcessError:
            source = "/docs"
        stage = Path(tmp) / "stage"  # build the whole import here; replace the real folder only if it all worked
        next_pack = copy_tree(clone, stage, pid)
        (stage / ".pages-source").write_text("root\n" if source in ("/", "") else "docs\n", encoding="utf-8")
        handles = owners_for(clone, owner)
        # Base-path patches first: they match the old repo name literally, which the URL rewrite below would change.
        patched, problems = (patch_next(stage, pid, repo) if next_pack else ([], []))
        changed = rewrite_urls(stage, pid, owner, repo)
        rename_package(stage, pid)
        prune_card_images(stage)
        publish = (stage / ".pages-source").read_text(encoding="utf-8").strip()
        if not ((stage if publish == "root" else stage / "docs") / "index.html").is_file():
            problems.append(f"no index.html where the old repo published from ({publish})")
        leftovers = remaining_refs(stage, owner, repo)
        if dest.exists():
            shutil.rmtree(dest)
        dest.parent.mkdir(exist_ok=True)
        shutil.copytree(stage, dest)
    update_codeowners(pid, handles)
    update_catalog(pid, f"https://{owner}.github.io/{repo}", pack["repoUrl"])
    return {"id": pid, "status": "imported", "from": f"{owner}/{repo}@{sha[:7]}", "next": next_pack, "publish": publish,
            "owners": handles, "rewritten": len(changed), "patched": patched, "problems": problems,
            "leftover_refs": leftovers}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="*")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--force", action="store_true", help="replace an already imported folder")
    parser.add_argument("--from", dest="source", default="", help="old repo as owner/name, to re-import a pack already in the catalog")
    parser.add_argument("--report", default="")
    args = parser.parse_args()
    packs = {p["id"]: p for p in catalog()}
    ids = list(packs) if args.all else args.ids
    unknown = [i for i in ids if i not in packs]
    if unknown:
        sys.exit(f"unknown pack ids: {unknown}")
    results = []
    for pid in ids:
        pack = next(p for p in catalog() if p["id"] == pid)  # re-read: earlier imports edit packs.json
        try:
            result = import_pack(pack, args.force, args.source or None)
        except subprocess.CalledProcessError as error:
            result = {"id": pid, "status": f"FAILED: {(error.stderr or '').strip()[:200]}"}
        results.append(result)
        flag = "" if result["status"] == "imported" and not result.get("problems") and not result.get("leftover_refs") else "  <-- review"
        print(f"{pid:42} {result['status'][:60]}{flag}", flush=True)
    if args.report:
        Path(args.report).write_text(json.dumps(results, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
