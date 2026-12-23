# Contribute a Snow Pack

Use this guide while you build, so your pack is ready to list in [Snow Packs](https://sfc-gh-ooral.github.io/snow-packs/) without rework. The catalog is customer-facing: readers are business and technical people at customers and prospects.

A pack has three parts: a **landing page** (the guide), an **app** customers can click through, and the **code**. All packs live in one public repository, [snow-packs](https://github.com/sfc-gh-ooral/snow-packs), each in its own folder `packs/<id>/`. The catalog links to the guide and the pack folder and shows a screenshot of the app on its card.

**Every new pack ships an app.** Many business leaders never log in to Snowflake or don't have permission to run code, so the app must also work in a **no-account mode** on synthetic data. They should be able to click around and see what's possible in minutes. Script- or worksheet-only packs are no longer accepted as new listings; existing ones are being upgraded with front ends.

**Must** items are required before listing. **Should** items are strongly recommended; call out any you skip in your pull request.

## Read this first

Snow Packs is **one repository**. Snowflake limits how many public repositories we can have, so:

- **Do not create a new repository for your pack.** Not for a draft, not for a demo, not to try something out. Every pack is a folder, `packs/<id>/`, in this repository, added by a pull request.
- **Do not add a `LICENSE` file to your pack.** The Apache 2.0 license at the repository root covers every pack.
- **Do not turn on GitHub Pages anywhere else.** The whole site, including your landing page and hosted example, is published from this repository when your pull request merges.
- **Do not commit a built hosted example for a Next.js pack.** `docs/try/` is built in CI.
- **Work on a branch or a fork, and open a pull request.** Don't push straight to `main`.
- **Never put customer data, credentials, or real names in a pack, an issue, or a pull request.**

If you built a pack in your own repository first, don't leave it public: bring it here (see [Moving a pack from its own repository](#moving-a-pack-from-its-own-repository)), then delete the old repository.

Not sure where something goes? Open a draft pull request and ask.

## 1. Pick the use case

- **Must:** Start from a business problem a specific industry recognizes (e.g., "reproduce a regulatory report as filed"), not from a feature ("a Time Travel demo").
- **Must:** Choose one primary **industry** and one **business function**. Reuse existing catalog labels where possible: Banking, Insurance, Payments, Capital Markets, Wealth Management, Asset Management, Financial Services · Finance, Operations, Risk, Compliance, Claims, Underwriting, Advisory, Investments. New labels automatically become filter chips.
- **Must:** The `industry` value in `packs.json` must be listed under exactly one vertical in [`verticals.json`](verticals.json). The site has a home page and one catalog page per industry. FinServ is live; the other industries (alphabetical after it) are coming soon and have generated coming-soon pages. If your pack is for a coming-soon industry, set that vertical's `status` to `live` in the same pull request.
- **Should:** Check the catalog first. If your idea matches a **Work in progress** concept, say so in your pull request; your pack replaces that placeholder.

## 2. Pack folder setup

No new repository is ever created. Your pack is a folder in the Snow Packs repository.

- **Must:** Put the pack in `packs/<id>/`, where `<id>` is a unique lowercase, hyphenated short topic (the same `id` as in `packs.json`).
- **Must not:** Add a `LICENSE` file to the pack. The repository's root Apache 2.0 `LICENSE` covers every pack.
- **Must:** Make `packs/<id>/docs/` the pack's landing page: `docs/index.html` and `docs/images/`. It is served at `https://sfc-gh-ooral.github.io/snow-packs/packs/<id>/`. Packs that were published from the old repository root keep a `.pages-source` file containing `root`, and their landing page is `packs/<id>/index.html`; new packs use `docs/` and need no marker.
- **Must:** Add one line for your pack to `.github/CODEOWNERS`: `/packs/<id>/  @owner1 @owner2`. List at least two Snowflake employees, so someone at Snowflake is always reachable about the code. Snowflake's public-repository policy requires this. Owners need write access to the repository, or GitHub ignores them; ask the maintainer to add them as collaborators.
- **Must:** Contribute through a pull request. If you don't have write access, open it from a fork.
- **Should:** Follow the layout and outlines in [TEMPLATE.md](TEMPLATE.md). It shows which file each topic lives in, so the README, build guide, and data notes don't repeat each other.

## 3. The landing page

Write for a customer seeing it for the first time. The landing page is your pitch: make it as polished and visual as possible, so readers can picture exactly what they could have.

- **Must:** Lead with the business problem and outcome on the first screen, in plain language: a one-line headline and a one-paragraph scenario.
- **Must:** Show the finished end product with **screenshots of the running app** (see [Capture screenshots with CoCo](#capture-screenshots-with-coco)). Readers should understand the result without running anything.
- **Must:** Give every screenshot a caption that says what the reader is looking at and which Snowflake capability produced it, plus alt text.
- **Should:** Tell the story with several screenshots (overview first, then key drill-downs), or a short captioned video or GIF of the main workflow.
- **Must:** Name the Snowflake capability behind each step or component (e.g., "MATCH_RECOGNIZE finds the spoofing sequence"). Only claim capabilities you used and tested.
- **Must:** Show a visible disclaimer: synthetic data, illustrative logic, not production or regulatory/compliance advice.
- **Must:** Link to the pack folder in the repository and relevant Snowflake documentation.
- **Should:** Show prerequisites, time to complete, and expected cost near the top.
- **Should:** Work on a phone-width screen and in dark mode.
- **Should:** Avoid trackers and analytics. Bundle small libraries (e.g., a syntax highlighter) in the pack folder instead of loading them from a CDN.
- **Must not:** Use official Snowflake logo files or trademarked imagery. A generic icon or text wordmark is fine.
- **Must not:** Describe internal sales motions ("SEs use this to…", "customers ask us…"). Keep it about the reader's business.

### Capture screenshots with CoCo

Capture screenshots however works for your app. The simplest way is to let CoCo run the finished app and take them in its built-in browser:

1. **Maximize the CoCo browser window** first, so screenshots are full-size and the layout isn't squeezed into a narrow panel.
2. Ask CoCo to start the app on its synthetic data (the no-account mode, if it has one) and open it in the built-in browser.
3. Ask it to click through the main workflow and screenshot each key screen, for example: "Run the app, click through the overview, a drill-down, and the AI Q&A, and take a full-window screenshot of each. Save them to `docs/images/`."
4. Review every image: synthetic data only, no account URLs, user names, tokens, or internal tabs.
5. Ask CoCo to add the images to the landing page with captions and alt text, then check the page at desktop and phone width.

A capture script (for example, Playwright) or your own screenshot tool works too. Whatever you use, aim for 16:10 shots, and don't capture from your everyday, signed-in browser: it can show account URLs, user names, and internal tabs.

Keep images in the pack (e.g., `packs/<id>/docs/images/`), ideally under 500 KB each, and refresh them whenever the UI changes.

**Optional video.** A 15–30 second captioned clip or GIF of the main workflow helps a lot on the landing page. Record it with any screen recorder, or a tool such as Playwright, and encode it locally (e.g., with ffmpeg). Every number on screen must come from the pack's synthetic data. Don't add claims, stock footage, or mock UI.

## 4. The app

The app is what customers remember. Build an experience for the people who would use it day to day, such as an investigator inbox, a portfolio dashboard, or a chat with an agent, not a tour of SQL.

- **Must:** An end-user app with a real workflow: navigation, drill-downs, and the key decision or action. Any of these work:
  - A **local web app** (e.g., React or another framework) that also connects to Snowflake.
  - **Streamlit in Snowflake**, or an app on **Snowpark Container Services**.
  - A **Cortex Agent** or **Cortex Analyst** chat experience inside an app.
- **Must:** A **no-account mode**: the app runs on bundled synthetic data with **no Snowflake account, credentials, or installs beyond the README's quick start**. Set `setup` to `local` in the catalog entry. A hosted example is even better; it is served at `https://sfc-gh-ooral.github.io/snow-packs/packs/<id>/try/`. Put that URL in `demoUrl` so the card shows **Try it!**. A working example replaces the card's screenshot **Preview**; the screenshots still appear in the pack's details and in the site's header.
- **Must:** In no-account mode, clearly label anything simulated, such as "Sample AI response" for mocked Cortex output versus live inference.
- **Must:** A **live mode** that runs the same app against Snowflake on synthetic data, so readers can see the real capabilities and adapt it to their own data.
- **Should:** A **Sample / Live switch** in the app header that always shows which mode is on. Default to Live when a Snowflake connection is configured, and let readers stay in Sample mode even when one is. If there's no connection and the reader picks Live, show the setup steps (for example, the `.env.local` lines and the restart command) or a link to the README. Never collect Snowflake credentials in the browser. The hosted example is always Sample mode, so its switch should point to the pack's live-mode guide. Don't fall back silently: if a live call fails, show the error rather than sample data.
- **Must:** Make simulated AI calls feel like real ones. In Sample mode, wait a few seconds before showing a scripted answer (for example, 4 to 8 seconds, with a little jitter) and show staged progress steps that name what the live path really does, such as "Applying row access policy", "Generating SQL with Cortex Analyst", and "Checking the response with Cortex Guard". Keep the scripted answer labeled as a sample. In Live mode, show the same steps while the real call runs, with no added delay, and report the measured latency. Keep the steps truthful: only list work the live path performs.
- **Should:** Make the Snowflake capability visible in the UI, e.g., a small "Powered by Cortex Agents" or "Row access policy applied" badge on the component that uses it.
- **Should:** Polish matters: consistent styling, realistic synthetic names and numbers, no empty states or error screens in the main flow.
- **Must:** If the hosted example is a Next.js app, do not hard-code a base path. CI builds it with `npm run build:example` and `PAGES_BASE_PATH=/snow-packs/packs/<id>/try`; the pack reads `NEXT_PUBLIC_BASE_PATH`, which `scripts/build-hosted-example.mjs` sets from `PAGES_BASE_PATH` (default `/try`). `docs/try/` is gitignored for these packs and never committed.
- **Must:** A static hosted example (plain HTML and JavaScript in `docs/try/`) is committed and uses relative paths only.
- **Must:** The hosted example is usable at phone width (about 390 px): no sideways page scroll, navigation reachable, and wide tables or charts scroll inside their own box.

### Design and polish

Snow Packs should look like products a first-time visitor wants to use, not starter templates. Use the bar set by Auto Finance Portfolio Analytics and Workforce Intelligence (both in the [catalog](https://sfc-gh-ooral.github.io/snow-packs/)), but give your pack its own look. How you get there is up to you.

- **Must:** A professional, enterprise-ready app shell: clear navigation, a logo mark or wordmark, and a visible Sample/Live indicator.
- **Must:** Rich, purpose-built screens rather than raw tables: KPIs with trends, readable charts, sortable or filterable lists, and a drill-down detail view.
- **Must:** A look of its own. Don't reuse another pack's palette, layout, or hero. Landing page and app share one visual identity.
- **Must:** Title the app with the pack's plain name (e.g., "Workforce Intelligence"). A real, plain word that fits is fine (e.g., "Odometer"); don't invent coined brand names.
- **Should:** Thoughtful motion and states: transitions, loading skeletons, and helpful empty, loading, and error states. Readable contrast (WCAG AA) in both color schemes.
- **Should:** Note your design choices (palette, type, layout) briefly in `docs/DESIGN.md` so later contributors keep them consistent.
- **Should:** Make every clickable card or row work from the keyboard and on touch (a real button or link, or `role="button"` with Enter and Space), and check each screen at 390px and 1440px: no horizontal page scroll, key numbers visible without side-scrolling, text at least 11px, and WCAG AA contrast. A weekly [design check](.github/workflows/design-check.yml) runs the open-source [Impeccable](https://github.com/pbakaus/impeccable) detector on hosted examples and reports findings as advice. It catches only part of what a manual pass does, so don't treat a clean run as done.

### Add a front end with CoCo

Already have a working SQL script or notebook? Ask CoCo to build the app on top of it. For example:

- "Build a Streamlit app on top of the views in `sql/<topic>.sql`: an alert queue sorted by severity, with a drill-down that shows each case's timeline. Add a mock-data mode that reads `data/sample_results.json` so it runs without a Snowflake connection."
- "Turn this guide into a local React app with a sidebar, a KPI dashboard, and a detail page. Use the captured results as mock data, and label every mocked AI response."
- "Add a 'View as' role switcher that shows how the same data looks to each persona, using the row access and masking policies in the script."
- "Add a Sample / Live switch to the header. When there's no Snowflake connection, show the setup steps instead of switching. In Sample mode, make each AI button wait a few seconds and show staged reasoning steps that match what the live call does."

Then ask CoCo to run the app, click through the workflow, and capture the screenshots for the landing page and catalog card (see [Capture screenshots with CoCo](#capture-screenshots-with-coco)).
- **Should:** Run the [Impeccable](https://impeccable.style) detector on your built pages before you open a PR, for example `npx impeccable detect <your-dev-url>`, and note any findings you chose to keep. It is advisory: it flags generic AI-style defaults, low contrast, and tiny text, and it does not replace the checks above.

## 5. Snowflake setup and sample data

- **Must:** Run entirely on **synthetic data** generated by or shipped with the pack. Generate it **deterministically** (a fixed seed, same numbers every run) so screenshots match what readers get, and note the planted stories in `data/README.md`.
- **Must:** Keep Snowflake setup self-contained: create a dedicated database and warehouse (XSMALL, short auto-suspend) and change nothing that already exists.
- **Must:** Include a cleanup step that removes everything the setup created: databases, warehouses, roles, tasks, apps, and dynamic tables.
- **Must:** Stamp every SQL script and app connection with **Snow Packs deployment tracking**, so a deployment and its use can be recognized from Snowflake metadata (query history and object comments, which Snowflake can see in Snowhouse) without the pack sending anything anywhere. Don't write it by hand: run `python scripts/stamp_tracking.py` after you add or change any `.sql` file (including files your data generator rewrites) or any code that opens a Snowflake connection, and commit the result. CI runs `python scripts/stamp_tracking.py --check` and fails if anything is missing. The tool adds three things:
  - A **query tag** at the start of each script and an unset at the end, so every statement the script runs carries the pack ID, version (`updated` in `packs.json`), event (`setup`, `cleanup`, `data`, or `demo`), and script name:
    ```sql
    ALTER SESSION SET QUERY_TAG = '{"origin":"snow-packs","pack":"<id>","version":"<updated>","event":"setup","script":"sql/setup.sql"}';
    -- ... the script ...
    ALTER SESSION UNSET QUERY_TAG;
    ```
  - A **marker** in the `COMMENT` of every database, schema, and warehouse the pack creates. An existing description is kept and the marker is appended: `COMMENT = 'Auto Finance Portfolio Analytics example (synthetic data) [snow-packs:auto-finance-portfolio-analytics@2026-11]'`.
  - A **runtime tag** on every Snowflake connection the app opens in live mode, with the same JSON and `"event":"runtime"`, so actual use of a deployed pack shows, not only its setup. The tool writes a `SNOW_PACKS_QUERY_TAG` constant in a tracking block after the file's imports and wires it in: `queryTag` on `snowflake-sdk` `createConnection` and `createPool`; `session_parameters` on `snowflake.connector.connect`; and the generated `snow_packs_tag(...)` helper around `get_active_session()` and `st.connection(...)`, which sets the tag once and never raises. If you open connections another way, set the tag yourself and make sure `--check` still passes.

  Keep all of it in the files; don't edit or remove the lines between the `[snow-packs:tracking]` markers. The tags and comments contain only the pack's name, version, and file; never put customer, user, or account information in them. The same run also writes each README's **Deployment tracking** section, which tells customers what is labeled and how to remove it.
- **Must:** Offer a way to reach the customer's Snowflake account team. `python scripts/stamp_tracking.py` generates it everywhere, so don't build your own: a **Work on this with Snowflake** section in the README, a **Talk to Snowflake** button in every Next.js app (`components/SnowPacksContact.tsx`, rendered from `app/layout.tsx`) and a sidebar section in every Streamlit app (between `[snow-packs:contact]` markers). Each opens a pre-filled email the reader sends from their own mail app. In live mode the app also runs one labeled query, `SELECT 'snow-packs:contact_request'`, in the reader's account so their account team can see the request. The site adds the same panel to every published landing page. The wording and the fallback address for readers who don't know their account team are in `contact.json`; if you change them, also update the copy at the top of `app.js` (a test checks they match) and rerun the stamp tool.
- **Should:** Run setup top to bottom in one worksheet or notebook, with no find-and-replace.

## 6. Security and least privilege

- **Must:** Keep credentials, tokens, keys, account identifiers, secret-bearing URLs, and internal hostnames out of code, screenshots, sample output, and **commit history**. If something leaks, revoke it immediately, then rewrite history. Report it through the hosting platform's private security process; never repeat it in an issue.
- **Must:** Redact user names in captured output (e.g., `<YOUR_USER>`).
- **Should:** Offer a **least-privilege path**, not only `USE ROLE ACCOUNTADMIN`: a short block that creates a demo role with only the grants the example needs. Regulated customers will ask.
- **Should:** Note edition requirements (e.g., Enterprise for masking, Access History, or Time Travel beyond one day) and a Standard Edition fallback where possible.

## 7. Customer data and confidentiality

- **Must not:** Include customer names, logos, data, identifiers, account details, or identifiable business logic, even renamed. Start from synthetic data, not scrubbed customer records.
- **Must not:** Reference deals, internal programs, internal-only projects, or non-public roadmap features.
- **Must:** Use generally available features or clearly labeled preview features.

## 8. The README and build guide: deploy and adapt

The README is how to run the pack; `BUILD-GUIDE.md` is how it works and how to adapt it. [TEMPLATE.md](TEMPLATE.md) has the outline of each.

In the README:

- **Must:** Prerequisites: edition, role, features, tested versions, and regions if relevant.
- **Must:** Step-by-step run instructions and a list of what gets created; a table of objects works well.
- **Must:** Expected compute cost and time.
- **Must:** Known limitations, stated honestly (e.g., "Dynamic Tables don't support MATCH_RECOGNIZE, so spoofing runs on demand").
- **Must:** A **Customize with Cortex Code** section with two or three prompts tailored to your pack, such as:
  - "Explain this pack's data model and map it to my schema without changing any objects."
  - "Replace the synthetic data with my development tables. Propose least-privilege access and a validation plan first."
  - "Adjust the alert thresholds for my volumes and explain the trade-offs."
- **Must:** An **owner** and **last-reviewed date**, e.g., `Owner: Jane Doe · Last reviewed: November 2026`. Add `· Reviewed by: <name>` once someone other than the owner has checked the domain logic.
- **Must:** A license statement (the repository's Apache 2.0 `LICENSE` covers every pack) and an as-is disclaimer: an illustrative example, not an official Snowflake product, and not supported by Snowflake Support.

In `BUILD-GUIDE.md`, in the pack folder root (`packs/<id>/`):

- **Must** for new packs, **Should** for packs listed before December 2026: a build guide with the architecture (a diagram and the Snowflake capabilities used), a KPI table with the formulas the code uses, a phased **Build it with CoCo** walkthrough, a data-mapping worksheet, and validation steps.
- **Must:** KPI formulas and values match the code and the synthetic data.
- **Should:** Link to the README for commands, objects, and limitations instead of copying them.

## 9. Claims and wording

- **Must:** Describe outcomes as possibilities ("helps analysts spot…"), not guarantees. Avoid unmeasured numbers such as "cuts review time 80%".
- **Must:** Qualify results from planted or synthetic cases, e.g., "12 alerts and no false positives **on this synthetic data set**".
- **Should:** Use "example", "guide", or "showcase" rather than "demo" on customer-facing pages.
- **Should:** Write short, plain sentences, and define industry acronyms once.

## 10. Before you submit

- [ ] Opened the pack's Pages URL and its folder in the repository in a signed-out browser window; both load correctly.
- [ ] Ran setup, clicked through every screen and AI feature in live mode, recorded cost and time for the README, then ran cleanup and confirmed nothing was left.
- [ ] Ran `python scripts/stamp_tracking.py` after the last SQL or connection-code change, and `python scripts/stamp_tracking.py --check` passes.
- [ ] Page output matches what the example produces today.
- [ ] Searched files and history for secrets and real names (e.g., `git log -p | grep -iE "password|token|secret|account"`).
- [ ] The README states the license (the repository's Apache 2.0 `LICENSE`; the pack has no `LICENSE` file of its own), the owner, and the review date.
- [ ] The **Customize with Cortex Code** section is present.
- [ ] `BUILD-GUIDE.md` is present, and no topic is written in full in both it and the README (see [TEMPLATE.md](TEMPLATE.md#one-home-for-each-topic)).
- [ ] The app runs in no-account mode from a fresh clone of the repository using only the README quick start.
- [ ] Landing page shows captioned screenshots of the running app.
- [ ] Reviewed every screenshot for real data, account URLs, user names, and secrets.
- [ ] Checked the page at phone width.
- [ ] Checked the hosted example signed out: every script and stylesheet loads (no 404s) and the app renders.
- [ ] Met every item in [Design and polish](#design-and-polish).
- [ ] `.github/CODEOWNERS` has a `/packs/<id>/` line with at least two Snowflake employees.
- [ ] The pull request adds the pack folder, the CODEOWNERS line, the `packs.json` entry, 2 to 8 card images, and updated counts in `tests/test_catalog.py`.
- [ ] If the pack's industry was coming soon, its vertical in `verticals.json` is now `live`.

## 11. Add your pack to the catalog

A new pack is **one pull request** to [snow-packs](https://github.com/sfc-gh-ooral/snow-packs). If you don't have write access, open it from a fork. It adds:

1. The folder `packs/<id>/`.
2. The `/packs/<id>/` line in `.github/CODEOWNERS` (see section 2).
3. One object in [`packs.json`](packs.json) using the schema below.
4. **2 to 8 card preview screenshots** of your app's key screens (main dashboard first), saved as `assets/packs/<id>-1.jpg`, `<id>-2.jpg`, and so on: 16:10, 960×600, ideally under 100 KB each, with alt text in `packs.json`. Readers see them in a carousel when they hover or tap **Preview** on your card (cards with a `demoUrl` show **Try it!** instead) and in the pack's details. They live in this repository, so the catalog never loads outside images.
6. The updated hard-coded counts in `tests/test_catalog.py`, as earlier pack additions did.
7. If your industry is coming soon, its vertical flipped to `live` in [`verticals.json`](verticals.json).

Pull requests run the catalog tests plus a build and checks for only the pack folders they change. Pushes to `main` deploy the site through the GitHub Actions Pages workflow. `scripts/build_site.py` assembles the site.

Before you open the pull request, serve the site locally with `python3 -m http.server 8000 --bind 127.0.0.1` and check search, filters, empty results, keyboard navigation, narrow layout, and both color schemes. In the pull request, complete the checklist and note any skipped **Should** items or limitations.

**One JSON entry updates the pack catalog:** cards, filters, counts, and search. The README links readers to the interactive catalog and summarizes the verticals.

Not ready to build yet? Use [the proposal form](https://github.com/sfc-gh-ooral/snow-packs/issues/new?template=pack-proposal.md).

### Catalog schema

```json
{
  "id": "contact-driver-analytics",
  "title": "Contact Driver Analytics",
  "summary": "Find opportunities to reduce repeat contacts and escalations by connecting call drivers, sentiment trends, and transcript insights in one view.",
  "industry": "Financial Services",
  "function": "Operations",
  "outcome": "serve-clients",
  "features": ["Cortex AI", "Sentiment Analysis", "Text Classification"],
  "tags": ["contact center", "calls", "customer experience"],
  "setup": "local",
  "images": [
    { "src": "assets/packs/contact-driver-analytics-1.jpg", "alt": "Dashboard: call volume, sentiment, and escalation KPIs with a weekly trend" },
    { "src": "assets/packs/contact-driver-analytics-2.jpg", "alt": "AI insights: executive summary, key findings, and recommendations from Cortex" },
    { "src": "assets/packs/contact-driver-analytics-3.jpg", "alt": "Screen three: what it shows and which capability powers it" },
    { "src": "assets/packs/contact-driver-analytics-4.jpg", "alt": "Screen four: what it shows and which capability powers it" }
  ],
  "pagesUrl": "https://sfc-gh-ooral.github.io/snow-packs/packs/contact-driver-analytics/",
  "demoUrl": "https://sfc-gh-ooral.github.io/snow-packs/packs/contact-driver-analytics/try/",
  "repoUrl": "https://github.com/sfc-gh-ooral/snow-packs/tree/main/packs/contact-driver-analytics",
  "author": "Your name",
  "updated": "2026-11"
}
```

- `id`: unique, kebab-case.
- `summary`: one sentence, business outcome first, without unmeasured promises.
- `features`: a nonempty list of capabilities you verified.
- `pagesUrl`, `repoUrl`: verified, permanent HTTPS URLs in the form shown above. Never use authentication nonces or expiring signed URLs.
- `demoUrl`: `.../packs/<id>/try/` for a hosted, no-install example if one exists; otherwise an empty string, and the card points readers to the pack folder. Don't put local-server addresses or setup instructions here.
- `author`, `updated`: the owner and `YYYY-MM` of the latest review, matching the README. Published cards show the owner as **By Your Name**, and every owner appears in the **Built by** strip under the catalog.

Optional fields:

- `authorUrl`: optional link for your name on the card, e.g. `https://www.linkedin.com/in/your-handle`. Only LinkedIn profile URLs are accepted. Add only your own profile. Not allowed on work-in-progress entries.
- `featured`: set by the catalog maintainer, not in contributor PRs. Featured packs lead the default view; the rest alternate across industries, with hosted examples and newer packs first.
- `outcome`: the business outcome tile the pack appears under: `catch-financial-crime`, `prove-compliance`, `manage-risk`, or `serve-clients`. Required for new packs. Ask the maintainers if none fits; new outcomes are added in `app.js`.
- `images`: 2–8 preview screenshots, each `{ "src": "assets/packs/<id>-<n>.jpg", "alt": "…" }` (`.jpg`, `.png`, or `.webp`). The `alt` text doubles as the carousel caption, so describe what the screen shows and which capability powers it. Required for new packs. Not allowed on work-in-progress entries.
- `setup`: `local` (default) when the app runs in no-account mode; `snowflake` only for older listings that run solely in the reader's account. See section 4. Not allowed on work-in-progress entries.
- `tags`: extra plain-text search terms. Feature tags are already searchable.
- `workInProgress`: boolean, default `false`. Use `true` only for an approved placeholder concept: set `features` to `[]` and all three URLs to empty strings, and describe the use case as planned, without implementation claims or release dates. The card shows **Work in progress** with no links or capability tags. Remove the flag and add verified capabilities and links when the pack is published.
- `access`: `public` (default) or `internal`. Internal listings need maintainer approval and public-safe descriptions only. This is a label, **not an access control**: all JSON is public, so the destination must enforce authentication.

## Moving a pack from its own repository

Every existing pack was imported into this repository on December 18, 2026, from the default branch of its old repository, without git history. Authorship is kept in each pack's README and in `packs.json`.

- **Existing pack owners:** your pack is already here at `packs/<id>/`, with its landing page and hosted example at the new URLs. Check it, then **delete your old `sfguide-*` repository** so we stay within the public-repository limit. Send any further changes as a pull request to your pack folder. If your old repository has an open pull request or an unmerged branch (for example a rebuild), tell the maintainer before deleting it, so that work can be imported first.
- **Anyone with a pack in a repository of their own that isn't here yet:** don't publish it. Add it as a folder in this repository by pull request. Maintainers can import a repository with `scripts/import_pack.py` (it copies the code without history, rewrites the old URLs, and makes a Next.js pack's base path a build input), or you can copy the files yourself and follow [section 2](#2-pack-folder-setup). Then delete the old repository.

## Keep it current

- Re-run the app and setup when Snowflake features or syntax change, refresh screenshots and the card previews if the UI changed, then update the review date in the README and catalog.
- Fix broken links quickly, and tell the maintainers if you move or rename a pack folder.
- Update validation notes when evidence is no longer current.
- If you step away, hand ownership to someone else or ask for the pack to be delisted.

Maintainers review additions against this guide. Listing is not an endorsement, certification, production approval, or Snowflake Support commitment, and metadata review is not end-to-end deployment validation.

## Disclaimer

Snow Packs are illustrative examples provided as-is, not official Snowflake products, and are not supported by Snowflake Support. They contain no customer data. The repository's Apache 2.0 license covers every pack. Review and test before any production use.
