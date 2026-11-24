# Graph Report - Champ Hospital  (2026-11-17)

## Corpus Check
- Corpus is ~44,992 words - fits in a single context window. You may not need a graph.

## Summary
- 445 nodes · 1023 edges · 38 communities (14 shown, 24 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 84 edges (avg confidence: 0.98)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- UI Components & Pages
- Billing Feature
- Pharmacy Core Feature
- App Shell & Layout
- Seed & Supabase Scripts
- Dev Dependencies
- App TypeScript Config
- Node TypeScript Config
- Runtime Dependencies
- Visit Queue Feature
- Vite Build Config
- Supabase & Env Config
- Lint Configuration
- NPM Scripts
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
9. `supabase` - 21 edges
10. `@tanstack/react-query` - 19 edges

## Surprising Connections (you probably didn't know these)
- `NotFoundPage()` --calls--> `EmptyState()`  [EXTRACTED]
  src/features/common/NotFoundPage.tsx → src/components/ui/Feedback.tsx
- `App()` --calls--> `HospitalSettingsPage()`  [EXTRACTED]
  src/App.tsx → src/features/billing/HospitalSettingsPage.tsx
- `App()` --calls--> `InvoicePage()`  [EXTRACTED]
  src/App.tsx → src/features/billing/InvoicePage.tsx
- `App()` --calls--> `InvoicesList()`  [EXTRACTED]
  src/App.tsx → src/features/billing/InvoicesList.tsx
- `App()` --calls--> `ReceiptPage()`  [EXTRACTED]
  src/App.tsx → src/features/billing/ReceiptPage.tsx

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **** — feature:pharmacy-stock, role:pharmacist, function:dispense_item, table:stock_batches, table:dispensations, src_features_pharmacy_usepharmacy, screen:dispense-page [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:pharmacist, role:owner, function:receive_stock, table:stock_batches, src_features_pharmacy_usepharmacy, screen:receive-stock [INFERRED 1.00]
- **** — feature:pharmacy-stock, role:owner, function:reverse_payment, table:invoices, table:payments, src_features_billing_usebillingactions [INFERRED 1.00]
- **** — migration:0012_add_pharmacist_role, migration:0013_pharmacy_stock, migration:0014_pharmacy_functions, table:user_role, table:stock_batches, table:stock_movements, table:dispensations, function:receive_stock, function:dispense_item, function:adjust_stock [INFERRED 1.00]
- **** — file:index.html, tech:react-19, tech:typescript, tech:vite, tech:supabase, tech:tailwind-v4, tech:tanstack-query, tech:zod, tech:oxlint [INFERRED 1.00]

## Communities (38 total, 24 thin omitted)

### Community 0 - "UI Components & Pages"
Cohesion: 0.14
Nodes (36): Badge(), BadgeProps, Button(), Dialog(), DialogProps, EmptyState(), LoadingSpinner(), Skeleton() (+28 more)

### Community 1 - "Billing Feature"
Cohesion: 0.09
Nodes (41): HospitalSettingsPage(), InvoicePage(), InvoicesList(), navigateToInvoice(), StatusFilterValue, ReceiptPage(), EmptyStateInline(), ServicesPage() (+33 more)

### Community 2 - "Pharmacy Core Feature"
Cohesion: 0.07
Nodes (33): @tanstack/react-query, Drug, drugSchema, PrescriptionItem, prescriptionItemSchema, AdjustStockInput, adjustStockSchema, Dispensation (+25 more)

### Community 3 - "App Shell & Layout"
Cohesion: 0.08
Nodes (27): react, App(), queryClient, SessionContext, SessionContextType, SessionProvider(), AppShell(), NavItem() (+19 more)

### Community 5 - "Seed & Supabase Scripts"
Cohesion: 0.07
Nodes (19): { createClient }, supabase, { createClient }, supabase, @supabase/supabase-js@^2.119.0, @supabase/supabase-js, { createClient }, supabase (+11 more)

### Community 6 - "Dev Dependencies"
Cohesion: 0.13
Nodes (21): devDependencies, autoprefixer@^10.6.2, oxlint@^1.90.0, postcss@^8.5.32, tailwindcss@^4.3.5, @types/node@^24.19.2, @types/react@^19.3.0, @types/react-dom@^19.3.0 (+13 more)

### Community 7 - "App TypeScript Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 8 - "Node TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 9 - "Runtime Dependencies"
Cohesion: 0.15
Nodes (13): dependencies, date-fns@^4.4.0, dotenv@^18.0.9, lucide-react@^1.70.0, react@^19.3.1, react-dom@^19.3.1, react-router-dom@^7.18.5, @tanstack/react-query@^5.107.1 (+5 more)

### Community 10 - "Visit Queue Feature"
Cohesion: 0.27
Nodes (6): QueuePage(), Visit, VisitStatus, visitStatusEnum, VisitWithPatient, useVisitQueue()

### Community 12 - "Vite Build Config"
Cohesion: 0.22
Nodes (8): vite-plugin-pwa@^2.0.0, @tailwindcss/vite@^4.3.5, vite@^8.3.6, @vitejs/plugin-react@^6.1.2, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react

### Community 14 - "Supabase & Env Config"
Cohesion: 0.32
Nodes (6): zod@^4.6.7, zod, _env, env, envSchema, Profile

### Community 15 - "Lint Configuration"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 18 - "NPM Scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, preview

## Knowledge Gaps
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `Seed & Supabase Scripts` to `Dev Dependencies`, `Supabase & Env Config`?**
  _High betweenness centrality (0.130) - this node is a cross-community bridge._
- **Should `UI Components & Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.13737373737373737 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App Shell & Layout` to `UI Components & Pages`, `Billing Feature`, `Pharmacy Core Feature`, `Dev Dependencies`, `Runtime Dependencies`, `Visit Queue Feature`?**
  _High betweenness centrality (0.094) - this node is a cross-community bridge._
- **Should `Billing Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.09023569023569024 - nodes in this community are weakly interconnected._
- **Why does `@tanstack/react-query` connect `Pharmacy Core Feature` to `UI Components & Pages`, `Billing Feature`, `App Shell & Layout`, `Dev Dependencies`, `Runtime Dependencies`, `Visit Queue Feature`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `Pharmacy Core Feature` be split into smaller, more focused modules?**
  _Cohesion score 0.06531204644412192 - nodes in this community are weakly interconnected._
- **Should `App Shell & Layout` be split into smaller, more focused modules?**
  _Cohesion score 0.07822410147991543 - nodes in this community are weakly interconnected._