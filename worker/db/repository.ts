import {
  ActiveFocusTimerSchema,
  ClassExceptionSchema,
  ClassScheduleSchema,
  ExerciseLogSchema,
  FinancialAccountSchema,
  FocusSessionSchema,
  HabitLogSchema,
  HabitSchema,
  LifeAreaSchema,
  MedicationLogSchema,
  MedicationSchema,
  MenstrualCycleLogSchema,
  MoneyEntrySchema,
  MoneySettingsSchema,
  PlanSchema,
  ProjectSchema,
  RecurrenceExceptionSchema,
  RecurrenceSeriesSchema,
  ReflectionSchema,
  ReusableListSchema,
  SavingsGoalSchema,
  SeasonGoalSchema,
  SeasonSchema,
  SubscriptionSchema,
  SubtaskSchema,
  TagSchema,
  TaskSchema,
  TemplateSchema,
  UserPreferencesSchema,
  WaterLogSchema,
  type DeviceInfo,
  type OutboxMutation,
  type SyncConflict,
  type Task,
} from '../../src/schema/dayline';
import { mergeEntityRecord, mergeTaskVersions } from '../../src/core/syncEngine';
import type { AuthContext, D1LikeDatabase } from '../types';

export const COLLECTION_ENTITIES = [
  'tasks',
  'subtasks',
  'plans',
  'lifeAreas',
  'projects',
  'tags',
  'habits',
  'habitLogs',
  'recurrenceSeries',
  'recurrenceExceptions',
  'templates',
  'focusSessions',
  'reflections',
  'seasons',
  'seasonGoals',
  'classes',
  'classExceptions',
  'medications',
  'medicationLogs',
  'exerciseLogs',
  'menstrualCycles',
  'waterLogs',
  'reusableLists',
  'moneyEntries',
  'financialAccounts',
  'subscriptions',
  'savingsGoals',
] as const;

export const SINGLETON_ENTITIES = ['moneySettings', 'preferences', 'activeFocusTimer'] as const;

const ENTITY_SCHEMAS = {
  tasks: TaskSchema,
  subtasks: SubtaskSchema,
  plans: PlanSchema,
  lifeAreas: LifeAreaSchema,
  projects: ProjectSchema,
  tags: TagSchema,
  habits: HabitSchema,
  habitLogs: HabitLogSchema,
  recurrenceSeries: RecurrenceSeriesSchema,
  recurrenceExceptions: RecurrenceExceptionSchema,
  templates: TemplateSchema,
  focusSessions: FocusSessionSchema,
  reflections: ReflectionSchema,
  seasons: SeasonSchema,
  seasonGoals: SeasonGoalSchema,
  classes: ClassScheduleSchema,
  classExceptions: ClassExceptionSchema,
  medications: MedicationSchema,
  medicationLogs: MedicationLogSchema,
  exerciseLogs: ExerciseLogSchema,
  menstrualCycles: MenstrualCycleLogSchema,
  waterLogs: WaterLogSchema,
  reusableLists: ReusableListSchema,
  moneyEntries: MoneyEntrySchema,
  financialAccounts: FinancialAccountSchema,
  subscriptions: SubscriptionSchema,
  savingsGoals: SavingsGoalSchema,
  moneySettings: MoneySettingsSchema,
  preferences: UserPreferencesSchema,
  activeFocusTimer: ActiveFocusTimerSchema,
} as const;

const TRACKED_CONFLICT_FIELDS: Record<string, string[]> = {
  subtasks: ['title', 'done'],
  plans: ['title', 'startDate', 'endDate', 'deadline', 'status', 'sortOrder', 'archivedAt'],
  lifeAreas: ['title', 'color'],
  projects: ['title', 'status', 'deadline', 'priority'],
  tags: ['name', 'color', 'section'],
  habits: ['title', 'frequency', 'targetPerWeek', 'targetValue'],
  habitLogs: ['completed', 'value', 'isRestDay', 'date'],
  recurrenceSeries: ['title', 'type', 'startTime', 'endTime'],
  recurrenceExceptions: ['action', 'movedToDate', 'overrideTitle'],
  templates: ['title', 'description'],
  focusSessions: ['durationMinutes', 'completed'],
  reflections: ['wins', 'blockers', 'energyLevel'],
  seasons: ['title', 'active'],
  seasonGoals: ['title', 'currentCount', 'targetCount'],
  classes: ['title', 'instructor', 'startDate', 'endDate'],
  classExceptions: ['action', 'overrideStartTime', 'overrideEndTime'],
  medications: ['name', 'dosage', 'active'],
  medicationLogs: ['status', 'loggedAt'],
  exerciseLogs: ['activityType', 'durationMinutes', 'date', 'intensity'],
  menstrualCycles: ['startDate', 'endDate', 'flowLevel'],
  waterLogs: ['date', 'amountMl', 'note'],
  reusableLists: ['title', 'kind'],
  moneyEntries: ['title', 'amount', 'currency', 'category', 'kind', 'date', 'confirmed'],
  financialAccounts: ['name', 'currency', 'initialBalance'],
  subscriptions: ['title', 'amount', 'billingCycle', 'nextBillingDate', 'active'],
  savingsGoals: ['title', 'targetAmount', 'currentAmount'],
};

