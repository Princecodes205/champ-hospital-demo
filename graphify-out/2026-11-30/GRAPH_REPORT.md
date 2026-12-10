# Graph Report - Champ Hospital  (2026-11-30)

## Corpus Check
- 110 files · ~63,839 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 9, .css 2, .example 1)

## Summary
- 518 nodes · 1104 edges · 36 communities (13 shown, 23 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 149 edges (avg confidence: 0.97)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `038d3f45`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Button
- Billing Feature
- Pharmacy Core Feature
- AppShell.tsx
- Seed & Supabase Scripts
- package.json
- App TypeScript Config
- Node TypeScript Config
- App.tsx
- supabase.ts
- graph-traverse.py
- zod
- Lint Configuration
- Project Overview
- Root TypeScript Config
- Secrets Check Script

## God Nodes (most connected - your core abstractions)
1. `react` - 32 edges
2. `Button()` - 30 edges
3. `Input()` - 24 edges
4. `What already exists that this change extends` - 23 edges
5. `supabase` - 22 edges
6. `Tasks (build order)` - 22 edges
7. `LoadingSpinner()` - 20 edges
8. `@tanstack/react-query` - 20 edges
9. `InvoicePage()` - 18 edges
10. `compilerOptions` - 18 edges

## Surprising Connections (you probably didn't know these)
- `What already exists that this change extends` --references--> `HospitalSettings`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/types.ts
- `What already exists that this change extends` --references--> `useServices()`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/useServices.ts
- `What already exists that this change extends` --references--> `useCreateService()`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/useServices.ts
- `What already exists that this change extends` --references--> `useUpdateService()`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/useServices.ts
- `What already exists that this change extends` --references--> `useAddVisitCharge()`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/useServices.ts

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
Cohesion: 0.13
Nodes (36): react, Badge(), BadgeProps, Button(), ButtonProps, Dialog(), DialogProps, EmptyState() (+28 more)

### Community 1 - "Billing Feature"
Cohesion: 0.10
Nodes (37): Assumptions and risks, DONE MEANS, Stage 2C — Admission Billing, Status block, Tasks (build order), What already exists that this change extends, InvoicePage(), ReceiptPage() (+29 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.08
Nodes (42): Tasks (build order), DispensePage(), PharmacyQueuePage(), AdjustStockInput, adjustStockSchema, Dispensation, dispensationSchema, PHARMACY_QUEUE_TABS (+34 more)

### Community 3 - "AppShell.tsx"
Cohesion: 0.26
Nodes (4): AppShell(), ICONS, NavItem(), NavItemProps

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

### Community 9 - "App.tsx"
Cohesion: 0.06
Nodes (15): App(), queryClient, SessionContext, SessionContextType, SessionProvider(), ErrorBoundary, Props, State (+7 more)

### Community 10 - "supabase.ts"
Cohesion: 0.09
Nodes (22): @tanstack/react-query, InvoicesList(), navigateToInvoice(), StatusFilterValue, AdmissionCharge, AdmissionRateChange, useBillingSummary(), InvoicesListParams (+14 more)

### Community 12 - "graph-traverse.py"
Cohesion: 0.21
Nodes (8): cmd_edges(), cmd_explain(), cmd_path(), cmd_query(), describe(), edges_for(), find_nodes(), norm()

### Community 13 - "zod"
Cohesion: 0.10
Nodes (23): Assumptions and risks, DONE MEANS, Scope, Stage 2B — Visit Workflow, Admission and Full Patient Record, Status block, Tasks (build order), What already exists (extended by this stage), Assumptions and risks (+15 more)

### Community 15 - "Lint Configuration"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

## Knowledge Gaps
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `Seed & Supabase Scripts` to `supabase.ts`, `package.json`?**
  _High betweenness centrality (0.121) - this node is a cross-community bridge._
- **Are the 22 inferred relationships involving `What already exists that this change extends` (e.g. with `HospitalSettings` and `Invoice`) actually correct?**
  _`What already exists that this change extends` has 22 INFERRED edges - model-reasoned connections that need verification._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.1253246753246753 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Button` to `Billing Feature`, `AppShell.tsx`, `package.json`, `App.tsx`, `supabase.ts`, `zod`?**
  _High betweenness centrality (0.094) - this node is a cross-community bridge._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.09758454106280193 - nodes in this community are weakly interconnected._
- **Why does `@tanstack/react-query` connect `supabase.ts` to `Button`, `Billing Feature`, `Pharmacy Core Feature`, `package.json`, `App.tsx`, `zod`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `Pharmacy Core Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.0782312925170068 - nodes in this community are weakly interconnected._