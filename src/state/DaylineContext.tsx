import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_DASHBOARD_MODULES,
  DEFAULT_MORE_MODULES,
  DEFAULT_PLANNER_MODULES,
  DEFAULT_QUICK_ADD_PREFERENCES,
  DaylineStoreSchema,
  LegacyV30BackupSchema,
  type ActiveFocusTimer,
  type AIDraft,
  type AssistantAdjustedBlock,
  type AssistantAttachment,
  type AssistantConversation,
  type AssistantDataAccess,
  type AssistantMemory,
  type AssistantMemoryNote,
  type AssistantMessage,
  type AssistantSettings,
  type ClassException,
  type ClassSchedule,
  type DashboardModuleConfig,
  type DaylineStore,
  type DeviceInfo,
  type ExerciseLog,
  type FinancialAccount,
  type FocusSession,
  type Habit,
  type HabitLog,
  type HealthSettings,
  type LegacyV30Backup,
  type Medication,
  type MedicationLog,
  type MenstrualCycleLog,
  type MoneyEntry,
  type MoneySettings,
  type MoreModuleConfig,
  type OutboxMutation,
  type Plan,
  type PlannerModuleConfig,
  type Priority,
  type Project,
  type QuickAddCaptureType,
  type QuickAddPreferences,
  type RecurrenceSeries,
  type Reflection,
  type ReusableList,
  type SavedTheme,
  type SavingsGoal,
  type Season,
  type SeasonGoal,
  type Subscription,
  type Subtask,
  type SyncConflict,
  type Tag,
  type TagSection,
  type Task,
  type TaskStatus,
  type Template,
  type UserPreferences,
  type ViewPreferences,
  type WaterLog,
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
  signInWithGoogleServer,
  startEmailOtp,
  verifyEmailOtp,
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
import { addDaysIso, todayIso } from '../core/calendar';
import type { ParsedQuickCapture } from '../core/nlp';
import { materializeRollingOccurrences } from '../core/recurrence';
import { computeReorderedSortOrders, wouldCreateDependencyCycle } from '../core/planner';
import { parseICSFileToEvents } from '../core/ics';
import type { AdaptiveRescheduleChange, ScheduleProposalItem } from '../core/scheduler';
import type { MasterPlanDraftGoal, ParentDateChangeAnalysis } from '../core/masterPlanner';
import {
  signInWithGooglePopup,
  signOutFirebaseGoogle,
} from '../services/firebaseAuth';
import {
  pushTaskToGoogleCalendar,
  type GoogleCalendarEventItem,
} from '../services/googleCalendar';
import { getTranslations } from '../i18n/translations';

export type NavTab = 'today' | 'timeline' | 'calendar' | 'plan' | 'assistant' | 'more' | 'settings';

export type PlannerSection =
  | 'overview'
  | 'master_planner'
  | 'inbox'
  | 'eisenhower'
  | 'finance'
  | 'budget'
  | 'focus'
  | 'health'
  | 'habits'
  | 'reviews'
  | 'projects'
  | 'seasons'
  | 'wontdo'
  | 'deadlines'
  | 'lists'
  | 'templates';

export type SettingsSection =
  | 'launcher'
  | 'account'
  | 'appearance'
  | 'quick_add'
  | 'notifications'
  | 'assistant'
  | 'dashboard'
  | 'planner_layout'
  | 'scheduling'
  | 'focus_prefs'
  | 'review_prefs'
  | 'tags'
  | 'classes'
  | 'medicine'
  | 'health'
  | 'lists'
  | 'analytics'
  | 'sync'
  | 'integrations';

export type HealthSubsection = 'overview' | 'medicine' | 'cycle' | 'exercise' | 'import';

export type DetailEntityKind =
  | 'task'
  | 'project'
  | 'plan'
  | 'seasonGoal'
  | 'class'
  | 'habit'
  | 'money'
  | 'medication'
  | 'exercise'
  | 'cycle'
  | 'list'
  | 'focus'
  | 'reflection';

export interface DetailTarget {
  kind: DetailEntityKind;
  id: string;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'pending' | 'error';

export type QuickAddEntityType = QuickAddCaptureType;

export interface QuickAddDefaults {
  title?: string;
  scheduledDate?: string | null;
  startTime?: string;
  endTime?: string;
  estimatedMinutes?: number;
  priority?: Priority;
  planId?: string | null;
  projectId?: string | null;
  kind?: 'task' | 'appointment' | 'note';
  defaultType?: QuickAddEntityType;
  bucket?: Task['bucket'];
  subpanel?: string | null;
  batchMode?: boolean;
  moneyMode?: 'expense' | 'income' | 'transfer' | 'save';
  moneyAccountId?: string;
  moneyToAccountId?: string;
  savingsGoalId?: string;
  moneyCategory?: string;
}

export interface GooglePendingCreateState {
  accessToken: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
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

export type AssistantScreenMode = 'home' | 'conversation' | 'adjusted_day';

export interface AssistantLaunchContext {
  prompt?: string;
  autoRun?: boolean;
  attachments?: AssistantAttachment[];
  quickActionId?: string;
  mode?: 'lighter_day' | 'behind_schedule' | 'overdue_cleanup';
}

interface DaylineContextValue {
  store: DaylineStore | null;
  loading: boolean;
  authUser: AuthUserInfo | null;
  authToken: string | null;
  legacyClaimAvailable: boolean;
  quarantinedRecovery: QuarantinedRecoveryState | null;
  googlePendingCreate: GooglePendingCreateState | null;
  saveStatus: SaveStatus;

  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  plannerSection: PlannerSection;
  setPlannerSection: (sec: PlannerSection) => void;
  settingsSection: SettingsSection;
  setSettingsSection: (sec: SettingsSection) => void;
  healthSubsection: HealthSubsection;
  setHealthSubsection: (sub: HealthSubsection) => void;
  tagsSectionFilter: TagSection;
  setTagsSectionFilter: (sec: TagSection) => void;
  openPlannerSection: (sec: PlannerSection) => void;
  openSettingsSection: (sec: SettingsSection) => void;
  openHealthSection: (sub?: HealthSubsection, via?: 'plan' | 'settings') => void;
  openPlannerTagsManager: (section?: TagSection) => void;
  openInsights: () => void;

  detailTarget: DetailTarget | null;
  detailStack: DetailTarget[];
  openDetail: (target: DetailTarget, opts?: { push?: boolean }) => void;
  popDetail: () => void;
  closeDetail: () => void;
  selectedTaskId: string | null;
  setSelectedTaskId: (id: string | null) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  quickAddDefaults: QuickAddDefaults | null;
  openQuickAddWithDefaults: (defaults: QuickAddDefaults) => void;
  openQuickAddContextual: () => void;
  quickAddSubpanel: string | null;
  setQuickAddSubpanel: (panel: string | null) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  aiModalOpen: boolean;
  setAiModalOpen: (open: boolean) => void;
  assistantScreenMode: AssistantScreenMode;
  setAssistantScreenMode: (mode: AssistantScreenMode) => void;
  assistantActiveConvId: string;
  setAssistantActiveConvId: (id: string) => void;
  assistantLaunchContext: AssistantLaunchContext | null;
  openAssistantWithContext: (opts?: AssistantLaunchContext) => void;
  clearAssistantLaunchContext: () => void;
  onboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  toast: ToastMessage | null;
  dismissToast: () => void;
  undoLast: () => void;

  // Auth & Recovery
  loginAccount: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerAccount: (email: string, password: string, displayName: string) => Promise<{ ok: boolean; error?: string }>;
  requestEmailOtp: (email: string) => Promise<{ ok: boolean; delivery?: string; devCode?: string; error?: string }>;
  verifyEmailOtpCode: (email: string, code: string, displayName?: string) => Promise<{ ok: boolean; isNewUser?: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ ok: boolean; requiresConfirmation?: boolean; error?: string }>;
  confirmGoogleCreateAccount: () => Promise<{ ok: boolean; error?: string }>;
  cancelGoogleCreateAccount: () => void;
  logoutAccount: () => Promise<void>;
  claimLegacyWorkspace: () => Promise<{ ok: boolean; importedTasks?: number; error?: string }>;
  saveCloudBackup: () => Promise<{ ok: boolean; id?: string; error?: string }>;
  resetCorruptWorkspace: () => Promise<void>;

  // Task operations
  createTask: (input: Partial<Task> & { title: string }) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  bulkUpdateTasks: (ids: string[], patch: Partial<Task>) => void;
  setTaskStatus: (id: string, status: TaskStatus) => void;
  duplicateTask: (id: string) => Task | null;
  softDeleteTask: (id: string) => void;
  restoreTask: (id: string) => void;
  archiveTask: (id: string) => void;
  moveTaskOrder: (id: string, direction: 'up' | 'down') => void;
  reorderTasksDrag: (orderedVisibleIds: string[]) => void;
  addTaskDependency: (taskId: string, blockerId: string) => boolean;
  removeTaskDependency: (taskId: string, blockerId: string) => void;
  applyDailyRollover: (decisions: Array<{ taskId: string; action: 'today' | 'tomorrow' | 'wont_do' | 'drop_date' }>) => void;
  applySmartScheduleProposals: (proposals: ScheduleProposalItem[], dateIso: string) => void;
  applyAdaptiveReschedule: (changes: AdaptiveRescheduleChange[]) => void;

  // Subtasks
  addSubtask: (taskId: string, title: string, estimatedMinutes?: number) => void;
  updateSubtask: (subtaskId: string, patch: Partial<Subtask>) => void;
  toggleSubtask: (subtaskId: string) => void;
  deleteSubtask: (subtaskId: string) => void;