export function computeNextFireAt(scheduledDate?: string | null, reminderTime?: string | null): string | null {
  if (!scheduledDate || !reminderTime) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate) || !/^\d{2}:\d{2}$/.test(reminderTime)) return null;
  return `${scheduledDate}T${reminderTime}:00Z`;
}

// ---------- Users, Sessions & Devices ----------

export async function findUserByEmail(db: D1LikeDatabase, email: string) {
  return db
    .prepare(
      'SELECT id, email, password_hash, display_name, role, google_sub, avatar_url, email_verified_at, created_at FROM users WHERE email = ? AND deleted_at IS NULL'
    )
    .bind(email.trim().toLowerCase())
    .first<{
      id: string;
      email: string;
      password_hash: string;
      display_name: string;
      role: string;
      google_sub: string | null;
      avatar_url: string | null;
      email_verified_at: string | null;
      created_at: string;
    }>();
}

export async function findUserByGoogleSub(db: D1LikeDatabase, googleSub: string) {
  return db
    .prepare(
      'SELECT id, email, password_hash, display_name, role, google_sub, avatar_url, email_verified_at, created_at FROM users WHERE google_sub = ? AND deleted_at IS NULL'
    )
    .bind(googleSub)
    .first<{
      id: string;
      email: string;
      password_hash: string;
      display_name: string;
      role: string;
      google_sub: string | null;
      avatar_url: string | null;
      email_verified_at: string | null;
      created_at: string;
    }>();
}

export async function linkGoogleSubToUser(
  db: D1LikeDatabase,
  params: { userId: string; googleSub: string; avatarUrl: string | null; nowIso: string }
) {
  await db
    .prepare(
      `UPDATE users
       SET google_sub = ?, avatar_url = COALESCE(?, avatar_url), email_verified_at = COALESCE(email_verified_at, ?), updated_at = ?
       WHERE id = ?`
    )
    .bind(params.googleSub, params.avatarUrl, params.nowIso, params.nowIso, params.userId)
    .run();
}

export async function createUser(
  db: D1LikeDatabase,
  params: {
    id: string;
    email: string;
    passwordHash: string;
    displayName: string;
    nowIso: string;
    googleSub?: string | null;
    avatarUrl?: string | null;
    emailVerifiedAt?: string | null;
  }
) {
  const normEmail = params.email.trim().toLowerCase();
  await db
    .prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, google_sub, avatar_url, email_verified_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'user', ?, ?, ?, ?, ?)`
    )
    .bind(
      params.id,
      normEmail,
      params.passwordHash,
      params.displayName.trim() || 'Dayline User',
      params.googleSub ?? null,
      params.avatarUrl ?? null,
      params.emailVerifiedAt ?? null,
      params.nowIso,
      params.nowIso
    )
    .run();

  await db
    .prepare(
      `INSERT INTO hub_cursors (user_id, seq, min_retained_seq, updated_at)
       VALUES (?, 0, 1, ?)
       ON CONFLICT(user_id) DO NOTHING`
    )
    .bind(params.id, params.nowIso)
    .run();
}

export async function createEmailOtp(
  db: D1LikeDatabase,
  params: { id: string; email: string; codeHash: string; expiresAt: string; nowIso: string }
) {
  const normEmail = params.email.trim().toLowerCase();
  await db
    .prepare('UPDATE email_otps SET used_at = ? WHERE email = ? AND used_at IS NULL')
    .bind(params.nowIso, normEmail)
    .run();

  await db
    .prepare(
      `INSERT INTO email_otps (id, email, code_hash, expires_at, attempts, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`
    )
    .bind(params.id, normEmail, params.codeHash, params.expiresAt, params.nowIso)
    .run();
}

export async function verifyEmailOtpRecord(
  db: D1LikeDatabase,
  params: { email: string; codeHash: string; nowIso: string }
): Promise<{ ok: boolean; error?: string }> {
  const normEmail = params.email.trim().toLowerCase();
  const latest = await db
    .prepare(
      `SELECT id, code_hash, expires_at, used_at, attempts
       FROM email_otps
       WHERE email = ? AND used_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .bind(normEmail)
    .first<{
      id: string;
      code_hash: string;
      expires_at: string;
      used_at: string | null;
      attempts: number;
    }>();

  if (!latest) {
    return { ok: false, error: 'No active verification code found. Request a new code.' };
  }
  if (latest.expires_at <= params.nowIso) {
    return { ok: false, error: 'Verification code has expired. Request a new code.' };
  }
  if (latest.attempts >= 5) {
    return { ok: false, error: 'Too many failed verification attempts. Request a new code.' };
  }
  if (latest.code_hash !== params.codeHash) {
    await db
      .prepare('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?')
      .bind(latest.id)
      .run();
    return { ok: false, error: 'Incorrect verification code.' };
  }

  await db
    .prepare('UPDATE email_otps SET used_at = ? WHERE id = ?')
    .bind(params.nowIso, latest.id)
    .run();
  return { ok: true };
}

