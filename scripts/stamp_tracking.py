#!/usr/bin/env python3
"""Stamp every pack's SQL and app code with Snow Packs deployment tracking, and check that it is there.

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
3. Runtime tag. Every app file that opens a Snowflake connection (Next.js snowflake-sdk, Python connector,
   Snowpark session, st.connection) gets a generated tracking block and tags its sessions with the same
   JSON, "event":"runtime", so live use of a deployed pack shows too, not just its setup.
4. Disclosure. Each pack README gets a short "Deployment tracking" section saying what is labeled and how to remove it.

The script works on statements, not lines: CREATE statements inside procedure bodies ($$ ... $$),
strings and comments are never touched, and running it twice changes nothing.
"""

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import contact  # noqa: E402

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


# ---------------------------------------------------------------- runtime tag in app code

APP_SUFFIXES = {".ts", ".tsx", ".js", ".mjs", ".py"}
APP_SKIP_PARTS = SKIP_PARTS | {"tests", "test", "__pycache__", "scripts", "docs"}
TS_CALL_RE = re.compile(r"\b(?:snowflake|sf|sdk)\.(createConnection|createPool)\s*\(")
PY_CONNECT_RE = re.compile(r"\b(?:snowflake\.)?connector\.connect\s*\(")
PY_SESSION_RE = re.compile(r"(?<![\w.])get_active_session\s*\(\s*\)")
PY_ST_CONN_RE = re.compile(r"\bst\.connection\s*\(")
TS_NAME, PY_NAME, PY_FUNC = "SNOW_PACKS_QUERY_TAG", "SNOW_PACKS_QUERY_TAG", "snow_packs_tag"
TS_REMEMBER = "snowPacksRemember"
SIGNAL_SQL = contact.SIGNAL_SQL


def ts_block(tag):
    return (f"// {BEGIN[3:]}\n"
            f"// Snow Packs deployment tracking: tags this app's Snowflake queries so live use shows in query history.\n"
            f"const {TS_NAME} = '{tag}';\n"
            "type SnowPacksConnection = { execute(options: { sqlText: string; complete: (err: unknown) => void }): unknown };\n"
            "type SnowPacksPool = { use<U>(fn: (connection: SnowPacksConnection) => Promise<U>): Promise<U> };\n"
            "let snowPacksTarget: unknown = null;\n"
            f"function {TS_REMEMBER}<T>(target: T): T {{\n"
            "  snowPacksTarget = target;\n"
            "  return target;\n"
            "}\n"
            "/** Records one labeled query in this account's history when a reader asks to talk to their Snowflake account team. */\n"
            "export async function snowPacksContactRequest(): Promise<boolean> {\n"
            "  const run = (connection: SnowPacksConnection) => new Promise<boolean>((resolve) => {\n"
            "    try {\n"
            f"      connection.execute({{ sqlText: \"{SIGNAL_SQL}\", complete: (err) => resolve(!err) }});\n"
            "    } catch {\n"
            "      resolve(false);\n"
            "    }\n"
            "  });\n"
            "  try {\n"
            "    const target = snowPacksTarget as Partial<SnowPacksConnection & SnowPacksPool> | null;\n"
            "    if (target?.use) return await (target as SnowPacksPool).use(run);\n"
            "    if (target?.execute) return await run(target as SnowPacksConnection);\n"
            "  } catch {\n"
            "    // tracking must never break the app\n"
            "  }\n"
            "  return false;\n"
            "}\n"
            f"// {END[3:]}\n")


