# Plan v12 — Comprehensive SpendWise Enhancement Suite (`web_based`)

## Versioning Reason (`rules-extended.md` E1)
Created `planv12.md` (preserving `plan.md`–`planv11.md`) to cover a multi-area enhancement package requested by the user (all suggested improvements except Voice-to-Text and Multi-Currency).

## Scope
1. **Security & Data Integrity**:
   - Untrack `.env` from Git index (`git rm --cached .env`) while keeping local `.env` intact.
   - Full JSON export/import covering all 11 user tables + RFC-4180 CSV escaping + complete Clear All Data (with account re-seeding).
   - Prevent duplicate `processRecurringTransactions()` execution (single entry point + in-flight lock).
   - Working Auto-Backup scheduler (`src/hooks/useAutoBackup.ts`).
2. **AI Chatbot Enhancements** (excluding Voice-to-Text):
   - Camera & gallery receipt photo scanning directly inside AI Chat composer (`AiAssistantView.tsx`), creating interactive Draft Cards.
   - Undo / Delete directly on saved chat cards using `savedRecordId`.
   - Verified automatic `syncQueue` capture via Dexie hooks (`src/db/sync.ts`).
3. **Performance & UI/UX Polish**:
   - Code splitting via `React.lazy` + `Suspense` and Vite `manualChunks`.
   - Responsive mobile layout fix for `CurrencyConverter.tsx`.
   - Privacy controls: 1-tap **Hide Balance** toggle + optional local **PIN Lock** (SHA-256 hashed, numeric keypad overlay, configurable in Settings).
4. **Next-Level Financial Features** (excluding Multi-Currency):
   - Dashboard **Upcoming Bills** alert card + 1-tap **Pay Now** action (auto-logs expense and marks bill paid for the month).
   - **Bulk Actions** in `RecordsView.tsx` (multi-select to change category, add tag, or delete).
   - **Split with Friends → Ledger** mode in `SplitTransaction.tsx` (auto-creates `receivable` entries in `db.ledger`).
   - **Export Report Summary as PNG Image** (`src/utils/reportImageExport.ts`) + polished print/PDF styling in `ReportsView.tsx`.

## Verification & Results
- `npm run build` (`tsc -b && vite build`): **PASS** — main entry chunk reduced from `978.67 kB` → `125.02 kB` (`35.51 kB` gzip) with zero chunk-size warnings via `React.lazy` + Rollup `manualChunks`.
- `npx eslint` on all 22 created/modified files: **PASS** (0 errors, 0 warnings).
- Live Mobile Browser Verification (`390×844`, Indonesian locale): **PASS (7/7 checks)**
  - Hide Balance toggle (`Rp ••••••` & blur), PIN Lock setup & 4-digit keypad unlock, Currency Converter 2-row layout, Split → Ledger (`Patungan → Piutang`), Bill Reminders + Dashboard `Bayar` (Pay Now), AI Chat Camera/Gallery upload buttons, Records Bulk Actions (`Pilih` / `Kategori` / `+ Tag` / `Hapus`), and Reports PNG summary download (`149 KB`).
  - Added mobile `@media (max-width: 480px)` header compactness polish after catching brand-title crowding when Eye + Lock + SyncBadge + Settings appear together at 390px.
- Git security: `.env` untracked via `git rm --cached .env` (kept locally, ignored by `.gitignore`).
- Pushed `web_based` to `origin/web_based` and deployed `dist/` (with `.nojekyll`) to `origin/gh-pages`.

