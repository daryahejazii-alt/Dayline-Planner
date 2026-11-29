# Dayline 2.0 — Database Schema (`/migrations/0001_init.sql`)

All operational user records live in **Cloudflare D1 (SQLite)** strictly partitioned by `user_id`.

## Core Identity & Device Tables

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `users` | Account credentials & profile | `id`, `email` (unique), `password_hash` (`pbkdf2_sha256$100000$...`), `display_name`, `role`, `created_at`, `updated_at` |
| `sessions` | Revocable opaque session tokens | `id`, `user_id` -> `users.id`, `device_id`, `token_hash` (SHA-256), `expires_at`, `revoked_at` |
| `devices` | Multi-device registration & sync cursor | `id`, `user_id`, `label`, `platform`, `last_seq`, `last_seen_at` |
| `rate_limits` | Sliding-window rate limit fallback | `bucket_key`, `count`, `window_reset_at` |

## Synced User Workspace Tables (Partitioned by `user_id`)

- `tasks` (`user_id`, `id`, `date`, `next_fire_at`, `protected`, `status`, `version`, `hlc`, `updated_at`, `deleted_at`, `data_json`)
- `subtasks`, `plans`, `projects`, `tags`, `habits`, `habit_logs`, `recurrence_series`, `recurrence_exceptions`, `focus_sessions`, `reflections`, `season_goals`, `money_entries`, `ai_drafts` — each storing (`user_id`, `id`, `version`, `hlc`, `updated_at`, `deleted_at`, `data_json`) with composite primary key `(user_id, id)` and change-indexing on `(user_id, updated_at)`.
- `user_singletons` (`user_id`, `kind` IN `('moneySettings', 'preferences')`, `version`, `hlc`, `updated_at`, `data_json`).

## Sync Ledger, Conflicts, History & Backups

- `processed_mutations` (`user_id`, `client_mutation_id`, `seq`, `created_at`) — guarantees idempotent push replay.
- `change_log` (`seq` AUTOINCREMENT, `user_id`, `entity`, `entity_id`, `op`, `device_id`, `version`, `hlc`, `payload_json`, `created_at`) — monotonically ordered delta stream powering `/api/sync/pull` and `cursorExpired` detection.
- `sync_conflicts` (`user_id`, `id`, `entity`, `entity_id`, `local_version_json`, `remote_version_json`, `conflicted_fields_json`, `resolved`, `resolution`, `created_at`).
- `record_history` (`user_id`, `id`, `entity`, `entity_id`, `source`, `snapshot_json`, `created_at`) — preserves audit trail before conflict overwrite or deletion.
- `backups` (`user_id`, `id`, `kind`, `r2_key`, `checksum`, `schema_version`, `record_count`, `size_bytes`, `created_at`) — metadata index paired with JSON payloads in R2 bucket `BACKUPS_BUCKET`.
