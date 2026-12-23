# Client Data Entitlements for Wealth Management

**Owner:** Janet Cho · **Last reviewed:** November 2026 · **License:** [Apache 2.0](LICENSE)

A customer-facing, step-by-step guide to serving one wealth-management dataset to many audiences, with access enforced on the data itself:

- **A mapping-table row access policy**: advisors see their book, branch managers their branch, compliance everything
- **Masking policies**, including **net-worth banding**
- **Tag-based masking** that protects new columns the moment they're tagged
- **An aggregation policy**: an external research partner can only query groups of 10 or more clients
- **A secure, de-identified research view**, ready to share with a partner account

**Live guide:** https://sfc-gh-ooral.github.io/snow-packs/packs/client-data-entitlements/

The site is fully static and doesn't connect to any Snowflake account. Its result tables come from a real end-to-end run of the script on synthetic data.

## Prerequisites

- **Enterprise Edition or higher** (row access, masking, tag-based masking and aggregation policies)
- **A role to run it.** ACCOUNTADMIN is simplest in a sandbox. For regulated environments, use the least-privilege option below.

### Least-privilege option (no ACCOUNTADMIN)

The script starts with `SET demo_role = 'ACCOUNTADMIN';`. To run without ACCOUNTADMIN, an administrator runs the commented block at the top of Step 1 once:

```sql
USE ROLE ACCOUNTADMIN;
CREATE ROLE IF NOT EXISTS ENT_DEMO_ROLE;
GRANT CREATE DATABASE  ON ACCOUNT TO ROLE ENT_DEMO_ROLE;
GRANT CREATE WAREHOUSE ON ACCOUNT TO ROLE ENT_DEMO_ROLE;      -- or USAGE on an existing warehouse
GRANT CREATE ROLE      ON ACCOUNT TO ROLE ENT_DEMO_ROLE;      -- advisor / manager / compliance / partner roles
GRANT APPLY MASKING POLICY ON ACCOUNT TO ROLE ENT_DEMO_ROLE;  -- tag-based masking (Step 7)
GRANT ROLE ENT_DEMO_ROLE TO ROLE SYSADMIN;                    -- admins keep control of what it creates
GRANT ROLE ENT_DEMO_ROLE TO USER <YOUR_USER>;
```

Then change the first line to `SET demo_role = 'ENT_DEMO_ROLE';`. This path was tested end to end and produced identical results.

> **Why `GRANT ... TO ROLE SYSADMIN`?** A custom role that isn't in the role hierarchy owns objects that even ACCOUNTADMIN can't drop. Granting it to SYSADMIN keeps administrators in control.

## Run the example in Snowsight

1. Download [`sql/client_entitlements.sql`](sql/client_entitlements.sql).
2. In Snowsight, open **Projects → Worksheets** and create a new SQL worksheet.
3. Paste the script and run it top to bottom in the same worksheet. No find-and-replace is needed.
4. Step 2 runs `USE SECONDARY ROLES NONE`, so each test role relies only on its own grants. With secondary roles on, a missing grant wouldn't show up when you switch roles. The cleanup step restores the setting.
5. When you're done, uncomment and run Step 12 (Cleanup).

## What the run produces

| Role | Clients visible | Tax ID | Net worth |
|---|---|---|---|
| `ENT_ADVISOR_01` | 50 (own book) | `***-**-6033` | banded: `1,000,000` |
| `ENT_BRANCH_MGR_EAST` | 100 (2 books) | `***-**-****` | banded: `1,000,000` |
| `ENT_COMPLIANCE` | 300 (all) | `901-00-6033` | exact: `2,631,000` |
| `ENT_RESEARCH_PARTNER` | none at row level. Grouped queries of 10+ clients only. | n/a | n/a |

## What gets created

| Object | Name |
|---|---|
| Database | `ENT_DEMO_DB` (schema `WEALTH`) |
| Warehouse | `ENT_WH` (XSMALL, 60 s auto-suspend) |
| Tables | `ENT_CLIENTS` (300), `ENT_ACCOUNTS` (600), `ENT_HOLDINGS` (about 3,850), `ENT_INSTRUMENTS`, `ENT_ENTITLEMENTS` |
| Views | `ENT_CLIENT_PROFILE` (aggregation-constrained), `ENT_RESEARCH_SECTOR_EXPOSURE` (secure) |
| Policies and tag | `ent_book_policy`, `ent_mask_tax_id`, `ent_mask_account_no`, `ent_mask_email`, `ent_band_net_worth`, `ent_mask_sensitive`, `ent_min_10_clients`, tag `CLIENT_SENSITIVITY` |
| Roles | `ENT_ADVISOR_01`–`06`, `ENT_BRANCH_MGR_EAST` / `CENTRAL` / `WEST`, `ENT_COMPLIANCE`, `ENT_RESEARCH_PARTNER` |

## Cost and time

