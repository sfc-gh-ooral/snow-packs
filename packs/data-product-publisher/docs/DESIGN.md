# Design: Data Product Publisher

The app is a provider's workbench: the reader owns a dataset and is turning it into a product
other firms subscribe to. The look borrows from a well-made product sheet, not a control room:
light porcelain paper, a jade ink for "published and governed", and copper for money and
upsell signals.

## Brand
- **Name:** "Data Product Publisher", the plain pack name. No invented product brand.
- **Fictional provider:** Northwind Data (the firm publishing the product). Consumers use
  coined names checked against real firms.
- **Mark:** three stacked, offset tiles (the Basic, Standard and Premium tiers) drawn as an
  inline SVG on a jade square. Text wordmark beside it. No Snowflake logo files.

## Palette
Tokens live in `app/globals.css` and are exposed to Tailwind via `@theme`. Light is the
default; dark follows the OS (`prefers-color-scheme`).

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` (porcelain) | `#F6F3EC` | `#0F1513` | Page background |
| `surface` | `#FFFFFF` | `#161E1B` | Cards |
| `surface-2` | `#EFEBE1` | `#1D2724` | Insets, table headers, code |
| `ink` | `#1A1F1C` | `#E8ECE6` | Primary text |
| `ink-2` | `#4C5650` | `#A9B5AE` | Secondary text |
| `border` | `#DED8CA` | `#2A3632` | Hairlines |
| `jade` | `#0B6B57` | `#4FD1AE` | Brand, primary actions, active tab, published, series 1 |
| `copper` | `#A4501A` | `#F0975A` | Upsell, revenue, warnings, series 2 |
| `slate` | `#46607A` | `#93B1CF` | Neutral series 3, Basic tier |
| `danger` | `#B0302A` | `#F2837C` | Churn risk, masked values |

Tier colors are fixed everywhere: Basic = slate, Standard = jade, Premium = copper.
Accents are darkened in light mode so they pass WCAG AA as text on tinted pills.

## Type
- **Instrument Serif** for page titles and the big KPI numbers (a product-sheet feel).
- **Instrument Sans** for everything else; **JetBrains Mono** only for SQL and object names.
- All three are OFL fonts self-hosted by `next/font`; the landing page reuses the woff2 files.

## Layout
- **Top bar with tabs, no side rail.** Wordmark left, four tabs in the centre (Catalog,
  Package, Consumer preview, Usage), the Sample/Live switch right. On phones the tabs become a
  horizontally scrolling strip under the bar.
- Each screen opens with a serif title, a one-line purpose and a "Powered by" capability pill.
- A **tier ribbon** (three coloured chips: Basic, Standard, Premium) is the recurring control:
  it switches the entitlement matrix, the masking preview and the consumer preview.
- Drill-downs open in a right-hand drawer (portalled to `body`), full-screen on phones.

## Motion
- Short fade-and-rise on entry (`animation-fill-mode: backwards`, so no lingering transform).
- Skeleton shimmer while loading; staged "Reasoning" steps for AI and agent calls.
- Honour `prefers-reduced-motion`.

## What it avoids from live packs
- No dark-first control-room look, no left navigation rail, no saffron, burgundy, vermilion,
  cobalt, harbor/raspberry or lime accents, and no Space Grotesk / IBM Plex / Fraunces type.
- No glassy translucent headers (they smear in screenshots).

## Phone and accessibility
- Below `md`, the entitlement matrix and subscriber table become stacked rows so every key number is visible without horizontal scroll; tables return at `md+`.
- Every dialog and drawer (including the Live-setup help) uses `lib/use-dialog-keys.ts`: Escape closes, focus moves in, focus returns to the opener.
- Clickable table rows are keyboard-operable (Enter and Space); phone rows are real buttons.
- Input placeholders use the `--muted` token (AA contrast on the surface).
