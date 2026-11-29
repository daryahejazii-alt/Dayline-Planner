import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DaylineStoreSchema,
  LegacyV30BackupSchema,
  type AIDraft,
  type DaylineStore,
  type DeviceInfo,
  type FocusSession,
  type Habit,
  type HabitLog,
  type LegacyV30Backup,
  type MoneyEntry,
  type MoneySettings,
  type OutboxMutation,
  type Plan,
  type Project,
  type RecurrenceSeries,
  type Reflection,
  type Season,
  type SeasonGoal,
  type Subtask,
  type SyncConflict,
  type Tag,
  type Task,
  type TaskStatus,
  type UserPreferences,
} from '../schema/dayline';
import {
  claimLegacyHubOnServer,
  clearUserLocalNamespace,
  createCloudBackupOnServer,
  fetchAuthSession,
  fetchSnapshotFromServer,
  getOrCreateDeviceId,
  loadLocalStore,
  loginWithPassword,
  logoutFromServer,
  pullFromServer,
  pushOutboxToServer,
  registerWithPassword,
  removeDeviceOnServer,
  resetQuarantinedStore,
  resolveConflictOnServer,
  saveLocalStore,
  type AuthUserInfo,
  type PullChange,
} from '../storage/localDb';
import {
  computeDataChecksum,
  createHlcState,
  recvHlcClock,
  tickHlcClock,
  type HlcState,
} from '../core/syncEngine';
import { todayIso } from '../core/calendar';
import { materializeRollingOccurrences } from '../core/recurrence';
import { getTranslations } from '../i18n/translations';

export type NavTab = 'today' | 'timeline' | 'calendar' | 'plan' | 'workspace';

export type WorkspaceSection =
  | 'launcher'
  | 'inbox'
  | 'eisenhower'
  | 'money'
  | 'focus'
  | 'tags'
  | 'habits'
  | 'archive'
  | 'sync'
  | 'integrations'
  | 'settings';

export interface QuickAddDefaults {
  scheduledDate?: string | null;
  startTime?: string;
  endTime?: string;
  estimatedMinutes?: number;
  planId?: string | null;
}

interface ToastMessage {
  id: string;
  text: string;
  canUndo?: boolean;
}

export interface QuarantinedRecoveryState {
  rawBackupJson: string;
  error: string;
}

interface DaylineContextValue {
  store: DaylineStore | null;
  loading: boolean;
  authUser: AuthUserInfo | null;
  authToken: string | null;
  legacyClaimAvailable: boolean;
  quarantinedRecovery: QuarantinedRecoveryState | null;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  workspaceSection: WorkspaceSection;
  setWorkspaceSection: (sec: WorkspaceSection) => void;
  settingsTab: 'general' | 'insights';
  setSettingsTab: (tab: 'general' | 'insights') => void;
  openInsights: () => void;
  selectedTaskId: string | null;
  setSelectedTaskId: (id: string | null) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  quickAddDefaults: QuickAddDefaults | null;
  openQuickAddWithDefaults: (defaults: QuickAddDefaults) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  aiModalOpen: boolean;
  setAiModalOpen: (open: boolean) => void;
  toast: ToastMessage | null;
  dismissToast: () => void;
  undoLast: () => void;

  // Auth & Recovery
  loginAccount: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerAccount: (email: string, password: string, displayName: string) => Promise<{ ok: boolean; error?: string }>;
  logoutAccount: () => Promise<void>;
  claimLegacyWorkspace: () => Promise<{ ok: boolean; importedTasks?: number; error?: string }>;
  saveCloudBackup: () => Promise<{ ok: boolean; id?: string; error?: string }>;
  resetCorruptWorkspace: () => Promise<void>;

  // Task operations
  createTask: (input: Partial<Task> & { title: string }) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  setTaskStatus: (id: string, status: TaskStatus) => void;
  softDeleteTask: (id: string) => void;
  restoreTask: (id: string) => void;
  archiveTask: (id: string) => void;
  moveTaskOrder: (id: string, direction: 'up' | 'down') => void;

  // Subtasks
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (subtaskId: string) => void;
  deleteSubtask: (subtaskId: string) => void;

