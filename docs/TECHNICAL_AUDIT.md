# Dayline 2.0 — Technical Audit & Remediation Plan (Phase 0)

**Audit Scope:** Full codebase, runtime persistence, backend server, sync protocol, recurrence engine, UI/feature parity against Dayline 30 (`public/assets/aistudio/dayline-30_74a84553.html`), and compliance with the Dayline Cloudflare Architecture Specification (`public/assets/aistudio/Paste_November_28__2026_-_12_32AM_9e0d4be5`).  
**Baseline Verified:** `npx tsx --test src/core/core.test.ts` passes `8/8` tests (covering happy-path Solar Hijri/Gregorian conversion, basic recurrence materialization, task progress, and basic task merge helpers). **No source or integration tests exist for server APIs, authentication, IndexedDB, multi-entity sync, AI endpoints, voice transcription, ICS parsing, or finance minor units.**

---

## 1. Repository & Runtime Inventory

| Area | Current File(s) | Actual Runtime Behavior | Spec Compliance Status |
| :--- | :--- | :--- | :--- |
| Backend Runtime | `server.ts` | Single-process Node.js + Express (`0.0.0.0:3000`) serving Vite middleware in dev and static `dist/` in prod | **Non-compliant** (No Cloudflare Workers, Hono, D1, UserHub DO, R2, Queues, Cron, KV, or Turnstile) |
| Server State Storage | `server.ts:15-67`, `.dayline-server-data/hub-state.json` | Single global unauthenticated JSON file in `.dayline-server-data/`; swallows write errors silently; truncates history | **Critical P0** (Data exposure + cross-caller data sharing + silent loss) |
| Client Local Storage | `src/storage/localDb.ts:8-92` | Single monolithic IndexedDB snapshot (`dayline-local-first-v2` / `snapshots` / `primary-workspace`) | **Critical P0** (Silently overwrites corrupted/newer-schema user data with seed; swallows write failures) |
| State Management | `src/state/DaylineContext.tsx` (1,628 lines) | Monolithic React Context combining IndexedDB persistence, outbox enqueue, sync orchestration, backup/restore, v30 migration, and all CRUD | **P1/P2 Tech Debt** (Only emits outbox mutations for `tasks`; pulls changes and discards them) |
| Sync & Merge Engine | `src/core/syncEngine.ts`, `src/storage/localDb.ts:102-133`, `server.ts:78-147` | Broken HLC string; whole-record LWW except one status check; server ignores all non-task entities; `/api/sync/pull` unused | **Critical P0 / P1** (Multi-device sync is non-functional for 13/14 entity types and never applies pulled server updates) |
| Schema & Validation | `src/schema/dayline.ts` | Zod schemas for `Task`, `Subtask`, `PlanGoal`, `Project`, `Tag`, `Habit`, `HabitLog`, `RecurrenceSeries`, `RecurrenceException`, `FocusSession`, `Reflection`, `SeasonGoal`, `MoneyEntry`, `MoneySettings`, `UserPreferences`, `OutboxMutation`, `SyncConflict`, `AIDraft` | **P1** (`MoneyEntry.amount` & `budget` use float numbers; missing fields from Dayline 30 & target DB schema) |
| Calendar & Recurrence | `src/core/calendar.ts`, `src/core/recurrence.ts` | Accurate Jalaali/Gregorian conversions; rolling -30/+90 day materializer with clamping on shorter months | **P1** (No weekdays mode UI, no edit scope choice, clamping vs Dayline 30 skip conflict, O(N) daily walk) |
| AI Planner & Voice | `server.ts:149-365`, `src/components/modals/GlobalModals.tsx:644-890` | Uses `@google/genai` with `gemini-4-hydrogen` & `gemini-3.5-transcribe`; client trusts body state | **P0 / P1** (`language` vs `languageHint` + `data.text` vs `transcript` mismatch breaks voice; arbitrary slice(0,25)) |
| Views & Modals | `src/components/views/*`, `src/components/modals/*`, `src/components/shared/*` | Hybrid BC workspace UI, English + Persian RTL, Hourly Timeline, Dual Calendar, Tree Chart, Eisenhower 2x2, Multi-currency Budget Pie Chart, Settings | **P1 / P2 Gaps** (Missing ICS import, NL capture, Search-to-Drawer, Review/Distribute, Postpone modal, Attachments/Links, Dependencies, etc.) |
| PWA / Service Worker | `vite.config.ts:13-86`, `src/hooks/usePWAInstall.ts`, `src/components/pwa/PWABanners.tsx` | `vite-plugin-pwa` with `registerType: 'prompt'` + prompt banner + Safari instructions | **P1** (Missing Workbox `/api/*` bypass `NetworkOnly` / `navigateFallbackDenylist` guard; auth safety risk) |
| Native iOS / Widgets | None | No `apps/ios`, no Capacitor config, no WidgetKit, no Keychain, no APNs | **Not Implemented** |

