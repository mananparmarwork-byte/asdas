# Profit feature — what changed

No database / SQL change. Costs are stored inside each bill's existing `pricing` data (`pricing.costs`).
Owner (admin) only — employees never see costs or profit.

New files:   src/lib/profit.ts, src/components/CostPanel.tsx, src/components/ProfitSection.tsx
Edited:      src/lib/types.ts, src/pages/admin/Quotes.tsx, src/pages/admin/Overview.tsx, src/pages/admin/Reports.tsx

Profit rules
- Revenue = bill grand total minus GST (GST belongs to the government).
- Profit = revenue - costs. Margin = profit / revenue.
- Only booked (confirmed) events count, on their first event date.
- Booked events with no costs entered are flagged, because their profit is overstated.

## Round 2 — analysis + layout
- Dashboard: Profit first (hero Net profit tile, revenue, costs, cash in hand, margin), profit by event type, branch profit column, collected vs outstanding bar, period picker moved into the page header.
- Low-margin flag (below 15%, change LOW_MARGIN in src/lib/profit.ts) on bills, bill list and dashboard.
- Reports: sortable columns (click a header), Export menu (PDF preview, CSV, Print).
- Bill page: Documents menu + More menu instead of 7 loose buttons.
- Sidebar: Dashboard, New bill, Quotations, Calendar, Reports. Everything else is in "Settings & more" (Catalog, Branches, Messages, Activity, Business & team, Plan, My account).
New: src/components/Menu.tsx