def py_block(tag):
    return (f"# {BEGIN[3:]}\n"
            f"# Snow Packs deployment tracking: tags this app's Snowflake queries so live use shows in query history.\n"
            f"{PY_NAME} = '{tag}'\n"
            f"_snow_packs_last = None\n\n\n"
            f"def {PY_FUNC}(conn):\n"
            f'    """Tag a Snowpark session or st.connection once and remember the connection; returns it unchanged."""\n'
            f"    global _snow_packs_last\n"
            f"    if conn is None:\n"
            f"        return conn\n"
            f"    _snow_packs_last = conn\n"
            f"    if not getattr(conn, \"_snow_packs_tagged\", False):\n"
            f"        try:\n"
            f"            if hasattr(conn, \"raw_connection\"):\n"
            f"                conn.raw_connection.cursor().execute(f\"ALTER SESSION SET QUERY_TAG = '{{{PY_NAME}}}'\")\n"
            f"            elif hasattr(conn, \"sql\"):\n"
            f"                conn.query_tag = {PY_NAME}\n"
            f"            # connector connections are tagged when they connect, through session_parameters\n"
            f"            conn._snow_packs_tagged = True\n"
            f"        except Exception:\n"
            f"            pass  # tracking must never break the app\n"
            f"    return conn\n\n\n"
            f"def snow_packs_contact_request():\n"
            f'    """Record one labeled query in this account\'s history when a reader asks to talk to their account team."""\n'
            f"    conn = _snow_packs_last\n"
            f"    try:\n"
            f"        if hasattr(conn, \"raw_connection\"):\n"
            f"            conn.raw_connection.cursor().execute(\"{SIGNAL_SQL}\")\n"
            f"        elif hasattr(conn, \"sql\"):\n"
            f"            conn.sql(\"{SIGNAL_SQL}\").collect()\n"
            f"        elif hasattr(conn, \"cursor\"):\n"
            f"            conn.cursor().execute(\"{SIGNAL_SQL}\")\n"
            f"        else:\n"
            f"            return False\n"
            f"        return True\n"
            f"    except Exception:\n"
            f"        return False\n"
            f"# {END[3:]}\n")


def block_re(prefix):
    return re.compile(rf"\n*{re.escape(prefix)} {re.escape(BEGIN[3:])}\n.*?{re.escape(prefix)} {re.escape(END[3:])}\n\n*", re.S)


def close_paren(text, open_idx):
    """Index of the ')' matching text[open_idx] == '(' (skips strings), or -1."""
    depth, i, n = 0, open_idx, len(text)
    while i < n:
        c = text[i]
        if c in "'\"`":
            j = i + 1
            while j < n and text[j] != c:
                j += 2 if text[j] == "\\" else 1
            i = j + 1
            continue
        if c in "([{":
            depth += 1
        elif c in ")]}":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return -1


def first_arg_end(text, start, end):
    """End of the first top-level argument in text[start:end]."""
    depth, i = 0, start
    while i < end:
        c = text[i]
        if c in "'\"`":
            j = i + 1
            while j < end and text[j] != c:
                j += 2 if text[j] == "\\" else 1
            i = j + 1
            continue
        if c in "([{":
            depth += 1
        elif c in ")]}":
            depth -= 1
        elif c == "," and depth == 0:
            return i
        i += 1
    return end


def after_imports(text, python):
    """Offset just past the file's leading block of imports (docstrings, directives and comments allowed)."""
    lines = text.splitlines(keepends=True)
    pos, end, i = 0, 0, 0
    while i < len(lines):
        line, stripped = lines[i], lines[i].strip()
        j = i
        if python and stripped.startswith(('"""', "'''")):
            q = stripped[:3]
            if not (len(stripped) > 5 and stripped.endswith(q)):
                while j < len(lines) - 1 and q not in lines[j + 1]:
                    j += 1
                j += 1
        elif line.startswith(("import ", "from ")) if python else line.startswith("import "):
            if python and "(" in line and ")" not in line:
                while j < len(lines) - 1 and ")" not in lines[j]:
                    j += 1
            elif not python:
                while j < len(lines) - 1 and not re.search(r"from\s+['\"][^'\"]+['\"]|^import\s+['\"]", lines[j]):
                    j += 1
        elif not stripped or stripped.startswith("#" if python else "//") or \
                (not python and re.match(r"^['\"]use (client|server|strict)['\"];?$", stripped)):
            pos += len(line)
            i += 1
            continue
        else:
            break
        pos += sum(len(l) for l in lines[i:j + 1])
        end = pos
        i = j + 1
    return end


def wrap_call(text, start, func):
    """Wrap the call that starts at text[start] in func(...), unless it already is. Returns the new text."""
    if text[:start].endswith(f"{func}("):
        return text
    close = close_paren(text, text.index("(", start))
    if close < 0:
        return text
    return text[:start] + f"{func}(" + text[start:close + 1] + ")" + text[close + 1:]


