# Graph Report - Champ Hospital  (2026-12-19)

## Corpus Check
- 129 files · ~74,325 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: (none) 9, .css 2, .example 1)

## Summary
- 615 nodes · 1365 edges · 50 communities (19 shown, 31 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 166 edges (avg confidence: 0.97)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2b77fa55`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- reset-owner-password.ts
- Billing Feature
- Pharmacy Core Feature
- AppShell.tsx
- Domain Model & Rules
- seed.ts
- package.json
- App TypeScript Config
- Node TypeScript Config
- verify-stage2c-api.mjs
- supabase.ts
- graph-traverse.py
- @supabase/supabase-js
- dotenv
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
- mod.ts
- list-profiles.mjs
- check-todays-visits.mjs
- check-stage2c-state.mjs
- fix-admission-services.mjs
- debug-visits.mjs
- App.tsx

## God Nodes (most connected - your core abstractions)
1. `Button()` - 42 edges
2. `react` - 33 edges
3. `LoadingSpinner()` - 32 edges
4. `Input()` - 32 edges
5. `Table()` - 28 edges
6. `App()` - 27 edges
7. `EmptyState()` - 25 edges
8. `Badge()` - 24 edges
9. `useToast()` - 24 edges
10. `What already exists that this change extends` - 23 edges

## Surprising Connections (you probably didn't know these)
- `1. New shared helper: `supabase/functions/_shared/mod.ts`` --references--> `HttpError`  [INFERRED]
  docs/plans/staff-functions-fix.md → supabase/functions/_shared/mod.ts
- `CORS OPTIONS fix (resolved post-STEP 3)` --references--> `optionsResponse()`  [INFERRED]
  CLAUDE_STAFF_FIX_PLAN.md → supabase/functions/_shared/mod.ts
- `(a) Caller checks — how the logged-in user is identified` --references--> `verifyOwner()`  [INFERRED]
  CLAUDE_STAFF_FIX_PLAN.md → supabase/functions/_shared/mod.ts
- `Issue 3 — Delete staff with GitHub-style confirmation` --references--> `verifyOwner()`  [INFERRED]
  CLAUDE_STAFF_FIX_PLAN.md → supabase/functions/_shared/mod.ts
- `Root cause` --references--> `verifyOwner()`  [INFERRED]
  CLAUDE_STAFF_FIX_PLAN.md → supabase/functions/_shared/mod.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **** — feature:pharmacy-stock, role:owner, function:reverse_payment, table:invoices, table:payments, src_features_billing_usebillingactions [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, function:dispense_item, table:stock_batches, table:dispensations, src_features_pharmacy_usepharmacy, screen:dispense-page [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, role:owner, function:receive_stock, table:stock_batches, src_features_pharmacy_usepharmacy, screen:receive-stock [INFERRED 1.00]
- **** — file:index.html, tech:react-19, tech:typescript, tech:vite, tech:supabase, tech:tailwind-v4, tech:tanstack-query, tech:zod, tech:oxlint [INFERRED 1.00]
- **** — migration:0012_add_pharmacist_role, migration:0013_pharmacy_stock, migration:0014_pharmacy_functions, table:user_role, table:stock_batches, table:stock_movements, table:dispensations, function:receive_stock, function:dispense_item, function:adjust_stock [INFERRED 1.00]

## Communities (50 total, 31 thin omitted)

### Community 0 - "reset-owner-password.ts"
Cohesion: 0.20
Nodes (7): admin, anon, anonKey, newPassword, ownerUsername, serviceRoleKey, supabaseUrl

### Community 1 - "Billing Feature"
Cohesion: 0.09
Nodes (45): Assumptions and risks, DONE MEANS, Stage 2C — Admission Billing, Status block, What already exists that this change extends, InvoicePage(), navigateToInvoice(), StatusFilterValue (+37 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.08
Nodes (40): Tasks (build order), AdjustStockInput, adjustStockSchema, Dispensation, dispensationSchema, PHARMACY_QUEUE_TABS, PharmacyQueueItem, pharmacyQueueItemSchema (+32 more)

### Community 3 - "AppShell.tsx"
Cohesion: 0.26
Nodes (4): AppShell(), ICONS, NavItem(), NavItemProps

### Community 4 - "Domain Model & Rules"
Cohesion: 0.05
Nodes (4): Assumptions and risks, DONE MEANS, Stage 4 — Pharmacy and Stock, Status block

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (47): dependencies, date-fns@^4.4.0, lucide-react@^1.70.0, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.5, @supabase/supabase-js@^2.119.0, @tanstack/react-query@^5.107.1 (+39 more)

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
Nodes (42): Assumptions and risks, DONE MEANS, Scope, Stage 2B — Visit Workflow, Admission and Full Patient Record, Status block, Tasks (build order), What already exists (extended by this stage), Tasks (build order) (+34 more)

### Community 12 - "graph-traverse.py"
Cohesion: 0.21
Nodes (8): cmd_edges(), cmd_explain(), cmd_path(), cmd_query(), describe(), edges_for(), find_nodes(), norm()

### Community 13 - "@supabase/supabase-js"
Cohesion: 0.29
Nodes (3): @supabase/supabase-js, supabase, supabase

### Community 14 - "dotenv"
Cohesion: 0.18
Nodes (5): dotenv@^18.0.9, dotenv, supabase, supabase, supabase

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

### Community 43 - "mod.ts"
Cohesion: 0.06
Nodes (47): (a) Caller checks — how the logged-in user is identified, (b) Target checks — rules about the account being acted on, CORS OPTIONS fix (resolved post-STEP 3), Frontend (StaffPage.tsx) — verified correct, Issue 1 & 2 — Fix 403s / error bodies, Issue 3 — Delete staff with GitHub-style confirmation, Issue 4 — Show/hide password eye, Issue 5 — Generate password + Copy buttons (+39 more)

### Community 52 - "App.tsx"
Cohesion: 0.09
Nodes (50): react, App(), queryClient, SessionProvider(), Badge(), BadgeProps, Button(), ButtonProps (+42 more)

## Knowledge Gaps
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `@supabase/supabase-js` to `reset-owner-password.ts`, `seed-stage2.cjs`, `seed.ts`, `package.json`, `check-tables.cjs`, `debug-profiles.cjs`, `test-frontend-fetch.mjs`, `verify-stage2c-api.mjs`, `seed-local.cjs`, `list-profiles.mjs`, `check-todays-visits.mjs`, `check-stage2c-state.mjs`, `fix-admission-services.mjs`, `debug-visits.mjs`, `dotenv`, `seed-stage4.cjs`, `supabase.ts`?**
  _High betweenness centrality (0.315) - this node is a cross-community bridge._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.09134906231094979 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App.tsx` to `Billing Feature`, `supabase.ts`, `AppShell.tsx`, `package.json`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Should `Pharmacy Core Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.08140610545790934 - nodes in this community are weakly interconnected._
- **Should `Domain Model & Rules` be split into smaller, more focused modules?**
  _Cohesion score 0.04830917874396135 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05697278911564626 - nodes in this community are weakly interconnected._
- **Should `App TypeScript Config` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._