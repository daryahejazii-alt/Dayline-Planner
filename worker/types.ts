import type {
  D1Database,
  DurableObjectNamespace,
  Fetcher,
  KVNamespace,
  Queue,
  R2Bucket,
} from '@cloudflare/workers-types';

export interface D1LikeStatement {
  bind(...values: unknown[]): D1LikeStatement;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
  run(): Promise<{ success: boolean; meta: { changes: number; last_row_id?: number } }>;
}

export interface D1LikeDatabase {
  prepare(sql: string): D1LikeStatement;
  batch<T = unknown>(statements: D1LikeStatement[]): Promise<Array<{ results: T[]; success: boolean }>>;
  exec(sql: string): Promise<void>;
}

export interface Env {
  DB: D1Database;
  USER_HUB?: DurableObjectNamespace;
  BACKUPS_BUCKET?: R2Bucket;
  CONFIG_KV?: KVNamespace;
  DAYLINE_QUEUE?: Queue;
  ASSETS?: Fetcher;
  APP_ENV?: string;
  SOFT_DELETE_RETENTION_DAYS?: string;
  GEMINI_API_KEY?: string;
  AUTH_SECRET?: string;
  ALLOWED_ORIGINS?: string;
  TURNSTILE_SECRET_KEY?: string;
  AI_GATEWAY_BASE_URL?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
}

export interface AuthContext {
  userId: string;
  email: string;
  displayName: string;
  role: string;
  deviceId: string;
  sessionId: string;
}

export interface QueueMessagePayload {
  kind: 'nightly_backup' | 'send_reminder' | 'purge_soft_deletes';
  userId?: string;
  taskId?: string;
  title?: string;
  scheduledAt?: string;
}

export interface AppBindings {
  DB_LIKE?: D1LikeDatabase;
  LEGACY_HUB_STATE_JSON?: string;
  VERIFY_GOOGLE_TOKEN?: (token: string) => Promise<{
    sub: string;
    email: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  } | null>;
  AI_CLIENT_FACTORY?: (apiKey: string, gatewayUrl?: string) => {
    models: {
      generateContent: (params: Record<string, unknown>) => Promise<{ text?: string }>;
      generateContentStream?: (params: Record<string, unknown>) => Promise<AsyncIterable<{ text?: string }>>;
    };
  };
}