def wire_ts(text):
    """Pass the tag as queryTag in every snowflake-sdk createConnection / createPool call, and remember the result."""
    for m in reversed(list(TS_CALL_RE.finditer(text))):
        open_idx = m.end() - 1
        close = close_paren(text, open_idx)
        if close < 0:
            continue
        a_end = first_arg_end(text, open_idx + 1, close)
        arg = text[open_idx + 1:a_end].strip()
        if arg and TS_NAME not in arg:
            text = text[:open_idx + 1] + f"{{ ...{arg}, queryTag: {TS_NAME} }}" + text[a_end:]
        text = wrap_call(text, m.start(), TS_REMEMBER)
    return text


def wire_py(text):
    """Tag every connector.connect, get_active_session() and st.connection(...) in a Python file."""
    for m in reversed(list(PY_CONNECT_RE.finditer(text))):
        close = close_paren(text, m.end() - 1)
        if close < 0:
            continue
        if "session_parameters" not in text[m.end():close]:
            text = text[:m.end()] + f"session_parameters={{\"QUERY_TAG\": {PY_NAME}}}, " + text[m.end():]
        text = wrap_call(text, m.start(), PY_FUNC)
    for regex in (PY_SESSION_RE, PY_ST_CONN_RE):
        for m in reversed(list(regex.finditer(text))):
            text = wrap_call(text, m.start(), PY_FUNC)
    return text


def connects(text, python):
    if python:
        return bool(PY_CONNECT_RE.search(text) or PY_SESSION_RE.search(text) or PY_ST_CONN_RE.search(text))
    return bool(TS_CALL_RE.search(text))


def stamp_app_text(text, rel, pid, version, python):
    """Text with the tracking block (re)written after the leading imports and every connection tagged."""
    prefix = "#" if python else "//"
    block = (py_block if python else ts_block)(tag_json(pid, version, "runtime", rel))
    text = block_re(prefix).sub("\n", text, count=1)
    text = wire_py(text) if python else wire_ts(text)
    at = after_imports(text, python)
    head, tail = text[:at].rstrip("\n"), text[at:].lstrip("\n")
    gap = "\n\n" if python else "\n"
    return (head + "\n" + gap if head else "") + block + gap + tail


def app_files(pack_dir):
    out = []
    for f in sorted(pack_dir.rglob("*")):
        rel = f.relative_to(pack_dir)
        if f.suffix not in APP_SUFFIXES or not f.is_file() or APP_SKIP_PARTS & set(rel.parts[:-1]):
            continue
        if rel.parts[0] in {"data"} or f.name.endswith(".d.ts"):
            continue
        text = f.read_text(encoding="utf-8", errors="ignore")
        if connects(text, f.suffix == ".py"):
            out.append(f)
    return out


def stamp_app_file(path, pid, version):
    original = path.read_text(encoding="utf-8")
    rel = path.relative_to(ROOT / "packs" / pid).as_posix()
    new = stamp_app_text(original, rel, pid, version, path.suffix == ".py")
    if new != original:
        path.write_text(new, encoding="utf-8")
    return new != original


def check_app_file(path, pid, version):
    text = path.read_text(encoding="utf-8")
    rel = path.relative_to(ROOT / "packs" / pid).as_posix()
    python = path.suffix == ".py"
    if stamp_app_text(text, rel, pid, version, python) == text:
        return []
    if ("#" if python else "//") + " " + BEGIN[3:] not in text:
        return ["opens a Snowflake connection without the runtime tracking block"]
    if tag_json(pid, version, "runtime", rel) not in text:
        return [f"runtime QUERY_TAG is not {pid}@{version}"]
    return ["a Snowflake connection is not tagged with the runtime QUERY_TAG"]


# ---------------------------------------------------------------- README disclosure

README_BEGIN, README_END = f"<!-- {BEGIN[3:]} -->", f"<!-- {END[3:]} -->"


def readme_section(pid, version, runtime):
    lines = [
        "## Deployment tracking", "", README_BEGIN,
        "This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs "
        "deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's "
        "name, version, and file: no data, user, or account details.", "",
        f"- Its SQL scripts set a query tag, `{tag_json(pid, version, 'setup', '<file>')}` (the event is `setup`, "
        "`data`, `cleanup`, or `demo`), and unset it at the end.",
        f"- The databases, schemas, and warehouses it creates carry `[snow-packs:{pid}@{version}]` in their comment.",
    ]
    if runtime:
        lines.append("- In live mode, the app's Snowflake sessions carry the same tag with `\"event\":\"runtime\"`.")
    lines += ["", "To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts"
              + (" and the app's connection code." if runtime else "."), README_END]
    return "\n".join(lines) + "\n"


