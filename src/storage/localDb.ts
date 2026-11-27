import { openDB, type IDBPDatabase } from 'idb';
import { DaylineStoreSchema, type DaylineStore, type OutboxMutation, type SyncConflict } from '../schema/dayline';
import { createInitialSeedStore } from '../data/seed';
import { materializeRollingOccurrences } from '../core/recurrence';
import { DEFAULT_BUDGET_CATEGORIES, getMonthBoundsIso } from '../core/planner';
import { todayIso } from '../core/calendar';

const DB_NAME = 'dayline-local-first-v2';
const STORE_NAME = 'snapshots';
const SNAPSHOT_KEY = 'primary-workspace';
const DEVICE_KEY = 'dayline_device_id';

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'dev-server';
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = `web-${crypto.randomUUID().slice(0, 8)}`;
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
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

export async function loadLocalStore(): Promise<DaylineStore> {
  const deviceId = getOrCreateDeviceId();
  const today = todayIso();
  try {
    const db = await getDb();
    const raw = await db.get(STORE_NAME, SNAPSHOT_KEY);
    if (raw) {
      const parsed = DaylineStoreSchema.safeParse(raw);
      if (parsed.success) {
        const store = parsed.data;
        if (!store.moneySettings.categories || store.moneySettings.categories.length === 0) {
          store.moneySettings.categories = DEFAULT_BUDGET_CATEGORIES.map((c) => ({ ...c }));
        }
        if (!store.moneySettings.budgetStart || !store.moneySettings.budgetEnd) {
          const bounds = getMonthBoundsIso(today);
          store.moneySettings.budgetStart = store.moneySettings.budgetStart || bounds.start;
          store.moneySettings.budgetEnd = store.moneySettings.budgetEnd || bounds.end;
        }
        // Materialize any new recurrence occurrences within the rolling window
        const additions = materializeRollingOccurrences(
          store.recurrenceSeries,
          store.recurrenceExceptions,
          store.tasks,
          today,
          new Date().toISOString()
        );
        if (additions.length > 0) {
          store.tasks = [...store.tasks, ...additions];
          await db.put(STORE_NAME, store, SNAPSHOT_KEY);
        }
        return store;
      }
    }
  } catch {
    // Fallback if IndexedDB unavailable
  }

  const seeded = createInitialSeedStore(deviceId);
  const additions = materializeRollingOccurrences(
    seeded.recurrenceSeries,
    seeded.recurrenceExceptions,
    seeded.tasks,
    todayIso(),
    new Date().toISOString()
  );
  if (additions.length > 0) {
    seeded.tasks = [...seeded.tasks, ...additions];
  }
  await saveLocalStore(seeded);
  return seeded;
}

export async function saveLocalStore(store: DaylineStore): Promise<void> {
  try {
    const db = await getDb();
    await db.put(STORE_NAME, store, SNAPSHOT_KEY);
  } catch {
    // Ignore storage quota / private mode fallback errors cleanly
  }
}

export interface SyncPushResult {
  ok: boolean;
  seq?: number;
  ackedIds?: string[];
  conflicts?: SyncConflict[];
  error?: string;
}

export async function pushOutboxToServer(
  deviceId: string,
  mutations: OutboxMutation[]
): Promise<SyncPushResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'Offline — queued for sync' };
  }
  if (mutations.length === 0) {
    return { ok: true, ackedIds: [], conflicts: [] };
  }

  try {
    const res = await fetch('/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId, mutations }),
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, error: txt || `HTTP ${res.status}` };
    }
    const data = await res.json();
    return {
      ok: true,
      seq: data.seq,
      ackedIds: data.ackedIds ?? mutations.map((m) => m.clientMutationId),
      conflicts: data.conflicts ?? [],
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Sync server connection error' };
  }
}
