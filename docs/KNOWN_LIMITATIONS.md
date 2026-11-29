# Dayline 2.0 — Known Limitations & Scope Boundaries

**Last Updated:** Post-Cloudflare Implementation & Verification

---

## 1. Deployment Prerequisites (User Account Required)

1. **Remote Cloudflare Provisioning Requires User Credentials:**
   - `wrangler.toml` contains placeholder UUIDs (`00000000-0000-0000-0000-000000000000` for `database_id` and `00000000000000000000000000000000` for `CONFIG_KV`) because provisioning live D1, R2, KV, and Queue resources requires authenticating against your Cloudflare account (`npx wrangler login` or `CLOUDFLARE_API_TOKEN`).
   - Follow `docs/DEPLOYMENT.md` to create the resources, replace those IDs in `wrangler.toml`, run `npm run cf:migrate:remote`, set `AUTH_SECRET` and `GEMINI_API_KEY`, and deploy with `npm run cf:deploy`.

2. **Local Development Emulation vs Edge Runtime Features:**
   - During local `npm run dev` (`server.ts` on port `3000`), persistence uses Node 22 `node:sqlite` backed by `.dayline-server-data/dayline.sqlite`, and sync serialization uses a local per-user async mutex rather than a network Durable Object.
   - Real WebSocket live sync (`/api/sync/ws`), R2 object blob writes (`BACKUPS_BUCKET`), Cron Triggers (`* * * * *` and `0 2 * * *`), and Cloudflare Queues (`DAYLINE_QUEUE`) execute in the Worker runtime (`worker/index.ts` / `wrangler dev` / deployed Workers). When WebSockets are unavailable locally (`501`), the client cleanly uses manual and periodic REST pull sync.

---

## 2. Out-of-Scope / Optional Future Extensions

1. **No Client-Side Zero-Knowledge E2EE:**
   - Data is encrypted in transit (HTTPS/TLS) and stored at rest in Cloudflare D1/R2 per-user partitions, allowing server-side AI scheduling, search, reminder cron scheduling, and cross-device conflict detection.
2. **Native iOS / WidgetKit / APNs Push:**
   - The web application is a full installable PWA (`vite-plugin-pwa`). Native Xcode Capacitor iOS wrapper (`apps/ios`), Swift WidgetKit extensions, and APNs/VAPID push subscription registration UI are not included in this web + Worker bundle.
3. **Scheduled AI Calls Require `GEMINI_API_KEY`:**
   - When `GEMINI_API_KEY` is unset, `/api/ai/plan` returns `503` (and manual JSON import remains functional), and `/api/ai/transcribe` returns `503` prompting manual text entry or ChatGPT JSON import.
4. **Upstream Build-Time Dev Advisories:**
   - Build-time `vite-plugin-pwa > workbox-build` transitive dependencies (`glob`, `minimatch`) may appear in static `npm/bun audit` scans; neither executes in browser runtime or Cloudflare Worker bundles.
