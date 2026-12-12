# Design direction - HZL AI inventory control dashboard

**Reference direction:** "Stripe-dense calm". Data-dense enterprise screens on neutral surfaces, one indigo accent, semantic colours only where they carry meaning. No customer brand kit or Figma file was supplied.

All values live in `src/styles/tokens.css`; Tailwind maps to those variables (`src/styles/app.css`). A literal colour or pixel value in a component is a defect.

## Typeface and type scale
One family: Inter, falling back to Geist, then the system-ui stack. Scale 12 / 14 / 16 / 20 / 24 / 32. Weights 400 / 500 / 600. Tabular numerals (`font-variant-numeric: tabular-nums`) on every number. Captions are muted in colour as well as smaller; headings are heavier and darker than body.

## Spacing, layout, controls
4px base: 4 / 8 / 12 / 16 / 24 / 32 / 48. Content centred, max-width 1280px, page padding 16px on phone and 24px on desktop. Control heights 32 / 36 / 40 (touch targets 40px on phone). Sidebar 232px on desktop; a top bar with a menu button on phone.

## Palette
| Role | Light | Dark |
|---|---|---|
| Background / surface / surface-2 | #f6f7f9 / #fff / #f1f3f6 | #0b1020 / #121a2e / #19223a |
| Text / muted | #0f172a / #51607a | #e6ebf5 / #9aa8c2 |
| Accent (primary actions, focus only) | #3b4fd8 | #8b9bff |
| Success / warning / danger / info | green / amber / red / blue | lighter tints of the same hues |
| Simulated (label colour) | violet | light violet |
| Shutdown shade | amber at 16% | amber at 18% |
Borders are the text colour at 12-14% alpha. Body text contrast is at least 4.5:1 in both themes. Chart palette: six hues, re-tuned for dark.

## Radii, elevation, motion
Two radii: 6px (controls, chips) and 10px (cards, panels). Three elevations: card, popover, modal. In dark mode depth comes from lighter surfaces; shadows are a hint. One motion: 180ms ease-out on hover, open and close; zero under `prefers-reduced-motion`.

## Rules every screen follows
- One primary action per view, the only filled accent button.
- Every figure shows its unit; INR in lakh / crore with the full value in the tooltip; quantities stay per unit of measure (EA, L, SET) and are never added across units.
- Header strip on every screen: data as-of, last refresh, next refresh, data label.
- "Variance = Plan - PO (+ means under plan)" wherever plan vs PO appears.
- Rule-based results are tagged **Rule**; forecasts **Prediction**; backtests **Backtest**; workflow, notifications, mail, push and the HZL environment **Simulated - not connected**.
- Shutdown days are shaded amber on time charts.
- Items marked * are assumed, HZL to confirm.

## Component inventory
Shell: Sidebar, TopBar (theme toggle, as-of strip), FilterBar (URL-kept filters), Badge (severity, tag, simulated), Card, Tile (KPI), Button (primary, secondary, ghost, sizes), Select, Input, Tabs, DataTable (sticky header, aligned numerics, sort, CSV export), Chart (ECharts wrapper with shutdown shading), Drawer/Dialog, Toast, Skeleton, EmptyState, ErrorState, PrintHeader.

## States
Loading: skeletons in the final layout. Empty: says what belongs there and offers "Clear filters". Error: inline, names the file that failed, with a retry. Success: toast (export done, workflow saved). Focus: 2px accent ring with offset on every interactive element. Disabled: 50% opacity, no pointer.

## Responsive
Desktop 1440: sidebar plus content grid of 12 columns. Phone 390: single column, sidebar becomes a drawer, tables scroll inside their own container (the page never scrolls sideways), filter bar collapses to a sheet.