  // Plans & Projects & Tags & Seasons
  createPlan: (
    input: Omit<Plan, 'id' | 'version' | 'updatedAt' | 'deletedAt' | 'status' | 'sortOrder' | 'archivedAt'> &
      Partial<Pick<Plan, 'status' | 'sortOrder' | 'archivedAt'>>
  ) => Plan;
  updatePlan: (id: string, patch: Partial<Plan>) => void;
  reorderPlans: (orderedIds: string[]) => void;
  commitMasterPlanBundle: (draft: MasterPlanDraftGoal, existingGoalId?: string | null) => Plan;
  applyParentDateChangeWithReschedule: (analysis: ParentDateChangeAnalysis) => void;
  duplicatePlan: (id: string) => void;
  deletePlan: (id: string) => void;
  createProject: (input: Partial<Project> & { title: string }) => Project | null;
  updateProject: (id: string, patch: Partial<Project>) => void;
  duplicateProject: (id: string) => void;
  deleteProject: (id: string) => void;
  restoreProject: (id: string) => void;
  createTag: (name: string, parentId: string | null, color?: string, section?: TagSection) => Tag | null;
  updateTag: (id: string, patch: Partial<Tag>) => void;
  deleteTag: (id: string) => void;
  createSeasonGoal: (seasonId: string, title: string, targetCount: number, unit: string) => void;
  updateSeasonGoal: (goalId: string, patch: Partial<SeasonGoal>) => void;
  deleteSeasonGoal: (goalId: string) => void;
  incrementSeasonGoal: (goalId: string, delta: number) => void;
  applyTemplateToDay: (templateId: string, dateIso: string) => void;
  createTemplate: (input: Omit<Template, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => Template | null;
  updateTemplate: (id: string, patch: Partial<Template>) => void;
  duplicateTemplate: (id: string) => void;
  deleteTemplate: (id: string) => void;
  captureBatchItems: (
    items: ParsedQuickCapture[],
    defaults?: { scheduledDate?: string | null; projectId?: string | null; priority?: Priority; tagIds?: string[] }
  ) => number;

  // Habits
  createHabit: (input: Partial<Habit> & { title: string }) => void;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  duplicateHabit: (id: string) => void;
  deleteHabit: (id: string) => void;
  toggleHabitForDate: (habitId: string, dateIso: string) => void;
  logHabitNumericValue: (habitId: string, dateIso: string, value: number) => void;
  toggleHabitRestDay: (habitId: string, dateIso: string) => void;

  // Recurrence
  createRecurrenceSeries: (input: Omit<RecurrenceSeries, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  skipRecurrenceOccurrence: (seriesId: string, occurrenceDate: string) => void;
  updateRecurrenceWithScope: (
    taskId: string,
    scope: 'single' | 'this_and_future' | 'series',
    patch: Partial<Pick<Task, 'title' | 'startTime' | 'endTime' | 'estimatedMinutes' | 'priority' | 'scheduledDate'>>
  ) => void;

  // Focus & Timestamp-Recoverable Active Timer & Reflections
  recordFocusSession: (session: Omit<FocusSession, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateFocusSession: (id: string, patch: Partial<FocusSession>) => void;
  deleteFocusSession: (id: string) => void;
  startFocusTimer: (opts: {
    mode: ActiveFocusTimer['mode'];
    workMinutes: number;
    breakMinutes: number;
    taskId?: string | null;
    taskTitle?: string | null;
    phase?: ActiveFocusTimer['phase'];
  }) => void;
  pauseFocusTimer: () => void;
  resumeFocusTimer: () => void;
  resetFocusTimer: () => void;
  completeFocusTimer: () => void;
  saveReflection: (input: Omit<Reflection, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  deleteReflection: (id: string) => void;

  // Classes, Medications, Health (Exercise & Cycle) & Reusable Lists
  createClass: (input: Omit<ClassSchedule, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateClass: (id: string, patch: Partial<ClassSchedule>) => void;
  duplicateClass: (id: string) => void;
  deleteClass: (id: string) => void;
  upsertClassException: (input: Omit<ClassException, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;

  createMedication: (input: Omit<Medication, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateMedication: (id: string, patch: Partial<Medication>) => void;
  duplicateMedication: (id: string) => void;
  deleteMedication: (id: string) => void;
  logMedicationDose: (medicationId: string, date: string, scheduledTime: string, status: MedicationLog['status'], note?: string) => void;

  createExerciseLog: (input: Omit<ExerciseLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateExerciseLog: (id: string, patch: Partial<ExerciseLog>) => void;
  deleteExerciseLog: (id: string) => void;

  createMenstrualCycle: (input: Omit<MenstrualCycleLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateMenstrualCycle: (id: string, patch: Partial<MenstrualCycleLog>) => void;
  deleteMenstrualCycle: (id: string) => void;
  importHealthData: (
    exercises: Array<Omit<ExerciseLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>>,
    cycles: Array<Omit<MenstrualCycleLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>>
  ) => void;
  logWater: (amountMl: number, date?: string, note?: string) => WaterLog | null;
  deleteWaterLog: (id: string) => void;

  createReusableList: (input: Omit<ReusableList, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateReusableList: (id: string, patch: Partial<ReusableList>) => void;
  deleteReusableList: (id: string) => void;
  toggleReusableListItem: (listId: string, itemId: string) => void;
  resetReusableListChecks: (listId: string) => void;
  duplicateReusableList: (listId: string) => void;
  promoteListItemToTask: (listId: string, itemId: string, scheduledDate?: string | null) => void;

  // Money, Accounts, Subscriptions & Savings Goals
  addMoneyEntry: (entry: Omit<MoneyEntry, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  addMoneyEntriesBatch: (entries: Array<Omit<MoneyEntry, 'id' | 'version' | 'updatedAt' | 'deletedAt'>>) => number;
  updateMoneyEntry: (id: string, patch: Partial<MoneyEntry>) => void;
  duplicateMoneyEntry: (id: string) => void;
  deleteMoneyEntry: (id: string) => void;
  confirmScheduledMoneyEntry: (id: string) => void;
  updateMoneySettings: (patch: Partial<MoneySettings>) => void;
  toggleMoneyPrivacy: () => void;
  toggleNoSpendDay: (dateIso: string) => void;
  addBudgetCategory: (name: string, color: string, monthlyLimit?: number) => void;
  updateBudgetCategory: (
    id: string,
    patch: { name?: string; color?: string; monthlyLimit?: number; subcategories?: string[]; rolloverBalance?: number }
  ) => void;
  deleteBudgetCategory: (id: string) => void;

  createFinancialAccount: (input: Omit<FinancialAccount, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateFinancialAccount: (id: string, patch: Partial<FinancialAccount>) => void;
  deleteFinancialAccount: (id: string) => void;

  createSubscription: (input: Omit<Subscription, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateSubscription: (id: string, patch: Partial<Subscription>) => void;
  deleteSubscription: (id: string) => void;

  createSavingsGoal: (input: Omit<SavingsGoal, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => void;
  updateSavingsGoal: (id: string, patch: Partial<SavingsGoal>) => void;
  contributeToSavingsGoal: (goalId: string, amount: number, sourceAccountId?: string | null, note?: string) => void;
  deleteSavingsGoal: (id: string) => void;

  // Calendar Sync (ICS & Google Calendar)
  importIcsEvents: (icsText: string) => { imported: number; skippedDuplicates: number };
  importGoogleCalendarEvents: (events: GoogleCalendarEventItem[]) => { imported: number; updated: number };
  exportTasksToGoogleCalendar: (calendarId: string, tasksToExport: Task[]) => Promise<{ exported: number; error?: string }>;

  // Preferences, Home Widgets, Assistant, Notifications, App Lock & Sync
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  updateQuickAddPreferences: (patch: Partial<QuickAddPreferences>) => void;
  recordQuickAddShortcutUsage: (type: QuickAddEntityType) => void;
  saveCustomTheme: (name: string) => void;
  deleteCustomTheme: (id: string) => void;
  restoreDefaultAppearance: () => void;
  toggleFavoriteModule: (moduleId: string) => void;
  updateMoreModules: (modules: MoreModuleConfig[]) => void;
  updateViewPreferences: (patch: Partial<ViewPreferences>) => void;
  updateDashboardModules: (modules: DashboardModuleConfig[]) => void;
  resetDashboardModulesDefault: () => void;
  toggleDashboardModuleCollapsed: (moduleId: string) => void;
  updatePlannerModules: (modules: PlannerModuleConfig[]) => void;
  resetPlannerModulesDefault: () => void;
  updateHealthSettings: (patch: Partial<HealthSettings>) => void;
  updateAssistantDataAccess: (patch: Partial<AssistantDataAccess>) => void;
  updateAssistantSettings: (patch: Partial<AssistantSettings>) => void;
  updateAssistantMemory: (patch: Partial<AssistantMemory>) => void;
  upsertAssistantMemoryNote: (note: { id?: string; label: string; content: string; enabled?: boolean }) => void;
  deleteAssistantMemoryNote: (id: string) => void;
  createAssistantConversation: (title?: string) => string;
  renameAssistantConversation: (id: string, title: string) => void;
  deleteAssistantConversation: (id: string) => void;
  addAssistantMessage: (
    conversationId: string,
    message: Omit<AssistantMessage, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
  ) => string;
  updateAssistantMessage: (
    conversationId: string,
    messageId: string,
    patch: Partial<AssistantMessage>
  ) => void;
  applyAdjustedDayPlan: (
    blocks: AssistantAdjustedBlock[],
    dateIso: string,
    opts?: { draftId?: string; conversationId?: string; messageId?: string }
  ) => void;
  markNotificationsRead: (ids: string[]) => void;
  setAppLockPin: (pin: string | null) => Promise<void>;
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
    if (ch.entity === 'activeFocusTimer') {
      next = { ...next, activeFocusTimer: ch.payload as unknown as ActiveFocusTimer };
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
  if (snapshot.singletons?.activeFocusTimer) {
    next.activeFocusTimer = snapshot.singletons.activeFocusTimer as ActiveFocusTimer;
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
  if (store.activeFocusTimer) {
    muts.push(makeMut('activeFocusTimer', 'singleton', 'upsert', store.activeFocusTimer as unknown as Record<string, unknown>, 0, nowIso));
  }
  return muts;
}

export function DaylineProvider({ children }: { children: React.ReactNode }) {
  const [store, setStore] = useState<DaylineStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [legacyClaimAvailable, setLegacyClaimAvailable] = useState(false);
  const [quarantinedRecovery, setQuarantinedRecovery] = useState<QuarantinedRecoveryState | null>(null);
  const [googlePendingCreate, setGooglePendingCreate] = useState<GooglePendingCreateState | null>(null);

  const [activeTab, setActiveTabState] = useState<NavTab>('today');
  const [plannerSection, setPlannerSectionState] = useState<PlannerSection>('overview');
  const [settingsSection, setSettingsSectionState] = useState<SettingsSection>('launcher');
  const [healthSubsection, setHealthSubsection] = useState<HealthSubsection>('overview');
  const [tagsSectionFilter, setTagsSectionFilter] = useState<TagSection>('all');
  const [detailStack, setDetailStack] = useState<DetailTarget[]>([]);
  const [isSavingPulse, setIsSavingPulse] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [quickAddOpen, setQuickAddOpenState] = useState(false);
  const [quickAddDefaults, setQuickAddDefaults] = useState<QuickAddDefaults | null>(null);
  const [quickAddSubpanel, setQuickAddSubpanelState] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiModalOpen, setAiModalOpenState] = useState(false);
  const [assistantScreenMode, setAssistantScreenModeState] = useState<AssistantScreenMode>('home');
  const [assistantActiveConvId, setAssistantActiveConvId] = useState<string>('');
  const [assistantLaunchContext, setAssistantLaunchContext] = useState<AssistantLaunchContext | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const isHandlingPopStateRef = useRef(false);
  const lastHistoryKeyRef = useRef<string>('');

  const detailTarget = detailStack.length > 0 ? detailStack[detailStack.length - 1] : null;
  const selectedTaskId = detailTarget?.kind === 'task' ? detailTarget.id : null;

  // Browser History API navigation stack for Android/Desktop Back button support
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const snap = {
      activeTab,
      plannerSection,
      settingsSection,
      assistantScreenMode: activeTab === 'assistant' ? assistantScreenMode : 'home',
      overlay: searchOpen
        ? 'search'
        : quickAddOpen
          ? 'quickAdd'
          : aiModalOpen
            ? 'ai'
            : onboardingOpen
              ? 'onboarding'
              : notificationsOpen
                ? 'notifications'
                : detailStack.length > 0
                  ? 'detail'
                  : null,
      quickAddSubpanel: quickAddOpen ? quickAddSubpanel : null,
      detailDepth: detailStack.length,
    };
    const key = JSON.stringify(snap);
    if (!lastHistoryKeyRef.current) {
      lastHistoryKeyRef.current = key;
      window.history.replaceState({ dlNav: snap }, '');
      return;
    }
    if (isHandlingPopStateRef.current) {
      isHandlingPopStateRef.current = false;
      lastHistoryKeyRef.current = key;
      return;
    }
    if (key !== lastHistoryKeyRef.current) {
      lastHistoryKeyRef.current = key;
      window.history.pushState({ dlNav: snap }, '');
    }
  }, [
    activeTab,
    plannerSection,
    settingsSection,
    assistantScreenMode,
    searchOpen,
    quickAddOpen,
    quickAddSubpanel,
    aiModalOpen,
    onboardingOpen,
    notificationsOpen,
    detailStack.length,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = (ev: PopStateEvent) => {
      const nav = ev.state?.dlNav as
        | {
            activeTab?: NavTab;
            plannerSection?: PlannerSection;
            settingsSection?: SettingsSection;
            assistantScreenMode?: AssistantScreenMode;
            overlay?: string | null;
            quickAddSubpanel?: string | null;
          }
        | undefined;
      isHandlingPopStateRef.current = true;
      if (!nav) {
        setSearchOpen(false);
        setQuickAddOpenState(false);
        setQuickAddSubpanelState(null);
        setAiModalOpenState(false);
        setOnboardingOpen(false);
        setNotificationsOpen(false);
        setDetailStack([]);
        setAssistantScreenModeState('home');
        setActiveTabState('today');
        return;
      }
      setSearchOpen(nav.overlay === 'search');
      setQuickAddOpenState(nav.overlay === 'quickAdd');
      setQuickAddSubpanelState(nav.overlay === 'quickAdd' ? nav.quickAddSubpanel ?? null : null);
      setAiModalOpenState(nav.overlay === 'ai');
      setOnboardingOpen(nav.overlay === 'onboarding');
      setNotificationsOpen(nav.overlay === 'notifications');
      if (nav.overlay !== 'detail') {
        setDetailStack([]);
      }
      if (nav.activeTab) setActiveTabState(nav.activeTab);
      if (nav.plannerSection) setPlannerSectionState(nav.plannerSection);
      if (nav.settingsSection) setSettingsSectionState(nav.settingsSection);
      if (nav.assistantScreenMode) setAssistantScreenModeState(nav.assistantScreenMode);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setActiveTab = useCallback((tab: NavTab) => {
    setNotificationsOpen(false);
    setActiveTabState(tab);
  }, []);

  const setAssistantScreenMode = useCallback((mode: AssistantScreenMode) => {
    setAssistantScreenModeState(mode);
  }, []);

  const setAiModalOpen = useCallback((open: boolean) => {
    if (open) {
      setNotificationsOpen(false);
      setActiveTabState('assistant');
      setAiModalOpenState(false);
    } else {
      setAiModalOpenState(false);
    }
  }, []);

  const openAssistantWithContext = useCallback((opts?: AssistantLaunchContext) => {
    setNotificationsOpen(false);
    setDetailStack([]);
    setSearchOpen(false);
    setQuickAddOpenState(false);
    if (opts) {
      setAssistantLaunchContext(opts);
      setAssistantScreenModeState(opts.autoRun ? 'conversation' : 'home');
    } else {
      setAssistantScreenModeState('home');
    }
    setActiveTabState('assistant');
  }, []);

  const clearAssistantLaunchContext = useCallback(() => {
    setAssistantLaunchContext(null);
  }, []);

  const openDetail = useCallback((target: DetailTarget, opts?: { push?: boolean }) => {
    setNotificationsOpen(false);
    setDetailStack((prev) => {
      const top = prev[prev.length - 1];
      if (top && top.kind === target.kind && top.id === target.id) return prev;
      if (opts?.push && prev.length > 0) return [...prev, target];
      return [target];
    });
  }, []);

  const popDetail = useCallback(() => {
    setDetailStack((prev) => prev.slice(0, -1));
  }, []);

  const closeDetail = useCallback(() => {
    setDetailStack([]);
  }, []);

  const setSelectedTaskId = useCallback((id: string | null) => {
    if (id === null) {
      setDetailStack([]);
    } else {
      setDetailStack([{ kind: 'task', id }]);
    }
  }, []);

  const setPlannerSection = useCallback((sec: PlannerSection | 'goals' | 'coach') => {
    if (sec === 'coach') {
      setActiveTabState('assistant');
      return;
    }
    if (sec === 'goals') {
      setPlannerSectionState('master_planner');
      return;
    }
    setPlannerSectionState(sec === 'budget' ? 'finance' : sec);
  }, []);

  const setSettingsSection = useCallback((sec: SettingsSection) => {
    setSettingsSectionState(sec === 'medicine' ? 'health' : sec);
  }, []);

  const namespace = authUser ? `user-${authUser.id}` : 'guest';
  const namespaceRef = useRef(namespace);
  namespaceRef.current = namespace;

  const hlcRef = useRef<HlcState>(createHlcState(getOrCreateDeviceId()));
  const undoStackRef = useRef<DaylineStore[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const setQuickAddSubpanel = useCallback((panel: string | null) => {
    setQuickAddSubpanelState(panel);
  }, []);

  const setQuickAddOpen = useCallback((open: boolean) => {
    if (!open) {
      setQuickAddDefaults(null);
      setQuickAddSubpanelState(null);
    }
    setQuickAddOpenState(open);
  }, []);

  const openQuickAddWithDefaults = useCallback((defaults: QuickAddDefaults) => {
    setQuickAddDefaults(defaults);
    setQuickAddSubpanelState(defaults.subpanel ?? null);
    setQuickAddOpenState(true);
  }, []);

  const openQuickAddContextual = useCallback(() => {
    const qa = store?.preferences.quickAddPreferences ?? DEFAULT_QUICK_ADD_PREFERENCES;
    const today = todayIso();
    const prefDate =
      qa.defaultTaskDate === 'tomorrow'
        ? addDaysIso(today, 1)
        : qa.defaultTaskDate === 'none'
          ? null
          : today;

    let nextDefaults: QuickAddDefaults = {
      defaultType: qa.defaultType,
      scheduledDate: prefDate,
      priority: qa.defaultPriority,
      projectId: qa.defaultProjectId ?? null,
    };

    if (qa.contextAwareDefaults) {
      if (activeTab === 'plan') {
        if (plannerSection === 'finance' || plannerSection === 'budget') {
          nextDefaults = { ...nextDefaults, defaultType: 'expense' };
        } else if (plannerSection === 'habits') {
          nextDefaults = { ...nextDefaults, defaultType: 'habit' };
        } else if (plannerSection === 'focus') {
          nextDefaults = { ...nextDefaults, defaultType: 'focus' };
        } else if (plannerSection === 'projects') {
          nextDefaults = { ...nextDefaults, defaultType: 'project' };
        } else if (plannerSection === 'lists') {
          nextDefaults = { ...nextDefaults, defaultType: 'list' };
        } else if (plannerSection === 'templates') {
          nextDefaults = { ...nextDefaults, subpanel: 'templates' };
        } else if (plannerSection === 'inbox') {
          nextDefaults = { ...nextDefaults, defaultType: 'task', scheduledDate: null, bucket: 'inbox' };
        } else if (plannerSection === 'health') {
          const mapHealthType: Record<HealthSubsection, QuickAddEntityType> = {
            overview: 'water',
            medicine: 'medication',
            cycle: 'cycle',
            exercise: 'exercise',
            import: 'exercise',
          };
          nextDefaults = { ...nextDefaults, defaultType: mapHealthType[healthSubsection] ?? 'water' };
        }
      }
    }

    openQuickAddWithDefaults(nextDefaults);
  }, [store?.preferences.quickAddPreferences, activeTab, plannerSection, healthSubsection, openQuickAddWithDefaults]);

  const openPlannerSection = useCallback((sec: PlannerSection) => {
    setPlannerSection(sec);
    setActiveTab('plan');
  }, [setPlannerSection]);

  const openSettingsSection = useCallback((sec: SettingsSection) => {
    setSettingsSection(sec);
    setActiveTab('settings');
  }, [setSettingsSection]);

  const openHealthSection = useCallback((sub: HealthSubsection = 'overview', via: 'plan' | 'settings' = 'plan') => {
    setHealthSubsection(sub);
    if (via === 'settings') {
      setSettingsSection('health');
      setActiveTab('settings');
    } else {
      setPlannerSection('health');
      setActiveTab('plan');
    }
  }, [setPlannerSection, setSettingsSection]);

  const openPlannerTagsManager = useCallback((section: TagSection = 'all') => {
    setTagsSectionFilter(section);
    setSettingsSection('tags');
    setActiveTab('settings');
  }, [setSettingsSection]);

  const openInsights = useCallback(() => {
    setSettingsSection('analytics');
    setActiveTab('settings');
  }, [setSettingsSection]);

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

  // Initial Boot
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

  // PWA Web Share Target prefill support
  useEffect(() => {
    if (loading || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sTitle = params.get('share_title')?.trim() ?? '';
    const sText = params.get('share_text')?.trim() ?? '';
    const sUrl = params.get('share_url')?.trim() ?? '';
    if (sTitle || sText || sUrl) {
      const combined = [sTitle, sText, sUrl].filter(Boolean).join(' ').trim();
      if (combined) {
        openQuickAddWithDefaults({ title: combined });
      }
      params.delete('share_title');
      params.delete('share_text');
      params.delete('share_url');
      const cleaned = params.toString();
      const nextUrl = `${window.location.pathname}${cleaned ? `?${cleaned}` : ''}${window.location.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [loading, openQuickAddWithDefaults]);

  // PWA Web Share Target prefill support
  useEffect(() => {
    if (loading || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sTitle = params.get('share_title')?.trim() ?? '';
    const sText = params.get('share_text')?.trim() ?? '';
    const sUrl = params.get('share_url')?.trim() ?? '';
    if (sTitle || sText || sUrl) {
      const combined = [sTitle, sText, sUrl].filter(Boolean).join(' ').trim();
      if (combined) {
        openQuickAddWithDefaults({ title: combined });
      }
      params.delete('share_title');
      params.delete('share_text');
      params.delete('share_url');
      const cleaned = params.toString();
      const nextUrl = `${window.location.pathname}${cleaned ? `?${cleaned}` : ''}${window.location.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [loading, openQuickAddWithDefaults]);

  const mutateStore = useCallback(
    (
      updater: (prev: DaylineStore, nowIso: string) => { next: DaylineStore; mutations?: OutboxMutation[]; toastText?: string; undoable?: boolean }
    ) => {
      setIsSavingPulse(true);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => setIsSavingPulse(false), 450);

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

  const saveStatus: SaveStatus = useMemo(() => {
    if (!isOnline) return 'offline';
    if (isSavingPulse) return 'saving';
    if (store?.outbox.some((m) => m.status === 'failed')) return 'error';
    if (authUser && store?.outbox.some((m) => m.status === 'local' || m.status === 'pending')) return 'pending';
    return 'saved';
  }, [isOnline, isSavingPulse, store?.outbox, authUser]);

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
      // ignore
    }
    return () => {
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  }, [authUser?.id]);

  const hydrateAuthenticatedSession = useCallback(
    async (user: AuthUserInfo, token: string | null, pushGuestIfNew = false) => {
      const userNs = `user-${user.id}`;
      const nowIso = new Date().toISOString();
      setAuthUser(user);
      setAuthToken(token);

      if (pushGuestIfNew && store) {
        const baseStore: DaylineStore = { ...store, seq: 0, outbox: [], conflicts: [] };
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
        return;
      }

      const localRes = await loadLocalStore(userNs, false);
      if (localRes.status === 'corrupt') {
        setQuarantinedRecovery({ rawBackupJson: localRes.rawBackupJson, error: localRes.error });
        return;
      }

      const snap = await fetchSnapshotFromServer(token);
      if (snap.ok && (snap.seq ?? 0) > 0) {
        const merged = applySnapshotToStore(localRes.store, snap, new Date().toISOString());
        await saveLocalStore(merged, userNs);
        setStore(merged);
      } else if (store && localRes.store.tasks.length === 0) {
        // First time this user signs in on a fresh server state: preserve local workspace
        const baseStore: DaylineStore = { ...store, seq: 0, outbox: [], conflicts: [] };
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
      } else {
        setStore(localRes.store);
      }
    },
    [store, makeMutation]
  );

  // Auth Account Lifecycle Handlers
  const registerAccount = useCallback(
    async (email: string, password: string, displayName: string): Promise<{ ok: boolean; error?: string }> => {
      const deviceId = store?.deviceId ?? getOrCreateDeviceId();
      const res = await registerWithPassword(email, password, displayName, deviceId);
      if (!res.ok || !res.user) {
        return { ok: false, error: res.error };
      }
      await hydrateAuthenticatedSession(res.user, res.token ?? null, true);
      return { ok: true };
    },
    [store?.deviceId, hydrateAuthenticatedSession]
  );

  const loginAccount = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const deviceId = store?.deviceId ?? getOrCreateDeviceId();
      const res = await loginWithPassword(email, password, deviceId);
      if (!res.ok || !res.user) {
        return { ok: false, error: res.error };
      }
      await hydrateAuthenticatedSession(res.user, res.token ?? null, false);
      return { ok: true };
    },
    [store?.deviceId, hydrateAuthenticatedSession]
  );

  const requestEmailOtp = useCallback(async (email: string) => {
    return startEmailOtp(email);
  }, []);

  const verifyEmailOtpCode = useCallback(
    async (email: string, code: string, displayName?: string) => {
      const deviceId = store?.deviceId ?? getOrCreateDeviceId();
      const res = await verifyEmailOtp(email, code, deviceId, displayName);
      if (!res.ok || !res.user) {
        return { ok: false, error: res.error };
      }
      await hydrateAuthenticatedSession(res.user, res.token ?? null, Boolean(res.isNewUser));
      return { ok: true, isNewUser: res.isNewUser };
    },
    [store?.deviceId, hydrateAuthenticatedSession]
  );

  const signInWithGoogle = useCallback(async (): Promise<{ ok: boolean; requiresConfirmation?: boolean; error?: string }> => {
    try {
      const deviceId = store?.deviceId ?? getOrCreateDeviceId();
      const popupRes = await signInWithGooglePopup(false);
      const serverRes = await signInWithGoogleServer(popupRes.accessToken, deviceId, false);
      if (!serverRes.ok) {
        return { ok: false, error: serverRes.error };
      }
      if (serverRes.requiresConfirmation && serverRes.pendingProfile) {
        setGooglePendingCreate({
          accessToken: popupRes.accessToken,
          email: serverRes.pendingProfile.email,
          displayName: serverRes.pendingProfile.displayName,
          avatarUrl: serverRes.pendingProfile.avatarUrl,
        });
        return { ok: true, requiresConfirmation: true };
      }
      if (!serverRes.user) {
        return { ok: false, error: 'Authentication failed' };
      }
      await hydrateAuthenticatedSession(serverRes.user, serverRes.token ?? null, false);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Google Sign-In failed' };
    }
  }, [store?.deviceId, hydrateAuthenticatedSession]);

  const confirmGoogleCreateAccount = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!googlePendingCreate) return { ok: false, error: 'No pending Google sign-in.' };
    const deviceId = store?.deviceId ?? getOrCreateDeviceId();
    const res = await signInWithGoogleServer(googlePendingCreate.accessToken, deviceId, true);
    if (!res.ok || !res.user) {
      return { ok: false, error: res.error };
    }
    setGooglePendingCreate(null);
    await hydrateAuthenticatedSession(res.user, res.token ?? null, true);
    return { ok: true };
  }, [googlePendingCreate, store?.deviceId, hydrateAuthenticatedSession]);

  const cancelGoogleCreateAccount = useCallback(() => {
    setGooglePendingCreate(null);
    void signOutFirebaseGoogle();
  }, []);

  const logoutAccount = useCallback(async () => {
    const prevNs = authUser ? `user-${authUser.id}` : 'guest';
    await logoutFromServer(authToken);
    await signOutFirebaseGoogle();
    if (authUser) {
      await clearUserLocalNamespace(prevNs);
    }
    setAuthUser(null);
    setAuthToken(null);
    setGooglePendingCreate(null);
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

  // ---------- Task Mutations ----------

  const createTask = useCallback(
    (input: Partial<Task> & { title: string }): Task => {
      const nowIso = new Date().toISOString();
      const maxOrder = (store?.tasks ?? []).reduce((m, t) => Math.max(m, t.sortOrder), 0);
      const scheduled = input.scheduledDate !== undefined ? input.scheduledDate : todayIso();
      const task: Task = {
        id: input.id ?? `task-${crypto.randomUUID()}`,
        title: input.title.trim(),
        scheduledDate: scheduled,
        deadline: input.deadline ?? null,
        planId: input.planId ?? null,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        estimatedMinutes: input.estimatedMinutes ?? 30,
        actualMinutes: input.actualMinutes ?? 0,
        priority: input.priority ?? 'medium',
        isImportant: input.isImportant ?? false,
        isUrgent: input.isUrgent ?? false,
        isMainThree: input.isMainThree ?? false,
        projectId: input.projectId ?? null,
        notes: input.notes ?? '',
        status: input.status ?? 'pending',
        kind: input.kind ?? 'task',
        bucket: input.bucket ?? (scheduled === null ? 'inbox' : 'active'),
        isHardDeadline: input.isHardDeadline ?? false,
        blockedByIds: input.blockedByIds ?? [],
        links: input.links ?? [],
        attachments: input.attachments ?? [],
        postponeCount: input.postponeCount ?? 0,
        scheduleHistory: input.scheduleHistory ?? [],
        calendarEventId: input.calendarEventId ?? null,
        seriesId: input.seriesId ?? null,
        occurrenceDate: input.occurrenceDate ?? null,
        reminderTime: input.reminderTime ?? null,
        reminders: input.reminders,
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

  const bulkUpdateTasks = useCallback(
    (ids: string[], patch: Partial<Task>) => {
      if (ids.length === 0) return;
      const targetSet = new Set(ids);
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          if (!targetSet.has(t.id)) return t;
          const u = { ...t, ...patch, version: t.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
          return u;
        });
        return {
          next: { ...prev, tasks },
          mutations: muts,
          undoable: true,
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

  const reorderTasksDrag = useCallback(
    (orderedVisibleIds: string[]) => {
      if (orderedVisibleIds.length < 2) return;
      mutateStore((prev, nowIso) => {
        const updates = computeReorderedSortOrders(orderedVisibleIds, prev.tasks);
        const orderById = new Map(updates.map((u) => [u.id, u.sortOrder]));
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          const nextOrder = orderById.get(t.id);
          if (nextOrder === undefined || nextOrder === t.sortOrder) return t;
          const u = { ...t, sortOrder: nextOrder, version: t.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
          return u;
        });
        if (muts.length === 0) return { next: prev };
        return { next: { ...prev, tasks }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const addTaskDependency = useCallback(
    (taskId: string, blockerId: string): boolean => {
      if (!store) return false;
      if (wouldCreateDependencyCycle(taskId, blockerId, store.tasks)) {
        const tr = getTranslations(store.preferences.language).context;
        showToast(tr.dependencyCycleError);
        return false;
      }
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const existing = t.blockedByIds ?? [];
          if (existing.includes(blockerId)) return t;
          const u = { ...t, blockedByIds: [...existing, blockerId], version: t.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
          return u;
        });
        return { next: { ...prev, tasks }, mutations: muts };
      });
      return true;
    },
    [store, mutateStore, makeMutation, showToast]
  );

  const removeTaskDependency = useCallback(
    (taskId: string, blockerId: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const u = {
            ...t,
            blockedByIds: (t.blockedByIds ?? []).filter((id) => id !== blockerId),
            version: t.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
          return u;
        });
        return { next: { ...prev, tasks }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const applyDailyRollover = useCallback(
    (decisions: Array<{ taskId: string; action: 'today' | 'tomorrow' | 'wont_do' | 'drop_date' }>) => {
      const today = todayIso();
      const tomorrow = addDaysIso(today, 1);
      const map = new Map(decisions.map((d) => [d.taskId, d.action]));
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          const action = map.get(t.id);
          if (!action) return t;
          let nextTask = t;
          if (action === 'today') {
            nextTask = {
              ...t,
              scheduledDate: today,
              postponeCount: (t.postponeCount ?? 0) + 1,
              scheduleHistory: [
                ...(t.scheduleHistory ?? []),
                { at: nowIso, fromDate: t.scheduledDate, toDate: today, reason: 'rollover_today' },
              ],
              version: t.version + 1,
              updatedAt: nowIso,
            };
          } else if (action === 'tomorrow') {
            nextTask = {
              ...t,
              scheduledDate: tomorrow,
              postponeCount: (t.postponeCount ?? 0) + 1,
              scheduleHistory: [
                ...(t.scheduleHistory ?? []),
                { at: nowIso, fromDate: t.scheduledDate, toDate: tomorrow, reason: 'rollover_tomorrow' },
              ],
              version: t.version + 1,
              updatedAt: nowIso,
            };
          } else if (action === 'drop_date') {
            nextTask = {
              ...t,
              scheduledDate: null,
              bucket: 'inbox',
              startTime: null,
              endTime: null,
              postponeCount: (t.postponeCount ?? 0) + 1,
              scheduleHistory: [
                ...(t.scheduleHistory ?? []),
                { at: nowIso, fromDate: t.scheduledDate, toDate: null, reason: 'rollover_inbox' },
              ],
              version: t.version + 1,
              updatedAt: nowIso,
            };
          } else if (action === 'wont_do') {
            nextTask = {
              ...t,
              status: 'wont_do',
              version: t.version + 1,
              updatedAt: nowIso,
            };
          }
          if (nextTask !== t) {
            muts.push(makeMutation(prev.deviceId, 'tasks', nextTask.id, 'upsert', nextTask, t.version, nowIso));
          }
          return nextTask;
        });

        const nextPrefs: UserPreferences = { ...prev.preferences, lastRolloverCheckedDate: today };
        muts.push(makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso));

        return {
          next: { ...prev, tasks, preferences: nextPrefs },
          mutations: muts,
          toastText: getTranslations(prev.preferences.language).context.rolloverApplied,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const applySmartScheduleProposals = useCallback(
    (proposals: ScheduleProposalItem[], dateIso: string) => {
      if (proposals.length === 0) return;
      const byTask = new Map(proposals.map((p) => [p.taskId, p]));
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          const prop = byTask.get(t.id);
          if (!prop || t.protected || t.kind === 'appointment' || t.isHardDeadline || t.status !== 'pending') {
            return t;
          }
          const updated: Task = {
            ...t,
            scheduledDate: dateIso,
            startTime: prop.proposedStartTime,
            endTime: prop.proposedEndTime,
            version: t.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'tasks', updated.id, 'upsert', updated, t.version, nowIso));
          return updated;
        });
        return {
          next: { ...prev, tasks },
          mutations: muts,
          toastText: getTranslations(prev.preferences.language).context.smartScheduleApplied(muts.length),
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const applyAdaptiveReschedule = useCallback(
    (changes: AdaptiveRescheduleChange[]) => {
      if (changes.length === 0) return;
      const byTask = new Map(changes.map((c) => [c.taskId, c]));
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const tasks = prev.tasks.map((t) => {
          const ch = byTask.get(t.id);
          if (!ch || t.protected || t.kind === 'appointment' || t.isHardDeadline || t.status !== 'pending') {
            return t;
          }
          const updated: Task = {
            ...t,
            scheduledDate: ch.toDate !== undefined ? ch.toDate : t.scheduledDate,
            startTime: ch.proposedStartTime !== undefined ? ch.proposedStartTime : t.startTime,
            endTime: ch.proposedEndTime !== undefined ? ch.proposedEndTime : t.endTime,
            postponeCount: ch.action === 'move_tomorrow' ? (t.postponeCount ?? 0) + 1 : t.postponeCount,
            scheduleHistory: [
              ...(t.scheduleHistory ?? []),
              { at: nowIso, fromDate: t.scheduledDate, toDate: ch.toDate ?? t.scheduledDate, reason: `adaptive_${ch.action}` },
            ],
            version: t.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'tasks', updated.id, 'upsert', updated, t.version, nowIso));
          return updated;
        });
        return {
          next: { ...prev, tasks },
          mutations: muts,
          toastText:
            prev.preferences.language === 'fa'
              ? `${muts.length} تغییر برنامه با موفقیت اعمال شد`
              : `Applied ${muts.length} adaptive schedule adjustment${muts.length === 1 ? '' : 's'}`,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  // ---------- Subtasks ----------

  const addSubtask = useCallback(
    (taskId: string, title: string, estimatedMinutes = 15) => {
      if (!title.trim()) return;
      mutateStore((prev, nowIso) => {
        const sub: Subtask = {
          id: `sub-${crypto.randomUUID()}`,
          taskId,
          title: title.trim(),
          done: false,
          estimatedMinutes,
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

  const updateSubtask = useCallback(
    (subtaskId: string, patch: Partial<Subtask>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const subtasks = prev.subtasks.map((s) => {
          if (s.id !== subtaskId) return s;
          const u = { ...s, ...patch, version: s.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'subtasks', u.id, 'upsert', u, s.version, nowIso));
          return u;
        });
        return { next: { ...prev, subtasks }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const toggleSubtask = useCallback(
    (subtaskId: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        let targetTaskId: string | null = null;
        const subtasks = prev.subtasks.map((s) => {
          if (s.id !== subtaskId) return s;
          targetTaskId = s.taskId;
          const u = { ...s, done: !s.done, version: s.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'subtasks', u.id, 'upsert', u, s.version, nowIso));
          return u;
        });

        let tasks = prev.tasks;
        let toastText: string | undefined;
        let undoable = false;
        if (targetTaskId) {
          const siblingSubs = subtasks.filter((s) => s.taskId === targetTaskId && !s.deletedAt);
          const ownerTask = prev.tasks.find((t) => t.id === targetTaskId && !t.deletedAt);
          if (ownerTask && siblingSubs.length > 0) {
            const allDone = siblingSubs.every((s) => s.done);
            if (allDone && ownerTask.status === 'pending') {
              tasks = prev.tasks.map((t) => {
                if (t.id !== ownerTask.id) return t;
                const u: Task = { ...t, status: 'done', version: t.version + 1, updatedAt: nowIso };
                muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
                return u;
              });
              toastText =
                prev.preferences.language === 'fa'
                  ? `همه زیرتسک‌های «${ownerTask.title}» انجام شد · تسک تکمیل شد`
                  : `All subtasks done · "${ownerTask.title}" completed`;
              undoable = true;
            } else if (!allDone && ownerTask.status === 'done') {
              tasks = prev.tasks.map((t) => {
                if (t.id !== ownerTask.id) return t;
                const u: Task = { ...t, status: 'pending', version: t.version + 1, updatedAt: nowIso };
                muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
                return u;
              });
            }
          }
        }
        return { next: { ...prev, subtasks, tasks }, mutations: muts, toastText, undoable };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteSubtask = useCallback(
    (subtaskId: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        let targetTaskId: string | null = null;
        const subtasks = prev.subtasks.map((s) => {
          if (s.id !== subtaskId) return s;
          targetTaskId = s.taskId;
          const u = { ...s, deletedAt: nowIso, version: s.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'subtasks', u.id, 'delete', u, s.version, nowIso));
          return u;
        });

        let tasks = prev.tasks;
        if (targetTaskId) {
          const siblingSubs = subtasks.filter((s) => s.taskId === targetTaskId && !s.deletedAt);
          const ownerTask = prev.tasks.find((t) => t.id === targetTaskId && !t.deletedAt);
          if (ownerTask && siblingSubs.length > 0 && siblingSubs.every((s) => s.done) && ownerTask.status === 'pending') {
            tasks = prev.tasks.map((t) => {
              if (t.id !== ownerTask.id) return t;
              const u: Task = { ...t, status: 'done', version: t.version + 1, updatedAt: nowIso };
              muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
              return u;
            });
          }
        }

        return { next: { ...prev, subtasks, tasks }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  // ---------- Plans, Projects, Tags, Seasons ----------

  const createPlan = useCallback(
    (
      input: Omit<Plan, 'id' | 'version' | 'updatedAt' | 'deletedAt' | 'status' | 'sortOrder' | 'archivedAt'> &
        Partial<Pick<Plan, 'status' | 'sortOrder' | 'archivedAt'>>
    ): Plan => {
      const nowIso = new Date().toISOString();
      const plan: Plan = {
        ...input,
        status: input.status ?? 'active',
        sortOrder: typeof input.sortOrder === 'number' ? input.sortOrder : Date.now() % 1_000_000,
        archivedAt: input.archivedAt ?? null,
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

  const reorderPlans = useCallback(
    (orderedIds: string[]) => {
      if (orderedIds.length === 0) return;
      mutateStore((prev, nowIso) => {
        const orderMap = new Map<string, number>();
        orderedIds.forEach((pid, idx) => orderMap.set(pid, (idx + 1) * 1000));
        const muts: OutboxMutation[] = [];
        const plans = prev.plans.map((p) => {
          const nextOrder = orderMap.get(p.id);
          if (nextOrder === undefined || nextOrder === p.sortOrder) return p;
          const u = { ...p, sortOrder: nextOrder, version: p.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'plans', u.id, 'upsert', u, p.version, nowIso));
          return u;
        });
        return muts.length > 0 ? { next: { ...prev, plans }, mutations: muts } : { next: prev, mutations: [] };
      });
    },
    [mutateStore, makeMutation]
  );

  const commitMasterPlanBundle = useCallback(
    (draft: MasterPlanDraftGoal, existingGoalId?: string | null): Plan => {
      const nowIso = new Date().toISOString();
      const targetGoalId = existingGoalId || draft.existingGoalId || `plan-${crypto.randomUUID()}`;
      let savedGoal: Plan = {
        id: targetGoalId,
        level: 'yearly',
        parentId: null,
        title: draft.title.trim(),
        description: draft.description.trim(),
        goalIds: [],
        startDate: draft.startDate,
        endDate: draft.endDate >= draft.startDate ? draft.endDate : draft.startDate,
        deadline: draft.deadline ?? draft.endDate,
        calendarSystem: 'gregorian',
        status: 'active',
        sortOrder: 1000,
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      };

      mutateStore((prev) => {
        const calSys = prev.preferences.primaryCalendar;
        const muts: OutboxMutation[] = [];
        const nextPlans = [...prev.plans];
        const nextTasks = [...prev.tasks];
        const existingPlanIdx = nextPlans.findIndex((p) => p.id === targetGoalId && !p.deletedAt);

        if (existingPlanIdx >= 0) {
          const prevGoal = nextPlans[existingPlanIdx];
          savedGoal = {
            ...prevGoal,
            title: draft.title.trim(),
            description: draft.description.trim(),
            startDate: draft.startDate,
            endDate: draft.endDate >= draft.startDate ? draft.endDate : draft.startDate,
            deadline: draft.deadline ?? prevGoal.deadline ?? draft.endDate,
            version: prevGoal.version + 1,
            updatedAt: nowIso,
          };
          nextPlans[existingPlanIdx] = savedGoal;
          muts.push(makeMutation(prev.deviceId, 'plans', savedGoal.id, 'upsert', savedGoal, prevGoal.version, nowIso));
        } else {
          const maxGoalOrder = nextPlans
            .filter((p) => !p.deletedAt && p.level === 'yearly')
            .reduce((m, p) => Math.max(m, p.sortOrder ?? 0), 0);
          savedGoal = { ...savedGoal, calendarSystem: calSys, sortOrder: maxGoalOrder + 1000 };
          nextPlans.push(savedGoal);
          muts.push(makeMutation(prev.deviceId, 'plans', savedGoal.id, 'upsert', savedGoal, 0, nowIso));
        }

        const createOrUpdateTask = (
          tk: MasterPlanDraftGoal['directTasks'][number],
          parentPlanId: string,
          orderIdx: number
        ) => {
          if (!tk.accepted || !tk.title.trim()) return;
          if (tk.existingTaskId) {
            const tIdx = nextTasks.findIndex((x) => x.id === tk.existingTaskId && !x.deletedAt);
            if (tIdx >= 0) {
              const cur = nextTasks[tIdx];
              const upd: Task = {
                ...cur,
                title: tk.title.trim(),
                notes: tk.description ?? cur.notes,
                scheduledDate: tk.scheduledDate,
                deadline: tk.dueDate,
                estimatedMinutes: tk.estimatedMinutes,
                priority: tk.priority,
                planId: parentPlanId,
                version: cur.version + 1,
                updatedAt: nowIso,
              };
              nextTasks[tIdx] = upd;
              muts.push(makeMutation(prev.deviceId, 'tasks', upd.id, 'upsert', upd, cur.version, nowIso));
              return;
            }
          }
          const created: Task = {
            id: `task-${crypto.randomUUID()}`,
            title: tk.title.trim(),
            scheduledDate: tk.scheduledDate,
            deadline: tk.dueDate,
            planId: parentPlanId,
            startTime: null,
            endTime: null,
            estimatedMinutes: tk.estimatedMinutes || 30,
            actualMinutes: 0,
            priority: tk.priority ?? 'medium',
            isImportant: tk.priority === 'high' || tk.priority === 'urgent',
            isUrgent: tk.priority === 'urgent',
            isMainThree: false,
            projectId: null,
            notes: tk.description ?? '',
            status: 'pending',
            kind: 'task',
            bucket: 'active',
            isHardDeadline: false,
            blockedByIds: [],
            links: [],
            attachments: [],
            postponeCount: 0,
            scheduleHistory: [],
            calendarEventId: null,
            seriesId: null,
            occurrenceDate: null,
            reminderTime: null,
            protected: false,
            sortOrder: (orderIdx + 1) * 1000,
            tagIds: [],
            archivedAt: null,
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          nextTasks.push(created);
          muts.push(makeMutation(prev.deviceId, 'tasks', created.id, 'upsert', created, 0, nowIso));
        };

        const createOrUpdateStep = (
          st: MasterPlanDraftGoal['directSteps'][number],
          parentId: string,
          orderIdx: number
        ) => {
          if (!st.accepted || !st.title.trim()) return;
          let stepId = st.existingPlanId || `plan-${crypto.randomUUID()}`;
          const existingStepIdx = st.existingPlanId
            ? nextPlans.findIndex((p) => p.id === st.existingPlanId && !p.deletedAt)
            : -1;
          if (existingStepIdx >= 0) {
            const cur = nextPlans[existingStepIdx];
            const upd: Plan = {
              ...cur,
              parentId,
              title: st.title.trim(),
              description: st.description ?? cur.description,
              startDate: st.startDate,
              endDate: st.endDate >= st.startDate ? st.endDate : st.startDate,
              deadline: st.dueDate ?? st.endDate,
              sortOrder: (orderIdx + 1) * 1000,
              version: cur.version + 1,
              updatedAt: nowIso,
            };
            nextPlans[existingStepIdx] = upd;
            stepId = upd.id;
            muts.push(makeMutation(prev.deviceId, 'plans', upd.id, 'upsert', upd, cur.version, nowIso));
          } else {
            const created: Plan = {
              id: stepId,
              level: 'weekly',
              parentId,
              title: st.title.trim(),
              description: st.description ?? '',
              goalIds: [],
              startDate: st.startDate,
              endDate: st.endDate >= st.startDate ? st.endDate : st.startDate,
              deadline: st.dueDate ?? st.endDate,
              calendarSystem: calSys,
              status: 'active',
              sortOrder: (orderIdx + 1) * 1000,
              archivedAt: null,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            nextPlans.push(created);
            muts.push(makeMutation(prev.deviceId, 'plans', created.id, 'upsert', created, 0, nowIso));
          }
          st.tasks.forEach((tk, tIdx) => createOrUpdateTask(tk, stepId, tIdx));
        };

        draft.milestones.forEach((ms, mIdx) => {
          if (!ms.accepted || !ms.title.trim()) return;
          let msId = ms.existingPlanId || `plan-${crypto.randomUUID()}`;
          const existingMsIdx = ms.existingPlanId
            ? nextPlans.findIndex((p) => p.id === ms.existingPlanId && !p.deletedAt)
            : -1;
          if (existingMsIdx >= 0) {
            const cur = nextPlans[existingMsIdx];
            const upd: Plan = {
              ...cur,
              parentId: savedGoal.id,
              title: ms.title.trim(),
              description: ms.description ?? cur.description,
              startDate: ms.startDate,
              endDate: ms.endDate >= ms.startDate ? ms.endDate : ms.startDate,
              deadline: ms.dueDate ?? ms.endDate,
              sortOrder: (mIdx + 1) * 1000,
              version: cur.version + 1,
              updatedAt: nowIso,
            };
            nextPlans[existingMsIdx] = upd;
            msId = upd.id;
            muts.push(makeMutation(prev.deviceId, 'plans', upd.id, 'upsert', upd, cur.version, nowIso));
          } else {
            const created: Plan = {
              id: msId,
              level: 'monthly',
              parentId: savedGoal.id,
              title: ms.title.trim(),
              description: ms.description ?? '',
              goalIds: [],
              startDate: ms.startDate,
              endDate: ms.endDate >= ms.startDate ? ms.endDate : ms.startDate,
              deadline: ms.dueDate ?? ms.endDate,
              calendarSystem: calSys,
              status: 'active',
              sortOrder: (mIdx + 1) * 1000,
              archivedAt: null,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            nextPlans.push(created);
            muts.push(makeMutation(prev.deviceId, 'plans', created.id, 'upsert', created, 0, nowIso));
          }
          ms.steps.forEach((st, sIdx) => createOrUpdateStep(st, msId, sIdx));
          ms.directTasks.forEach((tk, tIdx) => createOrUpdateTask(tk, msId, tIdx));
        });

        draft.directSteps.forEach((st, sIdx) => createOrUpdateStep(st, savedGoal.id, sIdx));
        draft.directTasks.forEach((tk, tIdx) => createOrUpdateTask(tk, savedGoal.id, tIdx));

        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, plans: nextPlans, tasks: nextTasks },
          mutations: muts,
          toastText: tr.planAdded(savedGoal.title),
          undoable: true,
        };
      });

      return savedGoal;
    },
    [mutateStore, makeMutation]
  );

  const applyParentDateChangeWithReschedule = useCallback(
    (analysis: ParentDateChangeAnalysis) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const planPatchMap = new Map<string, { startDate: string; endDate: string; deadline: string | null }>();
        planPatchMap.set(analysis.parentPlan.id, {
          startDate: analysis.newStartDate,
          endDate: analysis.newEndDate,
          deadline: analysis.newDeadline,
        });
        for (const ap of analysis.affectedPlans) {
          if (ap.selected) {
            planPatchMap.set(ap.planId, {
              startDate: ap.suggestedStartDate,
              endDate: ap.suggestedEndDate,
              deadline: ap.suggestedDeadline,
            });
          }
        }

        const taskPatchMap = new Map<string, { scheduledDate: string | null; deadline: string | null }>();
        for (const at of analysis.affectedPendingTasks) {
          if (at.selected) {
            taskPatchMap.set(at.taskId, {
              scheduledDate: at.suggestedScheduledDate,
              deadline: at.suggestedDeadline,
            });
          }
        }

        const plans = prev.plans.map((p) => {
          const patch = planPatchMap.get(p.id);
          if (!patch) return p;
          const u = { ...p, ...patch, version: p.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'plans', u.id, 'upsert', u, p.version, nowIso));
          return u;
        });

        const tasks = prev.tasks.map((t) => {
          const patch = taskPatchMap.get(t.id);
          // Safety invariant: never reschedule completed tasks
          if (!patch || t.status === 'done') return t;
          const u = { ...t, ...patch, version: t.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
          return u;
        });

        return {
          next: { ...prev, plans, tasks },
          mutations: muts,
          toastText: prev.preferences.language === 'fa' ? 'تاریخ‌ها با موفقیت به‌روزرسانی شدند.' : 'Dates updated.',
          undoable: true,
        };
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
    (input: Partial<Project> & { title: string }): Project | null => {
      if (!input.title.trim()) return null;
      const nowIso = new Date().toISOString();
      const proj: Project = {
        id: `proj-${crypto.randomUUID()}`,
        title: input.title.trim(),
        description: input.description ?? '',
        lifeAreaId: input.lifeAreaId ?? null,
        color: input.color ?? '#142D50',
        icon: input.icon ?? 'folder',
        status: input.status ?? 'active',
        priority: input.priority ?? 'medium',
        startDate: input.startDate ?? null,
        deadline: input.deadline ?? null,
        milestones: input.milestones ?? [],
        notes: input.notes ?? '',
        links: input.links ?? [],
        budgetLimit: input.budgetLimit ?? null,
        tagIds: input.tagIds ?? [],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      };
      mutateStore((prev) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, projects: [...prev.projects, proj] },
          mutations: [makeMutation(prev.deviceId, 'projects', proj.id, 'upsert', proj, 0, nowIso)],
          toastText: tr.projectCreated(proj.title),
        };
      });
      return proj;
    },
    [mutateStore, makeMutation]
  );

  const updateProject = useCallback(
    (id: string, patch: Partial<Project>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const projects = prev.projects.map((p) => {
          if (p.id !== id) return p;
          const u = { ...p, ...patch, version: p.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'projects', u.id, 'upsert', u, p.version, nowIso));
          return u;
        });
        return { next: { ...prev, projects }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteProject = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const projects = prev.projects.map((p) => {
          if (p.id !== id) return p;
          const u = { ...p, deletedAt: nowIso, version: p.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'projects', u.id, 'delete', u, p.version, nowIso));
          return u;
        });
        return { next: { ...prev, projects }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const restoreProject = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const projects = prev.projects.map((p) => {
          if (p.id !== id) return p;
          const u: Project = { ...p, status: 'active', archivedAt: null, deletedAt: null, version: p.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'projects', u.id, 'restore', u, p.version, nowIso));
          return u;
        });
        return { next: { ...prev, projects }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const createTag = useCallback(
    (name: string, parentId: string | null, color = '#142D50', section: TagSection = 'all'): Tag | null => {
      if (!name.trim()) return null;
      const nowIso = new Date().toISOString();
      const tag: Tag = {
        id: `tag-${crypto.randomUUID()}`,
        name: name.trim(),
        parentId,
        color,
        section,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      };
      mutateStore((prev) => {
        const tr = getTranslations(prev.preferences.language).context;
        return {
          next: { ...prev, tags: [...prev.tags, tag] },
          mutations: [makeMutation(prev.deviceId, 'tags', tag.id, 'upsert', tag, 0, nowIso)],
          toastText: tr.tagCreated(tag.name),
        };
      });
      return tag;
    },
    [mutateStore, makeMutation]
  );

  const updateTag = useCallback(
    (id: string, patch: Partial<Tag>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const tags = prev.tags.map((tg) => {
          if (tg.id !== id) return tg;
          const u = { ...tg, ...patch, version: tg.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tags', u.id, 'upsert', u, tg.version, nowIso));
          return u;
        });
        return { next: { ...prev, tags }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteTag = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const tags = prev.tags.map((tg) => {
          if (tg.id !== id) return tg;
          const u = { ...tg, deletedAt: nowIso, version: tg.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tags', u.id, 'delete', u, tg.version, nowIso));
          return u;
        });
        return { next: { ...prev, tags }, mutations: muts, undoable: true };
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

  const updateSeasonGoal = useCallback(
    (goalId: string, patch: Partial<SeasonGoal>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const seasonGoals = prev.seasonGoals.map((g) => {
          if (g.id !== goalId) return g;
          const u = { ...g, ...patch, version: g.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'seasonGoals', u.id, 'upsert', u, g.version, nowIso));
          return u;
        });
        return { next: { ...prev, seasonGoals }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteSeasonGoal = useCallback(
    (goalId: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const seasonGoals = prev.seasonGoals.map((g) => {
          if (g.id !== goalId) return g;
          const u = { ...g, deletedAt: nowIso, version: g.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'seasonGoals', u.id, 'delete', u, g.version, nowIso));
          return u;
        });
        return { next: { ...prev, seasonGoals }, mutations: muts, undoable: true };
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
            startTime: idx === 0 ? tpl.defaultTime ?? null : null,
            endTime: null,
            estimatedMinutes: item.estimatedMinutes,
            actualMinutes: 0,
            priority: item.priority,
            isImportant: item.isImportant,
            isUrgent: item.isUrgent,
            isMainThree: false,
            projectId: tpl.defaultProjectId ?? null,
            notes: tr.templateNote(tpl.title),
            status: 'pending',
            kind: item.kind ?? 'task',
            bucket: 'active',
            isHardDeadline: false,
            blockedByIds: [],
            links: [],
            attachments: [],
            postponeCount: 0,
            scheduleHistory: [],
            calendarEventId: null,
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
              estimatedMinutes: 15,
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

  const createTemplate = useCallback(
    (input: Omit<Template, 'id' | 'version' | 'updatedAt' | 'deletedAt'>): Template | null => {
      if (!input.title.trim()) return null;
      const nowIso = new Date().toISOString();
      const tpl: Template = {
        ...input,
        id: `tpl-${crypto.randomUUID()}`,
        title: input.title.trim(),
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      };
      mutateStore((prev) => ({
        next: { ...prev, templates: [tpl, ...prev.templates] },
        mutations: [makeMutation(prev.deviceId, 'templates', tpl.id, 'upsert', tpl, 0, nowIso)],
        toastText: prev.preferences.language === 'fa' ? `قالب «${tpl.title}» ذخیره شد` : `Saved template "${tpl.title}"`,
      }));
      return tpl;
    },
    [mutateStore, makeMutation]
  );

  const updateTemplate = useCallback(
    (id: string, patch: Partial<Template>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const templates = prev.templates.map((t) => {
          if (t.id !== id) return t;
          const u: Template = { ...t, ...patch, version: t.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'templates', u.id, 'upsert', u, t.version, nowIso));
          return u;
        });
        return { next: { ...prev, templates }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const duplicateTemplate = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const orig = prev.templates.find((t) => t.id === id && !t.deletedAt);
        if (!orig) return { next: prev };
        const copy: Template = {
          ...orig,
          id: `tpl-${crypto.randomUUID()}`,
          title: `${orig.title} (${prev.preferences.language === 'fa' ? 'کپی' : 'Copy'})`,
          pinned: false,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, templates: [copy, ...prev.templates] },
          mutations: [makeMutation(prev.deviceId, 'templates', copy.id, 'upsert', copy, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteTemplate = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const templates = prev.templates.map((t) => {
          if (t.id !== id) return t;
          const u = { ...t, deletedAt: nowIso, version: t.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'templates', u.id, 'delete', u, t.version, nowIso));
          return u;
        });
        return { next: { ...prev, templates }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const captureBatchItems = useCallback(
    (
      items: ParsedQuickCapture[],
      defaults?: { scheduledDate?: string | null; projectId?: string | null; priority?: Priority; tagIds?: string[] }
    ): number => {
      if (items.length === 0) return 0;
      let count = 0;
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const newTasks: Task[] = [];
        const newMoney: MoneyEntry[] = [];
        const newWater: WaterLog[] = [];
        const newHabits: Habit[] = [];
        const today = todayIso();
        const isFa = prev.preferences.language === 'fa';

        items.forEach((item, idx) => {
          count += 1;
          if (item.entityType === 'water') {
            const wl: WaterLog = {
              id: `water-${crypto.randomUUID()}`,
              date: item.scheduledDate ?? defaults?.scheduledDate ?? today,
              amountMl: item.waterMl ?? prev.preferences.quickAddPreferences?.defaultHydrationMl ?? 250,
              loggedAt: nowIso,
              note: item.title,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            newWater.push(wl);
            muts.push(makeMutation(prev.deviceId, 'waterLogs', wl.id, 'upsert', wl, 0, nowIso));
          } else if (item.entityType === 'expense' || item.entityType === 'income') {
            const me: MoneyEntry = {
              id: `mon-${crypto.randomUUID()}`,
              title: item.title,
              amount: item.amount ?? 0,
              currency: item.currency ?? prev.moneySettings.currency,
              kind: item.entityType === 'income' ? 'income' : 'variable',
              category: item.categoryHint ?? 'General',
              date: item.scheduledDate ?? defaults?.scheduledDate ?? today,
              dueDate: null,
              confirmed: true,
              accountId: null,
              toAccountId: null,
              recurringMonthly: false,
              projectId: item.projectId ?? defaults?.projectId ?? null,
              tagIds: Array.from(new Set([...item.matchedTagIds, ...(defaults?.tagIds ?? [])])),
              receiptDataUrl: null,
              receiptName: null,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            newMoney.push(me);
            muts.push(makeMutation(prev.deviceId, 'moneyEntries', me.id, 'upsert', me, 0, nowIso));
          } else if (item.entityType === 'habit') {
            const hb: Habit = {
              id: `hab-${crypto.randomUUID()}`,
              title: item.title,
              frequency: 'daily',
              targetPerWeek: 7,
              habitType: 'boolean',
              targetValue: 1,
              unit: '',
              restWeekdays: [],
              tagIds: [...item.matchedTagIds, ...(defaults?.tagIds ?? [])],
              color: '#2F6F5E',
              archivedAt: null,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            newHabits.push(hb);
            muts.push(makeMutation(prev.deviceId, 'habits', hb.id, 'upsert', hb, 0, nowIso));
          } else {
            const schedDate = item.scheduledDate !== null ? item.scheduledDate : (defaults?.scheduledDate ?? today);
            const tk: Task = {
              id: `task-${crypto.randomUUID()}`,
              title: item.title,
              scheduledDate: schedDate,
              deadline: null,
              planId: null,
              startTime: item.startTime ?? null,
              endTime: item.endTime ?? null,
              estimatedMinutes: item.kind === 'note' ? 0 : item.estimatedMinutes ?? 30,
              actualMinutes: 0,
              priority: item.priority ?? defaults?.priority ?? 'medium',
              isImportant: false,
              isUrgent: item.priority === 'urgent',
              isMainThree: false,
              projectId: item.projectId ?? defaults?.projectId ?? null,
              notes: '',
              status: 'pending',
              kind: item.kind,
              bucket: schedDate ? 'active' : 'inbox',
              isHardDeadline: false,
              blockedByIds: [],
              links: [],
              attachments: [],
              postponeCount: 0,
              scheduleHistory: [],
              calendarEventId: null,
              seriesId: null,
              occurrenceDate: null,
              reminderTime: null,
              reminders: item.reminderMinutesBefore !== null ? [`-${item.reminderMinutesBefore}m`] : undefined,
              protected: false,
              sortOrder: Date.now() + idx * 10,
              tagIds: Array.from(new Set([...item.matchedTagIds, ...(defaults?.tagIds ?? [])])),
              archivedAt: null,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            newTasks.push(tk);
            muts.push(makeMutation(prev.deviceId, 'tasks', tk.id, 'upsert', tk, 0, nowIso));
          }
        });

        return {
          next: {
            ...prev,
            tasks: [...newTasks, ...prev.tasks],
            moneyEntries: [...newMoney, ...prev.moneyEntries],
            waterLogs: [...newWater, ...(prev.waterLogs ?? [])],
            habits: [...prev.habits, ...newHabits],
          },
          mutations: muts,
          toastText: isFa ? `${count} مورد ثبت شد` : `Captured ${count} item${count === 1 ? '' : 's'}`,
          undoable: true,
        };
      });
      return count;
    },
    [mutateStore, makeMutation]
  );

  // ---------- Habits ----------

  const createHabit = useCallback(
    (input: Partial<Habit> & { title: string }) => {
      if (!input.title.trim()) return;
      mutateStore((prev, nowIso) => {
        const h: Habit = {
          id: `hab-${crypto.randomUUID()}`,
          title: input.title.trim(),
          frequency: input.frequency ?? 'daily',
          targetPerWeek: input.targetPerWeek ?? 7,
          habitType: input.habitType ?? 'boolean',
          targetValue: input.targetValue ?? 1,
          unit: input.unit ?? '',
          restWeekdays: input.restWeekdays ?? [],
          tagIds: input.tagIds ?? [],
          color: input.color ?? '#2F6F5E',
          archivedAt: null,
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

  const updateHabit = useCallback(
    (id: string, patch: Partial<Habit>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const habits = prev.habits.map((h) => {
          if (h.id !== id) return h;
          const u = { ...h, ...patch, version: h.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'habits', u.id, 'upsert', u, h.version, nowIso));
          return u;
        });
        return { next: { ...prev, habits }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteHabit = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const habits = prev.habits.map((h) => {
          if (h.id !== id) return h;
          const u = { ...h, deletedAt: nowIso, version: h.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'habits', u.id, 'delete', u, h.version, nowIso));
          return u;
        });
        return { next: { ...prev, habits }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const toggleHabitForDate = useCallback(
    (habitId: string, dateIso: string) => {
      mutateStore((prev, nowIso) => {
        const existing = prev.habitLogs.find((l) => l.habitId === habitId && l.date === dateIso && !l.deletedAt);
        const habit = prev.habits.find((h) => h.id === habitId);
        const target = habit?.habitType === 'numeric' ? habit.targetValue : 1;
        if (existing) {
          let updated: HabitLog = existing;
          const habitLogs = prev.habitLogs.map((l) => {
            if (l.id !== existing.id) return l;
            const nextCompleted = !l.completed;
            updated = {
              ...l,
              completed: nextCompleted,
              value: nextCompleted ? target : 0,
              isRestDay: false,
              version: l.version + 1,
              updatedAt: nowIso,
            };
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
          value: target,
          isRestDay: false,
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

  const logHabitNumericValue = useCallback(
    (habitId: string, dateIso: string, value: number) => {
      mutateStore((prev, nowIso) => {
        const habit = prev.habits.find((h) => h.id === habitId);
        const target = Math.max(1, habit?.targetValue ?? 1);
        const safeVal = Math.max(0, value);
        const completed = safeVal >= target;
        const existing = prev.habitLogs.find((l) => l.habitId === habitId && l.date === dateIso && !l.deletedAt);
        if (existing) {
          let updated: HabitLog = existing;
          const habitLogs = prev.habitLogs.map((l) => {
            if (l.id !== existing.id) return l;
            updated = {
              ...l,
              value: safeVal,
              completed,
              isRestDay: false,
              version: l.version + 1,
              updatedAt: nowIso,
            };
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
          completed,
          value: safeVal,
          isRestDay: false,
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

  const toggleHabitRestDay = useCallback(
    (habitId: string, dateIso: string) => {
      mutateStore((prev, nowIso) => {
        const existing = prev.habitLogs.find((l) => l.habitId === habitId && l.date === dateIso && !l.deletedAt);
        if (existing) {
          let updated: HabitLog = existing;
          const habitLogs = prev.habitLogs.map((l) => {
            if (l.id !== existing.id) return l;
            updated = {
              ...l,
              isRestDay: !l.isRestDay,
              completed: false,
              version: l.version + 1,
              updatedAt: nowIso,
            };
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
          completed: false,
          value: 0,
          isRestDay: true,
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

  // ---------- Recurrence ----------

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

  const updateRecurrenceWithScope = useCallback(
    (
      taskId: string,
      scope: 'single' | 'this_and_future' | 'series',
      patch: Partial<Pick<Task, 'title' | 'startTime' | 'endTime' | 'estimatedMinutes' | 'priority' | 'scheduledDate'>>
    ) => {
      mutateStore((prev, nowIso) => {
        const target = prev.tasks.find((t) => t.id === taskId);
        if (!target) return { next: prev };
        const muts: OutboxMutation[] = [];

        if (scope === 'single' || !target.seriesId) {
          const tasks = prev.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const u = { ...t, ...patch, version: t.version + 1, updatedAt: nowIso };
            muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
            return u;
          });
          return { next: { ...prev, tasks }, mutations: muts };
        }

        const pivotDate = target.occurrenceDate ?? target.scheduledDate ?? todayIso();
        const tasks = prev.tasks.map((t) => {
          if (t.seriesId !== target.seriesId || t.deletedAt) return t;
          const occDate = t.occurrenceDate ?? t.scheduledDate ?? '';
          if (scope === 'this_and_future' && occDate < pivotDate) return t;
          const { scheduledDate: _ignoreDate, ...restPatch } = patch;
          const applyPatch = t.id === taskId ? patch : restPatch;
          const u = { ...t, ...applyPatch, version: t.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
          return u;
        });

        const recurrenceSeries = prev.recurrenceSeries.map((s) => {
          if (s.id !== target.seriesId) return s;
          const u: RecurrenceSeries = {
            ...s,
            title: patch.title ?? s.title,
            startTime: patch.startTime !== undefined ? patch.startTime : s.startTime,
            endTime: patch.endTime !== undefined ? patch.endTime : s.endTime,
            estimatedMinutes: patch.estimatedMinutes ?? s.estimatedMinutes,
            priority: patch.priority ?? s.priority,
            version: s.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'recurrenceSeries', u.id, 'upsert', u, s.version, nowIso));
          return u;
        });

        return { next: { ...prev, tasks, recurrenceSeries }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  // ---------- Focus & Active Timestamp-Recoverable Timer & Reflections ----------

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
        const muts: OutboxMutation[] = [
          makeMutation(prev.deviceId, 'focusSessions', foc.id, 'upsert', foc, 0, nowIso),
        ];
        const tasks = prev.tasks.map((t) => {
          if (session.taskId && t.id === session.taskId) {
            const u = {
              ...t,
              actualMinutes: (t.actualMinutes ?? 0) + session.durationMinutes,
              version: t.version + 1,
              updatedAt: nowIso,
            };
            muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
            return u;
          }
          return t;
        });
        return {
          next: { ...prev, focusSessions: [foc, ...prev.focusSessions], tasks },
          mutations: muts,
          toastText: tr.focusLogged(session.durationMinutes),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const startFocusTimer = useCallback(
    (opts: {
      mode: ActiveFocusTimer['mode'];
      workMinutes: number;
      breakMinutes: number;
      taskId?: string | null;
      taskTitle?: string | null;
      phase?: ActiveFocusTimer['phase'];
    }) => {
      mutateStore((prev, nowIso) => {
        const phase = opts.phase ?? 'work';
        const durationSec = (phase === 'work' ? opts.workMinutes : opts.breakMinutes) * 60;
        const targetEndAt =
          opts.mode === 'continuous'
            ? null
            : new Date(Date.now() + durationSec * 1000).toISOString();
        const timer: ActiveFocusTimer = {
          id: 'singleton',
          mode: opts.mode,
          status: 'running',
          phase,
          taskId: opts.taskId ?? null,
          taskTitle: opts.taskTitle ?? null,
          workMinutes: opts.workMinutes,
          breakMinutes: opts.breakMinutes,
          startedAt: nowIso,
          accumulatedElapsedSeconds: 0,
          targetEndAt,
          cycleCount: prev.activeFocusTimer?.cycleCount ?? 0,
          updatedAt: nowIso,
        };
        return {
          next: { ...prev, activeFocusTimer: timer },
          mutations: [makeMutation(prev.deviceId, 'activeFocusTimer', 'singleton', 'upsert', timer, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const pauseFocusTimer = useCallback(() => {
    mutateStore((prev, nowIso) => {
      const cur = prev.activeFocusTimer;
      if (!cur || cur.status !== 'running' || !cur.startedAt) return { next: prev };
      const deltaSec = Math.max(0, Math.floor((Date.now() - new Date(cur.startedAt).getTime()) / 1000));
      const timer: ActiveFocusTimer = {
        ...cur,
        status: 'paused',
        startedAt: null,
        targetEndAt: null,
        accumulatedElapsedSeconds: cur.accumulatedElapsedSeconds + deltaSec,
        updatedAt: nowIso,
      };
      return {
        next: { ...prev, activeFocusTimer: timer },
        mutations: [makeMutation(prev.deviceId, 'activeFocusTimer', 'singleton', 'upsert', timer, 1, nowIso)],
      };
    });
  }, [mutateStore, makeMutation]);

  const resumeFocusTimer = useCallback(() => {
    mutateStore((prev, nowIso) => {
      const cur = prev.activeFocusTimer;
      if (!cur || cur.status !== 'paused') return { next: prev };
      const totalSec = (cur.phase === 'work' ? cur.workMinutes : cur.breakMinutes) * 60;
      const remSec = Math.max(1, totalSec - cur.accumulatedElapsedSeconds);
      const timer: ActiveFocusTimer = {
        ...cur,
        status: 'running',
        startedAt: nowIso,
        targetEndAt: cur.mode === 'continuous' ? null : new Date(Date.now() + remSec * 1000).toISOString(),
        updatedAt: nowIso,
      };
      return {
        next: { ...prev, activeFocusTimer: timer },
        mutations: [makeMutation(prev.deviceId, 'activeFocusTimer', 'singleton', 'upsert', timer, 1, nowIso)],
      };
    });
  }, [mutateStore, makeMutation]);

  const resetFocusTimer = useCallback(() => {
    mutateStore((prev, nowIso) => {
      const cur = prev.activeFocusTimer;
      const timer: ActiveFocusTimer = {
        id: 'singleton',
        mode: cur?.mode ?? 'standard',
        status: 'idle',
        phase: 'work',
        taskId: cur?.taskId ?? null,
        taskTitle: cur?.taskTitle ?? null,
        workMinutes: cur?.workMinutes ?? prev.preferences.defaultFocusWorkMinutes,
        breakMinutes: cur?.breakMinutes ?? prev.preferences.defaultFocusBreakMinutes,
        startedAt: null,
        accumulatedElapsedSeconds: 0,
        targetEndAt: null,
        cycleCount: cur?.cycleCount ?? 0,
        updatedAt: nowIso,
      };
      return {
        next: { ...prev, activeFocusTimer: timer },
        mutations: [makeMutation(prev.deviceId, 'activeFocusTimer', 'singleton', 'upsert', timer, 1, nowIso)],
      };
    });
  }, [mutateStore, makeMutation]);

  const completeFocusTimer = useCallback(() => {
    mutateStore((prev, nowIso) => {
      const cur = prev.activeFocusTimer;
      const tr = getTranslations(prev.preferences.language).context;
      const elapsedSec =
        cur && cur.status === 'running' && cur.startedAt
          ? cur.accumulatedElapsedSeconds + Math.max(0, Math.floor((Date.now() - new Date(cur.startedAt).getTime()) / 1000))
          : cur?.accumulatedElapsedSeconds ?? 0;
      const loggedMin = Math.max(1, Math.round(elapsedSec / 60) || (cur?.workMinutes ?? 25));

      const foc: FocusSession = {
        id: `foc-${crypto.randomUUID()}`,
        taskId: cur?.taskId ?? null,
        taskTitle: cur?.taskTitle ?? null,
        durationMinutes: loggedMin,
        startedAt: cur?.startedAt ?? nowIso,
        endedAt: nowIso,
        completed: true,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      };

      const muts: OutboxMutation[] = [
        makeMutation(prev.deviceId, 'focusSessions', foc.id, 'upsert', foc, 0, nowIso),
      ];

      const tasks = prev.tasks.map((t) => {
        if (cur?.taskId && t.id === cur.taskId) {
          const u = {
            ...t,
            actualMinutes: (t.actualMinutes ?? 0) + loggedMin,
            version: t.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
          return u;
        }
        return t;
      });

      const nextTimer: ActiveFocusTimer = {
        id: 'singleton',
        mode: cur?.mode ?? 'standard',
        status: 'idle',
        phase: cur?.phase === 'work' ? 'short_break' : 'work',
        taskId: cur?.taskId ?? null,
        taskTitle: cur?.taskTitle ?? null,
        workMinutes: cur?.workMinutes ?? prev.preferences.defaultFocusWorkMinutes,
        breakMinutes: cur?.breakMinutes ?? prev.preferences.defaultFocusBreakMinutes,
        startedAt: null,
        accumulatedElapsedSeconds: 0,
        targetEndAt: null,
        cycleCount: (cur?.cycleCount ?? 0) + (cur?.phase === 'work' ? 1 : 0),
        updatedAt: nowIso,
      };
      muts.push(makeMutation(prev.deviceId, 'activeFocusTimer', 'singleton', 'upsert', nextTimer, 1, nowIso));

      return {
        next: {
          ...prev,
          focusSessions: [foc, ...prev.focusSessions],
          tasks,
          activeFocusTimer: nextTimer,
        },
        mutations: muts,
        toastText: tr.focusLogged(loggedMin),
      };
    });
  }, [mutateStore, makeMutation]);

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

  const deleteReflection = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const reflections = prev.reflections.map((r) => {
          if (r.id !== id) return r;
          const u = { ...r, deletedAt: nowIso, version: r.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'reflections', u.id, 'delete', u, r.version, nowIso));
          return u;
        });
        return { next: { ...prev, reflections }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateFocusSession = useCallback(
    (id: string, patch: Partial<FocusSession>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const focusSessions = prev.focusSessions.map((f) => {
          if (f.id !== id) return f;
          const u = { ...f, ...patch, version: f.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'focusSessions', u.id, 'upsert', u, f.version, nowIso));
          return u;
        });
        return { next: { ...prev, focusSessions }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteFocusSession = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const focusSessions = prev.focusSessions.map((f) => {
          if (f.id !== id) return f;
          const u = { ...f, deletedAt: nowIso, version: f.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'focusSessions', u.id, 'delete', u, f.version, nowIso));
          return u;
        });
        return { next: { ...prev, focusSessions }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  // ---------- Classes, Medications, Reusable Lists ----------

  const createClass = useCallback(
    (input: Omit<ClassSchedule, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const cls: ClassSchedule = {
          ...input,
          id: `cls-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, classes: [...prev.classes, cls] },
          mutations: [makeMutation(prev.deviceId, 'classes', cls.id, 'upsert', cls, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateClass = useCallback(
    (id: string, patch: Partial<ClassSchedule>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const classes = prev.classes.map((c) => {
          if (c.id !== id) return c;
          const u = { ...c, ...patch, version: c.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'classes', u.id, 'upsert', u, c.version, nowIso));
          return u;
        });
        return { next: { ...prev, classes }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteClass = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const classes = prev.classes.map((c) => {
          if (c.id !== id) return c;
          const u = { ...c, deletedAt: nowIso, version: c.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'classes', u.id, 'delete', u, c.version, nowIso));
          return u;
        });
        return { next: { ...prev, classes }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const upsertClassException = useCallback(
    (input: Omit<ClassException, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const existing = prev.classExceptions.find(
          (ex) => ex.classId === input.classId && ex.date === input.date && !ex.deletedAt
        );
        if (existing) {
          let updated: ClassException = existing;
          const classExceptions = prev.classExceptions.map((ex) => {
            if (ex.id !== existing.id) return ex;
            updated = { ...ex, ...input, version: ex.version + 1, updatedAt: nowIso };
            return updated;
          });
          return {
            next: { ...prev, classExceptions },
            mutations: [makeMutation(prev.deviceId, 'classExceptions', existing.id, 'upsert', updated, existing.version, nowIso)],
          };
        }
        const created: ClassException = {
          ...input,
          id: `cex-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, classExceptions: [...prev.classExceptions, created] },
          mutations: [makeMutation(prev.deviceId, 'classExceptions', created.id, 'upsert', created, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const createMedication = useCallback(
    (input: Omit<Medication, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const med: Medication = {
          ...input,
          id: `med-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, medications: [...prev.medications, med] },
          mutations: [makeMutation(prev.deviceId, 'medications', med.id, 'upsert', med, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateMedication = useCallback(
    (id: string, patch: Partial<Medication>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const medications = prev.medications.map((m) => {
          if (m.id !== id) return m;
          const u = { ...m, ...patch, version: m.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'medications', u.id, 'upsert', u, m.version, nowIso));
          return u;
        });
        return { next: { ...prev, medications }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteMedication = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const medications = prev.medications.map((m) => {
          if (m.id !== id) return m;
          const u = { ...m, deletedAt: nowIso, version: m.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'medications', u.id, 'delete', u, m.version, nowIso));
          return u;
        });
        return { next: { ...prev, medications }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const logMedicationDose = useCallback(
    (medicationId: string, date: string, scheduledTime: string, status: MedicationLog['status'], note = '') => {
      mutateStore((prev, nowIso) => {
        const existing = prev.medicationLogs.find(
          (l) => l.medicationId === medicationId && l.date === date && l.scheduledTime === scheduledTime && !l.deletedAt
        );
        if (existing) {
          let updated: MedicationLog = existing;
          const medicationLogs = prev.medicationLogs.map((l) => {
            if (l.id !== existing.id) return l;
            updated = {
              ...l,
              status,
              loggedAt: nowIso,
              note,
              version: l.version + 1,
              updatedAt: nowIso,
            };
            return updated;
          });
          return {
            next: { ...prev, medicationLogs },
            mutations: [makeMutation(prev.deviceId, 'medicationLogs', existing.id, 'upsert', updated, existing.version, nowIso)],
          };
        }
        const created: MedicationLog = {
          id: `mlog-${medicationId}-${date}-${scheduledTime.replace(':', '')}`,
          medicationId,
          date,
          scheduledTime,
          status,
          loggedAt: nowIso,
          note,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, medicationLogs: [...prev.medicationLogs, created] },
          mutations: [makeMutation(prev.deviceId, 'medicationLogs', created.id, 'upsert', created, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const createExerciseLog = useCallback(
    (input: Omit<ExerciseLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const entry: ExerciseLog = {
          ...input,
          id: `ex-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, exerciseLogs: [entry, ...(prev.exerciseLogs ?? [])] },
          mutations: [makeMutation(prev.deviceId, 'exerciseLogs', entry.id, 'upsert', entry, 0, nowIso)],
          toastText: prev.preferences.language === 'fa' ? `تمرین «${entry.activityType}» ثبت شد` : `Logged ${entry.activityType}`,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateExerciseLog = useCallback(
    (id: string, patch: Partial<ExerciseLog>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const exerciseLogs = (prev.exerciseLogs ?? []).map((ex) => {
          if (ex.id !== id) return ex;
          const u = { ...ex, ...patch, version: ex.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'exerciseLogs', u.id, 'upsert', u, ex.version, nowIso));
          return u;
        });
        return { next: { ...prev, exerciseLogs }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteExerciseLog = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const exerciseLogs = (prev.exerciseLogs ?? []).map((ex) => {
          if (ex.id !== id) return ex;
          const u = { ...ex, deletedAt: nowIso, version: ex.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'exerciseLogs', u.id, 'delete', u, ex.version, nowIso));
          return u;
        });
        return { next: { ...prev, exerciseLogs }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const createMenstrualCycle = useCallback(
    (input: Omit<MenstrualCycleLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const entry: MenstrualCycleLog = {
          ...input,
          id: `cyc-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: {
            ...prev,
            menstrualCycles: [entry, ...(prev.menstrualCycles ?? [])],
            preferences: prev.preferences.healthSettings.cycleTrackingEnabled
              ? prev.preferences
              : {
                  ...prev.preferences,
                  healthSettings: { ...prev.preferences.healthSettings, cycleTrackingEnabled: true },
                },
          },
          mutations: [makeMutation(prev.deviceId, 'menstrualCycles', entry.id, 'upsert', entry, 0, nowIso)],
          toastText: prev.preferences.language === 'fa' ? 'سابقه چرخه ثبت شد' : 'Cycle entry recorded',
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateMenstrualCycle = useCallback(
    (id: string, patch: Partial<MenstrualCycleLog>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const menstrualCycles = (prev.menstrualCycles ?? []).map((c) => {
          if (c.id !== id) return c;
          const u = { ...c, ...patch, version: c.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'menstrualCycles', u.id, 'upsert', u, c.version, nowIso));
          return u;
        });
        return { next: { ...prev, menstrualCycles }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteMenstrualCycle = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const menstrualCycles = (prev.menstrualCycles ?? []).map((c) => {
          if (c.id !== id) return c;
          const u = { ...c, deletedAt: nowIso, version: c.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'menstrualCycles', u.id, 'delete', u, c.version, nowIso));
          return u;
        });
        return { next: { ...prev, menstrualCycles }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const importHealthData = useCallback(
    (
      exercises: Array<Omit<ExerciseLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>>,
      cycles: Array<Omit<MenstrualCycleLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>>
    ) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const newExercises: ExerciseLog[] = exercises.map((ex) => {
          const item: ExerciseLog = { ...ex, id: `ex-${crypto.randomUUID()}`, version: 1, updatedAt: nowIso, deletedAt: null };
          muts.push(makeMutation(prev.deviceId, 'exerciseLogs', item.id, 'upsert', item, 0, nowIso));
          return item;
        });
        const newCycles: MenstrualCycleLog[] = cycles.map((cy) => {
          const item: MenstrualCycleLog = { ...cy, id: `cyc-${crypto.randomUUID()}`, version: 1, updatedAt: nowIso, deletedAt: null };
          muts.push(makeMutation(prev.deviceId, 'menstrualCycles', item.id, 'upsert', item, 0, nowIso));
          return item;
        });
        const total = newExercises.length + newCycles.length;
        return {
          next: {
            ...prev,
            exerciseLogs: [...newExercises, ...(prev.exerciseLogs ?? [])],
            menstrualCycles: [...newCycles, ...(prev.menstrualCycles ?? [])],
            preferences:
              newCycles.length > 0 && !prev.preferences.healthSettings.cycleTrackingEnabled
                ? {
                    ...prev.preferences,
                    healthSettings: { ...prev.preferences.healthSettings, cycleTrackingEnabled: true },
                  }
                : prev.preferences,
          },
          mutations: muts,
          toastText:
            prev.preferences.language === 'fa'
              ? `${total} رکورد سلامت با موفقیت وارد شد`
              : `Imported ${total} health record${total === 1 ? '' : 's'}`,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const logWater = useCallback(
    (amountMl: number, date?: string, note = ''): WaterLog | null => {
      const safeMl = Math.round(Number(amountMl));
      if (!Number.isFinite(safeMl) || safeMl <= 0) return null;
      const nowIso = new Date().toISOString();
      const entry: WaterLog = {
        id: `water-${crypto.randomUUID()}`,
        date: date || todayIso(),
        amountMl: Math.max(10, Math.min(10000, safeMl)),
        loggedAt: nowIso,
        note: note.trim(),
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      };
      mutateStore((prev) => ({
        next: { ...prev, waterLogs: [entry, ...(prev.waterLogs ?? [])] },
        mutations: [makeMutation(prev.deviceId, 'waterLogs', entry.id, 'upsert', entry, 0, nowIso)],
        toastText:
          prev.preferences.language === 'fa'
            ? `${entry.amountMl} میلی‌لیتر آب ثبت شد`
            : `Logged ${entry.amountMl} ml water`,
        undoable: true,
      }));
      return entry;
    },
    [mutateStore, makeMutation]
  );

  const deleteWaterLog = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const waterLogs = (prev.waterLogs ?? []).map((w) => {
          if (w.id !== id) return w;
          const u = { ...w, deletedAt: nowIso, version: w.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'waterLogs', u.id, 'delete', u, w.version, nowIso));
          return u;
        });
        return { next: { ...prev, waterLogs }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const createReusableList = useCallback(
    (input: Omit<ReusableList, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const list: ReusableList = {
          ...input,
          id: `list-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, reusableLists: [...prev.reusableLists, list] },
          mutations: [makeMutation(prev.deviceId, 'reusableLists', list.id, 'upsert', list, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateReusableList = useCallback(
    (id: string, patch: Partial<ReusableList>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const reusableLists = prev.reusableLists.map((l) => {
          if (l.id !== id) return l;
          const u = { ...l, ...patch, version: l.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'reusableLists', u.id, 'upsert', u, l.version, nowIso));
          return u;
        });
        return { next: { ...prev, reusableLists }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteReusableList = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const reusableLists = prev.reusableLists.map((l) => {
          if (l.id !== id) return l;
          const u = { ...l, deletedAt: nowIso, version: l.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'reusableLists', u.id, 'delete', u, l.version, nowIso));
          return u;
        });
        return { next: { ...prev, reusableLists }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const toggleReusableListItem = useCallback(
    (listId: string, itemId: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const reusableLists = prev.reusableLists.map((l) => {
          if (l.id !== listId) return l;
          const u: ReusableList = {
            ...l,
            items: l.items.map((it) => (it.id === itemId ? { ...it, checked: !it.checked } : it)),
            version: l.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'reusableLists', u.id, 'upsert', u, l.version, nowIso));
          return u;
        });
        return { next: { ...prev, reusableLists }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const resetReusableListChecks = useCallback(
    (listId: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const reusableLists = prev.reusableLists.map((l) => {
          if (l.id !== listId) return l;
          const u: ReusableList = {
            ...l,
            items: l.items.map((it) => ({ ...it, checked: false })),
            version: l.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'reusableLists', u.id, 'upsert', u, l.version, nowIso));
          return u;
        });
        return { next: { ...prev, reusableLists }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const duplicateReusableList = useCallback(
    (listId: string) => {
      mutateStore((prev, nowIso) => {
        const src = prev.reusableLists.find((l) => l.id === listId && !l.deletedAt);
        if (!src) return { next: prev };
        const copySuffix = prev.preferences.language === 'fa' ? ' (کپی)' : ' (Copy)';
        const copy: ReusableList = {
          ...src,
          id: `list-${crypto.randomUUID()}`,
          title: `${src.title}${copySuffix}`,
          items: src.items.map((it) => ({
            ...it,
            id: `litem-${crypto.randomUUID().slice(0, 8)}`,
            checked: false,
            promotedTaskId: null,
          })),
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, reusableLists: [...prev.reusableLists, copy] },
          mutations: [makeMutation(prev.deviceId, 'reusableLists', copy.id, 'upsert', copy, 0, nowIso)],
          toastText: prev.preferences.language === 'fa' ? 'کپی ایجاد شد.' : 'Duplicated.',
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const duplicateTask = useCallback(
    (taskId: string): Task | null => {
      let createdCopy: Task | null = null;
      mutateStore((prev, nowIso) => {
        const src = prev.tasks.find((t) => t.id === taskId && !t.deletedAt);
        if (!src) return { next: prev };
        const isFa = prev.preferences.language === 'fa';
        const copy: Task = {
          ...src,
          id: `task-${crypto.randomUUID()}`,
          title: `${src.title}${isFa ? ' (کپی)' : ' (Copy)'}`,
          status: 'pending',
          actualMinutes: 0,
          archivedAt: null,
          calendarEventId: null,
          sortOrder: prev.tasks.length + 1,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        createdCopy = copy;
        const srcSubs = prev.subtasks.filter((s) => s.taskId === src.id && !s.deletedAt);
        const copiedSubs: Subtask[] = srcSubs.map((s) => ({
          ...s,
          id: `sub-${crypto.randomUUID()}`,
          taskId: copy.id,
          done: false,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        }));
        const muts: OutboxMutation[] = [
          makeMutation(prev.deviceId, 'tasks', copy.id, 'upsert', copy, 0, nowIso),
          ...copiedSubs.map((s) => makeMutation(prev.deviceId, 'subtasks', s.id, 'upsert', s, 0, nowIso)),
        ];
        return {
          next: {
            ...prev,
            tasks: [...prev.tasks, copy],
            subtasks: [...prev.subtasks, ...copiedSubs],
          },
          mutations: muts,
          toastText: isFa ? 'تسک کپی شد.' : 'Task duplicated.',
          undoable: true,
        };
      });
      return createdCopy;
    },
    [mutateStore, makeMutation]
  );

  const duplicatePlan = useCallback(
    (planId: string) => {
      mutateStore((prev, nowIso) => {
        const src = prev.plans.find((p) => p.id === planId && !p.deletedAt);
        if (!src) return { next: prev };
        const isFa = prev.preferences.language === 'fa';
        const copy: Plan = {
          ...src,
          id: `plan-${crypto.randomUUID()}`,
          title: `${src.title}${isFa ? ' (کپی)' : ' (Copy)'}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, plans: [...prev.plans, copy] },
          mutations: [makeMutation(prev.deviceId, 'plans', copy.id, 'upsert', copy, 0, nowIso)],
          toastText: isFa ? 'برنامه کپی شد.' : 'Plan duplicated.',
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const duplicateProject = useCallback(
    (projectId: string) => {
      mutateStore((prev, nowIso) => {
        const src = prev.projects.find((p) => p.id === projectId && !p.deletedAt);
        if (!src) return { next: prev };
        const isFa = prev.preferences.language === 'fa';
        const copy: Project = {
          ...src,
          id: `proj-${crypto.randomUUID()}`,
          title: `${src.title}${isFa ? ' (کپی)' : ' (Copy)'}`,
          status: 'active',
          archivedAt: null,
          milestones: src.milestones.map((m) => ({
            ...m,
            id: `ms-${crypto.randomUUID().slice(0, 8)}`,
            done: false,
          })),
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, projects: [...prev.projects, copy] },
          mutations: [makeMutation(prev.deviceId, 'projects', copy.id, 'upsert', copy, 0, nowIso)],
          toastText: isFa ? 'پروژه کپی شد.' : 'Project duplicated.',
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const duplicateHabit = useCallback(
    (habitId: string) => {
      mutateStore((prev, nowIso) => {
        const src = prev.habits.find((h) => h.id === habitId && !h.deletedAt);
        if (!src) return { next: prev };
        const isFa = prev.preferences.language === 'fa';
        const copy: Habit = {
          ...src,
          id: `habit-${crypto.randomUUID()}`,
          title: `${src.title}${isFa ? ' (کپی)' : ' (Copy)'}`,
          archivedAt: null,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, habits: [...prev.habits, copy] },
          mutations: [makeMutation(prev.deviceId, 'habits', copy.id, 'upsert', copy, 0, nowIso)],
          toastText: isFa ? 'عادت کپی شد.' : 'Habit duplicated.',
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const duplicateMoneyEntry = useCallback(
    (entryId: string) => {
      mutateStore((prev, nowIso) => {
        const src = prev.moneyEntries.find((m) => m.id === entryId && !m.deletedAt);
        if (!src) return { next: prev };
        const isFa = prev.preferences.language === 'fa';
        const copy: MoneyEntry = {
          ...src,
          id: `money-${crypto.randomUUID()}`,
          title: `${src.title}${isFa ? ' (کپی)' : ' (Copy)'}`,
          date: todayIso(),
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, moneyEntries: [...prev.moneyEntries, copy] },
          mutations: [makeMutation(prev.deviceId, 'moneyEntries', copy.id, 'upsert', copy, 0, nowIso)],
          toastText: isFa ? 'تراکنش کپی شد.' : 'Transaction duplicated.',
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const duplicateClass = useCallback(
    (classId: string) => {
      mutateStore((prev, nowIso) => {
        const src = prev.classes.find((c) => c.id === classId && !c.deletedAt);
        if (!src) return { next: prev };
        const isFa = prev.preferences.language === 'fa';
        const copy: ClassSchedule = {
          ...src,
          id: `cls-${crypto.randomUUID()}`,
          title: `${src.title}${isFa ? ' (کپی)' : ' (Copy)'}`,
          sessions: src.sessions.map((s) => ({ ...s, id: `cs-${crypto.randomUUID().slice(0, 8)}` })),
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, classes: [...prev.classes, copy] },
          mutations: [makeMutation(prev.deviceId, 'classes', copy.id, 'upsert', copy, 0, nowIso)],
          toastText: isFa ? 'کلاس کپی شد.' : 'Class duplicated.',
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const duplicateMedication = useCallback(
    (medicationId: string) => {
      mutateStore((prev, nowIso) => {
        const src = prev.medications.find((m) => m.id === medicationId && !m.deletedAt);
        if (!src) return { next: prev };
        const isFa = prev.preferences.language === 'fa';
        const copy: Medication = {
          ...src,
          id: `med-${crypto.randomUUID()}`,
          name: `${src.name}${isFa ? ' (کپی)' : ' (Copy)'}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, medications: [...prev.medications, copy] },
          mutations: [makeMutation(prev.deviceId, 'medications', copy.id, 'upsert', copy, 0, nowIso)],
          toastText: isFa ? 'دارو کپی شد.' : 'Medication duplicated.',
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const promoteListItemToTask = useCallback(
    (listId: string, itemId: string, scheduledDate: string | null = todayIso()) => {
      mutateStore((prev, nowIso) => {
        const list = prev.reusableLists.find((l) => l.id === listId && !l.deletedAt);
        const item = list?.items.find((it) => it.id === itemId);
        if (!list || !item) return { next: prev };

        const task: Task = {
          id: `task-${crypto.randomUUID()}`,
          title: item.title,
          scheduledDate,
          deadline: null,
          planId: null,
          startTime: null,
          endTime: null,
          estimatedMinutes: 20,
          actualMinutes: 0,
          priority: 'medium',
          isImportant: false,
          isUrgent: false,
          isMainThree: false,
          projectId: null,
          notes: `From list: ${list.title}`,
          status: 'pending',
          kind: 'task',
          bucket: scheduledDate ? 'active' : 'inbox',
          isHardDeadline: false,
          blockedByIds: [],
          links: [],
          attachments: [],
          postponeCount: 0,
          scheduleHistory: [],
          calendarEventId: null,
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

        const updatedList: ReusableList = {
          ...list,
          items: list.items.map((it) => (it.id === itemId ? { ...it, promotedTaskId: task.id } : it)),
          version: list.version + 1,
          updatedAt: nowIso,
        };
        const reusableLists = prev.reusableLists.map((l) => (l.id === list.id ? updatedList : l));
        return {
          next: {
            ...prev,
            tasks: [task, ...prev.tasks],
            reusableLists,
          },
          mutations: [
            makeMutation(prev.deviceId, 'tasks', task.id, 'upsert', task, 0, nowIso),
            makeMutation(prev.deviceId, 'reusableLists', updatedList.id, 'upsert', updatedList, list.version, nowIso),
          ],
          toastText: getTranslations(prev.preferences.language).context.taskCreated(task.title),
        };
      });
    },
    [mutateStore, makeMutation]
  );

  // ---------- Finance, Accounts, Subscriptions & Savings Goals ----------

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

  const confirmScheduledMoneyEntry = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const moneyEntries = prev.moneyEntries.map((m) => {
          if (m.id !== id) return m;
          const u: MoneyEntry = {
            ...m,
            kind: 'fixed',
            confirmed: true,
            date: todayIso(),
            version: m.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'moneyEntries', u.id, 'upsert', u, m.version, nowIso));
          return u;
        });
        return {
          next: { ...prev, moneyEntries },
          mutations: muts,
          toastText: getTranslations(prev.preferences.language).context.moneyRecorded,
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
    (name: string, color: string, monthlyLimit = 0) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      mutateStore((prev, nowIso) => {
        const existing = prev.moneySettings.categories ?? [];
        if (existing.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
          return { next: prev };
        }
        const nextSettings: MoneySettings = {
          ...prev.moneySettings,
          categories: [...existing, { id: `bcat-${crypto.randomUUID().slice(0, 8)}`, name: trimmed, color, monthlyLimit }],
        };
        return {
          next: { ...prev, moneySettings: nextSettings },
          mutations: [makeMutation(prev.deviceId, 'moneySettings', 'singleton', 'upsert', nextSettings, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const addMoneyEntriesBatch = useCallback(
    (entries: Array<Omit<MoneyEntry, 'id' | 'version' | 'updatedAt' | 'deletedAt'>>): number => {
      if (entries.length === 0) return 0;
      mutateStore((prev, nowIso) => {
        const items: MoneyEntry[] = entries.map((entry) => ({
          ...entry,
          id: `mon-${crypto.randomUUID()}`,
          amount: Math.round(entry.amount * 100) / 100,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        }));
        const muts = items.map((item) =>
          makeMutation(prev.deviceId, 'moneyEntries', item.id, 'upsert', item, 0, nowIso)
        );
        return {
          next: { ...prev, moneyEntries: [...items, ...prev.moneyEntries] },
          mutations: muts,
          toastText:
            prev.preferences.language === 'fa'
              ? `${items.length} تراکنش وارد شد.`
              : `Imported ${items.length} transactions.`,
        };
      });
      return entries.length;
    },
    [mutateStore, makeMutation]
  );

  const toggleMoneyPrivacy = useCallback(() => {
    mutateStore((prev, nowIso) => {
      const current = prev.moneySettings.privacy ?? {
        enabled: false,
        hideBalances: true,
        hideAmounts: true,
        hideChartValues: true,
      };
      const nextSettings: MoneySettings = {
        ...prev.moneySettings,
        privacy: { ...current, enabled: !current.enabled },
      };
      return {
        next: { ...prev, moneySettings: nextSettings },
        mutations: [makeMutation(prev.deviceId, 'moneySettings', 'singleton', 'upsert', nextSettings, 1, nowIso)],
      };
    });
  }, [mutateStore, makeMutation]);

  const toggleNoSpendDay = useCallback(
    (dateIso: string) => {
      mutateStore((prev, nowIso) => {
        const planning = prev.moneySettings.planningItems ?? {
          wishlist: [],
          debts: [],
          noSpendDates: [],
        };
        const existing = planning.noSpendDates ?? [];
        const has = existing.includes(dateIso);
        const nextDates = has ? existing.filter((d) => d !== dateIso) : [...existing, dateIso].sort();
        const nextSettings: MoneySettings = {
          ...prev.moneySettings,
          planningItems: { ...planning, noSpendDates: nextDates },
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
    (
      id: string,
      patch: { name?: string; color?: string; monthlyLimit?: number; subcategories?: string[]; rolloverBalance?: number }
    ) => {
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

  const createFinancialAccount = useCallback(
    (input: Omit<FinancialAccount, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const acc: FinancialAccount = {
          ...input,
          id: `acc-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, financialAccounts: [...prev.financialAccounts, acc] },
          mutations: [makeMutation(prev.deviceId, 'financialAccounts', acc.id, 'upsert', acc, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateFinancialAccount = useCallback(
    (id: string, patch: Partial<FinancialAccount>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const financialAccounts = prev.financialAccounts.map((a) => {
          if (a.id !== id) return a;
          const u = { ...a, ...patch, version: a.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'financialAccounts', u.id, 'upsert', u, a.version, nowIso));
          return u;
        });
        return { next: { ...prev, financialAccounts }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteFinancialAccount = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const financialAccounts = prev.financialAccounts.map((a) => {
          if (a.id !== id) return a;
          const u = { ...a, deletedAt: nowIso, version: a.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'financialAccounts', u.id, 'delete', u, a.version, nowIso));
          return u;
        });
        return { next: { ...prev, financialAccounts }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const createSubscription = useCallback(
    (input: Omit<Subscription, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const sub: Subscription = {
          ...input,
          id: `subsc-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, subscriptions: [...prev.subscriptions, sub] },
          mutations: [makeMutation(prev.deviceId, 'subscriptions', sub.id, 'upsert', sub, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateSubscription = useCallback(
    (id: string, patch: Partial<Subscription>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const subscriptions = prev.subscriptions.map((s) => {
          if (s.id !== id) return s;
          const u = { ...s, ...patch, version: s.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'subscriptions', u.id, 'upsert', u, s.version, nowIso));
          return u;
        });
        return { next: { ...prev, subscriptions }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteSubscription = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const subscriptions = prev.subscriptions.map((s) => {
          if (s.id !== id) return s;
          const u = { ...s, deletedAt: nowIso, version: s.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'subscriptions', u.id, 'delete', u, s.version, nowIso));
          return u;
        });
        return { next: { ...prev, subscriptions }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  const createSavingsGoal = useCallback(
    (input: Omit<SavingsGoal, 'id' | 'version' | 'updatedAt' | 'deletedAt'>) => {
      mutateStore((prev, nowIso) => {
        const goal: SavingsGoal = {
          ...input,
          id: `sgoal-${crypto.randomUUID()}`,
          version: 1,
          updatedAt: nowIso,
          deletedAt: null,
        };
        return {
          next: { ...prev, savingsGoals: [...prev.savingsGoals, goal] },
          mutations: [makeMutation(prev.deviceId, 'savingsGoals', goal.id, 'upsert', goal, 0, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateSavingsGoal = useCallback(
    (id: string, patch: Partial<SavingsGoal>) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const savingsGoals = prev.savingsGoals.map((g) => {
          if (g.id !== id) return g;
          const u = { ...g, ...patch, version: g.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'savingsGoals', u.id, 'upsert', u, g.version, nowIso));
          return u;
        });
        return { next: { ...prev, savingsGoals }, mutations: muts };
      });
    },
    [mutateStore, makeMutation]
  );

  const contributeToSavingsGoal = useCallback(
    (goalId: string, amount: number, sourceAccountId?: string | null, note?: string) => {
      const safeAmt = Math.round(Math.max(0, amount) * 100) / 100;
      if (safeAmt <= 0) return;
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const targetGoal = prev.savingsGoals.find((g) => g.id === goalId && !g.deletedAt);
        if (!targetGoal) return { next: prev };

        const savingsGoals = prev.savingsGoals.map((g) => {
          if (g.id !== goalId) return g;
          const u: SavingsGoal = {
            ...g,
            currentAmount: Math.round((g.currentAmount + safeAmt) * 100) / 100,
            version: g.version + 1,
            updatedAt: nowIso,
          };
          muts.push(makeMutation(prev.deviceId, 'savingsGoals', u.id, 'upsert', u, g.version, nowIso));
          return u;
        });

        let moneyEntries = prev.moneyEntries;
        // If user moves money from a source account into a distinct destination savings account, record a transfer (does not alter total assets or inflate expenses)
        if (sourceAccountId && targetGoal.accountId && sourceAccountId !== targetGoal.accountId) {
          const transferEntry: MoneyEntry = {
            id: `mon-${crypto.randomUUID()}`,
            kind: 'transfer',
            title: note?.trim() || targetGoal.title,
            amount: safeAmt,
            currency: targetGoal.currency,
            category: 'Savings',
            date: todayIso(),
            dueDate: null,
            confirmed: true,
            accountId: sourceAccountId,
            toAccountId: targetGoal.accountId,
            projectId: targetGoal.projectId ?? null,
            savingsGoalId: targetGoal.id,
            tagIds: [],
            receiptDataUrl: null,
            receiptName: null,
            recurringMonthly: false,
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          moneyEntries = [transferEntry, ...prev.moneyEntries];
          muts.push(makeMutation(prev.deviceId, 'moneyEntries', transferEntry.id, 'upsert', transferEntry, 0, nowIso));
        }

        return {
          next: { ...prev, savingsGoals, moneyEntries },
          mutations: muts,
          toastText: prev.preferences.language === 'fa' ? 'به هدف پس‌انداز اضافه شد.' : 'Saved toward goal.',
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteSavingsGoal = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const muts: OutboxMutation[] = [];
        const savingsGoals = prev.savingsGoals.map((g) => {
          if (g.id !== id) return g;
          const u = { ...g, deletedAt: nowIso, version: g.version + 1, updatedAt: nowIso };
          muts.push(makeMutation(prev.deviceId, 'savingsGoals', u.id, 'delete', u, g.version, nowIso));
          return u;
        });
        return { next: { ...prev, savingsGoals }, mutations: muts, undoable: true };
      });
    },
    [mutateStore, makeMutation]
  );

  // ---------- Calendar Sync (ICS & Google Calendar) ----------

  const importIcsEvents = useCallback(
    (icsText: string): { imported: number; skippedDuplicates: number } => {
      const parsed = parseICSFileToEvents(icsText);
      let imported = 0;
      let skippedDuplicates = 0;

      mutateStore((prev, nowIso) => {
        const existingUids = new Set(prev.tasks.map((t) => t.calendarEventId).filter(Boolean));
        const additions: Task[] = [];
        const muts: OutboxMutation[] = [];
        for (const ev of parsed) {
          if (existingUids.has(ev.uid)) {
            skippedDuplicates += 1;
            continue;
          }
          imported += 1;
          existingUids.add(ev.uid);
          const task: Task = {
            id: `task-${crypto.randomUUID()}`,
            title: ev.title,
            scheduledDate: ev.scheduledDate,
            deadline: null,
            planId: null,
            startTime: ev.startTime,
            endTime: ev.endTime,
            estimatedMinutes: 60,
            actualMinutes: 0,
            priority: 'medium',
            isImportant: false,
            isUrgent: false,
            isMainThree: false,
            projectId: null,
            notes: ev.notes,
            status: 'pending',
            kind: 'appointment',
            bucket: 'active',
            isHardDeadline: false,
            blockedByIds: [],
            links: [],
            attachments: [],
            postponeCount: 0,
            scheduleHistory: [],
            calendarEventId: ev.uid,
            seriesId: null,
            occurrenceDate: null,
            reminderTime: null,
            protected: true,
            sortOrder: Date.now() + imported * 10,
            tagIds: [],
            archivedAt: null,
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          additions.push(task);
          muts.push(makeMutation(prev.deviceId, 'tasks', task.id, 'upsert', task, 0, nowIso));
        }
        return {
          next: { ...prev, tasks: [...additions, ...prev.tasks] },
          mutations: muts,
          toastText: getTranslations(prev.preferences.language).context.icsImported(imported),
        };
      });

      return { imported, skippedDuplicates };
    },
    [mutateStore, makeMutation]
  );

  const importGoogleCalendarEvents = useCallback(
    (events: GoogleCalendarEventItem[]): { imported: number; updated: number } => {
      let imported = 0;
      let updated = 0;
      mutateStore((prev, nowIso) => {
        const existingByCalId = new Map<string, Task>();
        for (const t of prev.tasks) {
          if (t.calendarEventId && !t.deletedAt) existingByCalId.set(t.calendarEventId, t);
        }

        const muts: OutboxMutation[] = [];
        let nextTasks = [...prev.tasks];

        for (const ev of events) {
          const existing = existingByCalId.get(ev.id);
          if (existing) {
            updated += 1;
            const u: Task = {
              ...existing,
              title: ev.summary,
              scheduledDate: ev.scheduledDate,
              startTime: ev.startTime,
              endTime: ev.endTime,
              notes: ev.description ?? existing.notes,
              version: existing.version + 1,
              updatedAt: nowIso,
            };
            nextTasks = nextTasks.map((t) => (t.id === u.id ? u : t));
            muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, existing.version, nowIso));
          } else {
            imported += 1;
            const task: Task = {
              id: `task-${crypto.randomUUID()}`,
              title: ev.summary,
              scheduledDate: ev.scheduledDate,
              deadline: null,
              planId: null,
              startTime: ev.startTime,
              endTime: ev.endTime,
              estimatedMinutes: 60,
              actualMinutes: 0,
              priority: 'medium',
              isImportant: false,
              isUrgent: false,
              isMainThree: false,
              projectId: null,
              notes: ev.description ?? '',
              status: 'pending',
              kind: 'appointment',
              bucket: 'active',
              isHardDeadline: false,
              blockedByIds: [],
              links: [],
              attachments: [],
              postponeCount: 0,
              scheduleHistory: [],
              calendarEventId: ev.id,
              seriesId: null,
              occurrenceDate: null,
              reminderTime: null,
              protected: true,
              sortOrder: Date.now() + imported * 10,
              tagIds: [],
              archivedAt: null,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            nextTasks = [task, ...nextTasks];
            muts.push(makeMutation(prev.deviceId, 'tasks', task.id, 'upsert', task, 0, nowIso));
          }
        }

        return {
          next: { ...prev, tasks: nextTasks },
          mutations: muts,
          toastText: getTranslations(prev.preferences.language).context.googleCalSynced(imported + updated),
        };
      });
      return { imported, updated };
    },
    [mutateStore, makeMutation]
  );

  const exportTasksToGoogleCalendar = useCallback(
    async (calendarId: string, tasksToExport: Task[]): Promise<{ exported: number; error?: string }> => {
      try {
        let exported = 0;
        const updates: Array<{ taskId: string; eventId: string }> = [];
        for (const t of tasksToExport) {
          if (!t.scheduledDate || t.deletedAt || t.archivedAt) continue;
          const res = await pushTaskToGoogleCalendar(calendarId, t);
          updates.push({ taskId: t.id, eventId: res.eventId });
          exported += 1;
        }
        if (updates.length > 0) {
          const map = new Map(updates.map((u) => [u.taskId, u.eventId]));
          mutateStore((prev, nowIso) => {
            const muts: OutboxMutation[] = [];
            const tasks = prev.tasks.map((t) => {
              const evId = map.get(t.id);
              if (!evId || t.calendarEventId === evId) return t;
              const u = { ...t, calendarEventId: evId, version: t.version + 1, updatedAt: nowIso };
              muts.push(makeMutation(prev.deviceId, 'tasks', u.id, 'upsert', u, t.version, nowIso));
              return u;
            });
            return {
              next: { ...prev, tasks },
              mutations: muts,
              toastText: getTranslations(prev.preferences.language).context.googleCalSynced(exported),
            };
          });
        }
        return { exported };
      } catch (err) {
        return { exported: 0, error: err instanceof Error ? err.message : 'Google Calendar export failed' };
      }
    },
    [mutateStore, makeMutation]
  );

  // ---------- Preferences & Sync ----------

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      mutateStore((prev, nowIso) => {
        const syncedPatch = { ...patch };
        if (syncedPatch.lightAccentColor && !syncedPatch.accentColor) {
          syncedPatch.accentColor = syncedPatch.lightAccentColor;
        } else if (syncedPatch.accentColor && !syncedPatch.lightAccentColor) {
          syncedPatch.lightAccentColor = syncedPatch.accentColor;
        }
        const nextPrefs = { ...prev.preferences, ...syncedPatch };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const saveCustomTheme = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      mutateStore((prev, nowIso) => {
        const theme: SavedTheme = {
          id: `theme-${crypto.randomUUID().slice(0, 8)}`,
          name: trimmed,
          lightPrimary: prev.preferences.primaryColor || '#80B5EF',
          lightAccent: prev.preferences.lightAccentColor || prev.preferences.accentColor || '#193B60',
          darkPrimary: prev.preferences.darkPrimaryColor || '#80B5EF',
          darkAccent: prev.preferences.darkAccentColor || '#FFFFFF',
        };
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          savedThemes: [theme, ...(prev.preferences.savedThemes ?? [])].slice(0, 12),
          appearancePresetId: theme.id,
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
          toastText: prev.preferences.language === 'fa' ? `تم «${trimmed}» ذخیره شد` : `Theme "${trimmed}" saved`,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteCustomTheme = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const nextSaved = (prev.preferences.savedThemes ?? []).filter((th) => th.id !== id);
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          savedThemes: nextSaved,
          appearancePresetId: prev.preferences.appearancePresetId === id ? 'signature_blue' : prev.preferences.appearancePresetId,
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const restoreDefaultAppearance = useCallback(() => {
    mutateStore((prev, nowIso) => {
      const nextPrefs: UserPreferences = {
        ...prev.preferences,
        appearancePresetId: 'signature_blue',
        primaryColor: '#80B5EF',
        lightAccentColor: '#193B60',
        accentColor: '#193B60',
        darkPrimaryColor: '#80B5EF',
        darkAccentColor: '#FFFFFF',
        densityMode: 'compact',
        showBrandCharacter: true,
        interfaceAnimations: true,
        reduceDecorativeMotion: false,
      };
      return {
        next: { ...prev, preferences: nextPrefs },
        mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        toastText: prev.preferences.language === 'fa' ? 'ظاهر پیش‌فرض دِی‌لاین بازیابی شد' : 'Default Dayline appearance restored',
      };
    });
  }, [mutateStore, makeMutation]);

  const toggleFavoriteModule = useCallback(
    (moduleId: string) => {
      mutateStore((prev, nowIso) => {
        const current = prev.preferences.favoriteModules ?? ['inbox', 'focus', 'finance'];
        const exists = current.includes(moduleId);
        const nextFavs = exists ? current.filter((id) => id !== moduleId) : [...current, moduleId];
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          favoriteModules: nextFavs,
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateMoreModules = useCallback(
    (modules: MoreModuleConfig[]) => {
      mutateStore((prev, nowIso) => {
        const list = modules.length > 0 ? modules : DEFAULT_MORE_MODULES;
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          moreModules: list.map((m, idx) => ({ ...m, order: idx })),
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateViewPreferences = useCallback(
    (patch: Partial<ViewPreferences>) => {
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          viewPreferences: { ...prev.preferences.viewPreferences, ...patch },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updatePlannerModules = useCallback(
    (modules: PlannerModuleConfig[]) => {
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          plannerModules: modules.map((m, idx) => ({ ...m, order: idx })),
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const resetPlannerModulesDefault = useCallback(() => {
    mutateStore((prev, nowIso) => {
      const nextPrefs: UserPreferences = {
        ...prev.preferences,
        plannerModules: DEFAULT_PLANNER_MODULES.map((m) => ({ ...m })),
      };
      return {
        next: { ...prev, preferences: nextPrefs },
        mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        toastText: prev.preferences.language === 'fa' ? 'چیدمان برنامه‌ریز به حالت پیش‌فرض بازگشت' : 'Planner layout reset to default',
      };
    });
  }, [mutateStore, makeMutation]);

  const updateHealthSettings = useCallback(
    (patch: Partial<HealthSettings>) => {
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          healthSettings: { ...prev.preferences.healthSettings, ...patch },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateQuickAddPreferences = useCallback(
    (patch: Partial<QuickAddPreferences>) => {
      mutateStore((prev, nowIso) => {
        const cur = prev.preferences.quickAddPreferences ?? DEFAULT_QUICK_ADD_PREFERENCES;
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          quickAddPreferences: { ...cur, ...patch },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const recordQuickAddShortcutUsage = useCallback(
    (type: QuickAddEntityType) => {
      mutateStore((prev, nowIso) => {
        const cur = prev.preferences.quickAddPreferences ?? DEFAULT_QUICK_ADD_PREFERENCES;
        const recent = [type, ...(cur.recentShortcutTypes ?? []).filter((t) => t !== type)].slice(0, 6);
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          quickAddPreferences: { ...cur, recentShortcutTypes: recent },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateDashboardModules = useCallback(
    (modules: DashboardModuleConfig[]) => {
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          dashboardModules: modules.map((m, idx) => ({ ...m, order: idx })),
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const resetDashboardModulesDefault = useCallback(() => {
    mutateStore((prev, nowIso) => {
      const nextPrefs: UserPreferences = {
        ...prev.preferences,
        dashboardModules: DEFAULT_DASHBOARD_MODULES.map((m) => ({ ...m })),
      };
      return {
        next: { ...prev, preferences: nextPrefs },
        mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        toastText: prev.preferences.language === 'fa' ? 'چیدمان صفحه خانه بازنشانی شد' : 'Home layout restored to default',
      };
    });
  }, [mutateStore, makeMutation]);

  const toggleDashboardModuleCollapsed = useCallback(
    (moduleId: string) => {
      mutateStore((prev, nowIso) => {
        const mods = prev.preferences.dashboardModules.map((m) =>
          m.id === moduleId ? { ...m, collapsed: !m.collapsed } : m
        );
        const nextPrefs: UserPreferences = { ...prev.preferences, dashboardModules: mods };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateAssistantDataAccess = useCallback(
    (patch: Partial<AssistantDataAccess>) => {
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          assistantDataAccess: { ...prev.preferences.assistantDataAccess, ...patch },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateAssistantSettings = useCallback(
    (patch: Partial<AssistantSettings>) => {
      mutateStore((prev, nowIso) => {
        const currentSettings: AssistantSettings = prev.preferences.assistantSettings ?? {
          behaviorMode: 'on_demand',
          responseStyle: 'balanced',
          streamingEnabled: true,
          proactiveAlertsEnabled: true,
          autoSuggestMemoryUpdates: false,
        };
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          assistantSettings: {
            ...currentSettings,
            ...patch,
          },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const updateAssistantMemory = useCallback(
    (patch: Partial<AssistantMemory>) => {
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          assistantMemory: { ...prev.preferences.assistantMemory, ...patch },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const upsertAssistantMemoryNote = useCallback(
    (note: { id?: string; label: string; content: string; enabled?: boolean }) => {
      if (!note.content.trim() && !note.label.trim()) return;
      mutateStore((prev, nowIso) => {
        const existing = prev.preferences.assistantMemory.notes ?? [];
        const targetId = note.id ?? `mem-${crypto.randomUUID().slice(0, 8)}`;
        const entry: AssistantMemoryNote = {
          id: targetId,
          label: note.label.trim() || 'Preference',
          content: note.content.trim(),
          enabled: note.enabled ?? true,
          updatedAt: nowIso,
        };
        const exists = existing.some((n) => n.id === targetId);
        const nextNotes = exists ? existing.map((n) => (n.id === targetId ? entry : n)) : [entry, ...existing];
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          assistantMemory: { ...prev.preferences.assistantMemory, notes: nextNotes },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteAssistantMemoryNote = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const nextNotes = (prev.preferences.assistantMemory.notes ?? []).filter((n) => n.id !== id);
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          assistantMemory: { ...prev.preferences.assistantMemory, notes: nextNotes },
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const createAssistantConversation = useCallback(
    (title?: string): string => {
      const id = `conv-${crypto.randomUUID().slice(0, 8)}`;
      mutateStore((prev, nowIso) => {
        const isFa = prev.preferences.language === 'fa';
        const conv: AssistantConversation = {
          id,
          title: title?.trim() || (isFa ? 'گفتگوی جدید' : 'New Conversation'),
          updatedAt: nowIso,
          messages: [],
        };
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          assistantConversations: [conv, ...(prev.preferences.assistantConversations ?? [])].slice(0, 30),
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
      setAssistantActiveConvId(id);
      return id;
    },
    [mutateStore, makeMutation]
  );

  const renameAssistantConversation = useCallback(
    (id: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          assistantConversations: (prev.preferences.assistantConversations ?? []).map((c) =>
            c.id === id ? { ...c, title: trimmed.slice(0, 80), updatedAt: nowIso } : c
          ),
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const deleteAssistantConversation = useCallback(
    (id: string) => {
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          assistantConversations: (prev.preferences.assistantConversations ?? []).filter((c) => c.id !== id),
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const addAssistantMessage = useCallback(
    (
      conversationId: string,
      message: Omit<AssistantMessage, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
    ): string => {
      const msgId = message.id ?? `msg-${crypto.randomUUID().slice(0, 8)}`;
      mutateStore((prev, nowIso) => {
        const msg: AssistantMessage = {
          id: msgId,
          role: message.role,
          content: message.content,
          createdAt: message.createdAt ?? nowIso,
          draftId: message.draftId,
          source: message.source,
          attachments: message.attachments,
          structuredCard: message.structuredCard,
          status: message.status,
          errorDetail: message.errorDetail,
        };
        const convs = prev.preferences.assistantConversations ?? [];
        const hasConv = convs.some((c) => c.id === conversationId);
        const updatedConvs = hasConv
          ? convs.map((c) =>
              c.id === conversationId
                ? {
                    ...c,
                    title:
                      c.messages.length === 0 && msg.role === 'user'
                        ? msg.content.slice(0, 44)
                        : c.title,
                    updatedAt: nowIso,
                    messages: [...c.messages, msg].slice(-50),
                  }
                : c
            )
          : [
              {
                id: conversationId,
                title: msg.role === 'user' ? msg.content.slice(0, 44) : 'Assistant',
                updatedAt: nowIso,
                messages: [msg],
              },
              ...convs,
            ].slice(0, 30);
        const nextPrefs: UserPreferences = { ...prev.preferences, assistantConversations: updatedConvs };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
      return msgId;
    },
    [mutateStore, makeMutation]
  );

  const updateAssistantMessage = useCallback(
    (conversationId: string, messageId: string, patch: Partial<AssistantMessage>) => {
      mutateStore((prev, nowIso) => {
        const updatedConvs = (prev.preferences.assistantConversations ?? []).map((c) =>
          c.id === conversationId
            ? {
                ...c,
                updatedAt: nowIso,
                messages: c.messages.map((m) => (m.id === messageId ? { ...m, ...patch } : m)),
              }
            : c
        );
        const nextPrefs: UserPreferences = { ...prev.preferences, assistantConversations: updatedConvs };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const applyAdjustedDayPlan = useCallback(
    (
      blocks: AssistantAdjustedBlock[],
      dateIso: string,
      opts?: { draftId?: string; conversationId?: string; messageId?: string }
    ) => {
      mutateStore((prev, nowIso) => {
        const isFa = prev.preferences.language === 'fa';
        let nextTasks = [...prev.tasks];
        const newMutations: OutboxMutation[] = [];
        let appliedCount = 0;

        for (const blk of blocks) {
          if (blk.included === false) continue;
          if (blk.action === 'break' || blk.action === 'flexible' || blk.categoryKind === 'rest' || blk.categoryKind === 'flexible') {
            continue;
          }
          const targetDate = blk.scheduledDate || dateIso;
          if (blk.taskId) {
            const target = nextTasks.find((t) => t.id === blk.taskId && !t.deletedAt && !t.archivedAt);
            if (target && !target.protected && target.kind !== 'appointment' && !target.isHardDeadline && target.status === 'pending') {
              const dateChanged = target.scheduledDate && target.scheduledDate !== targetDate;
              const updated: Task = {
                ...target,
                scheduledDate: targetDate,
                startTime: blk.startTime,
                endTime: blk.endTime,
                estimatedMinutes: blk.durationMinutes,
                priority: blk.priority ?? target.priority,
                bucket: 'active',
                postponeCount: dateChanged ? (target.postponeCount ?? 0) + 1 : target.postponeCount,
                scheduleHistory: [
                  ...(target.scheduleHistory ?? []),
                  {
                    at: nowIso,
                    fromDate: target.scheduledDate ?? null,
                    toDate: targetDate,
                    reason: isFa ? 'تنظیم‌شده توسط دستیار هوشمند' : 'Scheduled via AI Assistant',
                  },
                ].slice(-12),
                version: target.version + 1,
                updatedAt: nowIso,
              };
              nextTasks = nextTasks.map((t) => (t.id === updated.id ? updated : t));
              newMutations.push(makeMutation(prev.deviceId, 'tasks', updated.id, 'upsert', updated, target.version, nowIso));
              appliedCount += 1;
            }
          } else {
            const created: Task = {
              id: `task-${crypto.randomUUID()}`,
              title: blk.title.trim() || (isFa ? 'بلوک تمرکز پیشنهادی' : 'Focused work block'),
              scheduledDate: targetDate,
              deadline: null,
              planId: null,
              startTime: blk.startTime,
              endTime: blk.endTime,
              estimatedMinutes: blk.durationMinutes,
              actualMinutes: 0,
              priority: blk.priority ?? 'medium',
              isImportant: blk.priority === 'high' || blk.priority === 'urgent',
              isUrgent: blk.priority === 'urgent',
              isMainThree: false,
              projectId: null,
              notes: blk.reason ? (isFa ? `برنامه دستیار: ${blk.reason}` : `Assistant plan: ${blk.reason}`) : '',
              status: 'pending',
              kind: 'task',
              bucket: 'active',
              isHardDeadline: false,
              blockedByIds: [],
              links: [],
              attachments: [],
              postponeCount: 0,
              scheduleHistory: [],
              calendarEventId: null,
              seriesId: null,
              occurrenceDate: null,
              reminderTime: null,
              protected: false,
              sortOrder: Date.now() + appliedCount * 10,
              tagIds: [],
              archivedAt: null,
              version: 1,
              updatedAt: nowIso,
              deletedAt: null,
            };
            nextTasks = [created, ...nextTasks];
            newMutations.push(makeMutation(prev.deviceId, 'tasks', created.id, 'upsert', created, 0, nowIso));
            appliedCount += 1;
          }
        }

        const nextDrafts = opts?.draftId
          ? prev.aiDrafts.map((d) =>
              d.id === opts.draftId
                ? {
                    ...d,
                    status: 'applied' as const,
                    items: d.items.map((it) => ({ ...it, itemStatus: 'approved' as const })),
                  }
                : d
            )
          : prev.aiDrafts;

        const nextConvs =
          opts?.conversationId && opts?.messageId
            ? (prev.preferences.assistantConversations ?? []).map((c) =>
                c.id === opts.conversationId
                  ? {
                      ...c,
                      updatedAt: nowIso,
                      messages: c.messages.map((m) =>
                        m.id === opts.messageId && m.structuredCard
                          ? {
                              ...m,
                              structuredCard: {
                                ...m.structuredCard,
                                appliedAt: nowIso,
                                adjustedBlocks: blocks,
                              },
                            }
                          : m
                      ),
                    }
                  : c
              )
            : prev.preferences.assistantConversations;

        const nextPrefs: UserPreferences =
          nextConvs !== prev.preferences.assistantConversations
            ? { ...prev.preferences, assistantConversations: nextConvs }
            : prev.preferences;

        if (nextPrefs !== prev.preferences) {
          newMutations.push(makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso));
        }

        const toastText = isFa
          ? `برنامه امروز (${appliedCount} مورد) به برنامه‌ریز اعمال شد`
          : `Adjusted Day (${appliedCount} blocks) applied to Planner`;

        return {
          next: {
            ...prev,
            tasks: nextTasks,
            aiDrafts: nextDrafts,
            preferences: nextPrefs,
          },
          mutations: newMutations,
          toastText,
          undoable: true,
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const markNotificationsRead = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      mutateStore((prev, nowIso) => {
        const merged = Array.from(new Set([...(prev.preferences.notificationsReadIds ?? []), ...ids])).slice(-150);
        const nextPrefs: UserPreferences = { ...prev.preferences, notificationsReadIds: merged };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
        };
      });
    },
    [mutateStore, makeMutation]
  );

  const setAppLockPin = useCallback(
    async (pin: string | null) => {
      let pinHash: string | null = null;
      if (pin && pin.trim()) {
        const raw = `dayline-pin:${pin.trim()}`;
        if (typeof crypto !== 'undefined' && crypto.subtle) {
          const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
          pinHash = Array.from(new Uint8Array(buf))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
        } else {
          pinHash = computeDataChecksum(raw);
        }
      }
      mutateStore((prev, nowIso) => {
        const nextPrefs: UserPreferences = {
          ...prev.preferences,
          appLockEnabled: Boolean(pinHash),
          appLockPinHash: pinHash,
        };
        return {
          next: { ...prev, preferences: nextPrefs },
          mutations: [makeMutation(prev.deviceId, 'preferences', 'singleton', 'upsert', nextPrefs, 1, nowIso)],
          toastText: pinHash
            ? prev.preferences.language === 'fa'
              ? 'قفل امنیتی برنامه فعال شد'
              : 'App PIN lock enabled'
            : prev.preferences.language === 'fa'
              ? 'قفل برنامه غیرفعال شد'
              : 'App PIN lock disabled',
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
          if (target && !target.protected && target.kind !== 'appointment' && !target.isHardDeadline && target.status === 'pending') {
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
            estimatedMinutes: 15,
            sortOrder: Date.now(),
            version: 1,
            updatedAt: nowIso,
            deletedAt: null,
          };
          nextSubtasks = [...nextSubtasks, sub];
          newMutations.push(makeMutation(prev.deviceId, 'subtasks', sub.id, 'upsert', sub, 0, nowIso));
        } else {
          const scheduled = item.scheduledDate ?? todayIso();
          const task: Task = {
            id: `task-${crypto.randomUUID()}`,
            title: item.title,
            scheduledDate: scheduled,
            deadline: null,
            planId: null,
            startTime: item.startTime ?? null,
            endTime: item.endTime ?? null,
            estimatedMinutes: item.estimatedMinutes ?? 30,
            actualMinutes: 0,
            priority: item.priority ?? 'medium',
            isImportant: item.priority === 'high' || item.priority === 'urgent',
            isUrgent: item.priority === 'urgent',
            isMainThree: false,
            projectId: null,
            notes: tr.aiNotePrefix(item.reason),
            status: 'pending',
            kind: 'task',
            bucket: 'active',
            isHardDeadline: false,
            blockedByIds: [],
            links: [],
            attachments: [],
            postponeCount: 0,
            scheduleHistory: [],
            calendarEventId: null,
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

  // ---------- Backup & v30 Migration ----------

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
            actualMinutes: 0,
            priority,
            isImportant: priority === 'high' || priority === 'urgent',
            isUrgent: priority === 'urgent',
            isMainThree: false,
            projectId: null,
            notes: lt.notes ?? '',
            status,
            kind: 'task',
            bucket: lt.date ? 'active' : 'inbox',
            isHardDeadline: false,
            blockedByIds: [],
            links: [],
            attachments: [],
            postponeCount: 0,
            scheduleHistory: [],
            calendarEventId: null,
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
              estimatedMinutes: 15,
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
              description: '',
              lifeAreaId: null,
              color: p.color ?? '#142D50',
              icon: 'folder',
              status: 'active',
              priority: 'medium',
              startDate: null,
              deadline: null,
              milestones: [],
              notes: '',
              links: [],
              budgetLimit: null,
              tagIds: [],
              archivedAt: null,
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
              habitType: 'boolean',
              targetValue: 1,
              unit: '',
              restWeekdays: [],
              tagIds: [],
              color: '#2F6F5E',
              archivedAt: null,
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
            dueDate: null,
            confirmed: true,
            accountId: null,
            toAccountId: null,
            projectId: null,
            tagIds: [],
            receiptDataUrl: null,
            receiptName: null,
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
      googlePendingCreate,
      saveStatus,
      activeTab,
      setActiveTab,
      plannerSection,
      setPlannerSection,
      settingsSection,
      setSettingsSection,
      healthSubsection,
      setHealthSubsection,
      tagsSectionFilter,
      setTagsSectionFilter,
      openPlannerSection,
      openSettingsSection,
      openHealthSection,
      openPlannerTagsManager,
      openInsights,
      detailTarget,
      detailStack,
      openDetail,
      popDetail,
      closeDetail,
      selectedTaskId,
      setSelectedTaskId,
      quickAddOpen,
      setQuickAddOpen,
      quickAddDefaults,
      openQuickAddWithDefaults,
      openQuickAddContextual,
      quickAddSubpanel,
      setQuickAddSubpanel,
      searchOpen,
      setSearchOpen,
      aiModalOpen,
      setAiModalOpen,
      assistantScreenMode,
      setAssistantScreenMode,
      assistantActiveConvId,
      setAssistantActiveConvId,
      assistantLaunchContext,
      openAssistantWithContext,
      clearAssistantLaunchContext,
      onboardingOpen,
      setOnboardingOpen,
      notificationsOpen,
      setNotificationsOpen,
      toast,
      dismissToast,
      undoLast,
      loginAccount,
      registerAccount,
      requestEmailOtp,
      verifyEmailOtpCode,
      signInWithGoogle,
      confirmGoogleCreateAccount,
      cancelGoogleCreateAccount,
      logoutAccount,
      claimLegacyWorkspace,
      saveCloudBackup,
      resetCorruptWorkspace,
      createTask,
      updateTask,
      duplicateTask,
      bulkUpdateTasks,
      setTaskStatus,
      softDeleteTask,
      restoreTask,
      archiveTask,
      moveTaskOrder,
      reorderTasksDrag,
      addTaskDependency,
      removeTaskDependency,
      applyDailyRollover,
      applySmartScheduleProposals,
      applyAdaptiveReschedule,
      addSubtask,
      updateSubtask,
      toggleSubtask,
      deleteSubtask,
      createPlan,
      updatePlan,
      reorderPlans,
      commitMasterPlanBundle,
      applyParentDateChangeWithReschedule,
      duplicatePlan,
      deletePlan,
      createProject,
      updateProject,
      duplicateProject,
      deleteProject,
      restoreProject,
      createTag,
      updateTag,
      deleteTag,
      createSeasonGoal,
      updateSeasonGoal,
      deleteSeasonGoal,
      incrementSeasonGoal,
      applyTemplateToDay,
      createTemplate,
      updateTemplate,
      duplicateTemplate,
      deleteTemplate,
      captureBatchItems,
      createHabit,
      updateHabit,
      duplicateHabit,
      deleteHabit,
      toggleHabitForDate,
      logHabitNumericValue,
      toggleHabitRestDay,
      createRecurrenceSeries,
      skipRecurrenceOccurrence,
      updateRecurrenceWithScope,
      recordFocusSession,
      updateFocusSession,
      deleteFocusSession,
      startFocusTimer,
      pauseFocusTimer,
      resumeFocusTimer,
      resetFocusTimer,
      completeFocusTimer,
      saveReflection,
      deleteReflection,
      createClass,
      updateClass,
      duplicateClass,
      deleteClass,
      upsertClassException,
      createMedication,
      updateMedication,
      duplicateMedication,
      deleteMedication,
      logMedicationDose,
      createExerciseLog,
      updateExerciseLog,
      deleteExerciseLog,
      createMenstrualCycle,
      updateMenstrualCycle,
      deleteMenstrualCycle,
      importHealthData,
      logWater,
      deleteWaterLog,
      createReusableList,
      updateReusableList,
      deleteReusableList,
      toggleReusableListItem,
      resetReusableListChecks,
      duplicateReusableList,
      promoteListItemToTask,
      addMoneyEntry,
      addMoneyEntriesBatch,
      updateMoneyEntry,
      duplicateMoneyEntry,
      deleteMoneyEntry,
      confirmScheduledMoneyEntry,
      updateMoneySettings,
      toggleMoneyPrivacy,
      toggleNoSpendDay,
      addBudgetCategory,
      updateBudgetCategory,
      deleteBudgetCategory,
      createFinancialAccount,
      updateFinancialAccount,
      deleteFinancialAccount,
      createSubscription,
      updateSubscription,
      deleteSubscription,
      createSavingsGoal,
      updateSavingsGoal,
      contributeToSavingsGoal,
      deleteSavingsGoal,
      importIcsEvents,
      importGoogleCalendarEvents,
      exportTasksToGoogleCalendar,
      updatePreferences,
      updateQuickAddPreferences,
      recordQuickAddShortcutUsage,
      saveCustomTheme,
      deleteCustomTheme,
      restoreDefaultAppearance,
      toggleFavoriteModule,
      updateMoreModules,
      updateViewPreferences,
      updateDashboardModules,
      resetDashboardModulesDefault,
      toggleDashboardModuleCollapsed,
      updatePlannerModules,
      resetPlannerModulesDefault,
      updateHealthSettings,
      updateAssistantDataAccess,
      updateAssistantSettings,
      updateAssistantMemory,
      upsertAssistantMemoryNote,
      deleteAssistantMemoryNote,
      createAssistantConversation,
      renameAssistantConversation,
      deleteAssistantConversation,
      addAssistantMessage,
      updateAssistantMessage,
      applyAdjustedDayPlan,
      markNotificationsRead,
      setAppLockPin,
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
      googlePendingCreate,
      saveStatus,
      activeTab,
      setActiveTab,
      plannerSection,
      setPlannerSection,
      settingsSection,
      setSettingsSection,
      healthSubsection,
      tagsSectionFilter,
      openPlannerSection,
      openSettingsSection,
      openHealthSection,
      openPlannerTagsManager,
      openInsights,
      detailTarget,
      detailStack,
      openDetail,
      popDetail,
      closeDetail,
      selectedTaskId,
      setSelectedTaskId,
      quickAddOpen,
      setQuickAddOpen,
      quickAddDefaults,
      openQuickAddWithDefaults,
      openQuickAddContextual,
      quickAddSubpanel,
      setQuickAddSubpanel,
      searchOpen,
      aiModalOpen,
      setAiModalOpen,
      assistantScreenMode,
      setAssistantScreenMode,
      assistantActiveConvId,
      assistantLaunchContext,
      openAssistantWithContext,
      clearAssistantLaunchContext,
      onboardingOpen,
      notificationsOpen,
      toast,
      dismissToast,
      undoLast,
      loginAccount,
      registerAccount,
      requestEmailOtp,
      verifyEmailOtpCode,
      signInWithGoogle,
      confirmGoogleCreateAccount,
      cancelGoogleCreateAccount,
      logoutAccount,
      claimLegacyWorkspace,
      saveCloudBackup,
      resetCorruptWorkspace,
      createTask,
      updateTask,
      duplicateTask,
      bulkUpdateTasks,
      setTaskStatus,
      softDeleteTask,
      restoreTask,
      archiveTask,
      moveTaskOrder,
      reorderTasksDrag,
      addTaskDependency,
      removeTaskDependency,
      applyDailyRollover,
      applySmartScheduleProposals,
      applyAdaptiveReschedule,
      addSubtask,
      updateSubtask,
      toggleSubtask,
      deleteSubtask,
      createPlan,
      updatePlan,
      reorderPlans,
      commitMasterPlanBundle,
      applyParentDateChangeWithReschedule,
      duplicatePlan,
      deletePlan,
      createProject,
      updateProject,
      duplicateProject,
      deleteProject,
      restoreProject,
      createTag,
      updateTag,
      deleteTag,
      createSeasonGoal,
      updateSeasonGoal,
      deleteSeasonGoal,
      incrementSeasonGoal,
      applyTemplateToDay,
      createTemplate,
      updateTemplate,
      duplicateTemplate,
      deleteTemplate,
      captureBatchItems,
      createHabit,
      updateHabit,
      duplicateHabit,
      deleteHabit,
      toggleHabitForDate,
      logHabitNumericValue,
      toggleHabitRestDay,
      createRecurrenceSeries,
      skipRecurrenceOccurrence,
      updateRecurrenceWithScope,
      recordFocusSession,
      updateFocusSession,
      deleteFocusSession,
      startFocusTimer,
      pauseFocusTimer,
      resumeFocusTimer,
      resetFocusTimer,
      completeFocusTimer,
      saveReflection,
      deleteReflection,
      createClass,
      updateClass,
      duplicateClass,
      deleteClass,
      upsertClassException,
      createMedication,
      updateMedication,
      duplicateMedication,
      deleteMedication,
      logMedicationDose,
      createExerciseLog,
      updateExerciseLog,
      deleteExerciseLog,
      createMenstrualCycle,
      updateMenstrualCycle,
      deleteMenstrualCycle,
      importHealthData,
      logWater,
      deleteWaterLog,
      createReusableList,
      updateReusableList,
      deleteReusableList,
      toggleReusableListItem,
      resetReusableListChecks,
      duplicateReusableList,
      promoteListItemToTask,
      addMoneyEntry,
      addMoneyEntriesBatch,
      updateMoneyEntry,
      duplicateMoneyEntry,
      deleteMoneyEntry,
      confirmScheduledMoneyEntry,
      updateMoneySettings,
      toggleMoneyPrivacy,
      toggleNoSpendDay,
      addBudgetCategory,
      updateBudgetCategory,
      deleteBudgetCategory,
      createFinancialAccount,
      updateFinancialAccount,
      deleteFinancialAccount,
      createSubscription,
      updateSubscription,
      deleteSubscription,
      createSavingsGoal,
      updateSavingsGoal,
      contributeToSavingsGoal,
      deleteSavingsGoal,
      importIcsEvents,
      importGoogleCalendarEvents,
      exportTasksToGoogleCalendar,
      updatePreferences,
      updateQuickAddPreferences,
      recordQuickAddShortcutUsage,
      saveCustomTheme,
      deleteCustomTheme,
      restoreDefaultAppearance,
      toggleFavoriteModule,
      updateMoreModules,
      updateViewPreferences,
      updateDashboardModules,
      resetDashboardModulesDefault,
      toggleDashboardModuleCollapsed,
      updatePlannerModules,
      resetPlannerModulesDefault,
      updateHealthSettings,
      updateAssistantDataAccess,
      updateAssistantSettings,
      updateAssistantMemory,
      upsertAssistantMemoryNote,
      deleteAssistantMemoryNote,
      createAssistantConversation,
      renameAssistantConversation,
      deleteAssistantConversation,
      addAssistantMessage,
      updateAssistantMessage,
      applyAdjustedDayPlan,
      markNotificationsRead,
      setAppLockPin,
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
