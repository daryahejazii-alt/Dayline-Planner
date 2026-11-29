import type { KVNamespace } from '@cloudflare/workers-types';
import type { D1LikeDatabase } from '../types';

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 500_000) return false;
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (salt.length === 0 || expected.length === 0) return false;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expected.length * 8
  );
  return constantTimeEqual(new Uint8Array(derived), expected);
}

export function generateOpaqueToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return toHex(new Uint8Array(digest));
}

export function isSafeHttpUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveCorsOrigin(
  requestOrigin: string | null,
  requestUrl: string,
  allowedOriginsEnv?: string
): string | null {
  if (!requestOrigin) return null;
  try {
    const reqOrigin = new URL(requestUrl).origin;
    if (requestOrigin === reqOrigin) return requestOrigin;
  } catch {
    // ignore malformed URL
  }
  if (!allowedOriginsEnv) return null;
  const allowList = allowedOriginsEnv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowList.includes(requestOrigin)) {
    return requestOrigin;
  }
  return null;
}

export function passesCsrfCheck(req: Request, allowedOriginsEnv?: string): boolean {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return true;
  }
  if (req.headers.get('x-requested-with') === 'Dayline') {
    return true;
  }
  const origin = req.headers.get('origin');
  if (origin && resolveCorsOrigin(origin, req.url, allowedOriginsEnv)) {
    return true;
  }
  const referer = req.headers.get('referer');
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (resolveCorsOrigin(refOrigin, req.url, allowedOriginsEnv)) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export async function verifyTurnstileIfConfigured(
  token: string | undefined,
  secret: string | undefined,
  remoteIp: string | undefined
): Promise<{ ok: boolean; error?: string }> {
  if (!secret || !secret.trim()) {
    return { ok: true };
  }
  if (!token || !token.trim()) {
    return { ok: false, error: 'Verification challenge token is required.' };
  }
  try {
    const body = new URLSearchParams({
      secret: secret.trim(),
      response: token.trim(),
    });
    if (remoteIp) body.set('remoteip', remoteIp);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
    });
    if (!res.ok) {
      return { ok: false, error: 'Turnstile verification service unavailable.' };
    }
    const data = (await res.json()) as { success?: boolean };
    if (!data.success) {
      return { ok: false, error: 'Bot verification failed.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Bot verification network error.' };
  }
}

export async function checkRateLimit(
  db: D1LikeDatabase,
  kv: KVNamespace | undefined,
  bucketKey: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  const nowMs = Date.now();
  const windowMs = windowSeconds * 1000;

  if (kv) {
    try {
      const kvKey = `rl:${bucketKey}`;
      const existing = (await kv.get(kvKey, 'json')) as { count: number; windowStartMs: number } | null;
      if (existing && nowMs - existing.windowStartMs < windowMs) {
        if (existing.count >= limit) {
          return { allowed: false, remaining: 0 };
        }
        const nextCount = existing.count + 1;
        await kv.put(kvKey, JSON.stringify({ count: nextCount, windowStartMs: existing.windowStartMs }), {
          expirationTtl: Math.max(60, windowSeconds),
        });
        return { allowed: true, remaining: Math.max(0, limit - nextCount) };
      }
      await kv.put(kvKey, JSON.stringify({ count: 1, windowStartMs: nowMs }), {
        expirationTtl: Math.max(60, windowSeconds),
      });
      return { allowed: true, remaining: Math.max(0, limit - 1) };
    } catch {
      // Fallback to D1 rate_limits table cleanly
    }
  }

  const row = await db
    .prepare('SELECT count, window_start_ms FROM rate_limits WHERE bucket_key = ?')
    .bind(bucketKey)
    .first<{ count: number; window_start_ms: number }>();

  if (!row || nowMs - row.window_start_ms >= windowMs) {
    await db
      .prepare(
        `INSERT INTO rate_limits (bucket_key, count, window_start_ms)
         VALUES (?, 1, ?)
         ON CONFLICT(bucket_key) DO UPDATE SET count = 1, window_start_ms = excluded.window_start_ms`
      )
      .bind(bucketKey, nowMs)
      .run();
    return { allowed: true, remaining: Math.max(0, limit - 1) };
  }

  if (row.count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  const nextCount = row.count + 1;
  await db
    .prepare('UPDATE rate_limits SET count = ? WHERE bucket_key = ?')
    .bind(nextCount, bucketKey)
    .run();
  return { allowed: true, remaining: Math.max(0, limit - nextCount) };
}
