"""Contact wording and links for "talk to your Snowflake account team", shared by the site and generated pack code.

contact.json at the repository root is the single source for the copy and the fallback address. A reader's
email is always sent from their own mail app; nothing is collected by the site or the packs.
"""

import json
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
CONTACT = json.loads((ROOT / "contact.json").read_text(encoding="utf-8"))
SIGNAL_SQL = "SELECT 'snow-packs:contact_request' AS SNOW_PACKS_EVENT"


def fill(text, title, url):
    return text.replace("{title}", title).replace("{url}", url)


def mailto(title, url, to=""):
    subject = quote(fill(CONTACT["subject"], title, url), safe="")
    body = quote("\n".join(fill(line, title, url) for line in CONTACT["body"]), safe="")
    return f"mailto:{to}?subject={subject}&body={body}"


def landing_panel(title, url):
    """Self-contained HTML block for a pack's landing page (scoped styles, no script)."""
    from html import escape
    before, after = CONTACT["fallback"].split("{email}")
    email = CONTACT["fallbackEmail"]
    return (
        '<aside class="sp-contact" data-snow-packs="contact" aria-labelledby="sp-contact-title">\n'
        "<style>\n"
        ".sp-contact{box-sizing:border-box;width:calc(100% - 32px);max-width:1080px;margin:56px auto;padding:26px 30px;"
        "border:1px solid rgba(41,181,232,.5);border-radius:12px;background:rgba(41,181,232,.08);color:inherit;"
        "font-family:inherit;text-align:left}\n"
        ".sp-contact h2{margin:0 0 8px;font-size:1.3rem;line-height:1.3;color:inherit}\n"
        ".sp-contact p{margin:0 0 16px;line-height:1.55;color:inherit;max-width:680px}\n"
        ".sp-contact .sp-contact-button{display:inline-block;padding:11px 20px;border-radius:6px;background:#11567f;"
        "color:#fff;text-decoration:none;font-weight:650;font-size:.95rem}\n"
        ".sp-contact .sp-contact-button:hover{background:#0b4466}\n"
        ".sp-contact a:focus-visible{outline:3px solid #29b5e8;outline-offset:3px}\n"
        ".sp-contact .sp-contact-fallback{margin:16px 0 0;font-size:.9rem;opacity:.9}\n"
        ".sp-contact .sp-contact-fallback a{color:inherit;text-decoration:underline;overflow-wrap:anywhere}\n"
        "@media (max-width:600px){.sp-contact{margin:36px auto;padding:20px}}\n"
        "</style>\n"
        f'<h2 id="sp-contact-title">{escape(CONTACT["heading"])}</h2>\n'
        f'<p>{escape(CONTACT["summary"])}</p>\n'
        f'<a class="sp-contact-button" href="{escape(mailto(title, url))}" '
        f'aria-label="{escape(CONTACT["button"])} about {escape(title)} (opens your email app)">{escape(CONTACT["button"])}</a>\n'
        f'<p class="sp-contact-fallback">{escape(before)}<a href="{escape(mailto(title, url, email))}">{escape(email)}</a>{escape(after)}</p>\n'
        "</aside>\n")


def add_landing_panel(page_html, title, url):
    """Insert the panel before the page's first <footer>, or before </body>. Idempotent."""
    if 'data-snow-packs="contact"' in page_html:
        return page_html
    panel = landing_panel(title, url)
    lower = page_html.lower()
    at = lower.find("<footer")
    if at < 0:
        at = lower.rfind("</body>")
    if at < 0:
        return page_html + panel
    return page_html[:at] + panel + page_html[at:]
