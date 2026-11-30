-- Dayline 2.0 UX Consolidation & Health Tracking Migration (Forward-Only Migration 0003)
-- Compatible with Cloudflare D1 (SQLite) and Node local node:sqlite dev adapter.

CREATE INDEX IF NOT EXISTS idx_sync_entities_user_entity_updated
  ON sync_entities(user_id, entity, updated_at);

CREATE TABLE IF NOT EXISTS health_sync_metadata (
  user_id TEXT NOT NULL,
  source TEXT NOT NULL,
  last_imported_at TEXT,
  record_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, source),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
