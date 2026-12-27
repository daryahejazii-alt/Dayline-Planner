import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  HeartPulse,
  ListFilter,
  Maximize2,
  MoreHorizontal,
  Pin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { addDaysIso, formatDateLabel, formatDigits, formatDualDate, todayIso } from '../../core/calendar';
import {
  buildTodayHourlyWindow,
  computeDailyWorkload,
  computeDeadlinesDashboard,
  computeHabitStats,
  computeTaskGroupProgress,
  convertCurrencyAmount,
  detectTimeConflicts,
  formatCurrencyAmount,
  isTaskOverdue,
  projectClassesForDateRange,
  projectMedicationDosesForDate,
  selectUpNextActivity,
  sortTasksByMode,
} from '../../core/planner';
import { maskMoneyDisplay } from '../../core/moneyEngine';
import { parseQuickCapture } from '../../core/nlp';
import { analyzeAndProposeSchedule, type ScheduleProposalItem } from '../../core/scheduler';
import {
  DEFAULT_DASHBOARD_MODULES,
  type CompletedVisibility,
  type Priority,
  type TaskSortMode,
} from '../../schema/dayline';
import { getTranslations } from '../../i18n/translations';
import { TaskRow } from '../shared/TaskRow';
import { SwipeableActionRow } from '../shared/SwipeableActionRow';
import { DaylineCharacter } from '../shared/BrandVisuals';

function formatHoursMinutes(minutes: number, digits: 'latin' | 'persian', isFa: boolean): string {
  const safe = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (isFa) {
    if (hrs === 0) return `${formatDigits(mins, digits)} د`;
    if (mins === 0) return `${formatDigits(hrs, digits)} س`;
    return `${formatDigits(hrs, digits)} س ${formatDigits(mins, digits)} د`;
  }
  if (hrs === 0) return `${formatDigits(mins, digits)}m`;
  if (mins === 0) return `${formatDigits(hrs, digits)}h`;
  return `${formatDigits(hrs, digits)}h ${formatDigits(mins, digits)}m`;
}

function getDateChipParts(iso: string, digits: 'latin' | 'persian', isFa: boolean): { month: string; day: string } {
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) {
    return { month: '---', day: formatDigits(iso.slice(8, 10), digits) };
  }
  const month = new Intl.DateTimeFormat(isFa ? 'fa-IR' : 'en-US', {
    month: 'short',
    timeZone: 'UTC',
  })
    .format(dt)
    .toUpperCase();
  const day = formatDigits(String(dt.getUTCDate()).padStart(2, '0'), digits);
  return { month, day };
}

