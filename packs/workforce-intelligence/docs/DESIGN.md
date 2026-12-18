# Design notes

Workforce Intelligence is governed HR analytics for three personas (HR business partner, compensation analyst, CHRO). The screen should make the governance visible: every view says whose policies it passes through, and nothing implies a decision about an individual.

## Identity

- **Meridian palette** (`app/globals.css`): ivory canvas (`--bg #f6f3ec`), deep plum rail (`--rail #1b1230`), and an aurora accent that runs teal → violet → coral (`--aurora`). The aurora appears on the wordmark, one word of each page title, the primary AI button, meters and the active nav item. Dark mode swaps every token; both are supported.
- **Accents as fills vs text:** `--teal`, `--coral`, `--violet`, `--amber`, `--rose`, `--good`, `--bad` are for fills, bars, dots and borders. When an accent is used as text, use its `-text` token (`--coral-text` etc.) or `toText()` from `lib/utils.ts`. In light mode these are the same hue darkened to WCAG AA on the canvas and on tinted chips; in dark mode they equal the base token.
- **Personas** have their own colour (`lib/personas.ts`: HRBP teal, Comp violet, CHRO coral), used for the persona switch and the "Viewing as" chip.
- **Chips carry meaning:** violet `chip-policy` = a Snowflake governance policy, teal `chip-powered` = the Snowflake capability behind a component, amber `chip-sample` = scripted Sample-mode output, coral `chip-warn` = needs attention. Never remove Sample chips in Sample mode.

## Type

- Fraunces (`font-display`) for titles and KPI values; Manrope for everything else, both via `next/font`.
- KPI values 32px, card titles 19px, body 13.5 to 14.5px, table headers and eyebrows 11px uppercase. Nothing below 11px, chart ticks included.
- Numbers use `tabular`.

## Layout

- Plum rail from `lg`; below `lg` the rail becomes a menu button in the header. Content max width 1400px.
- KPI cards: 2 columns on phones, 4 or 5 from `lg`. Two-column card rows stack below `lg`.
- **Tables are desktop-only.** Every data table is shown from `md`; below `md` it is replaced by a `.stack` list where each row shows all of its measures as labelled `Stat` cells. No number sits behind horizontal scroll on a phone.
- **Pay equity** is list/detail: picking a cell from the phone list scrolls the Explain card (above it) into view.
- **Horizontal bar charts** with long category labels narrow the label column and grow taller on phones (`useIsPhone()`), so bars stay readable.
- No horizontal page scroll at any width: the content column clips the aurora wash (`overflow-x-clip`).

## Interaction and accessibility

- Clickable rows or cards that are not links use `pressable()` (`lib/utils.ts`): `role="button"`, focusable, Enter and Space activate, with an accessible name. Selection state is `aria-pressed`.
- If a row already contains a real link to the same place (attrition teams), the link is the keyboard path and the row click is a mouse shortcut.
- Focus ring: 2px violet outline on inputs, buttons, links and `[role="button"]`.
- Persona and mode switches are `radiogroup`s. Dialogs are `aria-modal` and close on backdrop click.
- Target: WCAG AA text contrast in light and dark, no horizontal page scroll at 390px, reduced motion disables all animation.

## Checks before a PR

1. `npx tsc --noEmit`.
2. Impeccable `detect` at `--viewport 1440x900` and `--viewport 390x844` against the running hosted example (`NEXT_PUBLIC_HOSTED_EXAMPLE=true npm run dev`, then `/snow-packs/packs/workforce-intelligence/try/`). Contrast and tiny-text findings must be zero; aesthetic opinions (gradient text, kicker labels, cream canvas) are part of the identity.
3. Walk overview, attrition (HRBP and CHRO), team, pay equity (HRBP and Comp), voice, ask and decisions at 390 and 1440, using the keyboard once.
4. `npm run build:example && npm run capture`, then review the images.
