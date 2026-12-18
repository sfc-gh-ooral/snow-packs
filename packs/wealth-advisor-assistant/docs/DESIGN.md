# Design notes

Wealth Advisor Assistant is a working tool for financial advisors and their branch manager. It should read like a calm desk console: the next action and its dollar impact first, then the evidence, with AI output always labelled as AI.

## Identity

- **Accent:** Snowflake blue (`--brand` `#29b5e8`, `--brand-deep` `#11567f`) on a cool blue-grey background, with a dark navy sidebar. The brand gradient marks the logo tile, KPI top rules and action icons.
- **White text on the brand gradient** uses `--grad-brand-strong` (same hue, deeper start `#0b72ad`): the morning-brief hero, primary buttons and the active persona. The lighter `--grad-brand` start fails AA under white text, so it is decoration only.
- **AI violet** (`--ai`, `--sample`) marks AI buttons, AI answer panels and "Sample AI response" chips. Never remove those chips in Sample mode.
- **Status text:** `--positive` (green), `--negative` (red), `--warning` (amber). Light-theme values are darkened so they pass AA as text on white and on their own tints; dark theme has its own lighter set.
- **Chart legends** keep series colour on the swatch only; the label is `--text-2` (`chartLegend` in `components/ui.tsx`).

## Type

- System sans. Page titles 1.6rem, KPI values 26px, body `text-sm`. Smallest text anywhere, including chart ticks, is 11px.

## Layout

- Sidebar from `md`; below that it is a drawer behind the menu button (Escape closes, focus returns to the toggle).
- KPI tiles are 2 across on phones and 4 (5 on Client prep) from `lg`.
- **Tables from `md`, stacked rows below.** Household explorer, coaching view, supervision log and agent traces each render a list on phones where every measure (cash, top stock, drift, attrition, guardrail, latency, duration) is visible without sideways scroll.
- **Category charts** (allocation drift, allocation vs. model) angle their x labels below `md` (`useBelowMd()` in `lib/utils.ts`) instead of scrolling or overlapping.

## Interaction and accessibility

- Clickable table rows use `pressable()` (`lib/utils.ts`): `role="button"`, focusable, Enter and Space activate, with an accessible name where the row has no single label. Phone lists use real links (households) or buttons with `aria-expanded` (supervision entries).
- Action cards are `h2` under the page `h1`.
- Targets: WCAG AA contrast in light and dark, no horizontal page scroll at 390px, no hover-only affordances.

## Checks before a PR

1. Rendered detector at `--viewport 1440x900` and `--viewport 390x844` on `/`, `/book`, `/prep?id=HH000002`, `/coach`, `/supervision`. Book overview renders 60 explorer rows; if the detector drops its connection there, cap the rows temporarily for the run.
2. Walk all five screens as Advisor A and Branch manager at 390 and 1440, light and dark, using the keyboard once on a table row.
3. `npm run build:example && npm run capture`.
