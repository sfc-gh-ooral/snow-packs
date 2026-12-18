# Design notes

Insurance Sales Performance Agent is a sales tool for regional directors and territory reps who sell dealer insurance products (VSC, GAP, tire & wheel, appearance, key replacement). It should read like a sales console: numbers first, and every AI output clearly labelled.

## Identity

- **Brand:** Snowflake blue. `--brand-1` `#29b5e8` and `--brand-2` `#1a6ce7` drive the gradients (hero, primary buttons, KPI top stripe, logo). The sidebar and hero are a dark navy panel (`.sidebar-brand`).
- **Accent text:** `--accent` `#1761d0` light / `#5aa2ff` dark. This is a slightly darker shade of the brand blue so links and "Powered by" chips meet AA on `--accent-soft`. Charts keep `--chart-1` `#1a6ce7`.
- **AI:** violet `--ai` with the `ai-gradient` (violet to Snowflake blue) marks anything the agent or AI_COMPLETE produced, including the thinking steps and the answer border.
- **Good / bad:** `--positive` (green) and `--negative` (red) are text-safe. `Delta` takes `goodWhenUp={false}` for loss ratio, frequency and severity, where an increase is bad.
- **Muted text:** `--muted` `#5c6978` meets AA on `--surface`, `--surface-2` and `--bg`. Don't lighten it.
- **Sample labels:** the hosted banner, the `SampleAiLabel` chip and the "simulated" timings must stay in Sample mode.

## Type

- System sans. Body `text-sm`. KPI values `text-2xl`. The smallest text is 11px (field labels, chips, sub-lines), and nothing goes below that.

## Layout

- Sidebar from `lg`. Below `lg` the nav is a horizontally scrolling strip, which is the only intended horizontal scroll at 390px.
- KPI cards: 2 columns on phones, 3 from `md`, 5 from `xl`.
- **Dealer explorer:** a sortable table from `md`. Below `md` each dealer is a card showing contracts with YoY, premium, attach rate and loss ratio, so no measure sits behind horizontal scroll.
- **Loss ratio decomposition (dealer page):** a table from `md`, and one block per product on phones (loss ratio, frequency, severity, driver chip).
- **Movers:** a ranked list with direct labels. The bar column narrows on phones so dealer names stay readable.
- **Agent charts:** bar charts with more than four categories rotate their labels -30 degrees. Extra left and bottom margin keeps the first label inside the chart.

## Interaction and accessibility

- Every interactive element is a real `<button>`, `<Link>`, `<summary>` or form control, so there are no clickable `div`s. Sort headers carry `aria-sort`, tabs use `role="tab"`, and the persona and mode switches are radiogroups.
- Target: WCAG AA text contrast in light and dark, and no page-level horizontal scroll at 390px.
- Known exception: white text on the light end of the Snowflake-blue gradient buttons (`.btn-primary`, `.btn-ai`, persona switch) is below 4.5:1. That gradient is the brand, so it is left as is.

## Checks before a PR

1. `npx tsc --noEmit`.
2. Run the rendered detector at `--viewport 1440x900` and `--viewport 390x844` on `/`, `/dealers/` and `/dealer/?id=…`. The dealers page has 150 rows, so cap them temporarily if the detector drops its connection.
3. Walk the overview, dealer explorer (both tabs), the dealer page and the agent at 390 and 1440, using the keyboard once.
4. Run `npm run build:example` to refresh `docs/try/`.
