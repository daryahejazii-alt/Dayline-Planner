import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { createDaylineApp, type WorkerEnv } from './app';
import { mapGeminiError, normalizeChatRequest } from './ai/gemini';
import { createNodeSqliteD1Adapter, loadMigrationsFromDir } from './db/nodeSqliteAdapter';
import { createInitialSeedStore } from '../src/data/seed';

const MIGRATIONS = loadMigrationsFromDir(path.resolve(process.cwd(), 'migrations'));

function createTestEnv(legacyHubJson?: string) {
  const { db, close } = createNodeSqliteD1Adapter(':memory:', MIGRATIONS);
  const app = createDaylineApp();
  const env = {
    DB_LIKE: db,
    LEGACY_HUB_STATE_JSON: legacyHubJson,
    APP_ENV: 'test',
    SOFT_DELETE_RETENTION_DAYS: '30',
    VERIFY_GOOGLE_TOKEN: async (tok: string) => {
      if (tok === 'valid-google-token-new') {
        return {
          sub: 'g-sub-new-1',
          email: 'newgoogle@dayline.test',
          email_verified: true,
          name: 'Google Tester',
        };
      }
      if (tok === 'valid-google-token-existing') {
        return {
          sub: 'g-sub-existing-1',
          email: 'otpuser@dayline.test',
          email_verified: true,
          name: 'Linked User',
        };
      }
      return null;
    },
  } as unknown as WorkerEnv;
  return { app, db, env, close };
}

