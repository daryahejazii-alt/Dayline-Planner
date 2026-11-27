import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DaylineStoreSchema,
  LegacyV30BackupSchema,
  type AIDraft,
  type DaylineStore,
  type FocusSession,
  type Habit,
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
  type Tag,
  type Task,
  type TaskStatus,
  type Template,
  type UserPreferences,
} from '../schema/dayline';
import { loadLocalStore, pushOutboxToServer, saveLocalStore } from '../storage/localDb';
import { createHlcTimestamp, computeDataChecksum } from '../core/syncEngine';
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
  planId?: string | null;
}

interface ToastMessage {
  id: string;
  text: string;
  canUndo?: boolean;
}

interface DaylineContextValue {
  store: DaylineStore | null;
  loading: boolean;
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
  syncNow: () => Promise<void>;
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

export function DaylineProvider({ children }: { children: React.ReactNode }) {
  const [store, setStore] = useState<DaylineStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [workspaceSection, setWorkspaceSection] = useState<WorkspaceSection>('launcher');
  const [settingsTab, setSettingsTab] = useState<'general' | 'insights'>('general');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpenState] = useState(false);
  const [quickAddDefaults, setQuickAddDefaults] = useState<QuickAddDefaults | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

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

  const undoStackRef = useRef<DaylineStore[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, canUndo = false) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), text, canUndo });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    let mounted = true;
    loadLocalStore().then((loaded) => {
      if (!mounted) return;
      setStore(loaded);
      setLoading(false);
    });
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
        void saveLocalStore(updatedWithOutbox);
        if (toastText) {
          showToast(toastText, Boolean(undoable));
        }
        return updatedWithOutbox;
      });
    },
    [showToast]
  );

  const syncNow = useCallback(async () => {
    if (!store) return;
    const pending = store.outbox.filter((m) => m.status === 'local' || m.status === 'failed');
    if (pending.length === 0) {
      // Check pull anyway
      try {
        if (navigator.onLine) {
          await fetch(`/api/sync/pull?since=${store.seq}`);
          mutateStore((prev, nowIso) => ({
            next: { ...prev, lastSyncedAt: nowIso },
          }));
        }
      } catch {
        // Offline
      }
      return;
    }

    const res = await pushOutboxToServer(store.deviceId, pending);
    mutateStore((prev, nowIso) => {
      if (!res.ok) {
        return {
          next: {
            ...prev,
            outbox: prev.outbox.map((m) =>
              pending.some((p) => p.clientMutationId === m.clientMutationId)
                ? { ...m, status: 'failed', errorMessage: res.error }
                : m
            ),
          },
        };
      }
      const ackSet = new Set(res.ackedIds ?? []);
      return {
        next: {
          ...prev,
          seq: res.seq ?? prev.seq,
          lastSyncedAt: nowIso,
          outbox: prev.outbox.map((m) =>
            ackSet.has(m.clientMutationId) ? { ...m, status: 'synced', errorMessage: undefined } : m
          ),
          conflicts: res.conflicts && res.conflicts.length > 0 ? [...prev.conflicts, ...res.conflicts] : prev.conflicts,
        },
      };
    });
  }, [store, mutateStore]);

  // Automatic background outbox sync when online & outbox has unsent items
  useEffect(() => {
    if (!store) return;
    const unsent = store.outbox.some((m) => m.status === 'local');
    if (unsent && typeof navigator !== 'undefined' && navigator.onLine) {
      const t = window.setTimeout(() => {
        void syncNow();
      }, 450);
      return () => window.clearTimeout(t);
    }
  }, [store?.outbox.length, syncNow]);

  useEffect(() => {
    const onOnline = () => {
      void syncNow();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncNow]);

  const undoLast = useCallback(() => {
    const previous = undoStackRef.current.pop();
    if (!previous) return;
    setStore(previous);
    void saveLocalStore(previous);
    const tr = getTranslations(previous.preferences.language).context;
    showToast(tr.undone);
  }, [showToast]);

  const makeMutation = (
    deviceId: string,
    entity: string,
    entityId: string,
    op: OutboxMutation['op'],
    payload: Record<string, unknown>,
    baseVersion: number,
    nowIso: string
  ): OutboxMutation => ({
    clientMutationId: `mut-${crypto.randomUUID()}`,
    entity,
    entityId,
    op,
    payload,
    baseVersion,
    hlc: createHlcTimestamp(deviceId),
    status: 'local',
    createdAt: nowIso,
  });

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
    [store?.tasks, mutateStore]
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
    [mutateStore]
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
    [mutateStore]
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
    [mutateStore]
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
    [mutateStore]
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
    [mutateStore]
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
        const tasks = prev.tasks.map((t) => {
          if (t.id === current.id) return { ...t, sortOrder: neighbor.sortOrder, version: t.version + 1, updatedAt: nowIso };
          if (t.id === neighbor.id) return { ...t, sortOrder: current.sortOrder, version: t.version + 1, updatedAt: nowIso };
          return t;
        });
        return { next: { ...prev, tasks } };
      });
    },
    [mutateStore]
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
    [mutateStore]
  );

  const toggleSubtask = useCallback(
    (subtaskId: string) => {
      mutateStore((prev, nowIso) => {
        const subtasks = prev.subtasks.map((s) =>
          s.id === subtaskId ? { ...s, done: !s.done, version: s.version + 1, updatedAt: nowIso } : s
        );
        return { next: { ...prev, subtasks } };
      });
    },
    [mutateStore]
  );

  const deleteSubtask = useCallback(
    (subtaskId: string) => {
      mutateStore((prev, nowIso) => {
        const subtasks = prev.subtasks.map((s) =>
          s.id === subtaskId ? { ...s, deletedAt: nowIso, version: s.version + 1, updatedAt: nowIso } : s
        );
        return { next: { ...prev, subtasks } };
      });
    },
    [mutateStore]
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
          toastText: tr.planAdded(plan.title),
          undoable: true,
        };
      });
      return plan;
    },
    [mutateStore]
  );

  const updatePlan = useCallback(
    (id: string, patch: Partial<Plan>) => {
      mutateStore((prev, nowIso) => ({
        next: {
          ...prev,
          plans: prev.plans.map((p) =>
            p.id === id ? { ...p, ...patch, version: p.version + 1, updatedAt: nowIso } : p
          ),
        },
      }));
    },
    [mutateStore]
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
        return {
          next: {
            ...prev,
            plans: prev.plans.map((p) =>
              toDelete.has(p.id) ? { ...p, deletedAt: nowIso, version: p.version + 1, updatedAt: nowIso } : p
            ),
            tasks: prev.tasks.map((tk) =>
              tk.planId && toDelete.has(tk.planId) ? { ...tk, planId: null, version: tk.version + 1, updatedAt: nowIso } : tk
            ),
          },
          undoable: true,
        };
      });
    },
    [mutateStore]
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
          toastText: tr.projectCreated(proj.title),
        };
      });
    },
    [mutateStore]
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
          toastText: tr.tagCreated(tag.name),
        };
      });
    },
    [mutateStore]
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
        return { next: { ...prev, seasonGoals: [...prev.seasonGoals, goal] } };
      });
    },
    [mutateStore]
  );

  const incrementSeasonGoal = useCallback(
    (goalId: string, delta: number) => {
      mutateStore((prev, nowIso) => ({
        next: {
          ...prev,
          seasonGoals: prev.seasonGoals.map((g) =>
            g.id === goalId
              ? { ...g, currentCount: Math.max(0, g.currentCount + delta), version: g.version + 1, updatedAt: nowIso }
              : g
          ),
        },
      }));
    },
    [mutateStore]
  );

  const applyTemplateToDay = useCallback(
    (templateId: string, dateIso: string) => {
      mutateStore((prev, nowIso) => {
        const tpl = prev.templates.find((t) => t.id === templateId && !t.deletedAt);
        if (!tpl) return { next: prev };
        const tr = getTranslations(prev.preferences.language).context;
        const newTasks: Task[] = [];
        const newSubs: Subtask[] = [];
        tpl.items.forEach((item, idx) => {
          const tid = `task-${crypto.randomUUID()}`;
          newTasks.push({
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
          });
          item.subtasks.forEach((st, sidx) => {
            newSubs.push({
              id: `sub-${crypto.randomUUID()}`,
              taskId: tid,
              title: st,
              done: false,
              sortOrder: sidx * 10,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            });
          });
        });
        return {
          next: {
            ...prev,
            tasks: [...newTasks, ...prev.tasks],
            subtasks: [...prev.subtasks, ...newSubs],
          },
          toastText: tr.templateApplied(tpl.title),
        };
      });
    },
    [mutateStore]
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
        return { next: { ...prev, habits: [...prev.habits, h] }, toastText: tr.habitAdded(h.title) };
      });
    },
    [mutateStore]
  );

  const toggleHabitForDate = useCallback(
    (habitId: string, dateIso: string) => {
      mutateStore((prev, nowIso) => {
        const existing = prev.habitLogs.find((l) => l.habitId === habitId && l.date === dateIso && !l.deletedAt);
        if (existing) {
          return {
            next: {
              ...prev,
              habitLogs: prev.habitLogs.map((l) =>
                l.id === existing.id ? { ...l, completed: !l.completed, version: l.version + 1, updatedAt: nowIso } : l
              ),
            },
          };
        }
        return {
          next: {
            ...prev,
            habitLogs: [
              ...prev.habitLogs,
              {
                id: `hlog-${habitId}-${dateIso}`,
                habitId,
                date: dateIso,
                completed: true,
                version: 1,
                updatedAt: nowIso,
                deletedAt: null,
              },
            ],
          },
        };
      });
    },
    [mutateStore]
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
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            recurrenceSeries: nextSeries,
            tasks: [...additions, ...prev.tasks],
          },
          toastText: tr.recurrenceCreated(series.title, additions.length),
        };
      });
    },
    [mutateStore]
  );

  const skipRecurrenceOccurrence = useCallback(
    (seriesId: string, occurrenceDate: string) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            recurrenceExceptions: [
              ...prev.recurrenceExceptions,
              {
                id: `ex-${crypto.randomUUID()}`,
                seriesId,
                occurrenceDate,
                action: 'skipped',
                version: 1,
                updatedAt: nowIso,
                deletedAt: null,
              },
            ],
            tasks: prev.tasks.map((t) =>
              t.seriesId === seriesId && t.occurrenceDate === occurrenceDate
                ? { ...t, deletedAt: nowIso, version: t.version + 1, updatedAt: nowIso }
                : t
            ),
          },
          toastText: tr.occurrenceSkipped,
        };
      });
    },
    [mutateStore]
  );

  const recordFocusSession = useCallback(
    (session: Omit<FocusSession, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            focusSessions: [
              {
                ...session,
                id: `foc-${crypto.randomUUID()}`,
                version: 1,
                updatedAt: nowIso,
                deletedAt: null,
              },
              ...prev.focusSessions,
            ],
          },
          toastText: tr.focusLogged(session.durationMinutes),
        };
      });
    },
    [mutateStore]
  );

  const saveReflection = useCallback(
    (input: Omit<Reflection, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        const existing = prev.reflections.find(
          (r) => r.date === input.date && r.period === input.period && !r.deletedAt
        );
        if (existing) {
          return {
            next: {
              ...prev,
              reflections: prev.reflections.map((r) =>
                r.id === existing.id ? { ...r, ...input, version: r.version + 1, updatedAt: nowIso } : r
              ),
            },
            toastText: tr.reflectionUpdated,
          };
        }
        return {
          next: {
            ...prev,
            reflections: [
              {
                ...input,
                id: `ref-${crypto.randomUUID()}`,
                version: 1,
                updatedAt: nowIso,
                deletedAt: null,
              },
              ...prev.reflections,
            ],
          },
          toastText: tr.reflectionCreated,
        };
      });
    },
    [mutateStore]
  );

  const addMoneyEntry = useCallback(
    (entry: Omit<MoneyEntry, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            moneyEntries: [
              {
                ...entry,
                id: `mon-${crypto.randomUUID()}`,
                amount: Math.round(entry.amount * 100) / 100,
                version: 1,
                updatedAt: nowIso,
                deletedAt: null,
              },
              ...prev.moneyEntries,
            ],
          },
          toastText: tr.moneyRecorded,
        };
      });
    },
    [mutateStore]
  );

  const updateMoneyEntry = useCallback(
    (id: string, patch: Partial<MoneyEntry>) => {
      mutateStore((prev, nowIso) => ({
        next: {
          ...prev,
          moneyEntries: prev.moneyEntries.map((m) =>
            m.id === id
              ? {
                  ...m,
                  ...patch,
                  amount: patch.amount !== undefined ? Math.round(patch.amount * 100) / 100 : m.amount,
                  version: m.version + 1,
                  updatedAt: nowIso,
                }
              : m
          ),
        },
      }));
    },
    [mutateStore]
  );

  const deleteMoneyEntry = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            moneyEntries: prev.moneyEntries.map((m) =>
              m.id === id ? { ...m, deletedAt: nowIso, version: m.version + 1, updatedAt: nowIso } : m
            ),
          },
          toastText: tr.moneyDeleted,
          undoable: true,
        };
      });
    },
    [mutateStore]
  );

  const updateMoneySettings = useCallback(
    (patch: Partial<MoneySettings>) => {
      mutateStore((prev) => ({
        next: { ...prev, moneySettings: { ...prev.moneySettings, ...patch } },
      }));
    },
    [mutateStore]
  );

  const addBudgetCategory = useCallback(
    (name: string, color: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      mutateStore((prev) => {
        const existing = prev.moneySettings.categories ?? [];
        if (existing.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
          return { next: prev };
        }
        return {
          next: {
            ...prev,
            moneySettings: {
              ...prev.moneySettings,
              categories: [...existing, { id: `bcat-${crypto.randomUUID().slice(0, 8)}`, name: trimmed, color }],
            },
          },
        };
      });
    },
    [mutateStore]
  );

  const updateBudgetCategory = useCallback(
    (id: string, patch: { name?: string; color?: string }) => {
      mutateStore((prev) => ({
        next: {
          ...prev,
          moneySettings: {
            ...prev.moneySettings,
            categories: (prev.moneySettings.categories ?? []).map((c) =>
              c.id === id ? { ...c, ...patch } : c
            ),
          },
        },
      }));
    },
    [mutateStore]
  );

  const deleteBudgetCategory = useCallback(
    (id: string) => {
      mutateStore((prev) => ({
        next: {
          ...prev,
          moneySettings: {
            ...prev.moneySettings,
            categories: (prev.moneySettings.categories ?? []).filter((c) => c.id !== id),
          },
        },
      }));
    },
    [mutateStore]
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      mutateStore((prev) => ({
        next: { ...prev, preferences: { ...prev.preferences, ...patch } },
      }));
    },
    [mutateStore]
  );

  const resolveConflict = useCallback(
    (conflictId: string, choice: 'local' | 'remote') => {
      mutateStore((prev, nowIso) => {
        const conflict = prev.conflicts.find((c) => c.id === conflictId);
        if (!conflict) return { next: prev };
        const targetVal = choice === 'local' ? conflict.localValue : conflict.remoteValue;

        const tasks: Task[] = prev.tasks.map((t): Task => {
          if (t.id !== conflict.entityId) return t;
          if (conflict.field === 'deletedAt') {
            return { ...t, deletedAt: targetVal === 'حذف‌شده' || targetVal === 'Deleted' ? nowIso : null, version: t.version + 1, updatedAt: nowIso };
          }
          if (conflict.field === 'title') {
            return { ...t, title: targetVal === 'خالی' || targetVal === 'Empty' ? t.title : targetVal, version: t.version + 1, updatedAt: nowIso };
          }
          if (conflict.field === 'notes') {
            return { ...t, notes: targetVal === 'خالی' || targetVal === 'Empty' ? '' : targetVal, version: t.version + 1, updatedAt: nowIso };
          }
          if (conflict.field === 'scheduledDate') {
            return { ...t, scheduledDate: targetVal === 'خالی' || targetVal === 'Empty' ? null : targetVal, version: t.version + 1, updatedAt: nowIso };
          }
          if (conflict.field === 'deadline') {
            return { ...t, deadline: targetVal === 'خالی' || targetVal === 'Empty' ? null : targetVal, version: t.version + 1, updatedAt: nowIso };
          }
          if (conflict.field === 'status' && (targetVal === 'pending' || targetVal === 'done' || targetVal === 'wont_do')) {
            return { ...t, status: targetVal, version: t.version + 1, updatedAt: nowIso };
          }
          return t;
        });

        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            tasks,
            conflicts: prev.conflicts.map((c) => (c.id === conflictId ? { ...c, resolvedWith: choice } : c)),
          },
          toastText: tr.conflictResolved,
        };
      });
    },
    [mutateStore]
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
    },
    [mutateStore]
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
          // Client + server invariant: NEVER modify protected or done tasks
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
    [mutateStore]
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
        if (raw.checksum && computeDataChecksum(candidate) !== raw.checksum) {
          return { ok: false, error: tr.backupChecksumError };
        }
        const parsed = DaylineStoreSchema.safeParse(candidate);
        if (!parsed.success) {
          return { ok: false, error: tr.backupSchemaError };
        }
        // Safety snapshot before restore (Spec 24.9)
        if (store) {
          localStorage.setItem('dayline_pre_restore_backup', JSON.stringify(store));
        }
        setStore(parsed.data);
        void saveLocalStore(parsed.data);
        const restoredTr = getTranslations(parsed.data.preferences.language).context;
        showToast(restoredTr.backupRestoredToast);
        return {
          ok: true,
          summary: restoredTr.backupSummary(parsed.data.tasks.length, parsed.data.projects.length),
        };
      } catch {
        return { ok: false, error: tr.invalidJsonError };
      }
    },
    [store, showToast]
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

        parsed.tasks.forEach((lt, idx) => {
          const legId = lt.id !== undefined ? String(lt.id) : `v30-${idx}-${lt.title.slice(0, 12)}`;
          if (existingLegacy.has(legId)) return; // Prevent duplicates!
          importedCount += 1;
          const tid = `task-${crypto.randomUUID()}`;
          const status: TaskStatus = lt.wontDo || lt.status === 'wont_do' ? 'wont_do' : lt.done || lt.status === 'done' ? 'done' : 'pending';
          const priority = (['low', 'medium', 'high', 'urgent'].includes(lt.priority ?? '') ? lt.priority : 'medium') as Task['priority'];
          newTasks.push({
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
          });
          (lt.subtasks ?? []).forEach((st, sidx) => {
            newSubs.push({
              id: `sub-${crypto.randomUUID()}`,
              taskId: tid,
              title: st.title,
              done: Boolean(st.done),
              sortOrder: sidx * 10,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            });
          });
        });

        const newProjects: Project[] = parsed.projects
          .filter((p) => !prev.projects.some((ep) => ep.title === p.title))
          .map((p) => ({
            id: `proj-${crypto.randomUUID()}`,
            title: p.title,
            lifeAreaId: null,
            color: p.color ?? '#6F4D8C',
            status: 'active',
            deadline: null,
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          }));

        const newHabits: Habit[] = parsed.habits
          .filter((h) => !prev.habits.some((eh) => eh.title === h.title))
          .map((h) => ({
            id: `hab-${crypto.randomUUID()}`,
            title: h.title,
            frequency: 'daily',
            targetPerWeek: 7,
            color: '#3D7A5A',
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          }));

        const newMoney: MoneyEntry[] = parsed.money.map((m) => ({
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
        }));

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
          toastText: tr.v30Migrated(importedCount),
        };
      });
      return { migrationId, importedTasks: importedCount };
    },
    [mutateStore]
  );

  const rollbackMigration = useCallback(
    (migrationId: string) => {
      mutateStore((prev) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: {
            ...prev,
            tasks: prev.tasks.filter((t) => t.migrationId !== migrationId),
          },
          toastText: tr.v30RolledBack,
        };
      });
    },
    [mutateStore]
  );

  const value = useMemo<DaylineContextValue>(
    () => ({
      store,
      loading,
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
