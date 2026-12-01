import { openDB, type IDBPDatabase } from 'idb';
import {
  DEFAULT_DASHBOARD_MODULES,
  DEFAULT_PLANNER_MODULES,
  DaylineStoreSchema,
  type DaylineStore,
  type DeviceInfo,
  type OutboxMutation,
  type SyncConflict,
} from '../schema/dayline';
import { createInitialSeedStore } from '../data/seed';
import { materializeRollingOccurrences } from '../core/recurrence';
import { DEFAULT_BUDGET_CATEGORIES, getMonthBoundsIso } from '../core/planner';
import { todayIso } from '../core/calendar';

const DB_NAME = 'dayline-local-first-v2';
const STORE_NAME = 'snapshots';
const LEGACY_SNAPSHOT_KEY = 'primary-workspace';
const DEVICE_KEY = 'dayline_device_id';

export interface AuthUserInfo {
  id: string;
  email: string;
  displayName: string;
  role: string;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'dev-server';
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = `web-${crypto.randomUUID().slice(0, 8)}`;
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

function snapshotKey(namespace: string): string {
  return `workspace-${namespace || 'guest'}`;
}

function quarantineKey(namespace: string): string {
  return `quarantine-${namespace || 'guest'}`;
}

async function getDb(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    },
  });
}

function normalizeLoadedStore(store: DaylineStore, today: string): { store: DaylineStore; changed: boolean } {
  let changed = false;
  if (!store.moneySettings.categories || store.moneySettings.categories.length === 0) {
    store.moneySettings.categories = DEFAULT_BUDGET_CATEGORIES.map((c) => ({ ...c }));
    changed = true;
  }
  if (!store.moneySettings.budgetStart || !store.moneySettings.budgetEnd) {
    const bounds = getMonthBoundsIso(today);
    store.moneySettings.budgetStart = store.moneySettings.budgetStart || bounds.start;
    store.moneySettings.budgetEnd = store.moneySettings.budgetEnd || bounds.end;
    changed = true;
  }
  const existingModIds = new Set((store.preferences.plannerModules ?? []).map((m) => m.id));
  const filteredPlannerMods = (store.preferences.plannerModules ?? []).filter(
    (m) => m.id !== 'goals' && m.id !== 'coach'
  );
  if (filteredPlannerMods.length !== (store.preferences.plannerModules ?? []).length) {
    store.preferences.plannerModules = filteredPlannerMods.map((m, idx) => ({ ...m, order: idx }));
    changed = true;
  }
  const cleanPlannerIds = new Set((store.preferences.plannerModules ?? []).map((m) => m.id));
  const missingMods = DEFAULT_PLANNER_MODULES.filter((m) => !cleanPlannerIds.has(m.id) && !existingModIds.has(m.id));
  if (missingMods.length > 0) {
    const startOrder = store.preferences.plannerModules.length;
    store.preferences.plannerModules = [
      ...store.preferences.plannerModules,
      ...missingMods.map((m, idx) => ({ ...m, order: startOrder + idx })),
    ];
    changed = true;
  }

  // Migrate legacy schedule_health dashboard module into separate classes & health_meds modules
  const rawDash = store.preferences.dashboardModules ?? [];
  if (rawDash.some((m) => m.id === 'schedule_health')) {
    const migrated: typeof rawDash = [];
    for (const m of rawDash.slice().sort((a, b) => a.order - b.order)) {
      if (m.id === 'schedule_health') {
        migrated.push({ id: 'classes', visible: m.visible, order: migrated.length, collapsed: m.collapsed ?? false });
        migrated.push({ id: 'health_meds', visible: m.visible, order: migrated.length, collapsed: m.collapsed ?? false });
      } else {
        migrated.push({ ...m, order: migrated.length, collapsed: m.collapsed ?? false });
      }
    }
    store.preferences.dashboardModules = migrated;
    changed = true;
  } else {
    const dashIds = new Set(rawDash.map((m) => m.id));
    const missingDash = DEFAULT_DASHBOARD_MODULES.filter((m) => !dashIds.has(m.id));
    if (missingDash.length > 0) {
      const startOrder = rawDash.length;
      store.preferences.dashboardModules = [
        ...rawDash,
        ...missingDash.map((m, idx) => ({ ...m, order: startOrder + idx })),
      ];
      changed = true;
    }
  }
  const additions = materializeRollingOccurrences(
    store.recurrenceSeries,
    store.recurrenceExceptions,
    store.tasks,
    today,
    new Date().toISOString()
  );
  if (additions.length > 0) {
    store.tasks = [...store.tasks, ...additions];
    changed = true;
  }
  return { store, changed };
}

