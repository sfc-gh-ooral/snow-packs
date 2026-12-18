"""Tests for the monorepo pieces: site assembly, industry pages, pack links, CODEOWNERS."""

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

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmp.cleanup()

    def open(self, path):
        page = self.browser.new_page(viewport={"width": 1440, "height": 900})
        failures = []
        page.on("response", lambda r: failures.append((r.status, r.url)) if r.status >= 400 else None)
        page.goto(self.url + path, wait_until="networkidle")
        page.wait_for_timeout(300)
        self.addCleanup(page.close)
        return page, failures

    def test_every_catalog_industry_belongs_to_exactly_one_vertical(self):
        owners = {}
        for vid, vertical in self.verticals.items():
            for industry in vertical["industries"]:
                self.assertNotIn(industry, owners, f"{industry} is in two verticals")
                owners[industry] = vid
        missing = {pack["industry"] for pack in self.catalog} - set(owners)
        self.assertFalse(missing, f"industries with no vertical: {sorted(missing)}")

    def test_vertical_pages_exist_and_filter_the_catalog(self):
        for vid, vertical in self.verticals.items():
            page, failures = self.open(f"{vid}/")
            expected = [p for p in self.catalog if p["industry"] in vertical["industries"]]
            self.assertEqual(page.locator(".pack-card").count(), len(expected), vid)
            self.assertIn(vertical["title"], page.locator(".hero-subtitle").inner_text())
            self.assertEqual(failures, [], f"{vid}: failed requests")
            self.assertEqual(page.evaluate("[...document.images].filter(i=>i.complete&&i.naturalWidth===0).length"), 0)

    def test_vertical_page_cards_link_to_the_same_pack_pages(self):
        page, _ = self.open("finserv/")
        pack = self.catalog[0]
        card = page.locator(f'[data-pack-id="{pack["id"]}"]')
        self.assertEqual(card.locator(".card-actions .primary").get_attribute("href"), pack["pagesUrl"])

    def test_monorepo_packs_publish_a_landing_page_and_resolve_from_the_catalog(self):
        packs = [p for p in self.catalog if p["pagesUrl"].startswith(f"{BASE}/packs/")]
        self.assertGreaterEqual(len(packs), 1)
        page, _ = self.open("")
        for pack in packs:
            folder = pack["pagesUrl"].removeprefix(f"{BASE}/").strip("/")
            self.assertTrue((self.site / folder / "index.html").is_file(), f"{pack['id']}: no landing page published")
            self.assertEqual(page.request.get(pack["pagesUrl"].replace(BASE + "/", self.url)).status, 200)
            self.assertEqual(pack["repoUrl"], TREE + pack["id"])
            self.assertTrue((ROOT / "packs" / pack["id"]).is_dir(), f"{pack['id']}: repoUrl folder missing")

    def test_site_does_not_publish_pack_source_or_notes(self):
        published = [p.relative_to(self.site) for p in (self.site / "packs").rglob("*") if p.is_file()]
        for path in published:
            self.assertNotIn(path.name, {"DESIGN.md", "404.html", "package.json", ".env"}, str(path))
            self.assertNotIn("node_modules", path.parts)
            self.assertFalse(path.suffix in {".md", ".py", ".sql"}, str(path))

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
