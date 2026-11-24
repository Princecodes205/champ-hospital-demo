# Graph Report - Champ Hospital  (2026-11-17)

## Corpus Check
- 88 files · ~44,992 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 9, .css 2, .example 1)

## Summary
- 452 nodes · 1053 edges · 35 communities (11 shown, 24 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 117 edges (avg confidence: 0.98)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `87857969`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- UI Components & Pages
- Billing Feature
- Pharmacy Core Feature
- App Shell & Layout
- Domain Model & Rules
- Seed & Supabase Scripts
- package.json
- App TypeScript Config
- Node TypeScript Config
- supabase.ts
- Lint Configuration
- Project Overview
- Root TypeScript Config
- Secrets Check Script

## God Nodes (most connected - your core abstractions)
1. `Button()` - 40 edges
2. `react` - 32 edges
3. `Input()` - 30 edges
4. `Table()` - 28 edges
5. `App()` - 27 edges
6. `EmptyState()` - 25 edges
7. `useToast()` - 24 edges
8. `Badge()` - 22 edges
9. `Tasks (build order)` - 22 edges
10. `supabase` - 21 edges

## Surprising Connections (you probably didn't know these)
- `Tasks (build order)` --references--> `useDrugCatalog()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useExpiringBatches()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useExpiredBatches()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useStockBatches()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useStockMovements()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **** — feature:pharmacy-stock, role:owner, function:reverse_payment, table:invoices, table:payments, src_features_billing_usebillingactions [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, function:dispense_item, table:stock_batches, table:dispensations, src_features_pharmacy_usepharmacy, screen:dispense-page [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, role:owner, function:receive_stock, table:stock_batches, src_features_pharmacy_usepharmacy, screen:receive-stock [INFERRED 1.00]
- **** — file:index.html, tech:react-19, tech:typescript, tech:vite, tech:supabase, tech:tailwind-v4, tech:tanstack-query, tech:zod, tech:oxlint [INFERRED 1.00]
- **** — migration:0012_add_pharmacist_role, migration:0013_pharmacy_stock, migration:0014_pharmacy_functions, table:user_role, table:stock_batches, table:stock_movements, table:dispensations, function:receive_stock, function:dispense_item, function:adjust_stock [INFERRED 1.00]

## Communities (35 total, 24 thin omitted)

### Community 0 - "UI Components & Pages"
Cohesion: 0.15
Nodes (35): App(), Badge(), Button(), Dialog(), DialogProps, EmptyState(), LoadingSpinner(), Skeleton() (+27 more)

### Community 1 - "Billing Feature"
Cohesion: 0.09
Nodes (40): HospitalSettingsPage(), InvoicePage(), navigateToInvoice(), StatusFilterValue, ReceiptPage(), EmptyStateInline(), ServicesPage(), BillingSummary (+32 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.08
Nodes (40): Tasks (build order), AdjustStockInput, adjustStockSchema, Dispensation, dispensationSchema, PHARMACY_QUEUE_TABS, PharmacyQueueItem, pharmacyQueueItemSchema (+32 more)

### Community 3 - "App Shell & Layout"
Cohesion: 0.08
Nodes (21): react, queryClient, SessionContext, SessionContextType, SessionProvider(), AppShell(), NavItem(), NavItemProps (+13 more)

### Community 4 - "Domain Model & Rules"
Cohesion: 0.07
Nodes (4): Assumptions and risks, DONE MEANS, Stage 4 — Pharmacy and Stock, Status block

### Community 5 - "Seed & Supabase Scripts"
Cohesion: 0.07
Nodes (18): { createClient }, supabase, { createClient }, supabase, @supabase/supabase-js, { createClient }, supabase, { createClient } (+10 more)

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (48): dependencies, date-fns@^4.4.0, dotenv@^18.0.9, lucide-react@^1.70.0, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.5, @supabase/supabase-js@^2.119.0 (+40 more)

### Community 7 - "App TypeScript Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 8 - "Node TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 14 - "supabase.ts"
Cohesion: 0.10
Nodes (21): What already exists (extended by this stage), zod@^4.6.7, @tanstack/react-query, zod, Drug, drugSchema, PrescriptionItem, prescriptionItemSchema (+13 more)

### Community 15 - "Lint Configuration"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

## Knowledge Gaps
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `Seed & Supabase Scripts` to `package.json`, `supabase.ts`?**
  _High betweenness centrality (0.128) - this node is a cross-community bridge._
- **Should `UI Components & Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.1474025974025974 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App Shell & Layout` to `UI Components & Pages`, `Billing Feature`, `package.json`, `supabase.ts`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.08944793850454227 - nodes in this community are weakly interconnected._
- **Why does `@tanstack/react-query` connect `supabase.ts` to `UI Components & Pages`, `Billing Feature`, `Pharmacy Core Feature`, `App Shell & Layout`, `package.json`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `Pharmacy Core Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.08140610545790934 - nodes in this community are weakly interconnected._
- **Should `App Shell & Layout` be split into smaller, more focused modules?**
  _Cohesion score 0.08258258258258258 - nodes in this community are weakly interconnected._