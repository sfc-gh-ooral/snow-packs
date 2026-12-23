# Data Product Publisher

Turn a proprietary dataset into a governed data product on Snowflake: package it in tiers, publish one share per tier with a semantic view for plain-English questions, preview it as each kind of subscriber, and read usage down to the column to spot upsell, churn risk and data nobody uses.

**[Guide and screenshots](https://sfc-gh-ooral.github.io/snow-packs/packs/data-product-publisher/)** · **[Try it, no account needed](https://sfc-gh-ooral.github.io/snow-packs/packs/data-product-publisher/try/)**

![Product catalog: KPI tiles, three tier cards with their shares and database roles, and the first dataset freshness cards](docs/images/01-catalog.png)

> Synthetic data and illustrative logic. Northwind Data (the provider), its 40 issuers and its 12 subscribers are fictional; list prices are invented. Not investment, pricing, legal or compliance advice.

## What's inside

| Screen | What it shows | Snowflake capability |
|---|---|---|
| Catalog | Datasets, tiers, freshness, subscriber entitlement matrix | Secure Data Sharing (provider side), database roles |
| Package & publish | What each tier's share carries; masking preview on live rows as all three tiers; AI-drafted listing copy and sample questions; the semantic view | Secure views, Dynamic Data Masking, `SHOW GRANTS TO SHARE`, AI_COMPLETE, semantic view |
| Consumer preview | Ask the product questions as a Basic, Standard or Premium subscriber | Cortex Agents with Cortex Analyst over the semantic view, run as a per-tier role |
| Usage & revenue | Reads by subscriber, dataset and column; upsell, churn-risk, unused-table and concentration signals; subscriber drill-down | SQL views over a simulated listing-usage log |

## Prerequisites

- **Edition:** Enterprise or higher (Dynamic Data Masking).
- **Role:** ACCOUNTADMIN to run `sql/setup.sql` (it creates roles, a warehouse, a database and shares). The app then runs as the least-privilege `DPP_DEMO_ROLE` and three preview roles.
- **Cortex AI:** AI_COMPLETE with `claude-sonnet-4-5`, Cortex Analyst and Cortex Agents available in your region, or [cross-region inference](https://docs.snowflake.com/en/user-guide/snowflake-cortex/cross-region-inference) enabled.
- **Local:** Node.js 20.19 or later. Tested with Next.js 16.3, snowflake-sdk 3.4, on an AWS US region account in December 2026.

## Quick start (Sample mode, no account)

```bash
git clone https://github.com/sfc-gh-ooral/snow-packs
cd snow-packs/packs/data-product-publisher
npm ci
npm run dev
```

Open http://localhost:3000. The header switch shows **Sample**: every screen reads `lib/mock/sample.json`, recorded from a live run. AI and agent answers are those recorded answers, replayed after a few seconds and labeled **Sample AI response**. In Sample mode the consumer preview answers the five suggested questions only.

## Live mode: deploy to your account

1. Open `sql/setup.sql` in a Snowsight SQL worksheet and run it top to bottom as ACCOUNTADMIN (about 45 seconds). It grants the pack roles to the user who runs it.
2. Create a key pair and register the public key on that user (commands in `.env.example`).
3. Copy `.env.example` to `.env.local` and set `SNOWFLAKE_ACCOUNT`, `SNOWFLAKE_USERNAME` and `SNOWFLAKE_PRIVATE_KEY_PATH`. Keep the key outside the repository; `.env.local` is git-ignored.
4. Run `npm run dev`. The header switches to **Live**; you can still choose Sample. If a live call fails, the screen shows the error instead of sample data.
5. When you are done, run `sql/cleanup.sql` as ACCOUNTADMIN. Its last four `SHOW` commands should return no rows.

To refresh the bundled sample after changing the SQL, run the app in Live mode and `BASE_URL=http://localhost:3000 npm run capture-sample`; then `npm run build:example` rebuilds the hosted example in `docs/try/`.

## Objects created

| Object | Name | Purpose |
|---|---|---|
| Roles | `DPP_DEMO_ROLE` | Provider team: owns everything, used by the app |
| | `DPP_BASIC_CONSUMER`, `DPP_STANDARD_CONSUMER`, `DPP_PREMIUM_CONSUMER` | Preview roles, each granted one tier's database role |
| Warehouse | `DPP_WH` | XSMALL, `AUTO_SUSPEND = 60` |
| Database | `DATA_PRODUCT_DEMO` | Schemas `SOURCE` (provider tables), `PRODUCT` (what is shared), `OPS` (operations) |
| Database roles | `BASIC_TIER`, `STANDARD_TIER`, `PREMIUM_TIER` | The tiers; each share carries one |
| Tables | `SOURCE.COMPANY_REFERENCE`, `DAILY_PRICES`, `FUNDAMENTALS_QUARTERLY`, `ESG_SCORES`, `CREDIT_EVENTS` | Synthetic provider dataset |
| Secure views | `PRODUCT.COMPANY_REFERENCE`, `DAILY_PRICES`, `FUNDAMENTALS_QUARTERLY`, `ESG_SCORES`, `CREDIT_EVENTS` | The product; Basic sees 90 days of prices |
| Masking policies | `PRODUCT.STANDARD_UP_NUM`, `PREMIUM_ONLY_NUM`, `PREMIUM_ONLY_BOOL` | Column tiers via `IS_DATABASE_ROLE_IN_SESSION` |
| Semantic view | `PRODUCT.ISSUER_INTELLIGENCE_SV` | Natural-language access, granted to every tier |
| Shares | `DPP_BASIC_SHARE`, `DPP_STANDARD_SHARE`, `DPP_PREMIUM_SHARE` | One per tier, no consumer accounts added |
| Cortex Agent | `OPS.PRODUCT_AGENT` | Cortex Analyst tool over the semantic view |
| Operations | `OPS.CONFIG`, `TIERS`, `PRODUCT_TABLES`, `PRODUCT_COLUMNS`, `CONSUMERS`, `CONSUMER_USAGE`, `LISTING_DRAFTS`; views `ENTITLEMENTS`, `USAGE_ENRICHED`, `CONSUMER_SUMMARY`, `TABLE_USAGE`, `REGION_TABLE_USAGE`, `USAGE_SIGNALS`, `CATALOG_FRESHNESS`; function `U` | Catalog metadata, subscribers, simulated usage, signals, drafts |

## Expected cost and time

Measured on an XSMALL warehouse in December 2026:

| Step | Time | Cost |
|---|---|---|
| `sql/setup.sql` | 38 to 45 seconds | Part of the warehouse figure below |
| Catalog, Package, Usage screens | under 1.5 seconds per screen | Warehouse time only |
| Masking preview (three roles in parallel) | 0.1 to 0.4 seconds | Warehouse time only |
| Listing draft (AI_COMPLETE, `claude-sonnet-4-5`) | 6.9 to 8.3 seconds | About 0.006 credits each (10 drafts: 0.062 AI credits) |
| Consumer-preview question (Cortex Agent + Cortex Analyst) | 9 to 22 seconds | About 0.09 credits each (34 questions: 2.96 credits) |
| `sql/cleanup.sql` | about 8 seconds | Negligible |

The whole build session (three setup runs, two full Sample captures and a live walkthrough) used 0.48 warehouse credits in one hour on `DPP_WH`. Agent credits are by far the biggest item: a walkthrough with five questions costs roughly 0.5 credits. AI credits came from `SNOWFLAKE.ACCOUNT_USAGE.CORTEX_AISQL_USAGE_HISTORY` and `CORTEX_AGENT_USAGE_HISTORY`, which lag by up to a few hours.

## Known limitations

- **No consumer account.** Snowflake doesn't let an account mount its own share, so the three shares have no consumer accounts. The preview roles each hold exactly one tier's database role, which is what mounting that share grants. To try it for real, add a second account with `ALTER SHARE DPP_STANDARD_SHARE ADD ACCOUNTS = <org>.<account>;` and mount it there.
- **Simulated usage.** `OPS.CONSUMER_USAGE` is synthetic, shaped like a provider's listing access history. With real consumers, read the provider usage views (for example `SNOWFLAKE.DATA_SHARING_USAGE.LISTING_ACCESS_HISTORY`) instead; this example does not query them.
- **No listing is created.** The Package screen drafts listing copy with AI_COMPLETE and shows a `CREATE EXTERNAL LISTING ... PUBLISH = FALSE` statement, but never runs it: listings need the provider terms accepted and a real target account.
- **Masked means NULL.** The masking policies return NULL above the tier, and the app shows every NULL in a masked column as masked. The synthetic data has no real NULLs; with your data, distinguish the two (for example, return a sentinel from the policy).
- **Agent answers vary.** Cortex Agent wording and chosen columns can change between runs; Sample mode replays one recorded answer per tier and question.
- **Signal thresholds are illustrative.** Upsell = any masked read in 30 days; churn risk = reads down 50% or more with renewal within 120 days; concentration = one dataset at 60% or more of a region's reads.
- **Pricing and contract terms are out of scope.** List prices only size the signals.

## Customize with Cortex Code

- "Explain this pack's data model and how the tiers are enforced, then map my product tables to `SOURCE` without changing any objects."
- "Package my dataset into Basic and Premium tiers: propose which columns go in each, write the secure views, masking policies and database roles, and draft the listing copy and sample questions."
- "Replace the simulated usage with my listing access history, keep the signal views, and build an upsell and renewal-risk report I can review weekly."

For the full walkthrough, see [BUILD-GUIDE.md](BUILD-GUIDE.md).

## How it works

- One copy of the data: tables are tiered by grants to database roles, columns by masking policies that call `IS_DATABASE_ROLE_IN_SESSION`, rows by the secure view.
- Each tier's share carries only its database role, so a subscriber's mounted database exposes exactly that tier.
- The semantic view ships in every share; the Cortex Agent runs as the caller's role, so answers respect the tier.
- Usage signals are plain SQL views over the usage log. Details, KPIs and the data mapping are in [BUILD-GUIDE.md](BUILD-GUIDE.md); the synthetic data and planted stories are in [data/README.md](data/README.md).

## Work on this with Snowflake

<!-- [snow-packs:contact] -->
Your Snowflake account team can explore this use case with you, map it to your own data, and build it with you.

**[Email my account team](mailto:?subject=Snow%20Packs%3A%20Data%20Product%20Publisher&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Data%20Product%20Publisher%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fdata-product-publisher%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C)** (opens a pre-filled email you send from your own mail app). Not sure who your account team is? Email [oz.oral@snowflake.com](mailto:oz.oral@snowflake.com?subject=Snow%20Packs%3A%20Data%20Product%20Publisher&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Data%20Product%20Publisher%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fdata-product-publisher%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C) and we'll connect you.
<!-- [/snow-packs:contact] -->

## Deployment tracking

<!-- [snow-packs:tracking] -->
This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's name, version, and file: no data, user, or account details.

- Its SQL scripts set a query tag, `{"origin":"snow-packs","pack":"data-product-publisher","version":"2026-12","event":"setup","script":"<file>"}` (the event is `setup`, `data`, `cleanup`, or `demo`), and unset it at the end.
- The databases, schemas, and warehouses it creates carry `[snow-packs:data-product-publisher@2026-12]` in their comment.
- In live mode, the app's Snowflake sessions carry the same tag with `"event":"runtime"`.

To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts and the app's connection code.
<!-- [/snow-packs:tracking] -->

## License and disclaimer

Apache 2.0; see [LICENSE](LICENSE). This is an illustrative example provided as is. It is not an official Snowflake product and is not supported by Snowflake Support. It contains no customer data. Review and test before any production use.

Owner: Oz Oral · Last reviewed: December 2026
