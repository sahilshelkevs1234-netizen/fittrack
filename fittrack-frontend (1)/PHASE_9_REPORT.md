# FitTrack — Phase 9 Report: Remove Remaining Demo Data

**Date:** 2026-12-29
**Scope:** Audit and safely remove obsolete demo/localStorage state dependencies across the frontend (Phase 9 only)

## 1. Remaining Demo / Local Dependencies Discovered
- `Account.jsx`: `AuthPage` called `makeDemo()` and `setData()`; `Onboarding`, `GoalSelection`, and `Profile` seeded defaults from `useFitTrack()` (`fittrack-demo-v1` `'Sahil Shelke'` mock data) and called `saveProfile()`; `Landing` still had `"Explore demo"` linking to `/dashboard`.
- `components.jsx`: `Topbar` read `useFitTrack()` to include fake demo foods/workouts in search and fell back to `data.profile.name`.
- `Trackers.jsx`: Unused `UndoNotice` helper and unused imports (`useFitTrack`, `makeId`, `removeEntry`, `restoreEntry`).
- `Dashboard.jsx`: Weekly Progress card showed an unconnected placeholder note instead of calling `progressApi`.
- `main.jsx`, `store.jsx`, `fitTrackContext.js`: Entire localStorage demo store (`fittrack-demo-v1`) was only kept alive by the references above.

## 2. Files Inspected
- Targeted search across `fittrack-frontend (1)/src/*` and `tests/*` for `useFitTrack`, `StoreProvider`, `makeDemo`, `fittrack-demo`, `UndoNotice`, `removeEntry`, `restoreEntry`, `weekData`, `demoTarget`, `sumCalories`, `makeId`, `Explore demo`, and `fitTrackContext`/`store`.
- No backend files were inspected or modified.

## 3. Files Modified / Deleted
- **Modified:** `fittrack-frontend (1)/src/Account.jsx` — removed `useFitTrack`, `makeDemo`, `saveProfile`; replaced defaults with blank `DEFAULT_PROFILE_FORM`; updated `"Explore demo"` on `Landing` to `"Login"` (`/login`).
- **Modified:** `fittrack-frontend (1)/src/components.jsx` — removed `useFitTrack` from `Topbar`; search now filters `navItems` only; displays `auth?.user?.name || 'Account'`.
- **Modified:** `fittrack-frontend (1)/src/Trackers.jsx` — removed dead `UndoNotice` and unused demo imports.
- **Modified:** `fittrack-frontend (1)/src/Dashboard.jsx` — connected Weekly Progress card to real `progressApi.getProgress({ startDate, endDate })` + `buildProgressView` + existing `LineChart`.
- **Modified:** `fittrack-frontend (1)/src/data.js` — extended `daysAgo(n, baseDate)` to accept an optional `YYYY-MM-DD` base date.
- **Modified:** `fittrack-frontend (1)/src/main.jsx` — removed `<StoreProvider>`.
- **Deleted:** `fittrack-frontend (1)/src/store.jsx`
- **Deleted:** `fittrack-frontend (1)/src/fitTrackContext.js`

## 4. Dependencies Safely Removed
- `store.jsx` (`fittrack-demo-v1` localStorage persistence)
- `fitTrackContext.js` (`Store` / `useFitTrack`)
- Dead `UndoNotice` helper and demo food/workout entries in `Topbar` search
- Targeted grep confirmed **0 remaining demo/store references** across `Account.jsx`, `App.jsx`, `components.jsx`, `Dashboard.jsx`, `main.jsx`, and `Trackers.jsx`.

## 5. Legitimate Local State That Remains (and Why)
- `src/auth.jsx`: React state for authenticated `user`/`loading` + in-memory `useRef` CSRF token (never persisted to `localStorage`).
- `src/data.js`: Retains pure shared helpers (`meals`, `goals`, `activityFactors`, `localDate`, `daysAgo`, `displayDate`, `formatNumber`) used across the app, plus legacy helpers (`makeDemo`, `migrateData`, `estimateBmr`, `calorieTarget`, `weekData`, `sumCalories`, `makeId`, `removeEntry`, `restoreEntry`) still exercised by `tests/data.test.js` (zero UI files import the demo helpers).
- UI-local React state (`useState`) for forms, date pickers, search terms, mobile drawer, popovers, loading/error/notice states.

## 6. Tests Executed & Actual Results
- **Targeted reference check (`Select-String`):** **0** remaining demo/store references in all UI files.
- **Frontend unit tests (`npm test` / `node --test`) — 27/27 passed** (`304.7224ms`).
- **Production build (`npm run build` / `vite build`) — Succeeded** (`1610 modules transformed`, `6.69s`, bundle size reduced from `345.75 kB` to `342.01 kB`).
- **Live browser E2E click-through:** Not executed in this turn.

## 7. Remaining Backend Limitations
- `PUT /api/profile` does not accept `name` or `email` (shown read-only on `Profile`).
- No dedicated weight-entry endpoint exists (weight history is read from `GET /api/progress`).
- No backend files were modified. Phase 10 has not been started.
