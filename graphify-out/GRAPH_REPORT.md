# Graph Report - Champ Hospital  (2026-11-24)

## Corpus Check
- 89 files · ~48,296 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 9, .css 2, .example 1)

## Summary
- 498 nodes · 1006 edges · 36 communities (13 shown, 23 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 117 edges (avg confidence: 0.98)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4cf52684`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- UI Components & Pages
- Billing Feature
- Pharmacy Core Feature
- App.tsx
- Domain Model & Rules
- Seed & Supabase Scripts
- package.json
- App TypeScript Config
- Node TypeScript Config
- VisitPage.tsx
- graph-traverse.py
- UI Icon System
- Lint Configuration
- Project Overview
- Root TypeScript Config
- Secrets Check Script

## God Nodes (most connected - your core abstractions)
1. `react` - 32 edges
2. `Tasks (build order)` - 22 edges
3. `supabase` - 21 edges
4. `@tanstack/react-query` - 19 edges
5. `compilerOptions` - 18 edges
6. `compilerOptions` - 15 edges
7. `Button()` - 14 edges
8. `formatNaira()` - 13 edges
9. `EmptyState()` - 11 edges
10. `DispensePage()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `Tasks (build order)` --references--> `useDrugCatalog()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useDrugStockStatus()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useDispensations()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useExpiredBatches()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts
- `Tasks (build order)` --references--> `useExpiringBatches()`  [INFERRED]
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

### Community 0 - "UI Components & Pages"
Cohesion: 0.11
Nodes (30): react, Badge(), BadgeProps, Button(), ButtonProps, Dialog(), DialogProps, Props (+22 more)

### Community 1 - "Billing Feature"
Cohesion: 0.08
Nodes (40): HospitalSettingsPage(), InvoicePage(), InvoicesList(), navigateToInvoice(), StatusFilterValue, ReceiptPage(), EmptyStateInline(), ServicesPage() (+32 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.08
Nodes (45): Tasks (build order), AddDrugPage(), AdjustmentType, DrugDetailPage(), PharmacyQueuePage(), lineSchema, ReceiveStockPage(), StockListPage() (+37 more)

### Community 3 - "App.tsx"
Cohesion: 0.07
Nodes (11): App(), queryClient, SessionContext, SessionContextType, SessionProvider(), ErrorBoundary, HomePage(), OverviewPage() (+3 more)

### Community 4 - "Domain Model & Rules"
Cohesion: 0.07
Nodes (4): Assumptions and risks, DONE MEANS, Stage 4 — Pharmacy and Stock, Status block

### Community 5 - "Seed & Supabase Scripts"
Cohesion: 0.06
Nodes (21): { createClient }, supabase, { createClient }, supabase, @supabase/supabase-js@^2.119.0, @supabase/supabase-js, { createClient }, supabase (+13 more)

### Community 6 - "package.json"
Cohesion: 0.05
Nodes (47): dependencies, date-fns@^4.4.0, dotenv@^18.0.9, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.5, @tanstack/react-query@^5.107.1, vite-plugin-pwa@^2.0.0 (+39 more)

### Community 7 - "App TypeScript Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 8 - "Node TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 10 - "VisitPage.tsx"
Cohesion: 0.09
Nodes (26): What already exists (extended by this stage), zod@^4.6.7, @tanstack/react-query, zod, InvoicesListParams, Drug, drugSchema, PrescriptionItem (+18 more)

### Community 12 - "graph-traverse.py"
Cohesion: 0.21
Nodes (8): cmd_edges(), cmd_explain(), cmd_path(), cmd_query(), describe(), edges_for(), find_nodes(), norm()

### Community 13 - "UI Icon System"
Cohesion: 0.21
Nodes (6): lucide-react@^1.70.0, lucide-react, AppShell(), ICONS, NavItem(), NavItemProps

### Community 15 - "Lint Configuration"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

## Knowledge Gaps
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `Seed & Supabase Scripts` to `VisitPage.tsx`, `package.json`?**
  _High betweenness centrality (0.124) - this node is a cross-community bridge._
- **Are the 21 inferred relationships involving `Tasks (build order)` (e.g. with `Dispensation` and `PharmacyQueueItem`) actually correct?**
  _`Tasks (build order)` has 21 INFERRED edges - model-reasoned connections that need verification._
- **Should `UI Components & Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.10549645390070922 - nodes in this community are weakly interconnected._
- **Why does `react` connect `UI Components & Pages` to `Billing Feature`, `Pharmacy Core Feature`, `App.tsx`, `package.json`, `VisitPage.tsx`, `UI Icon System`?**
  _High betweenness centrality (0.102) - this node is a cross-community bridge._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.08408953418027829 - nodes in this community are weakly interconnected._
- **Why does `@tanstack/react-query` connect `VisitPage.tsx` to `UI Components & Pages`, `Billing Feature`, `Pharmacy Core Feature`, `App.tsx`, `package.json`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Should `Pharmacy Core Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.08196721311475409 - nodes in this community are weakly interconnected._