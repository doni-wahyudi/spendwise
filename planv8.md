# Plan v8 — Fix Category Persistence, Cloud Sync & Supabase Schema Alignment

## Problem Statement
1. **Local Category Empty & Addition Failure**: Users experienced empty categories in local IndexedDB and failed category additions.
2. **Remote Supabase `categories` Table Empty**: Users inspecting the Supabase Dashboard (`spendwise / main PRODUCTION / categories`) found 0 rows even after running the app or trying to backup/sync.

## Root Cause Analysis
1. **Dexie Hook Transaction Scope Conflict**:
   - In `src/db/sync.ts`, Dexie's table mutation hooks (`creating`, `updating`, `deleting`) triggered `addToSyncQueue` synchronously inside `this.onsuccess`.
   - Dexie's `this.onsuccess` runs in the transaction scope of the originating table (e.g., `['categories']`).
   - Accessing `db.syncQueue` within that single-store transaction threw `TableNotInTransactionError`, aborting `bulkAdd` on initial seeding and `db.categories.add(...)` on category creation.
2. **Supabase Schema Mismatch (`PGRST204`)**:
   - Version 14 added `order` and `isHidden` to Dexie categories, and `order`, `isFavorite`, `isHidden` to Dexie accounts.
   - The remote Supabase PostgreSQL schema (`categories` and `accounts` tables) did not have `order`, `is_hidden`, or `is_favorite` columns.
   - When PostgREST received payloads containing these columns, it rejected every request with `PGRST204: Could not find the 'is_hidden' column of 'categories' in the schema cache` and `PGRST204: Could not find the 'is_favorite' column of 'accounts' in the schema cache`.
   - Consequently, both live background sync (`processSyncQueue`) and manual cloud backup (`CloudBackup.tsx`) failed, leaving the Supabase `categories` and `accounts` tables completely empty.

## Implementation Details
1. **Decoupled Dexie Hook Scope ([`src/db/sync.ts`](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/src/db/sync.ts))**:
   - Wrapped `addToSyncQueue` calls inside `setTimeout(..., 0)` to guarantee safe execution outside active transaction boundaries.
   - Sanitized and normalized `entityId` in `addToSyncQueue`.
2. **Resilient Schema Fallback in Cloud Sync ([`src/db/sync.ts`](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/src/db/sync.ts) & [`src/components/CloudBackup.tsx`](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/src/components/CloudBackup.tsx))**:
   - Implemented an automatic retry loop that intercepts `PGRST204` errors, parses the missing column from `error.message`, strips the column from the payload, and retries the upsert/insert.
   - Allows successful synchronization even if the user hasn't executed new database migrations in Supabase.
   - In `fullSync()`, if remote `categories` or `accounts` count is 0 while local has records, automatically enqueues all local items to push them to the cloud.
3. **Seeding & UI Auto-Recovery ([`src/db/seed.ts`](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/src/db/seed.ts) & [`src/components/SettingsView.tsx`](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/src/components/SettingsView.tsx))**:
   - Added explicit `order` and `isHidden: false` to default seeds.
   - Added auto-recovery `useEffect` in `SettingsView.tsx` to automatically call `seedDatabase()` if categories are empty.
   - Added an empty state fallback banner with a one-tap "Pulihkan Kategori Bawaan" button.
4. **Supabase Schema Migration ([`supabase/schema.sql`](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/supabase/schema.sql))**:
   - Added `order` and `is_hidden` to `categories` table definition.
   - Added `is_favorite`, `is_hidden`, and `order` to `accounts` table definition.
   - Added idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migration scripts for existing databases.

## Verification
- Confirmed `PGRST204` error reproduction and fix via test execution.
- Verified TypeScript compilation: `npx tsc --noEmit` (0 errors).
- Verified production build: `npm run build` (0 errors).
- End-to-end browser subagent tested: categories auto-restored and new category successfully added.