export async function upsertDevice(
  db: D1LikeDatabase,
  params: { userId: string; deviceId: string; name: string; platform: string; nowIso: string }
) {
  await db
    .prepare(
      `INSERT INTO devices (user_id, id, name, platform, last_sync_at, last_seq, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, NULL)
       ON CONFLICT(user_id, id) DO UPDATE SET
         name = excluded.name,
         updated_at = excluded.updated_at,
         deleted_at = NULL`
    )
    .bind(
      params.userId,
      params.deviceId,
      params.name,
      params.platform || 'web',
      params.nowIso,
      params.nowIso,
      params.nowIso
    )
    .run();
}

export async function createSession(
  db: D1LikeDatabase,
  params: { id: string; userId: string; tokenHash: string; deviceId: string; expiresAt: string; nowIso: string }
) {
  await db
    .prepare(
      `INSERT INTO sessions (id, user_id, token_hash, device_id, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(params.id, params.userId, params.tokenHash, params.deviceId, params.expiresAt, params.nowIso)
    .run();
}

export async function getAuthContextByTokenHash(
  db: D1LikeDatabase,
  tokenHash: string,
  nowIso: string
): Promise<AuthContext | null> {
  const row = await db
    .prepare(
      `SELECT s.id AS session_id, s.user_id, s.device_id, s.expires_at, s.revoked_at,
              u.email, u.display_name, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND u.deleted_at IS NULL`
    )
    .bind(tokenHash)
    .first<{
      session_id: string;
      user_id: string;
      device_id: string;
      expires_at: string;
      revoked_at: string | null;
      email: string;
      display_name: string;
      role: string;
    }>();

  if (!row || row.revoked_at || row.expires_at <= nowIso) {
    return null;
  }

  return {
    userId: row.user_id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    deviceId: row.device_id,
    sessionId: row.session_id,
  };
}

export async function revokeSessionById(db: D1LikeDatabase, sessionId: string, nowIso: string) {
  await db
    .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?')
    .bind(nowIso, sessionId)
    .run();
}

export async function listUserDevices(db: D1LikeDatabase, userId: string): Promise<DeviceInfo[]> {
  const res = await db
    .prepare(
      `SELECT id, name, platform, last_sync_at
       FROM devices
       WHERE user_id = ? AND deleted_at IS NULL
       ORDER BY updated_at DESC`
    )
    .bind(userId)
    .all<{ id: string; name: string; platform: string; last_sync_at: string | null }>();

  return res.results.map((d) => ({
    id: d.id,
    name: d.name,
    platform: d.platform === 'ios' || d.platform === 'desktop' ? d.platform : 'web',
    lastSyncAt: d.last_sync_at,
  }));
}

export async function softDeleteDevice(db: D1LikeDatabase, userId: string, deviceId: string, nowIso: string) {
  const res = await db
    .prepare('UPDATE devices SET deleted_at = ?, updated_at = ? WHERE user_id = ? AND id = ?')
    .bind(nowIso, nowIso, userId, deviceId)
    .run();
  return res.meta.changes > 0;
}

// ---------- Sync Push / Pull / Snapshot / Conflict Resolution ----------

export interface RejectedMutation {
  clientMutationId: string;
  error: string;
}

export interface SyncPushOutcome {
  seq: number;
  ackedIds: string[];
  rejected: RejectedMutation[];
  conflicts: SyncConflict[];
}

async function ensureHubCursor(db: D1LikeDatabase, userId: string, nowIso: string): Promise<number> {
  await db
    .prepare(
      `INSERT INTO hub_cursors (user_id, seq, min_retained_seq, updated_at)
       VALUES (?, 0, 1, ?)
       ON CONFLICT(user_id) DO NOTHING`
    )
    .bind(userId, nowIso)
    .run();
  const row = await db
    .prepare('SELECT seq FROM hub_cursors WHERE user_id = ?')
    .bind(userId)
    .first<{ seq: number }>();
  return Number(row?.seq ?? 0);
}

async function recordHistoryRow(
  db: D1LikeDatabase,
  params: {
    userId: string;
    entity: string;
    entityId: string;
    version: number;
    hlc: string;
    deviceId: string;
    payloadJson: string;
    nowIso: string;
  }
) {
  await db
    .prepare(
      `INSERT INTO record_history (id, user_id, entity, entity_id, version, hlc, device_id, payload_json, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      `hist-${crypto.randomUUID()}`,
      params.userId,
      params.entity,
      params.entityId,
      params.version,
      params.hlc,
      params.deviceId,
      params.payloadJson,
      params.nowIso
    )
    .run();
}

async function insertConflicts(db: D1LikeDatabase, userId: string, conflicts: SyncConflict[], nowIso: string) {
  for (const c of conflicts) {
    await db
      .prepare(
        `INSERT INTO sync_conflicts (user_id, id, entity, entity_id, entity_title, field, local_value, remote_value, resolved_with, detected_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, id) DO NOTHING`
      )
      .bind(
        userId,
        c.id,
        c.entity,
        c.entityId,
        c.entityTitle,
        c.field,
        c.localValue,
        c.remoteValue,
        c.resolvedWith,
        c.detectedAt,
        nowIso
      )
      .run();
  }
}

export async function processSyncPush(
  db: D1LikeDatabase,
  userId: string,
  deviceId: string,
  mutations: OutboxMutation[],
  nowIso: string
): Promise<SyncPushOutcome> {
  await upsertDevice(db, {
    userId,
    deviceId,
    name: deviceId.startsWith('web-') ? 'Web Client' : `Device ${deviceId.slice(0, 8)}`,
    platform: 'web',
    nowIso,
  });

  let seq = await ensureHubCursor(db, userId, nowIso);
  const ackedIds: string[] = [];
  const rejected: RejectedMutation[] = [];
  const allConflicts: SyncConflict[] = [];

  for (const mut of mutations) {
    const alreadyProcessed = await db
      .prepare('SELECT seq FROM processed_mutations WHERE user_id = ? AND client_mutation_id = ?')
      .bind(userId, mut.clientMutationId)
      .first<{ seq: number }>();

    if (alreadyProcessed) {
      ackedIds.push(mut.clientMutationId);
      continue;
    }

    const schema = ENTITY_SCHEMAS[mut.entity as keyof typeof ENTITY_SCHEMAS];
    if (!schema) {
      rejected.push({ clientMutationId: mut.clientMutationId, error: `Unsupported entity "${mut.entity}"` });
      continue;
    }

    const parsedPayload = schema.safeParse(mut.payload);
    if (!parsedPayload.success) {
      rejected.push({
        clientMutationId: mut.clientMutationId,
        error: `Validation failed for ${mut.entity}: ${parsedPayload.error.issues[0]?.message ?? 'invalid payload'}`,
      });
      continue;
    }

    let finalPayload: Record<string, unknown> = parsedPayload.data as Record<string, unknown>;

    if (mut.entity === 'tasks') {
      const incoming = parsedPayload.data as Task;
      const existingRow = await db
        .prepare('SELECT payload_json, version, hlc FROM tasks WHERE user_id = ? AND id = ?')
        .bind(userId, incoming.id)
        .first<{ payload_json: string; version: number; hlc: string }>();

      let savedTask = incoming;
      if (existingRow) {
        const existingTask = JSON.parse(existingRow.payload_json) as Task;
        await recordHistoryRow(db, {
          userId,
          entity: 'tasks',
          entityId: incoming.id,
          version: existingRow.version,
          hlc: existingRow.hlc,
          deviceId,
          payloadJson: existingRow.payload_json,
          nowIso,
        });

        if (existingTask.version >= incoming.version && mut.baseVersion < existingTask.version) {
          const { merged, conflicts } = mergeTaskVersions(incoming, existingTask, nowIso, mut.hlc, existingRow.hlc);
          savedTask = merged;
          if (conflicts.length > 0) {
            allConflicts.push(...conflicts);
            await insertConflicts(db, userId, conflicts, nowIso);
          }
        }
      }

      if (mut.op === 'delete' && !savedTask.deletedAt) {
        savedTask = { ...savedTask, deletedAt: nowIso, updatedAt: nowIso };
      } else if (mut.op === 'restore') {
        savedTask = { ...savedTask, deletedAt: null, archivedAt: null, updatedAt: nowIso };
      }

      finalPayload = savedTask as Record<string, unknown>;
      const payloadJson = JSON.stringify(savedTask);
      const nextFireAt = computeNextFireAt(savedTask.scheduledDate, savedTask.reminderTime);

      await db
        .prepare(
          `INSERT INTO tasks (
             user_id, id, title, scheduled_date, deadline, start_time, end_time,
             reminder_time, next_fire_at, status, protected, series_id, occurrence_date,
             legacy_id, migration_id, version, hlc, updated_at, deleted_at, payload_json
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             title = excluded.title,
             scheduled_date = excluded.scheduled_date,
             deadline = excluded.deadline,
             start_time = excluded.start_time,
             end_time = excluded.end_time,
             reminder_time = excluded.reminder_time,
             next_fire_at = excluded.next_fire_at,
             status = excluded.status,
             protected = excluded.protected,
             series_id = excluded.series_id,
             occurrence_date = excluded.occurrence_date,
             legacy_id = COALESCE(excluded.legacy_id, tasks.legacy_id),
             migration_id = COALESCE(excluded.migration_id, tasks.migration_id),
             version = excluded.version,
             hlc = excluded.hlc,
             updated_at = excluded.updated_at,
             deleted_at = excluded.deleted_at,
             payload_json = excluded.payload_json`
        )
        .bind(
          userId,
          savedTask.id,
          savedTask.title,
          savedTask.scheduledDate,
          savedTask.deadline,
          savedTask.startTime,
          savedTask.endTime,
          savedTask.reminderTime,
          nextFireAt,
          savedTask.status,
          savedTask.protected ? 1 : 0,
          savedTask.seriesId,
          savedTask.occurrenceDate,
          savedTask.legacyId ?? null,
          savedTask.migrationId ?? null,
          savedTask.version,
          mut.hlc,
          savedTask.updatedAt,
          savedTask.deletedAt,
          payloadJson
        )
        .run();
    } else if ((SINGLETON_ENTITIES as readonly string[]).includes(mut.entity)) {
      const payloadJson = JSON.stringify(finalPayload);
      const existingSingleton = await db
        .prepare('SELECT version FROM user_singletons WHERE user_id = ? AND key = ?')
        .bind(userId, mut.entity)
        .first<{ version: number }>();
      const nextVersion = (existingSingleton?.version ?? 0) + 1;
      await db
        .prepare(
          `INSERT INTO user_singletons (user_id, key, version, hlc, updated_at, payload_json)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, key) DO UPDATE SET
             version = excluded.version,
             hlc = excluded.hlc,
             updated_at = excluded.updated_at,
             payload_json = excluded.payload_json`
        )
        .bind(userId, mut.entity, nextVersion, mut.hlc, nowIso, payloadJson)
        .run();
    } else {
      type VersionedObj = {
        id: string;
        version: number;
        updatedAt: string;
        deletedAt?: string | null;
        title?: string;
        name?: string;
      };
      const incoming = parsedPayload.data as VersionedObj;
      const existingRow = await db
        .prepare('SELECT payload_json, version, hlc FROM sync_entities WHERE user_id = ? AND entity = ? AND id = ?')
        .bind(userId, mut.entity, incoming.id)
        .first<{ payload_json: string; version: number; hlc: string }>();

      let savedObj = incoming;
      if (existingRow) {
        const existingObj = JSON.parse(existingRow.payload_json) as VersionedObj;
        await recordHistoryRow(db, {
          userId,
          entity: mut.entity,
          entityId: incoming.id,
          version: existingRow.version,
          hlc: existingRow.hlc,
          deviceId,
          payloadJson: existingRow.payload_json,
          nowIso,
        });

        if (existingObj.version >= incoming.version && mut.baseVersion < existingObj.version) {
          const tracked = (TRACKED_CONFLICT_FIELDS[mut.entity] ?? []) as Array<keyof VersionedObj>;
          const { merged, conflicts } = mergeEntityRecord(
            mut.entity,
            incoming,
            existingObj,
            nowIso,
            tracked,
            mut.hlc,
            existingRow.hlc
          );
          savedObj = merged;
          if (conflicts.length > 0) {
            allConflicts.push(...conflicts);
            await insertConflicts(db, userId, conflicts, nowIso);
          }
        }
      }

      if (mut.op === 'delete' && !savedObj.deletedAt) {
        savedObj = { ...savedObj, deletedAt: nowIso, updatedAt: nowIso };
      } else if (mut.op === 'restore') {
        savedObj = { ...savedObj, deletedAt: null, updatedAt: nowIso };
      }

      finalPayload = savedObj as Record<string, unknown>;
      const payloadJson = JSON.stringify(savedObj);

      await db
        .prepare(
          `INSERT INTO sync_entities (user_id, entity, id, version, hlc, updated_at, deleted_at, payload_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, entity, id) DO UPDATE SET
             version = excluded.version,
             hlc = excluded.hlc,
             updated_at = excluded.updated_at,
             deleted_at = excluded.deleted_at,
             payload_json = excluded.payload_json`
        )
        .bind(
          userId,
          mut.entity,
          savedObj.id,
          savedObj.version,
          mut.hlc,
          savedObj.updatedAt,
          savedObj.deletedAt ?? null,
          payloadJson
        )
        .run();
    }

    seq += 1;
    await db
      .prepare(
        `INSERT INTO changes (user_id, seq, entity, entity_id, op, hlc, device_id, client_mutation_id, payload_json, ts)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        userId,
        seq,
        mut.entity,
        mut.entityId,
        mut.op,
        mut.hlc,
        deviceId,
        mut.clientMutationId,
        JSON.stringify(finalPayload),
        nowIso
      )
      .run();

    await db
      .prepare(
        `INSERT INTO processed_mutations (user_id, client_mutation_id, seq, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .bind(userId, mut.clientMutationId, seq, nowIso)
      .run();

    ackedIds.push(mut.clientMutationId);
  }

  await db
    .prepare('UPDATE hub_cursors SET seq = ?, updated_at = ? WHERE user_id = ?')
    .bind(seq, nowIso, userId)
    .run();

  await db
    .prepare('UPDATE devices SET last_sync_at = ?, last_seq = ?, updated_at = ? WHERE user_id = ? AND id = ?')
    .bind(nowIso, seq, nowIso, userId, deviceId)
    .run();

  return {
    seq,
    ackedIds,
    rejected,
    conflicts: allConflicts,
  };
}

export interface PullChangeItem {
  seq: number;
  entity: string;
  entityId: string;
  op: string;
  hlc: string;
  deviceId: string;
  clientMutationId: string;
  payload: Record<string, unknown>;
  ts: string;
}

export async function getSyncChangesSince(db: D1LikeDatabase, userId: string, since: number) {
  const cursor = await db
    .prepare('SELECT seq, min_retained_seq FROM hub_cursors WHERE user_id = ?')
    .bind(userId)
    .first<{ seq: number; min_retained_seq: number }>();

  const currentSeq = Number(cursor?.seq ?? 0);
  const minRetainedSeq = Number(cursor?.min_retained_seq ?? 1);
  const cursorExpired = (since > 0 && since < minRetainedSeq - 1) || since > currentSeq;

  const changeRows = cursorExpired
    ? { results: [] }
    : await db
        .prepare(
          `SELECT seq, entity, entity_id, op, hlc, device_id, client_mutation_id, payload_json, ts
           FROM changes
           WHERE user_id = ? AND seq > ?
           ORDER BY seq ASC
           LIMIT 500`
        )
        .bind(userId, since)
        .all<{
          seq: number;
          entity: string;
          entity_id: string;
          op: string;
          hlc: string;
          device_id: string;
          client_mutation_id: string;
          payload_json: string;
          ts: string;
        }>();

  const changes: PullChangeItem[] = changeRows.results.map((r) => ({
    seq: r.seq,
    entity: r.entity,
    entityId: r.entity_id,
    op: r.op,
    hlc: r.hlc,
    deviceId: r.device_id,
    clientMutationId: r.client_mutation_id,
    payload: JSON.parse(r.payload_json) as Record<string, unknown>,
    ts: r.ts,
  }));

  const conflictRows = await db
    .prepare(
      `SELECT id, entity, entity_id, entity_title, field, local_value, remote_value, resolved_with, detected_at
       FROM sync_conflicts
       WHERE user_id = ?
       ORDER BY detected_at DESC
       LIMIT 40`
    )
    .bind(userId)
    .all<{
      id: string;
      entity: string;
      entity_id: string;
      entity_title: string;
      field: string;
      local_value: string;
      remote_value: string;
      resolved_with: string;
      detected_at: string;
    }>();

  const conflicts: SyncConflict[] = conflictRows.results.map((c) => ({
    id: c.id,
    entity: c.entity,
    entityId: c.entity_id,
    entityTitle: c.entity_title,
    field: c.field,
    localValue: c.local_value,
    remoteValue: c.remote_value,
    resolvedWith: c.resolved_with === 'local' || c.resolved_with === 'remote' ? c.resolved_with : 'unresolved',
    detectedAt: c.detected_at,
  }));

  return {
    seq: currentSeq,
    minRetainedSeq,
    cursorExpired,
    changes,
    conflicts,
  };
}

export async function getFullSnapshot(db: D1LikeDatabase, userId: string) {
  const cursor = await db
    .prepare('SELECT seq, min_retained_seq FROM hub_cursors WHERE user_id = ?')
    .bind(userId)
    .first<{ seq: number; min_retained_seq: number }>();

  const tasksRes = await db
    .prepare('SELECT payload_json FROM tasks WHERE user_id = ? ORDER BY updated_at DESC')
    .bind(userId)
    .all<{ payload_json: string }>();

  const entitiesRes = await db
    .prepare('SELECT entity, payload_json FROM sync_entities WHERE user_id = ? ORDER BY updated_at DESC')
    .bind(userId)
    .all<{ entity: string; payload_json: string }>();

  const singletonsRes = await db
    .prepare('SELECT key, payload_json FROM user_singletons WHERE user_id = ?')
    .bind(userId)
    .all<{ key: string; payload_json: string }>();

  const conflictRows = await db
    .prepare(
      `SELECT id, entity, entity_id, entity_title, field, local_value, remote_value, resolved_with, detected_at
       FROM sync_conflicts
       WHERE user_id = ?
       ORDER BY detected_at DESC`
    )
    .bind(userId)
    .all<{
      id: string;
      entity: string;
      entity_id: string;
      entity_title: string;
      field: string;
      local_value: string;
      remote_value: string;
      resolved_with: string;
      detected_at: string;
    }>();

  const devices = await listUserDevices(db, userId);

  const collections: Record<string, unknown[]> = {
    tasks: tasksRes.results.map((r) => JSON.parse(r.payload_json)),
    subtasks: [],
    plans: [],
    lifeAreas: [],
    projects: [],
    tags: [],
    habits: [],
    habitLogs: [],
    recurrenceSeries: [],
    recurrenceExceptions: [],
    templates: [],
    focusSessions: [],
    reflections: [],
    seasons: [],
    seasonGoals: [],
    classes: [],
    classExceptions: [],
    medications: [],
    medicationLogs: [],
    exerciseLogs: [],
    menstrualCycles: [],
    waterLogs: [],
    reusableLists: [],
    moneyEntries: [],
    financialAccounts: [],
    subscriptions: [],
    savingsGoals: [],
  };

  for (const row of entitiesRes.results) {
    if (Array.isArray(collections[row.entity])) {
      collections[row.entity].push(JSON.parse(row.payload_json));
    }
  }

  const singletons: Record<string, unknown> = {};
  for (const row of singletonsRes.results) {
    singletons[row.key] = JSON.parse(row.payload_json);
  }

  const conflicts: SyncConflict[] = conflictRows.results.map((c) => ({
    id: c.id,
    entity: c.entity,
    entityId: c.entity_id,
    entityTitle: c.entity_title,
    field: c.field,
    localValue: c.local_value,
    remoteValue: c.remote_value,
    resolvedWith: c.resolved_with === 'local' || c.resolved_with === 'remote' ? c.resolved_with : 'unresolved',
    detectedAt: c.detected_at,
  }));

  return {
    seq: Number(cursor?.seq ?? 0),
    minRetainedSeq: Number(cursor?.min_retained_seq ?? 1),
    collections,
    singletons,
    conflicts,
    devices,
  };
}

export async function resolveConflictInDb(
  db: D1LikeDatabase,
  userId: string,
  conflictId: string,
  choice: 'local' | 'remote',
  nowIso: string
) {
  const row = await db
    .prepare('SELECT * FROM sync_conflicts WHERE user_id = ? AND id = ?')
    .bind(userId, conflictId)
    .first<{
      id: string;
      entity: string;
      entity_id: string;
      field: string;
      local_value: string;
      remote_value: string;
      resolved_with: string;
    }>();

  if (!row) return { ok: false as const, error: 'Conflict not found.' };

  await db
    .prepare('UPDATE sync_conflicts SET resolved_with = ?, updated_at = ? WHERE user_id = ? AND id = ?')
    .bind(choice, nowIso, userId, conflictId)
    .run();

  const chosenVal = choice === 'local' ? row.local_value : row.remote_value;
  let updatedPayload: Record<string, unknown> | null = null;

  if (row.entity === 'tasks') {
    const taskRow = await db
      .prepare('SELECT payload_json FROM tasks WHERE user_id = ? AND id = ?')
      .bind(userId, row.entity_id)
      .first<{ payload_json: string }>();
    if (taskRow) {
      const task = JSON.parse(taskRow.payload_json) as Task;
      if (row.field === 'deletedAt') {
        task.deletedAt = chosenVal === 'Deleted' || chosenVal === 'حذف‌شده' ? nowIso : null;
      } else if (row.field === 'title' && chosenVal !== 'Empty' && chosenVal !== 'خالی') {
        task.title = chosenVal;
      } else if (row.field === 'notes') {
        task.notes = chosenVal === 'Empty' || chosenVal === 'خالی' ? '' : chosenVal;
      } else if (row.field === 'scheduledDate') {
        task.scheduledDate = chosenVal === 'Empty' || chosenVal === 'خالی' ? null : chosenVal;
      } else if (row.field === 'deadline') {
        task.deadline = chosenVal === 'Empty' || chosenVal === 'خالی' ? null : chosenVal;
      } else if (row.field === 'status' && (chosenVal === 'pending' || chosenVal === 'done' || chosenVal === 'wont_do')) {
        task.status = chosenVal;
      }
      task.version += 1;
      task.updatedAt = nowIso;
      updatedPayload = task as Record<string, unknown>;
      await db
        .prepare('UPDATE tasks SET title = ?, scheduled_date = ?, deadline = ?, status = ?, version = ?, updated_at = ?, deleted_at = ?, payload_json = ? WHERE user_id = ? AND id = ?')
        .bind(task.title, task.scheduledDate, task.deadline, task.status, task.version, task.updatedAt, task.deletedAt, JSON.stringify(task), userId, task.id)
        .run();
    }
  }

  let seq = await ensureHubCursor(db, userId, nowIso);
  if (updatedPayload) {
    seq += 1;
    await db
      .prepare('UPDATE hub_cursors SET seq = ?, updated_at = ? WHERE user_id = ?')
      .bind(seq, nowIso, userId)
      .run();
    await db
      .prepare(
        `INSERT INTO changes (user_id, seq, entity, entity_id, op, hlc, device_id, client_mutation_id, payload_json, ts)
         VALUES (?, ?, ?, ?, 'upsert', ?, 'server', ?, ?, ?)`
      )
      .bind(userId, seq, row.entity, row.entity_id, `${Date.now()}:0000-server`, `resolve-${conflictId}`, JSON.stringify(updatedPayload), nowIso)
      .run();
  }

  return { ok: true as const, seq };
}

export async function claimLegacyHubState(
  db: D1LikeDatabase,
  userId: string,
  deviceId: string,
  legacyJsonRaw: string,
  nowIso: string
): Promise<{ importedTasks: number; seq: number }> {
  const parsed = JSON.parse(legacyJsonRaw) as { tasks?: Record<string, unknown> };
  const legacyTasks = parsed.tasks ? Object.values(parsed.tasks) : [];
  const mutations: OutboxMutation[] = [];

  for (const rawTask of legacyTasks) {
    const tParse = TaskSchema.safeParse(rawTask);
    if (!tParse.success) continue;
    const t = tParse.data;
    const exists = await db
      .prepare('SELECT id FROM tasks WHERE user_id = ? AND (id = ? OR legacy_id = ?)')
      .bind(userId, t.id, t.id)
      .first<{ id: string }>();
    if (exists) continue;
    mutations.push({
      clientMutationId: `legacy-claim-${t.id}`,
      entity: 'tasks',
      entityId: t.id,
      op: 'upsert',
      payload: { ...t, legacyId: t.legacyId ?? t.id, updatedAt: nowIso },
      baseVersion: 0,
      hlc: `${Date.now()}:0000-${deviceId}`,
      status: 'local',
      createdAt: nowIso,
    });
  }

  if (mutations.length === 0) {
    const seq = await ensureHubCursor(db, userId, nowIso);
    return { importedTasks: 0, seq };
  }

  const outcome = await processSyncPush(db, userId, deviceId, mutations, nowIso);
  return { importedTasks: outcome.ackedIds.length, seq: outcome.seq };
}

// ---------- AI Drafts, Authoritative Protection, Backups & Cron Helpers ----------

export async function getProtectedAndDoneTaskIds(db: D1LikeDatabase, userId: string): Promise<Set<string>> {
  const res = await db
    .prepare("SELECT id FROM tasks WHERE user_id = ? AND (protected = 1 OR status != 'pending')")
    .bind(userId)
    .all<{ id: string }>();
  return new Set(res.results.map((r) => r.id));
}

export async function saveAIDraftInDb(
  db: D1LikeDatabase,
  userId: string,
  draft: { id: string; summary: string; status: string; createdAt: string; items: unknown[] }
) {
  await db
    .prepare(
      `INSERT INTO ai_drafts (user_id, id, status, summary, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET
         status = excluded.status,
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`
    )
    .bind(userId, draft.id, draft.status, draft.summary, JSON.stringify(draft), draft.createdAt, draft.createdAt)
    .run();
}

export async function getAIDraftFromDb(db: D1LikeDatabase, userId: string, draftId: string) {
  const row = await db
    .prepare('SELECT payload_json FROM ai_drafts WHERE user_id = ? AND id = ?')
    .bind(userId, draftId)
    .first<{ payload_json: string }>();
  return row ? (JSON.parse(row.payload_json) as Record<string, unknown>) : null;
}

export async function recordBackupMetadata(
  db: D1LikeDatabase,
  params: {
    userId: string;
    id: string;
    kind: 'manual' | 'nightly';
    r2Key: string;
    checksum: string;
    schemaVersion: number;
    recordCount: number;
    sizeBytes: number;
    nowIso: string;
  }
) {
  await db
    .prepare(
      `INSERT INTO backups (user_id, id, kind, r2_key, checksum, schema_version, record_count, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      params.userId,
      params.id,
      params.kind,
      params.r2Key,
      params.checksum,
      params.schemaVersion,
      params.recordCount,
      params.sizeBytes,
      params.nowIso
    )
    .run();
}

export async function listUserBackups(db: D1LikeDatabase, userId: string) {
  const res = await db
    .prepare(
      `SELECT id, kind, r2_key, checksum, schema_version, record_count, size_bytes, created_at
       FROM backups
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 25`
    )
    .bind(userId)
    .all<{
      id: string;
      kind: string;
      r2_key: string;
      checksum: string;
      schema_version: number;
      record_count: number;
      size_bytes: number;
      created_at: string;
    }>();
  return res.results;
}

export async function findDueReminderTasks(db: D1LikeDatabase, windowStartIso: string, windowEndIso: string) {
  const res = await db
    .prepare(
      `SELECT user_id, id, title, next_fire_at
       FROM tasks
       WHERE status = 'pending' AND deleted_at IS NULL
         AND next_fire_at IS NOT NULL
         AND next_fire_at >= ? AND next_fire_at <= ?`
    )
    .bind(windowStartIso, windowEndIso)
    .all<{ user_id: string; id: string; title: string; next_fire_at: string }>();
  return res.results;
}

export async function purgeExpiredSoftDeletes(db: D1LikeDatabase, cutoffIso: string) {
  const tRes = await db
    .prepare('DELETE FROM tasks WHERE deleted_at IS NOT NULL AND deleted_at < ?')
    .bind(cutoffIso)
    .run();
  const eRes = await db
    .prepare('DELETE FROM sync_entities WHERE deleted_at IS NOT NULL AND deleted_at < ?')
    .bind(cutoffIso)
    .run();
  return { tasksPurged: tRes.meta.changes, entitiesPurged: eRes.meta.changes };
}