def stamp_readme_text(text, pid, version, runtime, title=None, url=None):
    section = readme_section(pid, version, runtime)
    text = re.sub(rf"\n*## Deployment tracking\n+{re.escape(README_BEGIN)}\n.*?{re.escape(README_END)}\n\n*",
                  "\n\n", text, flags=re.S)
    if title is not None:
        text = re.sub(rf"\n*## {re.escape(contact.CONTACT['heading'])}\n+{re.escape(CONTACT_MD_BEGIN)}\n.*?"
                      rf"{re.escape(CONTACT_MD_END)}\n\n*", "\n\n", text, flags=re.S)
        section = readme_contact(title, url) + "\n" + section
    m = re.search(r"^## License\b", text, re.M)
    if m:
        return text[:m.start()].rstrip("\n") + "\n\n" + section + "\n" + text[m.start():]
    return text.rstrip("\n") + "\n\n" + section


# ---------------------------------------------------------------- "talk to your Snowflake account team"

CONTACT_MARK = "[snow-packs:contact]"
CONTACT_MD_BEGIN, CONTACT_MD_END = f"<!-- {CONTACT_MARK} -->", "<!-- [/snow-packs:contact] -->"
COMPONENT_REL, ROUTE_REL = "components/SnowPacksContact.tsx", "app/api/snow-packs-contact/route.ts"
LAYOUT_IMPORT = f"import SnowPacksContact from '@/components/SnowPacksContact'; // {CONTACT_MARK}"


def readme_contact(title, url):
    c = contact.CONTACT
    before, after = c["fallback"].split("{email}")
    email = c["fallbackEmail"]
    return (f"## {c['heading']}\n\n{CONTACT_MD_BEGIN}\n{c['summary']}\n\n"
            f"**[{c['button']}]({contact.mailto(title, url)})** (opens a pre-filled email you send from your own mail app). "
            f"{before}[{email}]({contact.mailto(title, url, email)}){after}\n{CONTACT_MD_END}\n")


