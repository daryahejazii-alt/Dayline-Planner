-- Dayline 2.0 Cloudflare D1 Initial Schema (Forward-Only Migration 0001)
-- Compatible with Cloudflare D1 (SQLite) and Node local node:sqlite dev adapter.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT 'Dayline User',
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  device_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);

CREATE TABLE IF NOT EXISTS devices (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'web',
  last_sync_at TEXT,
  last_seq INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('web_push', 'apns')),
  endpoint_or_token TEXT NOT NULL,
  p256dh TEXT,
  auth_secret TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id, deleted_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS hub_cursors (
  user_id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL DEFAULT 0,
  min_retained_seq INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS processed_mutations (
  user_id TEXT NOT NULL,
  client_mutation_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, client_mutation_id)
);

CREATE TABLE IF NOT EXISTS changes (
  user_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  op TEXT NOT NULL,
  hlc TEXT NOT NULL,
  device_id TEXT NOT NULL,
  client_mutation_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  ts TEXT NOT NULL,
  PRIMARY KEY (user_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_changes_user_seq ON changes(user_id, seq);

-- Synced Planning & Workspace Entities (strictly partitioned by user_id)
CREATE TABLE IF NOT EXISTS tasks (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  scheduled_date TEXT,
  deadline TEXT,
  start_time TEXT,
  end_time TEXT,
  reminder_time TEXT,
  next_fire_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  protected INTEGER NOT NULL DEFAULT 0,
  series_id TEXT,
  occurrence_date TEXT,
  legacy_id TEXT,
  migration_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  hlc TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  payload_json TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, scheduled_date, deleted_at);
CREATE INDEX IF NOT EXISTS idx_tasks_reminders ON tasks(next_fire_at, status, deleted_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_series_occ ON tasks(user_id, series_id, occurrence_date) WHERE series_id IS NOT NULL AND occurrence_date IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_legacy ON tasks(user_id, legacy_id) WHERE legacy_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS sync_entities (
  user_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  hlc TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  payload_json TEXT NOT NULL,
  PRIMARY KEY (user_id, entity, id)
);
CREATE INDEX IF NOT EXISTS idx_sync_entities_lookup ON sync_entities(user_id, entity, deleted_at);

CREATE TABLE IF NOT EXISTS user_singletons (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  hlc TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS sync_conflicts (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  entity_title TEXT NOT NULL,
  field TEXT NOT NULL,
  local_value TEXT NOT NULL,
  remote_value TEXT NOT NULL,
  resolved_with TEXT NOT NULL DEFAULT 'unresolved',
  detected_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_conflicts_user ON sync_conflicts(user_id, resolved_with);

CREATE TABLE IF NOT EXISTS record_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  hlc TEXT NOT NULL,
  device_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  recorded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_lookup ON record_history(user_id, entity, entity_id, recorded_at);

CREATE TABLE IF NOT EXISTS ai_drafts (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  summary TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS attachments (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS backups (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('manual', 'nightly')),
  r2_key TEXT NOT NULL,
  checksum TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  record_count INTEGER NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS migrations (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  source_version TEXT NOT NULL,
  r2_key TEXT,
  status TEXT NOT NULL,
  counts_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  rolled_back_at TEXT,
  PRIMARY KEY (user_id, id)
);