  // Plans & Projects & Tags & Seasons
  createPlan: (input: Omit<Plan, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => Plan;
  updatePlan: (id: string, patch: Partial<Plan>) => void;
  deletePlan: (id: string) => void;
  createProject: (title: string, lifeAreaId: string | null, deadline: string | null, color?: string) => void;
  createTag: (name: string, parentId: string | null, color?: string) => void;
  createSeasonGoal: (seasonId: string, title: string, targetCount: number, unit: string) => void;
  incrementSeasonGoal: (goalId: string, delta: number) => void;
  applyTemplateToDay: (templateId: string, dateIso: string) => void;

  // Habits
  createHabit: (title: string, frequency: Habit['frequency'], targetPerWeek: number) => void;
  toggleHabitForDate: (habitId: string, dateIso: string) => void;

  // Recurrence
  createRecurrenceSeries: (input: Omit<RecurrenceSeries, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  skipRecurrenceOccurrence: (seriesId: string, occurrenceDate: string) => void;

  // Focus & Reflections
  recordFocusSession: (session: Omit<FocusSession, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  saveReflection: (input: Omit<Reflection, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;

  // Money & Budget Categories
  addMoneyEntry: (entry: Omit<MoneyEntry, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateMoneyEntry: (id: string, patch: Partial<MoneyEntry>) => void;
  deleteMoneyEntry: (id: string) => void;
  updateMoneySettings: (patch: Partial<MoneySettings>) => void;
  addBudgetCategory: (name: string, color: string) => void;
  updateBudgetCategory: (id: string, patch: { name?: string; color?: string }) => void;
  deleteBudgetCategory: (id: string) => void;

  // Preferences & Sync
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  syncNow: (explicitManual?: boolean) => Promise<void>;
  resolveConflict: (conflictId: string, choice: 'local' | 'remote') => void;
  removeDevice: (deviceId: string) => void;

  // AI Drafts
  addAIDraft: (draft: AIDraft) => void;
  approveAIDraftItem: (draftId: string, itemId: string) => void;
  rejectAIDraftItem: (draftId: string, itemId: string) => void;

  // Backup & v30 Migration
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => { ok: boolean; error?: string; summary?: string };
  previewV30Migration: (rawJson: string) => { ok: boolean; error?: string; counts?: { tasks: number; subtasks: number; projects: number; habits: number; money: number; duplicates: number }; parsed?: LegacyV30Backup };
  applyV30Migration: (parsed: LegacyV30Backup) => { migrationId: string; importedTasks: number };
  rollbackMigration: (migrationId: string) => void;
}

const DaylineContext = createContext<DaylineContextValue | null>(null);

const COLLECTION_KEYS = [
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
  'moneyEntries',
] as const;

type CollectionKey = (typeof COLLECTION_KEYS)[number];

function upsertById<T extends { id: string }>(arr: T[], item: T): T[] {
  const idx = arr.findIndex((x) => x.id === item.id);
  if (idx === -1) return [item, ...arr];
  const copy = [...arr];
  copy[idx] = item;
  return copy;
}

function applyRemoteChangesToStore(prev: DaylineStore, changes: PullChange[], remoteConflicts?: SyncConflict[]): DaylineStore {
  let next: DaylineStore = { ...prev };

  for (const ch of changes) {
    if (ch.deviceId === prev.deviceId && ch.clientMutationId) {
      const alreadySynced = prev.outbox.some((m) => m.clientMutationId === ch.clientMutationId);
      if (alreadySynced) continue;
    }

    if (ch.entity === 'preferences') {
      next = { ...next, preferences: ch.payload as unknown as UserPreferences };
      continue;
    }
    if (ch.entity === 'moneySettings') {
      next = { ...next, moneySettings: ch.payload as unknown as MoneySettings };
      continue;
    }
    if ((COLLECTION_KEYS as readonly string[]).includes(ch.entity)) {
      const key = ch.entity as CollectionKey;
      const item = ch.payload as unknown as { id: string };
      next = {
        ...next,
        [key]: upsertById(next[key] as Array<{ id: string }>, item),
      } as DaylineStore;
    }
  }

  if (remoteConflicts && remoteConflicts.length > 0) {
    const existingIds = new Set(next.conflicts.map((c) => c.id));
    const additions = remoteConflicts.filter((c) => !existingIds.has(c.id));
    if (additions.length > 0) {
      next.conflicts = [...additions, ...next.conflicts];
    }
  }

  return next;
}

function applySnapshotToStore(
  prev: DaylineStore,
  snapshot: {
    seq?: number;
    collections?: Record<string, unknown[]>;
    singletons?: Record<string, unknown>;
    conflicts?: SyncConflict[];
    devices?: DeviceInfo[];
  },
  nowIso: string
): DaylineStore {
  const next: DaylineStore = {
    ...prev,
    seq: snapshot.seq ?? prev.seq,
    lastSyncedAt: nowIso,
  };

  if (snapshot.collections) {
    for (const key of COLLECTION_KEYS) {
      const col = snapshot.collections[key];
      if (Array.isArray(col)) {
        (next as Record<string, unknown>)[key] = col;
      }
    }
  }
  if (snapshot.singletons?.preferences) {
    next.preferences = snapshot.singletons.preferences as UserPreferences;
  }
  if (snapshot.singletons?.moneySettings) {
    next.moneySettings = snapshot.singletons.moneySettings as MoneySettings;
  }
  if (Array.isArray(snapshot.conflicts)) {
    next.conflicts = snapshot.conflicts;
  }
  if (Array.isArray(snapshot.devices) && snapshot.devices.length > 0) {
    next.devices = snapshot.devices;
  }
  return next;
}

function buildFullWorkspaceMutations(
  store: DaylineStore,
  makeMut: (entity: string, entityId: string, op: OutboxMutation['op'], payload: Record<string, unknown>, baseVersion: number, nowIso: string) => OutboxMutation,
  nowIso: string
): OutboxMutation[] {
  const muts: OutboxMutation[] = [];
  for (const key of COLLECTION_KEYS) {
    for (const item of store[key] as Array<{ id: string; deletedAt?: string | null }>) {
      muts.push(makeMut(key, item.id, item.deletedAt ? 'delete' : 'upsert', item as unknown as Record<string, unknown>, 0, nowIso));
    }
  }
  muts.push(makeMut('moneySettings', 'singleton', 'upsert', store.moneySettings as unknown as Record<string, unknown>, 0, nowIso));
  muts.push(makeMut('preferences', 'singleton', 'upsert', store.preferences as unknown as Record<string, unknown>, 0, nowIso));
  return muts;
}

export function DaylineProvider({ children }: { children: React.ReactNode }) {
  const [store, setStore] = useState<DaylineStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [legacyClaimAvailable, setLegacyClaimAvailable] = useState(false);
  const [quarantinedRecovery, setQuarantinedRecovery] = useState<QuarantinedRecoveryState | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [workspaceSection, setWorkspaceSection] = useState<WorkspaceSection>('launcher');
  const [settingsTab, setSettingsTab] = useState<'general' | 'insights'>('general');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpenState] = useState(false);
  const [quickAddDefaults, setQuickAddDefaults] = useState<QuickAddDefaults | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const namespace = authUser ? `user-${authUser.id}` : 'guest';
  const namespaceRef = useRef(namespace);
  namespaceRef.current = namespace;

  const hlcRef = useRef<HlcState>(createHlcState(getOrCreateDeviceId()));
  const undoStackRef = useRef<DaylineStore[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);

  const setQuickAddOpen = useCallback((open: boolean) => {
    if (!open) setQuickAddDefaults(null);
    setQuickAddOpenState(open);
  }, []);

  const openQuickAddWithDefaults = useCallback((defaults: QuickAddDefaults) => {
    setQuickAddDefaults(defaults);
    setQuickAddOpenState(true);
  }, []);

  const openInsights = useCallback(() => {
    setActiveTab('workspace');
    setWorkspaceSection('settings');
    setSettingsTab('insights');
  }, []);

  const showToast = useCallback((text: string, canUndo = false) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), text, canUndo });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const makeMutation = useCallback(
    (
      _deviceId: string,
      entity: string,
      entityId: string,
      op: OutboxMutation['op'],
      payload: Record<string, unknown>,
      baseVersion: number,
      nowIso: string
    ): OutboxMutation => {
      const ticked = tickHlcClock(hlcRef.current);
      hlcRef.current = ticked.nextState;
      return {
        clientMutationId: `mut-${crypto.randomUUID()}`,
        entity,
        entityId,
        op,
        payload,
        baseVersion,
        hlc: ticked.hlc,
        status: 'local',
        createdAt: nowIso,
      };
    },
    []
  );

  // Initial Boot: Probe /api/auth/me then load user-scoped IndexedDB cleanly
  useEffect(() => {
    let mounted = true;
    (async () => {
      const session = await fetchAuthSession(null);
      if (!mounted) return;
      setLegacyClaimAvailable(session.legacyClaimAvailable);

      if (session.authenticated && session.user) {
        setAuthUser(session.user);
        const userNs = `user-${session.user.id}`;
        const localRes = await loadLocalStore(userNs, false);
        if (!mounted) return;
        if (localRes.status === 'corrupt') {
          setQuarantinedRecovery({ rawBackupJson: localRes.rawBackupJson, error: localRes.error });
          setLoading(false);
          return;
        }
        hlcRef.current = createHlcState(localRes.store.deviceId);
        // Fetch latest server snapshot on session restore
        const snap = await fetchSnapshotFromServer(null);
        if (!mounted) return;
        if (snap.ok && (snap.seq ?? 0) > 0) {
          const merged = applySnapshotToStore(localRes.store, snap, new Date().toISOString());
          await saveLocalStore(merged, userNs);
          setStore(merged);
        } else {
          setStore(localRes.store);
        }
        setLoading(false);
        return;
      }

      const guestRes = await loadLocalStore('guest', true);
      if (!mounted) return;
      if (guestRes.status === 'corrupt') {
        setQuarantinedRecovery({ rawBackupJson: guestRes.rawBackupJson, error: guestRes.error });
      } else {
        hlcRef.current = createHlcState(guestRes.store.deviceId);
        setStore(guestRes.store);
      }
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const mutateStore = useCallback(
    (
      updater: (prev: DaylineStore, nowIso: string) => { next: DaylineStore; mutations?: OutboxMutation[]; toastText?: string; undoable?: boolean }
    ) => {
      setStore((prev) => {
        if (!prev) return prev;
        const nowIso = new Date().toISOString();
        const { next, mutations = [], toastText, undoable } = updater(prev, nowIso);
        if (undoable) {
          undoStackRef.current = [...undoStackRef.current.slice(-14), prev];
        }
        const updatedWithOutbox: DaylineStore = {
          ...next,
          outbox: mutations.length > 0 ? [...next.outbox, ...mutations] : next.outbox,
        };
        void saveLocalStore(updatedWithOutbox, namespaceRef.current);
        if (toastText) {
          showToast(toastText, Boolean(undoable));
        }
        return updatedWithOutbox;
      });
    },
    [showToast]
  );

  const syncNow = useCallback(
    async (explicitManual = false) => {
      if (!store || syncInFlightRef.current) return;
      if (!authUser) {
        if (explicitManual) {
          const tr = getTranslations(store.preferences.language).context;
          showToast(tr.signInForCloudSync);
        }
        return;
      }

      syncInFlightRef.current = true;
      try {
        let nextSeq = store.seq;
        const pending = store.outbox.filter((m) => m.status === 'local' || m.status === 'failed');

        if (pending.length > 0) {
          const pushRes = await pushOutboxToServer(store.deviceId, pending, authToken);
          if (!pushRes.ok) {
            mutateStore((prev) => ({
              next: {
                ...prev,
                outbox: prev.outbox.map((m) =>
                  pending.some((p) => p.clientMutationId === m.clientMutationId)
                    ? { ...m, status: 'failed', errorMessage: pushRes.error }
                    : m
                ),
              },
            }));
            if (explicitManual) {
              showToast(getTranslations(store.preferences.language).context.syncFailed);
            }
            return;
          }

          const ackSet = new Set(pushRes.ackedIds ?? []);
          const rejectedMap = new Map((pushRes.rejected ?? []).map((r) => [r.clientMutationId, r.error]));
          nextSeq = pushRes.seq ?? nextSeq;

          mutateStore((prev) => ({
            next: {
              ...prev,
              seq: nextSeq,
              outbox: prev.outbox.map((m) => {
                if (ackSet.has(m.clientMutationId)) return { ...m, status: 'synced', errorMessage: undefined };
                if (rejectedMap.has(m.clientMutationId)) {
                  return { ...m, status: 'failed', errorMessage: rejectedMap.get(m.clientMutationId) };
                }
                return m;
              }),
              conflicts:
                pushRes.conflicts && pushRes.conflicts.length > 0
                  ? [...pushRes.conflicts, ...prev.conflicts]
                  : prev.conflicts,
            },
          }));
        }

        // Pull remote delta changes
        const pullRes = await pullFromServer(nextSeq, authToken);
        if (!pullRes.ok) {
          if (explicitManual) {
            showToast(getTranslations(store.preferences.language).context.syncFailed);
          }
          return;
        }

        if (pullRes.cursorExpired || (nextSeq === 0 && (pullRes.seq ?? 0) > 0)) {
          const snap = await fetchSnapshotFromServer(authToken);
          if (snap.ok) {
            mutateStore((prev, nowIso) => ({
              next: applySnapshotToStore(prev, snap, nowIso),
            }));
          }
        } else {
          for (const ch of pullRes.changes ?? []) {
            if (ch.hlc) {
              hlcRef.current = recvHlcClock(hlcRef.current, ch.hlc).nextState;
            }
          }
          mutateStore((prev, nowIso) => {
            const merged = applyRemoteChangesToStore(prev, pullRes.changes ?? [], pullRes.conflicts);
            return {
              next: {
                ...merged,
                seq: pullRes.seq ?? merged.seq,
                lastSyncedAt: nowIso,
              },
            };
          });
        }

        if (explicitManual) {
          showToast(getTranslations(store.preferences.language).context.cloudSynced);
        }
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [store, authUser, authToken, mutateStore, showToast]
  );

  // Automatic background outbox sync when authenticated, online & outbox has unsent items
  useEffect(() => {
    if (!store || !authUser) return;
    const unsent = store.outbox.some((m) => m.status === 'local');
    if (unsent && typeof navigator !== 'undefined' && navigator.onLine) {
      const t = window.setTimeout(() => {
        void syncNow(false);
      }, 450);
      return () => window.clearTimeout(t);
    }
  }, [store?.outbox.length, authUser, syncNow]);

  useEffect(() => {
    const onOnline = () => {
      if (authUser) void syncNow(false);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [authUser, syncNow]);

  // Optional live WebSocket sync notification when running on Cloudflare Workers
  useEffect(() => {
    if (!authUser || typeof window === 'undefined' || !navigator.onLine) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/api/sync/ws`);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { type?: string; sourceDeviceId?: string };
          if (msg.type === 'sync_available' && msg.sourceDeviceId !== store?.deviceId) {
            void syncNow(false);
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // Node dev server ignores WS upgrade cleanly
    }
    return () => {
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  }, [authUser?.id]);

  // Auth Account Lifecycle Handlers
  const registerAccount = useCallback(
    async (email: string, password: string, displayName: string): Promise<{ ok: boolean; error?: string }> => {
      const deviceId = store?.deviceId ?? getOrCreateDeviceId();
      const res = await registerWithPassword(email, password, displayName, deviceId);
      if (!res.ok || !res.user) {
        return { ok: false, error: res.error };
      }

      const token = res.token ?? null;
      const userNs = `user-${res.user.id}`;
      const nowIso = new Date().toISOString();

      setAuthUser(res.user);
      setAuthToken(token);

      // Carry current local workspace into newly registered user namespace and push it to D1
      const baseStore: DaylineStore = store
        ? { ...store, seq: 0, outbox: [], conflicts: [] }
        : ((await loadLocalStore(userNs, true)) as { status: 'ok'; store: DaylineStore }).store;

      const muts = buildFullWorkspaceMutations(
        baseStore,
        (entity, entityId, op, payload, baseVersion, ts) =>
          makeMutation(baseStore.deviceId, entity, entityId, op, payload, baseVersion, ts),
        nowIso
      );

      const pushRes = await pushOutboxToServer(baseStore.deviceId, muts, token);
      const syncedStore: DaylineStore = {
        ...baseStore,
        seq: pushRes.seq ?? 0,
        lastSyncedAt: pushRes.ok ? nowIso : null,
        outbox: pushRes.ok ? [] : muts,
      };
      await saveLocalStore(syncedStore, userNs);
      setStore(syncedStore);
      return { ok: true };
    },
    [store, makeMutation]
  );

  const loginAccount = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const deviceId = store?.deviceId ?? getOrCreateDeviceId();
      const res = await loginWithPassword(email, password, deviceId);
      if (!res.ok || !res.user) {
        return { ok: false, error: res.error };
      }

      const token = res.token ?? null;
      const userNs = `user-${res.user.id}`;
      setAuthUser(res.user);
      setAuthToken(token);

      const localRes = await loadLocalStore(userNs, false);
      if (localRes.status === 'corrupt') {
        setQuarantinedRecovery({ rawBackupJson: localRes.rawBackupJson, error: localRes.error });
        return { ok: true };
      }

      const snap = await fetchSnapshotFromServer(token);
      if (snap.ok && (snap.seq ?? 0) > 0) {
        const merged = applySnapshotToStore(localRes.store, snap, new Date().toISOString());
        await saveLocalStore(merged, userNs);
        setStore(merged);
      } else {
        setStore(localRes.store);
      }
      return { ok: true };
    },
    [store?.deviceId]
  );

  const logoutAccount = useCallback(async () => {
    const prevNs = authUser ? `user-${authUser.id}` : 'guest';
    await logoutFromServer(authToken);
    if (authUser) {
      await clearUserLocalNamespace(prevNs);
    }
    setAuthUser(null);
    setAuthToken(null);
    undoStackRef.current = [];
    const guestRes = await loadLocalStore('guest', true);
    if (guestRes.status === 'ok') {
      setStore(guestRes.store);
    }
  }, [authUser, authToken]);

  const claimLegacyWorkspace = useCallback(async () => {
    if (!authUser) return { ok: false, error: 'Sign in first.' };
    const res = await claimLegacyHubOnServer(authToken);
    if (!res.ok) return res;
    const snap = await fetchSnapshotFromServer(authToken);
    if (snap.ok) {
      mutateStore((prev, nowIso) => ({
        next: applySnapshotToStore(prev, snap, nowIso),
        toastText: getTranslations(prev.preferences.language).context.legacyClaimed(res.importedTasks ?? 0),
      }));
    }
    return res;
  }, [authUser, authToken, mutateStore]);

  const saveCloudBackup = useCallback(async () => {
    if (!store || !authUser) return { ok: false, error: 'Sign in first.' };
    return createCloudBackupOnServer(store, authToken);
  }, [store, authUser, authToken]);

  const resetCorruptWorkspace = useCallback(async () => {
    const clean = await resetQuarantinedStore(namespaceRef.current);
    setQuarantinedRecovery(null);
    setStore(clean);
  }, []);

  const undoLast = useCallback(() => {
    const previous = undoStackRef.current.pop();
    if (!previous) return;
    setStore(previous);
    void saveLocalStore(previous, namespaceRef.current);
    const tr = getTranslations(previous.preferences.language).context;
    showToast(tr.undone);
  }, [showToast]);

  // ---------- Entity Mutations (All Emit Sync Outbox Records) ----------

  const createTask = useCallback(
    (input: Partial<Task> & { title: string }): Task => {
      const nowIso = new Date().toISOString();
      const maxOrder = (store?.tasks ?? []).reduce((m, t) => Math.max(m, t.sortOrder), 0);
      const task: Task = {
        id: input.id ?? `task-${crypto.randomUUID()}`,
        title: input.title.trim(),
        scheduledDate: input.scheduledDate !== undefined ? input.scheduledDate : todayIso(),
        deadline: input.deadline ?? null,
        planId: input.planId ?? null,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        estimatedMinutes: input.estimatedMinutes ?? 30,
        priority: input.priority ?? 'medium',
        isImportant: input.isImportant ?? false,
        isUrgent: input.isUrgent ?? false,
        isMainThree: input.isMainThree ?? false,
        projectId: input.projectId ?? null,
        notes: input.notes ?? '',
        status: input.status ?? 'pending',
        seriesId: input.seriesId ?? null,
        occurrenceDate: input.occurrenceDate ?? null,
        reminderTime: input.reminderTime ?? null,
        protected: input.protected ?? false,
        sortOrder: input.sortOrder ?? maxOrder + 100,
        tagIds: input.tagIds ?? [],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      };
      mutateStore((prev) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, tasks: [task, ...prev.tasks] },
          mutations: [makeMutation(prev.deviceId, 'tasks', task.id, 'upsert', task, 0, nowIso)],
          toastText: tr.taskCreated(task.title),
          undoable: true,
        };
      });
      return task;
    },
    [store?.tasks, mutateStore, makeMutation]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<Task>) => {
      mutateStore((prev, nowIso) => {
        let updated: Task | null = null;
        let baseVer = 1;
        const tasks = prev.tasks.map((t) => {
          if (t.id !== id) return t;
          baseVer = t.version;
          updated = { ...t, ...patch, version: t.version + 1, updatedAt: nowIso };
          return updated;
        });
        if (!updated) return { next: prev };
        return {
          next: { ...prev, tasks },
          mutations: [makeMutation(prev.deviceId, 'tasks', id, 'upsert', updated, baseVer, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const setTaskStatus = useCallback(
    (id: string, status: TaskStatus) => {
      mutateStore((prev, nowIso) => {
        let updated: Task | null = null;
        let baseVer = 1;
        const tasks = prev.tasks.map((t) => {
          if (t.id !== id) return t;
          baseVer = t.version;
          updated = { ...t, status, version: t.version + 1, updatedAt: nowIso };
          return updated;
        });
        if (!updated) return { next: prev };
        const tr = getTranslations(prev.preferences.language).context;
        const label = status === 'done' ? tr.statusDone : status === 'wont_do' ? tr.statusWontDo : tr.statusPending;
        return {
          next: { ...prev, tasks },
          mutations: [makeMutation(prev.deviceId, 'tasks', id, 'upsert', updated, baseVer, nowIso)],
          toastText: label,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const softDeleteTask = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        let updated: Task | null = null;
        let baseVer = 1;
        const tasks = prev.tasks.map((t) => {
          if (t.id !== id) return t;
          baseVer = t.version;
          updated = { ...t, deletedAt: nowIso, version: t.version + 1, updatedAt: nowIso };
          return updated;
        });
        if (!updated) return { next: prev };
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, tasks },
          mutations: [makeMutation(prev.deviceId, 'tasks', id, 'delete', updated, baseVer, nowIso)],
          toastText: tr.movedToTrash,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const restoreTask = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        let updated: Task | null = null;
        let baseVer = 1;
        const tasks = prev.tasks.map((t) => {
          if (t.id !== id) return t;
          baseVer = t.version;
          updated = { ...t, deletedAt: null, archivedAt: null, version: t.version + 1, updatedAt: nowIso };
          return updated;
        });
        if (!updated) return { next: prev };
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, tasks },
          mutations: [makeMutation(prev.deviceId, 'tasks', id, 'restore', updated, baseVer, nowIso)],
          toastText: tr.restored,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const archiveTask = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        let updated: Task | null = null;
        let baseVer = 1;
        const tasks = prev.tasks.map((t) => {
          if (t.id !== id) return t;
          baseVer = t.version;
          updated = { ...t, archivedAt: nowIso, version: t.version + 1, updatedAt: nowIso };
          return updated;
        });
        if (!updated) return { next: prev };
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, tasks },
          mutations: [makeMutation(prev.deviceId, 'tasks', id, 'upsert', updated, baseVer, nowIso)],
          toastText: tr.archived,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const moveTaskOrder = useCallback(
    (id: string, direction: 'up' | 'down') => {
      mutateStore((prev, nowIso) => {
        const active = prev.tasks
          .filter((t) => !t.deletedAt && !t.archivedAt)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const idx = active.findIndex((t) => t.id === id);
        if (idx === -1) return { next: prev };
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= active.length) return { next: prev };

        const current = active[idx];
        const neighbor = active[swapIdx];
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          if (t.id === current.id) {
            const u = { ...t, sortOrder: neighbor.sortOrder, version: t.version + 1, updatedAt: nowIso };
            muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
            return u;
          }
          if (t.id === neighbor.id) {
            const u = { ...t, sortOrder: current.sortOrder, version: t.version + 1, updatedAt: nowIso };
            muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
            return u;
          }
          return t;
        });
        return { next: { ...prev, tasks }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const addSubtask = useCallback(
    (taskId: string, title: string) => {
      if (!title.trim()) return;
      mutateStore((prev, nowIso) => {
        const sub: Subtask = {
          id: `sub-${crypto.randomUUID()}`,
          taskId,
          title: title.trim(),
          done: false,
          sortOrder: Date.now(),
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, subtasks: [...prev.subtasks, sub] },
          mutations: [makeMutation(prev.deviceId, 'subtasks', sub.id, 'upsert', sub, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const toggleSubtask = useCallback(
    (subtaskId: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const subtasks = prev.subtasks.map((s) => {
          if (s.id !== subtaskId) return s;
          const u = { ...s, done: !s.done, version: s.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'subtasks', u.id, 'upsert', u, s.version, nowIso));
          return u;
        });
        return { next: { ...prev, subtasks }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteSubtask = useCallback(
    (subtaskId: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const subtasks = prev.subtasks.map((s) => {
          if (s.id !== subtaskId) return s;
          const u = { ...s, deletedAt: nowIso, version: s.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'subtasks', u.id, 'delete', u, s.version, nowIso));
          return u;
        });
        return { next: { ...prev, subtasks }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const createPlan = useCallback(
    (input: Omit<Plan, 'id' | 'version' | 'updatedAt' | 'deletedAt'>): Plan => {
      const nowIso = new Date().toISOString();
      const plan: Plan = {
        ...input,
        id: `plan-${crypto.randomUUID()}`,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      };
      mutateStore((prev) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, plans: [...prev.plans, plan] },
          mutations: [makeMutation(prev.deviceId, 'plans', plan.id, 'upsert', plan, 0, nowIso)],
          toastText: tr.planAdded(plan.title),
          undoable: true,
        };
      });
      return plan;
    },
    [mutateStore, makeMutation]
  );

  const updatePlan = useCallback(
    (id: string, patch: Partial<Plan>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const plans = prev.plans.map((p) => {
          if (p.id !== id) return p;
          const u = { ...p, ...patch, version: p.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'plans', u.id, 'upsert', u, p.version, nowIso));
          return u;
        });
        return { next: { ...prev, plans }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deletePlan = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const toDelete = new Set<string>([id]);
        let added = true;
        while (added) {
          added = false;
          for (const p of prev.plans) {
            if (!p.deletedAt && p.parentId && toDelete.has(p.parentId) && !toDelete.has(p.id)) {
              toDelete.add(p.id);
              added = true;
            }
          }
        }
        const muts: OutboxMutation[] = [];
        const plans = prev.plans.map((p) => {
          if (!toDelete.has(p.id)) return p;
          const u = { ...p, deletedAt: nowIso, version: p.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'plans', u.id, 'delete', u, p.version, nowIso));
          return u;
        });
        const tasks = prev.tasks.map((tk) => {
          if (!tk.planId || !toDelete.has(tk.planId)) return tk;
          const u = { ...tk, planId: null, version: tk.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, tk.version, nowIso));
          return u;
        });
        return {
          next: { ...prev, plans, tasks },
          mutations: muts,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const createProject = useCallback(
    (title: string, lifeAreaId: string | null, deadline: string | null, color = '#6F4D8C') => {
      if (!title.trim()) return;
      mutateStore((prev, nowIso) => {
        const proj: Project = {
          id: `proj-${crypto.randomUUID()}`,
          title: title.trim(),
          lifeAreaId,
          color,
          status: 'active',
          deadline,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, projects: [...prev.projects, proj] },
          mutations: [makeMutation(prev.deviceId, 'projects', proj.id, 'upsert', proj, 0, nowIso)],
          toastText: tr.projectCreated(proj.title),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const createTag = useCallback(
    (name: string, parentId: string | null, color = '#6F4D8C') => {
      if (!name.trim()) return;
      mutateStore((prev, nowIso) => {
        const tag: Tag = {
          id: `tag-${crypto.randomUUID()}`,
          name: name.trim(),
          parentId,
          color,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, tags: [...prev.tags, tag] },
          mutations: [makeMutation(prev.deviceId, 'tags', tag.id, 'upsert', tag, 0, nowIso)],
          toastText: tr.tagCreated(tag.name),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const createSeasonGoal = useCallback(
    (seasonId: string, title: string, targetCount: number, unit: string) => {
      if (!title.trim()) return;
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        const goal: SeasonGoal = {
          id: `sg-${crypto.randomUUID()}`,
          seasonId,
          title: title.trim(),
          targetCount: Math.max(1, targetCount),
          currentCount: 0,
          unit: unit.trim() || tr.seasonUnitDefault,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, seasonGoals: [...prev.seasonGoals, goal] },
          mutations: [makeMutation(prev.deviceId, 'seasonGoals', goal.id, 'upsert', goal, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const incrementSeasonGoal = useCallback(
    (goalId: string, delta: number) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const seasonGoals = prev.seasonGoals.map((g) => {
          if (g.id !== goalId) return g;
          const u = { ...g, currentCount: Math.max(0, g.currentCount + delta), version: g.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'seasonGoals', u.id, 'upsert', u, g.version, nowIso));
          return u;
        });
        return { next: { ...prev, seasonGoals }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const applyTemplateToDay = useCallback(
    (templateId: string, dateIso: string) => {
      mutateStore((prev, nowIso) => {
        const tpl = prev.templates.find((t) => t.id === templateId && !t.deletedAt);
        if (!tpl) return { next: prev };
        const tr = getTranslations(prev.preferences.language).context;
        const newTasks: Task[] = [];
        const newSubs: Subtask[] = [];
        const muts: OutboxMutation[] = [];
        tpl.items.forEach((item, idx) => {
          const tid = `task-${crypto.randomUUID()}`;
          const task: Task = {
            id: tid,
            title: item.title,
            scheduledDate: dateIso,
            deadline: null,
            planId: null,
            startTime: null,
            endTime: null,
            estimatedMinutes: item.estimatedMinutes,
            priority: item.priority,
            isImportant: item.isImportant,
            isUrgent: item.isUrgent,
            isMainThree: false,
            projectId: null,
            notes: tr.templateNote(tpl.title),
            status: 'pending',
            seriesId: null,
            occurrenceDate: null,
            reminderTime: null,
            protected: false,
            sortOrder: Date.now() + idx * 10,
            tagIds: [],
            archivedAt: null,
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          newTasks.push(task);
          muts.push(makeMutation(prev.deviceId, 'tasks', task.id, 'upsert', task, 0, nowIso));
          item.subtasks.forEach((st, sidx) => {
            const sub: Subtask = {
              id: `sub-${crypto.randomUUID()}`,
              taskId: tid,
              title: st,
              done: false,
              sortOrder: sidx * 10,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            newSubs.push(sub);
            muts.push(makeMutation(prev.deviceId, 'subtasks', sub.id, 'upsert', sub, 0, nowIso));
          });
        });
        return {
          next: {
            ...prev,
            tasks: [...newTasks, ...prev.tasks],
            subtasks: [...prev.subtasks, ...newSubs],
          },
          mutations: muts,
          toastText: tr.templateApplied(tpl.title),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const createHabit = useCallback(
    (title: string, frequency: Habit['frequency'], targetPerWeek: number) => {
      if (!title.trim()) return;
      mutateStore((prev, nowIso) => {
        const h: Habit = {
          id: `hab-${crypto.randomUUID()}`,
          title: title.trim(),
          frequency,
          targetPerWeek,
          color: '#3D7A5A',
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, habits: [...prev.habits, h] },
          mutations: [makeMutation(prev.deviceId, 'habits', h.id, 'upsert', h, 0, nowIso)],
          toastText: tr.habitAdded(h.title),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const toggleHabitForDate = useCallback(
    (habitId: string, dateIso: string) => {
      mutateStore((prev, nowIso) => {
        const existing = prev.habitLogs.find((l) => l.habitId === habitId && l.date === dateIso && !l.deletedAt);
        if (existing) {
          let updated: HabitLog = existing;
          const habitLogs = prev.habitLogs.map((l) => {
            if (l.id !== existing.id) return l;
            updated = { ...l, completed: !l.completed, version: l.version + 1, updatedAt: nowIso };
            return updated;
          });
          return {
            next: { ...prev, habitLogs },
            mutations: [makeMutation(prev.deviceId, 'habitLogs', existing.id, 'upsert', updated, existing.version, nowIso)],
          };
        }
        const created: HabitLog = {
          id: `hlog-${habitId}-${dateIso}`,
          habitId,
          date: dateIso,
          completed: true,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, habitLogs: [...prev.habitLogs, created] },
          mutations: [makeMutation(prev.deviceId, 'habitLogs', created.id, 'upsert', created, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const createRecurrenceSeries = useCallback(
    (input: Omit<RecurrenceSeries, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const series: RecurrenceSeries = {
          ...input,
          id: `rec-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        const nextSeries = [...prev.recurrenceSeries, series];
        const additions = materializeRollingOccurrences(
          [series],
          prev.recurrenceExceptions,
          prev.tasks,
          todayIso(),
          nowIso
        );
        const muts: OutboxMutation[] = [
          makeMutation(prev.deviceId, 'recurrenceSeries', series.id, 'upsert', series, 0, nowIso),
          ...additions.map((tk) => makeMutation(prev.deviceId, 'tasks', tk.id, 'upsert', tk, 0, nowIso)),
        ];
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            recurrenceSeries: nextSeries,
            tasks: [...additions, ...prev.tasks],
          },
          mutations: muts,
          toastText: tr.recurrenceCreated(series.title, additions.length),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const skipRecurrenceOccurrence = useCallback(
    (seriesId: string, occurrenceDate: string) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        const ex = {
          id: `ex-${crypto.randomUUID()}`,
          seriesId,
          occurrenceDate,
          action: 'skipped' as const,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        const muts: OutboxMutation[] = [
          makeMutation(prev.deviceId, 'recurrenceExceptions', ex.id, 'upsert', ex, 0, nowIso),
        ];
        const tasks = prev.tasks.map((t) => {
          if (t.seriesId === seriesId && t.occurrenceDate === occurrenceDate) {
            const u = { ...t, deletedAt: nowIso, version: t.version + 1, updatedAt: nowIso };
            muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'delete', u, t.version, nowIso));
            return u;
          }
          return t;
        });
        return {
          next: {
            ...prev,
            recurrenceExceptions: [...prev.recurrenceExceptions, ex],
            tasks,
          },
          mutations: muts,
          toastText: tr.occurrenceSkipped,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const recordFocusSession = useCallback(
    (session: Omit<FocusSession, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        const foc: FocusSession = {
          ...session,
          id: `foc-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, focusSessions: [foc, ...prev.focusSessions] },
          mutations: [makeMutation(prev.deviceId, 'focusSessions', foc.id, 'upsert', foc, 0, nowIso)],
          toastText: tr.focusLogged(session.durationMinutes),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const saveReflection = useCallback(
    (input: Omit<Reflection, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        const existing = prev.reflections.find(
          (r) => r.date === input.date && r.period === input.period && !r.deletedAt
        );
        if (existing) {
          let updated: Reflection = existing;
          const reflections = prev.reflections.map((r) => {
            if (r.id !== existing.id) return r;
            updated = { ...r, ...input, version: r.version + 1, updatedAt: nowIso };
            return updated;
          });
          return {
            next: { ...prev, reflections },
            mutations: [makeMutation(prev.deviceId, 'reflections', existing.id, 'upsert', updated, existing.version, nowIso)],
            toastText: tr.reflectionUpdated,
          };
        }
        const created: Reflection = {
          ...input,
          id: `ref-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, reflections: [created, ...prev.reflections] },
          mutations: [makeMutation(prev.deviceId, 'reflections', created.id, 'upsert', created, 0, nowIso)],
          toastText: tr.reflectionCreated,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const addMoneyEntry = useCallback(
    (entry: Omit<MoneyEntry, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        const item: MoneyEntry = {
          ...entry,
          id: `mon-${crypto.randomUUID()}`,
          amount: Math.round(entry.amount * 100) / 100,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, moneyEntries: [item, ...prev.moneyEntries] },
          mutations: [makeMutation(prev.deviceId, 'moneyEntries', item.id, 'upsert', item, 0, nowIso)],
          toastText: tr.moneyRecorded,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateMoneyEntry = useCallback(
    (id: string, patch: Partial<MoneyEntry>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const moneyEntries = prev.moneyEntries.map((m) => {
          if (m.id !== id) return m;
          const u: MoneyEntry = {
            ...m,
            ...patch,
            amount: patch.amount !== undefined ? Math.round(patch.amount * 100) / 100 : m.amount,
            version: m.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'moneyEntries', u.id, 'upsert', u, m.version, nowIso));
          return u;
        });
        return { next: { ...prev, moneyEntries }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteMoneyEntry = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        const muts: OutboxMutation[] = [];
        const moneyEntries = prev.moneyEntries.map((m) => {
          if (m.id !== id) return m;
          const u = { ...m, deletedAt: nowIso, version: m.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'moneyEntries', u.id, 'delete', u, m.version, nowIso));
          return u;
        });
        return {
          next: { ...prev, moneyEntries },
          mutations: muts,
          toastText: tr.moneyDeleted,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateMoneySettings = useCallback(
    (patch: Partial<MoneySettings>) => {
      mutateStore((prev, nowIso) => {
        const nextSettings = { ...prev.moneySettings, ...patch };
        return {
          next: { ...prev, moneySettings: nextSettings },
          mutations: [makeMutation(prev.deviceId, 'moneySettings', 'singleton', 'upsert', nextSettings, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const addBudgetCategory = useCallback(
    (name: string, color: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      mutateStore((prev, nowIso) => {
        const existing = prev.moneySettings.categories ?? [];
        if (existing.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
          return { next: prev };
        }
        const nextSettings: MoneySettings = {
          ...prev.moneySettings,
          categories: [...existing, { id: `bcat-${crypto.randomUUID().slice(0, 8)}`, name: trimmed, color }],
        };
        return {
          next: { ...prev, moneySettings: nextSettings },
          mutations: [makeMutation(prev.deviceId, 'moneySettings', 'singleton', 'upsert', nextSettings, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateBudgetCategory = useCallback(
    (id: string, patch: { name?: string; color?: string }) => {
      mutateStore((prev, nowIso) => {
        const nextSettings: MoneySettings = {
          ...prev.moneySettings,
          categories: (prev.moneySettings.categories ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
        };
        return {
          next: { ...prev, moneySettings: nextSettings },
          mutations: [makeMutation(prev.deviceId, 'moneySettings', 'singleton', 'upsert', nextSettings, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteBudgetCategory = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const nextSettings: MoneySettings = {
          ...prev.moneySettings,
          categories: (prev.moneySettings.categories ?? []).filter((c) => c.id !== id),
        };
        return {
          next: { ...prev, moneySettings: nextSettings },
          mutations: [makeMutation(prev.deviceId, 'moneySettings', 'singleton', 'upsert', nextSettings, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      mutateStore((prev, nowIso) => {
        const nextPrefs = { ...prev.preferences, ...patch };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const resolveConflict = useCallback(
    (conflictId: string, choice: 'local' | 'remote') => {
      mutateStore((prev, nowIso) => {
        const conflict = prev.conflicts.find((c) => c.id === conflictId);
        if (!conflict) return { next: prev };
        const targetVal = choice === 'local' ? conflict.localValue : conflict.remoteValue;
        const muts: OutboxMutation[] = [];

        const tasks: Task[] = prev.tasks.map((t): Task => {
          if (t.id !== conflict.entityId) return t;
          let updated: Task = t;
          if (conflict.field === 'deletedAt') {
            updated = {
              ...t,
              deletedAt: targetVal === 'Deleted' || targetVal === 'حذف‌شده' ? nowIso : null,
              version: t.version + 1,
              updatedAt: nowIso,
            };
          } else if (conflict.field === 'title') {
            updated = {
              ...t,
              title: targetVal === 'Empty' || targetVal === 'خالی' ? t.title : targetVal,
              version: t.version + 1,
              updatedAt: nowIso,
            };
          } else if (conflict.field === 'notes') {
            updated = {
              ...t,
              notes: targetVal === 'Empty' || targetVal === 'خالی' ? '' : targetVal,
              version: t.version + 1,
              updatedAt: nowIso,
            };
          } else if (conflict.field === 'scheduledDate') {
            updated = {
              ...t,
              scheduledDate: targetVal === 'Empty' || targetVal === 'خالی' ? null : targetVal,
              version: t.version + 1,
              updatedAt: nowIso,
            };
          } else if (conflict.field === 'deadline') {
            updated = {
              ...t,
              deadline: targetVal === 'Empty' || targetVal === 'خالی' ? null : targetVal,
              version: t.version + 1,
              updatedAt: nowIso,
            };
          } else if (conflict.field === 'status' && (targetVal === 'pending' || targetVal === 'done' || targetVal === 'wont_do')) {
            updated = { ...t, status: targetVal, version: t.version + 1, updatedAt: nowIso };
          }
          if (updated !== t) {
            muts.push(makeMutation(prev.deviceId, 'tasks', updated.id, 'upsert', updated, t.version, nowIso));
          }
          return updated;
        });

        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            tasks,
            conflicts: prev.conflicts.map((c) => (c.id === conflictId ? { ...c, resolvedWith: choice } : c)),
          },
          mutations: muts,
          toastText: tr.conflictResolved,
        };
      });

      if (authUser) {
        void resolveConflictOnServer(conflictId, choice, authToken);
      }
    },
    [mutateStore, makeMutation, authUser, authToken]
  );

  const removeDevice = useCallback(
    (deviceId: string) => {
      mutateStore((prev) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, devices: prev.devices.filter((d) => d.id !== deviceId) },
          toastText: tr.deviceRemoved,
        };
      });
      if (authUser) {
        void removeDeviceOnServer(deviceId, authToken);
      }
    },
    [mutateStore, authUser, authToken]
  );

  const addAIDraft = useCallback(
    (draft: AIDraft) => {
      mutateStore((prev) => ({
        next: { ...prev, aiDrafts: [draft, ...prev.aiDrafts] },
      }));
    },
    [mutateStore]
  );

  const approveAIDraftItem = useCallback(
    (draftId: string, itemId: string) => {
      mutateStore((prev, nowIso) => {
        const draft = prev.aiDrafts.find((d) => d.id === draftId);
        const item = draft?.items.find((i) => i.id === itemId);
        if (!draft || !item || item.itemStatus !== 'pending') return { next: prev };

        const tr = getTranslations(prev.preferences.language).context;
        let nextTasks = [...prev.tasks];
        let nextSubtasks = [...prev.subtasks];
        const newMutations: OutboxMutation[] = [];

        if (item.action === 'schedule_task' && item.targetTaskId) {
          const target = nextTasks.find((t) => t.id === item.targetTaskId);
          if (target && !target.protected && target.status === 'pending') {
            const updated: Task = {
              ...target,
              scheduledDate: item.scheduledDate ?? target.scheduledDate ?? todayIso(),
              startTime: item.startTime ?? target.startTime,
              endTime: item.endTime ?? target.endTime,
              estimatedMinutes: item.estimatedMinutes ?? target.estimatedMinutes,
              version: target.version + 1,
              updatedAt: nowIso,
            };
            nextTasks = nextTasks.map((t) => (t.id === updated.id ? updated : t));
            newMutations.push(makeMutation(prev.deviceId, 'tasks', updated.id, 'upsert', updated, target.version, nowIso));
          }
        } else if (item.action === 'create_subtask' && item.targetTaskId) {
          const sub: Subtask = {
            id: `sub-${crypto.randomUUID()}`,
            taskId: item.targetTaskId,
            title: item.title,
            done: false,
            sortOrder: Date.now(),
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          nextSubtasks = [...nextSubtasks, sub];
          newMutations.push(makeMutation(prev.deviceId, 'subtasks', sub.id, 'upsert', sub, 0, nowIso));
        } else {
          const task: Task = {
            id: `task-${crypto.randomUUID()}`,
            title: item.title,
            scheduledDate: item.scheduledDate ?? todayIso(),
            deadline: null,
            planId: null,
            startTime: item.startTime ?? null,
            endTime: item.endTime ?? null,
            estimatedMinutes: item.estimatedMinutes ?? 30,
            priority: item.priority ?? 'medium',
            isImportant: item.priority === 'high' || item.priority === 'urgent',
            isUrgent: item.priority === 'urgent',
            isMainThree: false,
            projectId: null,
            notes: tr.aiNotePrefix(item.reason),
            status: 'pending',
            seriesId: null,
            occurrenceDate: null,
            reminderTime: null,
            protected: false,
            sortOrder: Date.now(),
            tagIds: [],
            archivedAt: null,
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          nextTasks = [task, ...nextTasks];
          newMutations.push(makeMutation(prev.deviceId, 'tasks', task.id, 'upsert', task, 0, nowIso));
        }

        const nextDrafts = prev.aiDrafts.map((d) => {
          if (d.id !== draftId) return d;
          const items = d.items.map((it) => (it.id === itemId ? { ...it, itemStatus: 'approved' as const } : it));
          const allDone = items.every((it) => it.itemStatus !== 'pending');
          return { ...d, items, status: allDone ? ('applied' as const) : ('partially_applied' as const) };
        });

        return {
          next: { ...prev, tasks: nextTasks, subtasks: nextSubtasks, aiDrafts: nextDrafts },
          mutations: newMutations,
          toastText: tr.aiItemApplied(item.title),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const rejectAIDraftItem = useCallback(
    (draftId: string, itemId: string) => {
      mutateStore((prev) => ({
        next: {
          ...prev,
          aiDrafts: prev.aiDrafts.map((d) => {
            if (d.id !== draftId) return d;
            const items = d.items.map((it) => (it.id === itemId ? { ...it, itemStatus: 'rejected' as const } : it));
            const allDone = items.every((it) => it.itemStatus !== 'pending');
            return { ...d, items, status: allDone ? ('discarded' as const) : ('partially_applied' as const) };
          }),
        },
      }));
    },
    [mutateStore]
  );

  const exportBackupJson = useCallback(() => {
    if (!store) return '{}';
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 2,
      counts: {
        tasks: store.tasks.length,
        subtasks: store.subtasks.length,
        plans: store.plans.length,
        projects: store.projects.length,
        habits: store.habits.length,
        moneyEntries: store.moneyEntries.length,
      },
      checksum: computeDataChecksum(store),
      data: store,
    };
    return JSON.stringify(payload, null, 2);
  }, [store]);

  const importBackupJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string; summary?: string } => {
      const tr = getTranslations(store?.preferences.language ?? 'en').context;
      try {
        const raw = JSON.parse(rawJson);
        const candidate = raw.data ?? raw;
        if (raw.checksum && typeof raw.checksum === 'string' && raw.checksum.startsWith('fnv1a-')) {
          if (computeDataChecksum(candidate) !== raw.checksum) {
            return { ok: false, error: tr.backupChecksumError };
          }
        }
        const parsed = DaylineStoreSchema.safeParse(candidate);
        if (!parsed.success) {
          return { ok: false, error: tr.backupSchemaError };
        }
        if (store) {
          localStorage.setItem('dayline_pre_restore_backup', JSON.stringify(store));
        }
        const restored = parsed.data;
        if (authUser) {
          const nowIso = new Date().toISOString();
          restored.outbox = buildFullWorkspaceMutations(
            restored,
            (entity, entityId, op, payload, baseVersion, ts) =>
              makeMutation(restored.deviceId, entity, entityId, op, payload, baseVersion, ts),
            nowIso
          );
        }
        setStore(restored);
        void saveLocalStore(restored, namespaceRef.current);
        const restoredTr = getTranslations(restored.preferences.language).context;
        showToast(restoredTr.backupRestoredToast);
        return {
          ok: true,
          summary: restoredTr.backupSummary(restored.tasks.length, restored.projects.length),
        };
      } catch {
        return { ok: false, error: tr.invalidJsonError };
      }
    },
    [store, showToast, authUser, makeMutation]
  );

  const previewV30Migration = useCallback(
    (rawJson: string) => {
      const tr = getTranslations(store?.preferences.language ?? 'en').context;
      try {
        const raw = JSON.parse(rawJson);
        const parsed = LegacyV30BackupSchema.safeParse(raw);
        if (!parsed.success) {
          return { ok: false, error: tr.v30SchemaError };
        }
        const existingLegacyIds = new Set((store?.tasks ?? []).map((t) => t.legacyId).filter(Boolean));
        let duplicates = 0;
        let subtasksCount = 0;
        for (const t of parsed.data.tasks) {
          if (t.id !== undefined && existingLegacyIds.has(String(t.id))) duplicates += 1;
          subtasksCount += t.subtasks?.length ?? 0;
        }
        return {
          ok: true,
          counts: {
            tasks: parsed.data.tasks.length,
            subtasks: subtasksCount,
            projects: parsed.data.projects.length,
            habits: parsed.data.habits.length,
            money: parsed.data.money.length,
            duplicates,
          },
          parsed: parsed.data,
        };
      } catch {
        return { ok: false, error: tr.v30ReadError };
      }
    },
    [store?.tasks, store?.preferences.language]
  );

  const applyV30Migration = useCallback(
    (parsed: LegacyV30Backup) => {
      const migrationId = `mig-${Date.now()}`;
      let importedCount = 0;
      mutateStore((prev, nowIso) => {
        const existingLegacy = new Set(prev.tasks.map((t) => t.legacyId).filter(Boolean));
        const newTasks: Task[] = [];
        const newSubs: Subtask[] = [];
        const muts: OutboxMutation[] = [];

        parsed.tasks.forEach((lt, idx) => {
          const legId = lt.id !== undefined ? String(lt.id) : `v30-${idx}-${lt.title.slice(0, 12)}`;
          if (existingLegacy.has(legId)) return;
          importedCount += 1;
          const tid = `task-${crypto.randomUUID()}`;
          const status: TaskStatus = lt.wontDo || lt.status === 'wont_do' ? 'wont_do' : lt.done || lt.status === 'done' ? 'done' : 'pending';
          const priority = (['low', 'medium', 'high', 'urgent'].includes(lt.priority ?? '') ? lt.priority : 'medium') as Task['priority'];
          const tk: Task = {
            id: tid,
            title: lt.title,
            scheduledDate: lt.date ?? null,
            deadline: lt.deadline ?? null,
            planId: null,
            startTime: null,
            endTime: null,
            estimatedMinutes: lt.estimatedMinutes ?? 30,
            priority,
            isImportant: priority === 'high' || priority === 'urgent',
            isUrgent: priority === 'urgent',
            isMainThree: false,
            projectId: null,
            notes: lt.notes ?? '',
            status,
            seriesId: null,
            occurrenceDate: null,
            reminderTime: null,
            protected: false,
            sortOrder: Date.now() + idx * 10,
            tagIds: [],
            archivedAt: null,
            legacyId: legId,
            migrationId,
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          newTasks.push(tk);
          muts.push(makeMutation(prev.deviceId, 'tasks', tk.id, 'upsert', tk, 0, nowIso));

          (lt.subtasks ?? []).forEach((st, sidx) => {
            const sub: Subtask = {
              id: `sub-${crypto.randomUUID()}`,
              taskId: tid,
              title: st.title,
              done: Boolean(st.done),
              sortOrder: sidx * 10,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            newSubs.push(sub);
            muts.push(makeMutation(prev.deviceId, 'subtasks', sub.id, 'upsert', sub, 0, nowIso));
          });
        });

        const newProjects: Project[] = parsed.projects
          .filter((p) => !prev.projects.some((ep) => ep.title === p.title))
          .map((p) => {
            const proj: Project = {
              id: `proj-${crypto.randomUUID()}`,
              title: p.title,
              lifeAreaId: null,
              color: p.color ?? '#6F4D8C',
              status: 'active',
              deadline: null,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            muts.push(makeMutation(prev.deviceId, 'projects', proj.id, 'upsert', proj, 0, nowIso));
            return proj;
          });

        const newHabits: Habit[] = parsed.habits
          .filter((h) => !prev.habits.some((eh) => eh.title === h.title))
          .map((h) => {
            const hab: Habit = {
              id: `hab-${crypto.randomUUID()}`,
              title: h.title,
              frequency: 'daily',
              targetPerWeek: 7,
              color: '#3D7A5A',
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            muts.push(makeMutation(prev.deviceId, 'habits', hab.id, 'upsert', hab, 0, nowIso));
            return hab;
          });

        const newMoney: MoneyEntry[] = parsed.money.map((m) => {
          const entry: MoneyEntry = {
            id: `mon-${crypto.randomUUID()}`,
            kind: m.kind ?? 'variable',
            title: m.title,
            amount: Math.round(Math.abs(m.amount)),
            category: 'v30 Migration',
            date: m.date ?? todayIso(),
            recurringMonthly: false,
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          muts.push(makeMutation(prev.deviceId, 'moneyEntries', entry.id, 'upsert', entry, 0, nowIso));
          return entry;
        });

        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            tasks: [...newTasks, ...prev.tasks],
            subtasks: [...prev.subtasks, ...newSubs],
            projects: [...prev.projects, ...newProjects],
            habits: [...prev.habits, ...newHabits],
            moneyEntries: [...newMoney, ...prev.moneyEntries],
          },
          mutations: muts,
          toastText: tr.v30Migrated(importedCount),
        };
      });
      return { migrationId, importedTasks: importedCount };
    },
    [mutateStore, makeMutation]
  );

  const rollbackMigration = useCallback(
    (migrationId: string) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          if (t.migrationId !== migrationId) return t;
          const u = { ...t, deletedAt: nowIso, version: t.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'delete', u, t.version, nowIso));
          return u;
        });
        return {
          next: { ...prev, tasks },
          mutations: muts,
          toastText: tr.v30RolledBack,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const value = useMemo<DaylineContextValue>(
    () => ({
      store,
      loading,
      authUser,
      authToken,
      legacyClaimAvailable,
      quarantinedRecovery,
      activeTab,
      setActiveTab,
      workspaceSection,
      setWorkspaceSection,
      settingsTab,
      setSettingsTab,
      openInsights,
      selectedTaskId,
      setSelectedTaskId,
      quickAddOpen,
      setQuickAddOpen,
      quickAddDefaults,
      openQuickAddWithDefaults,
      searchOpen,
      setSearchOpen,
      aiModalOpen,
      setAiModalOpen,
      toast,
      dismissToast,
      undoLast,
      loginAccount,
      registerAccount,
      logoutAccount,
      claimLegacyWorkspace,
      saveCloudBackup,
      resetCorruptWorkspace,
      createTask,
      updateTask,
      setTaskStatus,
      softDeleteTask,
      restoreTask,
      archiveTask,
      moveTaskOrder,
      addSubtask,
      toggleSubtask,
      deleteSubtask,
      createPlan,
      updatePlan,
      deletePlan,
      createProject,
      createTag,
      createSeasonGoal,
      incrementSeasonGoal,
      applyTemplateToDay,
      createHabit,
      toggleHabitForDate,
      createRecurrenceSeries,
      skipRecurrenceOccurrence,
      recordFocusSession,
      saveReflection,
      addMoneyEntry,
      updateMoneyEntry,
      deleteMoneyEntry,
      updateMoneySettings,
      addBudgetCategory,
      updateBudgetCategory,
      deleteBudgetCategory,
      updatePreferences,
      syncNow,
      resolveConflict,
      removeDevice,
      addAIDraft,
      approveAIDraftItem,
      rejectAIDraftItem,
      exportBackupJson,
      importBackupJson,
      previewV30Migration,
      applyV30Migration,
      rollbackMigration,
    }),
    [
      store,
      loading,
      authUser,
      authToken,
      legacyClaimAvailable,
      quarantinedRecovery,
      activeTab,
      workspaceSection,
      settingsTab,
      openInsights,
      selectedTaskId,
      quickAddOpen,
      setQuickAddOpen,
      quickAddDefaults,
      openQuickAddWithDefaults,
      searchOpen,
      aiModalOpen,
      toast,
      dismissToast,
      undoLast,
      loginAccount,
      registerAccount,
      logoutAccount,
      claimLegacyWorkspace,
      saveCloudBackup,
      resetCorruptWorkspace,
      createTask,
      updateTask,
      setTaskStatus,
      softDeleteTask,
      restoreTask,
      archiveTask,
      moveTaskOrder,
      addSubtask,
      toggleSubtask,
      deleteSubtask,
      createPlan,
      updatePlan,
      deletePlan,
      createProject,
      createTag,
      createSeasonGoal,
      incrementSeasonGoal,
      applyTemplateToDay,
      createHabit,
      toggleHabitForDate,
      createRecurrenceSeries,
      skipRecurrenceOccurrence,
      recordFocusSession,
      saveReflection,
      addMoneyEntry,
      updateMoneyEntry,
      deleteMoneyEntry,
      updateMoneySettings,
      addBudgetCategory,
      updateBudgetCategory,
      deleteBudgetCategory,
      updatePreferences,
      syncNow,
      resolveConflict,
      removeDevice,
      addAIDraft,
      approveAIDraftItem,
      rejectAIDraftItem,
      exportBackupJson,
      importBackupJson,
      previewV30Migration,
      applyV30Migration,
      rollbackMigration,
    ]
  );

  return <DaylineContext.Provider value={value}>{children}</DaylineContext.Provider>;
}

export function useDayline() {
  const ctx = useContext(DaylineContext);
  if (!ctx) throw new Error('useDayline must be used inside DaylineProvider');
  return ctx;
}