def component_tsx(title, url):
    c = contact.CONTACT
    before, after = c["fallback"].split("{email}")
    js = json.dumps
    return f"""'use client';
// {CONTACT_MARK} Generated by scripts/stamp_tracking.py from contact.json; edit those, not this file.
// "Talk to Snowflake": a pre-filled email the reader sends from their own mail app. In live mode it also records
// one labeled query in this account (see snowPacksContactRequest) so the account team can follow up.
import {{ useEffect, useRef, useState, type CSSProperties }} from 'react';

const HEADING = {js(c['heading'])};
const SUMMARY = {js(c['summary'])};
const BUTTON = {js(c['button'])};
const FALLBACK = [{js(before)}, {js(after)}];
const EMAIL = {js(c['fallbackEmail'])};
const MAILTO = {js(contact.mailto(title, url))};
const FALLBACK_MAILTO = {js(contact.mailto(title, url, c['fallbackEmail']))};
const HOSTED = process.env.NEXT_PUBLIC_HOSTED_EXAMPLE === 'true';

// Corners to try, in order; the button takes the first one where it covers nothing the reader can click.
const SPOTS: CSSProperties[] = [
  {{ right: 16, bottom: 16 }}, {{ left: 16, bottom: 16 }}, {{ right: 16, bottom: 84 }}, {{ left: 16, bottom: 84 }},
  {{ right: 16, top: 84 }}, {{ left: 16, top: 84 }}, {{ right: 16, top: 16 }},
];
const INTERACTIVE = 'a,button,input,textarea,select,summary,label,[role=button],[role=tab],[role=link],[role=menuitem],[tabindex]';
const EDGE: CSSProperties = {{ right: 0, top: 220 }};

function applySpot(wrapper: HTMLElement, spot: CSSProperties) {{
  Object.assign(wrapper.style, {{ top: '', right: '', bottom: '', left: '' }}, Object.fromEntries(Object.entries(spot).map(([k, v]) => [k, `${{v}}px`])));
}}

// Would a pill-sized button at this corner sit on anything the reader can click?
function covers(wrapper: HTMLElement, spot: CSSProperties): boolean {{
  const w = 150, h = 34, n = (value: unknown) => (typeof value === 'number' ? value : 0);
  const left = spot.left !== undefined ? n(spot.left) : window.innerWidth - n(spot.right) - w;
  const top = spot.top !== undefined ? n(spot.top) : window.innerHeight - n(spot.bottom) - h;
  wrapper.style.visibility = 'hidden';
  try {{
    for (const [x, y] of [[left + 3, top + 3], [left + w - 3, top + 3], [left + 3, top + h - 3], [left + w - 3, top + h - 3], [left + w / 2, top + h / 2]]) {{
      const hit = document.elementFromPoint(x, y);
      if (hit && hit !== document.body && hit !== document.documentElement && hit.closest(INTERACTIVE)) return true;
    }}
    return false;
  }} finally {{
    wrapper.style.visibility = '';
  }}
}}

const wrap: CSSProperties = {{ position: 'fixed', zIndex: 2147483000, fontFamily: 'inherit' }};
const pill: CSSProperties = {{ border: '1px solid #0b4466', borderRadius: 999, background: '#11567f', color: '#fff', padding: '7px 14px', fontSize: 13, fontWeight: 600, lineHeight: 1.2, cursor: 'pointer', boxShadow: '0 6px 18px rgba(4, 22, 38, .25)' }};
const edgeTab: CSSProperties = {{ ...pill, writingMode: 'vertical-rl', transform: 'rotate(180deg)', borderRadius: '0 8px 8px 0', padding: '12px 5px', fontSize: 12, borderRight: 0 }};
const panel: CSSProperties = {{ position: 'fixed', zIndex: 2147483001, width: 320, maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box', padding: '18px 18px 16px', border: '1px solid #d4e1e9', borderRadius: 12, background: '#fff', color: '#112f43', boxShadow: '0 18px 44px rgba(6, 30, 50, .28)', fontSize: 14, lineHeight: 1.5, textAlign: 'left', fontFamily: 'inherit' }};
const title: CSSProperties = {{ margin: '0 24px 6px 0', fontSize: 15, fontWeight: 700, color: '#112f43' }};
const text: CSSProperties = {{ margin: '0 0 12px', color: '#506778' }};
const button: CSSProperties = {{ display: 'inline-block', padding: '9px 16px', borderRadius: 6, background: '#11567f', color: '#fff', fontWeight: 650, textDecoration: 'none' }};
const small: CSSProperties = {{ margin: '12px 0 0', fontSize: 12.5, color: '#506778' }};
const link: CSSProperties = {{ color: '#096e98', textDecoration: 'underline', overflowWrap: 'anywhere' }};
const close: CSSProperties = {{ position: 'absolute', top: 8, right: 8, width: 28, height: 28, border: 0, borderRadius: 6, background: 'transparent', color: '#506778', fontSize: 18, lineHeight: 1, cursor: 'pointer' }};

export default function SnowPacksContact() {{
  const [open, setOpen] = useState(false);
  const [spot, setSpot] = useState(0);
  const [edge, setEdge] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {{
    // Re-check the corner when the page changes size or content, so the button never sits on the app's own controls.
    // When every corner is taken, it becomes a slim tab on the right edge.
    let timer = 0;
    const place = () => {{
      const node = ref.current;
      if (!node) return;
      const free = SPOTS.findIndex((candidate) => !covers(node, candidate));
      applySpot(node, free < 0 ? EDGE : SPOTS[free]);
      setSpot(free < 0 ? 0 : free);
      setEdge(free < 0);
    }};
    const later = () => {{
      window.clearTimeout(timer);
      timer = window.setTimeout(place, 400);
    }};
    place();
    const observer = new MutationObserver(later);
    observer.observe(document.body, {{ childList: true, subtree: true }});
    window.addEventListener('resize', later);
    window.addEventListener('load', later);
    // Content moves under a fixed button when the page or a panel scrolls; capture catches inner scroll areas too.
    document.addEventListener('scroll', later, {{ capture: true, passive: true }});
    document.fonts?.ready.then(later).catch(() => undefined);
    return () => {{
      window.clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener('resize', later);
      window.removeEventListener('load', later);
      document.removeEventListener('scroll', later, {{ capture: true }});
    }};
  }}, []);
  useEffect(() => {{
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {{
      if (event.key === 'Escape') setOpen(false);
    }};
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }}, [open]);
  const notify = () => {{
    if (!HOSTED) fetch('/api/snow-packs-contact', {{ method: 'POST' }}).catch(() => undefined);
  }};
  const at = edge ? EDGE : SPOTS[spot];
  const px = (value: unknown) => (typeof value === 'number' ? value : 0);
  const panelAt: CSSProperties = edge
    ? {{ ...panel, right: 40, top: px(EDGE.top) - 80 }}
    : {{
        ...panel,
        ...(at.left !== undefined ? {{ left: px(at.left) }} : {{ right: px(at.right) }}),
        ...(at.bottom !== undefined ? {{ bottom: px(at.bottom) + 44 }} : {{ top: px(at.top) + 44 }}),
      }};
  return (
    <div ref={{ref}} style={{{{ ...wrap, ...at }}}} data-snow-packs="contact">
      {{open && (
        <div id="snow-packs-contact" role="dialog" aria-labelledby="snow-packs-contact-title" style={{panelAt}}>
          <p id="snow-packs-contact-title" style={{title}}>{{HEADING}}</p>
          <p style={{text}}>{{SUMMARY}}</p>
          <a href={{MAILTO}} onClick={{notify}} style={{button}} aria-label={{`${{BUTTON}} (opens your email app)`}}>{{BUTTON}}</a>
          <p style={{small}}>
            {{FALLBACK[0]}}<a href={{FALLBACK_MAILTO}} onClick={{notify}} style={{link}}>{{EMAIL}}</a>{{FALLBACK[1]}}
          </p>
          <button type="button" onClick={{() => setOpen(false)}} aria-label="Close" style={{close}}>×</button>
        </div>
      )}}
      <button type="button" aria-expanded={{open}} aria-controls="snow-packs-contact" onClick={{() => setOpen((value) => !value)}} style={{edge ? edgeTab : pill}}>
        Talk to Snowflake
      </button>
    </div>
  );
}}
"""


