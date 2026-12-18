# Design notes

Loss Triangle Analysis is a reserving workbench for P&C actuaries. It should read like a dark analyst console: the triangle and the reserve numbers carry the page, one purple accent marks what's selected or computed, and status colors mean something.

## Identity

- **Accent:** deep purple `--color-accent` (`#7B0EA0`) for the logo tile, primary buttons, active toggles and the heat ramp of triangle cells (`.triangle-cell-heat-0..6`, purple at rising opacity, darker = more mature).
- **Accent as text:** `--color-accent-light` (`#CA5FEC`) for computed values (ultimates, selected LDFs, "Current" columns). The raw accent is too dark to read as text on these surfaces.
- **Surfaces:** blue-black ramp `--color-surface-0..4` (`#09090F` to `#252540`), borders `--color-border`.
- **Text:** `--color-text-primary` `#F0F0FF`, `--color-text-secondary` `#9090B8`, `--color-text-muted` `#8C8CB6`. Muted is the lowest tier and still passes WCAG AA (4.5:1) on every surface including `surface-4`; don't darken it again.
- **Status:** `--color-negative` `#F25C5C` for adverse development (ultimate up, anomalous link ratios), `--color-positive` for favorable, `--color-warning` amber for highlighted cells and the Sample chip. Higher reserves are red, not green.
- **Coverage hues:** Collision purple, Comprehensive Snowflake blue `#29B5E8`, Liability amber. Used for icons and chart series, not body text.
- **Sample/AI labels:** the hosted-example banner, the Sample/Live switch and "Sample AI response" chips mark anything synthetic or scripted. Never remove them in Sample mode.

## Type

- Inter / system sans. Page titles `text-2xl`/`text-3xl` bold, KPI values `text-xl` to `text-3xl` with `tabular-nums`. Tables and labels `text-xs`.
- Smallest allowed text is 11px (badges, chart ticks, triangle footer rows). Nothing below, including Recharts `tick={{ fontSize }}`.

## Layout

- Sidebar fixed at 256px from `lg`; below `lg` it is a drawer behind the top-bar menu button (Escape closes it, navigating closes it).
- **Loss triangles** (Triangle Explorer, Segment Analysis) stay a matrix on every width: the AY column is sticky and the matrix scrolls inside its own card. A triangle stacked into rows stops being a triangle, so this is the one deliberate horizontal scroller. The page itself never scrolls sideways.
- **Consistency Test results:** a table from `md`. On phones each triangle is a stacked row (name and direction, then Prior, Current and Change with %), so no measure hides off-screen.
- **Charts:** Recharts in `ResponsiveContainer`. Category axes with long names use `interval={0}` and angled labels with enough axis height that nothing clips or is silently skipped at 390px.
- **Triangle Explorer:** list of triangles above the detail on phones, side by side from `lg`.

## Interaction and accessibility

- Everything clickable is a real `<button>` or link. Toggles are `<button role="switch" aria-checked>` with the label inside the button. If a card or row ever needs to be clickable, use `pressable()` semantics (`role="button"`, `tabIndex=0`, Enter and Space activate, an accessible name).
- Focus is visible on every control; no hover-only affordances.
- Dialogs (Live setup help) have `role="dialog"`, `aria-modal`, a labelled title and a Close button, and fit 390px with internal scroll.
- Targets: WCAG AA text contrast, no horizontal page scroll at 390px, no console errors.

## Checks before a PR

1. `npx tsc --noEmit` and `npm run lint`.
2. Impeccable detect, rendered, at `--viewport 1440x900` and `--viewport 390x844` on `/`, `/triangles/`, `/segments/`, `/consistency/` and `/chat/` (run the dev server with `NEXT_PUBLIC_HOSTED_EXAMPLE=true`; the app lives under `/snow-packs/packs/loss-triangle-suite/try/`). Fix contrast and size findings; palette/glow opinions are not bugs.
3. Walk the five screens at 390 and 1440, run the consistency test, ask the agent one suggested prompt, and use the keyboard once.
4. `npm run build:example && npm run capture`, then look at the images before committing.
