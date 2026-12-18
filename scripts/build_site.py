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
import html
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG_FILES = ["app.js", "styles.css", "home.css", "home.js", "packs.json", "verticals.json", "LICENSE", ".nojekyll"]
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


# Never published, for any pack.
SOURCE_IGNORE = ("__pycache__", "*.pyc", "node_modules", ".env*", ".pages-source", ".DS_Store", "*.md")
# A pack that published its repo root also served its own source (its landing page shows the SQL, and its
# Streamlit example runs in the browser from the .py files), so only the list above is left out for those.
DOCS_IGNORE = SOURCE_IGNORE + ("DESIGN.md", "404.html")


def publish_root(pack):
    """The folder a pack publishes from: docs/ (default) or, for packs that published their repo root, the pack folder.
    packs/<id>/.pages-source says which; import_pack.py writes it from the old repo's Pages settings."""
    marker = pack / ".pages-source"
    mode = marker.read_text(encoding="utf-8").strip() if marker.is_file() else "docs"
    folder = pack if mode == "root" else pack / "docs"
    if not (folder / "index.html").is_file():
        raise SystemExit(f"{pack.name}: no landing page at {folder.relative_to(ROOT)}/index.html (pages source: {mode})")
    return folder


def copy_docs(pack, dest):
    root = publish_root(pack)
    ignore = SOURCE_IGNORE if root == pack else DOCS_IGNORE
    shutil.copytree(root, dest, ignore=shutil.ignore_patterns(*ignore))


def esc(text):
    return html.escape(str(text), quote=True)


def footer_html(index_html, prefix):
    """The catalog's footer, with its license link fixed for pages that live in a subfolder."""
    footer = re.search(r"<footer class=\"site-footer\">.*?</footer>", index_html, re.S).group(0)
    return footer.replace('href="LICENSE"', f'href="{prefix}LICENSE"')


def vertical_packs(packs, vertical):
    return [pack for pack in packs if pack["industry"] in vertical["industries"] and not pack.get("workInProgress")]


def icon_svg(path, cls="tile-icon-svg"):
    return (f'<svg class="{cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="{esc(path)}"/></svg>')


def tile_html(vid, vertical, packs, prefix, collage=None):
    """One industry tile. The heading link is stretched over the whole tile."""
    count = len(vertical_packs(packs, vertical))
    color = esc(vertical["color"])
    href = f"{prefix}{vid}/"
    if vertical["status"] == "live":
        shots = "".join(f'<img src="{prefix}{esc(src)}" alt="" width="960" height="600" loading="lazy" decoding="async">'
                        for src in (collage or []))
        chips = "".join(f"<li>{esc(name)}</li>" for name in vertical["industries"])
        return (f'<article class="industry-tile is-live" style="--tile:{color}">'
                f'<div class="live-copy"><span class="live-badge">OPEN NOW</span>'
                f'<span class="tile-icon">{icon_svg(vertical["icon"])}</span>'
                f'<h3><a class="tile-link" href="{href}">{esc(vertical["title"])}</a></h3>'
                f'<p>{esc(vertical["blurb"])}</p><ul class="chips">{chips}</ul>'
                f'<span class="button primary live-cta" aria-hidden="true">Explore {count} packs <span>→</span></span></div>'
                f'<div class="collage" aria-hidden="true">{shots}</div></article>')
    return (f'<article class="industry-tile is-soon" style="--tile:{color}">'
            f'<span class="tile-icon">{icon_svg(vertical["icon"])}</span>'
            f'<h3><a class="tile-link" href="{href}">{esc(vertical["short"])}</a></h3>'
            f'<p>{esc(vertical["tagline"])}</p>'
            f'<span class="tile-meta"><span>Coming soon</span><span class="tile-go" aria-hidden="true">→</span></span></article>')


def stats_html(packs, verticals):
    published = [pack for pack in packs if not pack.get("workInProgress")]
    live = sum(v["status"] == "live" for v in verticals.values())
    features = {feature for pack in published for feature in pack.get("features", [])}
    stats = [(len(published), "working examples to learn from"),
             (sum(bool(pack.get("demoUrl")) for pack in published), "you can try in your browser with sample data"),
             (len(features), "Snowflake features on show"),
             (len(verticals), f"industries planned, {live} open now")]
    return "".join(f'<li><span class="stat-num">{num}</span><span class="stat-label">{esc(label)}</span></li>'
                   for num, label in stats)


def featured_html(packs, limit=4):
    picks = sorted((pack for pack in packs if pack.get("featured") and pack.get("images")), key=lambda pack: pack["featured"])[:limit]
    cards = []
    for pack in picks:
        links = (f'<a href="{esc(pack["pagesUrl"])}" target="_blank" rel="noopener noreferrer" '
                 f'aria-label="View {esc(pack["title"])} (opens in a new tab)">View pack</a>')
        if pack.get("demoUrl"):
            links += (f'<a href="{esc(pack["demoUrl"])}" target="_blank" rel="noopener noreferrer" '
                      f'aria-label="Try {esc(pack["title"])} (opens in a new tab)">Try it &#8599;</a>')
        cards.append(f'<article class="feature-card"><img src="{esc(pack["images"][0]["src"])}" alt="{esc(pack["images"][0]["alt"])}" '
                     f'width="960" height="600" loading="lazy" decoding="async"><div class="feature-body">'
                     f'<span class="badge">{esc(pack["industry"])}</span><h3>{esc(pack["title"])}</h3>'
                     f'<p>{esc(pack["summary"])}</p><div class="feature-links">{links}</div></div></article>')
    return "".join(cards)


