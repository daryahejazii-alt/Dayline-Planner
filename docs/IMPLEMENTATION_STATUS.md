# Dayline 2.0 — Implementation Status & Architectural Decisions

**Current Status:** Cloudflare Workers + Hono + D1 + Durable Objects + R2 + Queues + Cron backend implemented; local Express/Node-SQLite bridge active for `npm run dev`; unit and API integration tests verified (`12/12` passing); ready for Playwright E2E check and user Cloudflare provisioning.

## 1. Phase Completion Tracker

| Scope | Status | Verification Evidence |
| :--- | :--- | :--- |
| **Phase 0: Audit & Git Hygiene** | **Complete** | `.gitignore` updated (`.dayline-server-data/`, `.wrangler/`, `.dev.vars*`, `*.sqlite`); `.dayline-server-data/hub-state.json` preserved untouched on disk. |
| **Phase 1: Cloudflare Backend & Auth** | **Complete** | Pure-edge Worker in `/worker/index.ts`, Hono router in `/worker/app.ts`, D1 schema `/migrations/0001_init.sql`, `UserHubDO` Durable Object (`/worker/hub/UserHubDO.ts`), PBKDF2-SHA256 + opaque SHA-256 cookie/Bearer auth (`/worker/security/cryptoAndGuards.ts`), Turnstile, CORS allowlist, CSRF origin guard, KV/D1 rate limiting. `esbuild --platform=browser` bundle passes with zero Node built-ins. |
| **Phase 2: Crash-Safe Local Storage & Precision** | **Complete** | User-scoped IndexedDB (`workspace-guest`, `workspace-user-<id>`), non-destructive migration from `primary-workspace`, corrupt snapshot quarantine (`quarantine-<ns>`) + recovery gate in `/src/App.tsx`, WebCrypto SHA-256 backups, integer minor-unit arithmetic (`toMinorUnits`/`fromMinorUnits`) in `computeBudgetSummary`. |
| **Phase 3: Multi-Device 16+2 Sync Engine** | **Complete** | Monotonic HLC (`tickHlcClock`, `recvHlcClock`), full 16-collection + 2-singleton sync (`tasks`, `subtasks`, `plans`, `projects`, `tags`, `habits`, `habitLogs`, `recurrenceSeries`, `recurrenceExceptions`, `focusSessions`, `reflections`, `seasonGoals`, `moneyEntries`, `aiDrafts`, `outbox` ack, `moneySettings`, `preferences`), idempotent `processed_mutations`, Zod validation non-ack, conflict detection & resolution, `/api/sync/snapshot` & `cursorExpired` recovery, live WebSocket upgrade via `UserHubDO`, and explicit `/api/sync/claim-legacy`. |
| **Phase 4: UI Parity Fixes & PWA Hardening** | **Complete** | Hourly timeline manual range-draw & drag-reposition, `GlobalSearchModal` searching plans/projects/tasks and opening `TaskDetailDrawer`, `InsightsView` reactive reflection sync, Workbox `navigateFallbackDenylist` & `NetworkOnly` for `/api/*` and `/auth/*`. |
| **Phase 5: AI & Voice Hardening** | **Complete** | Fixed `languageHint` & `transcript` API contract, server-authoritative `protected`/`completed` checks against DB `tasks`, persisted `ai_drafts` + `/api/ai/drafts/:id/apply`, auth requirement (`401` when signed out), and friendly UI guidance. |
| **Phase 6: Local Dev Bridge & Deploy Config** | **Complete (Remote Deploy User-Gated)** | `server.ts` serves Vite on port `3000` and forwards `/api/*`/`/auth/*` to Hono + `node:sqlite`; `wrangler.toml` + `.github/workflows/deploy-cloudflare.yml` + `cf:*` scripts configured. Remote provisioning requires user `wrangler login` & replacing placeholder resource IDs. |

---

## 2. Implemented Architectural Decisions

1. **Authentication (`PBKDF2-SHA256` + Opaque Server Sessions):** Self-hosted inside Cloudflare Workers + D1 (`users`, `sessions`, `devices`) supporting `HttpOnly` cookies (web) and in-memory `Authorization: Bearer` headers (optional API/native callers). Zero session tokens stored in `localStorage`.
2. **Monthly/Yearly Recurrence Clamping:** Preserves practical end-of-month clamping (e.g., Esfand 29/30, Feb 28/29) in `/src/core/recurrence.ts`.
3. **Soft-Delete Retention:** 30-day automatic purge (`SOFT_DELETE_RETENTION_DAYS = "30"`) executed by Cloudflare Cron Trigger (`purgeExpiredSoftDeletes` in `/worker/index.ts`).
4. **Currency Minor Units:** Integer minor-unit precision inside `/src/core/planner.ts` (`computeBudgetSummary`) while remaining backward-compatible with legacy float `MoneyEntry` JSON backups.
5. **Runtime Split (`worker/` Pure Edge vs `server.ts` Node Bridge):** `/worker/index.ts` has zero Node imports and bundles cleanly for Cloudflare Workers; `/server.ts` injects `createNodeSqliteD1Adapter` into `createDaylineApp()` for local `npm run dev`.
6. **Legacy Hub State Preservation:** `.dayline-server-data/hub-state.json` stays untouched on disk and is imported only when an authenticated user triggers **Claim Legacy Tasks** (`POST /api/sync/claim-legacy`).
7. **Deferrals Clearly Scoped:** Native Capacitor iOS Swift/WidgetKit shell (`apps/ios`) and remote VAPID/APNs push certificate setup are outside the web + Cloudflare Worker bundle scope unless requested separately.
