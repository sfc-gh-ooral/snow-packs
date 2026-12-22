#!/usr/bin/env python3
"""Stamp every pack's SQL with Snow Packs deployment tracking, and check that it is there.

    python scripts/stamp_tracking.py            # add or refresh tracking in every pack
    python scripts/stamp_tracking.py --check    # exit 1 if any pack is missing it (used by CI)
    python scripts/stamp_tracking.py --only <id> [<id> ...]

Two things identify a Snow Pack in a customer's account, so its deployments can be found in query
history and account metadata (for example Snowhouse PST.SVCS) without anything leaving the account:

1. Query tag. Each SQL script starts by setting QUERY_TAG to a small JSON document and ends by unsetting it:
       {"origin":"snow-packs","pack":"<id>","version":"<updated>","event":"setup|cleanup|demo|data","script":"<file>"}
2. Object comments. Every database, schema and warehouse a pack creates carries a marker in its COMMENT:
       [snow-packs:<id>@<updated>]
   An existing description is kept and the marker is appended; objects without one get a short description.

The script works on statements, not lines: CREATE statements inside procedure bodies ($$ ... $$),
strings and comments are never touched, and running it twice changes nothing.
"""

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP_PARTS = {"node_modules", ".next", "out", "try"}
MARKER_RE = re.compile(r"\[snow-packs:[a-z0-9-]+@[0-9]{4}-[0-9]{2}\]")
BEGIN, END = "-- [snow-packs:tracking]", "-- [/snow-packs:tracking]"
TAGGED_RE = re.compile(r"ALTER\s+SESSION\s+SET\s+QUERY_TAG\s*=\s*'(\{[^']*\"origin\"\s*:\s*\"snow-packs\"[^']*\})'", re.I)
OBJECT_RE = re.compile(
    r"^CREATE\s+(?:OR\s+REPLACE\s+)?(?:TRANSIENT\s+|MANAGED\s+ACCESS\s+)?(DATABASE|SCHEMA|WAREHOUSE)\s+"
    r"(?!ROLE\b)(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_][A-Za-z0-9_$.]*|\"[^\"]+\")", re.I)


def event_for(path):
    name = path.name.lower()
    if re.search(r"cleanup|teardown|uninstall|drop", name):
        return "cleanup"
    if re.search(r"data|load|seed|synthetic", name) and "setup" not in name:
        return "data"
    if re.search(r"setup|install|deploy|^0?1[_-]", name):
        return "setup"
    return "demo"


def tag_json(pid, version, event, script):
    return json.dumps({"origin": "snow-packs", "pack": pid, "version": version, "event": event, "script": script},
                      separators=(",", ":"))


def header(pid, version, event, script):
    return (f"{BEGIN}\n"
            f"-- Snow Packs deployment tracking: tags this script's queries so the deployment shows in query history.\n"
            f"ALTER SESSION SET QUERY_TAG = '{tag_json(pid, version, event, script)}';\n"
            f"{END}\n")


def footer():
    return f"\n{BEGIN}\nALTER SESSION UNSET QUERY_TAG;\n{END}\n"


def statements(sql):
    """Yield (start, end) spans of top-level statements, skipping comments, strings and $$ blocks."""
    i, n, start = 0, len(sql), 0
    while i < n:
        c = sql[i]
        if sql.startswith("--", i):
            j = sql.find("\n", i)
            i = n if j < 0 else j + 1
        elif sql.startswith("/*", i):
            j = sql.find("*/", i + 2)
            i = n if j < 0 else j + 2
        elif sql.startswith("$$", i):
            j = sql.find("$$", i + 2)
            i = n if j < 0 else j + 2
        elif c == "'":
            j = i + 1
            while j < n:
                if sql[j] == "'" and j + 1 < n and sql[j + 1] == "'":
                    j += 2
                elif sql[j] == "\\" and j + 1 < n:
                    j += 2
                elif sql[j] == "'":
                    break
                else:
                    j += 1
            i = j + 1
        elif c == '"':
            j = sql.find('"', i + 1)
            i = n if j < 0 else j + 1
        elif c == ";":
            yield start, i
            i += 1
            start = i
        else:
            i += 1
    if sql[start:].strip():
        yield start, n


def code_start(text):
    """Offset of the first character that is not whitespace or a comment."""
    i = 0
    while i < len(text):
        if text[i].isspace():
            i += 1
        elif text.startswith("--", i):
            j = text.find("\n", i)
            i = len(text) if j < 0 else j + 1
        elif text.startswith("/*", i):
            j = text.find("*/", i + 2)
            i = len(text) if j < 0 else j + 2
        else:
            return i
    return len(text)