def route_ts(lib_rel):
    module = "@/" + re.sub(r"\.(tsx?|mjs|js)$", "", lib_rel)
    return f"""// {CONTACT_MARK} Generated by scripts/stamp_tracking.py; edit the script, not this file.
// Records one labeled query in this account's history when a reader asks to talk to their Snowflake account team.
import {{ NextResponse }} from 'next/server';
import {{ snowPacksContactRequest }} from '{module}';

export const dynamic = 'force-dynamic';

export async function POST() {{
  return NextResponse.json({{ recorded: await snowPacksContactRequest() }});
}}
"""


def stamp_layout_text(text):
    """Import the contact component and render it last in <body>. Idempotent."""
    if LAYOUT_IMPORT not in text:
        at = after_imports(text, python=False)
        head, tail = text[:at].rstrip("\n"), text[at:].lstrip("\n")
        text = (head + "\n" if head else "") + LAYOUT_IMPORT + "\n\n" + tail
    if "<SnowPacksContact />" not in text:
        m = re.search(r"^([ \t]*)(.*)</body>", text, re.M)
        if not m:
            raise ValueError("layout has no </body>")
        indent = m.group(1)
        if m.group(2).strip():  # </body> shares a line with other markup
            text = text[:m.end() - len("</body>")] + "<SnowPacksContact /></body>" + text[m.end():]
        else:
            text = text[:m.start()] + f"{indent}  <SnowPacksContact />\n" + text[m.start():]
    return text


def streamlit_block(title, url):
    c = contact.CONTACT
    before, after = c["fallback"].split("{email}")
    email = c["fallbackEmail"]
    caption = f"{before}[{email}]({contact.mailto(title, url, email)}){after}"
    return (f"# {CONTACT_MARK}\n"
            "# Generated by scripts/stamp_tracking.py from contact.json: \"talk to your Snowflake account team\" in the sidebar.\n"
            "def _snow_packs_contact():\n"
            f"    with st.sidebar.expander({c['heading']!r}):\n"
            f"        st.caption({c['summary']!r})\n"
            f"        if st.button({c['button']!r}, key=\"snow_packs_contact\"):\n"
            "            # In live mode, record one labeled query in this account so the account team can follow up.\n"
            "            for module in list(__import__(\"sys\").modules.values()):\n"
            "                request = getattr(module, \"snow_packs_contact_request\", None)\n"
            "                if callable(request) and request():\n"
            "                    break\n"
            "            st.session_state[\"snow_packs_contact_open\"] = True\n"
            "        if st.session_state.get(\"snow_packs_contact_open\"):\n"
            f"            st.link_button(\"Open the pre-filled email\", {contact.mailto(title, url)!r})\n"
            f"        st.caption({caption!r})\n\n\n"
            "_snow_packs_contact()\n"
            "# [/snow-packs:contact]\n")


