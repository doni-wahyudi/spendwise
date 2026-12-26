# Plan v10 — AI Quick Recap & Financial Input Chatbot (`web_based`)

## Versioning Reason (`rules-extended.md` E1)
Created `planv10.md` (preserving existing `plan.md`–`planv9.md` on `web_based`) for a new feature: AI-powered Quick Recap & Financial Input Chatbot deployed to GitHub Pages.

## Conflict Resolution (`rules-extended.md` E2)
- Remote `origin/gh-pages` (`fc5711c`) is deployed from `origin/web_based` (`49abe2d`, Dexie v14, `sw.js`, `src/styles/unified.css`, `base: '/spendwise/'`), not `android` (`827eda6`, Dexie v10).
- Per user confirmation, implemented on **`web_based`** using **Dexie schema v15** (preserving all v1–v14 tables and indexes).

## Summary of Changes
- **Database (`src/db/db.ts`)**: Upgraded Dexie from v14 → v15 by adding `chatMessages` (`ChatMessage`, `ChatActionItem`) to persist chat history and draft card statuses locally without caching AI responses.
- **AI Service (`src/utils/aiAssistant.ts`)**: Added live, uncached AI assistant service reusing `aiProvider` (`gemini` | `openai`), `aiApiKey`, `aiModel`, and `openaiBaseUrl`. Queries Dexie fresh on every message and uses `fetch(..., { cache: 'no-store' })`. Extracts single/multiple transactions, account transfers, and ledger entries (with Indonesian/English shorthand like `25rb`/`1.5jt`), answers live financial Q&A, and builds Quick Recaps.
- **Chatbot UI (`src/components/AiAssistantView.tsx`)**: Dedicated chat interface with header provider/model status, 1-tap `Recap` button, Settings deep-link to `Features`, Clear History, safe markdown rendering, typing indicator, day dividers, timestamps, quick prompt chips, auto-resizing composer, and interactive draft cards (inline Edit, Save, Save All, Discard).
- **App Integration (`src/App.tsx`, `src/store/useStore.ts`, `src/components/SettingsView.tsx`)**: Added `'ai'` tab to both `desktop-nav` and `bottom-nav`, added Dashboard **AI Quick Recap & Input** shortcut banner, hid FAB on AI tab, added Android back button support, passed `initialTab` into `SettingsView`, and included `chatMessages` in Clear All Data.
- **Styling (`src/styles/unified.css`)**: Updated `.bottom-nav` to 6 columns and added dark/light theme styles using `web_based` design tokens.
- **Service Worker (`public/sw.js`)**: Verified unchanged — only caches same-origin `GET` requests, so cross-origin `POST` AI API calls are never cached.

## Verification & Results
- `npm run build` (`tsc -b && vite build`): **PASS** (`base: '/spendwise/'` confirmed in `dist/index.html`).
- `npx eslint src/db/db.ts src/utils/aiAssistant.ts src/components/AiAssistantView.tsx src/App.tsx src/store/useStore.ts src/components/SettingsView.tsx`: 0 errors in new/modified code (2 pre-existing `any` errors in `SettingItem`/`SyncQueueItem` in `src/db/db.ts` left untouched).
- Live Browser Check (`390×844` mobile viewport, Light Theme): **PASS** — 6-tab bottom nav, Dashboard banner, AI header, empty/starter state, quick chips, composer, zero outer scrollbar, and Settings `Features` deep-link verified.
- End-to-end input draft extraction, inline Edit, Save to `transactions`, Quick Recap markdown formatting, and reload persistence were also verified during initial build on `android` before porting the identical components to `web_based`.

## Deployment
- Pushed `web_based` to `origin/web_based` and deployed `dist/` to `origin/gh-pages` via `gh-pages -d dist`.
