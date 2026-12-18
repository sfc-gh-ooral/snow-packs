# Design: CFO Intelligence

A monthly board pack, not a BI dashboard. The reader is a CFO or a controller who wants to know
three things fast: did we make plan, why not, and can they trust the consolidated number.

## Palette

| Token | Light | Dark | Use |
|---|---|---|---|
| `--page` | `#EEF0E6` | `#11140C` | Page (pale sage paper) |
| `--sheet` | `#FFFFFF` | `#191D12` | Cards, tables |
| `--sheet-2` | `#F4F5EE` | `#21261A` | Table heads, wells |
| `--rule` | `#D8DCCB` | `#30372A` | Hairlines |
| `--ink` | `#1E2414` | `#ECEFE3` | Primary text |
| `--ink-2` | `#4A5340` | `#B3BBA6` | Secondary text |
| `--rail` | `#263016` | `#0B0E07` | Left rail, landing hero band (deep olive) |
| `--lime` | `#C9DB6A` | `#C9DB6A` | Active nav, logo mark, chart "actual" on dark |
| `--fav` | `#3D6E1F` | `#9BCF6E` | Favorable variance |
| `--unfav` | `#B9361E` | `#FF8A6E` | Unfavorable variance (tomato) |
| `--plan` | `#7A8466` | `#8D977A` | Plan ticks and budget series |
| `--sample` | `#8A5A00` | `#F2C46B` | Sample-mode labels |

One accent pair carries meaning everywhere: moss for favorable, tomato for unfavorable. Lime is
only for navigation and the mark, never for data.

## Type

- **Spectral** (serif) for page titles and the commentary draft, so the narrative reads like a
  board memo.
- **Hanken Grotesk** for UI text.
- **Azeret Mono** with tabular figures for every amount.

## Layout and motion

- Left olive rail with the five screens; a period switch (October, Q3, YTD) and a
  "Viewing as" switch (Group CFO, UK controller) sit in the top bar next to the Sample/Live chip.
- Signature element: the **variance bar**, a horizontal bar of actual against a plan tick,
  colored by favorable/unfavorable. Used in KPI tiles, the consolidation table and the ranked
  variance list.
- Consolidation is read left to right: entity columns, then Eliminations, then Consolidated.
- Motion is limited to a 160 ms fade on page change, skeleton shimmer while loading and staged
  progress steps on AI actions. Entry animations use `animation-fill-mode: backwards`.

## What it avoids from live packs

No dark full-bleed app (real-time payments, governed context), no indigo/teal/blue rails
(reconciliation, dispute, loan file review), no espresso/plum/oxblood rails (Javier packs), and
none of their font pairs. No coined product name: the app is titled "CFO Intelligence".

## Phones and accessibility

- **Wide tables become row blocks below `md`.** The consolidation P&L, balance sheet, intercompany
  matches, ranked variances, NII product detail, entity cost centers and the full-year outlook render
  through `PhoneRows` (`components/ui.tsx`) on phones: one block per line, with the deciding figures
  (Group, Budget, Variance or Gap) first, then the entity or line breakdown. The table is shown from
  `md`. No figure sits behind horizontal scroll at 390px.
- On phones the entity drill-down is a row of "US cost centers" style links under the P&L, because
  the clickable entity column heads only exist in the table.
- Ask finance's supporting rows keep a scrolling table: their columns come from the generated SQL.
- Smallest text is 11px (eyebrows, badges, table heads, field labels). Secondary text uses `--ink-3`
  (`#5F6853` light, `#98A18A` dark), which passes WCAG AA on `--sheet` and `--sheet-2`; input
  placeholders use it too.
- Every control is a real `button`, `a`, `select` or `summary`. The Live-setup dialog focuses its
  close button on open and closes on Escape or a backdrop click.
- Checks: `impeccable detect` at 1440x900 and 390x844, no horizontal page scroll at 390, no console
  errors, and one keyboard pass over the period switch, tabs, mode switch and drill links.
