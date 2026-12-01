import { Hono, type Context } from 'hono';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { DaylineStoreSchema, OutboxMutationSchema } from '../src/schema/dayline';
import { computeSha256Checksum } from '../src/core/syncEngine';
import { wrapCloudflareD1 } from './db/d1Adapter';
import {
  claimLegacyHubState,
  createEmailOtp,
  createSession,
  createUser,
  findUserByEmail,
  findUserByGoogleSub,
  getAIDraftFromDb,
  getAuthContextByTokenHash,
  getFullSnapshot,
  getProtectedAndDoneTaskIds,
  getSyncChangesSince,
  linkGoogleSubToUser,
  listUserBackups,
  listUserDevices,
  processSyncPush,
  recordBackupMetadata,
  resolveConflictInDb,
  revokeSessionById,
  saveAIDraftInDb,
  softDeleteDevice,
  upsertDevice,
  verifyEmailOtpRecord,
} from './db/repository';
import {
  checkRateLimit,
  generateOpaqueToken,
  hashPassword,
  isSafeHttpUrl,
  passesCsrfCheck,
  resolveCorsOrigin,
  sha256Hex,
  verifyPassword,
  verifyTurnstileIfConfigured,
} from './security/cryptoAndGuards';
import type { AppBindings, AuthContext, D1LikeDatabase, Env } from './types';

export type WorkerEnv = Env & AppBindings;

type HonoVariables = {
  auth?: AuthContext;
  db: D1LikeDatabase;
};

const SESSION_COOKIE_NAME = 'dayline_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// In-process per-user lock when running outside Cloudflare Durable Objects (Node dev / unit tests)
const localUserLocks = new Map<string, Promise<unknown>>();
function runWithLocalUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const prev = localUserLocks.get(userId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  localUserLocks.set(
    userId,
    next.finally(() => {
      if (localUserLocks.get(userId) === next) {
        localUserLocks.delete(userId);
      }
    })
  );
  return next;
}

function getDbFromEnv(env: WorkerEnv): D1LikeDatabase {
  if (env.DB_LIKE) return env.DB_LIKE;
  return wrapCloudflareD1(env.DB);
}

function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