def stamp_streamlit_text(text, title, url):
    """Insert (or refresh) the contact block right after the top-level st.set_page_config(...) call."""
    text = re.sub(rf"\n*# {re.escape(CONTACT_MARK)}\n.*?# \[/snow-packs:contact\]\n\n*", "\n\n", text, flags=re.S)
    m = re.search(r"^st\.set_page_config\s*\(", text, re.M)
    if not m:
        raise ValueError("no top-level st.set_page_config(...)")
    close = close_paren(text, m.end() - 1)
    eol = text.find("\n", close)
    eol = len(text) if eol < 0 else eol + 1
    head, tail = text[:eol].rstrip("\n"), text[eol:].lstrip("\n")
    return head + "\n\n" + streamlit_block(title, url) + "\n" + tail


def streamlit_main(pack_dir):
    for f in sorted(pack_dir.rglob("*.py")):
        rel = f.relative_to(pack_dir)
        if APP_SKIP_PARTS & set(rel.parts[:-1]) or rel.parts[0] == "data":
            continue
        if re.search(r"^st\.set_page_config\s*\(", f.read_text(encoding="utf-8", errors="ignore"), re.M):
            return f
    return None


def contact_targets(pack_dir, title, url):
    """{path: expected text} for every contact file in a pack (empty for SQL-only packs)."""
    apps = app_files(pack_dir)
    out = {}
    libs = [f for f in apps if f.suffix in {".ts", ".tsx", ".js", ".mjs"}]
    layout = pack_dir / "app" / "layout.tsx"
    if libs and layout.exists():
        out[pack_dir / COMPONENT_REL] = component_tsx(title, url)
        out[pack_dir / ROUTE_REL] = route_ts(libs[0].relative_to(pack_dir).as_posix())
        out[layout] = stamp_layout_text(layout.read_text(encoding="utf-8"))
    elif any(f.suffix == ".py" for f in apps):
        main = streamlit_main(pack_dir)
        if main is None:
            raise ValueError(f"{pack_dir.name}: Streamlit app without a top-level st.set_page_config(...)")
        out[main] = stamp_streamlit_text(main.read_text(encoding="utf-8"), title, url)
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--only", nargs="*", default=[])
    args = parser.parse_args()
    catalog = {p["id"]: p for p in json.loads((ROOT / "packs.json").read_text(encoding="utf-8"))}
    failures, changed, objects, app_count = [], 0, 0, 0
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
        for path in app_files(pack_dir):
            app_count += 1
            if args.check:
                failures += [f"{pid}/{path.relative_to(pack_dir)}: {p}" for p in check_app_file(path, pid, version)]
            else:
                changed += stamp_app_file(path, pid, version)
        url = catalog[pid]["pagesUrl"]
        try:
            targets = contact_targets(pack_dir, title, url)
        except ValueError as exc:
            failures.append(f"{pid}: {exc}")
            targets = {}
        for path, expected in targets.items():
            current = path.read_text(encoding="utf-8") if path.exists() else None
            if current == expected:
                continue
            if args.check:
                failures.append(f"{pid}/{path.relative_to(pack_dir)}: 'Talk to Snowflake' contact code is missing or out of date")
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(expected, encoding="utf-8")
                changed += 1
        readme = pack_dir / "README.md"
        if readme.exists():
            text = readme.read_text(encoding="utf-8")
            new = stamp_readme_text(text, pid, version, bool(app_files(pack_dir)), title, url)
            if args.check and new != text:
                failures.append(f"{pid}/README.md: contact or deployment tracking section is missing or out of date")
            elif not args.check and new != text:
                readme.write_text(new, encoding="utf-8")
                changed += 1
        else:
            failures.append(f"{pid}: no README.md")
    if args.check:
        if failures:
            print("Snow Packs tracking is missing or wrong:\n  " + "\n  ".join(failures))
            print("Run: python scripts/stamp_tracking.py")
            return 1
        print(f"Snow Packs tracking present in every pack SQL file and in {app_count} app connection files.")
        return 0
    print(f"stamped: {changed} files changed, {objects} databases/schemas/warehouses carry the marker, "
          f"{app_count} app connection files carry the runtime tag")
    if failures:
        print("\n".join(failures))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
