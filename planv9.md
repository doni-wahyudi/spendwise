# Plan v9 - Unified 1:1 Visual Hierarchy, Typography, Motion, Interactions & Bilingual Context

## Objective & Design Read
- **Design Read**: Offline-first personal finance PWA (SpendWise) for bilingual (ID/EN) daily money trackers, in a calm, high-legibility editorial ledger style, dial **ENERGY 1 / RHYTHM 2 / MOTION 1**.
- **Reason for Versioning (E1)**: New application-wide UI/UX design system unification across all 5 primary screens, modals, charts, forms, and bilingual copy (separate from Plan v8's Supabase schema & Dexie hook sync fixes).
- **Compliance**: Audited against `precautios.md` v2, `rules-core.md` (R1-R7), `rules-extended.md` (E1, E5), `antislop` (during mode), `antislop-ui`, `antislop-human`, `antislop-layoutmobile`, `antislop-copywriting`, and `ui-ux-pro-design`. Zero changes made to Dexie schema, hooks, or Supabase sync logic.

## Design Decisions (R-31)
1. **Color Palette (R-01, R-25, R-29)**: Replaced default AI indigo-violet (`#6366f1`) gradients with warm ink/paper Light Mode (`#F5F6F8` / `#FFFFFF`) and deep charcoal-slate Dark Mode (`#0E1116` / `#161B22` / `#1F2630`), paired with one deliberate Cobalt brand accent (`#1D4ED8` light / `#2563EB` fill & `#60A5FA` text dark) that never collides with semantic financial status colors (Income green, Expense crimson, Warning amber). Every text/background pairing verified via `contrast-check.py` (>= 4.5:1 text, >= 3.0:1 interactive control borders).
2. **Typography (R-06)**: Replaced unloaded `Inter` default with `Plus Jakarta Sans` (non-blocking `display=swap` + system fallback), fluid `clamp()` headings (`h1` brand -> `h2.screen-title` on every view -> `h3` cards -> `h4` subsections, zero skipped levels), and `tabular-nums lining-nums` across all currency figures, percentages, and dates.
3. **Spacing, Radius & Elevation (R-10, R-11, R-12, R-13)**: Strict 4px/8px modular spacing scale (`--space-1`..`--space-8`), intentional radius hierarchy (`6px`/`8px`/`12px`/`16px`), flat bordered cards (`1px solid var(--border-subtle)`), shadows reserved strictly for floating chrome/modals, and removal of endless `pulseGlow` / `starPulse` animations.
4. **3-State Responsive Layout (R-03)**: Phone (`< 640px`, single-column stack + safe-area bottom nav + >=40-44px touch targets), Tablet (`640px-1023px`, 780px centered container + 2-column dashboard analytics grid), and Desktop (`>= 1024px`, 1120px container + integrated top `.desktop-nav` with `.bottom-nav` hidden).
5. **Motion & Accessibility (R-19, R-32, R-39)**: Calm `140ms`/`200ms` transitions (`cubic-bezier(0.2, 0, 0, 1)`), full `@media (prefers-reduced-motion: reduce)`, global pointer-cursor base layer, zero bare `outline: none`, high-contrast `:focus-visible` ring, skip link, shared `useEscapeKey` hook + `role="dialog" aria-modal="true"` on every modal, and native `<button>` or keyboard-operable controls replacing clickable `<div>`/`<span>` elements.
6. **Copywriting & Bilingual Context (R-02, R-04, R-08, R-15, R-16, R-26, R-27)**: Removed all em dashes (`—`), all `<Sparkles>` icons, all decorative UI emojis, all decorative button arrows, and generic `"Get Started"` CTA; fixed no-op Dashboard empty-state CTA in `TransactionList.tsx`; replaced hardcoded CSS `::before { content: 'Amount' }` with visible bilingual `<label>`s; updated all Chart.js charts to read theme-aware colors via `src/utils/chartTheme.ts`.

## Files Created & Modified
- **Created**:
  - `src/styles/unified.css`
  - `src/hooks/useEscapeKey.ts`
  - `src/utils/chartTheme.ts`
  - `planv9.md`
- **Modified**:
  - `index.html`, `public/manifest.json`, `src/main.tsx`, `src/index.css`, `src/i18n/translations.ts`, `src/App.tsx`
  - `src/components/Onboarding.tsx`, `src/components/DateFilter.tsx`, `src/components/TransactionForm.tsx`, `src/components/TransactionList.tsx`, `src/components/SyncStatusBadge.tsx`, `src/components/Toast.tsx`, `src/components/SearchFilter.tsx`, `src/components/RecordsView.tsx`
  - `src/components/AccountsView.tsx`, `src/components/ReportsView.tsx`, `src/components/LedgerView.tsx`, `src/components/SettingsView.tsx`
  - `src/components/SpendingInsights.tsx`, `src/components/ExpensePieChart.tsx`, `src/components/SummaryChart.tsx`, `src/components/CategoryComparison.tsx`, `src/components/TagComparison.tsx`, `src/components/HeatMapCalendar.tsx`, `src/components/BudgetForecast.tsx`, `src/components/BudgetProgress.tsx`, `src/components/TrendChart.tsx`, `src/components/CategorySpendingTable.tsx`
  - `src/components/LanguageToggle.tsx`, `src/components/HapticToggle.tsx`, `src/components/TagInput.tsx`, `src/components/NoteAutocomplete.tsx`, `src/components/QuickTemplates.tsx`, `src/components/BillReminders.tsx`, `src/components/SavingsGoals.tsx`, `src/components/Reports.tsx`, `src/components/DataImport.tsx`
  - `plan.md`

## Verification
- `contrast-check.py`: All Dark & Light text/background pairings >= 5.0:1 PASS; interactive control borders >= 3.63:1 PASS.
- `npx tsc --noEmit`: 0 errors.
- `npm run build`: Built cleanly (`dist/index.html`, CSS/JS bundles).
- Static antislop scan: 0 em dashes, 0 `<Sparkles>`, 0 bare `outline: none`, 0 endless pulse animations, `@media (prefers-reduced-motion: reduce)` present.
- Live browser click-through (R-35): Pending user approval of Chrome's `"Allow remote debugging?"` dialog (`http://localhost:5173/` dev server is running and ready).
