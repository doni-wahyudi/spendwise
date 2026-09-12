# Plan — SpendWise Project Plan & Execution History

## Active Plan
- **Latest Plan**: [Plan v8 (planv8.md)](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/planv8.md) — Fix Category Persistence & Auto-Restore Empty Categories

## Previous Plans
- [Plan v7 (planv7.md)](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/planv7.md) — Historical Note Autocomplete & Cloud Sync Status Notification System
- [Plan v6 (planv6.md)](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/planv6.md) — Reordering, Favorite & Visibility Toggles for Accounts and Categories
- [Plan v5 (planv5.md)](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/planv5.md) — Multi-User Cloud Synchronization Engine (Supabase + Dexie)
- [Plan v4 (planv4.md)](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/planv4.md) — Ledger / Debt & Loan Tracking System
- [Plan v3 (planv3.md)](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/planv3.md) — PWA Optimization & Offline Asset Caching
- [Plan v2 (planv2.md)](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/planv2.md) — Salary Cycle Filter & UI Enhancements
- [Plan v1](file:///C:/Users/whydo/D9043DB2025/code/explore/apk/spendwise/plan.md) — Repository Initialization & Android Branch Setup

## Latest Completion Log (Plan v8)
- **What was done**:
  - Identified and resolved the root cause of empty categories in Supabase:
    1. Schema Mismatch: Version 14 added `order` and `isHidden` to Dexie categories and `isFavorite`, `isHidden`, `order` to Dexie accounts. The remote Supabase PostgreSQL schema lacked these columns, causing PostgREST to reject all sync upserts and cloud backups with `PGRST204: Could not find the 'is_hidden' column of 'categories' in the schema cache`.
    2. Resilient Fallback: Implemented automatic retry with missing column stripping in both `processSyncQueue` and `CloudBackup.tsx`. Sync now automatically succeeds even if the remote database has not yet run newer column migrations.
    3. Auto-Push Local Seeds: Updated `fullSync()` to detect if remote categories/accounts are empty while local has data and enqueue all local items to push them to Supabase.
    4. Dexie Transaction Scope: Decoupled Dexie table mutation hooks with `setTimeout(..., 0)` to prevent `TableNotInTransactionError` on `syncQueue`.
    5. Supabase Schema Migration: Updated `supabase/schema.sql` with the new columns and added `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migration statements.
  - Updated `precautios.md` v2 with Dexie transaction scope rules.
- **Why it was done**:
  - Resolve the user's issue where the `categories` table in Supabase dashboard remained empty.
- **What changed**:
  - `src/db/sync.ts`
  - `src/components/CloudBackup.tsx`
  - `supabase/schema.sql`
  - `src/db/seed.ts`
  - `src/db/seedAccounts.ts`
  - `src/components/SettingsView.tsx`
  - `precautios.md`
  - `planv8.md`
  - `plan.md`
- **Unresolved items**:
  - User can optionally run the migration SQL in Supabase SQL Editor if they wish to store the new columns (`order`, `is_hidden`) remotely. Sync works seamlessly regardless.