def wall_json(packs, limit=24):
    sources = sorted((pack for pack in packs if not pack.get("workInProgress") and pack.get("images")),
                     key=lambda pack: -len(pack["images"]))
    shots = []
    for i in range(max((len(pack["images"]) for pack in sources), default=0)):
        for pack in sources:
            if i < len(pack["images"]) and len(shots) < limit:
                shots.append({"src": pack["images"][i]["src"], "title": pack["title"]})
    return json.dumps(shots).replace("</", "<\\/")


def home_page(home_html, index_html, packs, verticals):
    picks = [pack for pack in sorted((p for p in packs if p.get("featured") and p.get("images")), key=lambda p: p["featured"])][:3]
    collage = [pack["images"][0]["src"] for pack in picks]
    ordered = sorted(verticals.items(), key=lambda item: item[1]["status"] != "live")
    tiles = "".join(tile_html(vid, v, packs, "", collage) for vid, v in ordered)
    tiles += ('<article class="industry-tile is-more"><h3>More industries are on the way.</h3>'
              '<p>Each one follows the same pattern: a working example, a hosted sample, and a setup guide.</p></article>')
    page = home_html.replace("<!--STATS-->", stats_html(packs, verticals))
    page = page.replace("<!--INDUSTRY_TILES-->", tiles)
    page = page.replace("<!--FEATURED-->", featured_html(packs))
    page = page.replace("<!--WALL-->", wall_json(packs))
    return page.replace("<!--FOOTER-->", footer_html(index_html, ""))


def soon_page(soon_html, index_html, packs, verticals, vid):
    vertical = verticals[vid]
    others = sorted(((k, v) for k, v in verticals.items() if k != vid), key=lambda item: item[1]["status"] != "live")
    collage = [pack["images"][0]["src"] for pack in sorted((p for p in packs if p.get("featured") and p.get("images")),
                                                           key=lambda p: p["featured"])][:3]
    tiles = "".join(tile_html(k, v, packs, "../", collage) for k, v in others)
    values = {"{{ID}}": vid, "{{TITLE}}": esc(vertical["title"]), "{{TAGLINE}}": esc(vertical["tagline"]),
              "{{BLURB}}": esc(vertical["blurb"]), "{{COLOR}}": esc(vertical["color"]), "{{ICON}}": esc(vertical["icon"]),
              "{{SHORT_UPPER}}": esc(vertical["short"].upper())}
    page = soon_html
    for key, value in values.items():
        page = page.replace(key, value)
    return page.replace("<!--OTHERS-->", tiles).replace("<!--FOOTER-->", footer_html(index_html, "../"))


def vertical_page(index_html, vid, vertical, base):
    """Derive a catalog page for one live vertical from the main index.html."""
    page = index_html
    page = page.replace("<html ", f'<html data-root="../" data-vertical="{vid}" ', 1)
    page = re.sub(r'(href|src)="(styles\.css|app\.js|assets/)', r'\1="../\2', page)
    page = page.replace('href="LICENSE"', 'href="../LICENSE"')
    title = vertical["title"]
    page = page.replace("Snow Packs for Financial Services", f"Snow Packs for {title}")
    page = page.replace('<p class="hero-subtitle">for Financial Services</p>',
                        f'<p class="hero-subtitle">for {title}</p>')
    page = re.sub(r'(<p class="hero-description">).*?(</p>)', lambda m: m.group(1) + esc(vertical["blurb"]) + m.group(2),
                  page, count=1, flags=re.S)
    url = f"https://sfc-gh-ooral.github.io{base}/{vid}/"
    page = page.replace(f"https://sfc-gh-ooral.github.io{base}/", url, 2)  # canonical + og:url
    page = page.replace('<a class="wordmark" href="#"', '<a class="wordmark" href="../"', 1)
    page = page.replace("</header>", '<a class="header-link" href="../#industries">All industries</a></header>', 1)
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
    catalog = json.loads((ROOT / "packs.json").read_text(encoding="utf-8"))
    index_html = (ROOT / "index.html").read_text(encoding="utf-8")
    (out / "index.html").write_text(home_page((ROOT / "home.html").read_text(encoding="utf-8"), index_html, catalog, verticals),
                                    encoding="utf-8")
    soon_html = (ROOT / "soon.html").read_text(encoding="utf-8")
    for vid, vertical in verticals.items():
        (out / vid).mkdir()
        page = (vertical_page(index_html, vid, vertical, base) if vertical["status"] == "live"
                else soon_page(soon_html, index_html, catalog, verticals, vid))
        (out / vid / "index.html").write_text(page, encoding="utf-8")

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
