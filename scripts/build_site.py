#!/usr/bin/env python3
"""Assemble the GitHub Pages site for the Snow Packs monorepo into _site/.

    python scripts/build_site.py                 # build every pack, write _site/
    python scripts/build_site.py --only auto-finance-portfolio-analytics
    python scripts/build_site.py --skip-builds   # copy only; Next.js examples must already exist

Layout produced:
    _site/index.html, app.js, styles.css, packs.json, verticals.json, assets/   catalog
    _site/<vertical>/index.html                                                 one catalog page per industry vertical
    _site/packs/<id>/                                                           each pack's landing page (packs/<id>/docs/)
    _site/packs/<id>/try/                                                       its hosted example

A pack whose package.json has a "build:example" script is built here with
PAGES_BASE_PATH=<site-base>/packs/<id>/try, so no pack hard-codes its own URL.
Packs whose docs/try is plain static files are copied as they are.
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG_FILES = ["index.html", "app.js", "styles.css", "packs.json", "verticals.json", ".nojekyll"]
SITE_LIMIT_MB = 900  # GitHub Pages hard limit is 1 GB; fail early with some headroom
SKIP_NAMES = {"DESIGN.md", "404.html"}  # pack docs that are not part of a published page


def run(cmd, cwd, env=None):
    print("  $", " ".join(cmd), f"(in {cwd.relative_to(ROOT)})", flush=True)
    subprocess.run(cmd, cwd=cwd, check=True, env=env)


def build_example(pack, base):
    import os
    package = pack / "package.json"
    if not package.exists():
        return
    if "build:example" not in json.loads(package.read_text(encoding="utf-8")).get("scripts", {}):
        return
    path = f"{base}/packs/{pack.name}/try"
    env = {**os.environ, "PAGES_BASE_PATH": path}
    run(["npm", "ci", "--no-audit", "--no-fund"], pack, env)
    run(["npm", "run", "build:example"], pack, env)


def copy_docs(pack, dest):
    docs = pack / "docs"
    if not docs.is_dir():
        raise SystemExit(f"{pack.name}: no docs/ folder to publish")
    shutil.copytree(docs, dest, ignore=shutil.ignore_patterns(*SKIP_NAMES, "*.md", "__pycache__"))


def vertical_page(index_html, vid, vertical, base):
    """Derive a catalog page for one vertical from the main index.html."""
    page = index_html
    page = page.replace("<html ", f'<html data-root="../" data-vertical="{vid}" ', 1)
    page = re.sub(r'(href|src)="(styles\.css|app\.js|assets/)', r'\1="../\2', page)
    title = vertical["title"]
    page = page.replace("Snow Packs for Financial Services", f"Snow Packs for {title}")
    page = page.replace('<p class="hero-subtitle">for Financial Services</p>',
                        f'<p class="hero-subtitle">for {title}</p>')
    page = re.sub(r'(<p class="hero-description">).*?(</p>)', lambda m: m.group(1) + vertical["blurb"] + m.group(2),
                  page, count=1, flags=re.S)
    url = f"https://sfc-gh-ooral.github.io{base}/{vid}/"
    page = page.replace(f"https://sfc-gh-ooral.github.io{base}/", url, 2)  # canonical + og:url
    page = page.replace('<a class="wordmark" href="#"', '<a class="wordmark" href="../"', 1)
    return page


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=str(ROOT / "_site"))
    parser.add_argument("--site-base", default="/snow-packs", help="URL path the site is served under")
    parser.add_argument("--only", action="append", default=[], help="build just these pack ids")
    parser.add_argument("--skip-builds", action="store_true")
    args = parser.parse_args()
    out = Path(args.out)
    base = args.site_base.rstrip("/")

    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)

    for name in CATALOG_FILES:
        if (ROOT / name).exists():
            shutil.copy2(ROOT / name, out / name)
    shutil.copytree(ROOT / "assets", out / "assets")

    verticals = json.loads((ROOT / "verticals.json").read_text(encoding="utf-8"))
    index_html = (ROOT / "index.html").read_text(encoding="utf-8")
    for vid, vertical in verticals.items():
        (out / vid).mkdir()
        (out / vid / "index.html").write_text(vertical_page(index_html, vid, vertical, base), encoding="utf-8")

    packs = sorted(path for path in (ROOT / "packs").glob("*") if path.is_dir())
    for pack in packs:
        if args.only and pack.name not in args.only:
            continue
        print(f"pack {pack.name}", flush=True)
        if not args.skip_builds:
            build_example(pack, base)
        copy_docs(pack, out / "packs" / pack.name)

    size_mb = sum(f.stat().st_size for f in out.rglob("*") if f.is_file()) / 1e6
    print(f"site: {out}  size {size_mb:.1f} MB  packs {len(list((out / 'packs').glob('*')))}  verticals {list(verticals)}")
    if size_mb > SITE_LIMIT_MB:
        sys.exit(f"Published site is {size_mb:.0f} MB; the GitHub Pages limit is 1 GB.")


if __name__ == "__main__":
    main()
