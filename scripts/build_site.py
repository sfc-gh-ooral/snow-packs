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

sys.path.insert(0, str(Path(__file__).resolve().parent))
import contact  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
CATALOG_FILES = ["app.js", "styles.css", "home.css", "home.js", "packs.json", "verticals.json", "contact.json", "LICENSE", ".nojekyll"]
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


def copy_docs(pack, dest, entry=None):
    root = publish_root(pack)
    ignore = SOURCE_IGNORE if root == pack else DOCS_IGNORE
    shutil.copytree(root, dest, ignore=shutil.ignore_patterns(*ignore))
    if entry:
        # Every published landing page ends with the same "talk to your Snowflake account team" panel.
        page = dest / "index.html"
        page.write_text(contact.add_landing_panel(page.read_text(encoding="utf-8"), entry["title"], entry["pagesUrl"]),
                        encoding="utf-8")


def _rgb(hex_):
    hex_ = hex_.lstrip("#")
    return tuple(int(hex_[i:i + 2], 16) for i in (0, 2, 4))


def _hex(rgb):
    return "#" + "".join(f"{max(0, min(255, round(c))):02x}" for c in rgb)


def _tint(tile, base, amount):
    """`base` with `amount` (0 to 1) of the vertical's colour mixed in."""
    a, b = _rgb(base), _rgb(tile)
    return _hex(tuple(x * (1 - amount) + y * amount for x, y in zip(a, b)))


def _luminance(hex_):
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(c) for c in _rgb(hex_))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _contrast(a, b):
    hi, lo = sorted((_luminance(a), _luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def _shift(color, target, against, need):
    """Move `color` toward `target` (black or white) until it has `need`:1 contrast against every colour in `against`."""
    for step in range(0, 101):
        candidate = _tint(target, color, step / 100)
        if all(_contrast(candidate, other) >= need for other in against):
            return candidate
    return target


def palette(tile):
    """Colour tokens for a vertical's pages, derived from its card colour, in light and dark.
    Text colours are shifted until they reach WCAG AA (4.5:1) against the backgrounds they sit on."""
    white, black = "#ffffff", "#000000"
    light = {"surface": _tint(tile, white, .06), "line": _tint(tile, white, .22), "tag": _tint(tile, white, .12),
             "tint": _tint(tile, white, .14)}
    light["accent"] = _shift(tile, black, [white, light["surface"], light["tag"]], 4.8)
    light["navy"] = _shift(tile, black, [white], 5.0)
    light["blue"] = tile
    light["art"] = _tint(tile, white, .65)
    light["back"], light["middle"] = _tint(tile, white, .30), _tint(tile, white, .15)
    light["back_line"], light["middle_line"] = _tint(tile, white, .45), _tint(tile, white, .35)
    dark = {"bg": _tint(tile, black, .12), "surface": _tint(tile, black, .17), "card": _tint(tile, black, .21),
            "line": _tint(tile, black, .34), "tag": _tint(tile, black, .30), "tint": _tint(tile, black, .26)}
    backgrounds = [dark["bg"], dark["surface"], dark["card"], dark["tag"]]
    dark["accent"] = _shift(tile, white, backgrounds, 6.0)
    dark["navy"] = light["navy"]
    dark["blue"] = _shift(tile, white, [dark["bg"]], 3.0)
    dark["art"] = light["art"]
    dark["back"], dark["middle"] = _tint(tile, black, .55), _tint(tile, black, .42)
    dark["back_line"], dark["middle_line"] = _tint(tile, white, .30), _tint(tile, white, .38)
    return light, dark


def palette_css(tile):
    light, dark = palette(tile)

    def tokens(c, with_bg):
        names = {"--surface": "surface", "--line": "line", "--tag": "tag", "--hero-tint": "tint", "--accent": "accent",
                 "--navy": "navy", "--blue": "blue", "--art-light": "art"}
        if with_bg:
            names.update({"--bg": "bg", "--card": "card"})
        return " ".join(f"{name}: {c[key]};" for name, key in names.items())

    def art(c):
        return (f"body.soon-page .stack-back {{ background: {c['back']}; border-color: {c['back_line']}; }} "
                f"body.soon-page .stack-middle {{ background: {c['middle']}; border-color: {c['middle_line']}; }}")

    return (f"body.soon-page {{ {tokens(light, False)} }}\n"
            f"{art(light)}\n"
            "body.soon-page .stack-front { background: var(--navy); border-color: color-mix(in srgb, var(--navy) 80%, #fff); }\n"
            "body.soon-page .mark { background: #29b5e8; }\n"
            "body.soon-page .art-label, body.soon-page .art-bottom i, body.soon-page .soon-icon { color: var(--art-light); }\n"
            "body.soon-page .art-hex { background: var(--art-light); }\n"
            "body.soon-page .art-divider { border-top-color: color-mix(in srgb, var(--navy) 60%, #fff); }\n"
            f"@media (prefers-color-scheme: dark) {{ body.soon-page {{ {tokens(dark, True)} }} {art(dark)} }}")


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
        chips = "".join(f"<li>{esc(name)}</li>" for name in vertical["industries"] if name != vertical["title"])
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
    tiles += '<article class="industry-tile is-more"><h3>More industries are on the way.</h3></article>'
    page = home_html.replace("<!--INDUSTRY_TILES-->", tiles)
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
              "{{SHORT_UPPER}}": esc(vertical["short"].upper()),
              "{{PALETTE}}": palette_css(vertical["color"]), "{{NAVY}}": palette(vertical["color"])[0]["navy"]}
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
    entries = {entry["id"]: entry for entry in catalog}
    for pack in packs:
        if args.only and pack.name not in args.only:
            continue
        print(f"pack {pack.name}", flush=True)
        if not args.skip_builds:
            build_example(pack, base)
        copy_docs(pack, out / "packs" / pack.name, entries.get(pack.name))

    size_mb = sum(f.stat().st_size for f in out.rglob("*") if f.is_file()) / 1e6
    print(f"site: {out}  size {size_mb:.1f} MB  packs {len(list((out / 'packs').glob('*')))}  verticals {list(verticals)}")
    if size_mb > SITE_LIMIT_MB:
        sys.exit(f"Published site is {size_mb:.0f} MB; the GitHub Pages limit is 1 GB.")


if __name__ == "__main__":
    main()