export type LoadLocalStoreResult =
  | { status: 'ok'; store: DaylineStore; isFirstSeed: boolean }
  | { status: 'corrupt'; rawBackupJson: string; error: string };

export async function loadLocalStore(namespace = 'guest', seedOnMissing = true): Promise<LoadLocalStoreResult> {
  const deviceId = getOrCreateDeviceId();
  const today = todayIso();
  const key = snapshotKey(namespace);

  try {
    const db = await getDb();
    let raw = await db.get(STORE_NAME, key);

    // One-time non-destructive migration from legacy single key when loading guest namespace
    if (!raw && namespace === 'guest') {
      const legacyRaw = await db.get(STORE_NAME, LEGACY_SNAPSHOT_KEY);
      if (legacyRaw) {
        raw = legacyRaw;
      }
    }

    if (raw !== undefined && raw !== null) {
      const parsed = DaylineStoreSchema.safeParse(raw);
      if (parsed.success) {
        const { store, changed } = normalizeLoadedStore(parsed.data, today);
        if (changed || (namespace === 'guest' && !(await db.get(STORE_NAME, key)))) {
          await db.put(STORE_NAME, store, key);
        }
        return { status: 'ok', store, isFirstSeed: false };
      }

      // P0-3: Crash-safe quarantine! Never overwrite corrupt or incompatible existing workspace data!
      const rawBackupJson = JSON.stringify(raw, null, 2);
      await db.put(STORE_NAME, rawBackupJson, quarantineKey(namespace));
      return {
        status: 'corrupt',
        rawBackupJson,
        error: parsed.error.issues[0]?.message ?? 'Stored workspace schema validation failed.',
      };
    }

    // Check if an unresolved quarantine exists for this namespace
    const existingQuarantine = await db.get(STORE_NAME, quarantineKey(namespace));
    if (typeof existingQuarantine === 'string' && existingQuarantine.length > 0) {
      return {
        status: 'corrupt',
        rawBackupJson: existingQuarantine,
        error: 'Previous workspace snapshot is awaiting recovery.',
      };
    }
  } catch (err) {
    // Only seed if IndexedDB is genuinely empty/unavailable; otherwise surface error cleanly
    if (!seedOnMissing) {
      return {
        status: 'corrupt',
        rawBackupJson: '{}',
        error: err instanceof Error ? err.message : 'IndexedDB read failed.',
      };
    }
  }

  const seeded = createInitialSeedStore(deviceId);
  if (!seedOnMissing) {
    // Authenticated account initializing fresh empty store before snapshot merge
    seeded.plans = [];
    seeded.tasks = [];
    seeded.subtasks = [];
    seeded.lifeAreas = [];
    seeded.projects = [];
    seeded.tags = [];
    seeded.habits = [];
    seeded.habitLogs = [];
    seeded.recurrenceSeries = [];
    seeded.recurrenceExceptions = [];
    seeded.templates = [];
    seeded.focusSessions = [];
    seeded.reflections = [];
    seeded.seasons = [];
    seeded.seasonGoals = [];
    seeded.classes = [];
    seeded.classExceptions = [];
    seeded.medications = [];
    seeded.medicationLogs = [];
    seeded.exerciseLogs = [];
    seeded.menstrualCycles = [];
    seeded.reusableLists = [];
    seeded.moneyEntries = [];
    seeded.financialAccounts = [];
    seeded.subscriptions = [];
    seeded.savingsGoals = [];
    seeded.activeFocusTimer = null;
    seeded.aiDrafts = [];
    seeded.outbox = [];
    seeded.conflicts = [];
  } else {
    const normalized = normalizeLoadedStore(seeded, today);
    await saveLocalStore(normalized.store, namespace);
    return { status: 'ok', store: normalized.store, isFirstSeed: true };
  }

  await saveLocalStore(seeded, namespace);
  return { status: 'ok', store: seeded, isFirstSeed: true };
}

