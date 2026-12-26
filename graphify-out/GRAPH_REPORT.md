# Graph Report - Champ Hospital  (2026-12-26)

## Corpus Check
- 134 files · ~78,009 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: (none) 9, .css 2, .example 1)

## Summary
- 649 nodes · 1389 edges · 52 communities (21 shown, 31 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 169 edges (avg confidence: 0.97)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a78cb3ff`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- reset-owner-password.ts
- Billing Feature
- Pharmacy Core Feature
- AppShell.tsx
- Domain Model & Rules
- StaffPage.tsx
- package.json
- App TypeScript Config
- Node TypeScript Config
- verify-stage2c-api.mjs
- supabase.ts
- graph-traverse.py
- @supabase/supabase-js
- list-auth-users.mjs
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
- dotenv
- set-test-passwords.mjs
- Stage 4 stock/drug pricing fix — findings & plan
- fix-admission-services.mjs
- debug-visits.mjs
- seed.ts
- check-todays-visits.mjs
- App.tsx

## God Nodes (most connected - your core abstractions)
1. `Button()` - 36 edges
2. `react` - 33 edges
3. `App()` - 27 edges
4. `LoadingSpinner()` - 26 edges
5. `Input()` - 26 edges
6. `EmptyState()` - 23 edges
7. `What already exists that this change extends` - 23 edges
8. `supabase` - 23 edges
9. `Table()` - 22 edges
10. `@supabase/supabase-js` - 22 edges

## Surprising Connections (you probably didn't know these)
- `Invoice chain end-to-end (break points marked)` --references--> `formatNaira()`  [INFERRED]
  CLAUDE_STOCK_FIX_PLAN.md → src/lib/formatters.ts
- `What already exists that this change extends` --references--> `HospitalSettings`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/types.ts
- `Tasks (build order)` --references--> `AdmissionCharge`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/useAdmissionBilling.ts
- `Tasks (build order)` --references--> `AdmissionRateChange`  [INFERRED]
  docs/plans/stage-2c-admission-billing.md → src/features/billing/useAdmissionBilling.ts
- `DONE MEANS` --references--> `Visit`  [INFERRED]
  docs/plans/stage-2b-visit-and-patient-record.md → src/features/visits/types.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **** — feature:pharmacy-stock, role:owner, function:reverse_payment, table:invoices, table:payments, src_features_billing_usebillingactions [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, function:dispense_item, table:stock_batches, table:dispensations, src_features_pharmacy_usepharmacy, screen:dispense-page [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, role:owner, function:receive_stock, table:stock_batches, src_features_pharmacy_usepharmacy, screen:receive-stock [INFERRED 1.00]
- **** — file:index.html, tech:react-19, tech:typescript, tech:vite, tech:supabase, tech:tailwind-v4, tech:tanstack-query, tech:zod, tech:oxlint [INFERRED 1.00]
- **** — migration:0012_add_pharmacist_role, migration:0013_pharmacy_stock, migration:0014_pharmacy_functions, table:user_role, table:stock_batches, table:stock_movements, table:dispensations, function:receive_stock, function:dispense_item, function:adjust_stock [INFERRED 1.00]

## Communities (52 total, 31 thin omitted)

### Community 0 - "reset-owner-password.ts"
Cohesion: 0.20
Nodes (7): admin, anon, anonKey, newPassword, ownerUsername, serviceRoleKey, supabaseUrl

### Community 1 - "Billing Feature"
Cohesion: 0.10
Nodes (41): Places that reference a drug price column, Assumptions and risks, DONE MEANS, Stage 2C — Admission Billing, Status block, What already exists that this change extends, InvoicePage(), ReceiptPage() (+33 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.07
Nodes (41): Tasks (build order), StockListPage(), AdjustStockInput, adjustStockSchema, Dispensation, dispensationSchema, PHARMACY_QUEUE_TABS, PharmacyQueueItem (+33 more)

### Community 3 - "AppShell.tsx"
Cohesion: 0.26
Nodes (4): AppShell(), ICONS, NavItem(), NavItemProps

### Community 4 - "Domain Model & Rules"
Cohesion: 0.05
Nodes (4): Assumptions and risks, DONE MEANS, Stage 4 — Pharmacy and Stock, Status block

### Community 5 - "StaffPage.tsx"
Cohesion: 0.14
Nodes (16): allAddFieldsValid(), allResetRulesMet(), PasswordRulesChecklist(), StaffPage(), checkPasswordRules(), generateSecurePassword(), PASSWORD_RULES, PasswordRule (+8 more)

### Community 6 - "package.json"
Cohesion: 0.05
Nodes (49): dependencies, date-fns@^4.4.0, dotenv@^18.0.9, lucide-react@^1.70.0, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.5, @supabase/supabase-js@^2.119.0 (+41 more)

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
Nodes (41): Assumptions and risks, DONE MEANS, Scope, Stage 2B — Visit Workflow, Admission and Full Patient Record, Status block, Tasks (build order), What already exists (extended by this stage), Tasks (build order) (+33 more)

### Community 12 - "graph-traverse.py"
Cohesion: 0.21
Nodes (8): cmd_edges(), cmd_explain(), cmd_path(), cmd_query(), describe(), edges_for(), find_nodes(), norm()

### Community 13 - "@supabase/supabase-js"
Cohesion: 0.29
Nodes (3): @supabase/supabase-js, supabase, supabase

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

### Community 44 - "dotenv"
Cohesion: 0.20
Nodes (4): dotenv, supabase, supabase, supabase

### Community 46 - "Stage 4 stock/drug pricing fix — findings & plan"
Cohesion: 0.18
Nodes (10): Bug 2 — drugs missing from invoice / price not calculated, Canonical drug price column, Files to change, Invoice chain end-to-end (break points marked), Root cause (both bugs share it), SQL (run in Supabase SQL Editor, in order), Stage 4 stock/drug pricing fix — findings & plan, TypeScript (frontend) (+2 more)

### Community 52 - "App.tsx"
Cohesion: 0.08
Nodes (53): react, App(), queryClient, SessionProvider(), Badge(), BadgeProps, Button(), ButtonProps (+45 more)

## Knowledge Gaps
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `@supabase/supabase-js` to `reset-owner-password.ts`, `seed-stage2.cjs`, `package.json`, `check-tables.cjs`, `debug-profiles.cjs`, `test-frontend-fetch.mjs`, `verify-stage2c-api.mjs`, `seed-local.cjs`, `dotenv`, `set-test-passwords.mjs`, `list-auth-users.mjs`, `fix-admission-services.mjs`, `debug-visits.mjs`, `supabase.ts`, `check-todays-visits.mjs`, `seed-stage4.cjs`, `seed.ts`?**
  _High betweenness centrality (0.310) - this node is a cross-community bridge._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.09725490196078432 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App.tsx` to `Billing Feature`, `Pharmacy Core Feature`, `AppShell.tsx`, `StaffPage.tsx`, `package.json`, `supabase.ts`?**
  _High betweenness centrality (0.075) - this node is a cross-community bridge._
- **Should `Pharmacy Core Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.07184325108853411 - nodes in this community are weakly interconnected._
- **Should `Domain Model & Rules` be split into smaller, more focused modules?**
  _Cohesion score 0.04830917874396135 - nodes in this community are weakly interconnected._
- **Should `StaffPage.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.14130434782608695 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05411764705882353 - nodes in this community are weakly interconnected._