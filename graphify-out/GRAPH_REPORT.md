# Graph Report - Champ Hospital  (2026-11-26)

## Corpus Check
- 100 files · ~55,421 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 9, .css 2, .example 1)

## Summary
- 481 nodes · 1079 edges · 36 communities (13 shown, 23 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 117 edges (avg confidence: 0.98)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `381519b5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Button
- Billing Feature
- Pharmacy Core Feature
- AppShell.tsx
- Domain Model & Rules
- Seed & Supabase Scripts
- package.json
- App TypeScript Config
- Node TypeScript Config
- VisitPage.tsx
- graph-traverse.py
- react
- Lint Configuration
- Project Overview
- Root TypeScript Config
- Secrets Check Script

## God Nodes (most connected - your core abstractions)
1. `Button()` - 32 edges
2. `react` - 32 edges
3. `App()` - 27 edges
4. `Input()` - 26 edges
5. `LoadingSpinner()` - 24 edges
6. `Tasks (build order)` - 22 edges
7. `supabase` - 21 edges
8. `Table()` - 20 edges
9. `InvoicePage()` - 20 edges
10. `EmptyState()` - 19 edges

## Surprising Connections (you probably didn't know these)
- `Tasks (build order)` --references--> `useAdjustStock()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useDispensations()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useExpiredBatches()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useExpiringBatches()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useSetDrugPrice()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **** — feature:pharmacy-stock, role:owner, function:reverse_payment, table:invoices, table:payments, src_features_billing_usebillingactions [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, function:dispense_item, table:stock_batches, table:dispensations, src_features_pharmacy_usepharmacy, screen:dispense-page [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, role:owner, function:receive_stock, table:stock_batches, src_features_pharmacy_usepharmacy, screen:receive-stock [INFERRED 1.00]
- **** — file:index.html, tech:react-19, tech:typescript, tech:vite, tech:supabase, tech:tailwind-v4, tech:tanstack-query, tech:zod, tech:oxlint [INFERRED 1.00]
- **** — migration:0012_add_pharmacist_role, migration:0013_pharmacy_stock, migration:0014_pharmacy_functions, table:user_role, table:stock_batches, table:stock_movements, table:dispensations, function:receive_stock, function:dispense_item, function:adjust_stock [INFERRED 1.00]

## Communities (36 total, 23 thin omitted)

### Community 0 - "Button"
Cohesion: 0.12
Nodes (39): App(), queryClient, SessionProvider(), Badge(), Button(), Dialog(), EmptyState(), LoadingSpinner() (+31 more)

### Community 1 - "Billing Feature"
Cohesion: 0.10
Nodes (35): HospitalSettingsPage(), InvoicePage(), ReceiptPage(), EmptyStateInline(), ServicesPage(), BillingSummary, BillingSummaryByMethod, HospitalSettings (+27 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.09
Nodes (37): Tasks (build order), AdjustStockInput, adjustStockSchema, Dispensation, dispensationSchema, PHARMACY_QUEUE_TABS, PharmacyQueueItem, pharmacyQueueItemSchema (+29 more)

### Community 3 - "AppShell.tsx"
Cohesion: 0.13
Nodes (8): AppShell(), ICONS, NavItem(), NavItemProps, ButtonProps, ErrorBoundary, Props, State

### Community 4 - "Domain Model & Rules"
Cohesion: 0.07
Nodes (4): Assumptions and risks, DONE MEANS, Stage 4 — Pharmacy and Stock, Status block

### Community 5 - "Seed & Supabase Scripts"
Cohesion: 0.06
Nodes (21): { createClient }, supabase, { createClient }, supabase, @supabase/supabase-js@^2.119.0, @supabase/supabase-js, { createClient }, supabase (+13 more)

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (47): dependencies, date-fns@^4.4.0, dotenv@^18.0.9, lucide-react@^1.70.0, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.5, @tanstack/react-query@^5.107.1 (+39 more)

### Community 7 - "App TypeScript Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 8 - "Node TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 10 - "VisitPage.tsx"
Cohesion: 0.08
Nodes (30): What already exists (extended by this stage), zod@^4.6.7, @tanstack/react-query, zod, SessionContext, SessionContextType, InvoicesListParams, Drug (+22 more)

### Community 12 - "graph-traverse.py"
Cohesion: 0.21
Nodes (8): cmd_edges(), cmd_explain(), cmd_path(), cmd_query(), describe(), edges_for(), find_nodes(), norm()

### Community 13 - "react"
Cohesion: 0.15
Nodes (9): react, BadgeProps, DialogProps, InputProps, InvoicesList(), navigateToInvoice(), StatusFilterValue, useBillingSummary() (+1 more)

### Community 15 - "Lint Configuration"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

## Knowledge Gaps
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `Seed & Supabase Scripts` to `VisitPage.tsx`, `package.json`?**
  _High betweenness centrality (0.128) - this node is a cross-community bridge._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.1248587570621469 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `Button`, `Billing Feature`, `AppShell.tsx`, `package.json`, `VisitPage.tsx`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.09620721554116558 - nodes in this community are weakly interconnected._
- **Why does `@tanstack/react-query` connect `VisitPage.tsx` to `Button`, `Billing Feature`, `Pharmacy Core Feature`, `package.json`, `react`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Should `Pharmacy Core Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.08668076109936575 - nodes in this community are weakly interconnected._
- **Should `AppShell.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12554112554112554 - nodes in this community are weakly interconnected._