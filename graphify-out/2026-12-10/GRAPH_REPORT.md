# Graph Report - Champ Hospital  (2026-12-10)

## Corpus Check
- 122 files · ~68,774 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 9, .css 2, .example 1)

## Summary
- 568 nodes · 1202 edges · 56 communities (22 shown, 34 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 149 edges (avg confidence: 0.97)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ca2dad11`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- react
- Billing Feature
- Pharmacy Core Feature
- AppShell.tsx
- Domain Model & Rules
- create-staff/index.ts
- package.json
- App TypeScript Config
- Node TypeScript Config
- verify-stage2c-api.mjs
- supabase.ts
- graph-traverse.py
- dotenv
- @supabase/supabase-js
- Lint Configuration
- seed-stage4.cjs
- Project Overview
- Root TypeScript Config
- Secrets Check Script
- seed-stage2.cjs
- check-tables.cjs
- debug-profiles.cjs
- test-frontend-fetch.mjs
- seed-local.cjs
- check-stage2c-state.mjs
- check-todays-visits.mjs
- debug-visits.mjs
- fix-admission-services.mjs
- list-auth-users.mjs
- set-test-passwords.mjs
- test-create-visit.mjs
- App.tsx
- ErrorBoundary.tsx
- Feedback.tsx
- realtime.tsx
- App
- SessionProvider.tsx

## God Nodes (most connected - your core abstractions)
1. `Button()` - 38 edges
2. `react` - 32 edges
3. `LoadingSpinner()` - 28 edges
4. `Input()` - 28 edges
5. `Table()` - 24 edges
6. `What already exists that this change extends` - 23 edges
7. `@supabase/supabase-js` - 23 edges
8. `useToast()` - 22 edges
9. `supabase` - 22 edges
10. `Tasks (build order)` - 22 edges

## Surprising Connections (you probably didn't know these)
- `What already exists that this change extends` --references--> `HospitalSettings`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/types.ts
- `DONE MEANS` --references--> `Visit`  [INFERRED]
  docs/plans/stage-2b-visit-and-patient-record.md → src/features/visits/types.ts
- `What already exists that this change extends` --references--> `useAddVisitCharge()`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/useServices.ts
- `Tasks (build order)` --references--> `useVisit()`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/visits/useVisit.ts
- `Tasks (build order)` --references--> `useDispensations()`  [INFERRED]
  docs/plans/stage-4-pharmacy-stock.md → src/features/pharmacy/usePharmacy.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **** — feature:pharmacy-stock, role:owner, function:reverse_payment, table:invoices, table:payments, src_features_billing_usebillingactions [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, function:dispense_item, table:stock_batches, table:dispensations, src_features_pharmacy_usepharmacy, screen:dispense-page [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, role:owner, function:receive_stock, table:stock_batches, src_features_pharmacy_usepharmacy, screen:receive-stock [INFERRED 1.00]
- **** — file:index.html, tech:react-19, tech:typescript, tech:vite, tech:supabase, tech:tailwind-v4, tech:tanstack-query, tech:zod, tech:oxlint [INFERRED 1.00]
- **** — migration:0012_add_pharmacist_role, migration:0013_pharmacy_stock, migration:0014_pharmacy_functions, table:user_role, table:stock_batches, table:stock_movements, table:dispensations, function:receive_stock, function:dispense_item, function:adjust_stock [INFERRED 1.00]

## Communities (56 total, 34 thin omitted)

### Community 0 - "react"
Cohesion: 0.22
Nodes (5): react, BadgeProps, DialogProps, InputProps, LoginPage()

### Community 1 - "Billing Feature"
Cohesion: 0.09
Nodes (49): Assumptions and risks, DONE MEANS, Stage 2C — Admission Billing, Status block, Tasks (build order), What already exists that this change extends, HospitalSettingsPage(), InvoicePage() (+41 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.09
Nodes (60): Tasks (build order), Badge(), Button(), Dialog(), EmptyState(), LoadingSpinner(), useToast(), Input() (+52 more)

### Community 3 - "AppShell.tsx"
Cohesion: 0.26
Nodes (4): AppShell(), ICONS, NavItem(), NavItemProps

### Community 4 - "Domain Model & Rules"
Cohesion: 0.05
Nodes (4): Assumptions and risks, DONE MEANS, Stage 4 — Pharmacy and Stock, Status block

### Community 5 - "create-staff/index.ts"
Cohesion: 0.20
Nodes (4): corsHeaders, VALID_ROLES, supabase, supabaseKey

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (46): dependencies, date-fns@^4.4.0, lucide-react@^1.70.0, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.5, @supabase/supabase-js@^2.119.0, @tanstack/react-query@^5.107.1 (+38 more)

### Community 7 - "App TypeScript Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 8 - "Node TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 9 - "verify-stage2c-api.mjs"
Cohesion: 0.15
Nodes (14): check(), DOCTOR_EMAIL, DOCTOR_PASS, main(), NURSE_EMAIL, NURSE_PASS, OWNER_EMAIL, OWNER_PASS (+6 more)

### Community 10 - "supabase.ts"
Cohesion: 0.06
Nodes (36): Assumptions and risks, DONE MEANS, Scope, Stage 2B — Visit Workflow, Admission and Full Patient Record, Status block, Tasks (build order), What already exists (extended by this stage), What already exists (extended by this stage) (+28 more)

### Community 12 - "graph-traverse.py"
Cohesion: 0.21
Nodes (8): cmd_edges(), cmd_explain(), cmd_path(), cmd_query(), describe(), edges_for(), find_nodes(), norm()

### Community 13 - "dotenv"
Cohesion: 0.25
Nodes (4): dotenv@^18.0.9, dotenv, supabase, supabase

### Community 15 - "Lint Configuration"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 18 - "seed-stage4.cjs"
Cohesion: 0.47
Nodes (5): { createClient }, findDrug(), seed(), sleep(), supabase

### Community 38 - "seed-stage2.cjs"
Cohesion: 0.50
Nodes (4): { createClient }, seed(), sleep(), supabase

### Community 41 - "test-frontend-fetch.mjs"
Cohesion: 0.67
Nodes (3): anon, main(), signIn()

### Community 51 - "ErrorBoundary.tsx"
Cohesion: 0.22
Nodes (4): ButtonProps, ErrorBoundary, Props, State

### Community 52 - "Feedback.tsx"
Cohesion: 0.25
Nodes (7): Skeleton(), Toast(), ToastContext, ToastContextValue, ToastEntry, ToastProvider(), NotFoundPage()

### Community 53 - "realtime.tsx"
Cohesion: 0.29
Nodes (5): debouncedInvalidate(), invalidationTimers, RealtimeContext, RealtimeContextType, RealtimeProvider()

### Community 54 - "App"
Cohesion: 0.40
Nodes (3): App(), HomePage(), OverviewPage()

### Community 55 - "SessionProvider.tsx"
Cohesion: 0.40
Nodes (3): SessionContext, SessionContextType, SessionProvider()

## Knowledge Gaps
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `@supabase/supabase-js` to `seed-stage2.cjs`, `create-staff/index.ts`, `package.json`, `check-tables.cjs`, `debug-profiles.cjs`, `test-frontend-fetch.mjs`, `verify-stage2c-api.mjs`, `check-stage2c-state.mjs`, `check-todays-visits.mjs`, `dotenv`, `debug-visits.mjs`, `fix-admission-services.mjs`, `list-auth-users.mjs`, `set-test-passwords.mjs`, `test-create-visit.mjs`, `seed-local.cjs`, `seed-stage4.cjs`, `supabase.ts`?**
  _High betweenness centrality (0.217) - this node is a cross-community bridge._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.08725542041248018 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `Billing Feature`, `Pharmacy Core Feature`, `AppShell.tsx`, `package.json`, `supabase.ts`, `App.tsx`, `ErrorBoundary.tsx`, `Feedback.tsx`, `realtime.tsx`, `App`, `SessionProvider.tsx`?**
  _High betweenness centrality (0.084) - this node is a cross-community bridge._
- **Should `Pharmacy Core Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.09055501460564752 - nodes in this community are weakly interconnected._
- **Why does `@tanstack/react-query` connect `supabase.ts` to `Billing Feature`, `Pharmacy Core Feature`, `package.json`, `App.tsx`, `realtime.tsx`, `SessionProvider.tsx`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **Should `Domain Model & Rules` be split into smaller, more focused modules?**
  _Cohesion score 0.04830917874396135 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05851063829787234 - nodes in this community are weakly interconnected._