- **Time:** about 25 minutes to read and run top to bottom.
- **Compute:** measured at about **0.03 credits per full run** on the XSMALL warehouse, which auto-suspends after 60 seconds idle.
- **Validation:** tested end to end on November 9, 2026 on an Enterprise Edition account (AWS), both as ACCOUNTADMIN and with the least-privilege role. Results matched, and cleanup removed every object.

## Known limitations

- **Role-based entitlements.** Access keys on `CURRENT_ROLE()` and one role per advisor book, which keeps the example self-contained. Many firms key on `CURRENT_USER()` instead; see the Cortex Code prompts below.
- **Secondary roles are switched off.** The script runs `USE SECONDARY ROLES NONE` so tests reflect each role's own grants. Turn them back on afterward if you use them.
- **Aggregation policy bodies can't read tables.** The partner exemption list sits in the policy itself, not in the mapping table.
- **Banding returns a number.** A masking policy must return the column's type, so net-worth bands show as their lower bound (for example 1,000,000), not as text ranges.
- **Sharing (Step 11) is untested here** because it needs a second account. It's commented out.

## Customize with Cortex Code

[Cortex Code](https://docs.snowflake.com/en/user-guide/cortex-code/cortex-code) can adapt this guide to your own data. Open the repo folder in Cortex Code and try prompts like:

- "Map my client, account and holdings tables to this guide, propose the entitlements mapping from my advisor-to-client relationships, and show me the policies before applying anything."
- "Switch the row access policy from role-based entitlements to CURRENT_USER(), so each advisor's Snowflake user maps to their book, and show how to onboard a new advisor."
- "Change the research partner's minimum group size from 10 to 25 and show which grouped queries now fold into the remainder row."

Ask it to review the plan with you before it creates or changes any objects in your account.

## Repository layout

```
LICENSE                       Apache License 2.0
vendor/prism/                 Prism.js (MIT), served locally
index.html                    Single-page guide
styles.css                    Styling (Snowflake palette)
script.js                     Loads SQL steps, Prism highlighting, copy buttons, results tables
sql/client_entitlements.sql   Full demo script (split into steps by "-- [step:<id>]" markers)
data/sample_results.json      Results captured from a real run
```

To preview locally: `python3 -m http.server 8000`

## Work on this with Snowflake

<!-- [snow-packs:contact] -->
Your Snowflake account team can explore this use case with you, map it to your own data, and build it with you.

**[Email my account team](mailto:?subject=Snow%20Packs%3A%20Client%20Data%20Entitlements&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Client%20Data%20Entitlements%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fclient-data-entitlements%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C)** (opens a pre-filled email you send from your own mail app). Not sure who your account team is? Email [oz.oral@snowflake.com](mailto:oz.oral@snowflake.com?subject=Snow%20Packs%3A%20Client%20Data%20Entitlements&body=Hi%2C%0A%0AWe%27d%20like%20to%20talk%20with%20our%20Snowflake%20account%20team%20about%20the%20Client%20Data%20Entitlements%20Snow%20Pack%3A%0Ahttps%3A%2F%2Fsfc-gh-ooral.github.io%2Fsnow-packs%2Fpacks%2Fclient-data-entitlements%2F%0A%0AWhat%20we%27d%20like%20to%20do%20with%20it%3A%0A%0AWhere%20we%20are%20%28exploring%2C%20testing%20it%20in%20our%20account%2C%20or%20ready%20to%20build%20together%29%3A%0A%0AGood%20times%20to%20meet%3A%0A%0AThanks%2C) and we'll connect you.
<!-- [/snow-packs:contact] -->

## Deployment tracking

<!-- [snow-packs:tracking] -->
This pack labels what it runs and creates in your Snowflake account, so Snowflake can recognize Snow Packs deployments from standard account metadata. Nothing is sent anywhere, and the labels hold only the pack's name, version, and file: no data, user, or account details.

- Its SQL scripts set a query tag, `{"origin":"snow-packs","pack":"client-data-entitlements","version":"2026-11","event":"setup","script":"<file>"}` (the event is `setup`, `data`, `cleanup`, or `demo`), and unset it at the end.
- The databases, schemas, and warehouses it creates carry `[snow-packs:client-data-entitlements@2026-11]` in their comment.

To remove the labels, delete the lines between the `[snow-packs:tracking]` markers in the SQL scripts.
<!-- [/snow-packs:tracking] -->

## License

Licensed under the [Apache License, Version 2.0](LICENSE). Prism.js, used for syntax highlighting, is bundled in `vendor/prism/` under its own MIT license, so the pages make no third-party requests.

## Disclaimer

All clients, advisors, accounts and holdings are synthetic. Names are generated, emails use the reserved `@example.com` domain, tax IDs start with 9 (a range never issued as Social Security numbers), phone numbers use the fictional 555-01xx range, and tickers are fictional. This guide is not compliance advice. The repository contains no credentials, account identifiers or connection details.

This is an illustrative example provided as-is. It is not an official Snowflake product and is not supported by Snowflake Support. It is not regulatory or compliance advice. Review and test before any production use.
