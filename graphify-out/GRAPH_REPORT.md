# Graph Report - Champ Hospital  (2026-11-30)

## Corpus Check
- 110 files · ~64,811 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 9, .css 2, .example 1)

## Summary
- 518 nodes · 1098 edges · 41 communities (16 shown, 25 thin omitted)
- Extraction: 86% EXTRACTED · 14% INFERRED · 0% AMBIGUOUS · INFERRED: 149 edges (avg confidence: 0.97)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `038d3f45`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Button
- Billing Feature
- Pharmacy Core Feature
- Seed & Supabase Scripts
- package.json
- App TypeScript Config
- Node TypeScript Config
- App.tsx
- supabase.ts
- graph-traverse.py
- zod
- realtime.tsx
- Lint Configuration
- ErrorBoundary.tsx
- Project Overview
- Root TypeScript Config
- Secrets Check Script
- SessionProvider.tsx
- AppShell.tsx
- App

## God Nodes (most connected - your core abstractions)
1. `react` - 32 edges
2. `Button()` - 26 edges
3. `What already exists that this change extends` - 23 edges
4. `supabase` - 22 edges
5. `Tasks (build order)` - 22 edges
6. `Input()` - 20 edges
7. `@tanstack/react-query` - 20 edges
8. `InvoicePage()` - 18 edges
9. `compilerOptions` - 18 edges
10. `LoadingSpinner()` - 16 edges

## Surprising Connections (you probably didn't know these)
- `What already exists that this change extends` --references--> `useAddVisitCharge()`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/useServices.ts
- `Tasks (build order)` --references--> `useVisit()`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/visits/useVisit.ts
- `What already exists that this change extends` --references--> `HospitalSettings`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/types.ts
- `Tasks (build order)` --references--> `Patient`  [INFERRED]
  docs/plans/stage-2b-visit-and-patient-record.md → src/features/patients/types.ts
- `What already exists (extended by this stage)` --references--> `Patient`  [INFERRED]
  docs/plans/stage-2b-visit-and-patient-record.md → src/features/patients/types.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **** — feature:pharmacy-stock, role:owner, function:reverse_payment, table:invoices, table:payments, src_features_billing_usebillingactions [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, function:dispense_item, table:stock_batches, table:dispensations, src_features_pharmacy_usepharmacy, screen:dispense-page [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, role:owner, function:receive_stock, table:stock_batches, src_features_pharmacy_usepharmacy, screen:receive-stock [INFERRED 1.00]
- **** — file:index.html, tech:react-19, tech:typescript, tech:vite, tech:supabase, tech:tailwind-v4, tech:tanstack-query, tech:zod, tech:oxlint [INFERRED 1.00]
- **** — migration:0012_add_pharmacist_role, migration:0013_pharmacy_stock, migration:0014_pharmacy_functions, table:user_role, table:stock_batches, table:stock_movements, table:dispensations, function:receive_stock, function:dispense_item, function:adjust_stock [INFERRED 1.00]

## Communities (41 total, 25 thin omitted)

### Community 0 - "Button"
Cohesion: 0.13
Nodes (33): react, Badge(), BadgeProps, Button(), ButtonProps, Dialog(), DialogProps, EmptyState() (+25 more)

### Community 1 - "Billing Feature"
Cohesion: 0.08
Nodes (48): Assumptions and risks, DONE MEANS, Stage 2C — Admission Billing, Status block, Tasks (build order), What already exists that this change extends, HospitalSettingsPage(), InvoicePage() (+40 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.08
Nodes (42): Tasks (build order), DispensePage(), PharmacyQueuePage(), AdjustStockInput, adjustStockSchema, Dispensation, dispensationSchema, PHARMACY_QUEUE_TABS (+34 more)

### Community 5 - "Seed & Supabase Scripts"
Cohesion: 0.06
Nodes (21): { createClient }, supabase, { createClient }, supabase, @supabase/supabase-js@^2.119.0, @supabase/supabase-js, { createClient }, supabase (+13 more)

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (49): dependencies, date-fns@^4.4.0, dotenv@^18.0.9, lucide-react@^1.70.0, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.5, @tanstack/react-query@^5.107.1 (+41 more)

### Community 7 - "App TypeScript Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 8 - "Node TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 10 - "supabase.ts"
Cohesion: 0.11
Nodes (19): @tanstack/react-query, StatusFilterValue, AdmissionCharge, AdmissionRateChange, useAdmissionCharge(), useOverrideAdmissionRate(), drugSchema, PrescriptionItem (+11 more)

### Community 12 - "graph-traverse.py"
Cohesion: 0.21
Nodes (8): cmd_edges(), cmd_explain(), cmd_path(), cmd_query(), describe(), edges_for(), find_nodes(), norm()

### Community 13 - "zod"
Cohesion: 0.11
Nodes (18): Assumptions and risks, DONE MEANS, Scope, Stage 2B — Visit Workflow, Admission and Full Patient Record, Status block, Tasks (build order), What already exists (extended by this stage), Assumptions and risks (+10 more)

### Community 14 - "realtime.tsx"
Cohesion: 0.29
Nodes (5): debouncedInvalidate(), invalidationTimers, RealtimeContext, RealtimeContextType, RealtimeProvider()

### Community 15 - "Lint Configuration"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 18 - "ErrorBoundary.tsx"
Cohesion: 0.29
Nodes (3): ErrorBoundary, Props, State

### Community 38 - "SessionProvider.tsx"
Cohesion: 0.40
Nodes (3): SessionContext, SessionContextType, SessionProvider()

### Community 39 - "AppShell.tsx"
Cohesion: 0.50
Nodes (4): AppShell(), ICONS, NavItem(), NavItemProps

### Community 40 - "App"
Cohesion: 0.67
Nodes (3): App(), HomePage(), OverviewPage()

## Knowledge Gaps
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `Seed & Supabase Scripts` to `supabase.ts`, `package.json`?**
  _High betweenness centrality (0.121) - this node is a cross-community bridge._
- **Are the 22 inferred relationships involving `What already exists that this change extends` (e.g. with `HospitalSettings` and `Invoice`) actually correct?**
  _`What already exists that this change extends` has 22 INFERRED edges - model-reasoned connections that need verification._
- **Should `Button` be split into smaller, more focused modules?**
  _Cohesion score 0.1262699564586357 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Button` to `Billing Feature`, `Pharmacy Core Feature`, `SessionProvider.tsx`, `package.json`, `AppShell.tsx`, `App.tsx`, `supabase.ts`, `realtime.tsx`, `ErrorBoundary.tsx`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Are the 21 inferred relationships involving `Tasks (build order)` (e.g. with `Dispensation` and `PharmacyQueueItem`) actually correct?**
  _`Tasks (build order)` has 21 INFERRED edges - model-reasoned connections that need verification._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.0847457627118644 - nodes in this community are weakly interconnected._
- **Why does `@tanstack/react-query` connect `supabase.ts` to `Button`, `Billing Feature`, `Pharmacy Core Feature`, `SessionProvider.tsx`, `package.json`, `App.tsx`, `realtime.tsx`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._