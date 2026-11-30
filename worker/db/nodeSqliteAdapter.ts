import fs from 'fs';
import path from 'path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { D1LikeDatabase, D1LikeStatement } from '../types';

/**
 * Node 22 built-in SQLite adapter implementing the exact D1LikeDatabase contract
 * for local development on port 3000 and automated integration tests.
 * Never imported by worker/index.ts.
 */
class NodeSqliteStatement implements D1LikeStatement {
  private boundValues: SQLInputValue[] = [];

  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string
  ) {}

  bind(...values: unknown[]): D1LikeStatement {
    const next = new NodeSqliteStatement(this.db, this.sql);
    next.boundValues = values.map((v) => (v === undefined ? null : (v as SQLInputValue)));
    return next;
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.boundValues) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (column) {
      return (row[column] as T) ?? null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> {
    const trimmed = this.sql.trim().toUpperCase();
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA') || trimmed.startsWith('WITH')) {
      const rows = this.db.prepare(this.sql).all(...this.boundValues) as T[];
      return { results: rows, success: true };
    }
    this.db.prepare(this.sql).run(...this.boundValues);
    return { results: [], success: true };
  }

  async run(): Promise<{ success: boolean; meta: { changes: number; last_row_id?: number } }> {
    const res = this.db.prepare(this.sql).run(...this.boundValues);
    return {
      success: true,
      meta: {
        changes: Number(res.changes ?? 0),
        last_row_id: Number(res.lastInsertRowid ?? 0),
      },
    };
  }
}

export interface MigrationFile {
  name: string;
  sql: string;
}

export function loadMigrationsFromDir(migrationsDir: string): MigrationFile[] {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
  return files.map((name) => ({
    name,
    sql: fs.readFileSync(path.join(migrationsDir, name), 'utf-8'),
  }));
}

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.split('\n').every((line) => line.trim() === '' || line.trim().startsWith('--')));
}

export function createNodeSqliteD1Adapter(
  dbPath: string,
  schemaInput: string | MigrationFile[]
): {
  db: D1LikeDatabase;
  close: () => void;
} {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  if (typeof schemaInput === 'string') {
    sqlite.exec(schemaInput);
  } else {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS _applied_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);
    const appliedRows = sqlite.prepare('SELECT name FROM _applied_migrations').all() as Array<{ name: string }>;
    const applied = new Set(appliedRows.map((r) => r.name));
    for (const mig of schemaInput) {
      if (applied.has(mig.name)) continue;
      for (const stmt of splitSqlStatements(mig.sql)) {
        try {
          sqlite.exec(`${stmt};`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          // Existing local SQLite DB created before _applied_migrations tracking may already have columns/tables
          if (!/duplicate column name/i.test(msg)) {
            throw err;
          }
        }
      }
      sqlite
        .prepare('INSERT OR IGNORE INTO _applied_migrations (name, applied_at) VALUES (?, ?)')
        .run(mig.name, new Date().toISOString());
    }
  }

  const db: D1LikeDatabase = {
    prepare(sql: string): D1LikeStatement {
      return new NodeSqliteStatement(sqlite, sql);
    },
    async batch<T = unknown>(statements: D1LikeStatement[]): Promise<Array<{ results: T[]; success: boolean }>> {
      sqlite.exec('BEGIN IMMEDIATE;');
      try {
        const out: Array<{ results: T[]; success: boolean }> = [];
        for (const stmt of statements) {
          out.push(await stmt.all<T>());
        }
        sqlite.exec('COMMIT;');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      }
    },
    async exec(sql: string): Promise<void> {
      sqlite.exec(sql);
    },
  };

  return {
    db,
    close: () => sqlite.close(),
  };
}
