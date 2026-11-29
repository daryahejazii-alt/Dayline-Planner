# Dayline 2.0 — Security Architecture & Verification

**Document Status:** Implemented & Verified Locally (`12/12` automated unit + API integration tests passing)

---

## 1. Implemented Security Controls

1. **Authentication & Session Management (`/worker/security/cryptoAndGuards.ts`, `/worker/app.ts`)**
   - Passwords hashed with WebCrypto `PBKDF2-SHA256` (`100,000` iterations, unique 16-byte random salt per user, constant-time equality comparison).
   - Sessions stored as `SHA-256` hashes of cryptographically random opaque tokens in D1 `sessions` table (expires in 30 days, revocable per device/session via `DELETE /api/auth/devices/:id` or `POST /api/auth/logout`).
   - Cookies issued with `HttpOnly; Path=/; SameSite=Lax` on local HTTP and `HttpOnly; Secure; SameSite=None; Partitioned; Path=/` on HTTPS. No session tokens are written to `localStorage`.
   - `authUser` and `deviceId` are derived exclusively from the verified server session (`requireAuth` middleware), never trusted from body fields or unauthenticated headers.

2. **Strict Tenant Data Isolation (`/worker/db/repository.ts`, `/worker/hub/UserHubDO.ts`)**
   - Every SQL query in `repository.ts` uses parameterized `.bind(...)` statements scoped with `WHERE user_id = ?`.
   - `UserHubDO` instances are addressed deterministically via `env.USER_HUB.idFromName(authUser.userId)` after session verification.
   - R2 backup keys are strictly prefixed `backups/{userId}/{backupId}.json`.
   - Automated integration test confirms unauthenticated routes return `401` and User B cannot read or overwrite User A's records or trigger AI on User A's tasks.

3. **Edge Protection & Input Validation**
   - **Strict CORS allowlist (`resolveCorsOrigin`):** Reflects explicit origins from `ALLOWED_ORIGINS` (plus same-origin requests); never emits `*` with credentials.
   - **CSRF Guard (`passesCsrfCheck`):** Cookie-authenticated state-changing requests require matching same-origin `Origin` or `X-Requested-With: Dayline`.
   - **Rate Limiting (`checkRateLimit`):** Enforced via Cloudflare KV (`CONFIG_KV`) with D1 `rate_limits` fallback on `/api/auth/register`, `/api/auth/login`, `/api/ai/plan`, and `/api/ai/transcribe`.
   - **Cloudflare Turnstile (`verifyTurnstileIfConfigured`):** Verified automatically on register/login whenever `TURNSTILE_SECRET_KEY` is bound.
   - **Strict Zod Validation:** Malformed sync mutations return explicit validation errors and are **never acknowledged** (`ackedIds` omits failed mutations so clients never discard unsynced work).

4. **AI & Voice Route Hardening (`/worker/app.ts`)**
   - `/api/ai/plan` queries authoritative user tasks (`listUserProtectedAndCompletedTaskIds`) directly from D1 rather than trusting client-supplied `protected` or `status` flags.
   - AI drafts persist in `ai_drafts` (`status = 'pending'`) and are applied only via `POST /api/ai/drafts/:id/apply`, which re-verifies ownership and skips `protected` or `completed` tasks.
   - `GEMINI_API_KEY` stays strictly server-side (`wrangler secret put GEMINI_API_KEY` / server `process.env`) and supports optional `AI_GATEWAY_BASE_URL`.
   - Audio bytes in `/api/ai/transcribe` are transcribed ephemerally and discarded immediately.

5. **Client Local-First & PWA Security (`/src/storage/localDb.ts`, `/vite.config.ts`)**
   - IndexedDB snapshots are partitioned by authenticated user (`workspace-guest`, `workspace-user-<id>`).
   - Unreadable or higher-schema IndexedDB payloads are quarantined into `quarantine-<ns>` without overwriting, presenting an explicit download/recovery gate in `/src/App.tsx`.
   - Service Worker (`vite.config.ts`) enforces `navigateFallbackDenylist: [/^\/api\//, /^\/auth\//]` and `NetworkOnly` for `/api/*` and `/auth/*`.
   - External URL attachments validate `https:` / `http:` via `isSafeHttpUrl`.

---

## 2. Secret Hygiene & Git Cleanup Checklist (Before Public Push)

1. Verify `.gitignore` includes `.dayline-server-data/`, `.wrangler/`, `.dev.vars`, `.dev.vars.*`, `*.sqlite`, `dev-dist/`, `.playwright-cli/`.
2. If an earlier Git commit in your remote repository ever tracked `.dayline-server-data/hub-state.json`, back it up outside the repo, untrack with `git rm -r --cached .dayline-server-data`, and scrub old commits using `git filter-repo --path .dayline-server-data --invert-paths` before force-pushing.
3. Never commit `.dev.vars` or `.env`; only commit `.dev.vars.example` and `.env.example`.
4. Provision secrets in Cloudflare strictly via:
   ```bash
   npx wrangler secret put AUTH_SECRET
   npx wrangler secret put GEMINI_API_KEY
   # Optional:
   npx wrangler secret put TURNSTILE_SECRET_KEY
   ```
