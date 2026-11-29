import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type { D1LikeDatabase, D1LikeStatement } from '../types';

class CloudflareD1StatementWrapper implements D1LikeStatement {
  constructor(private readonly stmt: D1PreparedStatement) {}

  bind(...values: unknown[]): D1LikeStatement {
    return new CloudflareD1StatementWrapper(this.stmt.bind(...values));
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    if (column) {
      return (await this.stmt.first<T>(column)) ?? null;
    }
    return (await this.stmt.first<T>()) ?? null;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> {
    const res = await this.stmt.all<T>();
    return { results: res.results ?? [], success: Boolean(res.success) };
  }

  async run(): Promise<{ success: boolean; meta: { changes: number; last_row_id?: number } }> {
    const res = await this.stmt.run();
    return {
      success: Boolean(res.success),
      meta: {
        changes: res.meta?.changes ?? 0,
        last_row_id: res.meta?.last_row_id,
      },
    };
  }
}

export function wrapCloudflareD1(db: D1Database): D1LikeDatabase {
  return {
    prepare(sql: string): D1LikeStatement {
      return new CloudflareD1StatementWrapper(db.prepare(sql));
    },
    async batch<T = unknown>(statements: D1LikeStatement[]): Promise<Array<{ results: T[]; success: boolean }>> {
      const results: Array<{ results: T[]; success: boolean }> = [];
      for (const s of statements) {
        results.push(await s.all<T>());
      }
      return results;
    },
    async exec(sql: string): Promise<void> {
      await db.exec(sql);
    },
  };
}
