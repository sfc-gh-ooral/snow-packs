# Design: Institutional Client Reporting

The app is a client-reporting desk at an asset manager: the firm checks every mandate before the
quarter-end pack goes out, then sees each client's report exactly as that client would. The look
borrows from a printed institutional report book, not a trading screen: cool report-paper grey,
an oxblood ink for the firm's own marks and actions, brass for money (fees, AUM), and a deep teal
for the benchmark.

## Brand
- **Name:** "Institutional Client Reporting", the plain pack name. No invented product brand.
- **Fictional firm:** Fernhollow Asset Management. Clients and issuers use coined name stems.
- **Mark:** a bound report (three page edges) drawn as an inline SVG on an oxblood square, with a
  text wordmark. No Snowflake logo files.

## Palette
Tokens live in `app/globals.css` and are exposed to Tailwind via `@theme`. Light is the default;
dark follows the OS (`prefers-color-scheme`).

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#EEF1F4` | `#11151A` | Page background (cool report paper) |
| `surface` | `#FFFFFF` | `#181E25` | Cards |
| `surface-2` | `#F4F6F8` | `#1F2630` | Insets, table headers |
| `rail` | `#16202A` | `#0B0F13` | Left navigation rail |
| `ink` | `#16202A` | `#E6EBF0` | Primary text |
| `ink-2` | `#4A5563` | `#A7B2BF` | Secondary text |
| `border` | `#D7DDE4` | `#2B3440` | Hairlines |
| `oxblood` | `#8A2433` | `#EE8F9C` | Brand, primary actions, portfolio series |
| `teal` | `#1C5F68` | `#74C6CD` | Benchmark series, "within guidelines" |
| `brass` | `#82600F` | `#E2B866` | Fees, AUM, money |
| `danger` | `#B3261E` | `#F28B82` | Breaches, fee exceptions, overdue |

Portfolio is always oxblood and benchmark always teal, on every chart.

## Type
- **Newsreader** (serif) for page titles and headline figures: a printed report-book feel.
- **IBM Plex Sans** for UI text; **IBM Plex Mono** for object names, SQL and figures in tables.
- All OFL fonts, self-hosted by `next/font`; the landing page reuses the woff2 files.

## Layout
- A dark **left rail** on desktop (wordmark, four sections, the client picker and the Sample/Live
  switch). On phones the rail collapses to a top bar with a scrolling section strip.
- Each screen opens with a serif title, one line of context, and "Powered by" pills naming the
  Snowflake capability behind it.
- Row-access state is always visible on client screens: a ribbon says which role is querying and
  how many clients it can see.

## Motion
- Short fade-up on cards (`animation-fill-mode: backwards`, so drawers aren't trapped under a
  transformed parent), skeletons while loading, and staged progress for AI calls.

## What it avoids from other packs
- No top tab bar, porcelain/jade or copper palette (Data Product Publisher), and no dark trading
  dashboard look. Charts use two fixed series colors rather than a rainbow.

## Phones and accessibility
- Wide tables are tables from `md`. Below `md` each one becomes a list of cards with labelled
  figures (`Stat`, `StackedRows` in `components/ui.tsx`), so no return, weight, fee or row count
  sits behind horizontal scroll. This covers mandates (with a Sort by select), attribution
  positions, holdings, transactions, fees, the drawer's limit and invoice tables, share counts,
  share preview and Ask answers. Code blocks may still scroll sideways.
- Mandate rows on desktop are focusable and open on Enter or Space. On phones each mandate is a
  real button.
- Every dialog (the mandate drawer, the Live-setup help) uses `useDialogKeys` (`lib/use-dialog-keys.ts`):
  Escape closes it, focus moves into it, and focus returns to the opener. The Live-setup help
  caps its height to the viewport and scrolls.
- Hints are never hover-only: a disabled Approve button shows its reason as text.
- Smallest text is 11px (eyebrows, table headers, inline `code`). Placeholders use `--muted`
  (AA on white). The rail client picker isn't dimmed on the Firm view.
- Target: WCAG AA contrast in light and dark, no horizontal page scroll at 390px. Check with
  `impeccable detect` at 1440x900 and 390x844 and one keyboard pass.
