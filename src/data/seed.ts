import { addDaysIso, todayIso } from '../core/calendar';
import { DEFAULT_BUDGET_CATEGORIES, getMonthBoundsIso } from '../core/planner';
import {
  DEFAULT_DASHBOARD_MODULES,
  DEFAULT_MORE_MODULES,
  DEFAULT_PLANNER_MODULES,
  DEFAULT_QUICK_ADD_PREFERENCES,
  type DaylineStore,
} from '../schema/dayline';

export function createEmptyWorkspaceStore(deviceId = 'dev-web-primary'): DaylineStore {
  const today = todayIso();
  const nowIso = new Date().toISOString();
  const monthBounds = getMonthBoundsIso(today);

  return {
    schemaVersion: 2,
    seq: 0,
    deviceId,
    lastSyncedAt: null,
    preferences: {
      language: 'en',
      primaryCalendar: 'gregorian',
      showDualDates: true,
      digitStyle: 'latin',
      firstDayOfWeek: 'monday',
      dailyCapacityMinutes: 360,
      dailyCapacityTasks: 7,
      displayName: 'Dayline',
      themeMode: 'system',
      accentColor: '#193B60',
      primaryColor: '#80B5EF',
      lightAccentColor: '#193B60',
      darkPrimaryColor: '#80B5EF',
      darkAccentColor: '#FFFFFF',
      appearancePresetId: 'signature_blue',
      savedThemes: [],
      showBrandCharacter: true,
      interfaceAnimations: true,
      favoriteModules: ['inbox', 'focus', 'finance'],
      moreModules: DEFAULT_MORE_MODULES.map((m) => ({ ...m })),
      densityMode: 'compact',
      reduceDecorativeMotion: false,
      onboardingCompleted: true,
      appLockEnabled: false,
      appLockPinHash: null,
      notificationsReadIds: [],
      swipeActionsEnabled: true,
      swipeRightAction: 'complete',
      swipeLeftAction: 'actions',
      workStartHour: 6,
      workEndHour: 23,
      breakMinutesBetweenTasks: 10,
      holidayRegion: 'global',
      deadlineHorizonDays: 7,
      defaultFocusWorkMinutes: 25,
      defaultFocusBreakMinutes: 5,
      reviewPromptEnabled: true,
      googleCalendarAutoSync: false,
      googleCalendarSelectedId: 'primary',
      lastRolloverCheckedDate: today,
      dashboardModules: DEFAULT_DASHBOARD_MODULES.map((m) => ({ ...m })),
      plannerModules: DEFAULT_PLANNER_MODULES.map((m) => ({ ...m })),
      viewPreferences: {
        masterPlannerMode: 'tree',
        masterPlannerPeriodLevel: 'monthly',
        expandedPlanIds: [],
        focusedPlanId: null,
        calendarMode: 'month',
        analyticsTab: 'overview',
        analyticsPreset: 'this_month',
        analyticsCustomStart: null,
        analyticsCustomEnd: null,
        completedVisibility: 'collapse_completed',
        todaySortMode: 'priority',
        inboxSortMode: 'priority',
        projectSortMode: 'priority',
      },
      healthSettings: {
        cycleTrackingEnabled: false,
        averageCycleLengthDays: 28,
        averagePeriodLengthDays: 5,
        showCycleOnCalendar: true,
        showCyclePredictions: true,
        hideCycleDetailsPrivacy: false,
        healthKitBridgeNoteSeen: false,
        hydrationGoalMl: null,
      },
      assistantDataAccess: {
        tasks: true,
        calendar: true,
        projects: true,
        goals: true,
        habits: true,
        focus: true,
        analytics: true,
        health: false,
        finance: false,
      },
      assistantSettings: {
        behaviorMode: 'on_demand',
        responseStyle: 'balanced',
        streamingEnabled: true,
        proactiveAlertsEnabled: true,
        autoSuggestMemoryUpdates: false,
      },
      assistantMemory: {
        sleepTime: '23:30',
        wakeTime: '07:30',
        workHoursLabel: '09:00–17:30',
        peakFocusWindow: 'morning',
        restDays: [5],
        shortTermGoals: [],
        longTermGoals: [],
        recurringConcerns: [],
        notes: [],
      },
      assistantConversations: [],
      quickAddPreferences: {
        ...DEFAULT_QUICK_ADD_PREFERENCES,
        pinnedShortcuts: [...DEFAULT_QUICK_ADD_PREFERENCES.pinnedShortcuts],
        recentShortcutTypes: [...DEFAULT_QUICK_ADD_PREFERENCES.recentShortcutTypes],
        favoriteTemplateIds: [],
        continuousAddCarryOver: { ...DEFAULT_QUICK_ADD_PREFERENCES.continuousAddCarryOver },
      },
    },
    lifeAreas: [],
    projects: [],
    tags: [],
    plans: [],
    tasks: [],
    subtasks: [],
    habits: [],
    habitLogs: [],
    recurrenceSeries: [],
    recurrenceExceptions: [],
    templates: [],
    focusSessions: [],
    activeFocusTimer: null,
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
    moneySettings: {
      currency: 'USD',
      reportingCurrency: 'USD',
      exchangeRates: {
        USD: 1,
        EUR: 0.92,
        GBP: 0.79,
        CAD: 1.38,
        AED: 3.67,
        TRY: 34.5,
        TOMAN: 70000,
        IRT: 70000,
        IRR: 700000,
      },
      monthlyBudget: 0,
      budgetStart: monthBounds.start,
      budgetEnd: monthBounds.end,
      categories: DEFAULT_BUDGET_CATEGORIES.map((c) => ({ ...c, monthlyLimit: 0 })),
    },
    financialAccounts: [],
    subscriptions: [],
    savingsGoals: [],
    moneyEntries: [],
    aiDrafts: [],
    outbox: [],
    conflicts: [],
    devices: [
      { id: deviceId, name: 'Current Web Browser', platform: 'web', lastSyncAt: nowIso },
    ],
  };
}

