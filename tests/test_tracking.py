"""Tests for scripts/stamp_tracking.py: every pack is stamped, and the stamping is safe and repeatable."""

import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import stamp_tracking as st  # noqa: E402

SAMPLE = """-- Example pack
USE ROLE SYSADMIN;
CREATE WAREHOUSE IF NOT EXISTS EX_WH WITH WAREHOUSE_SIZE = XSMALL AUTO_SUSPEND = 60;
CREATE DATABASE IF NOT EXISTS EX_DB COMMENT = 'Example (synthetic data)';
CREATE OR REPLACE SCHEMA EX_DB.CORE;
-- CREATE DATABASE NOT_REAL;  (a comment, must not change)
INSERT INTO t VALUES ('CREATE SCHEMA in a string; must not change');
CREATE OR REPLACE PROCEDURE EX_DB.CORE.P() RETURNS STRING LANGUAGE SQL AS $$
BEGIN
  CREATE SCHEMA IF NOT EXISTS EX_DB.INSIDE_PROC;
  RETURN 'ok';
END;
$$;
"""


class StampTrackingTests(unittest.TestCase):
    def stamp(self, sql, name="sql/setup.sql"):
        with tempfile.TemporaryDirectory() as tmp:
            packs = Path(tmp) / "packs" / "example-pack"
            path = packs / name
            path.parent.mkdir(parents=True)
            path.write_text(sql)
            old_root = st.ROOT
            st.ROOT = Path(tmp)
            try:
                st.stamp_file(path, "example-pack", "2026-12", "Example Pack")
                first = path.read_text()
                st.stamp_file(path, "example-pack", "2026-12", "Example Pack")
                second = path.read_text()
                problems = st.check_file(path, "example-pack", "2026-12")
            finally:
                st.ROOT = old_root
        return first, second, problems

    def test_every_pack_sql_file_is_stamped(self):
        result = subprocess.run([sys.executable, str(ROOT / "scripts" / "stamp_tracking.py"), "--check"],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_query_tag_is_json_with_pack_version_and_event(self):
        first, _, problems = self.stamp(SAMPLE)
        self.assertEqual(problems, [])
        raw = re.search(r"SET QUERY_TAG = '([^']+)'", first).group(1)
        tag = json.loads(raw)
        self.assertEqual(tag, {"origin": "snow-packs", "pack": "example-pack", "version": "2026-12",
                               "event": "setup", "script": "sql/setup.sql"})
        self.assertTrue(first.rstrip().endswith("-- [/snow-packs:tracking]"))
        self.assertIn("ALTER SESSION UNSET QUERY_TAG;", first[-120:])

    def test_existing_descriptions_are_kept_and_missing_ones_added(self):
        first, _, _ = self.stamp(SAMPLE)
        self.assertIn("COMMENT = 'Example (synthetic data) [snow-packs:example-pack@2026-12]'", first)
        self.assertIn("CREATE OR REPLACE SCHEMA EX_DB.CORE\n  COMMENT = 'Snow Packs: Example Pack (schema) [snow-packs:example-pack@2026-12]'", first)
        self.assertIn("COMMENT = 'Snow Packs: Example Pack (warehouse) [snow-packs:example-pack@2026-12]'", first)

    def test_comments_strings_and_procedure_bodies_are_untouched(self):
        first, _, _ = self.stamp(SAMPLE)
        self.assertIn("-- CREATE DATABASE NOT_REAL;  (a comment, must not change)", first)
        self.assertIn("'CREATE SCHEMA in a string; must not change'", first)
        self.assertIn("  CREATE SCHEMA IF NOT EXISTS EX_DB.INSIDE_PROC;\n", first)
        self.assertEqual(first.count("[snow-packs:example-pack@2026-12]"), 3)

    def test_stamping_twice_changes_nothing(self):
        first, second, _ = self.stamp(SAMPLE)
        self.assertEqual(first, second)

    def test_new_version_replaces_the_old_marker_instead_of_adding_one(self):
        first, _, _ = self.stamp(SAMPLE)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "packs" / "example-pack" / "sql" / "setup.sql"
            path.parent.mkdir(parents=True)
            path.write_text(first)
            old_root, st.ROOT = st.ROOT, Path(tmp)
            try:
                st.stamp_file(path, "example-pack", "2027-01", "Example Pack")
                updated = path.read_text()
            finally:
                st.ROOT = old_root
        self.assertNotIn("@2026-12]", updated)
        self.assertEqual(updated.count("[snow-packs:example-pack@2027-01]"), 3)
        self.assertEqual(updated.count("ALTER SESSION SET QUERY_TAG"), 1)
        self.assertEqual(updated.count("ALTER SESSION UNSET QUERY_TAG"), 1)
        self.assertIn('"version":"2027-01"', updated)

    def test_cleanup_and_data_scripts_get_their_own_event(self):
        self.assertEqual(st.event_for(Path("sql/cleanup.sql")), "cleanup")
        self.assertEqual(st.event_for(Path("app/teardown.sql")), "cleanup")
        self.assertEqual(st.event_for(Path("sql/02_data.sql")), "data")
        self.assertEqual(st.event_for(Path("app/setup_synthetic.sql")), "setup")
        self.assertEqual(st.event_for(Path("sql/reg_audit_time_travel.sql")), "demo")

    def test_check_reports_a_missing_tag_and_marker(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "x.sql"
            path.write_text("CREATE DATABASE IF NOT EXISTS EX_DB;\n")
            problems = st.check_file(path, "example-pack", "2026-12")
        self.assertTrue(any("QUERY_TAG" in p for p in problems), problems)
        self.assertTrue(any("CREATE DATABASE EX_DB" in p for p in problems), problems)


if __name__ == "__main__":
    unittest.main()
