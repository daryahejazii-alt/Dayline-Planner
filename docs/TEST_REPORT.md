# Dayline 2.0 — Verification & Test Report

## 1. Automated Unit & API Integration Tests (`npm test`)

Command: `npm test` (`tsx --test src/core/core.test.ts worker/worker.test.ts`)
Result: **12/12 passing**

| # | Test Suite / Case | Coverage | Status |
| :--- | :--- | :--- | :--- |
| 1 | `src/core/core.test.ts` | Solar Hijri <-> Gregorian leap years & Nowruz conversion accuracy | **Pass** |
| 2 | `src/core/core.test.ts` | Dynamic week start (`saturday` vs `monday`) | **Pass** |
| 3 | `src/core/core.test.ts` | Recurrence day-31 clamping, inclusive `until_date`, skipped/moved exceptions | **Pass** |
| 4 | `src/core/core.test.ts` | Planner progress (`wont_do` exclusion) and time conflict detection | **Pass** |
| 5 | `src/core/core.test.ts` | Sync conflict resolution (`status` vs `title` merge) & SHA-256 + legacy FNV-1a verification | **Pass** |
| 6 | `src/core/core.test.ts` | Monotonic HLC clock never regresses on backward wall clock | **Pass** |
| 7 | `src/core/core.test.ts` | Bilingual EN default + FA calendar formatting & coach insights | **Pass** |
| 8 | `src/core/core.test.ts` | Multi-currency budget summary, integer minor-unit precision, currency formatting | **Pass** |
| 9 | `src/core/core.test.ts` | Plan tree hierarchy, hourly timeline overlap lanes, deadline Eisenhower urgency | **Pass** |
| 10 | `worker/worker.test.ts` | Unauthenticated `/api/sync/*`, `/api/backups`, `/api/auth/devices`, `/api/ai/*` return `401` | **Pass** |
| 11 | `worker/worker.test.ts` | Multi-user register, login, logout revocation, and strict per-user tenant isolation | **Pass** |
| 12 | `worker/worker.test.ts` | Idempotent mutation replay, invalid Zod payload non-ack, conflict detection/resolution, `cursorExpired`, legacy hub claim | **Pass** |

## 2. Build, Typecheck & Worker Edge Bundle Checks

- **TypeScript (`npm run lint` / `tsc --noEmit`):** **Pass** (0 errors)
- **Production Vite + PWA Build (`npm run build` / `compile_applet`):** **Pass** (`dist/` compiled cleanly with Service Worker `/api/*` & `/auth/*` bypass rules)
- **Cloudflare Worker Edge Bundle (`esbuild worker/index.ts --bundle --format=esm --platform=browser`):** **Pass** (0 Node built-in imports)

## 3. Browser E2E Verification (`playwright-cli`, Chromium)

Verified against live Express/Hono/SQLite server at `http://localhost:3000`:
1. Desktop boot (`1440x900`) — Hybrid BC workspace renders cleanly with **0 console errors** and **0 page errors**.
2. `/api/health` returns `200 OK`.
3. Hourly Timeline (`Hourly` view) renders time blocks, free slots, manual range-draw control, and drag handles cleanly.
4. `Global Search` (`GlobalSearchModal`) filters results and opens `TaskDetailDrawer` directly on click.
5. Account Registration -> Cloud Backup Snapshot (`POST /api/backups`) -> Quick Add Task -> Sync (`POST /api/sync/push` + `/api/sync/pull`) -> Full Page Reload: **both authenticated user session and synced task persisted cleanly**.
6. Bilingual Persian RTL toggle + Mobile (`390x844`) viewport check: `dir="rtl"` applied cleanly with **zero horizontal overflow** (`scrollWidth <= innerWidth + 2`).