const SEED_LIFE_AREA_IDS = new Set(['area-career', 'area-health', 'area-finance']);
const SEED_PROJECT_IDS = new Set(['proj-dayline', 'proj-wellness']);
const SEED_TAG_IDS = new Set(['tag-deep', 'tag-design', 'tag-quick', 'tag-bills']);
const SEED_PLAN_IDS = new Set(['plan-y1405', 'plan-m9', 'plan-w-cur']);
const SEED_TASK_IDS = new Set([
  'task-main-1',
  'task-main-2',
  'task-main-3',
  'task-today-4',
  'task-overdue-1',
  'task-inbox-1',
  'task-inbox-2',
  'task-wontdo-1',
]);
const SEED_SUBTASK_IDS = new Set(['sub-1', 'sub-2', 'sub-3']);
const SEED_HABIT_IDS = new Set(['hab-water', 'hab-read', 'hab-review']);
const SEED_RECURRENCE_IDS = new Set(['rec-weekly-plan']);
const SEED_TEMPLATE_IDS = new Set(['tpl-morning', 'tpl-weekly-review']);
const SEED_FOCUS_IDS = new Set(['foc-1', 'foc-2']);
const SEED_SEASON_IDS = new Set(['season-autumn-2026']);
const SEED_SEASON_GOAL_IDS = new Set(['sg-1', 'sg-2']);
const SEED_CLASS_IDS = new Set(['cls-design-systems']);
const SEED_MED_IDS = new Set(['med-vitd']);
const SEED_EXERCISE_IDS = new Set(['ex-walk-1']);
const SEED_LIST_IDS = new Set(['list-travel', 'list-groceries']);
const SEED_ACCOUNT_IDS = new Set(['acc-checking', 'acc-savings']);
const SEED_SUBSCRIPTION_IDS = new Set(['sub-cloud']);
const SEED_SAVINGS_GOAL_IDS = new Set(['sav-emergency']);
const SEED_MONEY_ENTRY_IDS = new Set(['mon-1', 'mon-2', 'mon-3', 'mon-4', 'mon-5', 'mon-6', 'mon-7']);
const SEED_REFLECTION_WINS = 'Completed dual calendar engine and passed all unit tests.';
const SEED_SHORT_TERM_GOAL = 'Ship Dayline 2.0 cleanly';
const SEED_LONG_TERM_GOAL = 'Build calm, sustainable daily consistency';

function filterUntouchedSeed<T extends { id: string; version?: number }>(
  items: T[],
  seedIds: Set<string>,
  onRemoved: () => void
): T[] {
  const next = items.filter((item) => !((item.version ?? 1) === 1 && seedIds.has(item.id)));
  if (next.length !== items.length) onRemoved();
  return next;
}

