# Synthetic data

Everything is generated inside Snowflake by `sql/setup.sql`; nothing is loaded from files. Every value comes from `OPS.U(key)`, a deterministic number in [0, 1) computed from `HASH` of fixed keys, so every run produces the same rows. The business clock is frozen at **2026-11-27** in `OPS.CONFIG`.

`lib/mock/sample.json` is the Sample-mode bundle: every screen's data, three listing drafts and 15 agent answers (5 questions × 3 tiers), recorded from a live run with `npm run capture-sample`. Live and Sample screen data match exactly; AI text is one recorded run.

## Provider dataset (schema `SOURCE`)

| Table | Rows | How it's generated |
|---|---|---|
| `COMPANY_REFERENCE` | 40 | Fixed list of fictional issuers (coined names), 8 sectors, 3 regions; market-cap band from a hash |
| `DAILY_PRICES` | 20,880 | Weekdays from 2024-11-28 to 2026-11-27; a seeded random walk per issuer; volume and VWAP from hashes |
| `FUNDAMENTALS_QUARTERLY` | 480 | 12 quarters (2023-Q4 to 2026-Q3); revenue grows at a per-issuer rate; margins, leverage and share counts per issuer |
| `ESG_SCORES` | 960 | 24 months (2024-12 to 2026-11); pillar scores around a per-issuer base; carbon intensity by sector; controversy flag in about 3% of months |
| `CREDIT_EVENTS` | 36 | Rating actions and covenant waivers over the last two years |

## Subscribers and usage (schema `OPS`)

- `CONSUMERS`: 12 fictional subscribing firms: 4 Basic, 5 Standard, 3 Premium, across North America, EMEA and APAC, with renewal dates.
- `TIERS`: Basic $48k, Standard $120k, Premium $275k a year. **Synthetic list prices**, used only to size upsell and renewal exposure.
- `CONSUMER_USAGE`: 180 days of column reads per subscriber per day (`queries` = queries that read that column). Each subscriber reads a hash-chosen subset of the columns its tier includes; weekends run at 20%. Regional weights: APAC reads prices 5.5× more and everything else 0.35×; EMEA reads ESG 2×; North America reads fundamentals 1.6×.

Names were checked with a web search for real firms with the same name; none was found. If you spot a clash, rename it in `sql/setup.sql`.

## Planted stories

| # | Story | Where it's planted | What the app shows (on this synthetic data) |
|---|---|---|---|
| 1 | **Upsell.** Quillby Securities (Basic) keeps querying carbon intensity, a Premium column, from 2026-09-29 on. Every value comes back masked. | Extra `interest` row in `CONSUMER_USAGE` | Upsell signal: 162 masked reads of `ESG_SCORES.CARBON_INTENSITY` in 30 days; $227k to Premium |
| 1b | A smaller upsell: Kairovo Asset Management (Standard) tries Premium VWAP. | Extra `interest` row | Upsell signal: 38 masked reads of `DAILY_PRICES.VWAP`; $155k |
| 2 | **Unused table.** Nobody queries `CREDIT_EVENTS`. | Excluded from `interest` | Unused-table signal; zero reads in the column table; absent from the weekly chart |
| 3 | **Churn risk.** Torvane Partners (Premium, renews 2027-01-15) drops to 55% of normal from 2026-09-28 and to 12% from 2026-10-18. | Multiplier in `CONSUMER_USAGE` | Churn signal: reads down 93.5% vs the prior 90-day average, renewal in 49 days; $275k at risk |
| 4 | **Concentration.** In APAC, daily prices drive most usage. | Regional weights | Concentration signal: `DAILY_PRICES` is 82.1% of APAC reads in 90 days |

The tiering itself is also a story you can check: Basic sees 2,600 price rows (the last 90 days) and no VWAP; Standard and Premium see all 20,880.
