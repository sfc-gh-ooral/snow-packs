# Snow Pack template

This is the shape of a Snow Pack folder (`packs/<id>/` in the [snow-packs](https://github.com/sfc-gh-ooral/snow-packs) repository): which files it has, what goes in each, and where each topic lives. The rules every pack must meet are in [CONTRIBUTING.md](CONTRIBUTING.md); this page doesn't repeat them.

Two published packs follow this template and are the worked examples; find both in the [catalog](https://sfc-gh-ooral.github.io/snow-packs/):

- Workforce Intelligence
- Auto Finance Portfolio Analytics

## Pack layout

Everything below is relative to `packs/<id>/`.

```text
README.md            Run it: quick start, deploy, objects, cost, limitations, owner
BUILD-GUIDE.md       Understand and adapt it: architecture, KPIs, build with CoCo, map your data
app/ components/ lib/  The app, with Sample and Live data sources behind one interface
sql/setup.sql        Snowflake objects and synthetic data, run top to bottom
sql/cleanup.sql      Removes everything setup created
data/README.md       How the synthetic data is generated, and the planted stories
scripts/             Data generator, hosted-example build, screenshot capture
docs/index.html      The landing page, served at .../snow-packs/packs/<id>/
docs/try/            The hosted example (Sample mode), served at .../packs/<id>/try/
docs/images/         Screenshots for the landing page
docs/DESIGN.md       Palette, type, layout, and motion choices
```

The pack has no `LICENSE` or `CODEOWNERS` file of its own. The repository-root Apache 2.0 `LICENSE` covers every pack, and the owners are one line in the repository's `.github/CODEOWNERS`: `/packs/<id>/  @owner1 @owner2`, with at least two Snowflake employees.

A pack published from the old repository root keeps a `.pages-source` file containing `root`, and its landing page is `packs/<id>/index.html`. New packs use `docs/`.

For a Next.js pack, don't hard-code a base path. `npm run build:example` builds the hosted example in CI with `PAGES_BASE_PATH=/snow-packs/packs/<id>/try`; the pack reads `NEXT_PUBLIC_BASE_PATH`, which `scripts/build-hosted-example.mjs` sets from `PAGES_BASE_PATH` (default `/try`). `docs/try/` is gitignored for these packs and never committed. A static hosted example (plain HTML and JavaScript) is committed in `docs/try/` and uses relative paths.

Any stack works. The worked examples use Next.js with a split data layer (`lib/<topic>-data.ts` interface, a sample source, and a Snowflake source); a Streamlit pack would keep the same files outside `app/`.

`BUILD-GUIDE.md` sits in the pack folder root, not in `docs/`. GitHub Pages serves `docs/`, and Markdown there isn't rendered.

## One home for each topic

Write each topic in full in one place. Everywhere else, give at most one sentence and a link.

| Topic | Home | Elsewhere |
|---|---|---|
| Pitch, scenario, screenshots | `docs/index.html` | README: a one-line summary and the link |
| Prerequisites, quick start, live deploy steps | README | BUILD-GUIDE links to them; never copy commands |
| Objects created, cost and time, known limitations | README | BUILD-GUIDE links to them |
| Customize with Cortex Code (2–3 prompts) | README | BUILD-GUIDE has the full walkthrough |
| Architecture, data flow, how governance is enforced, method notes | BUILD-GUIDE | README "How it works": 3–5 bullets and a link |
| KPI definitions and formulas | BUILD-GUIDE | The app and landing page show values, not definitions |
| Build with CoCo, map your data, validation | BUILD-GUIDE | — |
| Data files, generator, seed, planted stories | `data/README.md` | BUILD-GUIDE's KPI table names the story; README links |
| Design choices | `docs/DESIGN.md` | — |
| Rules (Must and Should), catalog schema | [CONTRIBUTING.md](CONTRIBUTING.md) | — |

## README outline

1. Title, one-line outcome, links to the landing page and hosted example, one screenshot, disclaimer.
2. **What's inside**: screens and the Snowflake capability behind each, in a short table.
3. **Prerequisites**, **Quick start** (Sample mode), and **Live mode** steps. Local example setup starts with `git clone https://github.com/sfc-gh-ooral/snow-packs`, then `cd snow-packs/packs/<id>`.
4. **Objects created** and **Expected cost and time**. Note that the setup scripts set a Snow Packs query tag and add a `[snow-packs:<id>@<updated>]` marker to the comments of the databases, schemas, and warehouses they create (see CONTRIBUTING section 5).
5. **Known limitations**.
6. **Customize with Cortex Code**: 2–3 prompts, then "For the full walkthrough, see [BUILD-GUIDE.md](BUILD-GUIDE.md)."
7. **How it works**: 3–5 bullets and a link to BUILD-GUIDE.
8. **License and disclaimer** (the repository's Apache 2.0 license covers every pack), then the owner and review lines:

```text
Owner: Your Name · Last reviewed: Month YYYY · Reviewed by: Reviewer Name
```

`Reviewed by` names a person, other than the owner, who checked the pack's domain logic and wording. Leave it off until someone has.

## BUILD-GUIDE outline

The build guide is for anyone deploying the pack and adapting it with Cortex Code (CoCo): what the pack is made of, how its numbers are defined, and how to make it your own. Keep it about the build, in plain language.

1. **Outcome and users.** The business problem, who uses the app day to day, and the decision each one makes. A short table works.
2. **Architecture.** A Mermaid diagram (GitHub renders it, so no image to keep current) from source data through Snowflake objects to the app, then a table of Snowflake capabilities and where each is used. Explain how governance is enforced and any method that needs it (for example, how a gap is adjusted). Name objects; the full list stays in the README.
3. **KPIs.** One table: KPI, definition, formula, source object, screen, and what the synthetic data shows. Use the exact formula the code or semantic view uses, and check every value against the data. Name the planted story; its details stay in `data/README.md`.
4. **Build it with CoCo.** Phases from first look to production-shaped, each with a CoCo prompt and a "done when" check. Typical phases: understand the pack, deploy as-is, map your data, adapt the KPIs and screens, tighten governance, validate.
5. **Map your data.** A worksheet table: pack table or column, what it means, your source, notes. List only the columns the KPIs and policies depend on.
6. **Validate.** How to reconcile the KPIs with numbers you already trust, and which guardrails to test before anyone relies on it.

Aim for a guide someone reads in 10 minutes. If one section grows past a screen or two, tighten it before splitting it into another file.

### Example KPI rows

From the Auto Finance Portfolio Analytics build guide:

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| 30+ DPD rate | Share of open contracts 30 or more days past due at month-end | `SUM(dpd30_flag) / SUM(open_flag)` | `AUTO_FINANCE_SV` (`payments`) | Overview, Credit risk | 580–619 band: 4.0% to 10.1% in 12 months (story 1) |
| Look-to-book rate | Funded contracts divided by approved applications | `SUM(funded_flag) / SUM(approved_flag)` | `AUTO_FINANCE_SV` (`applications`) | Overview | About 41% on weekends, 63% on weekdays (story 5) |

## Before you open a pull request

Run the checklist in [CONTRIBUTING.md](CONTRIBUTING.md#10-before-you-submit), and check that no topic above is written in full in two files. A new pack is one pull request to the repository; the full list of what it adds is in [CONTRIBUTING.md](CONTRIBUTING.md#11-add-your-pack-to-the-catalog).
