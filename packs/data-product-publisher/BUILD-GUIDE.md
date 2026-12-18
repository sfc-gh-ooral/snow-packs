# Build guide: Data Product Publisher

How the pack is built, how its numbers are defined, and how to adapt it to your own data product with Cortex Code (CoCo). Commands, objects, cost and limitations are in the [README](README.md); the synthetic data and planted stories are in [data/README.md](data/README.md).

## 1. Outcome and users

A data provider wants to sell one dataset to many firms at different price points without copying data per customer, and to know which subscribers use what so it can price, upsell and protect renewals.

| User | Uses the app to | Decision |
|---|---|---|
| Data product manager | See tiers, entitlements and freshness; preview masking; draft the listing | What goes in each tier, and is the listing accurate? |
| Data engineer | Check what each share carries and that the semantic view answers within the tier | Is the product safe to publish? |
| Provider sales / client success | Read upsell and churn signals and drill into a subscriber | Who to call this week, and with what evidence? |

## 2. Architecture

```mermaid
flowchart LR
  subgraph SOURCE["SOURCE (never shared)"]
    T1[COMPANY_REFERENCE]; T2[DAILY_PRICES]; T3[FUNDAMENTALS_QUARTERLY]; T4[ESG_SCORES]; T5[CREDIT_EVENTS]
  end
  subgraph PRODUCT["PRODUCT (what the shares carry)"]
    V[Secure views<br/>row filter: Basic = 90 days]
    M[Masking policies<br/>IS_DATABASE_ROLE_IN_SESSION]
    SV[Semantic view<br/>ISSUER_INTELLIGENCE_SV]
  end
  SOURCE --> V
  M -. on columns .-> V
  V --> SV
  V --> R1[BASIC_TIER] & R2[STANDARD_TIER] & R3[PREMIUM_TIER]
  R1 --> S1[DPP_BASIC_SHARE]
  R2 --> S2[DPP_STANDARD_SHARE]
  R3 --> S3[DPP_PREMIUM_SHARE]
  R1 & R2 & R3 --> P[Preview roles<br/>DPP_*_CONSUMER]
  P --> A[Cortex Agent PRODUCT_AGENT<br/>Cortex Analyst tool]
  subgraph OPS
    U[CONSUMER_USAGE simulated] --> SG[USAGE_SIGNALS, CONSUMER_SUMMARY]
    LD[LISTING_DRAFTS]
  end
  APP[Next.js app] --> OPS & P & A
  APP -- AI_COMPLETE --> LD
```

| Capability | Where it's used |
|---|---|
| Secure views | `PRODUCT.*`: the only objects in the shares. `DAILY_PRICES` filters rows for Basic. |
| Database roles | `BASIC_TIER`, `STANDARD_TIER`, `PREMIUM_TIER`: table grants per tier; one granted to each share |
| Dynamic Data Masking | Three policies on view columns; return NULL unless the caller holds the needed tier role |
| Secure Data Sharing (provider side) | One share per tier carrying `USAGE` on the database and its database role |
| Semantic view + Cortex Analyst | `ISSUER_INTELLIGENCE_SV` over the secure views; the agent's text-to-SQL tool |
| Cortex Agents | `OPS.PRODUCT_AGENT`, called with `SNOWFLAKE.CORTEX.DATA_AGENT_RUN` as the preview role |
| AI_COMPLETE | Listing title, subtitle, description and four sample questions, with a JSON response schema |

**How the tiers are enforced.** A subscriber's mounted database exposes only the database role its share carries. Table access is a `GRANT SELECT` to that role (so `CREDIT_EVENTS` is refused below Premium). Column access is a masking policy that checks `IS_DATABASE_ROLE_IN_SESSION('STANDARD_TIER')` or `'PREMIUM_TIER'`; for views and policies the role is looked up in the database that holds the protected object, so the same policy works for the mounted share and for the in-account preview roles. Row access for Basic is a `WHERE` in the secure view. Tiers are explicit, not inherited: each policy lists every role that may see the column.

**Why preview roles.** An account can't mount its own share, so setup creates `DPP_BASIC_CONSUMER`, `DPP_STANDARD_CONSUMER` and `DPP_PREMIUM_CONSUMER`, each granted exactly one tier's database role. The app opens one connection per role (with secondary roles off), so the masking preview and the agent see what a subscriber would see.

## 3. KPIs

