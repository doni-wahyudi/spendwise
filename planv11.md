# Plan v11 — In-App Update Notification & Refresh Action (`web_based`)

## Versioning Reason (`rules-extended.md` E1)
Created `planv11.md` (preserving `plan.md`–`planv10.md`) for adding an in-app new-version notification with a 1-tap Refresh action and automatic build versioning.

## Summary of Changes
- **Build Versioning (`vite.config.ts`, `src/vite-env.d.ts`)**: Generates a build ID (`GITHUB_SHA` prefix or ISO timestamp), exposes `__APP_BUILD_ID__`, emits `dist/version.json`, and stamps `__SW_CACHE_VERSION__` in `dist/sw.js` on every production build so deployments automatically trigger update detection.
- **Controlled Service Worker (`public/sw.js`)**:
  - Uses stamped `CACHE_NAME`.
  - Handles `{ type: 'SKIP_WAITING' }` messages from the app.
  - Auto-activates only on initial install or dev; subsequent updates wait cleanly so the user sees the in-app update banner and controls when to refresh.
  - Bypasses caching for `version.json`.
- **Update Detection Hook (`src/hooks/useAppUpdate.ts`)**: Dual detection via both Service Worker lifecycle (`waiting` / `updatefound`) and `version.json` (`cache: 'no-store'`) on mount, `visibilitychange`, `online`, and every 15 minutes. Exposes `applyUpdate()` (sends `SKIP_WAITING` and reloads, with cache-clear fallback), `dismissUpdate()`, and `checkForUpdates()`.
- **UI & i18n (`src/components/UpdateBanner.tsx`, `src/components/InstallApp.tsx`, `src/App.tsx`, `src/main.tsx`, `src/i18n/translations.ts`, `src/styles/unified.css`)**:
  - In-flow accessible notification banner directly beneath the sticky header (never blocks header controls, Settings, FAB, or bottom nav) with **Refresh / Muat Ulang** and dismiss buttons.
  - Added **Check for Updates / Refresh** row inside Settings → Appearance → Install App.
  - Registered SW with `updateViaCache: 'none'`.
  - Full Indonesian and English translations.

## Verification & Results
- `npm run build` (`tsc -b && vite build`): **PASS** (`dist/version.json` and stamped `dist/sw.js` verified).
- `npx eslint src/hooks/useAppUpdate.ts src/components/UpdateBanner.tsx src/components/InstallApp.tsx src/App.tsx src/main.tsx src/i18n/translations.ts vite.config.ts`: **PASS** (0 errors, 0 warnings).
- Live browser verification (`vite preview` at `390×844` with simulated newer `version.json`):
  - Verified automatic banner display, **Muat Ulang** button, dismiss (`×`), and Settings → Appearance → Instal Aplikasi row.
  - Caught and fixed initial fixed-position header overlap by moving `<UpdateBanner />` in-flow directly beneath the sticky `<header>`.

## Deployment
- Pushed `web_based` to `origin/web_based` and deployed `dist/` (with `.nojekyll`) to `origin/gh-pages`.