export function stripUntouchedSeedRecords(store: DaylineStore): { store: DaylineStore; changed: boolean } {
  let changed = false;
  const markChanged = () => {
    changed = true;
  };

  const lifeAreas = filterUntouchedSeed(store.lifeAreas, SEED_LIFE_AREA_IDS, markChanged);
  const projects = filterUntouchedSeed(store.projects, SEED_PROJECT_IDS, markChanged);
  const tags = filterUntouchedSeed(store.tags, SEED_TAG_IDS, markChanged);
  const plans = filterUntouchedSeed(store.plans, SEED_PLAN_IDS, markChanged);
  const recurrenceSeries = filterUntouchedSeed(store.recurrenceSeries, SEED_RECURRENCE_IDS, markChanged);
  const tasks = store.tasks.filter((t) => {
    const isUntouchedSeedTask =
      (t.version ?? 1) === 1 &&
      (SEED_TASK_IDS.has(t.id) || (t.seriesId === 'rec-weekly-plan' && t.title === 'Weekly review & Inbox zero'));
    if (isUntouchedSeedTask) {
      markChanged();
      return false;
    }
    return true;
  });
  const subtasks = filterUntouchedSeed(store.subtasks, SEED_SUBTASK_IDS, markChanged);
  const habits = filterUntouchedSeed(store.habits, SEED_HABIT_IDS, markChanged);
  const habitLogs = store.habitLogs.filter((l) => {
    const isUntouchedSeedLog =
      (l.version ?? 1) === 1 &&
      (l.id.startsWith('hlog-hab-water-') || l.id.startsWith('hlog-hab-read-') || l.id.startsWith('hlog-hab-review-'));
    if (isUntouchedSeedLog) {
      markChanged();
      return false;
    }
    return true;
  });
  const templates = filterUntouchedSeed(store.templates, SEED_TEMPLATE_IDS, markChanged);
  const focusSessions = filterUntouchedSeed(store.focusSessions, SEED_FOCUS_IDS, markChanged);
  const reflections = store.reflections.filter((r) => {
    const isUntouchedSeedReflection =
      (r.version ?? 1) === 1 &&
      r.id.startsWith('ref-') &&
      r.wins === SEED_REFLECTION_WINS &&
      r.mood === 'Calm & Focused';
    if (isUntouchedSeedReflection) {
      markChanged();
      return false;
    }
    return true;
  });
  const seasons = filterUntouchedSeed(store.seasons, SEED_SEASON_IDS, markChanged);
  const seasonGoals = filterUntouchedSeed(store.seasonGoals, SEED_SEASON_GOAL_IDS, markChanged);
  const classes = filterUntouchedSeed(store.classes, SEED_CLASS_IDS, markChanged);
  const medications = filterUntouchedSeed(store.medications, SEED_MED_IDS, markChanged);
  const exerciseLogs = filterUntouchedSeed(store.exerciseLogs, SEED_EXERCISE_IDS, markChanged);
  const reusableLists = filterUntouchedSeed(store.reusableLists, SEED_LIST_IDS, markChanged);
  const financialAccounts = filterUntouchedSeed(store.financialAccounts, SEED_ACCOUNT_IDS, markChanged);
  const subscriptions = filterUntouchedSeed(store.subscriptions, SEED_SUBSCRIPTION_IDS, markChanged);
  const savingsGoals = filterUntouchedSeed(store.savingsGoals, SEED_SAVINGS_GOAL_IDS, markChanged);
  const moneyEntries = filterUntouchedSeed(store.moneyEntries, SEED_MONEY_ENTRY_IDS, markChanged);

  const memory = store.preferences.assistantMemory;
  const cleanShort = (memory.shortTermGoals ?? []).filter((g) => g !== SEED_SHORT_TERM_GOAL);
  const cleanLong = (memory.longTermGoals ?? []).filter((g) => g !== SEED_LONG_TERM_GOAL);
  if (cleanShort.length !== (memory.shortTermGoals ?? []).length || cleanLong.length !== (memory.longTermGoals ?? []).length) {
    changed = true;
  }

  let nextMoneySettings = store.moneySettings;
  if (
    moneyEntries.length === 0 &&
    financialAccounts.length === 0 &&
    subscriptions.length === 0 &&
    savingsGoals.length === 0
  ) {
    let budgetChanged = false;
    const nextBudget = nextMoneySettings.monthlyBudget === 4500 ? (budgetChanged = true, 0) : nextMoneySettings.monthlyBudget;
    const nextCategories = (nextMoneySettings.categories ?? []).map((cat) => {
      if ((cat.name === 'Housing' && cat.monthlyLimit === 2000) || (cat.name === 'Groceries' && cat.monthlyLimit === 600)) {
        budgetChanged = true;
        return { ...cat, monthlyLimit: 0 };
      }
      return cat;
    });
    if (budgetChanged) {
      changed = true;
      nextMoneySettings = {
        ...nextMoneySettings,
        monthlyBudget: nextBudget,
        categories: nextCategories,
      };
    }
  }

  const nextPreferences = {
    ...store.preferences,
    assistantMemory: {
      ...memory,
      shortTermGoals: cleanShort,
      longTermGoals: cleanLong,
    },
  };

  if (!changed) return { store, changed: false };

  return {
    changed: true,
    store: {
      ...store,
      lifeAreas,
      projects,
      tags,
      plans,
      recurrenceSeries,
      tasks,
      subtasks,
      habits,
      habitLogs,
      templates,
      focusSessions,
      reflections,
      seasons,
      seasonGoals,
      classes,
      medications,
      exerciseLogs,
      reusableLists,
      financialAccounts,
      subscriptions,
      savingsGoals,
      moneyEntries,
      moneySettings: nextMoneySettings,
      preferences: nextPreferences,
    },
  };
}

