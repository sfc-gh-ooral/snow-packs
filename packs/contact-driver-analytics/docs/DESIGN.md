# Design notes

Contact Driver Analytics is an analyst tool for contact-center leaders. It should read like a calm operations console: numbers first, one accent colour, no decoration that doesn't carry data.

## Identity

- **Accent:** magenta (`--primary`, `oklch(0.65 0.28 330)`) on a cool lavender-tinted neutral background. It marks the logo, the active tab, selected rows and the single data series in each chart.
- **Positive text:** `--good` (`oklch(0.45 0.13 150)` light, `oklch(0.78 0.17 150)` dark). The bright green `--accent` fails contrast as text, so it is used only for fills and hover surfaces. Use `text-good` for "better" numbers and `text-destructive` for "worse".
- **Neutral change:** call-volume change is neutral grey, not green or red. More or fewer calls isn't inherently good, so don't imply it is.
- **Sample/AI labels:** amber chips and banner mark anything scripted or captured. Never remove them in Sample mode.

## Type

- System sans (Geist via Next). KPI values `text-2xl` on phones, `text-3xl` from `md`. Body `text-sm`. Smallest allowed text is 11px (badges, field labels); nothing below.

## Layout

- Max width `7xl`. KPI cards are a 2x2 grid on phones and a row of four from `lg`.
- Tabs are an equal-width bar on phones (icons hidden below `sm`).
- **Contact Drivers:** a table from `md`. On phones it becomes a list where each row shows driver, calls, segment, caller, sentiment and resolution, so no measure hides behind horizontal scroll.
- **Charts:** one series, one hue. Lines for time, a ranked horizontal bar for categories (direct labels, no legend, no pie).
- **Call detail:** two panes from `md` (list, detail). On phones it is a list first, then the detail with an "All calls" back button.

## Interaction and accessibility

- Every clickable card or row uses `pressable()` (`lib/utils.ts`): `role="button"`, focusable, Enter and Space activate, with an accessible name.
- Affordance hints ("Click to view...") are always visible from `md`, never hover-only.
- Target: WCAG AA contrast in light and dark, 44px touch targets for primary controls, no horizontal page scroll at 390px.

## Checks before a PR

1. `npx impeccable detect <url> --viewport 1440x900` and `--viewport 390x844` (rendered, not source-only).
2. Walk the four surfaces (dashboard, Contact Drivers, call detail, AI Insights) at 390 and 1440, using the keyboard once.
3. `npm run build:example && npm run capture`.