| KPI | Definition | Formula | Source | Screen | On the synthetic data |
|---|---|---|---|---|---|
| Column reads, 30 days | Queries that read a product column, last 30 days, all subscribers | `SUM(queries)` where `usage_date > as_of - 30` | `OPS.CONSUMER_SUMMARY.reads_30d` | Usage | 38,198 |
| Change vs prior | Last 30 days against the average 30 days of the 90 before | `(reads_30d - prior_avg_30d) / prior_avg_30d`, prior = reads in days 31–120 ÷ 3 | `OPS.CONSUMER_SUMMARY` | Usage, drill-down | −3.0% overall; Torvane −93.5% (story 3) |
| Masked reads | Reads of a column above the subscriber's tier | `SUM(queries)` where column tier rank > subscriber tier rank | `OPS.USAGE_ENRICHED.masked_read` | Usage | 200 in 30 days: Quillby 162 (story 1), Kairovo 38 |
| Annual contract value | Sum of subscribers' tier list prices | `SUM(list_price_usd)` | `OPS.TIERS`, `OPS.CONSUMERS` | Usage | $1.62M (synthetic) |
| Upsell potential | Premium list price minus current, for subscribers with masked reads | `275,000 - annual_fee_usd` per upsell signal | `OPS.USAGE_SIGNALS` | Usage | $382k |
| Renewal at risk | Annual fee of subscribers with reads down 50%+ and renewal within 120 days | `annual_fee_usd` where `change_pct <= -50 AND days_to_renewal <= 120` | `OPS.USAGE_SIGNALS` | Usage | $275k (Torvane) |
| Unused table | A product table with no reads by anyone in 90 days | `SUM(reads_90d) = 0` per table | `OPS.TABLE_USAGE` | Usage | `CREDIT_EVENTS` (story 2) |
| Regional concentration | One dataset's share of a region's reads, 90 days | `reads / SUM(reads) OVER (region)` ≥ 60% | `OPS.REGION_TABLE_USAGE` | Usage | APAC: daily prices 82.1% (story 4) |
| Entitlement | Full, Partial (some columns masked) or None per subscriber and table | table tier ≤ subscriber tier; Partial if any column tier is higher | `OPS.ENTITLEMENTS` | Catalog | 60 cells; Basic subscribers have no Full on prices, fundamentals or ESG |

## 4. Build it with CoCo

| Phase | Prompt | Done when |
|---|---|---|
| Understand | "Read `sql/setup.sql` and explain how tables, columns and rows are tiered. Draw the share and role graph." | You can say which object enforces each tier rule. |
| Deploy as is | "Run `sql/setup.sql` in my account, start the app in Live mode, and check every screen against `lib/mock/sample.json`." | Live numbers match Sample; the four signals appear. |
| Map your data | "Map my product tables to `SOURCE` using the worksheet in BUILD-GUIDE.md. Propose the changes; don't run them yet." | Every column in `OPS.PRODUCT_COLUMNS` has a source and a tier. |
| Design tiers | "Propose Basic and Premium tiers for my columns, then write the secure views, masking policies and database-role grants." | The masking preview shows the intended columns per tier. |
| Natural language | "Generate a semantic view over my secure views with synonyms and sample questions, and point `PRODUCT_AGENT` at it." | Each suggested question answers correctly at the top tier and honestly below it. |
| Listing | "Draft the listing for each tier and produce the `CREATE EXTERNAL LISTING` statements with my consumer accounts." | Drafts mention only columns in the tier; you run the SQL yourself. |
| Usage | "Replace `OPS.CONSUMER_USAGE` with a view over `SNOWFLAKE.DATA_SHARING_USAGE.LISTING_ACCESS_HISTORY` at column grain, keeping the column names." | The signal views return rows for your real subscribers. |

## 5. Map your data

| Pack table or column | Meaning | Your source | Notes |
|---|---|---|---|
| `OPS.PRODUCT_TABLES.min_tier` | Lowest tier that gets the table | | Drives table grants and the entitlement matrix |
| `OPS.PRODUCT_COLUMNS.min_tier` | Lowest tier that sees the column unmasked | | Must match the masking policy on that view column |
| `OPS.TIERS` | Tier, database role, share, list price | | Prices only size signals |
| `OPS.CONSUMERS` | Subscriber, tier, region, renewal date | | Usually from your CRM |
| `OPS.CONSUMER_USAGE.usage_date, consumer_id, table_name, column_name, queries` | Queries that read a column, per subscriber per day | | From `LISTING_ACCESS_HISTORY` (`share_objects_accessed` columns) mapped to subscriber ids |
| `SOURCE.*` | Your product tables | | Keep keys stable; the semantic view joins on `issuer_id` |

## 6. Validate

- **Tiers.** For each preview role, `SELECT COUNT(*), COUNT(<masked column>)` on every view and compare with `OPS.PRODUCT_COLUMNS` (setup ends with this check for prices: Basic 2,600 rows and 0 VWAP values; Premium 20,880 and 20,880).
- **Shares.** `SHOW GRANTS TO SHARE` for each share should list only `USAGE` on the database and one database role. Mount one in a second account and repeat the tier checks there.
- **Agent.** Ask each suggested question at every tier; below the needed tier the answer must say the field isn't included, never invent a value.
- **Usage.** Reconcile `reads_30d` per subscriber with a direct `SUM` over your access history for the same window before anyone uses the signals.
- **Listing.** Read every draft against its tier's column list before publishing.
