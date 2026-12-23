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


TS_APP = """import 'server-only';
import snowflake from 'snowflake-sdk';

const config = { account: 'x' };
export const one = snowflake.createConnection(config);
export const pool = snowflake.createPool(options(role), { max: 4 });
"""

PY_APP = '''"""Data access."""
from __future__ import annotations

import os
import streamlit as st


def session():
    from snowflake.snowpark.context import get_active_session
    return get_active_session()


def conn():
    return st.connection("snowflake")


def local(name):
    import snowflake.connector
    return snowflake.connector.connect(connection_name=name, role="R")
'''


class RuntimeTagTests(unittest.TestCase):
    def stamp_app(self, text, python, version="2026-12"):
        rel = "app/data.py" if python else "lib/snowflake.ts"
        return st.stamp_app_text(text, rel, "example-pack", version, python)

    def test_node_connections_and_pools_get_query_tag(self):
        out = self.stamp_app(TS_APP, python=False)
        self.assertIn("snowflake.createConnection({ ...config, queryTag: SNOW_PACKS_QUERY_TAG })", out)
        self.assertIn("snowflake.createPool({ ...options(role), queryTag: SNOW_PACKS_QUERY_TAG }, { max: 4 })", out)
        tag = json.loads(re.search(r"SNOW_PACKS_QUERY_TAG = '([^']+)'", out).group(1))
        self.assertEqual(tag, {"origin": "snow-packs", "pack": "example-pack", "version": "2026-12",
                               "event": "runtime", "script": "lib/snowflake.ts"})
        self.assertLess(out.index("from 'snowflake-sdk'"), out.index("SNOW_PACKS_QUERY_TAG ="))
        self.assertLess(out.index("SNOW_PACKS_QUERY_TAG ="), out.index("const config"))

    def test_python_connector_snowpark_and_st_connection_are_tagged(self):
        out = self.stamp_app(PY_APP, python=True)
        self.assertIn("return snow_packs_tag(get_active_session())", out)
        self.assertIn('return snow_packs_tag(st.connection("snowflake"))', out)
        self.assertIn('connect(session_parameters={"QUERY_TAG": SNOW_PACKS_QUERY_TAG}, connection_name=name', out)
        self.assertLess(out.index("import streamlit"), out.index("SNOW_PACKS_QUERY_TAG ="))
        compile(out, "data.py", "exec")

    def test_python_helper_tags_once_and_never_raises(self):
        ns = {}
        out = self.stamp_app(PY_APP, python=True)
        block = out[out.index("# [snow-packs:tracking]"):out.index("# [/snow-packs:tracking]")]
        exec(block, ns)  # only the generated block: it must need nothing beyond the standard library

        class Session:
            query_tag = None
        s = Session()
        self.assertIs(ns["snow_packs_tag"](s), s)
        self.assertEqual(json.loads(s.query_tag)["event"], "runtime")

        class Broken:
            @property
            def query_tag(self):
                return None

            @query_tag.setter
            def query_tag(self, value):
                raise RuntimeError("no")
        b = Broken()
        self.assertIs(ns["snow_packs_tag"](b), b)

    def test_runtime_stamping_twice_changes_nothing(self):
        for text, python in ((TS_APP, False), (PY_APP, True)):
            once = self.stamp_app(text, python)
            self.assertEqual(self.stamp_app(once, python), once)

    def test_new_version_replaces_the_runtime_tag(self):
        for text, python in ((TS_APP, False), (PY_APP, True)):
            updated = self.stamp_app(self.stamp_app(text, python), python, version="2027-01")
            self.assertIn('"version":"2027-01"', updated)
            self.assertNotIn('"version":"2026-12"', updated)
            self.assertEqual(updated.count("[snow-packs:tracking]"), 1)

    def test_check_reports_an_untagged_connection(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "packs" / "example-pack" / "lib" / "snowflake.ts"
            path.parent.mkdir(parents=True)
            path.write_text(TS_APP)
            old_root, st.ROOT = st.ROOT, Path(tmp)
            try:
                missing = st.check_app_file(path, "example-pack", "2026-12")
                st.stamp_app_file(path, "example-pack", "2026-12")
                ok = st.check_app_file(path, "example-pack", "2026-12")
                path.write_text(path.read_text() + "export const two = snowflake.createConnection(config);\n")
                untagged = st.check_app_file(path, "example-pack", "2026-12")
            finally:
                st.ROOT = old_root
        self.assertEqual(ok, [])
        self.assertTrue(missing and "runtime tracking block" in missing[0], missing)
        self.assertTrue(untagged and "not tagged" in untagged[0], untagged)

    def test_readme_disclosure_goes_before_license_and_is_refreshed(self):
        readme = "# Pack\n\nIntro.\n\n## License\n\nApache 2.0.\n"
        once = st.stamp_readme_text(readme, "example-pack", "2026-12", runtime=True)
        self.assertLess(once.index("## Deployment tracking"), once.index("## License"))
        self.assertIn('"event":"runtime"', once)
        self.assertEqual(st.stamp_readme_text(once, "example-pack", "2026-12", runtime=True), once)
        newer = st.stamp_readme_text(once, "example-pack", "2027-01", runtime=False)
        self.assertEqual(newer.count("## Deployment tracking"), 1)
        self.assertIn("[snow-packs:example-pack@2027-01]", newer)
        self.assertNotIn("2026-12", newer)
        self.assertNotIn('"event":"runtime"', newer)


if __name__ == "__main__":
    unittest.main()
