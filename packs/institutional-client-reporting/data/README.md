# Synthetic data

All data is generated inside Snowflake by `sql/setup.sql`. Nothing is loaded from files. Every value comes from `OPS.U(key)`, a hash of fixed keys mapped to [0, 1), and `OPS.Z(key)`, an approximately normal draw built from four of them, so every run produces the same numbers. (Floating-point sums in the dynamic tables can differ past the 10th decimal between runs because of summation order; every displayed figure is identical.) The bundled Sample data in `lib/mock/sample.json` was recorded from a live run with `scripts/capture-sample.mjs`.

Firm, clients, issuers and indexes are fictional. Names use coined stems so none matches a real company.

## What's generated

| Table | Rows | How |
|---|---|---|
| `CORE.CLIENTS` | 6 | Two pensions, two endowments, two insurers |
| `CORE.MANDATES` | 8 | US core and growth equity, core and short fixed income, long duration credit, balanced 60/40 |
| `CORE.SECURITIES` | 66 | 48 equities (6 in each of 8 sectors) and 18 bonds (sovereign, agency MBS, IG corporate, high yield) |
| `CORE.CALENDAR` | 196 | Business days 2025-12-31 to 2026-09-30 (weekends excluded, holidays ignored) |
| `CORE.SECURITY_RETURNS`, `CORE.PRICES_DAILY` | 12,936 prices | Equities: market + sector + idiosyncratic factors with beta. Bonds: carry minus duration times rate move, plus spread moves for credit |
| `CORE.BENCHMARK_WEIGHTS` | 5 indexes | Fixed weights; the balanced index is 60% equity index and 40% core bond index |
| `CORE.PORTFOLIO_TARGETS`, `CORE.LOTS`, `CORE.HOLDINGS_DAILY` | 41,748 holdings rows | Benchmark weights with tilts, rebalanced at each quarter end (value-neutral), plus lots bought or sold for client cash flows |
| `CORE.TRANSACTIONS` | 533 | Rebalance trades and cash-flow trades |
| `CORE.FEE_INVOICES` | 24 | Tiered fee on quarter-end AUM, one invoice per mandate per quarter |
| `OPS.REPORT_STATUS` | 6 | Q3 2026 report stage per client, as of 16 October 2026 |

## Planted stories

| # | Story | Where | What you see |
|---|---|---|---|
| 1 | A mandate outperforms but breaches a sector limit | M05, Fenwarren US Growth Equity | Q3 excess +1.24 pp; Technology 33.26% against a 30% limit (the Q3 rebalance targets 33%, and Technology rallies in Q3) |
| 2 | A fee is calculated on the wrong tier breakpoint | M06, Halvestone Balanced, Q3 invoice | Billed with breakpoints 100 / 150 ($M) instead of the contract's 50 / 150; overbilled by $18,175.64 |
| 3 | All excess return comes from one position | M03, Brindlecourt US Core Equity | Holds the benchmark plus a 5-point overweight in Tessavane Biologics, which rises about 36% in Q3; it supplies +1.08 pp of +1.14 pp active return (95%) |
| 4 | A quarter-end report is stuck in review | C06, Marrowind Casualty Insurance | In review since 2 October: 14 days against a 5-day SLA, waiting on performance sign-off |

All results are on this synthetic data set only.