function buildSessionCookie(requestUrl: string, token: string, maxAgeSeconds: number): string {
  let isHttps = false;
  try {
    isHttps = new URL(requestUrl).protocol === 'https:';
  } catch {
    isHttps = false;
  }
  const value = encodeURIComponent(token);
  if (isHttps) {
    return `${SESSION_COOKIE_NAME}=${value}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${maxAgeSeconds}`;
  }
  return `${SESSION_COOKIE_NAME}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}

function extractSessionToken(c: Context<{ Bindings: WorkerEnv; Variables: HonoVariables }>): string | null {
  const authHeader = c.req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }
  return parseCookieHeader(c.req.header('cookie'), SESSION_COOKIE_NAME);
}

const RegisterSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(80).optional(),
  deviceId: z.string().min(1).max(80).optional(),
  deviceName: z.string().min(1).max(80).optional(),
  turnstileToken: z.string().optional(),
});

const LoginSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(1).max(128),
  deviceId: z.string().min(1).max(80).optional(),
  deviceName: z.string().min(1).max(80).optional(),
  turnstileToken: z.string().optional(),
});

const EmailOtpStartSchema = z.object({
  email: z.string().email().max(180),
  turnstileToken: z.string().optional(),
});

const EmailOtpVerifySchema = z.object({
  email: z.string().email().max(180),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
  displayName: z.string().min(1).max(80).optional(),
  deviceId: z.string().min(1).max(80).optional(),
  deviceName: z.string().min(1).max(80).optional(),
});

const GoogleAuthSchema = z.object({
  googleAccessToken: z.string().min(10).max(4096),
  confirmCreate: z.boolean().default(false),
  deviceId: z.string().min(1).max(80).optional(),
  deviceName: z.string().min(1).max(80).optional(),
});

const SyncPushRequestSchema = z.object({
  deviceId: z.string().min(1).max(80),
  mutations: z.array(OutboxMutationSchema).max(200),
});

const ConflictResolveSchema = z.object({
  choice: z.enum(['local', 'remote']),
});

const BackupCreateSchema = z.object({
  kind: z.enum(['manual', 'nightly']).default('manual'),
  store: DaylineStoreSchema,
});

const AIPlanRequestSchema = z.object({
  todayIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  capacityMinutes: z.number().int().min(30).max(960),
  energyLevel: z.number().int().min(1).max(5).default(3),
  goalPrompt: z.string().max(1500).optional(),
  language: z.enum(['en', 'fa']).default('en'),
  protectedBlocks: z
    .array(
      z.object({
        label: z.string(),
        startTime: z.string(),
        endTime: z.string(),
        domain: z.string().optional(),
      })
    )
    .optional(),
  tasks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      scheduledDate: z.string().nullable(),
      deadline: z.string().nullable(),
      estimatedMinutes: z.number(),
      priority: z.string(),
      status: z.string(),
      protected: z.boolean(),
      kind: z.string().optional(),
      isHardDeadline: z.boolean().optional(),
    })
  ),
});

const AITranscribeRequestSchema = z.object({
  audioBase64: z.string().min(10).max(15_000_000),
  mimeType: z.string().min(3).max(80).default('audio/webm'),
  languageHint: z.enum(['en', 'fa', 'auto']).optional(),
  language: z.enum(['en', 'fa', 'auto']).optional(),
});

export function createDaylineApp() {
  const app = new Hono<{ Bindings: WorkerEnv; Variables: HonoVariables }>();

  // Security Headers + Strict CORS Allowlist
  app.use('*', async (c, next) => {
    const db = getDbFromEnv(c.env);
    c.set('db', db);

    const reqOrigin = c.req.header('origin') ?? null;
    const allowedOrigin = resolveCorsOrigin(reqOrigin, c.req.url, c.env.ALLOWED_ORIGINS);
    if (allowedOrigin) {
      c.header('Access-Control-Allow-Origin', allowedOrigin);
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      c.header('Vary', 'Origin');
    }

    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204);
    }

    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Permissions-Policy', 'microphone=(self), geolocation=()');
  });

  // Auth extraction middleware (non-blocking until requireAuth runs)
  app.use('/api/*', async (c, next) => {
    const token = extractSessionToken(c);
    if (token) {
      const tokenHash = await sha256Hex(token);
      const auth = await getAuthContextByTokenHash(c.get('db'), tokenHash, new Date().toISOString());
      if (auth) {
        c.set('auth', auth);
      }
    }
    await next();
  });

  const requireAuth = async (c: Context<{ Bindings: WorkerEnv; Variables: HonoVariables }>): Promise<AuthContext | Response> => {
    const auth = c.get('auth');
    if (!auth) {
      return c.json({ error: 'Authentication required.' }, 401);
    }
    const method = c.req.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      if (!passesCsrfCheck(c.req.raw, c.env.ALLOWED_ORIGINS)) {
        return c.json({ error: 'CSRF check failed for mutating request.' }, 403);
      }
    }
    return auth;
  };

  // ---------- Health ----------
  app.get('/api/health', (c) => {
    return c.json({
      status: 'ok',
      runtime: c.env.USER_HUB ? 'cloudflare-workers' : 'node-sqlite',
      env: c.env.APP_ENV ?? 'development',
    });
  });

  // ---------- Authentication ----------
  app.post('/api/auth/register', async (c) => {
    const clientIp = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local';
    const rl = await checkRateLimit(c.get('db'), c.env.CONFIG_KV, `auth-reg:${clientIp}`, 15, 60);
    if (!rl.allowed) {
      return c.json({ error: 'Too many registration attempts. Please try again shortly.' }, 429);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' }, 400);
    }

    const { email, password, displayName, deviceId, deviceName, turnstileToken } = parsed.data;
    const turnstile = await verifyTurnstileIfConfigured(turnstileToken, c.env.TURNSTILE_SECRET_KEY, clientIp);
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error ?? 'Bot check failed.' }, 400);
    }

    const db = c.get('db');
    const existing = await findUserByEmail(db, email);
    if (existing) {
      return c.json({ error: 'An account with this email already exists.' }, 409);
    }

    const nowIso = new Date().toISOString();
    const userId = `usr-${crypto.randomUUID()}`;
    const passwordHash = await hashPassword(password);
    await createUser(db, {
      id: userId,
      email,
      passwordHash,
      displayName: displayName ?? email.split('@')[0],
      nowIso,
    });

    const resolvedDeviceId = deviceId ?? `web-${crypto.randomUUID().slice(0, 8)}`;
    await upsertDevice(db, {
      userId,
      deviceId: resolvedDeviceId,
      name: deviceName ?? 'Web Browser',
      platform: 'web',
      nowIso,
    });

    const rawToken = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    await createSession(db, {
      id: `ses-${crypto.randomUUID()}`,
      userId,
      tokenHash,
      deviceId: resolvedDeviceId,
      expiresAt,
      nowIso,
    });

    c.header('Set-Cookie', buildSessionCookie(c.req.url, rawToken, Math.floor(SESSION_TTL_MS / 1000)));
    return c.json(
      {
        user: {
          id: userId,
          email: email.trim().toLowerCase(),
          displayName: displayName?.trim() || email.split('@')[0],
          role: 'user',
        },
        deviceId: resolvedDeviceId,
        token: rawToken,
      },
      201
    );
  });

  app.post('/api/auth/login', async (c) => {
    const clientIp = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local';
    const rl = await checkRateLimit(c.get('db'), c.env.CONFIG_KV, `auth-login:${clientIp}`, 25, 60);
    if (!rl.allowed) {
      return c.json({ error: 'Too many login attempts. Please wait a minute.' }, 429);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Valid email and password are required.' }, 400);
    }

    const { email, password, deviceId, deviceName, turnstileToken } = parsed.data;
    const turnstile = await verifyTurnstileIfConfigured(turnstileToken, c.env.TURNSTILE_SECRET_KEY, clientIp);
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error ?? 'Bot check failed.' }, 400);
    }

    const db = c.get('db');
    const user = await findUserByEmail(db, email);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return c.json({ error: 'Invalid email or password.' }, 401);
    }

    const nowIso = new Date().toISOString();
    const resolvedDeviceId = deviceId ?? `web-${crypto.randomUUID().slice(0, 8)}`;
    await upsertDevice(db, {
      userId: user.id,
      deviceId: resolvedDeviceId,
      name: deviceName ?? 'Web Browser',
      platform: 'web',
      nowIso,
    });

    const rawToken = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    await createSession(db, {
      id: `ses-${crypto.randomUUID()}`,
      userId: user.id,
      tokenHash,
      deviceId: resolvedDeviceId,
      expiresAt,
      nowIso,
    });

    c.header('Set-Cookie', buildSessionCookie(c.req.url, rawToken, Math.floor(SESSION_TTL_MS / 1000)));
    return c.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        role: user.role,
      },
      deviceId: resolvedDeviceId,
      token: rawToken,
    });
  });

  app.post('/api/auth/email/start', async (c) => {
    const clientIp = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local';
    const rl = await checkRateLimit(c.get('db'), c.env.CONFIG_KV, `auth-otp-start:${clientIp}`, 10, 60);
    if (!rl.allowed) {
      return c.json({ error: 'Too many code requests. Please wait a minute.' }, 429);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = EmailOtpStartSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Valid email address is required.' }, 400);
    }

    const turnstile = await verifyTurnstileIfConfigured(parsed.data.turnstileToken, c.env.TURNSTILE_SECRET_KEY, clientIp);
    if (!turnstile.ok) {
      return c.json({ error: turnstile.error ?? 'Bot check failed.' }, 400);
    }

    const bytes = new Uint32Array(1);
    crypto.getRandomValues(bytes);
    const code = String((bytes[0] % 900000) + 100000);
    const normEmail = parsed.data.email.trim().toLowerCase();
    const codeHash = await sha256Hex(`${normEmail}:${code}:${c.env.AUTH_SECRET ?? 'dayline-otp'}`);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await createEmailOtp(c.get('db'), {
      id: `otp-${crypto.randomUUID()}`,
      email: normEmail,
      codeHash,
      expiresAt,
      nowIso,
    });

    if (c.env.RESEND_API_KEY) {
      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${c.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: c.env.RESEND_FROM_EMAIL || 'Dayline <noreply@dayline.app>',
            to: [normEmail],
            subject: 'Your Dayline verification code',
            text: `Your Dayline 6-digit verification code is ${code}. It expires in 10 minutes.`,
          }),
        });
        return c.json({ ok: true, delivery: 'email' });
      } catch {
        return c.json({ error: 'Could not deliver verification email.' }, 502);
      }
    }

    const appEnv = c.env.APP_ENV ?? 'development';
    if (appEnv === 'development' || appEnv === 'test') {
      return c.json({ ok: true, delivery: 'dev_preview', devCode: code });
    }
    return c.json({ error: 'Email delivery service is not configured on the server.' }, 503);
  });

  app.post('/api/auth/email/verify', async (c) => {
    const clientIp = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local';
    const rl = await checkRateLimit(c.get('db'), c.env.CONFIG_KV, `auth-otp-verify:${clientIp}`, 20, 60);
    if (!rl.allowed) {
      return c.json({ error: 'Too many verification attempts. Please wait a minute.' }, 429);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = EmailOtpVerifySchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? 'Valid email and 6-digit code are required.' }, 400);
    }

    const normEmail = parsed.data.email.trim().toLowerCase();
    const codeHash = await sha256Hex(`${normEmail}:${parsed.data.code}:${c.env.AUTH_SECRET ?? 'dayline-otp'}`);
    const nowIso = new Date().toISOString();
    const db = c.get('db');

    const check = await verifyEmailOtpRecord(db, { email: normEmail, codeHash, nowIso });
    if (!check.ok) {
      return c.json({ error: check.error ?? 'Invalid code.' }, 401);
    }

    let user = await findUserByEmail(db, normEmail);
    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      const newId = `usr-${crypto.randomUUID()}`;
      await createUser(db, {
        id: newId,
        email: normEmail,
        passwordHash: '!oauth-otp-only',
        displayName: parsed.data.displayName?.trim() || normEmail.split('@')[0],
        emailVerifiedAt: nowIso,
        nowIso,
      });
      user = await findUserByEmail(db, normEmail);
    }
    if (!user) {
      return c.json({ error: 'Could not initialize user account.' }, 500);
    }

    const resolvedDeviceId = parsed.data.deviceId ?? `web-${crypto.randomUUID().slice(0, 8)}`;
    await upsertDevice(db, {
      userId: user.id,
      deviceId: resolvedDeviceId,
      name: parsed.data.deviceName ?? 'Web Browser',
      platform: 'web',
      nowIso,
    });

    const rawToken = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    await createSession(db, {
      id: `ses-${crypto.randomUUID()}`,
      userId: user.id,
      tokenHash,
      deviceId: resolvedDeviceId,
      expiresAt,
      nowIso,
    });

    c.header('Set-Cookie', buildSessionCookie(c.req.url, rawToken, Math.floor(SESSION_TTL_MS / 1000)));
    return c.json({
      isNewUser,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        role: user.role,
      },
      deviceId: resolvedDeviceId,
      token: rawToken,
    });
  });

  app.post('/api/auth/google', async (c) => {
    const clientIp = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local';
    const rl = await checkRateLimit(c.get('db'), c.env.CONFIG_KV, `auth-google:${clientIp}`, 25, 60);
    if (!rl.allowed) {
      return c.json({ error: 'Too many Google Sign-In requests.' }, 429);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = GoogleAuthSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Valid Google access token is required.' }, 400);
    }

    let profile: { sub: string; email: string; email_verified?: boolean; name?: string; picture?: string } | null = null;
    if (c.env.VERIFY_GOOGLE_TOKEN) {
      profile = await c.env.VERIFY_GOOGLE_TOKEN(parsed.data.googleAccessToken);
    } else {
      const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${parsed.data.googleAccessToken}` },
      });
      if (resp.ok) {
        profile = (await resp.json()) as {
          sub: string;
          email: string;
          email_verified?: boolean;
          name?: string;
          picture?: string;
        };
      }
    }

    if (!profile?.sub || !profile?.email || profile.email_verified === false) {
      return c.json({ error: 'Could not verify a confirmed Google email account.' }, 401);
    }

    const db = c.get('db');
    const nowIso = new Date().toISOString();
    const normEmail = profile.email.trim().toLowerCase();

    let user = await findUserByGoogleSub(db, profile.sub);
    if (!user) {
      const existingByEmail = await findUserByEmail(db, normEmail);
      if (existingByEmail) {
        await linkGoogleSubToUser(db, {
          userId: existingByEmail.id,
          googleSub: profile.sub,
          avatarUrl: profile.picture ?? null,
          nowIso,
        });
        user = await findUserByEmail(db, normEmail);
      } else {
        if (!parsed.data.confirmCreate) {
          return c.json({
            requiresConfirmation: true,
            email: normEmail,
            displayName: profile.name?.trim() || normEmail.split('@')[0],
            avatarUrl: profile.picture ?? null,
          });
        }
        const newId = `usr-${crypto.randomUUID()}`;
        await createUser(db, {
          id: newId,
          email: normEmail,
          passwordHash: '!oauth-otp-only',
          displayName: profile.name?.trim() || normEmail.split('@')[0],
          googleSub: profile.sub,
          avatarUrl: profile.picture ?? null,
          emailVerifiedAt: nowIso,
          nowIso,
        });
        user = await findUserByEmail(db, normEmail);
      }
    }

    if (!user) {
      return c.json({ error: 'Could not resolve user account.' }, 500);
    }

    const resolvedDeviceId = parsed.data.deviceId ?? `web-${crypto.randomUUID().slice(0, 8)}`;
    await upsertDevice(db, {
      userId: user.id,
      deviceId: resolvedDeviceId,
      name: parsed.data.deviceName ?? 'Web Browser',
      platform: 'web',
      nowIso,
    });

    const rawToken = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    await createSession(db, {
      id: `ses-${crypto.randomUUID()}`,
      userId: user.id,
      tokenHash,
      deviceId: resolvedDeviceId,
      expiresAt,
      nowIso,
    });

    c.header('Set-Cookie', buildSessionCookie(c.req.url, rawToken, Math.floor(SESSION_TTL_MS / 1000)));
    return c.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        role: user.role,
      },
      deviceId: resolvedDeviceId,
      token: rawToken,
    });
  });

  app.post('/api/auth/logout', async (c) => {
    const auth = c.get('auth');
    if (auth) {
      await revokeSessionById(c.get('db'), auth.sessionId, new Date().toISOString());
    }
    c.header('Set-Cookie', buildSessionCookie(c.req.url, '', 0));
    return c.json({ ok: true });
  });

  app.get('/api/auth/me', async (c) => {
    const auth = c.get('auth');
    if (!auth) {
      return c.json({ authenticated: false, user: null, legacyClaimAvailable: Boolean(c.env.LEGACY_HUB_STATE_JSON) });
    }
    return c.json({
      authenticated: true,
      user: {
        id: auth.userId,
        email: auth.email,
        displayName: auth.displayName,
        role: auth.role,
      },
      deviceId: auth.deviceId,
      legacyClaimAvailable: Boolean(c.env.LEGACY_HUB_STATE_JSON),
    });
  });

  app.get('/api/auth/devices', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const devices = await listUserDevices(c.get('db'), authOrResp.userId);
    return c.json({ devices });
  });

  app.delete('/api/auth/devices/:id', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const targetId = c.req.param('id');
    const deleted = await softDeleteDevice(c.get('db'), authOrResp.userId, targetId, new Date().toISOString());
    if (!deleted) {
      return c.json({ error: 'Device not found.' }, 404);
    }
    return c.json({ ok: true });
  });

  // ---------- Authenticated Multi-Device Sync ----------
  app.post('/api/sync/push', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;

    const body = await c.req.json().catch(() => null);
    const parsed = SyncPushRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid sync request payload.' }, 400);
    }

    const { deviceId, mutations } = parsed.data;
    if (c.env.USER_HUB) {
      const stub = c.env.USER_HUB.get(c.env.USER_HUB.idFromName(authOrResp.userId));
      const doResp = await stub.fetch('https://hub.internal/internal/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: authOrResp.userId, deviceId, mutations }),
      });
      const result = await doResp.json();
      return c.json(result, doResp.status as 200 | 400);
    }

    const result = await runWithLocalUserLock(authOrResp.userId, () =>
      processSyncPush(c.get('db'), authOrResp.userId, deviceId, mutations, new Date().toISOString())
    );
    return c.json(result);
  });

  app.get('/api/sync/pull', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const since = Math.max(0, Number(c.req.query('since') ?? 0) || 0);
    const pullData = await getSyncChangesSince(c.get('db'), authOrResp.userId, since);
    return c.json(pullData);
  });

  app.get('/api/sync/snapshot', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const snapshot = await getFullSnapshot(c.get('db'), authOrResp.userId);
    return c.json(snapshot);
  });

  app.post('/api/sync/conflicts/:id/resolve', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const body = await c.req.json().catch(() => null);
    const parsed = ConflictResolveSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid resolution choice.' }, 400);
    }
    const conflictId = c.req.param('id');

    if (c.env.USER_HUB) {
      const stub = c.env.USER_HUB.get(c.env.USER_HUB.idFromName(authOrResp.userId));
      const doResp = await stub.fetch('https://hub.internal/internal/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: authOrResp.userId, conflictId, choice: parsed.data.choice }),
      });
      return c.json(await doResp.json(), doResp.status as 200 | 404);
    }

    const res = await runWithLocalUserLock(authOrResp.userId, () =>
      resolveConflictInDb(c.get('db'), authOrResp.userId, conflictId, parsed.data.choice, new Date().toISOString())
    );
    if (!res.ok) return c.json({ error: res.error }, 404);
    return c.json(res);
  });

  app.post('/api/sync/claim-legacy', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const raw = c.env.LEGACY_HUB_STATE_JSON;
    if (!raw) {
      return c.json({ importedTasks: 0, message: 'No legacy server hub state available.' });
    }
    const res = await runWithLocalUserLock(authOrResp.userId, () =>
      claimLegacyHubState(c.get('db'), authOrResp.userId, authOrResp.deviceId, raw, new Date().toISOString())
    );
    return c.json(res);
  });

  app.get('/api/sync/ws', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    if (!c.env.USER_HUB) {
      return c.json({ error: 'Live WebSocket hub requires Cloudflare Durable Objects runtime.' }, 501);
    }
    const stub = c.env.USER_HUB.get(c.env.USER_HUB.idFromName(authOrResp.userId));
    const doResp = await stub.fetch(
      new Request('https://hub.internal/ws', {
        method: c.req.raw.method,
        headers: c.req.raw.headers,
      }) as unknown as Parameters<typeof stub.fetch>[0]
    );
    return doResp as unknown as Response;
  });

  // ---------- Cloud Backups (R2 + D1 Metadata) ----------
  app.post('/api/backups', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const body = await c.req.json().catch(() => null);
    const parsed = BackupCreateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid backup snapshot payload.' }, 400);
    }

    const nowIso = new Date().toISOString();
    const id = `bak-${crypto.randomUUID()}`;
    const payloadStr = JSON.stringify(parsed.data.store);
    const checksum = await computeSha256Checksum(parsed.data.store);
    const r2Key = `backups/${authOrResp.userId}/${id}.json`;

    if (c.env.BACKUPS_BUCKET) {
      await c.env.BACKUPS_BUCKET.put(r2Key, payloadStr, {
        httpMetadata: { contentType: 'application/json' },
      });
    }

    const recordCount =
      parsed.data.store.tasks.length +
      parsed.data.store.plans.length +
      parsed.data.store.projects.length +
      parsed.data.store.habits.length +
      parsed.data.store.moneyEntries.length;

    await recordBackupMetadata(c.get('db'), {
      userId: authOrResp.userId,
      id,
      kind: parsed.data.kind,
      r2Key,
      checksum,
      schemaVersion: parsed.data.store.schemaVersion,
      recordCount,
      sizeBytes: new TextEncoder().encode(payloadStr).byteLength,
      nowIso,
    });

    return c.json(
      {
        id,
        r2Key,
        checksum,
        recordCount,
        storedInR2: Boolean(c.env.BACKUPS_BUCKET),
        createdAt: nowIso,
      },
      201
    );
  });

  app.get('/api/backups', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const backups = await listUserBackups(c.get('db'), authOrResp.userId);
    return c.json({ backups });
  });

  // ---------- Authenticated Server-Authoritative AI Planner & Voice ----------
  app.post('/api/ai/transcribe', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;

    const rl = await checkRateLimit(c.get('db'), c.env.CONFIG_KV, `ai-stt:${authOrResp.userId}`, 30, 60);
    if (!rl.allowed) {
      return c.json({ error: 'Rate limit exceeded for voice transcription.' }, 429);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = AITranscribeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid audio payload.' }, 400);
    }

    const languageHint = parsed.data.languageHint ?? parsed.data.language ?? 'auto';
    const apiKey = c.env.GEMINI_API_KEY;
    if (!apiKey) {
      return c.json(
        {
          error:
            languageHint === 'fa'
              ? 'کلید سرویس هوش مصنوعی (GEMINI_API_KEY) تنظیم نشده است.'
              : 'GEMINI_API_KEY is not configured on the server.',
        },
        503
      );
    }

    const gatewayUrl = c.env.AI_GATEWAY_BASE_URL && isSafeHttpUrl(c.env.AI_GATEWAY_BASE_URL)
      ? c.env.AI_GATEWAY_BASE_URL
      : undefined;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          ...(gatewayUrl ? { baseUrl: gatewayUrl } : {}),
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const prompt =
        languageHint === 'fa'
          ? 'این فایل صوتی را دقیقاً به فارسی (یا اگر انگلیسی است به انگلیسی) بدون اضافه کردن توضیح اضافه رونویسی کن.'
          : languageHint === 'en'
            ? 'Transcribe this spoken planning instruction verbatim in English or Persian as spoken. Return only the transcript.'
            : 'Transcribe this audio accurately in its spoken language (Persian/Farsi or English). Return only the spoken text without commentary.';

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: [
          { text: prompt },
          {
            inlineData: {
              mimeType: parsed.data.mimeType,
              data: parsed.data.audioBase64,
            },
          },
        ],
      });

      const transcript = (response.text ?? '').trim();
      return c.json({ transcript, text: transcript });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transcription failed';
      return c.json({ error: msg }, 502);
    }
  });

  app.post('/api/ai/plan', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;

    const rl = await checkRateLimit(c.get('db'), c.env.CONFIG_KV, `ai-plan:${authOrResp.userId}`, 20, 60);
    if (!rl.allowed) {
      return c.json({ error: 'Rate limit exceeded for AI planning.' }, 429);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = AIPlanRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid AI plan request payload.' }, 400);
    }

    const { todayIso, capacityMinutes, energyLevel, goalPrompt, language, tasks, protectedBlocks } = parsed.data;
    const promptHasPersian = Boolean(goalPrompt && /[\u0600-\u06FF]/.test(goalPrompt));
    const isFa = language === 'fa' || promptHasPersian;

    const apiKey = c.env.GEMINI_API_KEY;
    if (!apiKey) {
      return c.json(
        {
          error: isFa
            ? 'کلید سرویس هوش مصنوعی (GEMINI_API_KEY) روی سرور پیکربندی نشده است. می‌توانید از ورود JSON دستی ChatGPT استفاده کنید.'
            : 'AI service key (GEMINI_API_KEY) is not configured on the server. You can use manual ChatGPT JSON import instead.',
        },
        503
      );
    }

    // Server-authoritative lock guard: union DB protected/finished task IDs with client list
    const dbProtectedIds = await getProtectedAndDoneTaskIds(c.get('db'), authOrResp.userId);
    const protectedIds = new Set<string>(dbProtectedIds);
    for (const t of tasks) {
      if (t.protected || t.status !== 'pending' || t.kind === 'appointment' || t.isHardDeadline) {
        protectedIds.add(t.id);
      }
    }
    const editablePendingTasks = tasks.filter((t) => t.status === 'pending' && !protectedIds.has(t.id));
    const immutableSummary = (protectedBlocks ?? []).slice(0, 20);

    const gatewayUrl = c.env.AI_GATEWAY_BASE_URL && isSafeHttpUrl(c.env.AI_GATEWAY_BASE_URL)
      ? c.env.AI_GATEWAY_BASE_URL
      : undefined;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          ...(gatewayUrl ? { baseUrl: gatewayUrl } : {}),
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const prompt = isFa
        ? `
شما دستیار برنامه‌ریزی شخصی Dayline هستید. تمام متن‌ها را به فارسی طبیعی، حرفه‌ای و دقیق بنویسید.
تاریخ امروز (میلادی ISO): ${todayIso}
ظرفیت زمانی امروز: ${capacityMinutes} دقیقه
سطح انرژی کاربر (۱ تا ۵): ${energyLevel}
درخواست کاربر: ${goalPrompt || 'چیدمان بهینه کارهای امروز و پیشنهاد کارهای کمکی برای پیشبرد اهداف'}

بازه های غیرقابل تغییر (کلاس‌ها، داروها، قرارها و کارهای قفل‌شده - هرگز روی این ساعت‌ها زمان‌بندی نکنید):
${JSON.stringify(immutableSummary, null, 2)}

فهرست کارهای در انتظار قابل زمان‌بندی (فقط همین موارد را زمان‌بندی کنید؛ کارهای قفل‌شده در فهرست نیستند):
${JSON.stringify(editablePendingTasks.slice(0, 25), null, 2)}

لطفاً بین ۲ تا ۵ پیشنهاد مشخص ارائه دهید:
- یا یک کار موجود از فهرست را برای امروز زمان‌بندی کنید (action: "schedule_task", با targetTaskId دقیق از فهرست بالا و startTime/endTime بدون هم‌پوشانی)
- یا یک کار یا زیرکار جدید مفید پیشنهاد دهید (action: "create_task").
همه پیشنهادها فقط به صورت پیش‌نویس هستند و برای تأیید کاربر نمایش داده می‌شوند.
        `.trim()
        : `
You are the Dayline personal planning assistant. Write all responses in clear, concise, professional English.
Today's date (ISO): ${todayIso}
Daily time capacity: ${capacityMinutes} minutes
User energy level (1-5): ${energyLevel}
User goal / constraint: ${goalPrompt || 'Organize today optimally and suggest helpful next tasks to move goals forward'}

Immutable blocks (classes, medications, fixed appointments, locked items — NEVER schedule over these times):
${JSON.stringify(immutableSummary, null, 2)}

Editable pending tasks (only schedule items from this list; protected and finished tasks are excluded):
${JSON.stringify(editablePendingTasks.slice(0, 25), null, 2)}

Provide 2 to 5 concrete suggestions:
- Either schedule an existing task for today (action: "schedule_task", using the exact targetTaskId from the list above and non-overlapping startTime/endTime)
- Or suggest a useful new task or subtask (action: "create_task").
All suggestions are drafts only and require explicit user approval.
        `.trim();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: isFa
                  ? 'خلاصه ۱ تا ۲ جمله‌ای از استراتژی پیشنهادی امروز به فارسی'
                  : '1-2 sentence summary of today recommended strategy in English',
              },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    action: { type: Type.STRING, enum: ['create_task', 'schedule_task', 'create_subtask'] },
                    targetTaskId: { type: Type.STRING },
                    title: { type: Type.STRING },
                    scheduledDate: { type: Type.STRING },
                    startTime: { type: Type.STRING },
                    endTime: { type: Type.STRING },
                    estimatedMinutes: { type: Type.INTEGER },
                    priority: { type: Type.STRING, enum: ['none', 'low', 'medium', 'high', 'urgent'] },
                    reason: { type: Type.STRING },
                  },
                  required: ['action', 'title', 'reason'],
                },
              },
            },
            required: ['summary', 'items'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const json = JSON.parse(rawText) as { summary?: string; items?: Array<Record<string, unknown>> };

      const safeItems = (json.items ?? [])
        .filter((item) => !item.targetTaskId || !protectedIds.has(String(item.targetTaskId)))
        .map((item, idx) => ({
          id: `ai-item-${Date.now()}-${idx}`,
          action: item.action === 'schedule_task' || item.action === 'create_subtask' ? item.action : 'create_task',
          targetTaskId: typeof item.targetTaskId === 'string' && item.targetTaskId ? item.targetTaskId : undefined,
          title: String(item.title || (isFa ? 'پیشنهاد برنامه‌ریزی' : 'Planning suggestion')),
          scheduledDate: typeof item.scheduledDate === 'string' ? item.scheduledDate : todayIso,
          startTime: typeof item.startTime === 'string' ? item.startTime : undefined,
          endTime: typeof item.endTime === 'string' ? item.endTime : undefined,
          estimatedMinutes:
            typeof item.estimatedMinutes === 'number'
              ? Math.max(5, Math.min(480, Math.round(item.estimatedMinutes)))
              : 30,
          priority: ['none', 'low', 'medium', 'high', 'urgent'].includes(String(item.priority)) ? item.priority : 'medium',
          reason: String(
            item.reason || (isFa ? 'پیشنهاد بر اساس اولویت و ظرفیت روزانه' : 'Suggested based on priority and daily capacity')
          ),
          itemStatus: 'pending' as const,
        }));

      const draft = {
        id: `draft-${Date.now()}`,
        createdAt: new Date().toISOString(),
        summary: json.summary || (isFa ? 'پیش‌نویس برنامه پیشنهادی آماده بررسی شماست.' : 'Draft plan ready for your review.'),
        status: 'pending' as const,
        items: safeItems,
      };

      await saveAIDraftInDb(c.get('db'), authOrResp.userId, draft);
      return c.json(draft);
    } catch (err) {
      const message = err instanceof Error ? err.message : isFa ? 'خطا در ارتباط با مدل هوش مصنوعی' : 'AI model request failed';
      return c.json({ error: message }, 502);
    }
  });

  app.post('/api/ai/chat', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;

    const rl = await checkRateLimit(c.get('db'), c.env.CONFIG_KV, `ai-chat:${authOrResp.userId}`, 30, 60);
    if (!rl.allowed) {
      return c.json({ error: 'Rate limit exceeded for Assistant.' }, 429);
    }

    const body = await c.req.json().catch(() => null);
    const chatSchema = z.object({
      message: z.string().min(1).max(2500),
      language: z.enum(['en', 'fa']).default('en'),
      contextSummary: z.string().max(8000).default(''),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            content: z.string().max(2500),
          })
        )
        .max(12)
        .optional(),
    });
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid chat payload.' }, 400);
    }

    const apiKey = c.env.GEMINI_API_KEY;
    if (!apiKey) {
      return c.json({ error: 'GEMINI_API_KEY is not configured on the server.' }, 503);
    }

    const isFa = parsed.data.language === 'fa' || /[\u0600-\u06FF]/.test(parsed.data.message);
    const gatewayUrl = c.env.AI_GATEWAY_BASE_URL && isSafeHttpUrl(c.env.AI_GATEWAY_BASE_URL)
      ? c.env.AI_GATEWAY_BASE_URL
      : undefined;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          ...(gatewayUrl ? { baseUrl: gatewayUrl } : {}),
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const systemInstruction = isFa
        ? 'شما دستیار هوشمند Dayline هستید: آرام، عملی، غیردستوری و دقیق. تنها بر اساس داده‌های مجاز ارائه‌شده پاسخ دهید، هرگز ادعای تغییر خودکار داده‌های قفل‌شده نداشته باشید و پیشنهادهای قابل اجرا را روشن و کوتاه بنویسید.'
        : 'You are the Dayline personal planning assistant: calm, concise, non-judgmental, and practical. Base answers strictly on the permitted workspace context provided, respect protected/fixed items, and give actionable suggestions.';

      const historyText = (parsed.data.history ?? [])
        .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`)
        .join('\n');

      const prompt = [
        parsed.data.contextSummary ? `Workspace Context:\n${parsed.data.contextSummary}` : '',
        historyText ? `Recent Conversation:\n${historyText}` : '',
        `User: ${parsed.data.message}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      return c.json({ reply: (response.text ?? '').trim() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Assistant request failed';
      return c.json({ error: msg }, 502);
    }
  });

  app.post('/api/ai/drafts/:id/apply', async (c) => {
    const authOrResp = await requireAuth(c);
    if (authOrResp instanceof Response) return authOrResp;
    const draftId = c.req.param('id');
    const draft = await getAIDraftFromDb(c.get('db'), authOrResp.userId, draftId);
    if (!draft) {
      return c.json({ error: 'AI draft not found.' }, 404);
    }
    return c.json({ ok: true, draft });
  });

  return app;
}
