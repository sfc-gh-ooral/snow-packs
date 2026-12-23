"""Tests for the monorepo pieces: site assembly, home page, industry pages, pack links, CODEOWNERS."""

import http.server
import json
import re
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://sfc-gh-ooral.github.io/snow-packs"
TREE = "https://github.com/sfc-gh-ooral/snow-packs/tree/main/packs/"


class LocalServer(http.server.ThreadingHTTPServer):
    request_queue_size = 128


class SiteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.site = Path(cls.tmp.name) / "_site"
        subprocess.run([sys.executable, str(ROOT / "scripts" / "build_site.py"), "--skip-builds",
                        "--out", str(cls.site)], check=True, capture_output=True)
        site = str(cls.site)

        class Handler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *a, **k):
                super().__init__(*a, directory=site, **k)

            def translate_path(self, path):  # serve under /snow-packs/ like a Pages project site
                if path.startswith("/snow-packs/"):
                    path = path[len("/snow-packs"):]
                return super().translate_path(path)

            def log_message(self, *a):
                pass

        cls.server = LocalServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.server.server_port}/snow-packs/"
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()
        cls.catalog = json.loads((ROOT / "packs.json").read_text(encoding="utf-8"))
        cls.verticals = json.loads((ROOT / "verticals.json").read_text(encoding="utf-8"))
        cls.published = [p for p in cls.catalog if not p.get("workInProgress")]

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmp.cleanup()

    def open(self, path="", width=1440, scheme="light"):
        page = self.browser.new_page(viewport={"width": width, "height": 900}, color_scheme=scheme)
        failures, errors = [], []
        page.on("response", lambda r: failures.append((r.status, r.url)) if r.status >= 400 else None)
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(self.url + path, wait_until="networkidle")
        page.wait_for_timeout(300)
        self.addCleanup(page.close)
        return page, failures, errors

    def live_verticals(self):
        return {k: v for k, v in self.verticals.items() if v["status"] == "live"}

    # ---- data

    def test_every_catalog_industry_belongs_to_exactly_one_vertical(self):
        owners = {}
        for vid, vertical in self.verticals.items():
            for industry in vertical["industries"]:
                self.assertNotIn(industry, owners, f"{industry} is in two verticals")
                owners[industry] = vid
        missing = {pack["industry"] for pack in self.catalog} - set(owners)
        self.assertFalse(missing, f"industries with no vertical: {sorted(missing)}")

    def test_vertical_records_are_complete(self):
        for vid, vertical in self.verticals.items():
            self.assertRegex(vid, r"^[a-z]+(?:-[a-z]+)*$")
            for key in ("title", "short", "status", "color", "icon", "tagline", "blurb", "industries"):
                self.assertTrue(vertical.get(key), f"{vid} lacks {key}")
            self.assertIn(vertical["status"], {"live", "soon"})
            self.assertRegex(vertical["color"], r"^#[0-9a-f]{6}$")
        self.assertTrue(self.live_verticals(), "at least one vertical must be live")

    # ---- home page

    def test_home_lists_every_industry_once_with_a_link_to_its_page(self):
        page, failures, errors = self.open()
        links = page.locator(".industries-grid .tile-link")
        self.assertEqual(links.count(), len(self.verticals))
        hrefs = sorted(links.evaluate_all("els => els.map(e => new URL(e.href).pathname.replace('/snow-packs/', ''))"))
        self.assertEqual(hrefs, sorted(f"{vid}/" for vid in self.verticals))
        self.assertEqual((failures, errors), ([], []))

    def test_home_live_tile_counts_match_the_catalog(self):
        page, _, _ = self.open()
        for vid, vertical in self.live_verticals().items():
            expected = len([p for p in self.published if p["industry"] in vertical["industries"]])
            tile = page.locator(".industry-tile.is-live")
            self.assertIn(f"Explore {expected} packs", tile.inner_text())
        soon = page.locator(".industry-tile.is-soon")
        self.assertEqual(soon.count(), len([v for v in self.verticals.values() if v["status"] == "soon"]))
        for text in soon.all_inner_texts():
            self.assertIn("Coming soon", text)

    def test_home_has_no_stats_strip_featured_section_or_every_industry_subtitle(self):
        page, _, _ = self.open()
        self.assertEqual(page.locator(".stats, .stat-num, .featured-section, .feature-card, #featured").count(), 0)
        copy = page.locator("body").inner_text().lower()
        for phrase in ["for every industry", "working examples to learn from", "you can try in your browser", "packs to start with", "worth a look"]:
            self.assertNotIn(phrase, copy)
        self.assertEqual(page.locator(".hero-subtitle").count(), 0)

    def test_home_palette_differs_from_the_industry_page_and_stays_readable(self):
        def tokens(page):
            return page.evaluate("""() => { const s = getComputedStyle(document.body); const g = n => s.getPropertyValue(n).trim();
                return {accent: g('--accent'), navy: g('--navy'), bg: g('--bg'), card: g('--card'), text: g('--text'), muted: g('--muted'), surface: g('--surface')}; }""")

        def lum(hex_):
            hex_ = hex_.lstrip("#")
            r, g, b = (int(hex_[i:i + 2], 16) / 255 for i in (0, 2, 4))
            lin = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
            return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)

        def contrast(a, b):
            x, y = sorted((lum(a), lum(b)), reverse=True)
            return (x + 0.05) / (y + 0.05)

        finserv = next(iter(self.live_verticals()))
        for scheme in ("light", "dark"):
            home, _, _ = self.open("", 1440, scheme)
            industry, _, _ = self.open(f"{finserv}/", 1440, scheme)
            h, f = tokens(home), tokens(industry)
            self.assertNotEqual(h["accent"], f["accent"], scheme)
            self.assertNotEqual(h["navy"], f["navy"], scheme)
            for name, (fg, bg, need) in {"accent on page": (h["accent"], h["bg"], 4.5), "accent on card": (h["accent"], h["card"], 4.5),
                                         "accent on surface": (h["accent"], h["surface"], 4.5), "white on button": ("#ffffff", h["navy"], 4.5),
                                         "text on page": (h["text"], h["bg"], 7), "muted on page": (h["muted"], h["bg"], 4.5),
                                         "muted on surface": (h["muted"], h["surface"], 4.5)}.items():
                self.assertGreaterEqual(contrast(fg, bg), need, f"{scheme}: {name} {fg} on {bg} = {contrast(fg, bg):.2f}")

    def test_home_order_is_hero_strip_pack_experience_then_industries(self):
        page, _, _ = self.open()
        self.assertIn("A BETTER STARTING POINT", page.locator(".problem-band").inner_text())
        order = page.evaluate("""() => {
            const strip = document.querySelector('.problem-band'), how = document.getElementById('how-title'),
                  industries = document.getElementById('industries-title');
            return [strip.compareDocumentPosition(how) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0,
                    how.compareDocumentPosition(industries) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0];
        }""")
        self.assertEqual(order, [1, 1], "strip, then the pack experience, then the industries")

    def test_home_has_no_sideways_scroll_and_no_broken_images_in_both_themes(self):
        for width, scheme in [(390, "light"), (390, "dark"), (1440, "light"), (1440, "dark")]:
            page, failures, errors = self.open("", width, scheme)
            self.assertFalse(page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"), (width, scheme))
            self.assertEqual(page.evaluate("[...document.images].filter(i=>i.complete&&i.naturalWidth===0).length"), 0)
            self.assertEqual((failures, errors), ([], []))

    def test_home_keyboard_reaches_each_industry_tile_with_a_visible_focus_ring(self):
        page, _, _ = self.open()
        page.locator(".industries-grid .tile-link").first.focus()
        outline = page.evaluate("getComputedStyle(document.querySelector('.industries-grid .tile-link'), '::after').outlineStyle")
        self.assertEqual(outline, "solid")
        names = page.locator(".industries-grid .tile-link").all_inner_texts()
        self.assertEqual(sorted(names), sorted([v["title"] if v["status"] == "live" else v["short"] for v in self.verticals.values()]))

    def test_home_wall_data_points_at_images_that_exist(self):
        page, _, _ = self.open()
        shots = json.loads(page.locator("#wall-data").inner_text())
        self.assertGreaterEqual(len(shots), 4)
        for shot in shots:
            self.assertTrue((self.site / shot["src"]).is_file(), shot["src"])

    def test_home_pause_button_is_hidden_until_focused_and_still_works_from_the_keyboard(self):
        page, _, _ = self.open()
        pause = page.locator("#wall-pause")
        self.assertEqual(pause.count(), 1)
        self.assertLessEqual(pause.bounding_box()["width"], 2, "the pause button should not be visible to mouse users")
        pause.focus()
        self.assertGreater(pause.bounding_box()["width"], 40, "the pause button appears when focused")
        page.keyboard.press("Enter")
        self.assertEqual(pause.get_attribute("aria-pressed"), "true")
        self.assertEqual(pause.inner_text(), "Play animation")
        self.assertEqual(page.evaluate("getComputedStyle(document.querySelector('.wall-track')).animationPlayState"), "paused")
        page.keyboard.press("Enter")
        self.assertEqual(pause.get_attribute("aria-pressed"), "false")

    def test_home_animation_pauses_while_the_mouse_is_over_it(self):
        page, _, _ = self.open()
        page.wait_for_selector(".hero-art.show-wall", timeout=8000)
        state = lambda: page.evaluate("getComputedStyle(document.querySelector('.wall-track')).animationPlayState")
        self.assertEqual(state(), "running")
        page.hover(".hero-art")
        self.assertTrue(page.evaluate("document.querySelector('.hero-art').classList.contains('wall-hover')"))
        self.assertEqual(state(), "paused")
        page.mouse.move(5, 5)
        self.assertFalse(page.evaluate("document.querySelector('.hero-art').classList.contains('wall-hover')"))
        self.assertEqual(state(), "running")

    def test_home_is_decluttered(self):
        page, _, _ = self.open()
        self.assertEqual(page.locator(".site-header .header-link").count(), 0)
        copy = page.locator("body").inner_text()
        for phrase in ["Every pack is a working starting point", "Each one follows the same pattern"]:
            self.assertNotIn(phrase, copy)
        self.assertIn("More industries are on the way.", copy)
        for vid, vertical in self.live_verticals().items():
            chips = page.locator(".industry-tile.is-live .chips li").all_inner_texts()
            self.assertNotIn(vertical["title"], chips, "the sub-category repeating the industry name should not be listed")
            self.assertEqual(chips, [name for name in vertical["industries"] if name != vertical["title"]])

    def test_home_is_customer_facing(self):
        page, _, _ = self.open()
        copy = page.locator("body").inner_text().lower()
        for phrase in ["solution engineers", "customers ask", "contribute a pack", "propose a pack", "field-built", "poc-ready", "pilot-ready"]:
            self.assertNotIn(phrase, copy)
        self.assertEqual(page.locator('a[href*="github.com/sfc-gh-ooral/snow-packs"]').count(), 0)

    def test_links_shared_before_the_move_still_open_the_catalog_view(self):
        pack = next(p for p in self.catalog if p.get("images") and not p.get("workInProgress"))
        for query, check in [(f"?pack={pack['id']}", lambda page: page.locator("#pack-dialog[open]").count() == 1),
                             ("?industry=Banking", lambda page: page.locator("#filter-industry").input_value() == "Banking"),
                             ("?q=fraud", lambda page: page.locator("#search").input_value() == "fraud")]:
            page, failures, errors = self.open(query)
            self.assertIn("/snow-packs/finserv/", page.url, query)
            self.assertIn(query.split("=")[0], page.url)
            self.assertTrue(check(page), query)
            self.assertEqual((failures, errors), ([], []))

    def test_home_without_a_query_stays_on_the_home_page(self):
        page, _, _ = self.open()
        self.assertTrue(page.url.endswith("/snow-packs/"))
        self.assertEqual(page.locator(".industries-grid").count(), 1)

    # ---- industry pages

    def test_live_vertical_pages_filter_the_catalog(self):
        for vid, vertical in self.live_verticals().items():
            page, failures, errors = self.open(f"{vid}/")
            expected = [p for p in self.catalog if p["industry"] in vertical["industries"]]
            self.assertEqual(page.locator(".pack-card").count(), len(expected), vid)
            self.assertIn(vertical["title"], page.locator(".hero-subtitle").inner_text())
            self.assertEqual(page.get_by_role("link", name="All industries").get_attribute("href"), "../#industries")
            self.assertEqual((failures, errors), ([], []))

    def test_vertical_page_cards_link_to_the_same_pack_pages(self):
        vid = next(iter(self.live_verticals()))
        page, _, _ = self.open(f"{vid}/")
        pack = next(p for p in self.catalog if p["industry"] in self.verticals[vid]["industries"])
        card = page.locator(f'[data-pack-id="{pack["id"]}"]')
        self.assertEqual(card.locator(".card-actions .primary").get_attribute("href"), pack["pagesUrl"])

    def test_coming_soon_pages_are_complete_and_lead_somewhere(self):
        soon = {k: v for k, v in self.verticals.items() if v["status"] == "soon"}
        self.assertTrue(soon)
        for vid, vertical in soon.items():
            page, failures, errors = self.open(f"{vid}/")
            self.assertEqual(page.locator(".pack-card").count(), 0)
            self.assertIn(vertical["title"], page.locator(".hero-subtitle").inner_text())
            self.assertIn("COMING SOON", page.locator(".eyebrow").first.inner_text())
            self.assertEqual(page.get_by_role("link", name="See Financial Services packs").get_attribute("href"), "../finserv/")
            self.assertEqual(page.locator("link[rel=canonical]").get_attribute("href"), f"{BASE}/{vid}/")
            for href in page.locator(".industries-others .tile-link").evaluate_all("els => els.map(e => e.getAttribute('href'))"):
                self.assertTrue((self.site / vid / href / "index.html").is_file(), f"{vid}: dead link {href}")
            self.assertEqual(page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"), False)
            self.assertEqual((failures, errors), ([], []))

    def test_coming_soon_pages_use_their_card_colour_and_stay_readable_in_both_themes(self):
        tokens_js = """() => { const s = getComputedStyle(document.body); const g = n => s.getPropertyValue(n).trim();
            return {accent: g('--accent'), navy: g('--navy'), blue: g('--blue'), bg: g('--bg'), card: g('--card'), surface: g('--surface'),
                    tag: g('--tag'), text: g('--text'), muted: g('--muted'),
                    front: getComputedStyle(document.querySelector('.stack-front')).backgroundColor,
                    mark: getComputedStyle(document.querySelector('.mark')).backgroundColor}; }"""

        def lum(hex_):
            hex_ = hex_.lstrip("#")
            r, g, b = (int(hex_[i:i + 2], 16) / 255 for i in (0, 2, 4))
            lin = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
            return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)

        def contrast(a, b):
            x, y = sorted((lum(a), lum(b)), reverse=True)
            return (x + 0.05) / (y + 0.05)

        rgb = lambda value: "#" + "".join(f"{int(float(n)):02x}" for n in re.findall(r"[\d.]+", value)[:3])
        soon = {k: v for k, v in self.verticals.items() if v["status"] == "soon"}
        self.assertTrue(soon)
        finserv_page, _, _ = self.open("finserv/")
        finserv_accent = finserv_page.evaluate(tokens_js)["accent"]
        for scheme in ("light", "dark"):
            accents = {}
            for vid, vertical in soon.items():
                page, failures, errors = self.open(f"{vid}/", 1440, scheme)
                t = page.evaluate(tokens_js)
                where = f"{vid} {scheme}"
                if scheme == "light":
                    self.assertEqual(t["blue"].lower(), vertical["color"].lower(), f"{where}: accent colour is the card colour")
                self.assertNotEqual(t["accent"], finserv_accent, f"{where}: still the Financial Services blue")
                self.assertEqual(rgb(t["mark"]), "#29b5e8", f"{where}: the logo stays Snowflake Blue")
                self.assertEqual(rgb(t["front"]), t["navy"].lower(), where)
                for name, (fg, bg, need) in {"accent on page": (t["accent"], t["bg"], 4.5), "accent on card": (t["accent"], t["card"], 4.5),
                                             "accent on surface": (t["accent"], t["surface"], 4.5), "accent on tag": (t["accent"], t["tag"], 4.5),
                                             "white on button": ("#ffffff", t["navy"], 4.5), "text on page": (t["text"], t["bg"], 7),
                                             "muted on page": (t["muted"], t["bg"], 4.5)}.items():
                    self.assertGreaterEqual(contrast(fg, bg), need, f"{where}: {name} {fg} on {bg} = {contrast(fg, bg):.2f}")
                self.assertEqual((failures, errors), ([], []), where)
                accents[vid] = t["accent"]
            self.assertEqual(len(set(accents.values())), len(accents), f"{scheme}: every vertical page has its own accent: {accents}")

    def test_footer_license_link_resolves_from_every_page(self):
        for path in ["", *[f"{vid}/" for vid in self.verticals]]:
            page, _, _ = self.open(path)
            href = page.locator(".footer-meta a").first.get_attribute("href")
            self.assertEqual(page.request.get(page.url + href).status, 200, f"{path or '/'}: {href}")

    # ---- packs inside the repo

    def test_monorepo_packs_publish_a_landing_page_and_resolve_from_the_catalog(self):
        packs = [p for p in self.catalog if p["pagesUrl"].startswith(f"{BASE}/packs/")]
        self.assertGreaterEqual(len(packs), 1)
        page, _, _ = self.open("finserv/")
        for pack in packs:
            folder = pack["pagesUrl"].removeprefix(f"{BASE}/").strip("/")
            self.assertTrue((self.site / folder / "index.html").is_file(), f"{pack['id']}: no landing page published")
            self.assertEqual(page.request.get(pack["pagesUrl"].replace(BASE + "/", self.url)).status, 200)
            self.assertEqual(pack["repoUrl"], TREE + pack["id"])
            self.assertTrue((ROOT / "packs" / pack["id"]).is_dir(), f"{pack['id']}: repoUrl folder missing")

    def test_every_landing_page_ends_with_the_account_team_contact_panel(self):
        for pack in self.published:
            folder = pack["pagesUrl"].removeprefix(f"{BASE}/").strip("/")
            page_html = (self.site / folder / "index.html").read_text(encoding="utf-8")
            self.assertEqual(page_html.count('data-snow-packs="contact"'), 1, pack["id"])
            self.assertIn("mailto:?subject=Snow%20Packs", page_html, pack["id"])
            self.assertIn("mailto:oz.oral@snowflake.com?", page_html, pack["id"])
        # The panel sits inside the page and reads well on a phone in both themes.
        pack = self.published[0]
        for scheme in ("light", "dark"):
            page, _, _ = self.open(pack["pagesUrl"].removeprefix(f"{BASE}/"), width=375, scheme=scheme)
            panel = page.locator('[data-snow-packs="contact"]')
            self.assertTrue(panel.is_visible())
            box = panel.bounding_box()
            self.assertLessEqual(box["x"] + box["width"], 375)
            self.assertEqual(page.evaluate("document.documentElement.scrollWidth <= innerWidth"), True)

    def test_catalog_contact_copy_matches_contact_json(self):
        source = json.loads((ROOT / "contact.json").read_text(encoding="utf-8"))
        app = (ROOT / "app.js").read_text(encoding="utf-8")
        for key in ("fallbackEmail", "heading", "summary", "button", "fallback", "subject"):
            self.assertIn(f"{key}: {json.dumps(source[key])}", app, key)
        for line in source["body"]:
            self.assertIn(json.dumps(line), app, line)
        self.assertTrue((self.site / "contact.json").is_file())

    def test_site_does_not_publish_pack_source_or_notes(self):
        for pack in sorted((self.site / "packs").iterdir()):
            marker = ROOT / "packs" / pack.name / ".pages-source"
            from_root = marker.is_file() and marker.read_text().strip() == "root"
            # Packs that published their whole repo root before the move also served the files their
            # pages load at runtime (SQL shown on the page, Streamlit apps running in the browser).
            forbidden = {".md"} if from_root else {".md", ".py", ".sql"}
            for path in (p for p in pack.rglob("*") if p.is_file()):
                self.assertNotIn(path.name, {"DESIGN.md", "404.html", "package.json", ".env"}, str(path))
                self.assertNotIn("node_modules", path.parts)
                self.assertNotIn(path.suffix, forbidden, f"{pack.name}: {path.relative_to(self.site)}")

    def test_every_pack_folder_has_a_codeowners_line_with_two_employees(self):
        lines = [l.split() for l in (ROOT / ".github" / "CODEOWNERS").read_text().splitlines()
                 if l.strip() and not l.startswith("#")]
        by_path = {l[0].strip("/"): l[1:] for l in lines}
        for folder in sorted(p.name for p in (ROOT / "packs").iterdir() if p.is_dir()):
            owners = by_path.get(f"packs/{folder}")
            self.assertIsNotNone(owners, f"packs/{folder} has no CODEOWNERS line")
            self.assertGreaterEqual(len(set(owners)), 2, f"packs/{folder} needs two owners")
            self.assertTrue(all(re.fullmatch(r"@[\w-]+(/[\w-]+)?", o) for o in owners), owners)

    def test_no_pack_hard_codes_its_old_repo_name(self):
        for pack in (ROOT / "packs").iterdir():
            if not pack.is_dir():
                continue
            hits = []
            for path in pack.rglob("*"):
                if path.is_file() and not any(part in {"node_modules", "out", ".next", "try"} for part in path.parts[len(ROOT.parts):])\
                        and path.suffix in {".html", ".md", ".ts", ".tsx", ".mjs", ".js", ".json", ".py", ".sql", ".toml"}:
                    if re.search(r"sfguide-" + re.escape(pack.name), path.read_text(encoding="utf-8", errors="ignore")):
                        hits.append(str(path.relative_to(ROOT)))
            self.assertEqual(hits, [], f"{pack.name} still references its old repo name")


if __name__ == "__main__":
    unittest.main()
