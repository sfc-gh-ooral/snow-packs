# Design notes: Private Markets Deal Room

The app and landing page share one identity: a private-markets **letterhead**. It should feel like a
well-kept investment committee binder, not a SaaS dashboard.

## Palette

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ink` | `#1b1714` | `#f3eee6` | Text; the letterhead bar is always ink |
| `--paper` | `#f7f3ec` | `#131110` | Page background (warm ivory / warm black) |
| `--surface` | `#fffdf9` | `#1d1a17` | Ledger cards |
| `--rule` | `#e2d9cb` | `#38322c` | Hairline rules and borders |
| `--brass` | `#7d5a17` | `#d8b26a` | Accent: links, active tab, primary button, chart series 1 |
| `--slate` | `#46607a` | `#9db6cf` | Chart series 2 (plan, prior period) |
| `--breach` | `#a42a1f` | `#f08a7e` | Covenant breach, missed plan |
| `--watch` | `#8f5a00` | `#e6b45a` | Thin headroom, single miss |
| `--ok` | `#2c6a4b` | `#7fcba3` | Within plan / compliant |

Status colors are never the only signal: every status also has a text label (BREACH, WATCH, OK).
Token contrast is checked with `scripts/check-contrast.mjs` (AA for text on paper, surface and pills).

## Type

- **Libre Caslon Text** for page titles, fund names and the wordmark: the binder voice.
- **Hanken Grotesk** for UI text and tables.
- **Spline Sans Mono** for figures in tables (tabular), multiples (`5.15x`) and file names.
- Section labels are small caps with letter spacing, ruled underneath.

## Layout

- A dark **letterhead bar** with the wordmark, horizontal tabs (Funds and pipeline, Document intake,
  Portfolio monitoring, Ask the deal room) and the Sample/Live switch. No sidebar.
- On phones the tabs scroll sideways inside the bar. Tables that carry key figures stack into rows
  below `md` (see Phone and accessibility).
- Content sits on ivory paper in **ledger cards**: square corners, hairline borders, no drop shadows.
- Document intake is a two-pane reader: the page on the left with citation boxes drawn over it,
  extracted fields on the right. Clicking a field highlights its box.

## Motion

- Tabs and drawers fade and rise 6 px (`animation-fill-mode: backwards` so fixed drawers are not trapped).
- AI calls show a staged progress list with a brass progress rule and elapsed time.
- Loading uses ruled skeleton lines, not spinners.

## What it avoids from other packs

No left navigation rail, no blue or teal primary, no rounded "glass" cards, no gradient hero.

## Phone and accessibility

- **No figure behind sideways scroll on phones.** Below `md`, Holdings, the company EBITDA table and
  Ask answer tables render as stacked rows (label and value pairs); the deal pipeline stacks its stages.
  From `md` they are tables or columns again. The page itself never scrolls horizontally at 390 px.
- **Every clickable thing is a real button or link.** Holdings rows keep a mouse click target on the
  row, but the company name inside is a `<button>`, so Tab, Enter and Space work.
- **Every dialog closes on Escape.** Drawers and the Live-setup help use `useDialogKeys(open, close)`
  (`lib/use-dialog-keys.ts`): Escape closes, focus moves into the dialog, and returns to the opener.
- **Type floor is 11 px**, including chart ticks. Placeholders use `--ink-3` so they meet AA (4.5:1).
- Before a PR: run the detector at `1440x900` and `390x844` on every screen, walk each screen with the
  keyboard once, then `npm run build:example && npm run capture`.
