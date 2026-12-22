# Snow Packs

**Ideas for your industry. A head start for your business.**

Snow Packs is a catalog of industry-specific Snowflake showcases and starting points. Published examples connect business challenges to sample-data experiences and reusable code. Browse for inspiration, explore an example, and adapt it to your own environment with Cortex Code.

**[Browse the catalog](https://sfc-gh-ooral.github.io/snow-packs/) · [Contribute a pack](CONTRIBUTING.md) · [Propose an idea](https://github.com/sfc-gh-ooral/snow-packs/issues/new?template=pack-proposal.md)**

## Verticals

Packs are tagged by **industry**; industries are grouped into broader **verticals**. Financial Services is live today, and more vertical catalogs are planned.

| Vertical | Status | Industries | Catalog |
| --- | --- | --- | --- |
| **Financial Services** | Live | Banking, Payments, Financial Services, Insurance, Wealth Management, Capital Markets, Asset Management | [Open catalog](https://sfc-gh-ooral.github.io/snow-packs/finserv/) |
| **Energy and Utilities** | Coming soon | Energy, Utilities, Oil and Gas | [Open catalog](https://sfc-gh-ooral.github.io/snow-packs/energy/) |
| **Healthcare and Life Sciences** | Coming soon | Healthcare, Life Sciences, Pharma | [Open catalog](https://sfc-gh-ooral.github.io/snow-packs/hcls/) |
| **Manufacturing and Industrial** | Coming soon | Manufacturing, Industrial, Automotive | [Open catalog](https://sfc-gh-ooral.github.io/snow-packs/manufacturing/) |
| **Media and Entertainment** | Coming soon | Media, Entertainment, Advertising | [Open catalog](https://sfc-gh-ooral.github.io/snow-packs/media/) |
| **Public Sector** | Coming soon | Public Sector, Government, Education | [Open catalog](https://sfc-gh-ooral.github.io/snow-packs/public-sector/) |
| **Retail and Consumer Goods** | Coming soon | Retail, Consumer Goods | [Open catalog](https://sfc-gh-ooral.github.io/snow-packs/retail/) |
| **Telecommunications** | Coming soon | Telecommunications, Telecom | [Open catalog](https://sfc-gh-ooral.github.io/snow-packs/telecom/) |

[Browse all packs](https://sfc-gh-ooral.github.io/snow-packs/) and choose an industry to explore examples.

Packs are showcases and starting points, not production certifications. Review each pack's setup requirements, validation evidence, costs, and limitations before adapting it.

## How to use a pack

1. **Browse** by industry, function, or business outcome.
2. **Try the example.** Follow the local Quick Start when a hosted example is not available. Mock AI responses are illustrative, not live inference.
3. **Fork the repo**, or select **Use this template** if the pack offers it.
4. **Deploy using its README** into your own Snowflake account. Review prerequisites, permissions, regional feature availability, and compute costs first.
5. **Adapt with Cortex Code.** Start in an isolated development environment and review generated changes before executing them.

Example customization prompts:

> Explain this pack's data model and map it to my sample schema without changing any objects.

> Replace the synthetic data with my development tables. Propose the least-privilege access and validation plan before making changes.

> Add a business-specific KPI and explain its calculation, tests, and limitations.

Never put customer data, secrets, or identifying business logic into a public issue, PR, or example. Validate AI-generated output and involve the relevant business owner before relying on it.

## How to contribute

Read the [contribution guide](CONTRIBUTING.md) and follow the [pack template](TEMPLATE.md). Open one PR adding the pack folder, its CODEOWNERS entry, catalog metadata and card images, and the matching README row. No new repository is created.

Before publishing, each pack needs a landing page with app screenshots, an app that runs in a no-account mode on synthetic data, capability callouts, deploy/customization instructions, a build guide, a named owner, and a last-reviewed date. The repository's root Apache 2.0 license covers every pack. Listing is not a certification that a pack is production-ready.

## Run this catalog locally

From the repository root:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

From the repository root, build the static site and serve the output:

```bash
python3 scripts/build_site.py --skip-builds   # writes _site/
cd _site && python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000`. Opening pages directly with `file://` does not support loading the JSON catalog reliably. `--skip-builds` skips the Next.js hosted examples, which are built in CI.

`scripts/build_site.py` assembles the home page, vertical catalogs, and pack landing pages from `home.html`, `index.html`, `soon.html`, the styles and scripts, `packs.json`, `verticals.json`, and each pack's published files. Next.js hosted examples are built in CI with the correct Pages base path. There is no analytics, remote font, or third-party script on the catalog pages. Search stays in the browser; catalog data is loaded from same-origin `packs.json`.

To update the link-preview image, edit `assets/social-card.html` and screenshot it at 1200×630 to `assets/social-card.png` (e.g., with Playwright). Slack and other apps cache previews, so links already shared may keep the old image.

### Checks

```bash
python3 -m json.tool packs.json
node --check app.js
# Optional browser regression tests (Python Playwright + Chromium required):
python3 -m unittest discover -s tests -v
```

The optional tests start their own localhost server and cover filters, search, links in rendered cards, error recovery, input safety, mobile overflow, color schemes, and basic keyboard access. They are not required to serve or deploy the site.

GitHub Actions runs the checks and browser tests on every pull request and push to `main` (`.github/workflows/ci.yml`), building only the changed pack folders on pull requests. Every Monday, `.github/workflows/pack-check.yml` runs `python3 scripts/check_packs.py`; it checks the published page, example, and monorepo folder links, and warns if a pack folder lacks `README.md` or `BUILD-GUIDE.md`.

### GitHub Pages

In **Settings > Pages**, set **Source** to **GitHub Actions**. `.github/workflows/pages.yml` builds the hosted examples, assembles the complete site, and deploys after a push to `main`. If a pack build fails, the workflow does not deploy, leaving the previous site in place. The [live site](https://sfc-gh-ooral.github.io/snow-packs/) updates when that workflow finishes.

## License and disclaimer

This repository, including every pack in `packs/`, is licensed under [Apache 2.0](LICENSE).

Snow Packs are illustrative examples provided as-is, not official Snowflake products, and are not supported by Snowflake Support. They contain no customer data; examples use synthetic or publicly available data. Review and test before any production use.

Nothing here is legal, regulatory, compliance, or financial advice. AI-generated output can be inaccurate; validate it before relying on it. Running a pack in your account uses Snowflake credits and storage that you pay for.

Snowflake, Cortex, Snowpark, and Streamlit are trademarks of Snowflake Inc. Other names are fictional or belong to their owners.

Site and catalog metadata reviewed: **December 1, 2026**. Deployment readiness is a separate review.