---

## 2. Detailed Audit Findings (P0–P3)

### P0 — Critical Security & Data Integrity Issues

#### [P0-1] Tracked Runtime User Data Exposure in Source Control
- **Affected file & function:** `.gitignore`, `.dayline-server-data/hub-state.json`, `server.ts:15-65` (`loadHubState`, `saveHubState`)
- **Current behavior:** `.dayline-server-data/` is absent from `.gitignore`, and `.dayline-server-data/hub-state.json` exists in the repository holding live task items, server sequence numbers, processed mutation IDs, and device IDs (`web-2b2e49be`, `web-e30906bc`, `web-6cbc9d81`, `web-dcc99773`). `.wrangler/`, `.dev.vars`, `dev-dist/`, `.playwright-cli/`, and local SQLite files are also unignored.
- **Expected behavior:** Source control must never track runtime task records, user data, local databases, or secret files.
- **Root cause:** Prototype server persisted its state inside the repository directory without `.gitignore` rules.
- **Proposed correction:** Exclude `.dayline-server-data/` and runtime directories in `.gitignore` (applied in Phase 0 without touching the file on disk); provide explicit Git index removal (`git rm --cached`) and history cleanup instructions in `docs/SECURITY.md`; migrate server storage to authenticated D1 + Durable Objects.
- **Dependencies:** User review of `.dayline-server-data/hub-state.json` ownership/preservation choice (Decision #11).
- **Acceptance criteria:** `.gitignore` ignores all runtime data/secret directories; tracked repository contains zero runtime task/device records; local disk data remains intact until explicitly migrated/exported.
- **Required tests:** Automated secret & tracked-runtime-file check in CI / verification script.

#### [P0-2] Complete Absence of Authentication, Sessions, and Multi-User Isolation
- **Affected file & function:** `server.ts:67-365` (`app.get('/api/health')`, `app.post('/api/sync/push')`, `app.get('/api/sync/pull')`, `app.post('/api/ai/plan')`, `app.post('/api/ai/transcribe')`)
- **Current behavior:** All endpoints operate unauthenticated against a single global `hubState` singleton. Any HTTP client can read every task/conflict in `/api/sync/pull` and mutate or overwrite all server data via `/api/sync/push` or invoke Gemini AI routes without rate limits.
- **Expected behavior:** Every `/api/sync/*`, `/api/ai/*`, `/api/backup/*`, `/api/devices/*`, and `/api/push/*` route requires a verified session (`user_id` derived solely from signed server session/JWT), strict per-user Data Access Layer (`WHERE user_id = ?`), Cloudflare Turnstile protection on auth flows, strict CORS allowlist, and rate limiting.
- **Root cause:** Prototype implemented a single-workspace Express mock without auth or tenant isolation.
- **Proposed correction:** Implement Hono Worker middleware + chosen Auth provider (Decision #1) + D1 `user_id`-scoped DAL + UserHub Durable Object keyed strictly by `userId`.
- **Dependencies:** Decision #1 (Auth provider), Phase 1 Cloudflare API setup.
- **Acceptance criteria:** Unauthenticated requests to sync/AI endpoints return `401`; User A cannot read, mutate, pull, restore, or trigger AI on User B's records (`403`/`404`).
- **Required tests:** Integration tests proving cross-user isolation across `/api/sync/push`, `/api/sync/pull`, `/api/sync/snapshot`, `/api/backup/*`, and `/api/ai/*`.

#### [P0-3] Silent Data Destruction on IndexedDB Parse Failure or Schema Upgrade
- **Affected file & function:** `src/storage/localDb.ts:33-92` (`loadLocalStore`, `saveLocalStore`), `src/state/DaylineContext.tsx:217`
- **Current behavior:** In `loadLocalStore()`, if `db.get` throws OR `DaylineStoreSchema.safeParse(raw)` fails (for example due to an unsupported future schema or one malformed legacy field), execution falls straight through to line 70: creates `createInitialSeedStore(deviceId)` and immediately executes `await saveLocalStore(seeded)` (`localDb.ts:81`), **permanently overwriting the user's real IndexedDB workspace with sample seed data**. Furthermore, `saveLocalStore` silently swallows all write/quota errors (`localDb.ts:89-91`), and `DaylineContext.tsx:217` invokes `void saveLocalStore(...)` without error tracking.
- **Expected behavior:** Never overwrite an existing unreadable or higher-version workspace with seed data. Quarantine raw snapshot into a recovery key/store, surface an explicit recovery/export UI modal, await persistence writes with quota telemetry (`navigator.storage.estimate()`), and block acknowledging mutations as safe locally when write fails.
- **Root cause:** Prototype treated IndexedDB validation fallback the same as a fresh empty installation.
- **Proposed correction:** Distinguish `raw === undefined` (truly empty workspace) from parse error/corrupt snapshot/higher schema version; implement recovery quarantine + explicit user restore/export screen; replace fire-and-forget `void saveLocalStore` with tracked async queue + error banner.
- **Dependencies:** Phase 2 Local-First Storage Refactor.
- **Acceptance criteria:** Injecting malformed or newer-version snapshot into IndexedDB preserves raw bytes, prevents seed overwrite, and surfaces recovery dialog with raw JSON export.
- **Required tests:** Unit/browser tests for corrupted IndexedDB payload, schema version mismatch, and simulated quota failure.

#### [P0-4] Silent Server Persistence Failures & Unbounded History Loss Without Snapshot Recovery
- **Affected file & function:** `server.ts:51-65` (`saveHubState`), `server.ts:131-147` (`/api/sync/push`, `/api/sync/pull`)
- **Current behavior:** `saveHubState` swallows `fs.writeFileSync` errors (`catch { // ignore }`) while `/api/sync/push` still returns `200 OK` with `ackedIds`. `saveHubState` also silently slices `processedMutationIds` to 1000 and `changes` to 500 without returning a `cursor_expired` signal or offering `/api/sync/snapshot`.
- **Expected behavior:** Server must durably commit mutations + change log + idempotency ledger atomically (D1 / DO SQLite transaction) before returning `ackedIds`. If a client's `since` cursor precedes available change log window, `/api/sync/pull` must return `{ cursorExpired: true }` so the client executes a paginated `/api/sync/snapshot` sync instead of silently missing changes.
- **Root cause:** Flat JSON file prototype lacked transactional storage and snapshot pagination.
- **Proposed correction:** Replace JSON file storage with atomic D1/UserHub DO transactions, idempotent `processed_mutations` table, `/api/sync/snapshot`, and explicit error propagation (`500`/`503`) on failed persistence.
- **Dependencies:** Phase 1 & Phase 3 Cloudflare Backend & Sync Protocol.
- **Acceptance criteria:** Failed DB writes never return `ackedIds`; truncated/expired cursors trigger automatic snapshot resync; duplicate `clientMutationId` replays return idempotent success without duplicating mutations.
- **Required tests:** Transactional failure test, `since` cursor expiry test, idempotency replay test.

#### [P0-5] AI Planning Endpoint Trusts Client-Supplied Task Metadata (`protected`, `status`)
- **Affected file & function:** `server.ts:155-167, 250-253, 338-340` (`POST /api/ai/plan`)
- **Current behavior:** `/api/ai/plan` validates `tasks` directly from `req.body`, checking `t.protected` and `t.status` sent by the client rather than authoritative persisted user tasks on the server, and does not persist `ai_drafts` server-side.
- **Expected behavior:** Once authenticated backend persistence exists, `/api/ai/plan` must load or cross-verify authoritative user tasks from the server DB (scoped by `user_id`), persist drafts in `ai_drafts`, enforce rate limits/AI Gateway, and validate returned target IDs/slots against real DB state.
- **Root cause:** Server has no per-user task store yet (`hubState.tasks` is a prototype).
- **Proposed correction:** Query authoritative tasks + capacity + protected flags from D1/DO, store generated draft in `ai_drafts`, and validate `apply` server-side before mutating tasks.
- **Dependencies:** Phase 1 Auth + Phase 3 Sync/DB + Phase 5 AI hardening.
- **Acceptance criteria:** Forged client body claiming a protected task is unprotected cannot cause `/api/ai/plan` or `/api/ai/drafts/:id/apply` to touch a protected or completed task.
- **Required tests:** Server integration test attempting draft generation/apply targeting a DB-protected or completed task.

---

### P1 — Major Functional & Architectural Issues

#### [P1-1] Voice Transcription API Contract Mismatch (Guaranteed Runtime Failure)
- **Affected file & function:** `src/components/modals/GlobalModals.tsx:749-763` (`AIAssistantModal`), `server.ts:169-227` (`AITranscribeRequestSchema`, `/api/ai/transcribe`)
- **Current behavior:** Client posts `{ audioBase64, mimeType, language: micLang }` (`GlobalModals.tsx:755`), while `server.ts:172` expects `languageHint` (silently ignoring `language` and always defaulting to `'auto'`). Worse, client reads `data.text` (`GlobalModals.tsx:758-760`), while `server.ts:222` returns `{ transcript }` — making `!data.text` always truthy and throwing `t.aiMicError` on every recording! Also, `model: 'gemini-3.5-transcribe'` and `model: 'gemini-4-hydrogen'` (`server.ts:210, 297`) are unverified non-standard model identifiers in the `@google/genai` ecosystem.
- **Expected behavior:** Unified Zod-shared request/response contract (`languageHint` sent consistently, `{ transcript, detectedLanguage? }` returned and read consistently), verified Gemini Flash/audio-capable model IDs from `gemini-api` best practices, MIME normalization (supporting iOS Safari `audio/mp4` / `audio/aac` as well as Chrome `audio/webm`), and size limits.
- **Root cause:** Client and server contracts diverged without shared schema types or integration tests.
- **Proposed correction:** Move request/response Zod schemas into `packages/schema`, fix field names (`languageHint`, `transcript`), validate Gemini model IDs, and add audio size + Safari MIME handling.
- **Dependencies:** Phase 5 AI & Voice hardening.
- **Acceptance criteria:** Recording Persian or English audio populates the AI goal input cleanly in Chrome/Safari with real model response and graceful offline/error messages.
- **Required tests:** Contract schema tests + mocked Gemini API route test + browser recording flow check.

#### [P1-2] Multi-Device Sync Ignores 13/14 Entity Types and Discards Pulled Changes
- **Affected file & function:** `server.ts:98-128`, `src/state/DaylineContext.tsx:227-293` (`syncNow`), `src/storage/localDb.ts:124-129` (`pushOutboxToServer`)
- **Current behavior:**
  1. `server.ts:98-114` ONLY updates `hubState.tasks` when `mut.entity === 'tasks'`; all mutations for `subtasks`, `plans`, `projects`, `tags`, `habits`, `habitLogs`, `recurrenceSeries`, `recurrenceExceptions`, `focusSessions`, `reflections`, `seasonGoals`, `moneyEntries`, `moneySettings`, and `preferences` are dropped on the floor yet still recorded in `ackedIds` and `hubState.changes`!
  2. Even for `tasks`, invalid Zod payloads are ignored without error yet increment `seq` and get acknowledged (`server.ts:99-128`).
  3. `DaylineContext.tsx` only creates `OutboxMutation` records in task mutation functions — edits to plans, projects, habits, money, tags, reflections, settings, etc. never enter `outbox`.
  4. `DaylineContext.tsx:261-269` calls `/api/sync/pull` and checks `if (pullRes.ok)` without ever applying `changes` or `conflicts` to `store`, and sets `lastSyncedAt` (`DaylineContext.tsx:274`) even if `pullRes.ok` is false.
  5. `server.ts:117-125` change entries omit entity payload snapshots, making pull impossible without extra lookups.
  6. `localDb.ts:127` falls back to `mutations.map((m) => m.clientMutationId)` if `data.ackedIds` is omitted.
- **Expected behavior:** Complete outbox generation across all synced entity tables, full server validation/persistence per entity type in D1/DO, full delta + snapshot pull application on client with conflict detection, atomic outbox ack removal strictly by validated server `ackedIds`, and `lastSyncedAt` updated only when push AND pull succeed.
- **Root cause:** Prototype stopped after scaffolding partial task-only push.
- **Proposed correction:** Implement complete multi-entity outbox + delta sync engine + Cloudflare DO/D1 sync endpoints + snapshot bootstrap (Phase 3).
- **Dependencies:** Phase 1 DB Schema, Phase 2 Outbox refactor, Phase 3 Sync Protocol.
- **Acceptance criteria:** Creating/editing/deleting any entity on Device A syncs accurately to Device B via server pull; offline concurrent edits trigger deterministic merge & conflict records; rejected payloads return per-mutation errors and remain in outbox.
- **Required tests:** Two-client simulated sync integration tests across every entity table, offline queue replay, and server rejection scenarios.

#### [P1-3] Incomplete HLC Implementation, Whole-Record Merge Loss, and Embedded Persian UI Strings in Core
- **Affected file & function:** `src/core/syncEngine.ts:16-89` (`createHlcTimestamp`, `mergeTaskVersions`), `src/schema/dayline.ts`
- **Current behavior:** `createHlcTimestamp` returns `${nowMs}-${deviceId}` with no logical counter (sub-millisecond edits collide) and no clock-skew monotonic clamping (`hlcRecv`). `mergeTaskVersions` checks `local.version === remote.version` (meaning two devices that each edited 1 or 2 times offline and have unequal `version` counters skip field conflict checks!) and overwrites the entire record with `winner` except `status` and `deletedAt`, losing concurrent edits to disjoint fields (`title` on Device A + `deadline` on Device B). Conflict IDs use `Date.now()` (causing duplicate IDs within the same ms) and hardcode Persian strings (`'حذف‌شده'`, `'فعال'`, `'خالی'`) in domain logic. `computeDataChecksum` (`syncEngine.ts:6-14`) uses 32-bit FNV-1a instead of SHA-256.
- **Expected behavior:** Proper monotonic HLC `(wall_ms, counter, device_id)` with `hlcTick`/`hlcRecv`; true base-version / field-level HLC merge across independent fields; UUID/unique conflict IDs; i18n keys instead of hardcoded Persian strings in core; Web Crypto SHA-256 checksums for backups.
- **Root cause:** Simplified LWW merge helper written for prototype.
- **Proposed correction:** Implement full HLC state and per-field HLC / 3-way merge map (`packages/sync`) + Web Crypto SHA-256 (keeping legacy `fnv1a-` verify fallback for backward-compatible backup import).
- **Dependencies:** Phase 3 Sync Engine.
- **Acceptance criteria:** Concurrent edits on disjoint fields merge cleanly without overwriting either; same-field conflicts emit unique conflict entries with localized display formatting in UI; SHA-256 validates backups while older `fnv1a-` backups still restore cleanly.
- **Required tests:** Unit tests for clock skew HLC monotonicity, disjoint field merge, simultaneous same-field conflict, soft-delete vs edit, and legacy/SHA-256 checksum verification.

#### [P1-4] Recurrence Engine Missing Dayline 30 Rules, Edit Scopes, and Clamping Discrepancy
- **Affected file & function:** `src/core/recurrence.ts:28-231` (`generateOccurrencesForSeries`, `materializeRollingOccurrences`), `src/components/modals/GlobalModals.tsx:168-334`
- **Current behavior:**
  1. Missing `weekdays` mode (which shifts automatically with `firstDayOfWeek`: Mon–Fri vs Sat–Wed per Dayline 30 module 30).
  2. Missing multi-weekday selector and comma-separated multi-month-days selector in UI (schema has `daysOfWeek` array, UI only sets single weekday).
  3. Monthly/Yearly on missing day (e.g., Esfand 30 / Feb 29 / Tir 31 in Mehr) currently **clamps** to end of month (`recurrence.ts:90, 107`), contradicting Dayline 30 module 24 (`yearlyDate24`) and module 22 ("Skip dates that don't exist in shorter months"). Needs explicit user decision (Decision #2).
  4. `weekly` loop walks day-by-day from `startDate` (`O(days)` from `startDate`), calculates `weekIndex = Math.floor(diffDaysIso / 7)` anchored to `startDate` rather than calendar week boundary, and `moved` exceptions from outside `[windowStartIso, windowEndIso]` whose `movedToDate` enters the window are dropped if `effectiveDate` filter runs after `effectiveEndIso` cutoff or before original date iteration.
  5. No UI or backend mutation for editing scope (`This occurrence only`, `This & future`, `Entire series`), editing existing series in `TaskDetailDrawer`, or `endCondition` (`until_date` / `after_count`).
- **Expected behavior:** Full recurrence rule parity (daily, dynamic weekdays, multi-weekday weekly, multi-day/Nth monthly in Solar Hijri & Gregorian, yearly), series management & 3 edit scopes, protected occurrence preservation, and fast bounded occurrence generation.
- **Root cause:** Prototype implemented minimal quick-add creation of daily/weekly/monthly series without full editing or Dayline 30 parity.
- **Proposed correction:** Confirm Decision #2, upgrade `packages/core/recurrence` + series edit modal/drawer controls + exception handling.
- **Dependencies:** Decision #2 (Monthly/Yearly unavailable day behavior).
- **Acceptance criteria:** All recurrence types respect Solar Hijri & Gregorian calendars, dynamic week start, edit scopes, and never overwrite completed/wont_do/protected occurrences.
- **Required tests:** Unit tests for Jalali leap years (1403/1404 Esfand 29/30), Gregorian Feb 29, Sat–Wed vs Mon–Fri `weekdays`, moved exceptions crossing window boundaries, and 3 edit scopes.

#### [P1-5] Floating-Point Money Amounts & Budget Precision Risk
- **Affected file & function:** `src/schema/dayline.ts:281-306` (`MoneyEntrySchema`, `MoneySettingsSchema`), `src/state/DaylineContext.tsx:969-1025`, `src/components/views/WorkspaceView.tsx:419-602`
- **Current behavior:** `amount` and `monthlyBudget` are stored as raw JS floats, risking floating-point precision drift across currencies (`USD`, `EUR`, `IRR`, `TMN`, etc.). Also, Dayline 30 (`budgetPeriod` custom dialog, budget validation) vs current inline inputs behave well but lack minor-unit canonical representation (`amount_minor`, `currency_scale`).
- **Expected behavior:** Store monetary amounts in integer minor units (`amountMinor`, `monthlyBudgetMinor`, `scale` — e.g. 2 for USD/EUR, 0 for IRR/TMN/JPY) with clean formatting/parsing helpers and lossless migration from existing float backups.
- **Root cause:** Prototype used raw `number` fields in client state.
- **Proposed correction:** Confirm Decision #8, add minor-unit integer fields and pure arithmetic/chart aggregation helpers in `packages/core`, migrate legacy float entries safely during schema upgrade.
- **Dependencies:** Decision #8 (Minor-unit migration rules).
- **Acceptance criteria:** Summing hundreds of USD decimal transactions produces exact cents with zero IEEE-754 drift; IRR/TMN display whole numbers cleanly; existing backups import cleanly.
- **Required tests:** Unit tests for decimal parsing, integer summation, safe daily spend, and v2-float-to-minor migration.

#### [P1-6] Architecture Non-Compliance: Monolithic React Context & Flat Repo Instead of Modular Cloudflare Stack
- **Affected file & function:** `src/state/DaylineContext.tsx` (1,628 lines), `server.ts`, `package.json`, `vite.config.ts`
- **Current behavior:** Single `src/` flat SPA + local Express server. No `packages/core`, `packages/schema`, `packages/sync`, `packages/ui`, `apps/web`, `apps/api`, `apps/ios`, `migrations/`. No Cloudflare Worker/Hono/D1/DO/R2/Queues/Cron/AI Gateway integration.
- **Expected behavior:** Phased transition to modular shared packages and genuine Cloudflare Workers + Hono + D1 + Durable Objects + R2 + Queues + Turnstile backend while keeping Vite PWA build smooth and all features working at every step.
- **Root cause:** Initial build targeted a single-container AI Studio preview prototype.
- **Proposed correction:** Confirm Decision #9 & #10 and execute Phases 1–6 cleanly.
- **Dependencies:** Decisions #1, #9, #10.
- **Acceptance criteria:** Workspace builds cleanly via monorepo/package boundaries, Worker API passes Miniflare/Vitest tests against real D1/DO emulation, and web app communicates over authenticated API endpoints.
- **Required tests:** Monorepo build verification, Worker/D1/DO integration suite, E2E verification.

#### [P1-7] PWA Service Worker Caches/Serves Without Explicit API NetworkOnly / Navigation Fallback Guards
- **Affected file & function:** `vite.config.ts:49-81`
- **Current behavior:** `vite-plugin-pwa` Workbox configuration sets `globPatterns` and Google Fonts runtime caching, but does **not** specify `navigateFallbackDenylist: [/^\/api\//]` or explicit `NetworkOnly` runtime rule for `/api/*`, `/auth/*`. If Workbox defaults apply `navigateFallback: '/index.html'`, direct navigation to `/api/*` or OAuth callback routes while SW is active could mistakenly return cached `index.html` instead of hitting the server, or stale responses could leak across logout.
- **Expected behavior:** Explicitly configure `navigateFallbackDenylist: [/^\/api\//, /^\/auth\//]`, explicit `NetworkOnly` for `/api/*` and `/auth/*`, clear user-scoped IndexedDB & caches on sign-out, and never precache user data.
- **Root cause:** Minimal default Workbox config in prototype.
- **Proposed correction:** Update `vite.config.ts` Workbox config and add sign-out cache/DB purge routine.
- **Dependencies:** Phase 1 Auth & Phase 4 PWA Hardening.
- **Acceptance criteria:** Visiting `/api/health` or auth callbacks never returns cached SPA HTML when offline or online; logging out wipes user-scoped local caches cleanly.
- **Required tests:** Built `dist/sw.js` inspection + Playwright offline/auth navigation test.

---

### P2 — Reliability, Feature-Parity & Maintainability Issues

#### [P2-1] Stale State in `InsightsView` Weekly Review Inputs
- **Affected file & function:** `src/components/views/InsightsView.tsx:12-16` (`InsightsView`)
- **Current behavior:** `const [wins, setWins] = useState(existingWeekly?.wins ?? '');` reads `existingWeekly` only on initial mount. If `store` initializes asynchronously or backup/migration/sync updates weekly reflections while mounted (or if `weekStartIso` changes), inputs remain stale or overwrite newer text.
- **Expected behavior:** Synchronize form state via `useEffect` keyed by `existingWeekly?.id` / `existingWeekly?.updatedAt` / `weekStartIso` when not actively dirty, and show explicit feedback badge upon saving.
- **Root cause:** Missing effect synchronization on controlled React state.
- **Proposed correction:** Sync local input state cleanly with store changes and track dirty state cleanly.
- **Dependencies:** None (Phase 4 UI parity/bugfix).
- **Acceptance criteria:** Restoring a backup or syncing a weekly reflection immediately updates the form fields in Insights.
- **Required tests:** Component/E2E test verifying reflection updates reflect immediately.

#### [P2-2] `GlobalSearchModal` Does Not Open Task Details and Excludes Plans/Projects/Tags
- **Affected file & function:** `src/components/modals/GlobalModals.tsx:588-641` (`GlobalSearchModal`), `src/App.tsx`
- **Current behavior:** Placeholder says "Search tasks, notes, and plans...", yet `GlobalSearchModal` only filters `store.tasks` (ignoring plans, projects, tags, reflections, habits) and clicking a result calls `setActiveView('today'); onClose();` (`GlobalModals.tsx:629-630`) instead of opening `TaskDetailDrawer` or navigating to the matching plan/project!
- **Expected behavior:** Search across tasks, subtasks, plans, projects, tags, habits, and reflections; clicking a task opens `TaskDetailDrawer` directly (`selectTask(t.id)`) or switches to the matching Plan/Project/Tag view.
- **Root cause:** Minimal search stub.
- **Proposed correction:** Expand search index in `GlobalSearchModal` and wire click handlers to `selectTask(id)` / view-specific focus.
- **Dependencies:** Phase 4 UX Parity.
- **Acceptance criteria:** Searching a project, plan, or archived task displays it with type badge and navigates directly to its editor/drawer on click.
- **Required tests:** Playwright test searching a task and opening its detail drawer directly from search.

#### [P2-3] Substantial Dayline 30 Functional Parity Gaps (14+ Features)
- **Affected file & function:** Multiple (`src/components/views/*`, `src/components/modals/GlobalModals.tsx`, `src/core/planner.ts`, `src/schema/dayline.ts`)
- **Current behavior:** Several core features from `dayline-30_74a84553.html` were dropped or simplified in the initial React rewrite:
  1. **ICS Calendar Import** (`dayline-30:2540-2545`): Only ICS export exists, and `CalendarView` exports `VALUE=DATE` all-day blocks stripping `startTime`, `endTime`, `notes`, and `calendarUid`.
  2. **Natural-Language Quick Capture** (`dayline-30` module 18): Typing `today`, `tomorrow`, `امروز`, `فردا`, `09:30-10:45`, `30m`, `#tag`, `!high` into Today/Inbox quick input is not parsed.
  3. **Postpone Modal & Schedule History Tracking** (`dayline-30` `openPostponeModal`): No `scheduleHistory` array, no `postponeCount` warning badge, no postpone-to-date modal/calendar picker workflow.
  4. **Task Attachments, Links & Dependencies** (`dayline-30` `attachments`, `links`, `dependencyId`): Not in schema or `TaskDetailDrawer`.
  5. **Subtask `wont_do` Tri-State Outcome**: `Subtask` schema (`dayline.ts:43-49`) only has `completed: boolean`; cannot mark a subtask as `wont_do` independently.
  6. **Tag Assignment in `QuickAddModal` & `TaskDetailDrawer` + Tag Edit/Delete**: Users can create tags in Workspace -> Tags, but cannot edit/delete tags or assign tags in `QuickAddModal` / `TaskDetailDrawer`.
  7. **Full CRUD for Plans, Projects & Habits**: `PlanView` and `WorkspaceView` support creating and deleting plans/habits (and creating projects), but lack Edit Plan modal, Edit/Delete Project (`color`, `lifeArea`, `deadline`), and Edit Habit + Streak/30-day dot matrix card view.
  8. **Per-Date Capacity Overrides & Custom Focus Timer**: Missing `dailyCapacities[date]` overrides, custom minutes input, active Focus session queue, and deleting focus session history items.
  9. **Unified Review Page & Smart Distribute Draft Preview**: `TodayView` Smart Layout applies greedily immediately without Dayline 30's checkbox preview/draft dialog ("Draft my week" / "Distribute open tasks") and `deadlines` lack overdue/priority filters or editing click.
  10. **Reminders & Notification Permission UI**: `reminderTime` field exists in schema (`dayline.ts:87`), but has no UI control in Task modal/drawer and no notification scheduling loop/service integration.
  11. **Working Window & Compass Score/Trajectory**: `TodayView`/`InsightsView` lack Dayline 30 module 28's Plan Strength score breakdown (0-100), Season Trajectory linking existing plans (`goalIds[]`), and per-session reflections.
- **Expected behavior:** Full parity with Dayline 30 capabilities preserved cleanly inside the Hybrid BC UI without visual clutter.
- **Root cause:** Initial React migration prioritized core layout + dual calendar + pie chart + tree chart + voice draft.
- **Proposed correction:** Systematically restore missing parity features in Phase 4 with clean modular UI controls inside existing drawers/modals/views.
- **Dependencies:** Phase 4 Feature Parity & UX Polish.
- **Acceptance criteria:** Every row in `docs/FEATURE_PARITY_MATRIX.md` reaches `Implemented & Verified`.
- **Required tests:** Unit tests for NL parser, ICS import/export round-trip, dependency cycle guard, smart distribute planner; E2E Playwright tests for each flow.

#### [P2-4] Hardcoded English/Persian Strings Bypassing i18n in Several Modules
- **Affected file & function:** `src/core/syncEngine.ts:42-68`, `src/components/views/WorkspaceOps.tsx:68` (date formatter hardcoded `'fa-IR'`), `src/components/views/PlanView.tsx` (some tree progress / percentage labels), `src/components/views/InsightsView.tsx:41` (`getCoachAdvice` mixes/uses translations vs local)
- **Current behavior:** Several strings and locale formatters don't switch cleanly with `preferences.language` / `preferences.digitStyle`.
- **Expected behavior:** All domain error codes and status keys map through `src/i18n/translations.ts` based on user language and numeral preference.
- **Root cause:** Incremental additions during prototype sprints.
- **Proposed correction:** Normalize error codes and localization formatting across core/UI modules.
- **Dependencies:** Phase 4.
- **Acceptance criteria:** Switching `en` <-> `fa` leaves zero untranslated hardcoded labels or mismatched digits.
- **Required tests:** Automated translation key parity check (`en` keys === `fa` keys) + Playwright visual check in both `en` (LTR) and `fa` (RTL).

---

### P3 — Non-Critical Improvements & Technical Debt

#### [P3-1] Transitive Build-Dependency Vulnerabilities (`glob`, `minimatch`)
- **Affected file & function:** `package.json`, `bun.lock` (`vite-plugin-pwa` -> `workbox-build` -> `glob@11.1.0` & `minimatch@10.2.6/5.1.9`)
- **Current behavior:** `bun audit` reports 2 moderate advisories (`GHSA-3g3m-2fjr-6pw4` in `glob` CLI, `GHSA-g3hv-75wg-m249` ReDoS in `minimatch`). Neither is exposed to runtime end users in the browser bundle, as both run at build time inside `workbox-build`.
- **Expected behavior:** Zero known audit advisories or pinned patched overrides verified in CI.
- **Proposed correction:** Upgrade `vite-plugin-pwa` / apply patched resolutions when rebuilding `package.json` during Phase 1/4 and verify build output remains intact.
- **Acceptance criteria:** `bun audit` clean or residual build-only transitive advisory documented if upstream `workbox-build` hasn't bumped.
- **Required tests:** `bun audit` + `npm run build` verification.

#### [P3-2] Legacy `DaylineContext.tsx` Decomposition (1,628 Lines)
- **Affected file & function:** `src/state/DaylineContext.tsx`
- **Current behavior:** One 1,628-line context file handles storage bootstrap, outbox mutation queueing, sync orchestration, JSON backup/checksum, v30 migration, undo stack, and CRUD for 14 entities.
- **Expected behavior:** Domain hooks/services cleanly separated (`localDb`, `outboxRepository`, `syncClient`, `backupService`, `migrationV30`, thin domain actions), eliminating monolithic re-renders.
- **Proposed correction:** Decompose cleanly in Phase 2/3 while preserving exported hook/API compatibility for UI components.
- **Acceptance criteria:** No module exceeds maintainable bounds; unit tests cover each domain service independently.

---

## 3. Prioritized Remediation Roadmap

1. **Phase 0 (Completed Now — Pre-Approval):** Full codebase audit, `.gitignore` data-hygiene fix, repository documentation suite (`TECHNICAL_AUDIT.md`, `FEATURE_PARITY_MATRIX.md`, `SECURITY.md`, `KNOWN_LIMITATIONS.md`, `IMPLEMENTATION_STATUS.md`), and open architectural decisions awaiting confirmation.
2. **Phase 1 — Foundation, Cloudflare Backend Scaffold & Auth:** Split `packages/{schema,core,sync}`, scaffold `apps/api` (Hono on Cloudflare Workers), D1 SQL migrations (`0001_init.sql`), UserHub Durable Object, chosen Auth provider + Turnstile + strict `user_id`-scoped DAL + rate limiting + CORS/CSRF.
3. **Phase 2 — Local-First Storage & Crash-Safe Persistence:** Replace monolithic blob with user-scoped normalized IndexedDB tables + atomic outbox store, remove destructive seed fallback in favor of recovery quarantine UI, add SHA-256 backup checksums + storage quota monitoring, migrate money to minor-unit integers.
4. **Phase 3 — Real Multi-Device Sync Engine:** Proper HLC `(wall_ms, counter, device_id)`, complete multi-entity outbox + delta push/pull + `/api/sync/snapshot` cursor recovery, true 3-way field-level merge, zero silent overwrites.
5. **Phase 4 — Full Dayline 30 Parity & Recurrence Hardening:** Restore ICS import/timed export, NL quick capture, recurrence weekdays + multi-day + 3 edit scopes, Task dependencies/attachments/links/postpone history, subtask `wont_do`, plan/project/habit/tag editing, search-to-drawer, Smart Distribute preview, custom Focus & Insights fix, PWA SW `/api/*` bypass hardening.
6. **Phase 5 — AI & Voice Production Hardening:** Align `/api/ai/transcribe` contract (`languageHint`/`transcript`, Safari MIME), verified Gemini models + Cloudflare AI Gateway + server rate limits, server-authoritative `ai_drafts` table & apply endpoint.
7. **Phase 6 — Native iOS Bridge / Web Push / Production Ops & Verification:** Capacitor iOS scaffold (`apps/ios`) + Keychain/WidgetKit/APNs (if scoped via Decision #10), R2 attachment storage, Cron cleanup/notification dispatch, complete unit + integration + Playwright E2E test suite & `docs/TEST_REPORT.md` + `docs/DEPLOYMENT.md`.