export const TodayView: React.FC = () => {
  const {
    store,
    createTask,
    updateTask,
    updatePlan,
    updateProject,
    bulkUpdateTasks,
    setTaskStatus,
    duplicateTask,
    duplicatePlan,
    duplicateProject,
    softDeleteTask,
    deletePlan,
    deleteProject,
    createTag,
    reorderTasksDrag,
    applyDailyRollover,
    applySmartScheduleProposals,
    startFocusTimer,
    resumeFocusTimer,
    setActiveTab,
    openPlannerSection,
    openSettingsSection,
    openHealthSection,
    openAssistantWithContext,
    openDetail,
    openQuickAddWithDefaults,
    updatePreferences,
    updateViewPreferences,
    updateDashboardModules,
    resetDashboardModulesDefault,
    setOnboardingOpen,
  } = useDayline();

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [smartModalOpen, setSmartModalOpen] = useState(false);
  const [chosenProposalIds, setChosenProposalIds] = useState<Record<string, boolean>>({});
  const [showCollapsedDone, setShowCollapsedDone] = useState(false);
  const [rolloverExpanded, setRolloverExpanded] = useState(false);
  const [customizeHomeOpen, setCustomizeHomeOpen] = useState(false);
  const [proactiveNudgeDismissed, setProactiveNudgeDismissed] = useState(false);

  // Clean header icon popovers for My tasks
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  const [inlineAdding, setInlineAdding] = useState(false);

  // Filters & non-destructive drag-drop state
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);
  const [pendingManualOrderIds, setPendingManualOrderIds] = useState<string[] | null>(null);

  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filterMenuOpen && !moreMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (filterMenuOpen && filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [filterMenuOpen, moreMenuOpen]);

  const today = todayIso();
  const tomorrow = addDaysIso(today, 1);
  const nowDate = new Date();
  const nowHHMM = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;

  const {
    mainThreeTasks,
    otherTodayTasks,
    allTodayCompletedTasks,
    overdueTasks,
    timeConflicts,
    workload,
    todayProgress,
    upcomingDeadlines,
    todayClasses,
    todayMedDoses,
    todayExercises,
    todaySpendAmount,
    upNext,
    hourlyWindow,
    smartAnalysis,
  } = useMemo(() => {
    if (!store) {
      return {
        mainThreeTasks: [],
        otherTodayTasks: [],
        allTodayCompletedTasks: [],
        overdueTasks: [],
        timeConflicts: [],
        workload: {
          taskCount: 0,
          totalMinutes: 0,
          capacityTasks: 7,
          capacityMinutes: 360,
          loadRatio: 0,
          isOverloaded: false,
        },
        todayProgress: {
          totalActive: 0,
          doneCount: 0,
          pendingCount: 0,
          wontDoCount: 0,
          percent: 0,
          isPartiallyCompleted: false,
        },
        upcomingDeadlines: [],
        todayClasses: [],
        todayMedDoses: [],
        todayExercises: [],
        todaySpendAmount: 0,
        upNext: null,
        hourlyWindow: null,
        smartAnalysis: null,
      };
    }

    const active = store.tasks
      .filter((t) => !t.deletedAt && !t.archivedAt)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const todayList = active.filter((t) => t.scheduledDate === today);
    const mainThree = todayList.filter((t) => t.isMainThree && t.status === 'pending');
    const others = todayList.filter((t) => !t.isMainThree);
    const completedToday = todayList.filter((t) => t.status !== 'pending');
    const overdue = active.filter((t) => isTaskOverdue(t, today) && t.scheduledDate !== today);

    const horizon = store.preferences.deadlineHorizonDays ?? 7;
    const allDeadlines = computeDeadlinesDashboard(store.tasks, store.plans, store.projects, today);
    const filteredDeadlines = allDeadlines.filter((d) => d.daysRemaining <= horizon).slice(0, 4);

    const classesToday = projectClassesForDateRange(store.classes, store.classExceptions, today, today).filter(
      (c) => !c.cancelled
    );
    const medDosesToday = projectMedicationDosesForDate(
      store.medications,
      store.medicationLogs,
      today,
      today,
      nowHHMM
    );
    const exercisesToday = (store.exerciseLogs ?? []).filter((e) => !e.deletedAt && e.date === today);

    const reportingCurrency = store.moneySettings.reportingCurrency ?? store.moneySettings.currency;
    const rates = store.moneySettings.exchangeRates;
    const spendToday = store.moneyEntries
      .filter(
        (m) =>
          !m.deletedAt &&
          m.date === today &&
          m.confirmed !== false &&
          (m.kind === 'fixed' || m.kind === 'variable')
      )
      .reduce(
        (sum, m) => sum + convertCurrencyAmount(m.amount, m.currency ?? store.moneySettings.currency, reportingCurrency, rates),
        0
      );

    const analysis = analyzeAndProposeSchedule({
      dateIso: today,
      nowHHMM,
      tasks: store.tasks,
      classes: store.classes,
      classExceptions: store.classExceptions,
      medications: store.medications,
      medicationLogs: store.medicationLogs,
      preferences: {
        workStartHour: store.preferences.workStartHour,
        workEndHour: store.preferences.workEndHour,
        dailyCapacityMinutes: store.preferences.dailyCapacityMinutes,
        breakMinutesBetweenTasks: store.preferences.breakMinutesBetweenTasks,
      },
      assistantMemory: {
        peakFocusWindow: store.preferences.assistantMemory?.peakFocusWindow ?? 'morning',
      },
    });

    return {
      mainThreeTasks: mainThree,
      otherTodayTasks: others,
      allTodayCompletedTasks: completedToday,
      overdueTasks: overdue,
      timeConflicts: detectTimeConflicts(store.tasks, today),
      workload: computeDailyWorkload(
        store.tasks,
        today,
        store.preferences.dailyCapacityMinutes,
        store.preferences.dailyCapacityTasks
      ),
      todayProgress: computeTaskGroupProgress(todayList, store.subtasks),
      upcomingDeadlines: filteredDeadlines.length > 0 ? filteredDeadlines : allDeadlines.slice(0, 3),
      todayClasses: classesToday,
      todayMedDoses: medDosesToday,
      todayExercises: exercisesToday,
      todaySpendAmount: Math.round(spendToday * 100) / 100,
      upNext: selectUpNextActivity(store, today, nowHHMM, store.preferences.language),
      hourlyWindow: buildTodayHourlyWindow(store, today, nowHHMM),
      smartAnalysis: analysis,
    };
  }, [store, today, nowHHMM]);

  const completedVisibility: CompletedVisibility =
    store?.preferences.viewPreferences?.completedVisibility ?? 'collapse_completed';
  const todaySortMode: TaskSortMode = store?.preferences.viewPreferences?.todaySortMode ?? 'priority';

  const filteredOtherTodayTasks = useMemo(() => {
    let list = otherTodayTasks;
    if (statusFilter === 'pending') {
      list = list.filter((tk) => tk.status === 'pending');
    } else if (statusFilter === 'done') {
      list = list.filter((tk) => tk.status !== 'pending');
    } else {
      if (completedVisibility === 'hide_completed' || completedVisibility === 'collapse_completed') {
        list = list.filter((tk) => tk.status === 'pending');
      } else if (completedVisibility === 'completed_only') {
        list = list.filter((tk) => tk.status !== 'pending');
      }
    }
    if (priorityFilter !== 'all') {
      list = list.filter((tk) => tk.priority === priorityFilter);
    }
    if (projectFilter !== 'all') {
      list =
        projectFilter === 'none'
          ? list.filter((tk) => !tk.projectId)
          : list.filter((tk) => tk.projectId === projectFilter);
    }
    return sortTasksByMode(list, todaySortMode);
  }, [otherTodayTasks, statusFilter, completedVisibility, priorityFilter, projectFilter, todaySortMode]);

  if (!store) return null;
  const { preferences, habits, habitLogs } = store;
  const lang = preferences.language;
  const isFa = lang === 'fa';
  const t = getTranslations(lang).today;
  const digits = preferences.digitStyle;
  const dual = formatDualDate(today, preferences.primaryCalendar, digits, lang);
  const pctSign = isFa ? '٪' : '%';
  const reportingCurrency = store.moneySettings.reportingCurrency ?? store.moneySettings.currency;

  const hr = nowDate.getHours();
  const greeting = hr < 12 ? t.greetingMorning : hr < 18 ? t.greetingAfternoon : t.greetingEvening;

  const activeHabits = habits.filter((h) => !h.deletedAt && !h.archivedAt);
  const completedHabitsCount = activeHabits.filter((h) => computeHabitStats(h, habitLogs, today).todayCompleted).length;
  const activeProjects = store.projects.filter((p) => !p.deletedAt);

  // Merge dashboard modules with DEFAULT_DASHBOARD_MODULES (ignoring deprecated priorities/schedule_health duplication)
  const allModules = (() => {
    const existing = preferences.dashboardModules?.length > 0 ? preferences.dashboardModules : DEFAULT_DASHBOARD_MODULES;
    const map = new Map(
      existing
        .filter((m) => m.id !== 'priorities' && m.id !== 'schedule_health')
        .map((m) => [m.id, m])
    );
    DEFAULT_DASHBOARD_MODULES.forEach((def, idx) => {
      if (!map.has(def.id)) {
        map.set(def.id, { ...def, order: existing.length + idx });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  })();

  const isModuleVisible = (modId: string) => {
    const found = allModules.find((m) => m.id === modId);
    return found ? found.visible : true;
  };

  const moveDashboardModule = (modId: string, dir: -1 | 1) => {
    const idx = allModules.findIndex((m) => m.id === modId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= allModules.length) return;
    const swapped = [...allModules];
    const tmp = swapped[idx];
    swapped[idx] = swapped[targetIdx];
    swapped[targetIdx] = tmp;
    updateDashboardModules(swapped.map((m, i) => ({ ...m, order: i })));
  };

  const toggleDashboardModuleVisible = (modId: string) => {
    updateDashboardModules(
      allModules.map((m, i) => (m.id === modId ? { ...m, visible: !m.visible, order: i } : { ...m, order: i }))
    );
  };

  const MODULE_LABELS: Record<string, string> = {
    up_next: isFa ? 'کارت برنامه بعدی (Up Next)' : 'Up Next Focus Card',
    overview: isFa ? 'پیشرفت و بار کاری روزانه' : 'Daily Progress & Workload',
    tasks: t.myTasksTitle,
    deadlines: t.deadlinesTitle,
    hourly_preview: t.scheduleTitle,
    habits: t.habitsTitle,
    classes: t.classesTitle,
    health_meds: t.healthMedsTitle,
    money: t.moneyCardTitle,
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openSmartSchedulePreview = () => {
    if (smartAnalysis) {
      const defaults: Record<string, boolean> = {};
      for (const p of smartAnalysis.proposals) defaults[p.taskId] = true;
      setChosenProposalIds(defaults);
    }
    setSmartModalOpen(true);
  };

  const handleApplySmartSchedule = () => {
    if (!smartAnalysis) return;
    const selected: ScheduleProposalItem[] = smartAnalysis.proposals.filter((p) => chosenProposalIds[p.taskId]);
    if (selected.length > 0) {
      applySmartScheduleProposals(selected, today);
    }
    setSmartModalOpen(false);
  };

  const collapsedDoneTodayTasks =
    statusFilter === 'all' && completedVisibility === 'collapse_completed' ? allTodayCompletedTasks : [];

  const inlineParsedNlp = useMemo(() => {
    if (!store || !inlineAdding || inlineTaskTitle.trim().length < 2) return null;
    if (!(store.preferences.quickAddPreferences?.nlpAutoDetect ?? true)) return null;
    const p = parseQuickCapture(inlineTaskTitle, today, store.preferences.language, {
      projects: store.projects.filter((pr) => !pr.deletedAt),
      tags: store.tags.filter((tg) => !tg.deletedAt),
      calendarSystem: store.preferences.primaryCalendar,
      firstDayOfWeek: store.preferences.firstDayOfWeek,
    });
    return p.detectedChips.length > 0 ? p : null;
  }, [store, inlineAdding, inlineTaskTitle, today]);

  const handleInlineAddTask = () => {
    const clean = inlineTaskTitle.trim();
    if (!clean) return;
    if (inlineParsedNlp && store) {
      const resolvedTags = [...inlineParsedNlp.matchedTagIds];
      for (const nm of inlineParsedNlp.tagNames) {
        const created = createTag(nm, null);
        if (created && !resolvedTags.includes(created.id)) resolvedTags.push(created.id);
      }
      createTask({
        title: inlineParsedNlp.title || clean,
        scheduledDate: inlineParsedNlp.scheduledDate ?? today,
        startTime: inlineParsedNlp.startTime ?? null,
        endTime: inlineParsedNlp.endTime ?? null,
        estimatedMinutes: inlineParsedNlp.estimatedMinutes ?? 25,
        priority: inlineParsedNlp.priority ?? 'none',
        projectId: inlineParsedNlp.projectId ?? null,
        tagIds: resolvedTags,
        kind: inlineParsedNlp.kind === 'appointment' ? 'appointment' : inlineParsedNlp.kind === 'note' ? 'note' : 'task',
        bucket: 'active',
      });
    } else {
      createTask({
        title: clean,
        scheduledDate: today,
        bucket: 'active',
        estimatedMinutes: 25,
        priority: 'none',
      });
    }
    setInlineTaskTitle('');
  };

  const handleDropTask = (targetId: string) => {
    setDragOverTaskId(null);
    if (!draggingTaskId || draggingTaskId === targetId) {
      setDraggingTaskId(null);
      return;
    }
    const ids = [...mainThreeTasks, ...filteredOtherTodayTasks].map((tItem) => tItem.id);
    const fromIdx = ids.indexOf(draggingTaskId);
    const toIdx = ids.indexOf(targetId);
    setDraggingTaskId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const nextIds = [...ids];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);

    if (todaySortMode === 'priority') {
      setPendingManualOrderIds(nextIds);
      return;
    }
    if (todaySortMode !== 'manual') {
      updateViewPreferences({ todaySortMode: 'manual' });
    }
    reorderTasksDrag(nextIds);
  };

  const handleUpNextAction = () => {
    if (!upNext) return;
    if (upNext.actionKind === 'start_focus') {
      startFocusTimer({
        mode: 'standard',
        workMinutes: Math.min(60, Math.max(15, upNext.estimatedMinutes || preferences.defaultFocusWorkMinutes || 25)),
        breakMinutes: preferences.defaultFocusBreakMinutes || 5,
        taskId: upNext.entityId,
        taskTitle: upNext.title,
        phase: 'work',
      });
      openPlannerSection('focus');
      return;
    }
    if (upNext.actionKind === 'continue') {
      if (store.activeFocusTimer && store.activeFocusTimer.status !== 'idle') {
        if (store.activeFocusTimer.status === 'paused') resumeFocusTimer();
      } else {
        startFocusTimer({
          mode: 'standard',
          workMinutes: Math.min(60, Math.max(15, upNext.estimatedMinutes || preferences.defaultFocusWorkMinutes || 25)),
          breakMinutes: preferences.defaultFocusBreakMinutes || 5,
          taskId: upNext.entityId,
          taskTitle: upNext.title,
          phase: 'work',
        });
      }
      openPlannerSection('focus');
      return;
    }
    if (upNext.actionKind === 'view_event' && upNext.entityId) {
      openDetail({
        kind: upNext.entityKind === 'class' ? 'class' : upNext.entityKind === 'medication' ? 'medication' : 'task',
        id: upNext.entityId,
      });
      return;
    }
    if (upNext.entityId) {
      openDetail({ kind: 'task', id: upNext.entityId });
      return;
    }
    openQuickAddWithDefaults({ scheduledDate: today });
  };

  const remainingTasksCount = mainThreeTasks.length + otherTodayTasks.filter((tk) => tk.status === 'pending').length;

  // Progress SVG Ring (44px compact)
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, todayProgress.percent)) / 100);
  const loadPct = Math.min(100, Math.round(workload.loadRatio * 100));
  const availableMinutes = Math.max(0, workload.capacityMinutes - workload.totalMinutes);
  const overloadedByMinutes = Math.max(0, workload.totalMinutes - workload.capacityMinutes);

  const companionState =
    store.activeFocusTimer && store.activeFocusTimer.status === 'running'
      ? 'focus'
      : todayProgress.percent >= 100 && todayProgress.totalActive > 0
        ? 'success'
        : workload.isOverloaded || timeConflicts.length > 0
          ? 'thinking'
          : 'idle';

  const pendingMedCount = todayMedDoses.filter((d) => d.state === 'upcoming' || d.state === 'not_taken').length;

  const overviewGridItems = [
    isModuleVisible('habits') && {
      id: 'habits',
      icon: RefreshCw,
      title: isFa ? 'عادت‌ها' : 'Habits',
      subtitle: isFa
        ? `${formatDigits(completedHabitsCount, digits)} از ${formatDigits(activeHabits.length, digits)} تکمیل`
        : `${formatDigits(completedHabitsCount, digits)} of ${formatDigits(activeHabits.length, digits)} completed`,
      onClick: () => openPlannerSection('habits'),
    },
    isModuleVisible('classes') && {
      id: 'classes',
      icon: GraduationCap,
      title: isFa ? 'کلاس‌ها' : 'Classes',
      subtitle:
        todayClasses.length === 0
          ? isFa ? 'بدون کلاس امروز' : 'No classes today'
          : isFa
            ? `${formatDigits(todayClasses.length, digits)} کلاس امروز`
            : `${formatDigits(todayClasses.length, digits)} ${todayClasses.length === 1 ? 'class' : 'classes'} today`,
      onClick: () => openSettingsSection('classes'),
    },
    isModuleVisible('health_meds') && {
      id: 'health_meds',
      icon: HeartPulse,
      title: isFa ? 'سلامت و دارو' : 'Health & Meds',
      subtitle:
        pendingMedCount > 0
          ? isFa
            ? `${formatDigits(pendingMedCount, digits)} یادآور`
            : `${formatDigits(pendingMedCount, digits)} ${pendingMedCount === 1 ? 'reminder' : 'reminders'}`
          : todayExercises.length > 0
            ? isFa
              ? `${formatDigits(todayExercises.length, digits)} تمرین ثبت‌شده`
              : `${formatDigits(todayExercises.length, digits)} workout logged`
            : isFa
              ? 'همه‌چیز مرتب'
              : 'All clear today',
      onClick: () => openHealthSection('overview', 'settings'),
    },
    isModuleVisible('money') && {
      id: 'money',
      icon: Wallet,
      title: t.moneyCardTitle,
      subtitle:
        todaySpendAmount > 0
          ? maskMoneyDisplay(
              formatCurrencyAmount(todaySpendAmount, reportingCurrency, digits, lang),
              store.moneySettings,
              'amount'
            )
          : t.dailySpendingLabel,
      onClick: () => openPlannerSection('finance'),
    },
  ].filter(Boolean) as Array<{
    id: string;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    subtitle: string;
    onClick: () => void;
  }>;

  const renderUpNextCard = () => {
    if (!isModuleVisible('up_next') || !upNext) return null;
    return (
      <section
        data-testid="today-up-next-card"
        className="relative overflow-hidden rounded-2xl border border-[var(--dl-border)] p-4 sm:p-5 transition-colors"
        style={{
          background: `linear-gradient(150deg, var(--dl-upnext-top) 0%, var(--dl-upnext-bottom) 100%)`,
        }}
      >
        {/* Subtle organic wave backdrop */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 96"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-16 opacity-60"
        >
          <path
            d="M0,48 C75,18 155,78 245,42 C310,16 360,36 400,26 L400,96 L0,96 Z"
            fill="var(--dl-upnext-wave)"
          />
        </svg>

        <div className="relative z-10">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--dl-ink-muted)]">
              {t.upNextLabel}
            </span>
            <span className="rounded-full bg-[var(--dl-brand)]/25 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dl-primary-soft-ink)] dark:text-[var(--dl-ink)] tabular-nums">
              {formatDigits(upNext.badgeText, digits)}
            </span>
          </div>

          <h2 className="mt-1 font-editorial text-xl sm:text-[22px] font-bold text-[var(--dl-ink)] leading-snug truncate" dir="auto">
            {upNext.title}
          </h2>

          <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--dl-ink-muted)] tabular-nums">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{formatDigits(upNext.subtitle, digits)}</span>
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="up-next-primary-cta"
              onClick={handleUpNextAction}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] transition-colors min-h-[38px]"
            >
              {upNext.actionKind === 'start_focus' || upNext.actionKind === 'continue' ? (
                <Play className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
              <span>{upNext.actionLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (upNext.entityId) {
                  openDetail({
                    kind: upNext.entityKind === 'class' ? 'class' : upNext.entityKind === 'medication' ? 'medication' : 'task',
                    id: upNext.entityId,
                  });
                } else {
                  setActiveTab('timeline');
                }
              }}
              aria-label={isFa ? 'مشاهده جزئیات برنامه بعدی' : 'Open Up Next details'}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface)]/50 hover:text-[var(--dl-ink)] transition-colors"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </section>
    );
  };

  const renderProgressAndWorkload = () => {
    if (!isModuleVisible('overview')) return null;
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-3">
          {/* Daily Progress Card */}
          <div
            data-testid="today-progress-widget"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--dl-ink-muted)] truncate">{t.dailyProgressTitle}</div>
              <div className="mt-0.5 text-[22px] sm:text-2xl font-bold text-[var(--dl-ink)] tabular-nums leading-tight">
                {formatDigits(todayProgress.percent, digits)}{pctSign}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--dl-ink-muted)] tabular-nums truncate">
                {formatDigits(todayProgress.doneCount, digits)} {t.ofWord} {formatDigits(todayProgress.totalActive, digits)} {t.tasksWord}
              </div>
            </div>
            <div className="relative h-12 w-12 shrink-0">
              <svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90" aria-hidden="true">
                <circle
                  cx="24"
                  cy="24"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--dl-surface-muted)"
                  strokeWidth="4.5"
                />
                <circle
                  cx="24"
                  cy="24"
                  r={ringRadius}
                  fill="none"
                  stroke={todayProgress.percent >= 100 && todayProgress.totalActive > 0 ? 'var(--dl-success)' : 'var(--dl-brand)'}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-300"
                />
              </svg>
            </div>
          </div>

          {/* Workload Card */}
          <div
            data-testid="today-workload-widget"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 flex flex-col justify-between"
          >
            <div>
              <div className="text-xs font-medium text-[var(--dl-ink-muted)] truncate">{t.capacityLabel}</div>
              <div className="mt-0.5 text-[22px] sm:text-2xl font-bold text-[var(--dl-ink)] tabular-nums leading-tight">
                {formatHoursMinutes(workload.totalMinutes, digits, isFa)}
              </div>
            </div>
            <div className="mt-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--dl-surface-muted)]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${loadPct}%`,
                    backgroundColor: workload.isOverloaded ? 'var(--dl-danger)' : 'var(--dl-brand)',
                  }}
                />
              </div>
              <div
                className={`mt-1.5 text-[11px] tabular-nums truncate ${
                  workload.isOverloaded ? 'font-semibold text-[var(--dl-danger)]' : 'text-[var(--dl-ink-muted)]'
                }`}
              >
                {workload.isOverloaded
                  ? `${t.overloadedTag} (+${formatHoursMinutes(overloadedByMinutes, digits, isFa)})`
                  : `${formatHoursMinutes(availableMinutes, digits, isFa)} ${t.availableSuffix}`}
              </div>
            </div>
          </div>
        </div>

        {/* Time Conflict Notice (only when overlaps exist) */}
        {timeConflicts.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-[#E6BFB8] dark:border-[#63322B] bg-[#FFF5F3] dark:bg-[#2E2225] px-3.5 py-2 text-xs text-[var(--dl-danger)]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {t.conflictMsg(
                timeConflicts[0].taskATitle,
                timeConflicts[0].taskBTitle,
                formatDigits(timeConflicts[0].overlapMinutes, digits)
              )}
            </span>
          </div>
        )}

        {/* Subtle Proactive/Adaptive Assistant Nudge (only shown when enabled & overload/overdue detected) */}
        {(() => {
          const behaviorMode = preferences.assistantSettings?.behaviorMode ?? 'on_demand';
          const alertsEnabled = preferences.assistantSettings?.proactiveAlertsEnabled ?? false;
          const showNudge =
            behaviorMode !== 'on_demand' &&
            alertsEnabled &&
            !proactiveNudgeDismissed &&
            (workload.isOverloaded || overdueTasks.length >= 2);
          if (!showNudge) return null;
          const asstProactive = getTranslations(lang).assistant.proactive;
          return (
            <div
              data-testid="today-proactive-assistant-nudge"
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--dl-brand)]/35 bg-[var(--dl-brand-tint)] px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[var(--dl-ink)] truncate">{asstProactive.title}</div>
                <p className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5 leading-snug">{asstProactive.desc}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    openAssistantWithContext({
                      prompt: isFa
                        ? 'امروز حجم کارم زیاد است؛ لطفاً روزم را سبک‌تر و متعادل‌تر بچین.'
                        : 'My workload is heavy today; please rebalance my schedule into a lighter, realistic plan.',
                      mode: 'lighter_day',
                      autoRun: true,
                    })
                  }
                  className="rounded-lg bg-[var(--dl-accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
                >
                  {asstProactive.ctaBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setProactiveNudgeDismissed(true)}
                  aria-label={asstProactive.dismissBtn}
                  className="rounded-lg px-2 py-1.5 text-[11px] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                >
                  {asstProactive.dismissBtn}
                </button>
              </div>
            </div>
          );
        })()}

        {/* Compact Collapsible Daily Rollover Banner (only when overdue items exist) */}
        {overdueTasks.length > 0 && (
          <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] px-3 py-1.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setRolloverExpanded((v) => !v)}
                aria-expanded={rolloverExpanded}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--dl-danger)] text-start min-w-0 truncate"
              >
                <span className="truncate">{t.overdueTitle(formatDigits(overdueTasks.length, digits))}</span>
                {rolloverExpanded ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    applyDailyRollover(overdueTasks.map((tk) => ({ taskId: tk.id, action: 'today' })))
                  }
                  className="rounded-lg bg-[var(--dl-brand-tint)] px-2 py-1 text-[11px] font-semibold text-[var(--dl-primary-text)]"
                >
                  {t.moveToToday}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyDailyRollover(overdueTasks.map((tk) => ({ taskId: tk.id, action: 'tomorrow' })))
                  }
                  className="rounded-lg border border-[var(--dl-border)] px-2 py-1 text-[11px] font-medium text-[var(--dl-ink-muted)]"
                >
                  {t.moveToTomorrow}
                </button>
              </div>
            </div>
            {rolloverExpanded && (
              <div className="pt-1 border-t border-[var(--dl-border-soft)] space-y-1 max-h-52 overflow-y-auto">
                {overdueTasks.map((task) => (
                  <div key={task.id} className="space-y-1">
                    <TaskRow task={task} variant="flat" compact />
                    <div className="flex flex-wrap items-center gap-2 ps-8 pb-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => updateTask(task.id, { scheduledDate: today })}
                        className="font-semibold text-[var(--dl-primary-text)] hover:underline"
                      >
                        {t.moveToToday}
                      </button>
                      <span className="text-[var(--dl-border)]">·</span>
                      <button
                        type="button"
                        onClick={() => updateTask(task.id, { scheduledDate: tomorrow })}
                        className="text-[var(--dl-ink-muted)] hover:underline"
                      >
                        {t.moveToTomorrow}
                      </button>
                      <span className="text-[var(--dl-border)]">·</span>
                      <button
                        type="button"
                        onClick={() => updateTask(task.id, { scheduledDate: null, bucket: 'inbox' })}
                        className="text-[var(--dl-ink-muted)] hover:underline"
                      >
                        {t.moveToInbox}
                      </button>
                      <span className="text-[var(--dl-border)]">·</span>
                      <button
                        type="button"
                        onClick={() => setTaskStatus(task.id, 'wont_do')}
                        className="text-[var(--dl-ink-muted)] hover:underline"
                      >
                        {t.wontDoBtn}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderMyTasksSection = () => {
    if (!isModuleVisible('tasks')) return null;
    const hasActiveFilter = statusFilter !== 'all' || priorityFilter !== 'all' || projectFilter !== 'all';

    return (
      <section data-testid="today-my-tasks" className="space-y-1.5">
        {/* Section Header: My tasks + remaining count + Filter & More icons */}
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h2 className="text-[18px] font-bold text-[var(--dl-ink)] tracking-tight">{t.myTasksTitle}</h2>
            <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums whitespace-nowrap">
              {formatDigits(remainingTasksCount, digits)} {t.remainingSuffix}
            </span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {/* Filter & Sort Popover */}
            <div className="relative" ref={filterMenuRef}>
              <button
                type="button"
                data-testid="today-filter-toggle"
                onClick={() => {
                  setFilterMenuOpen((v) => !v);
                  setMoreMenuOpen(false);
                }}
                aria-label={isFa ? 'فیلتر و مرتب‌سازی کارها' : 'Filter and sort tasks'}
                aria-expanded={filterMenuOpen}
                className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                  filterMenuOpen || hasActiveFilter
                    ? 'bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)]'
                    : 'text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]'
                }`}
              >
                <ListFilter className="w-[18px] h-[18px]" />
                {hasActiveFilter && (
                  <span className="absolute top-1.5 end-1.5 h-1.5 w-1.5 rounded-full bg-[var(--dl-brand)]" />
                )}
              </button>

              {filterMenuOpen && (
                <div
                  role="dialog"
                  aria-label={isFa ? 'فیلتر و مرتب‌سازی' : 'Filter & Sort'}
                  className="absolute end-0 top-10 z-30 w-64 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 shadow-xl space-y-3 text-xs"
                >
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--dl-ink-muted)] mb-1">
                      {isFa ? 'وضعیت' : 'Status'}
                    </div>
                    <div className="grid grid-cols-3 rounded-lg bg-[var(--dl-surface-muted)] p-0.5">
                      {([
                        { id: 'all', label: t.filterAll },
                        { id: 'pending', label: t.filterPending },
                        { id: 'done', label: t.filterDone },
                      ] as const).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          data-testid={`today-status-filter-${tab.id}`}
                          onClick={() => setStatusFilter(tab.id)}
                          className={`rounded-md py-1 font-medium ${
                            statusFilter === tab.id ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--dl-ink-muted)] mb-1">
                      {t.sortLabel}
                    </label>
                    <select
                      aria-label={t.sortLabel}
                      data-testid="today-sort-mode"
                      value={todaySortMode}
                      onChange={(e) => {
                        setPendingManualOrderIds(null);
                        updateViewPreferences({ todaySortMode: e.target.value as TaskSortMode });
                      }}
                      className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
                    >
                      <option value="priority">{t.sortPriority}</option>
                      <option value="manual">{t.sortManual}</option>
                      <option value="due_date">{t.sortDueDate}</option>
                      <option value="scheduled_time">{t.sortTime}</option>
                      <option value="created">{t.sortCreated}</option>
                      <option value="alphabetical">{t.sortAlpha}</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--dl-ink-muted)] mb-1">
                        {isFa ? 'اولویت' : 'Priority'}
                      </label>
                      <select
                        aria-label={isFa ? 'فیلتر اولویت' : 'Filter by priority'}
                        data-testid="today-priority-filter"
                        value={priorityFilter}
                        onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
                        className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1.5 text-xs"
                      >
                        <option value="all">{isFa ? 'همه' : 'All'}</option>
                        <option value="urgent">{isFa ? 'فوری' : 'Urgent'}</option>
                        <option value="high">{isFa ? 'بالا' : 'High'}</option>
                        <option value="medium">{isFa ? 'متوسط' : 'Medium'}</option>
                        <option value="low">{isFa ? 'پایین' : 'Low'}</option>
                        <option value="none">{isFa ? 'بدون پرچم' : 'None'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--dl-ink-muted)] mb-1">
                        {isFa ? 'پروژه' : 'Project'}
                      </label>
                      <select
                        aria-label={isFa ? 'فیلتر پروژه' : 'Filter by project'}
                        data-testid="today-project-filter"
                        value={projectFilter}
                        onChange={(e) => setProjectFilter(e.target.value)}
                        className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1.5 text-xs"
                      >
                        <option value="all">{isFa ? 'همه' : 'All'}</option>
                        <option value="none">{isFa ? 'بدون پروژه' : 'None'}</option>
                        {activeProjects.map((pr) => (
                          <option key={pr.id} value={pr.id}>{pr.title}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--dl-ink-muted)] mb-1">
                      {isFa ? 'کارهای تکمیل‌شده' : 'Completed tasks'}
                    </label>
                    <select
                      aria-label={isFa ? 'نمایش کارهای تکمیل‌شده' : 'Completed tasks visibility'}
                      data-testid="today-completed-visibility"
                      value={completedVisibility}
                      onChange={(e) => updateViewPreferences({ completedVisibility: e.target.value as CompletedVisibility })}
                      className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
                    >
                      <option value="collapse_completed">{isFa ? 'بسته در پایین لیست' : 'Collapse completed'}</option>
                      <option value="show_all">{isFa ? 'نمایش همه' : 'Show all'}</option>
                      <option value="hide_completed">{isFa ? 'مخفی‌سازی کامل' : 'Hide completed'}</option>
                      <option value="completed_only">{isFa ? 'فقط تکمیل‌شده‌ها' : 'Completed only'}</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* More (...) Actions Popover */}
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                data-testid="today-tasks-more-btn"
                onClick={() => {
                  setMoreMenuOpen((v) => !v);
                  setFilterMenuOpen(false);
                }}
                aria-label={isFa ? 'اقدامات بیشتر کارها' : 'More task actions'}
                aria-expanded={moreMenuOpen}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)] transition-colors"
              >
                <MoreHorizontal className="w-[18px] h-[18px]" />
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  className="absolute end-0 top-10 z-30 w-52 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-xl space-y-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setSelectionMode((v) => !v);
                      setSelectedIds([]);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>{selectionMode ? (isFa ? 'خروج از انتخاب گروهی' : 'Exit Select Mode') : t.bulkModeBtn}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="today-smart-schedule-btn"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      openSmartSchedulePreview();
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{t.smartLayoutBtn}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="customize-home-btn"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setCustomizeHomeOpen(true);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{t.customizeHome}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Non-destructive priority sort confirmation prompt on drag-drop */}
        {pendingManualOrderIds && (
          <div
            data-testid="manual-sort-confirm-banner"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] px-3.5 py-2.5 text-xs"
          >
            <span className="font-medium text-[var(--dl-ink)]">
              {isFa
                ? 'برای ذخیره ترتیب دستی بدون تغییر اولویت کارها، حالت مرتب‌سازی به «دستی» تغییر کند؟'
                : 'Switch sort mode to Manual to keep this drag order?'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  updateViewPreferences({ todaySortMode: 'manual' });
                  reorderTasksDrag(pendingManualOrderIds);
                  setPendingManualOrderIds(null);
                }}
                className="rounded-lg bg-[var(--dl-accent)] px-3 py-1.5 font-semibold text-[var(--dl-accent-ink)]"
              >
                {isFa ? 'بله، مرتب‌سازی دستی' : 'Switch to Manual'}
              </button>
              <button
                type="button"
                onClick={() => setPendingManualOrderIds(null)}
                className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1.5 text-[var(--dl-ink-muted)]"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {/* Bulk Selection Toolbar */}
        {selectionMode && selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] px-3 py-2 text-xs">
            <span className="font-semibold text-[var(--dl-ink)] tabular-nums">
              {formatDigits(selectedIds.length, digits)} {t.itemsUnit}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  bulkUpdateTasks(selectedIds, { status: 'done' });
                  setSelectedIds([]);
                  setSelectionMode(false);
                }}
                className="rounded-md bg-[var(--dl-accent)] px-2.5 py-1 font-medium text-[var(--dl-accent-ink)]"
              >
                {t.bulkComplete}
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkUpdateTasks(selectedIds, { scheduledDate: tomorrow });
                  setSelectedIds([]);
                  setSelectionMode(false);
                }}
                className="rounded-md border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 font-medium text-[var(--dl-ink)]"
              >
                {t.bulkTomorrow}
              </button>
              <button
                type="button"
                onClick={() => {
                  selectedIds.forEach((id) => softDeleteTask(id));
                  setSelectedIds([]);
                  setSelectionMode(false);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#E6BFB8] bg-[var(--dl-surface)] px-2.5 py-1 font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3 h-3" />
                {t.bulkDelete}
              </button>
            </div>
          </div>
        )}

        {/* Integrated PINNED PRIORITIES (Top 3) — NEVER duplicated below */}
        {mainThreeTasks.length > 0 && statusFilter !== 'done' && (
          <div className="pt-1">
            <div className="flex items-center gap-1.5 px-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--dl-ink-muted)]">
              <Pin className="w-3 h-3 text-[var(--dl-brand)]" />
              <span>{t.pinnedPrioritiesLabel}</span>
            </div>
            <div>
              {mainThreeTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  variant="flat"
                  draggableRow
                  isDragTarget={dragOverTaskId === task.id && draggingTaskId !== task.id}
                  onDragStartRow={(id) => setDraggingTaskId(id)}
                  onDragOverRow={(e, id) => {
                    e.preventDefault();
                    if (dragOverTaskId !== id) setDragOverTaskId(id);
                  }}
                  onDropRow={(id) => handleDropTask(id)}
                  selectionMode={selectionMode}
                  selected={selectedIds.includes(task.id)}
                  onToggleSelect={toggleSelectId}
                />
              ))}
            </div>
          </div>
        )}

        {/* Remaining Today Tasks (Flat Hairline Rows) */}
        {filteredOtherTodayTasks.length > 0 ? (
          <div>
            {filteredOtherTodayTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                variant="flat"
                draggableRow
                isDragTarget={dragOverTaskId === task.id && draggingTaskId !== task.id}
                onDragStartRow={(id) => setDraggingTaskId(id)}
                onDragOverRow={(e, id) => {
                  e.preventDefault();
                  if (dragOverTaskId !== id) setDragOverTaskId(id);
                }}
                onDropRow={(id) => handleDropTask(id)}
                selectionMode={selectionMode}
                selected={selectedIds.includes(task.id)}
                onToggleSelect={toggleSelectId}
              />
            ))}
          </div>
        ) : (
          mainThreeTasks.length === 0 && (
            <div className="py-4 text-center space-y-2 border-b border-[var(--dl-border-soft)]">
              <p className="text-xs text-[var(--dl-ink-muted)]">{t.otherTasksEmpty}</p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setPriorityFilter('all');
                    setProjectFilter('all');
                  }}
                  className="rounded-lg border border-[var(--dl-border)] px-3 py-1 text-xs font-medium text-[var(--dl-ink)]"
                >
                  {isFa ? 'پاک‌کردن فیلترها' : 'Clear filters'}
                </button>
              )}
            </div>
          )
        )}

        {/* Inline + Add task row */}
        <div className="border-b border-[var(--dl-border-soft)] py-2 px-1">
          {inlineAdding ? (
            <div className="space-y-1.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleInlineAddTask();
                }}
                className="flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4 text-[var(--dl-primary-text)] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  data-testid="today-inline-add-input"
                  value={inlineTaskTitle}
                  onChange={(e) => setInlineTaskTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setInlineAdding(false);
                      setInlineTaskTitle('');
                    }
                  }}
                  placeholder={isFa ? 'عنوان کار جدید (مثلاً فردا ساعت ۵ !high)…' : 'Task title (Enter to add & keep going)…'}
                  className="flex-1 min-w-0 bg-transparent text-sm text-[var(--dl-ink)] placeholder:text-[var(--dl-ink-subtle)] focus:outline-none py-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    const carryTitle = inlineTaskTitle;
                    setInlineAdding(false);
                    setInlineTaskTitle('');
                    openQuickAddWithDefaults({ title: carryTitle, scheduledDate: today });
                  }}
                  aria-label={isFa ? 'باز کردن در افزودن سریع' : 'Expand to Quick Add'}
                  title={isFa ? 'باز کردن در افزودن سریع' : 'Expand to Quick Add'}
                  data-testid="today-inline-expand-qa"
                  className="p-1.5 rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-primary-text)]"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="submit"
                  data-testid="today-inline-add-submit"
                  className="rounded-lg bg-[var(--dl-accent)] px-3 py-1 text-xs font-semibold text-[var(--dl-accent-ink)]"
                >
                  {isFa ? 'افزودن' : 'Add'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInlineAdding(false);
                    setInlineTaskTitle('');
                  }}
                  aria-label={isFa ? 'لغو' : 'Cancel'}
                  className="p-1 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
              {inlineParsedNlp && (
                <div className="flex flex-wrap items-center gap-1.5 ps-6 text-[11px] text-[var(--dl-primary-text)]">
                  <span className="font-semibold">{inlineParsedNlp.title}</span>
                  {inlineParsedNlp.detectedChips.map((ch) => (
                    <span
                      key={ch.id}
                      className="rounded-md bg-[var(--dl-brand-tint)] px-1.5 py-0.5 font-medium"
                    >
                      {formatDigits(ch.label, digits)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              data-testid="today-inline-add-btn"
              onClick={() => setInlineAdding(true)}
              className="w-full flex items-center gap-2.5 py-1 text-start text-sm font-medium text-[var(--dl-primary-text)] hover:opacity-80 transition-opacity"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{t.addTaskInline}</span>
            </button>
          )}
        </div>

        {/* Collapsible Completed disclosure (collapsed by default) */}
        {collapsedDoneTodayTasks.length > 0 && (
          <div className="border-b border-[var(--dl-border-soft)] py-2 px-1">
            <button
              type="button"
              data-testid="today-completed-disclosure"
              aria-expanded={showCollapsedDone}
              onClick={() => setShowCollapsedDone((v) => !v)}
              className="w-full flex items-center justify-between py-1 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
            >
              <span className="tabular-nums">
                {t.completedWord} · {formatDigits(collapsedDoneTodayTasks.length, digits)} {t.tasksWord}
              </span>
              {showCollapsedDone ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showCollapsedDone && (
              <div className="mt-1">
                {collapsedDoneTodayTasks.map((task) => (
                  <TaskRow key={task.id} task={task} variant="flat" compact />
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    );
  };

  const renderDeadlinesSection = () => {
    if (!isModuleVisible('deadlines')) return null;
    return (
      <section data-testid="today-deadlines" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-[var(--dl-ink)] tracking-tight">{t.deadlinesTitle}</h2>
          <button
            type="button"
            onClick={() => openPlannerSection('deadlines')}
            className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-primary-text)]"
          >
            <span>{t.deadlinesBtn}</span>
            <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
          </button>
        </div>

        {upcomingDeadlines.length === 0 ? (
          <p className="text-xs text-[var(--dl-ink-muted)] py-1">{t.noDeadlines}</p>
        ) : (
          <div className="space-y-1.5">
            {upcomingDeadlines.map((d) => {
              const chip = getDateChipParts(d.deadline, digits, isFa);
              const urgent = d.isOverdue || d.daysRemaining <= 2;
              const urgencyLabel = d.isOverdue
                ? isFa
                  ? `${formatDigits(Math.abs(d.daysRemaining), digits)} روز گذشته`
                  : `${formatDigits(Math.abs(d.daysRemaining), digits)}d overdue`
                : t.inDaysLabel(formatDigits(d.daysRemaining, digits));
              return (
                <SwipeableActionRow
                  key={`${d.kind}-${d.id}`}
                  testId={`today-deadline-${d.kind}-${d.id}`}
                  itemLabel={d.title}
                  onEdit={() => openDetail({ kind: d.kind, id: d.id })}
                  onDelete={() => {
                    if (d.kind === 'task') softDeleteTask(d.id);
                    else if (d.kind === 'plan') deletePlan(d.id);
                    else deleteProject(d.id);
                  }}
                  moreActions={[
                    {
                      id: 'duplicate',
                      label: isFa ? 'کپی' : 'Duplicate',
                      icon: <Copy className="w-3.5 h-3.5" />,
                      onSelect: () => {
                        if (d.kind === 'task') duplicateTask(d.id);
                        else if (d.kind === 'plan') duplicatePlan(d.id);
                        else duplicateProject(d.id);
                      },
                    },
                    {
                      id: 'clear_deadline',
                      label: isFa ? 'حذف ددلاین' : 'Clear Deadline',
                      icon: <X className="w-3.5 h-3.5" />,
                      onSelect: () => {
                        if (d.kind === 'task') updateTask(d.id, { deadline: null });
                        else if (d.kind === 'plan') updatePlan(d.id, { deadline: null });
                        else updateProject(d.id, { deadline: null });
                      },
                    },
                  ]}
                  surfaceClassName="border-b border-[var(--dl-border-soft)] bg-transparent px-1 py-2 hover:bg-[var(--dl-surface-subtle)]/70 transition-colors rounded-none"
                >
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: d.kind, id: d.id })}
                    className="w-full flex items-center justify-between gap-3 text-start"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-11 w-11 shrink-0 rounded-xl bg-[var(--dl-surface-muted)] flex flex-col items-center justify-center leading-none">
                        <span className="text-[9px] font-bold tracking-wider text-[var(--dl-ink-muted)]">{chip.month}</span>
                        <span className="mt-0.5 text-sm font-bold font-mono-num text-[var(--dl-ink)]">{chip.day}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--dl-ink)] truncate" dir="auto">
                          {d.title}
                        </div>
                        <div className={`mt-0.5 text-xs tabular-nums ${urgent ? 'font-medium text-[var(--dl-danger)]' : 'text-[var(--dl-ink-muted)]'}`}>
                          {urgencyLabel}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--dl-ink-subtle)] shrink-0 rtl:rotate-180" />
                  </button>
                </SwipeableActionRow>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderHourlyStripSection = () => {
    if (!isModuleVisible('hourly_preview') || !hourlyWindow) return null;
    return (
      <section data-testid="today-hourly-strip" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-[var(--dl-ink)] tracking-tight">{t.scheduleTitle}</h2>
          <button
            type="button"
            data-testid="today-open-hourly-btn"
            onClick={() => setActiveTab('timeline')}
            className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-primary-text)]"
          >
            <span>{t.fullScheduleBtn}</span>
            <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
          </button>
        </div>

        <div className="space-y-1.5">
          {/* 30-min ruler ticks */}
          <div className="flex items-center justify-between px-0.5 text-[11px] font-mono-num text-[var(--dl-ink-muted)]">
            {hourlyWindow.ticks.map((tk) => (
              <span key={tk.minutes}>{formatDigits(tk.label, digits)}</span>
            ))}
          </div>

          {/* Compact horizontal schedule bar */}
          <div className="relative h-10 w-full rounded-xl bg-[var(--dl-surface-muted)]/60 overflow-hidden flex items-stretch gap-1 p-1">
            {hourlyWindow.segments.map((seg) => {
              if (seg.kind === 'free') {
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setActiveTab('timeline')}
                    title={isFa ? 'زمان آزاد — باز کردن تایم‌لاین' : 'Free window — Open Hourly Timeline'}
                    style={{ width: `${Math.max(8, seg.widthPercent)}%` }}
                    className="h-full rounded-lg bg-[var(--dl-surface-muted)] px-2 text-[11px] font-medium text-[var(--dl-ink-muted)] flex items-center truncate hover:opacity-85 transition-opacity"
                  >
                    {seg.widthPercent >= 16 ? <span className="truncate">{t.freeLabel}</span> : null}
                  </button>
                );
              }
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => {
                    if (seg.entityId && seg.entityKind) {
                      openDetail({ kind: seg.entityKind, id: seg.entityId });
                    } else {
                      setActiveTab('timeline');
                    }
                  }}
                  style={{ width: `${Math.max(14, seg.widthPercent)}%` }}
                  className={`h-full rounded-lg px-2.5 text-xs font-semibold flex items-center gap-1.5 truncate transition-opacity ${
                    seg.done
                      ? 'bg-[var(--dl-brand)]/55 text-white line-through'
                      : 'bg-[var(--dl-brand)] text-white shadow-xs hover:opacity-95'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0 opacity-90" />
                  <span className="truncate" dir="auto">{seg.title}</span>
                </button>
              );
            })}

            {hourlyWindow.nowPercent !== null && (
              <div
                aria-hidden="true"
                style={{ insetInlineStart: `${hourlyWindow.nowPercent}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[var(--dl-danger)]/85"
              >
                <span className="absolute -top-0.5 -start-[3px] h-2 w-2 rounded-full bg-[var(--dl-danger)]" />
              </div>
            )}
          </div>
        </div>
      </section>
    );
  };

  const renderDailyOverviewSection = () => {
    if (overviewGridItems.length === 0) return null;
    return (
      <section data-testid="today-daily-overview" className="space-y-2.5">
        <h2 className="text-[18px] font-bold text-[var(--dl-ink)] tracking-tight">{t.dailyOverviewTitle}</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {overviewGridItems.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                data-testid={`daily-overview-${card.id}`}
                onClick={card.onClick}
                className="group flex items-center justify-between gap-2 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 text-start hover:border-[var(--dl-brand)] transition-colors min-h-[62px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] dark:text-[var(--dl-brand)]">
                    <Icon className="w-[18px] h-[18px]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--dl-ink)] truncate">{card.title}</div>
                    <div className="text-[11px] text-[var(--dl-ink-muted)] truncate tabular-nums">{card.subtitle}</div>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)] shrink-0 rtl:rotate-180" />
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-5">
      {/* Desktop Top Editorial Header */}
      <div className="hidden md:flex items-center justify-between pb-1">
        <h1 className="font-editorial text-3xl font-bold tracking-tight text-[var(--dl-ink)]">
          {isFa ? 'امروز' : 'Today'}
          <span style={{ color: 'var(--dl-brand)' }}>.</span>
        </h1>
      </div>

      {/* Non-blocking Onboarding Welcome Banner */}
      {preferences.onboardingCompleted === false && (
        <div
          data-testid="onboarding-banner"
          className="rounded-2xl border border-[var(--dl-brand)]/40 bg-[var(--dl-brand-tint)] p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.onboardingBannerTitle}</h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.onboardingBannerDesc}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOnboardingOpen(true)}
              className="rounded-xl bg-[var(--dl-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
            >
              {t.onboardingStartBtn}
            </button>
            <button
              type="button"
              onClick={() => updatePreferences({ onboardingCompleted: true })}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink-muted)]"
            >
              {t.onboardingDismissBtn}
            </button>
          </div>
        </div>
      )}

      {/* Unboxed Greeting & Date + Brand Companion */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--dl-ink-muted)]">{greeting}</p>
          <p className="mt-0.5 font-editorial text-[22px] sm:text-[26px] font-bold text-[var(--dl-ink)] leading-tight tabular-nums">
            {dual.weekdayName}
            {isFa ? '، ' : ', '}
            {dual.primary}
          </p>
          {preferences.showDualDates && (
            <p className="mt-0.5 text-xs text-[var(--dl-ink-muted)] tabular-nums">{dual.secondary}</p>
          )}
        </div>

        {preferences.showBrandCharacter !== false && (
          <div className="shrink-0" data-testid="today-brand-character">
            <DaylineCharacter state={companionState} size={64} />
          </div>
        )}
      </div>

      {/* Main Responsive Layout: Mobile 1-col vertical flow matching reference; Desktop 2-col */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {renderUpNextCard()}
          {renderProgressAndWorkload()}
          {renderMyTasksSection()}
        </div>

        <div className="lg:col-span-5 space-y-5">
          {renderDeadlinesSection()}
          {renderHourlyStripSection()}
          {renderDailyOverviewSection()}
        </div>
      </div>

      {/* Customize Home Drawer / Modal */}
      {customizeHomeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.customizeHome}
          onClick={(e) => {
            if (e.target === e.currentTarget) setCustomizeHomeOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 shadow-xl max-h-[88vh] flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
              <div>
                <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.customizeHome}</h2>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
                  {isFa ? 'ترتیب و نمایش بخش‌های صفحه امروز را تنظیم کنید.' : 'Reorder or show/hide Today screen modules.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizeHomeOpen(false)}
                className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {allModules.map((mod, idx, arr) => (
                <div
                  key={mod.id}
                  data-testid={`customize-mod-${mod.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5"
                >
                  <span className="text-xs font-semibold text-[var(--dl-ink)] truncate">
                    {MODULE_LABELS[mod.id] ?? mod.id}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveDashboardModule(mod.id, -1)}
                      aria-label={`Move ${MODULE_LABELS[mod.id] ?? mod.id} up`}
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 text-[var(--dl-ink-muted)] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === arr.length - 1}
                      onClick={() => moveDashboardModule(mod.id, 1)}
                      aria-label={`Move ${MODULE_LABELS[mod.id] ?? mod.id} down`}
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 text-[var(--dl-ink-muted)] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleDashboardModuleVisible(mod.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        mod.visible
                          ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                          : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {mod.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{mod.visible ? (isFa ? 'فعال' : 'Visible') : isFa ? 'مخفی' : 'Hidden'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={resetDashboardModulesDefault}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dl-border)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isFa ? 'بازنشانی پیش‌فرض' : 'Reset Default'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCustomizeHomeOpen(false)}
                className="rounded-lg bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
              >
                {isFa ? 'تأیید' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smart Schedule Preview Modal */}
      {smartModalOpen && smartAnalysis && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.smartPreviewTitle}
        >
          <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 shadow-xl max-h-[88vh] flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
              <div>
                <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.smartPreviewTitle}</h2>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.smartPreviewDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => setSmartModalOpen(false)}
                className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {smartAnalysis.overloaded && (
              <div className="rounded-xl border border-[#E6BFB8] dark:border-[#63322B] bg-[#FFF5F3] dark:bg-[#2E2225] px-3 py-2 text-xs text-[var(--dl-danger)] tabular-nums">
                {t.overloadedTag} ({formatDigits(smartAnalysis.overloadedMinutes, digits)} {t.minUnit})
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2">
              {smartAnalysis.proposals.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{t.smartEmptyMsg}</p>
              ) : (
                smartAnalysis.proposals.map((p) => (
                  <label
                    key={p.taskId}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(chosenProposalIds[p.taskId])}
                        onChange={(e) =>
                          setChosenProposalIds((prev) => ({ ...prev, [p.taskId]: e.target.checked }))
                        }
                        className="mt-0.5 h-4 w-4 accent-[var(--dl-brand)]"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--dl-ink)] truncate">{p.title}</div>
                        <div className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5">{p.reason}</div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-[var(--dl-primary-text)] shrink-0">
                      {formatDigits(`${p.proposedStartTime}–${p.proposedEndTime}`, digits)}
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  setSmartModalOpen(false);
                  openAssistantWithContext({
                    prompt: isFa
                      ? 'برنامه امروز را متناسب با ظرفیت و زمان‌های آزادم بهینه بچین.'
                      : 'Plan and optimize my schedule for today around my fixed commitments.',
                    autoRun: true,
                  });
                }}
                className="rounded-lg border border-[var(--dl-border)] px-3 py-2 text-xs font-semibold text-[var(--dl-primary-text)] hover:bg-[var(--dl-surface-muted)] min-h-[40px]"
              >
                {getTranslations(lang).assistant.proactive.ctaBtn}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSmartModalOpen(false)}
                  className="rounded-lg px-4 py-2 text-xs text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] min-h-[40px]"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                {smartAnalysis.proposals.length > 0 && (
                  <button
                    type="button"
                    onClick={handleApplySmartSchedule}
                    className="rounded-lg bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[40px]"
                  >
                    {t.smartApplyBtn}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