def comment_clause(stmt):
    """(start, end, value) of a top-level COMMENT = '...' in a CREATE statement, or None."""
    for m in re.finditer(r"\bCOMMENT\s*=\s*'", stmt, re.I):
        j = m.end()
        out = []
        while j < len(stmt):
            if stmt[j] == "'" and j + 1 < len(stmt) and stmt[j + 1] == "'":
                out.append("'")
                j += 2
            elif stmt[j] == "'":
                return m.start(), j + 1, "".join(out)
            else:
                out.append(stmt[j])
                j += 1
    return None


def quote(value):
    return "'" + value.replace("'", "''") + "'"


def stamp_objects(sql, pid, version, title):
    """Add the marker to every top-level CREATE DATABASE / SCHEMA / WAREHOUSE. Returns (sql, count)."""
    marker = f"[snow-packs:{pid}@{version}]"
    edits = []
    for s, e in statements(sql):
        stmt = sql[s:e]
        offset = code_start(stmt)
        body = stmt[offset:]
        m = OBJECT_RE.match(body)
        if not m:
            continue
        kind = m.group(1).upper()
        found = comment_clause(body)
        if found:
            cs, ce, value = found
            value = MARKER_RE.sub("", value).rstrip()
            new_value = f"{value} {marker}".strip()
            new_body = body[:cs] + f"COMMENT = {quote(new_value)}" + body[ce:]
        else:
            description = f"Snow Packs: {title} ({kind.lower()}) {marker}"
            new_body = body.rstrip() + f"\n  COMMENT = {quote(description)}"
        if new_body != body:
            edits.append((s + offset, e, new_body))
    for s, e, new_body in reversed(edits):
        sql = sql[:s] + new_body + sql[e:]
    return sql, len(edits)


def strip_tracking(sql):
    return re.sub(rf"\n?{re.escape(BEGIN)}\n.*?{re.escape(END)}\n", "", sql, flags=re.S)


def stamp_file(path, pid, version, title):
    original = path.read_text(encoding="utf-8")
    sql = strip_tracking(original)
    sql, objects = stamp_objects(sql, pid, version, title)
    rel = path.relative_to(ROOT / "packs" / pid).as_posix()
    body = sql.rstrip("\n")
    sql = header(pid, version, event_for(path), rel) + body + "\n" + footer()
    if sql != original:
        path.write_text(sql, encoding="utf-8")
    return sql != original, objects


def pack_sql_files(pack_dir):
    return sorted(f for f in pack_dir.rglob("*.sql") if not (SKIP_PARTS & set(f.relative_to(pack_dir).parts[:-1])))


def check_file(path, pid, version):
    """Problems with one SQL file's tracking, as a list of strings."""
    sql = path.read_text(encoding="utf-8")
    problems = []
    tags = TAGGED_RE.findall(sql)
    if not tags:
        problems.append("no Snow Packs QUERY_TAG")
    for raw in tags:
        tag = json.loads(raw)
        if tag.get("pack") != pid or tag.get("version") != version:
            problems.append(f"QUERY_TAG names {tag.get('pack')}@{tag.get('version')}, expected {pid}@{version}")
    if not re.search(r"ALTER\s+SESSION\s+UNSET\s+QUERY_TAG\s*;\s*(?:--[^\n]*\n|\s)*\Z", sql, re.I):
        problems.append("does not end by unsetting QUERY_TAG")
    marker = f"[snow-packs:{pid}@{version}]"
    for s, e in statements(sql):
        body = sql[s:e][code_start(sql[s:e]):]
        m = OBJECT_RE.match(body)
        if m and marker not in body:
            problems.append(f"CREATE {m.group(1).upper()} {m.group(2)} has no {marker} comment")
    return problems


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--only", nargs="*", default=[])
    args = parser.parse_args()
    catalog = {p["id"]: p for p in json.loads((ROOT / "packs.json").read_text(encoding="utf-8"))}
    failures, changed, objects = [], 0, 0
    for pack_dir in sorted(p for p in (ROOT / "packs").iterdir() if p.is_dir()):
        pid = pack_dir.name
        if args.only and pid not in args.only:
            continue
        if pid not in catalog:
            failures.append(f"{pid}: not in packs.json")
            continue
        version, title = catalog[pid]["updated"], catalog[pid]["title"]
        files = pack_sql_files(pack_dir)
        if not files:
            failures.append(f"{pid}: no SQL files")
        for path in files:
            if args.check:
                failures += [f"{pid}/{path.relative_to(pack_dir)}: {p}" for p in check_file(path, pid, version)]
            else:
                did, count = stamp_file(path, pid, version, title)
                changed += did
                objects += count
    if args.check:
        if failures:
            print("Snow Packs tracking is missing or wrong:\n  " + "\n  ".join(failures))
            print("Run: python scripts/stamp_tracking.py")
            return 1
        print("Snow Packs tracking present in every pack SQL file.")
        return 0
    print(f"stamped: {changed} files changed, {objects} databases/schemas/warehouses carry the marker")
    if failures:
        print("\n".join(failures))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
