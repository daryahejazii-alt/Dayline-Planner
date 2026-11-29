# Dayline 2.0 — Cloudflare Deployment Guide

This application uses **Cloudflare Workers** + **Static Assets (`dist/`)** + **Hono** + **D1** + **Durable Objects (`UserHubDO`)** + **R2** + **KV** + **Cloudflare Queues** + **Cron Triggers**.

---

## 1. Prerequisites

- Node.js `>= 22` and npm
- A Cloudflare account (`Workers Paid` plan is required only if using Cloudflare Queues & Durable Objects in production; Workers Free supports D1 & KV, while Durable Objects SQLite + Queues availability depends on your Cloudflare plan tier).
- Authenticate Wrangler CLI:
  ```bash
  npx wrangler login
  ```

---

## 2. Create Cloudflare Resources

Run each creation command once and copy the returned resource IDs into `wrangler.toml`:

1. **D1 Database:**
   ```bash
   npx wrangler d1 create dayline-db
   ```
   Copy `database_id` into `[[d1_databases]]` inside `wrangler.toml`.

2. **KV Namespace (Rate Limiting & Edge Config):**
   ```bash
   npx wrangler kv namespace create dayline-config
   ```
   Copy `id` into `[[kv_namespaces]]` inside `wrangler.toml`.

3. **R2 Bucket (Cloud Backups):**
   ```bash
   npx wrangler r2 bucket create dayline-backups
   ```

4. **Cloudflare Queues (Async Reminders & Purge):**
   ```bash
   npx wrangler queues create dayline-jobs
   ```

---

## 3. Configure Environment Variables & Secrets

1. Update `ALLOWED_ORIGINS` in `wrangler.toml` (`[vars]`) to include your production domain (e.g., `"https://dayline.yourdomain.com,https://dayline-api.<subdomain>.workers.dev"`).
2. Set production secrets cleanly via Wrangler (never commit secrets into `wrangler.toml` or `.dev.vars`):
   ```bash
   npx wrangler secret put AUTH_SECRET
   npx wrangler secret put GEMINI_API_KEY
   # Optional Cloudflare Turnstile anti-bot verification:
   npx wrangler secret put TURNSTILE_SECRET_KEY
   ```

For local Cloudflare emulation (`npm run cf:dev`), copy `.dev.vars.example` to `.dev.vars` and fill in test values.

---

## 4. Run Database Migrations

- **Local D1 (Wrangler dev):**
  ```bash
  npm run cf:migrate:local
  ```
- **Production Remote D1:**
  ```bash
  npm run cf:migrate:remote
  ```

---

## 5. Build & Deploy

```bash
npm run build
npm run cf:deploy
```

This builds the Vite PWA frontend into `dist/` and deploys both `worker/index.ts` and static `dist/` assets together via `wrangler.toml` (`[assets]`).

### GitHub Actions CI/CD

`.github/workflows/deploy-cloudflare.yml` is ready for automated CI testing, D1 migration (`wrangler d1 migrations apply`), and deployment. Add these repository secrets in GitHub Settings:
- `CLOUDFLARE_API_TOKEN` (with Workers, D1, R2, KV, Queues edit permissions)
- `CLOUDFLARE_ACCOUNT_ID`