export async function resetQuarantinedStore(namespace = 'guest'): Promise<DaylineStore> {
  const deviceId = getOrCreateDeviceId();
  const db = await getDb();
  await db.delete(STORE_NAME, quarantineKey(namespace));
  const seeded = createInitialSeedStore(deviceId);
  const { store } = normalizeLoadedStore(seeded, todayIso());
  await db.put(STORE_NAME, store, snapshotKey(namespace));
  return store;
}

export async function saveLocalStore(store: DaylineStore, namespace = 'guest'): Promise<void> {
  try {
    const db = await getDb();
    await db.put(STORE_NAME, store, snapshotKey(namespace));
  } catch {
    // Ignore private mode / storage quota fallback errors cleanly
  }
}

export async function clearUserLocalNamespace(namespace: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(STORE_NAME, snapshotKey(namespace));
    await db.delete(STORE_NAME, quarantineKey(namespace));
  } catch {
    // ignore
  }
}

// ---------- Authenticated API Transport ----------

function buildHeaders(authToken?: string | null, hasJsonBody = false): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'Dayline',
  };
  if (hasJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

export async function fetchAuthSession(authToken?: string | null): Promise<{
  authenticated: boolean;
  user: AuthUserInfo | null;
  legacyClaimAvailable: boolean;
}> {
  try {
    const res = await fetch('/api/auth/me', {
      credentials: 'include',
      headers: buildHeaders(authToken, false),
    });
    if (!res.ok) return { authenticated: false, user: null, legacyClaimAvailable: false };
    const data = await res.json();
    return {
      authenticated: Boolean(data.authenticated),
      user: data.user ?? null,
      legacyClaimAvailable: Boolean(data.legacyClaimAvailable),
    };
  } catch {
    return { authenticated: false, user: null, legacyClaimAvailable: false };
  }
}

export async function loginWithPassword(
  email: string,
  password: string,
  deviceId: string,
  deviceName = 'Web Browser'
): Promise<{ ok: boolean; user?: AuthUserInfo; token?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(null, true),
      body: JSON.stringify({ email, password, deviceId, deviceName }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true, user: data.user, token: data.token };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function registerWithPassword(
  email: string,
  password: string,
  displayName: string,
  deviceId: string,
  deviceName = 'Web Browser'
): Promise<{ ok: boolean; user?: AuthUserInfo; token?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(null, true),
      body: JSON.stringify({ email, password, displayName, deviceId, deviceName }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true, user: data.user, token: data.token };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function startEmailOtp(
  email: string
): Promise<{ ok: boolean; delivery?: string; devCode?: string; error?: string }> {
  try {
    const res = await fetch('/api/auth/email/start', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(null, true),
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true, delivery: data.delivery, devCode: data.devCode };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function verifyEmailOtp(
  email: string,
  code: string,
  deviceId: string,
  displayName?: string,
  deviceName = 'Web Browser'
): Promise<{ ok: boolean; user?: AuthUserInfo; token?: string; isNewUser?: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auth/email/verify', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(null, true),
      body: JSON.stringify({ email, code, deviceId, displayName, deviceName }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true, user: data.user, token: data.token, isNewUser: Boolean(data.isNewUser) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function signInWithGoogleServer(
  googleAccessToken: string,
  deviceId: string,
  confirmCreate = false,
  deviceName = 'Web Browser'
): Promise<{
  ok: boolean;
  requiresConfirmation?: boolean;
  pendingProfile?: { email: string; displayName: string; avatarUrl?: string | null };
  user?: AuthUserInfo;
  token?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(null, true),
      body: JSON.stringify({ googleAccessToken, deviceId, confirmCreate, deviceName }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    if (data.requiresConfirmation) {
      return {
        ok: true,
        requiresConfirmation: true,
        pendingProfile: {
          email: data.email,
          displayName: data.displayName,
          avatarUrl: data.avatarUrl ?? null,
        },
      };
    }
    return { ok: true, user: data.user, token: data.token };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function logoutFromServer(authToken?: string | null): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(authToken, false),
    });
  } catch {
    // Ignore offline logout error
  }
}

export interface SyncPushResult {
  ok: boolean;
  status?: number;
  seq?: number;
  ackedIds?: string[];
  rejected?: Array<{ clientMutationId: string; error: string }>;
  conflicts?: SyncConflict[];
  error?: string;
}

export async function pushOutboxToServer(
  deviceId: string,
  mutations: OutboxMutation[],
  authToken?: string | null
): Promise<SyncPushResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'Offline — queued for sync' };
  }
  if (mutations.length === 0) {
    return { ok: true, ackedIds: [], rejected: [], conflicts: [] };
  }

  try {
    const res = await fetch('/api/sync/push', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(authToken, true),
      body: JSON.stringify({ deviceId, mutations }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const errText = data?.error || `HTTP ${res.status}`;
      return { ok: false, status: res.status, error: errText };
    }
    const data = await res.json();
    return {
      ok: true,
      status: res.status,
      seq: data.seq,
      ackedIds: Array.isArray(data.ackedIds) ? data.ackedIds : [],
      rejected: Array.isArray(data.rejected) ? data.rejected : [],
      conflicts: Array.isArray(data.conflicts) ? data.conflicts : [],
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Sync server connection error' };
  }
}

export interface PullChange {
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

export interface SyncPullResult {
  ok: boolean;
  status?: number;
  seq?: number;
  minRetainedSeq?: number;
  cursorExpired?: boolean;
  changes?: PullChange[];
  conflicts?: SyncConflict[];
  error?: string;
}

export async function pullFromServer(since: number, authToken?: string | null): Promise<SyncPullResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'Offline' };
  }
  try {
    const res = await fetch(`/api/sync/pull?since=${encodeURIComponent(String(since))}`, {
      credentials: 'include',
      headers: buildHeaders(authToken, false),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      return { ok: false, status: res.status, error: data?.error || `HTTP ${res.status}` };
    }
    const data = await res.json();
    return {
      ok: true,
      status: res.status,
      seq: data.seq ?? 0,
      minRetainedSeq: data.minRetainedSeq ?? 1,
      cursorExpired: Boolean(data.cursorExpired),
      changes: Array.isArray(data.changes) ? data.changes : [],
      conflicts: Array.isArray(data.conflicts) ? data.conflicts : [],
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export interface ServerSnapshotResult {
  ok: boolean;
  status?: number;
  seq?: number;
  collections?: Record<string, unknown[]>;
  singletons?: Record<string, unknown>;
  conflicts?: SyncConflict[];
  devices?: DeviceInfo[];
  error?: string;
}

export async function fetchSnapshotFromServer(authToken?: string | null): Promise<ServerSnapshotResult> {
  try {
    const res = await fetch('/api/sync/snapshot', {
      credentials: 'include',
      headers: buildHeaders(authToken, false),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      return { ok: false, status: res.status, error: data?.error || `HTTP ${res.status}` };
    }
    const data = await res.json();
    return {
      ok: true,
      status: res.status,
      seq: data.seq ?? 0,
      collections: data.collections ?? {},
      singletons: data.singletons ?? {},
      conflicts: data.conflicts ?? [],
      devices: data.devices ?? [],
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function resolveConflictOnServer(
  conflictId: string,
  choice: 'local' | 'remote',
  authToken?: string | null
): Promise<{ ok: boolean; seq?: number; error?: string }> {
  try {
    const res = await fetch(`/api/sync/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(authToken, true),
      body: JSON.stringify({ choice }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || `HTTP ${res.status}` };
    return { ok: true, seq: data.seq };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function claimLegacyHubOnServer(
  authToken?: string | null
): Promise<{ ok: boolean; importedTasks?: number; error?: string }> {
  try {
    const res = await fetch('/api/sync/claim-legacy', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(authToken, false),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || `HTTP ${res.status}` };
    return { ok: true, importedTasks: data.importedTasks ?? 0 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function createCloudBackupOnServer(
  store: DaylineStore,
  authToken?: string | null
): Promise<{ ok: boolean; id?: string; checksum?: string; error?: string }> {
  try {
    const res = await fetch('/api/backups', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(authToken, true),
      body: JSON.stringify({ kind: 'manual', store }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || `HTTP ${res.status}` };
    return { ok: true, id: data.id, checksum: data.checksum };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function removeDeviceOnServer(
  deviceId: string,
  authToken?: string | null
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/auth/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildHeaders(authToken, false),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}