async function reqJson(
  app: ReturnType<typeof createDaylineApp>,
  env: WorkerEnv,
  urlPath: string,
  opts: { method?: string; body?: unknown; token?: string; cookie?: string } = {}
) {
  const headers: Record<string, string> = {
    'X-Requested-With': 'Dayline',
  };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;
  if (opts.cookie) headers['Cookie'] = opts.cookie;

  const res = await app.fetch(
    new Request(`http://localhost:3000${urlPath}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    }),
    env
  );
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

test('Auth guards reject unauthenticated DB/sync/AI-draft routes with 401, and AI endpoints enforce CSRF + key presence', async () => {
  const { app, env, close } = createTestEnv();
  try {
    const r1 = await reqJson(app, env, '/api/sync/pull?since=0');
    assert.equal(r1.status, 401);

    const r2 = await reqJson(app, env, '/api/sync/push', {
      method: 'POST',
      body: { deviceId: 'web-1', mutations: [] },
    });
    assert.equal(r2.status, 401);

    const r3 = await reqJson(app, env, '/api/sync/snapshot');
    assert.equal(r3.status, 401);

    const r4 = await reqJson(app, env, '/api/backups');
    assert.equal(r4.status, 401);

    const r5 = await reqJson(app, env, '/api/auth/devices');
    assert.equal(r5.status, 401);

    const r5b = await reqJson(app, env, '/api/ai/drafts/draft-1/apply', {
      method: 'POST',
    });
    assert.equal(r5b.status, 401);

    // Cross-site request without X-Requested-With / Origin fails CSRF (403)
    const csrfRes = await app.fetch(
      new Request('http://localhost:3000/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Hello', language: 'en' }),
      }),
      env
    );
    assert.equal(csrfRes.status, 403);

    // Same-origin / Dayline browser guest request proceeds to API key check (503 when unconfigured)
    const r6 = await reqJson(app, env, '/api/ai/plan', {
      method: 'POST',
      body: { todayIso: '2026-11-29', capacityMinutes: 360, tasks: [] },
    });
    assert.equal(r6.status, 503);

    const r7 = await reqJson(app, env, '/api/ai/transcribe', {
      method: 'POST',
      body: { audioBase64: 'AAAAAAAAAAAA', mimeType: 'audio/webm' },
    });
    assert.equal(r7.status, 503);

    const r8 = await reqJson(app, env, '/api/ai/chat', {
      method: 'POST',
      body: { message: 'Plan my day', language: 'en' },
    });
    assert.equal(r8.status, 503);
  } finally {
    close();
  }
});

test('Multi-user registration, login, session revocation, and strict per-user isolation', async () => {
  const { app, env, close } = createTestEnv();
  try {
    // Register User A & User B
    const regA = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      body: { email: 'alice@dayline.test', password: 'Password123!', displayName: 'Alice', deviceId: 'dev-a1' },
    });
    assert.equal(regA.status, 201);
    assert.ok(regA.data.token);
    assert.ok((regA.headers.get('set-cookie') ?? '').includes('dayline_session='));

    const regB = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      body: { email: 'bob@dayline.test', password: 'Password123!', displayName: 'Bob', deviceId: 'dev-b1' },
    });
    assert.equal(regB.status, 201);
    assert.ok(regB.data.token);

    // User A pushes a task, a project, a habit, a money entry, and preferences
    const nowIso = '2026-11-29T10:00:00Z';
    const seed = createInitialSeedStore('dev-a1');
    const aliceTask = { ...seed.tasks[0], id: 'alice-task-1', title: 'Alice Private Plan' };
    const aliceProj = { ...seed.projects[0], id: 'alice-proj-1', title: 'Alice Secret Project' };
    const aliceMoney = {
      id: 'alice-mon-1',
      kind: 'variable' as const,
      title: 'Coffee',
      amount: 12.5,
      category: 'Food & Dining',
      date: '2026-11-29',
      recurringMonthly: false,
      version: 1,
      updatedAt: nowIso,
      deletedAt: null,
    };

    const pushA = await reqJson(app, env, '/api/sync/push', {
      method: 'POST',
      token: regA.data.token,
      body: {
        deviceId: 'dev-a1',
        mutations: [
          {
            clientMutationId: 'mut-a-1',
            entity: 'tasks',
            entityId: aliceTask.id,
            op: 'upsert',
            payload: aliceTask,
            baseVersion: 0,
            hlc: '001700000000001:0000-dev-a1',
            status: 'local',
            createdAt: nowIso,
          },
          {
            clientMutationId: 'mut-a-2',
            entity: 'projects',
            entityId: aliceProj.id,
            op: 'upsert',
            payload: aliceProj,
            baseVersion: 0,
            hlc: '001700000000002:0000-dev-a1',
            status: 'local',
            createdAt: nowIso,
          },
          {
            clientMutationId: 'mut-a-3',
            entity: 'moneyEntries',
            entityId: aliceMoney.id,
            op: 'upsert',
            payload: aliceMoney,
            baseVersion: 0,
            hlc: '001700000000003:0000-dev-a1',
            status: 'local',
            createdAt: nowIso,
          },
          {
            clientMutationId: 'mut-a-4',
            entity: 'preferences',
            entityId: 'singleton',
            op: 'upsert',
            payload: { ...seed.preferences, displayName: 'Alice Space' },
            baseVersion: 0,
            hlc: '001700000000004:0000-dev-a1',
            status: 'local',
            createdAt: nowIso,
          },
        ],
      },
    });
    assert.equal(pushA.status, 200);
    assert.equal(pushA.data.seq, 4);
    assert.equal(pushA.data.ackedIds.length, 4);

    // User A second device pulls all 4 changes
    const pullA = await reqJson(app, env, '/api/sync/pull?since=0', { token: regA.data.token });
    assert.equal(pullA.status, 200);
    assert.equal(pullA.data.changes.length, 4);

    // User B sees ZERO of User A's records across pull & snapshot
    const pullB = await reqJson(app, env, '/api/sync/pull?since=0', { token: regB.data.token });
    assert.equal(pullB.status, 200);
    assert.equal(pullB.data.changes.length, 0);

    const snapB = await reqJson(app, env, '/api/sync/snapshot', { token: regB.data.token });
    assert.equal(snapB.status, 200);
    assert.equal(snapB.data.collections.tasks.length, 0);
    assert.equal(snapB.data.collections.projects.length, 0);
    assert.equal(snapB.data.collections.moneyEntries.length, 0);

    // Logout revokes token immediately
    const logoutA = await reqJson(app, env, '/api/auth/logout', { method: 'POST', token: regA.data.token });
    assert.equal(logoutA.status, 200);
    const afterLogout = await reqJson(app, env, '/api/sync/pull?since=0', { token: regA.data.token });
    assert.equal(afterLogout.status, 401);

    // Re-login with password works and sees full snapshot
    const loginA = await reqJson(app, env, '/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@dayline.test', password: 'Password123!', deviceId: 'dev-a2' },
    });
    assert.equal(loginA.status, 200);
    const snapA = await reqJson(app, env, '/api/sync/snapshot', { token: loginA.data.token });
    assert.equal(snapA.status, 200);
    assert.equal(snapA.data.collections.tasks.length, 1);
    assert.equal(snapA.data.collections.projects.length, 1);
    assert.equal(snapA.data.collections.moneyEntries.length, 1);
    assert.equal(snapA.data.singletons.preferences.displayName, 'Alice Space');
  } finally {
    close();
  }
});

test('Idempotency, invalid payload non-ack, conflict recording, cursorExpired, and legacy claim', async () => {
  const legacyHub = JSON.stringify({
    seq: 5,
    tasks: {
      'leg-1': {
        id: 'leg-1',
        title: 'Legacy Server Task',
        scheduledDate: '2026-11-29',
        deadline: null,
        planId: null,
        startTime: null,
        endTime: null,
        estimatedMinutes: 30,
        priority: 'medium',
        isImportant: false,
        isUrgent: false,
        isMainThree: false,
        projectId: null,
        notes: '',
        status: 'pending',
        seriesId: null,
        occurrenceDate: null,
        reminderTime: null,
        protected: false,
        sortOrder: 100,
        tagIds: [],
        archivedAt: null,
        version: 1,
        updatedAt: '2026-11-28T00:00:00Z',
        deletedAt: null,
      },
    },
  });
  const { app, db, env, close } = createTestEnv(legacyHub);
  try {
    const reg = await reqJson(app, env, '/api/auth/register', {
      method: 'POST',
      body: { email: 'carol@dayline.test', password: 'Password123!', displayName: 'Carol', deviceId: 'dev-c1' },
    });
    const token = reg.data.token as string;
    const seed = createInitialSeedStore('dev-c1');

    // Push valid + invalid mutation
    const pushMixed = await reqJson(app, env, '/api/sync/push', {
      method: 'POST',
      token,
      body: {
        deviceId: 'dev-c1',
        mutations: [
          {
            clientMutationId: 'mut-ok-1',
            entity: 'tasks',
            entityId: 'task-c1',
            op: 'upsert',
            payload: { ...seed.tasks[0], id: 'task-c1', title: 'Initial Title', version: 2 },
            baseVersion: 0,
            hlc: '001700000000010:0000-dev-c1',
            status: 'local',
            createdAt: '2026-11-29T10:00:00Z',
          },
          {
            clientMutationId: 'mut-bad-1',
            entity: 'tasks',
            entityId: 'task-bad',
            op: 'upsert',
            payload: { id: 'task-bad', title: '' }, // invalid empty title
            baseVersion: 0,
            hlc: '001700000000011:0000-dev-c1',
            status: 'local',
            createdAt: '2026-11-29T10:00:01Z',
          },
        ],
      },
    });
    assert.equal(pushMixed.status, 200);
    assert.deepEqual(pushMixed.data.ackedIds, ['mut-ok-1']);
    assert.equal(pushMixed.data.rejected.length, 1);
    assert.equal(pushMixed.data.seq, 1);

    // Replay same clientMutationId -> idempotent, seq stays 1
    const replay = await reqJson(app, env, '/api/sync/push', {
      method: 'POST',
      token,
      body: {
        deviceId: 'dev-c1',
        mutations: [
          {
            clientMutationId: 'mut-ok-1',
            entity: 'tasks',
            entityId: 'task-c1',
            op: 'upsert',
            payload: { ...seed.tasks[0], id: 'task-c1', title: 'Initial Title', version: 2 },
            baseVersion: 0,
            hlc: '001700000000010:0000-dev-c1',
            status: 'local',
            createdAt: '2026-11-29T10:00:00Z',
          },
        ],
      },
    });
    assert.equal(replay.data.seq, 1);
    assert.deepEqual(replay.data.ackedIds, ['mut-ok-1']);

    // Stale baseVersion conflict creates SyncConflict + record_history
    const conflictPush = await reqJson(app, env, '/api/sync/push', {
      method: 'POST',
      token,
      body: {
        deviceId: 'dev-c2',
        mutations: [
          {
            clientMutationId: 'mut-conflict-1',
            entity: 'tasks',
            entityId: 'task-c1',
            op: 'upsert',
            payload: {
              ...seed.tasks[0],
              id: 'task-c1',
              title: 'Edited on Device 2',
              status: 'done',
              version: 2,
              updatedAt: '2026-11-29T10:05:00Z',
            },
            baseVersion: 1,
            hlc: '001700000000020:0000-dev-c2',
            status: 'local',
            createdAt: '2026-11-29T10:05:00Z',
          },
        ],
      },
    });
    assert.equal(conflictPush.status, 200);
    assert.ok(conflictPush.data.conflicts.length >= 1);

    // Resolve conflict
    const conflictId = conflictPush.data.conflicts[0].id as string;
    const resolveRes = await reqJson(app, env, `/api/sync/conflicts/${conflictId}/resolve`, {
      method: 'POST',
      token,
      body: { choice: 'remote' },
    });
    assert.equal(resolveRes.status, 200);

    // Claim legacy hub tasks idempotently
    const claim1 = await reqJson(app, env, '/api/sync/claim-legacy', { method: 'POST', token });
    assert.equal(claim1.status, 200);
    assert.equal(claim1.data.importedTasks, 1);
    const claim2 = await reqJson(app, env, '/api/sync/claim-legacy', { method: 'POST', token });
    assert.equal(claim2.data.importedTasks, 0);

    // Simulate compacted change history -> cursorExpired true
    await db.prepare('UPDATE hub_cursors SET min_retained_seq = 10 WHERE user_id = ?').bind(reg.data.user.id).run();
    const expiredPull = await reqJson(app, env, '/api/sync/pull?since=1', { token });
    assert.equal(expiredPull.status, 200);
    assert.equal(expiredPull.data.cursorExpired, true);

    // Cloud backup metadata check
    const bakCreate = await reqJson(app, env, '/api/backups', {
      method: 'POST',
      token,
      body: { kind: 'manual', store: seed },
    });
    assert.equal(bakCreate.status, 201);
    assert.ok(String(bakCreate.data.checksum).startsWith('sha256-'));

    const bakList = await reqJson(app, env, '/api/backups', { token });
    assert.equal(bakList.status, 200);
    assert.equal(bakList.data.backups.length, 1);
  } finally {
    close();
  }
});

test('Email OTP flow, Google OAuth explicit create/link flow, and v2.0 synced entities', async () => {
  const { app, env, close } = createTestEnv();
  try {
    // 1. Email OTP start + verify creates account cleanly
    const startOtp = await reqJson(app, env, '/api/auth/email/start', {
      method: 'POST',
      body: { email: 'otpuser@dayline.test' },
    });
    assert.equal(startOtp.status, 200);
    assert.match(String(startOtp.data.devCode), /^\d{6}$/);

    const verifyRes = await reqJson(app, env, '/api/auth/email/verify', {
      method: 'POST',
      body: {
        email: 'otpuser@dayline.test',
        code: startOtp.data.devCode,
        displayName: 'OTP Person',
        deviceId: 'dev-otp-1',
      },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.isNewUser, true);
    assert.ok(verifyRes.data.token);

    // 2. Google Sign-In for brand-new email requires explicit confirmCreate before creating user
    const gPre = await reqJson(app, env, '/api/auth/google', {
      method: 'POST',
      body: { googleAccessToken: 'valid-google-token-new', confirmCreate: false, deviceId: 'dev-g-1' },
    });
    assert.equal(gPre.status, 200);
    assert.equal(gPre.data.requiresConfirmation, true);

    const gCreate = await reqJson(app, env, '/api/auth/google', {
      method: 'POST',
      body: { googleAccessToken: 'valid-google-token-new', confirmCreate: true, deviceId: 'dev-g-1' },
    });
    assert.equal(gCreate.status, 200);
    assert.equal(gCreate.data.user.email, 'newgoogle@dayline.test');

    // 3. Google Sign-In matching existing verified email links automatically to existing user ID
    const gLink = await reqJson(app, env, '/api/auth/google', {
      method: 'POST',
      body: { googleAccessToken: 'valid-google-token-existing', confirmCreate: false, deviceId: 'dev-g-2' },
    });
    assert.equal(gLink.status, 200);
    assert.equal(gLink.data.user.id, verifyRes.data.user.id);

    // 4. Push & snapshot new Dayline 2.0 synced collections (classes, medications, reusableLists, financialAccounts)
    const seed = createInitialSeedStore('dev-otp-1');
    const pushV2 = await reqJson(app, env, '/api/sync/push', {
      method: 'POST',
      token: verifyRes.data.token,
      body: {
        deviceId: 'dev-otp-1',
        mutations: [
          {
            clientMutationId: 'mut-cls-1',
            entity: 'classes',
            entityId: seed.classes[0].id,
            op: 'upsert',
            payload: seed.classes[0],
            baseVersion: 0,
            hlc: '001700000000001:0000-dev-otp-1',
            status: 'local',
            createdAt: seed.classes[0].updatedAt,
          },
          {
            clientMutationId: 'mut-med-1',
            entity: 'medications',
            entityId: seed.medications[0].id,
            op: 'upsert',
            payload: seed.medications[0],
            baseVersion: 0,
            hlc: '001700000000002:0000-dev-otp-1',
            status: 'local',
            createdAt: seed.medications[0].updatedAt,
          },
          {
            clientMutationId: 'mut-acc-1',
            entity: 'financialAccounts',
            entityId: seed.financialAccounts[0].id,
            op: 'upsert',
            payload: seed.financialAccounts[0],
            baseVersion: 0,
            hlc: '001700000000003:0000-dev-otp-1',
            status: 'local',
            createdAt: seed.financialAccounts[0].updatedAt,
          },
          {
            clientMutationId: 'mut-ex-1',
            entity: 'exerciseLogs',
            entityId: seed.exerciseLogs[0].id,
            op: 'upsert',
            payload: seed.exerciseLogs[0],
            baseVersion: 0,
            hlc: '001700000000004:0000-dev-otp-1',
            status: 'local',
            createdAt: seed.exerciseLogs[0].updatedAt,
          },
          {
            clientMutationId: 'mut-cyc-1',
            entity: 'menstrualCycles',
            entityId: 'cyc-test-1',
            op: 'upsert',
            payload: {
              id: 'cyc-test-1',
              startDate: '2026-11-01',
              endDate: '2026-11-05',
              flowLevel: 'medium',
              symptoms: ['fatigue'],
              notes: 'Cycle test',
              source: 'manual',
              version: 1,
              updatedAt: '2026-11-01T10:00:00Z',
              deletedAt: null,
            },
            baseVersion: 0,
            hlc: '001700000000005:0000-dev-otp-1',
            status: 'local',
            createdAt: '2026-11-01T10:00:00Z',
          },
        ],
      },
    });
    assert.equal(pushV2.status, 200);
    assert.equal(pushV2.data.ackedIds.length, 5);

    const snap = await reqJson(app, env, '/api/sync/snapshot', { token: verifyRes.data.token });
    assert.equal(snap.status, 200);
    assert.equal(snap.data.collections.classes.length, 1);
    assert.equal(snap.data.collections.medications.length, 1);
    assert.equal(snap.data.collections.financialAccounts.length, 1);
    assert.equal(snap.data.collections.exerciseLogs.length, 1);
    assert.equal(snap.data.collections.menstrualCycles.length, 1);
  } finally {
    close();
  }
});

test('Gemini AI routes support chat, planning, transcription, retry, error mapping, and protected-task guards', async () => {
  const { app, env: baseEnv, close } = createTestEnv();
  const capturedModels: string[] = [];
  let chatAttempts = 0;

  const envWithAi = {
    ...baseEnv,
    GEMINI_API_KEY: 'test-gemini-key',
    AI_CLIENT_FACTORY: () => ({
      models: {
        generateContent: async (params: Record<string, unknown>) => {
          const model = String(params.model);
          capturedModels.push(model);

          if (model === 'gemini-3.5-transcribe') {
            return { text: 'برنامه امروز را بچین' };
          }

          if (String(params.contents).includes('TRIGGER_FORBIDDEN')) {
            const err = new Error('PERMISSION_DENIED: invalid key');
            throw err;
          }

          if (String(params.contents).includes('TRIGGER_TRANSIENT') && chatAttempts === 0) {
            chatAttempts += 1;
            const err = new Error('503 temporary upstream outage');
            throw err;
          }

          if (String(params.contents).includes('Immutable blocks') || String(params.contents).includes('بازه‌های غیرقابل تغییر')) {
            return {
              text: JSON.stringify({
                summary: 'Focused afternoon plan',
                items: [
                  {
                    action: 'schedule_task',
                    targetTaskId: 'locked-class-task',
                    title: 'Should be stripped by server lock',
                    reason: 'Illegal attempt',
                  },
                  {
                    action: 'schedule_task',
                    targetTaskId: 'open-task-1',
                    title: 'Write design proposal',
                    scheduledDate: '2026-12-06',
                    startTime: '14:00',
                    endTime: '15:00',
                    estimatedMinutes: 60,
                    priority: 'high',
                    reason: 'Fits free afternoon block',
                  },
                ],
              }),
            };
          }

          return {
            text: JSON.stringify({
              reply: 'این دو کار را برای امروز پیشنهاد می‌کنم.',
              draftSummary: 'پیشنهاد چیدمان امروز',
              suggestedItems: [
                {
                  action: 'schedule_task',
                  targetTaskId: 'locked-1',
                  title: 'Blocked item',
                  reason: 'Should be filtered out',
                },
                {
                  action: 'create_task',
                  title: 'مرور اولویت‌های پروژه',
                  estimatedMinutes: 25,
                  priority: 'high',
                  reason: 'شروع شفاف روز',
                },
              ],
            }),
          };
        },
      },
    }),
  } as unknown as WorkerEnv;

  try {
    // 1. Health reports aiConfigured true without exposing any secret
    const health = await reqJson(app, envWithAi, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.aiConfigured, true);

    // 2. Normalize chat payload handles both `text` & `content` and `permittedContext`
    const normalized = normalizeChatRequest({
      message: 'Organize today',
      language: 'en',
      history: [{ role: 'user', text: 'Earlier msg' }],
      permittedContext: { tasks: { protectedIds: ['locked-1'] } },
    });
    assert.equal(normalized.ok, true);
    if (normalized.ok) {
      assert.equal(normalized.data.history[0].content, 'Earlier msg');
      assert.equal(normalized.data.protectedTaskIds.has('locked-1'), true);
    }

    // 3. Guest /api/ai/chat works, uses gemini-4-hydrogen, filters protected targetTaskId, returns draft
    const chatRes = await reqJson(app, envWithAi, '/api/ai/chat', {
      method: 'POST',
      body: {
        message: 'امروزم رو برنامه‌ریزی کن',
        language: 'fa',
        history: [{ role: 'user', text: 'سلام' }],
        permittedContext: { tasks: { protectedIds: ['locked-1'] } },
      },
    });
    assert.equal(chatRes.status, 200);
    assert.equal(chatRes.data.reply, 'این دو کار را برای امروز پیشنهاد می‌کنم.');
    assert.equal(chatRes.data.draft.items.length, 1);
    assert.equal(chatRes.data.draft.items[0].title, 'مرور اولویت‌های پروژه');
    assert.ok(capturedModels.includes('gemini-4-hydrogen'));

    // 4. Empty chat message rejected with 400
    const badChat = await reqJson(app, envWithAi, '/api/ai/chat', {
      method: 'POST',
      body: { message: '   ', language: 'en' },
    });
    assert.equal(badChat.status, 400);

    // 5. Transient 503 retries cleanly and succeeds
    const retryChat = await reqJson(app, envWithAi, '/api/ai/chat', {
      method: 'POST',
      body: { message: 'TRIGGER_TRANSIENT', language: 'en' },
    });
    assert.equal(retryChat.status, 200);
    assert.equal(chatAttempts, 1);

    // 6. Permission denied maps cleanly to 403 without leaking internal code
    const forbiddenChat = await reqJson(app, envWithAi, '/api/ai/chat', {
      method: 'POST',
      body: { message: 'TRIGGER_FORBIDDEN', language: 'en' },
    });
    assert.equal(forbiddenChat.status, 403);
    assert.match(String(forbiddenChat.data.error), /Settings > Secrets/);

    // 7. Guest /api/ai/plan strips locked task suggestions
    const planRes = await reqJson(app, envWithAi, '/api/ai/plan', {
      method: 'POST',
      body: {
        todayIso: '2026-12-06',
        capacityMinutes: 360,
        energyLevel: 4,
        goalPrompt: 'Finish proposal',
        language: 'en',
        tasks: [
          {
            id: 'locked-class-task',
            title: 'Protected Class',
            scheduledDate: '2026-12-06',
            deadline: null,
            estimatedMinutes: 60,
            priority: 'high',
            status: 'pending',
            protected: true,
          },
          {
            id: 'open-task-1',
            title: 'Write design proposal',
            scheduledDate: null,
            deadline: null,
            estimatedMinutes: 60,
            priority: 'high',
            status: 'pending',
            protected: false,
          },
        ],
      },
    });
    assert.equal(planRes.status, 200);
    assert.equal(planRes.data.items.length, 1);
    assert.equal(planRes.data.items[0].targetTaskId, 'open-task-1');

    // 8. Authenticated /api/ai/plan persists draft for /api/ai/drafts/:id/apply
    const reg = await reqJson(app, envWithAi, '/api/auth/register', {
      method: 'POST',
      body: { email: 'aiuser@dayline.test', password: 'Password123!', displayName: 'AI User', deviceId: 'dev-ai' },
    });
    assert.equal(reg.status, 201);
    const authPlan = await reqJson(app, envWithAi, '/api/ai/plan', {
      method: 'POST',
      token: reg.data.token,
      body: {
        todayIso: '2026-12-06',
        capacityMinutes: 240,
        language: 'en',
        tasks: [],
      },
    });
    assert.equal(authPlan.status, 200);
    const applyRes = await reqJson(app, envWithAi, `/api/ai/drafts/${authPlan.data.id}/apply`, {
      method: 'POST',
      token: reg.data.token,
    });
    assert.equal(applyRes.status, 200);

    // 9. /api/ai/transcribe uses gemini-3.5-transcribe
    const sttRes = await reqJson(app, envWithAi, '/api/ai/transcribe', {
      method: 'POST',
      body: { audioBase64: 'AAAAAAAAAAAA', mimeType: 'audio/webm', languageHint: 'fa' },
    });
    assert.equal(sttRes.status, 200);
    assert.equal(sttRes.data.transcript, 'برنامه امروز را بچین');
    assert.ok(capturedModels.includes('gemini-3.5-transcribe'));

    // 10. Direct error mapping checks
    assert.equal(mapGeminiError(new Error('RESOURCE_EXHAUSTED'), false).status, 429);
    assert.equal(mapGeminiError(new Error('NOT_FOUND'), false).status, 404);
    assert.equal(mapGeminiError(new Error('API_KEY_INVALID'), false).status, 400);
  } finally {
    close();
  }
});

test('POST /api/ai/chat/stream streams delta prose without marker leaks and emits filtered structuredCard on final', async () => {
  const { app, env: baseEnv, close } = createTestEnv();

  const streamEnv = {
    ...baseEnv,
    GEMINI_API_KEY: 'test-stream-key',
    AI_CLIENT_FACTORY: () => ({
      models: {
        generateContent: async () => ({
          text: 'Fallback non-stream reply',
        }),
        generateContentStream: async () => {
          async function* gen() {
            yield { text: 'Here is a calm, ' };
            yield { text: 'realistic schedule for today.\n<<<DAYLINE_' };
            yield {
              text:
                'CARD>>>\n' +
                JSON.stringify({
                  cardKind: 'adjusted_day',
                  draftSummary: 'Adjusted Day Ready',
                  suggestedItems: [
                    {
                      action: 'schedule_task',
                      targetTaskId: 'locked-1',
                      title: 'Protected Task Must Be Stripped',
                      startTime: '09:00',
                      endTime: '10:00',
                      estimatedMinutes: 60,
                      priority: 'high',
                      reason: 'Illegal move',
                    },
                    {
                      action: 'create_task',
                      title: 'Finish Q4 Architecture Slides',
                      startTime: '14:00',
                      endTime: '15:00',
                      estimatedMinutes: 60,
                      priority: 'high',
                      reason: 'Peak afternoon window',
                    },
                  ],
                }) +
                '\n<<<END_DAYLINE_CARD>>>',
            };
          }
          return gen();
        },
      },
    }),
  } as unknown as WorkerEnv;

  try {
    const res = await app.fetch(
      new Request('http://localhost:3000/api/ai/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Dayline',
        },
        body: JSON.stringify({
          message: 'Plan my day around locked blocks',
          language: 'en',
          behaviorMode: 'on_demand',
          responseStyle: 'balanced',
          actionMode: 'plan_day',
          permittedContext: { tasks: { protectedIds: ['locked-1'] } },
          attachments: [
            {
              id: 'att-img',
              kind: 'image',
              title: 'whiteboard.png',
              mimeType: 'image/png',
              dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
            },
            {
              id: 'att-note',
              kind: 'file',
              title: 'Exam prep',
              textPreview: 'Review chapter 4',
            },
          ],
        }),
      }),
      streamEnv
    );

    assert.equal(res.status, 200);
    assert.ok((res.headers.get('content-type') ?? '').includes('text/event-stream'));

    const rawSse = await res.text();
    const events = rawSse
      .split('\n\n')
      .map((blk) => blk.trim())
      .filter((blk) => blk.startsWith('data:'))
      .map((blk) => JSON.parse(blk.replace(/^data:\s*/, '')) as Record<string, unknown>);

    const deltas = events.filter((e) => e.type === 'delta').map((e) => String(e.text ?? '')).join('');
    assert.equal(deltas.includes('<<<DAYLINE_CARD>>>'), false);
    assert.equal(deltas.includes('suggestedItems'), false);
    assert.match(deltas, /calm, realistic schedule/);

    const finalEv = events.find((e) => e.type === 'final') as
      | {
          reply: string;
          draft?: { items: Array<{ targetTaskId?: string; title: string }> };
          structuredCard?: { kind: string; adjustedBlocks?: Array<{ title: string }> };
        }
      | undefined;
    assert.ok(finalEv);
    assert.equal(finalEv.reply, 'Here is a calm, realistic schedule for today.');
    assert.equal(finalEv.draft?.items.length, 1);
    assert.equal(finalEv.draft?.items[0].title, 'Finish Q4 Architecture Slides');
    assert.equal(finalEv.structuredCard?.kind, 'adjusted_day');
    assert.equal(finalEv.structuredCard?.adjustedBlocks?.length, 1);
  } finally {
    close();
  }
});

test('POST /api/ai/capture validates inputs, returns 503 when key missing, and sanitizes Gemini multi-item output', async () => {
  const { app, env, close } = createTestEnv();
  try {
    // 1. Missing GEMINI_API_KEY -> 503 with friendly message
    const r503 = await reqJson(app, env, '/api/ai/capture', {
      method: 'POST',
      body: {
        text: 'Submit report tomorrow 3pm and spent $12 on lunch',
        language: 'en',
        todayIso: '2026-12-06',
        primaryCalendar: 'gregorian',
        defaultCurrency: 'USD',
      },
    });
    assert.equal(r503.status, 503);
    assert.match(String((r503.data as { error?: string }).error ?? ''), /GEMINI_API_KEY/i);

    // 2. Invalid payload -> 400
    const envWithKey = {
      ...env,
      GEMINI_API_KEY: 'test-key-capture',
      AI_CLIENT_FACTORY: () => ({
        models: {
          generateContent: async (params: { model: string; config?: { thinkingConfig?: { thinkingLevel?: string } } }) => {
            assert.equal(params.model, 'gemini-4-hydrogen');
            assert.equal(params.config?.thinkingConfig?.thinkingLevel, 'LOW');
            return {
              text: JSON.stringify({
                summary: 'Extracted 3 items',
                items: [
                  {
                    entityType: 'task',
                    title: 'Submit portfolio',
                    scheduledDate: '2026-12-07',
                    startTime: '17:00',
                    estimatedMinutes: 60,
                    priority: 'high',
                    projectName: 'Architecture',
                    tagNames: ['#urgent'],
                    subtasks: ['Export PDF', 'Upload draft'],
                    reason: 'Matched deadline wording',
                  },
                  {
                    entityType: 'expense',
                    title: 'Lunch',
                    amount: 15,
                    currency: 'EUR',
                    category: 'Food & Dining',
                    reason: 'Detected EUR expense',
                  },
                  {
                    entityType: 'water',
                    title: 'Water intake',
                    waterMl: 500,
                    reason: 'Hydration entry',
                  },
                ],
              }),
            };
          },
        },
      }),
    } as unknown as WorkerEnv;

    const r400 = await reqJson(app, envWithKey, '/api/ai/capture', {
      method: 'POST',
      body: { text: '' },
    });
    assert.equal(r400.status, 400);

    // 3. Valid multi-item AI extraction
    const r200 = await reqJson(app, envWithKey, '/api/ai/capture', {
      method: 'POST',
      body: {
        text: 'Submit portfolio tomorrow 5pm #Architecture, spent 15 EUR on lunch, drank 500 ml water',
        language: 'en',
        todayIso: '2026-12-06',
        primaryCalendar: 'gregorian',
        defaultCurrency: 'USD',
        projects: [{ id: 'proj-arch', title: 'Architecture' }],
        tags: [{ id: 'tag-1', name: 'urgent' }],
      },
    });
    assert.equal(r200.status, 200);
    const body = r200.data as {
      summary: string;
      items: Array<{
        entityType: string;
        title: string;
        projectId: string | null;
        tagNames: string[];
        subtasks: string[];
        amount: number | null;
        currency: string;
        waterMl: number | null;
      }>;
    };
    assert.equal(body.items.length, 3);
    assert.equal(body.items[0].entityType, 'task');
    assert.equal(body.items[0].projectId, 'proj-arch');
    assert.deepEqual(body.items[0].tagNames, ['urgent']);
    assert.deepEqual(body.items[0].subtasks, ['Export PDF', 'Upload draft']);
    assert.equal(body.items[1].entityType, 'expense');
    assert.equal(body.items[1].amount, 15);
    assert.equal(body.items[1].currency, 'EUR');
    assert.equal(body.items[2].entityType, 'water');
    assert.equal(body.items[2].waterMl, 500);
  } finally {
    close();
  }
});

test('POST /api/ai/master-plan validates CSRF, key, schema, and clamps dates', async () => {
  const { app, env, close } = createTestEnv();
  try {
    // 1. Missing CSRF header -> 403
    const r403 = await app.fetch(
      new Request('http://localhost/api/ai/master-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goalTitle: 'IELTS', startDate: '2026-03-01', endDate: '2026-06-30' }),
      }),
      env
    );
    assert.equal(r403.status, 403);

    // 2. Missing GEMINI_API_KEY -> 503
    const r503 = await reqJson(app, env, '/api/ai/master-plan', {
      method: 'POST',
      body: { goalTitle: 'IELTS', startDate: '2026-03-01', endDate: '2026-06-30' },
    });
    assert.equal(r503.status, 503);

    const envWithKey = {
      ...env,
      GEMINI_API_KEY: 'fake-test-key',
      AI_CLIENT_FACTORY: () => ({
        models: {
          generateContent: async (params: { model: string; config?: { thinkingConfig?: { thinkingLevel?: string } } }) => {
            assert.equal(params.model, 'gemini-4-hydrogen');
            assert.equal(params.config?.thinkingConfig?.thinkingLevel, 'LOW');
            return {
              text: JSON.stringify({
                summary: 'Phased IELTS prep plan',
                milestones: [
                  {
                    title: 'Baseline & Foundations',
                    description: 'Assess current band and close core gaps',
                    startDate: '2026-01-01', // outside goal start -> should clamp to 2026-03-01
                    endDate: '2026-04-15',
                    steps: [
                      {
                        title: 'Diagnostic mock exam',
                        description: 'Full timed exam',
                        startDate: '2026-02-20', // should clamp to milestone start 2026-03-01
                        endDate: '2026-03-10',
                        tasks: [
                          {
                            title: 'Complete timed reading test',
                            scheduledDate: '2026-03-05',
                            dueDate: '2026-03-12', // should clamp to step end 2026-03-10
                            estimatedMinutes: 60,
                            priority: 'high',
                          },
                        ],
                      },
                    ],
                  },
                ],
              }),
            };
          },
        },
      }),
    } as unknown as WorkerEnv;

    // 3. Invalid payload -> 400
    const r400 = await reqJson(app, envWithKey, '/api/ai/master-plan', {
      method: 'POST',
      body: { goalTitle: '', startDate: 'bad-date', endDate: '2026-06-30' },
    });
    assert.equal(r400.status, 400);

    // 4. Valid mocked AI response -> 200 with clamped dates
    const r200 = await reqJson(app, envWithKey, '/api/ai/master-plan', {
      method: 'POST',
      body: {
        goalTitle: 'Reach IELTS Band 7.5',
        goalDescription: 'Focus on speaking and writing tasks',
        startDate: '2026-03-01',
        endDate: '2026-06-30',
        language: 'en',
        primaryCalendar: 'gregorian',
        scheduleAutomatically: true,
      },
    });
    assert.equal(r200.status, 200);
    const data = r200.data as {
      summary: string;
      milestones: Array<{
        title: string;
        startDate: string;
        endDate: string;
        steps: Array<{
          startDate: string;
          endDate: string;
          tasks: Array<{ scheduledDate: string; dueDate: string; priority: string }>;
        }>;
      }>;
    };
    assert.equal(data.summary, 'Phased IELTS prep plan');
    assert.equal(data.milestones[0].startDate, '2026-03-01');
    assert.equal(data.milestones[0].steps[0].startDate, '2026-03-01');
    assert.equal(data.milestones[0].steps[0].tasks[0].dueDate, '2026-03-10');
    assert.equal(data.milestones[0].steps[0].tasks[0].priority, 'high');
  } finally {
    close();
  }
});




