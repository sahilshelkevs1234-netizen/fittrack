# FitTrack — Phase 3 Report: Profile & Goals API Integration

**Date:** 2026-12-29
**Scope:** Frontend Profile, Onboarding, and Goals integration connected to existing backend APIs (Phase 3 only)

## 1. Files Inspected
**Backend (read-only, untouched):**
- `fittrack-backend/src/routes/profileRoutes.js`
- `fittrack-backend/src/controllers/profileController.js`
- `fittrack-backend/src/services/profileService.js`
- `fittrack-backend/src/validators/profileValidators.js`
- `fittrack-backend/src/routes/goalRoutes.js`
- `fittrack-backend/src/controllers/goalController.js`
- `fittrack-backend/src/services/goalService.js`
- `fittrack-backend/src/validators/goalValidators.js`

**Frontend:**
- `fittrack-frontend (1)/src/data.js`
- Previously inspected in Phase 2: `src/api.js`, `src/auth.jsx`, `src/authContext.js`, `src/App.jsx`, `src/Account.jsx`

No backend files were created, modified, deleted, or formatted.

## 2. Files Created or Modified
- **Created:** `fittrack-frontend (1)/src/profileGoalsApi.js` — `createProfileGoalsService`, `profileGoalsApi`, activity/goal enum mappers, and `csrfHeaders` helper
- **Modified:** `fittrack-frontend (1)/src/auth.jsx` — added reusable `withCsrf(fn)` helper (fetches/refreshes in-memory CSRF token, retries once on `403`, clears session on `401`) and reused it in `logout()`
- **Modified:** `fittrack-frontend (1)/src/Account.jsx` — connected `Onboarding`, `GoalSelection`, and `Profile` components to real Profile and Goals APIs with loading, empty, validation, error, and refresh states
- **Created:** `fittrack-frontend (1)/tests/profileGoals.test.js` — focused unit tests for enum mapping and Profile/Goals API client methods

Unchanged: `Dashboard.jsx`, `Trackers.jsx`, `store.jsx`, `fitTrackContext.js`, routing, dependencies, and all backend files.

## 3. Actual Backend Endpoints Used
- **Profile** (cookie auth; `PUT` requires `X-CSRF-Token`):
  - `GET /api/profile` → `200` `{ data: { profile: null | { id, age, gender, height, weight, activity_level, created_at, updated_at } } }`
  - `PUT /api/profile` → body `{ age, gender, height, weight, activity_level }`, returns `201` (created) or `200` (updated) `{ data: { profile } }`
  - Activity enum: `sedentary`, `lightly_active`, `moderately_active`, `very_active`
- **Goals** (cookie auth; mutations require `X-CSRF-Token`):
  - `GET /api/goals` → `200` `{ data: { goals: [{ id, goal_type, target_weight, start_date, is_active, created_at, updated_at }] } }`
  - `POST /api/goals` → body `{ goal_type, target_weight, start_date }`, returns `201` `{ data: { goal } }` (automatically sets new goal active)
  - `PUT /api/goals/:id` → body `{ goal_type, target_weight, start_date }`, returns `200` `{ data: { goal } }`
  - `PATCH /api/goals/:id/activate` → body `{ is_active: boolean }`, returns `200` `{ data: { goal } }`
  - `DELETE /api/goals/:id` → `200` `{ data: null }`
  - Goal enum: `weight_loss`, `weight_maintenance`, `weight_gain`

## 4. Features Implemented
- **Onboarding (`/onboarding`):** Fetches existing profile on mount; validates and saves body/activity fields via `PUT /api/profile` (with CSRF); syncs updated values into local `Store` for calorie calculation compatibility; proceeds to `/goals`.
- **Goals (`/goals`):** Fetches existing goals on mount; handles empty, loading, validation, and error states; supports creating goals (`POST /api/goals`), editing goals (`PUT /api/goals/:id`), activating goals (`PATCH /api/goals/:id/activate`), and deleting goals (`DELETE /api/goals/:id`) with optional `target_weight` and `start_date`; refreshes list from backend after every mutation and syncs active goal label into `Store`.
- **Profile (`/profile`):** Fetches both `GET /api/profile` and `GET /api/goals` on mount; displays `user.name` and `user.email` read-only (since backend `PUT /api/profile` does not accept `name` or `email`); allows editing and saving `age`, `gender`, `height`, `weight`, `activity_level`, and active `goal` (creating/updating via `/api/goals` when changed); re-fetches from backend after save.
- **Security:** Uses in-memory CSRF token via `withCsrf`; no credentials or tokens stored in `localStorage`. `401` responses trigger `clearSession()`, redirecting to `/login`.

## 5. Test Cases & Actual Results
- **Frontend unit tests (`npm test` / `node --test`) — 17/17 passed** (`208.7035ms`):
  - `tests/api.test.js` (4/4), `tests/auth.test.js` (5/5), `tests/data.test.js` (5/5), `tests/profileGoals.test.js` (3/3)
- **Frontend production build (`npm run build` / `vite build`) — Succeeded** (`1607 modules transformed`, built in `8.04s`).
- **Live backend & MySQL integration tests (`verify_phase3.mjs`, dedicated test user `phase3.verify.1798522765100@example.com`, backend spawned temporarily and stopped afterward) — 13/13 PASS:**
  - `OPTIONS /api/profile` CORS preflight → `204`, `ACAO="http://localhost:5173"` — **PASS** (trailing-slash issue resolved)
  - Unauthenticated `GET /api/profile` & `GET /api/goals` → `401` — **PASS**
  - Initial `GET /api/profile` (empty) → `200`, `profile=null` — **PASS**
  - `PUT /api/profile` validation error → `400`, `errorCount=3` — **PASS**
  - `PUT /api/profile` without CSRF → `403` — **PASS**
  - `PUT /api/profile` create → `201`, `weight=75.5` — **PASS**
  - `PUT /api/profile` update + `GET` persistence → `200`, `age=29`, `weight=74.2`, `activity=very_active` — **PASS**
  - Initial `GET /api/goals` (empty) → `200`, `count=0` — **PASS**
  - `POST /api/goals` validation error → `400`, `errorCount=3` — **PASS**
  - `POST /api/goals` create #1 → `201`, `id=1`, `active=true` — **PASS**
  - `PUT /api/goals/:id` update + `GET` persistence → `200`, `type=weight_maintenance`, `target=72`, `start=2026-12-28` — **PASS**
  - `POST` goal #2, `PATCH` activate #1, `DELETE` #2 → `201`/`200`/`200`, `remaining=1` — **PASS**
  - Logout → `200` — **PASS**
- **Browser UI E2E clicks/refresh:** Not executed via browser in this turn.

## 6. Remaining Issues / Backend Notes
1. **Account name editing conflict (no backend change made):** The previous demo `Profile` page allowed editing `Full name`, but `PUT /api/profile` only updates `age`, `gender`, `height`, `weight`, and `activity_level` (no user name update endpoint exists). Name and email are therefore rendered read-only in `Profile` to avoid silently discarding edits. If you want editable names, explicit permission will be needed to add a backend endpoint.
2. **Demo data separation:** Local `Store` still holds demo food/water/workout/weight entries (Phase 4+ scope); Profile and Goals now sync their display values into `Store` so existing `Dashboard.jsx` calorie math continues to work without modifying `Dashboard.jsx`.
3. **Phase 4 not started.**
