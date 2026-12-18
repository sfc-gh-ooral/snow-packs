# Design notes

Odometer (Auto Finance Portfolio Analytics) is a portfolio console for credit risk, collections, dealer and finance teams. It should read like a calm, light "showroom" dashboard with a deep-ink sidebar: numbers first, one brand gradient, colour only where it carries meaning.

## Identity

- **Brand:** teal to lime gradient (`--grad`: `#00A396` to `#9BDB3E`) on the logo, primary buttons, the active nav marker and AI progress bars. Teal (`--teal`) is the main data series.
- **Surfaces:** pale green-grey background (`--bg`, `#F3F6F4`) with white cards (`.card`, 18px radius). Sidebar and hero panels use the ink gradient (`--grad-ink`). Dark mode is a full token set under `.dark`.
- **Status hues:** amber (30-59 DPD, LTV), coral (60-89 DPD, roll-forwards, worse), green `--good` (cures, better), sky and indigo (secondary series). These bright tokens are for **fills, strokes and icons**.
- **Text variants:** small text in a status hue uses `--coral-text`, `--good-text`, `--amber-text`, `--indigo-text` or `--sky-text`. These are the same hues, darkened in light mode so they pass AA on white and on their own tints; in dark mode they alias the bright tokens. Use `--teal-strong` for teal text and links.
- **Text greys:** `--text` for body, `--text-2` for secondary copy, `--text-3` for captions and labels (`#566A7D` light, `#8199A8` dark; both pass AA on every surface). Don't go lighter.
- **On ink panels:** labels are `#B5CEC7`, footnotes `#9DB9B1`. DPD chips inside `.hero` switch to the bright or light hue (`.hero .dpd-*`).
- **Sample labels:** amber dashed `.sample-label` marks every scripted AI answer. Never remove it in Sample mode.

## Type

- Avenir Next / Segoe UI system stack. Tabular numbers everywhere (`tnum`). KPI values 26px, page titles 28px, body `text-sm`/15px.
- Smallest allowed text is 11px (eyebrows, chips, field labels, chart ticks). Nothing below.

## Layout

- Sidebar is fixed from `lg`. Below `lg` it is a drawer opened from the header menu button.
- KPI grids are 2-up on phones, then 4 or 6 across from `xl`.
- **Wide tables become stacked rows below `md`.** Collections queue, dealer list and the roll-rate matrix each render a phone list (`md:hidden`) and keep the table from `md` (`hidden md:table` / `hidden md:block`). Every measure in the table must also appear in the phone row, so none hides behind horizontal scroll.
- **Charts:** time axes use `interval="equidistantPreserveEnd"` with a `minTickGap`, so ticks thin evenly on narrow screens and the latest month is never clipped. Don't use a fixed `interval={0}` for 8 or more categories.
- No horizontal page scroll at 390px. Inner scrollers are only for code (`pre`) and the desktop tables.

## Interaction and accessibility

- Navigation uses real `<Link>` and `<button>` elements. If a card or row ever needs to be clickable as a whole, make it a `Link`, or add `role="button"`, `tabIndex={0}` and Enter/Space handling. Never use a bare `onClick` on a `div` or `tr`.
- Affordances are always visible. Hover only adds motion (arrow nudge, card lift).
- Focus: the global `:focus-visible` teal outline. Don't remove it.
- The Live-setup dialog closes on Escape and backdrop click. Keep `max-h-[calc(100dvh-2rem)]` with its own scroll so it fits a phone.
- `prefers-reduced-motion` turns off all animation, including count-ups.
- Target: WCAG AA text contrast in light and dark, 11px minimum, no horizontal scroll at 390px.

## Checks before a PR

1. `npm run lint` and `npx tsc --noEmit`.
2. Impeccable `detect <url> --viewport 1440x900` and `--viewport 390x844` on the running hosted example (`NEXT_PUBLIC_HOSTED_EXAMPLE=true npm run dev`, base path `/try/` unless `PAGES_BASE_PATH` is set). The detector's browser can crash on the 200-row collections and dealer pages; if it does, lower `rows.slice(0, 200)` temporarily to measure, then restore it.
3. Walk overview, credit risk, collections queue and account, dealers and dealer drill-down, and Ask at 390 and 1440, using the keyboard once.
4. `npm run build:example && npm run capture`.