// Test fixture store (used strictly by core unit tests)
export function createInitialSeedStore(deviceId = 'dev-web-primary'): DaylineStore {
  const today = todayIso();
  const yesterday = addDaysIso(today, -1);
  const twoDaysAgo = addDaysIso(today, -2);
  const tomorrow = addDaysIso(today, 1);
  const inThreeDays = addDaysIso(today, 3);
  const inFiveDays = addDaysIso(today, 5);
  const nowIso = new Date().toISOString();
  const monthBounds = getMonthBoundsIso(today);
  const budgetStart = twoDaysAgo < monthBounds.start ? twoDaysAgo : monthBounds.start;
  const todayDow = new Date(`${today}T12:00:00Z`).getUTCDay();

  return {
    schemaVersion: 2,
    seq: 1,
    deviceId,
    lastSyncedAt: nowIso,
    preferences: {
      language: 'en',
      primaryCalendar: 'gregorian',
      showDualDates: true,
      digitStyle: 'latin',
      firstDayOfWeek: 'monday',
      dailyCapacityMinutes: 360,
      dailyCapacityTasks: 7,
      displayName: 'Dayline Personal',
      themeMode: 'system',
      accentColor: '#193B60',
      primaryColor: '#80B5EF',
      lightAccentColor: '#193B60',
      darkPrimaryColor: '#80B5EF',
      darkAccentColor: '#FFFFFF',
      appearancePresetId: 'signature_blue',
      savedThemes: [],
      showBrandCharacter: true,
      interfaceAnimations: true,
      favoriteModules: ['inbox', 'focus', 'finance'],
      moreModules: DEFAULT_MORE_MODULES.map((m) => ({ ...m })),
      densityMode: 'compact',
      reduceDecorativeMotion: false,
      onboardingCompleted: true,
      appLockEnabled: false,
      appLockPinHash: null,
      notificationsReadIds: [],
      swipeActionsEnabled: true,
      swipeRightAction: 'complete',
      swipeLeftAction: 'actions',
      workStartHour: 6,
      workEndHour: 23,
      breakMinutesBetweenTasks: 10,
      holidayRegion: 'global',
      deadlineHorizonDays: 7,
      defaultFocusWorkMinutes: 25,
      defaultFocusBreakMinutes: 5,
      reviewPromptEnabled: true,
      googleCalendarAutoSync: false,
      googleCalendarSelectedId: 'primary',
      lastRolloverCheckedDate: today,
      dashboardModules: DEFAULT_DASHBOARD_MODULES,
      plannerModules: DEFAULT_PLANNER_MODULES,
      viewPreferences: {
        masterPlannerMode: 'tree',
        masterPlannerPeriodLevel: 'monthly',
        expandedPlanIds: [],
        focusedPlanId: null,
        calendarMode: 'month',
        analyticsTab: 'overview',
        analyticsPreset: 'this_month',
        analyticsCustomStart: null,
        analyticsCustomEnd: null,
        completedVisibility: 'collapse_completed',
        todaySortMode: 'priority',
        inboxSortMode: 'priority',
        projectSortMode: 'priority',
      },
      healthSettings: {
        cycleTrackingEnabled: false,
        averageCycleLengthDays: 28,
        averagePeriodLengthDays: 5,
        showCycleOnCalendar: true,
        showCyclePredictions: true,
        hideCycleDetailsPrivacy: false,
        healthKitBridgeNoteSeen: false,
        hydrationGoalMl: null,
      },
      assistantDataAccess: {
        tasks: true,
        calendar: true,
        projects: true,
        goals: true,
        habits: true,
        focus: true,
        analytics: true,
        health: false,
        finance: false,
      },
      assistantSettings: {
        behaviorMode: 'on_demand',
        responseStyle: 'balanced',
        streamingEnabled: true,
        proactiveAlertsEnabled: true,
        autoSuggestMemoryUpdates: false,
      },
      assistantMemory: {
        sleepTime: '23:30',
        wakeTime: '07:30',
        workHoursLabel: '09:00–17:30',
        peakFocusWindow: 'morning',
        restDays: [5],
        shortTermGoals: ['Ship Dayline 2.0 cleanly'],
        longTermGoals: ['Build calm, sustainable daily consistency'],
        recurringConcerns: [],
        notes: [],
      },
      assistantConversations: [],
      quickAddPreferences: {
        ...DEFAULT_QUICK_ADD_PREFERENCES,
        pinnedShortcuts: [...DEFAULT_QUICK_ADD_PREFERENCES.pinnedShortcuts],
        recentShortcutTypes: [...DEFAULT_QUICK_ADD_PREFERENCES.recentShortcutTypes],
        favoriteTemplateIds: [],
        continuousAddCarryOver: { ...DEFAULT_QUICK_ADD_PREFERENCES.continuousAddCarryOver },
      },
    },
    lifeAreas: [
      { id: 'area-career', title: 'Work & Product', color: '#142D50', version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'area-health', title: 'Health & Energy', color: '#2F6F5E', version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'area-finance', title: 'Finance & Growth', color: '#B4693E', version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    projects: [
      {
        id: 'proj-dayline',
        title: 'Dayline v2 Launch',
        description: 'Deliver the unified navy design system, scheduler, and sync reliability.',
        lifeAreaId: 'area-career',
        color: '#142D50',
        icon: 'rocket',
        status: 'active',
        priority: 'high',
        startDate: twoDaysAgo,
        deadline: inFiveDays,
        milestones: [
          { id: 'ms-1', title: 'Complete core engine tests', date: today, done: true },
          { id: 'ms-2', title: 'Deploy production build', date: inFiveDays, done: false },
        ],
        notes: 'Keep mobile navigation under 5 primary slots.',
        links: [{ id: 'lnk-1', label: 'Architecture Spec', url: 'https://dayline.app/docs' }],
        budgetLimit: 1200,
        tagIds: ['tag-deep'],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'proj-wellness',
        title: 'Autumn Wellness Routine',
        description: 'Consistent hydration, evening walks, and sleep hygiene.',
        lifeAreaId: 'area-health',
        color: '#2F6F5E',
        icon: 'heart',
        status: 'active',
        priority: 'medium',
        startDate: twoDaysAgo,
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
      },
    ],
    tags: [
      { id: 'tag-deep', name: 'Deep Work', parentId: null, color: '#142D50', section: 'tasks', version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'tag-design', name: 'UI Design', parentId: 'tag-deep', color: '#27466B', section: 'projects', version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'tag-quick', name: 'Quick Win', parentId: null, color: '#2F6F5E', section: 'all', version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'tag-bills', name: 'Fixed Bills', parentId: null, color: '#B4693E', section: 'budget', version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    plans: [
      {
        id: 'plan-y1405',
        level: 'yearly',
        parentId: null,
        title: '2026–2027 Annual Goals — Focus, Finance & Health',
        description: 'Core yearly roadmap connecting weekly execution with long-term goals.',
        goalIds: ['sg-1', 'sg-2'],
        startDate: '2026-03-21',
        endDate: '2027-03-20',
        deadline: '2027-03-20',
        calendarSystem: 'gregorian',
        status: 'active',
        sortOrder: 1000,
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'plan-m9',
        level: 'monthly',
        parentId: 'plan-y1405',
        title: 'Monthly Milestone — Ship Stable Offline PWA',
        description: '',
        goalIds: ['sg-1'],
        startDate: addDaysIso(today, -10),
        endDate: addDaysIso(today, 20),
        deadline: inFiveDays,
        calendarSystem: 'gregorian',
        status: 'active',
        sortOrder: 1000,
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'plan-w-cur',
        level: 'weekly',
        parentId: 'plan-m9',
        title: 'Weekly Sprint — Dual Calendar Core & Sync Engine',
        description: '',
        goalIds: [],
        startDate: twoDaysAgo,
        endDate: addDaysIso(today, 4),
        deadline: inThreeDays,
        calendarSystem: 'gregorian',
        status: 'active',
        sortOrder: 1000,
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    tasks: [
      {
        id: 'task-main-1',
        title: 'Finalize offline-first sync queue architecture',
        scheduledDate: today,
        deadline: tomorrow,
        planId: 'plan-w-cur',
        startTime: '09:30',
        endTime: '11:00',
        estimatedMinutes: 90,
        actualMinutes: 25,
        priority: 'urgent',
        isImportant: true,
        isUrgent: true,
        isMainThree: true,
        projectId: 'proj-dayline',
        notes: 'Verify Outbox queue states and sync indicator in sidebar.',
        status: 'pending',
        kind: 'task',
        bucket: 'active',
        isHardDeadline: true,
        blockedByIds: [],
        links: [],
        attachments: [],
        postponeCount: 0,
        scheduleHistory: [],
        calendarEventId: null,
        seriesId: null,
        occurrenceDate: null,
        reminderTime: '09:15',
        protected: true,
        sortOrder: 100,
        tagIds: ['tag-deep', 'tag-design'],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'task-main-2',
        title: 'Verify Solar Hijri & Gregorian conversion accuracy',
        scheduledDate: today,
        deadline: inThreeDays,
        planId: 'plan-w-cur',
        startTime: '11:30',
        endTime: '12:30',
        estimatedMinutes: 60,
        actualMinutes: 60,
        priority: 'high',
        isImportant: true,
        isUrgent: false,
        isMainThree: true,
        projectId: 'proj-dayline',
        notes: 'Test leap year 1403 and Esfand 30 edge cases.',
        status: 'done',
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
        sortOrder: 200,
        tagIds: ['tag-deep'],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'task-main-3',
        title: 'Log recurring monthly bills in Finance module',
        scheduledDate: today,
        deadline: null,
        planId: 'plan-m9',
        startTime: '16:00',
        endTime: '16:45',
        estimatedMinutes: 45,
        actualMinutes: 0,
        priority: 'high',
        isImportant: true,
        isUrgent: true,
        isMainThree: true,
        projectId: null,
        notes: '',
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
        reminderTime: '15:45',
        protected: false,
        sortOrder: 300,
        tagIds: ['tag-quick'],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'task-today-4',
        title: '30-minute evening walk without phone',
        scheduledDate: today,
        deadline: null,
        planId: null,
        startTime: '18:00',
        endTime: '18:30',
        estimatedMinutes: 30,
        actualMinutes: 0,
        priority: 'medium',
        isImportant: true,
        isUrgent: false,
        isMainThree: false,
        projectId: 'proj-wellness',
        notes: '',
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
        sortOrder: 400,
        tagIds: [],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'task-overdue-1',
        title: 'Send sample backup JSON for v30 migration test',
        scheduledDate: yesterday,
        deadline: yesterday,
        planId: 'plan-w-cur',
        startTime: null,
        endTime: null,
        estimatedMinutes: 40,
        actualMinutes: 0,
        priority: 'high',
        isImportant: true,
        isUrgent: true,
        isMainThree: false,
        projectId: 'proj-dayline',
        notes: 'Review record counts and duplicate detection before applying.',
        status: 'pending',
        kind: 'task',
        bucket: 'active',
        isHardDeadline: false,
        blockedByIds: [],
        links: [],
        attachments: [],
        postponeCount: 1,
        scheduleHistory: [],
        calendarEventId: null,
        seriesId: null,
        occurrenceDate: null,
        reminderTime: null,
        protected: false,
        sortOrder: 500,
        tagIds: ['tag-deep'],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'task-inbox-1',
        title: 'Organize winter reading list books',
        scheduledDate: null,
        deadline: null,
        planId: null,
        startTime: null,
        endTime: null,
        estimatedMinutes: 25,
        actualMinutes: 0,
        priority: 'low',
        isImportant: false,
        isUrgent: false,
        isMainThree: false,
        projectId: null,
        notes: 'In Inbox to schedule for the weekend.',
        status: 'pending',
        kind: 'task',
        bucket: 'inbox',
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
        sortOrder: 600,
        tagIds: ['tag-quick'],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'task-inbox-2',
        title: 'Compare cloud hosting subscription tiers',
        scheduledDate: null,
        deadline: inFiveDays,
        planId: null,
        startTime: null,
        endTime: null,
        estimatedMinutes: 20,
        actualMinutes: 0,
        priority: 'medium',
        isImportant: false,
        isUrgent: true,
        isMainThree: false,
        projectId: 'proj-dayline',
        notes: '',
        status: 'pending',
        kind: 'task',
        bucket: 'inbox',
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
        sortOrder: 700,
        tagIds: [],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'task-wontdo-1',
        title: 'Add heavy 3D animations to home screen',
        scheduledDate: twoDaysAgo,
        deadline: null,
        planId: 'plan-w-cur',
        startTime: null,
        endTime: null,
        estimatedMinutes: 120,
        actualMinutes: 0,
        priority: 'low',
        isImportant: false,
        isUrgent: false,
        isMainThree: false,
        projectId: 'proj-dayline',
        notes: 'Dropped to keep PWA fast and legible.',
        status: 'wont_do',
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
        sortOrder: 800,
        tagIds: [],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    subtasks: [
      { id: 'sub-1', taskId: 'task-main-1', title: 'Design four Outbox queue states', done: true, estimatedMinutes: 20, sortOrder: 100, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'sub-2', taskId: 'task-main-1', title: 'Test field-level conflict recovery', done: false, estimatedMinutes: 25, sortOrder: 200, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'sub-3', taskId: 'task-main-3', title: 'Record internet & rent invoices', done: false, estimatedMinutes: 15, sortOrder: 100, version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    habits: [
      { id: 'hab-water', title: 'Drink water', frequency: 'daily', targetPerWeek: 7, habitType: 'numeric', targetValue: 8, unit: 'glasses', restWeekdays: [], tagIds: [], color: '#27466B', archivedAt: null, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'hab-read', title: '20 min non-work reading', frequency: 'daily', targetPerWeek: 5, habitType: 'boolean', targetValue: 1, unit: '', restWeekdays: [5], tagIds: [], color: '#142D50', archivedAt: null, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'hab-review', title: 'Evening Inbox triage', frequency: 'weekdays', targetPerWeek: 5, habitType: 'boolean', targetValue: 1, unit: '', restWeekdays: [0, 6], tagIds: [], color: '#2F6F5E', archivedAt: null, version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    habitLogs: [
      { id: `hlog-hab-water-${yesterday}`, habitId: 'hab-water', date: yesterday, completed: true, value: 8, isRestDay: false, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: `hlog-hab-water-${twoDaysAgo}`, habitId: 'hab-water', date: twoDaysAgo, completed: true, value: 8, isRestDay: false, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: `hlog-hab-read-${yesterday}`, habitId: 'hab-read', date: yesterday, completed: true, value: 1, isRestDay: false, version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    recurrenceSeries: [
      {
        id: 'rec-weekly-plan',
        title: 'Weekly review & Inbox zero',
        type: 'weekly',
        interval: 1,
        daysOfWeek: [5],
        calendarSystem: 'gregorian',
        startDate: today,
        endCondition: 'after_weeks',
        afterWeeks: 12,
        startTime: '17:00',
        endTime: '17:45',
        estimatedMinutes: 45,
        priority: 'medium',
        isImportant: true,
        isUrgent: false,
        projectId: 'proj-dayline',
        kind: 'task',
        tagIds: [],
        reminderTime: '16:45',
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    recurrenceExceptions: [],
    templates: [
      {
        id: 'tpl-morning',
        title: 'Focused Morning Kickoff',
        description: '15-minute routine to set daily priorities and clear blockers',
        category: 'personal',
        pinned: true,
        defaultTime: '08:30',
        defaultProjectId: null,
        items: [
          { title: 'Pick your Main Three priorities', kind: 'task', estimatedMinutes: 10, priority: 'high', isImportant: true, isUrgent: true, subtasks: ['Check deadlines in the next 48 hours'] },
          { title: 'Triage messages and Inbox', kind: 'task', estimatedMinutes: 15, priority: 'medium', isImportant: false, isUrgent: true, subtasks: [] },
        ],
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'tpl-weekly-review',
        title: 'Weekly Review Checklist',
        description: 'Evaluate goal progress, log energy, and plan next week',
        category: 'work',
        pinned: false,
        defaultTime: '17:00',
        defaultProjectId: null,
        items: [
          { title: "Review overdue tasks and decide Won't do", kind: 'task', estimatedMinutes: 20, priority: 'high', isImportant: true, isUrgent: false, subtasks: [] },
          { title: 'Log weekly variable expenses summary', kind: 'task', estimatedMinutes: 15, priority: 'medium', isImportant: true, isUrgent: false, subtasks: [] },
        ],
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    focusSessions: [
      {
        id: 'foc-1',
        taskId: 'task-main-2',
        taskTitle: 'Verify Solar Hijri & Gregorian conversion accuracy',
        durationMinutes: 25,
        startedAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
        endedAt: new Date(Date.now() - 3600 * 1000 * 2.5).toISOString(),
        completed: true,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'foc-2',
        taskId: 'task-main-1',
        taskTitle: 'Finalize offline-first sync queue architecture',
        durationMinutes: 50,
        startedAt: new Date(Date.now() - 86400 * 1000).toISOString(),
        endedAt: new Date(Date.now() - 86400 * 1000 + 3000 * 1000).toISOString(),
        completed: true,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    activeFocusTimer: null,
    reflections: [
      {
        id: `ref-${today}`,
        date: today,
        period: 'daily',
        energyLevel: 4,
        mood: 'Calm & Focused',
        wins: 'Completed dual calendar engine and passed all unit tests.',
        blockers: '',
        notes: '',
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    seasons: [
      {
        id: 'season-autumn-2026',
        title: 'Autumn 2026 Season — Consistency & Product Delivery',
        startDate: '2026-09-23',
        endDate: '2026-12-21',
        theme: 'Build calm, sustainable systems with less stress',
        active: true,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    seasonGoals: [
      { id: 'sg-1', seasonId: 'season-autumn-2026', title: '25-min Deep Focus Sessions', targetCount: 60, currentCount: 38, unit: 'sessions', version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'sg-2', seasonId: 'season-autumn-2026', title: 'Books Read', targetCount: 4, currentCount: 3, unit: 'books', version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    classes: [
      {
        id: 'cls-design-systems',
        title: 'Human-Centered Systems Seminar',
        instructor: 'Dr. Rahimi',
        color: '#27466B',
        startDate: addDaysIso(today, -30),
        endDate: addDaysIso(today, 90),
        sessions: [
          { id: 'cs-1', dayOfWeek: todayDow, startTime: '14:00', endTime: '15:30', location: 'Hall B-204' },
        ],
        tagIds: [],
        notes: 'Bring weekly reflection notes.',
        protected: true,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    classExceptions: [],
    medications: [
      {
        id: 'med-vitd',
        name: 'Vitamin D3 + Magnesium',
        dosage: '1 tablet with water',
        scheduleTimes: ['08:30', '21:00'],
        frequency: 'daily',
        daysOfWeek: [],
        intervalDays: 1,
        startDate: addDaysIso(today, -14),
        notes: 'Take after meals.',
        active: true,
        protected: true,
        color: '#2D7A67',
        tagIds: [],
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    medicationLogs: [],
    exerciseLogs: [
      {
        id: 'ex-walk-1',
        date: yesterday,
        activityType: 'Evening Walk',
        durationMinutes: 35,
        intensity: 'moderate',
        distanceKm: 2.8,
        calories: 145,
        notes: 'Steady pace around the neighborhood park.',
        source: 'manual',
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    menstrualCycles: [],
    waterLogs: [],
    reusableLists: [
      {
        id: 'list-travel',
        title: 'Weekend Travel Packing List',
        kind: 'packing',
        icon: 'briefcase',
        color: '#142D50',
        items: [
          { id: 'li-1', title: 'Passport & ID card', section: 'Documents', checked: false, promotedTaskId: null },
          { id: 'li-2', title: 'Laptop charger & USB-C cable', section: 'Tech', checked: true, promotedTaskId: null },
          { id: 'li-3', title: 'Reusable water bottle', section: 'Essentials', checked: false, promotedTaskId: null },
        ],
        tagIds: [],
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
      {
        id: 'list-groceries',
        title: 'Weekly Groceries',
        kind: 'shopping',
        icon: 'shopping-bag',
        color: '#2F6F5E',
        items: [
          { id: 'li-4', title: 'Fresh greens & herbs', section: 'Produce', checked: false, quantity: '2 bunches', promotedTaskId: null },
          { id: 'li-5', title: 'Coffee beans', section: 'Pantry', checked: false, quantity: '500g', promotedTaskId: null },
        ],
        tagIds: [],
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ],
    moneySettings: {
      currency: 'USD',
      reportingCurrency: 'USD',
      exchangeRates: {
        USD: 1,
        EUR: 0.92,
        GBP: 0.79,
        CAD: 1.38,
        AED: 3.67,
        TRY: 34.5,
        TOMAN: 70000,
        IRT: 70000,
        IRR: 700000,
      },
      monthlyBudget: 4500,
      budgetStart,
      budgetEnd: monthBounds.end,
      categories: DEFAULT_BUDGET_CATEGORIES.map((c) => ({ ...c, monthlyLimit: c.name === 'Housing' ? 2000 : c.name === 'Groceries' ? 600 : 0 })),
    },
    financialAccounts: [
      { id: 'acc-checking', name: 'Primary Checking', accountType: 'bank', currency: 'USD', initialBalance: 3800, color: '#142D50', version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'acc-savings', name: 'Reserve Savings', accountType: 'savings', currency: 'USD', initialBalance: 6500, color: '#2F6F5E', version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    subscriptions: [
      { id: 'sub-cloud', title: 'Cloudflare Workers & Domain', amount: 18, currency: 'USD', billingCycle: 'monthly', nextBillingDate: inFiveDays, category: 'Subscriptions', accountId: 'acc-checking', autoConfirm: false, active: true, version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    savingsGoals: [
      { id: 'sav-emergency', title: '6-Month Emergency Fund', targetAmount: 10000, currentAmount: 6500, currency: 'USD', deadline: null, accountId: 'acc-savings', color: '#2F6F5E', version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    moneyEntries: [
      { id: 'mon-1', kind: 'income', title: 'Primary Monthly Project Income', amount: 5200, currency: 'USD', category: 'Salary & Contract', date: twoDaysAgo, dueDate: null, confirmed: true, accountId: 'acc-checking', toAccountId: null, projectId: null, tagIds: [], receiptDataUrl: null, receiptName: null, recurringMonthly: true, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'mon-2', kind: 'fixed', title: 'Rent & Utilities', amount: 1800, currency: 'USD', category: 'Housing', date: twoDaysAgo, dueDate: null, confirmed: true, accountId: 'acc-checking', toAccountId: null, projectId: null, tagIds: ['tag-bills'], receiptDataUrl: null, receiptName: null, recurringMonthly: true, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'mon-3', kind: 'fixed', title: 'Fiber Internet & Cloud Services', amount: 185, currency: 'USD', category: 'Subscriptions', date: yesterday, dueDate: null, confirmed: true, accountId: 'acc-checking', toAccountId: null, projectId: 'proj-dayline', tagIds: ['tag-bills'], receiptDataUrl: null, receiptName: null, recurringMonthly: true, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'mon-4', kind: 'variable', title: 'Organic Groceries & Coffee', amount: 142, currency: 'USD', category: 'Groceries', date: today, dueDate: null, confirmed: true, accountId: 'acc-checking', toAccountId: null, projectId: null, tagIds: [], receiptDataUrl: null, receiptName: null, recurringMonthly: false, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'mon-5', kind: 'variable', title: 'Books & Stationery', amount: 94, currency: 'USD', category: 'Education', date: today, dueDate: null, confirmed: true, accountId: 'acc-checking', toAccountId: null, projectId: null, tagIds: [], receiptDataUrl: null, receiptName: null, recurringMonthly: false, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'mon-6', kind: 'variable', title: 'Metro & Ride-share', amount: 58, currency: 'USD', category: 'Transport', date: yesterday, dueDate: null, confirmed: true, accountId: 'acc-checking', toAccountId: null, projectId: null, tagIds: [], receiptDataUrl: null, receiptName: null, recurringMonthly: false, version: 1, updatedAt: nowIso, deletedAt: null },
      { id: 'mon-7', kind: 'scheduled', title: 'Quarterly Insurance Installment', amount: 240, currency: 'USD', category: 'Subscriptions', date: tomorrow, dueDate: tomorrow, confirmed: false, accountId: 'acc-checking', toAccountId: null, projectId: null, tagIds: ['tag-bills'], receiptDataUrl: null, receiptName: null, recurringMonthly: false, version: 1, updatedAt: nowIso, deletedAt: null },
    ],
    aiDrafts: [],
    outbox: [],
    conflicts: [],
    devices: [
      { id: deviceId, name: 'Current Web Browser', platform: 'web', lastSyncAt: nowIso },
    ],
  };
}
