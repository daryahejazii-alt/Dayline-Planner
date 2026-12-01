import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Copy,
  Eye,
  EyeOff,
  Flame,
  HeartPulse,
  Pill,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { addDaysIso, formatDateLabel, formatDigits, formatDualDate, todayIso } from '../../core/calendar';
import {
  computeDailyWorkload,
  computeDeadlinesDashboard,
  computeHabitStats,
  computeTaskGroupProgress,
  detectTimeConflicts,
  isTaskOverdue,
  projectClassesForDateRange,
  projectMedicationDosesForDate,
  sortTasksByMode,
} from '../../core/planner';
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

export const TodayView: React.FC = () => {
  const {
    store,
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
    reorderTasksDrag,
    applyDailyRollover,
    applySmartScheduleProposals,
    duplicateHabit,
    deleteHabit,
    toggleHabitForDate,
    logHabitNumericValue,
    toggleHabitRestDay,
    duplicateClass,
    deleteClass,
    duplicateMedication,
    deleteMedication,
    logMedicationDose,
    setActiveTab,
    openPlannerSection,
    openSettingsSection,
    openDetail,
    openQuickAddWithDefaults,
    updatePreferences,
    updateViewPreferences,
    updateDashboardModules,
    resetDashboardModulesDefault,
    toggleDashboardModuleCollapsed,
    setOnboardingOpen,
  } = useDayline();

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [smartModalOpen, setSmartModalOpen] = useState(false);
  const [chosenProposalIds, setChosenProposalIds] = useState<Record<string, boolean>>({});
  const [showCollapsedDone, setShowCollapsedDone] = useState(false);
  const [customizeHomeOpen, setCustomizeHomeOpen] = useState(false);

  // Filters & non-destructive drag-drop state
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);
  const [pendingManualOrderIds, setPendingManualOrderIds] = useState<string[] | null>(null);

  const today = todayIso();
  const tomorrow = addDaysIso(today, 1);
  const nowDate = new Date();
  const nowHHMM = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;

  const {
    mainThreeTasks,
    otherTodayTasks,
    overdueTasks,
    timedTasks,
    timeConflicts,
    workload,
    todayProgress,
    upcomingDeadlines,
    todayClasses,
    todayMedDoses,
    todayExercises,
    smartAnalysis,
  } = useMemo(() => {
    if (!store) {
      return {
        mainThreeTasks: [],
        otherTodayTasks: [],
        overdueTasks: [],
        timedTasks: [],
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
        smartAnalysis: null,
      };
    }

    const active = store.tasks
      .filter((t) => !t.deletedAt && !t.archivedAt)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const todayList = active.filter((t) => t.scheduledDate === today);
    const mainThree = todayList.filter((t) => t.isMainThree);
    const others = todayList.filter((t) => !t.isMainThree);
    const overdue = active.filter((t) => isTaskOverdue(t, today) && t.scheduledDate !== today);
    const timed = todayList
      .filter((t) => t.startTime)
      .sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''));

    const horizon = store.preferences.deadlineHorizonDays ?? 7;
    const allDeadlines = computeDeadlinesDashboard(store.tasks, store.plans, store.projects, today);
    const filteredDeadlines = allDeadlines.filter((d) => d.daysRemaining <= horizon).slice(0, 5);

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
      overdueTasks: overdue,
      timedTasks: timed,
      timeConflicts: detectTimeConflicts(store.tasks, today),
      workload: computeDailyWorkload(
        store.tasks,
        today,
        store.preferences.dailyCapacityMinutes,
        store.preferences.dailyCapacityTasks
      ),
      todayProgress: computeTaskGroupProgress(todayList, store.subtasks),
      upcomingDeadlines: filteredDeadlines.length > 0 ? filteredDeadlines : allDeadlines.slice(0, 4),
      todayClasses: classesToday,
      todayMedDoses: medDosesToday,
      todayExercises: exercisesToday,
      smartAnalysis: analysis,
    };
  }, [store, today, nowHHMM]);

  const completedVisibility: CompletedVisibility =
    store?.preferences.viewPreferences?.completedVisibility ?? 'show_all';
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
      list = projectFilter === 'none'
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

  const hr = nowDate.getHours();
  const greeting =
    hr < 12 ? t.greetingMorning : hr < 18 ? t.greetingAfternoon : t.greetingEvening;

  const activeHabits = habits.filter((h) => !h.deletedAt && !h.archivedAt);
  const activeProjects = store.projects.filter((p) => !p.deletedAt);

  // Merge dashboard modules with DEFAULT_DASHBOARD_MODULES so newly added modules appear
  const allModules = (() => {
    const existing = preferences.dashboardModules?.length > 0 ? preferences.dashboardModules : DEFAULT_DASHBOARD_MODULES;
    const map = new Map(existing.map((m) => [m.id, m]));
    DEFAULT_DASHBOARD_MODULES.forEach((def, idx) => {
      if (!map.has(def.id)) {
        map.set(def.id, { ...def, order: existing.length + idx });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  })();

  const orderedModules = allModules.filter((m) => m.visible);
  const isCollapsed = (modId: string) => Boolean(allModules.find((m) => m.id === modId)?.collapsed);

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
    overview: isFa ? 'پیشرفت و ظرفیت امروز' : "Today's Progress & Workload",
    priorities: t.mainThreeTitle,
    deadlines: t.deadlinesTitle,
    hourly_preview: t.scheduleTitle,
    tasks: t.otherTasksTitle,
    habits: t.habitsTitle,
    classes: t.classesTitle,
    health_meds: t.healthMedsTitle,
    schedule_health: t.classesMedTitle,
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
    statusFilter === 'all' && completedVisibility === 'collapse_completed'
      ? otherTodayTasks.filter((tk) => tk.status !== 'pending')
      : [];

  const handleDropTask = (targetId: string) => {
    setDragOverTaskId(null);
    if (!draggingTaskId || draggingTaskId === targetId) {
      setDraggingTaskId(null);
      return;
    }
    const ids = filteredOtherTodayTasks.map((tItem) => tItem.id);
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

  // Unified hourly preview items (tasks + classes + medications) filtered from current hour - 1 forward
  const minPreviewTime = `${String(Math.max(0, hr - 1)).padStart(2, '0')}:00`;
  const hourlyPreviewItems = [
    ...timedTasks.map((tk) => ({
      id: `tk-${tk.id}`,
      entityKind: 'task' as const,
      entityId: tk.id,
      title: tk.title,
      startTime: tk.startTime ?? '00:00',
      endTime: tk.endTime,
      done: tk.status === 'done',
      meta:
        tk.kind === 'appointment'
          ? isFa ? 'رویداد' : 'Event'
          : tk.kind === 'note'
            ? isFa ? 'یادداشت' : 'Note'
            : undefined,
    })),
    ...todayClasses.map((cls) => ({
      id: `cls-${cls.occurrenceId}`,
      entityKind: 'class' as const,
      entityId: cls.classId,
      title: cls.title,
      startTime: cls.startTime,
      endTime: cls.endTime,
      done: false,
      meta: cls.location || (isFa ? 'کلاس' : 'Class'),
    })),
    ...todayMedDoses.map((dose) => ({
      id: `med-${dose.doseKey}`,
      entityKind: 'medication' as const,
      entityId: dose.medication.id,
      title: `${dose.medication.name}${dose.medication.dosage ? ` (${dose.medication.dosage})` : ''}`,
      startTime: dose.scheduledTime,
      endTime: null as string | null,
      done: dose.state === 'taken',
      meta: isFa ? 'دارو' : 'Medicine',
    })),
  ]
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .filter((item) => item.startTime >= minPreviewTime || !item.done)
    .slice(0, 6);

  // Candidate tasks to quickly pin into Top 3 Priorities
  const candidateMainThreeTasks = otherTodayTasks.filter((tk) => tk.status === 'pending' && !tk.isMainThree);

  // SVG Ring calculation for Today's Progress
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, todayProgress.percent)) / 100);
  const loadPct = Math.min(100, Math.round(workload.loadRatio * 100));
  const workloadColor = workload.isOverloaded
    ? '#DC5252'
    : workload.loadRatio >= 0.85
      ? '#D5A52C'
      : workload.loadRatio >= 0.65
        ? '#426FA5'
        : '#77A894';

  const renderClassesCard = () => {
    const collapsed = isCollapsed('classes');
    return (
      <section
        key="classes"
        className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleDashboardModuleCollapsed('classes')}
            aria-expanded={!collapsed}
            className="flex items-center gap-1.5 text-start"
          >
            <BookOpen className="w-4 h-4 text-[var(--dl-primary-text)]" />
            <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.classesTitle}</h2>
            {collapsed ? <ChevronDown className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" /> : <ChevronUp className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" />}
          </button>
          <button
            type="button"
            onClick={() => openSettingsSection('classes')}
            className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
          >
            {isFa ? 'مدیریت کلاس‌ها' : 'Manage'}
          </button>
        </div>

        {!collapsed && (
          todayClasses.length === 0 ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--dl-ink-muted)]">{t.noClassesToday}</p>
              <button
                type="button"
                onClick={() => openQuickAddWithDefaults({ defaultType: 'class' })}
                className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline shrink-0"
              >
                + {isFa ? 'افزودن کلاس' : 'Add'}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {todayClasses.map((cls) => (
                <SwipeableActionRow
                  key={cls.occurrenceId}
                  testId={`today-class-${cls.occurrenceId}`}
                  itemLabel={cls.title}
                  onEdit={() => openDetail({ kind: 'class', id: cls.classId })}
                  onDelete={() => deleteClass(cls.classId)}
                  moreActions={[
                    {
                      id: 'duplicate',
                      label: isFa ? 'کپی کلاس' : 'Duplicate Class',
                      icon: <Copy className="w-3.5 h-3.5" />,
                      onSelect: () => duplicateClass(cls.classId),
                    },
                  ]}
                  surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 hover:border-[var(--dl-primary)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'class', id: cls.classId })}
                    className="w-full text-start flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--dl-ink)] truncate">{cls.title}</div>
                      <div className="text-[11px] text-[var(--dl-ink-muted)] truncate">
                        {t.nextClassLabel}
                        {cls.location ? ` · ${cls.location}` : ''}
                      </div>
                    </div>
                    <span className="font-mono-num shrink-0 text-[var(--dl-primary-text)] font-medium">
                      {formatDigits(`${cls.startTime}–${cls.endTime}`, digits)}
                    </span>
                  </button>
                </SwipeableActionRow>
              ))}
            </div>
          )
        )}
      </section>
    );
  };

  const renderHealthMedsCard = () => {
    const collapsed = isCollapsed('health_meds');
    return (
      <section
        key="health_meds"
        className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => toggleDashboardModuleCollapsed('health_meds')}
            aria-expanded={!collapsed}
            className="flex items-center gap-1.5 text-start"
          >
            <HeartPulse className="w-4 h-4 text-[var(--dl-health)]" />
            <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.healthMedsTitle}</h2>
            {collapsed ? <ChevronDown className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" /> : <ChevronUp className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" />}
          </button>
          <button
            type="button"
            onClick={() => openSettingsSection('health')}
            className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
          >
            {isFa ? 'مرکز سلامت' : 'Health Hub'}
          </button>
        </div>

        {!collapsed && (
          todayMedDoses.length === 0 && todayExercises.length === 0 ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--dl-ink-muted)]">{t.noMedsToday}</p>
              <button
                type="button"
                onClick={() => openQuickAddWithDefaults({ defaultType: 'exercise', scheduledDate: today })}
                className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline shrink-0"
              >
                + {isFa ? 'ثبت تمرین' : 'Log Workout'}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {todayMedDoses.map((dose) => (
                <SwipeableActionRow
                  key={dose.doseKey}
                  testId={`today-med-${dose.doseKey}`}
                  itemLabel={dose.medication.name}
                  onEdit={() => openDetail({ kind: 'medication', id: dose.medication.id })}
                  onDelete={() => deleteMedication(dose.medication.id)}
                  moreActions={[
                    {
                      id: 'duplicate',
                      label: isFa ? 'کپی دارو' : 'Duplicate Medication',
                      icon: <Copy className="w-3.5 h-3.5" />,
                      onSelect: () => duplicateMedication(dose.medication.id),
                    },
                  ]}
                  surfaceClassName="flex items-center justify-between gap-2 border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'medication', id: dose.medication.id })}
                    className="flex items-center gap-2 min-w-0 flex-1 text-start hover:text-[var(--dl-primary-text)]"
                  >
                    <Pill className="w-3.5 h-3.5 text-[var(--dl-success)] shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--dl-ink)] truncate" dir="auto">
                        {dose.medication.name}
                        {dose.medication.dosage ? ` · ${dose.medication.dosage}` : ''}
                      </div>
                      <div className="text-[11px] text-[var(--dl-ink-muted)] font-mono-num">
                        {formatDigits(dose.scheduledTime, digits)} ·{' '}
                        {isFa
                          ? dose.state === 'taken'
                            ? 'مصرف‌شده'
                            : dose.state === 'skipped'
                              ? 'ردشده'
                              : dose.state === 'not_taken'
                                ? 'مصرف‌نشده'
                                : 'در پیش'
                          : dose.state === 'not_taken'
                            ? 'not taken'
                            : dose.state}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => logMedicationDose(dose.medication.id, today, dose.scheduledTime, 'taken')}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                        dose.state === 'taken'
                          ? 'bg-[var(--dl-success)] text-white'
                          : 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                      }`}
                    >
                      {t.takeMedBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => logMedicationDose(dose.medication.id, today, dose.scheduledTime, 'skipped')}
                      className="rounded-md border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-1 text-[11px] text-[var(--dl-ink-muted)]"
                    >
                      {t.skipMedBtn}
                    </button>
                  </div>
                </SwipeableActionRow>
              ))}

              {todayExercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => openDetail({ kind: 'exercise', id: ex.id })}
                  className="w-full text-start flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs hover:border-[var(--dl-primary)]"
                >
                  <span className="font-medium text-[var(--dl-ink)] truncate">{ex.activityType}</span>
                  <span className="font-mono-num text-[var(--dl-success)] font-semibold shrink-0">
                    {formatDigits(ex.durationMinutes, digits)} {t.minUnit}
                  </span>
                </button>
              ))}
            </div>
          )
        )}
      </section>
    );
  };

  const renderModule = (modId: string) => {
    switch (modId) {
      case 'overview':
        return (
          <section
            key="overview"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--dl-ink-muted)]">
                  {greeting}
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {dual.weekdayName}
                  {preferences.showDualDates && (
                    <>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="tabular-nums">{dual.secondary}</span>
                    </>
                  )}
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-bold font-editorial text-[var(--dl-ink)] tabular-nums">
                  {dual.primary}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomizeHomeOpen(true)}
                  data-testid="customize-home-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)] transition-colors whitespace-nowrap min-h-[40px]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{t.customizeHome}</span>
                </button>
                <button
                  type="button"
                  onClick={openSmartSchedulePreview}
                  data-testid="today-smart-schedule-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-primary-soft)] px-3 py-2 text-xs font-medium text-[var(--dl-primary-soft-ink)] hover:opacity-90 transition-opacity whitespace-nowrap min-h-[40px]"
                >
                  <Clock className="w-3.5 h-3.5" />
                  {t.smartLayoutBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('assistant')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--dl-primary)] px-3 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] transition-colors whitespace-nowrap min-h-[40px]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isFa ? 'دستیار هوشمند' : 'Assistant'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--dl-border-soft)] pt-4 items-center">
              {/* Graphical SVG Today's Progress Ring */}
              <div className="flex items-center gap-3.5" data-testid="today-progress-widget">
                <div className="relative h-14 w-14 shrink-0">
                  <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90" aria-hidden="true">
                    <circle
                      cx="28"
                      cy="28"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--dl-surface-muted)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="28"
                      cy="28"
                      r={ringRadius}
                      fill="none"
                      stroke={todayProgress.percent >= 100 ? 'var(--dl-success)' : 'var(--dl-primary)'}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-300"
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold font-mono-num text-[var(--dl-ink)]">
                    {formatDigits(todayProgress.percent, digits)}{pctSign}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[var(--dl-ink)]">{t.progressLabel}</span>
                    <span className="text-[var(--dl-ink-muted)] tabular-nums">
                      {formatDigits(`${todayProgress.doneCount}/${todayProgress.totalActive}`, digits)} {t.tasksWord}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--dl-surface-muted)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${todayProgress.percent}%`,
                        backgroundColor: todayProgress.percent >= 100 ? 'var(--dl-success)' : 'var(--dl-primary)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Segmented Workload Bar */}
              <div data-testid="today-workload-widget">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[var(--dl-ink)]">{t.capacityLabel}</span>
                  <span
                    className={`tabular-nums ${
                      workload.isOverloaded ? 'font-semibold text-[var(--dl-danger)]' : 'text-[var(--dl-ink-muted)]'
                    }`}
                  >
                    {formatDigits(workload.totalMinutes, digits)} {t.ofWord} {formatDigits(workload.capacityMinutes, digits)} {t.minUnit}
                    {workload.isOverloaded ? ` · ${t.overloadedTag}` : ''}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--dl-surface-muted)] flex gap-0.5 p-0.5">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${loadPct}%`,
                      backgroundColor: workloadColor,
                    }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--dl-ink-subtle)] tabular-nums">
                  <span>{formatDigits(workload.taskCount, digits)} / {formatDigits(workload.capacityTasks, digits)} {t.tasksWord}</span>
                  <span>{formatDigits(loadPct, digits)}{pctSign}</span>
                </div>
              </div>
            </div>

            {timeConflicts.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-[#E6BFB8] dark:border-[#63322B] bg-[#FFF5F3] dark:bg-[#2A181A] px-3.5 py-2.5 text-xs text-[var(--dl-danger)]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {t.conflictMsg(
                    timeConflicts[0].taskATitle,
                    timeConflicts[0].taskBTitle,
                    formatDigits(timeConflicts[0].overlapMinutes, digits)
                  )}
                </span>
              </div>
            )}

            {overdueTasks.length > 0 && (
              <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--dl-danger)]">
                    {t.overdueTitle(formatDigits(overdueTasks.length, digits))}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        applyDailyRollover(overdueTasks.map((tk) => ({ taskId: tk.id, action: 'today' })))
                      }
                      className="rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-xs font-medium text-[var(--dl-primary-soft-ink)] hover:opacity-90"
                    >
                      {t.moveToToday}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyDailyRollover(overdueTasks.map((tk) => ({ taskId: tk.id, action: 'tomorrow' })))
                      }
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                    >
                      {t.moveToTomorrow}
                    </button>
                  </div>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {overdueTasks.map((task) => (
                    <div key={task.id} className="space-y-1">
                      <TaskRow task={task} compact />
                      <div className="flex flex-wrap items-center justify-start sm:justify-end gap-x-2.5 gap-y-1 px-1 text-[11px] sm:text-xs">
                        <button
                          type="button"
                          onClick={() => updateTask(task.id, { scheduledDate: today })}
                          className="font-medium text-[var(--dl-primary-text)] hover:underline whitespace-nowrap"
                        >
                          {t.moveToToday}
                        </button>
                        <span aria-hidden="true" className="text-[var(--dl-border)]">·</span>
                        <button
                          type="button"
                          onClick={() => updateTask(task.id, { scheduledDate: tomorrow })}
                          className="text-[var(--dl-ink-muted)] hover:underline whitespace-nowrap"
                        >
                          {t.moveToTomorrow}
                        </button>
                        <span aria-hidden="true" className="text-[var(--dl-border)]">·</span>
                        <button
                          type="button"
                          onClick={() => updateTask(task.id, { scheduledDate: null, bucket: 'inbox' })}
                          className="text-[var(--dl-ink-muted)] hover:underline whitespace-nowrap"
                        >
                          {t.moveToInbox}
                        </button>
                        <span aria-hidden="true" className="text-[var(--dl-border)]">·</span>
                        <button
                          type="button"
                          onClick={() => setTaskStatus(task.id, 'wont_do')}
                          className="text-[var(--dl-ink-muted)] hover:underline whitespace-nowrap"
                        >
                          {t.wontDoBtn}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        );

      case 'priorities': {
        const collapsed = isCollapsed('priorities');
        return (
          <section
            key="priorities"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 sm:p-5"
          >
            <div className="flex items-center justify-between mb-3 gap-2">
              <button
                type="button"
                onClick={() => toggleDashboardModuleCollapsed('priorities')}
                aria-expanded={!collapsed}
                className="flex items-center gap-2 text-start"
              >
                <Star className="w-4 h-4 text-[var(--dl-primary-text)] fill-current" />
                <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.mainThreeTitle}</h2>
                {collapsed ? <ChevronDown className="w-4 h-4 text-[var(--dl-ink-subtle)]" /> : <ChevronUp className="w-4 h-4 text-[var(--dl-ink-subtle)]" />}
              </button>
              <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDigits(mainThreeTasks.length, digits)} {t.ofThree}
              </span>
            </div>

            {!collapsed && (
              <div className="space-y-2.5">
                {[0, 1, 2].map((slotIdx) => {
                  const task = mainThreeTasks[slotIdx];
                  if (task) {
                    return (
                      <div key={task.id} className="flex items-stretch gap-1.5 sm:gap-2">
                        <span
                          className="w-5 sm:w-6 shrink-0 flex items-center justify-center rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] font-mono-num text-[11px] sm:text-xs font-bold"
                          aria-hidden="true"
                        >
                          {formatDigits(slotIdx + 1, digits)}
                        </span>
                        <div className="flex-1 min-w-0">
                          <TaskRow task={task} showOrderControls />
                        </div>
                      </div>
                    );
                  }
                  if (slotIdx === mainThreeTasks.length) {
                    return (
                      <div
                        key={`empty-slot-${slotIdx}`}
                        className="rounded-xl border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
                          <span className="w-5 h-5 rounded-md bg-[var(--dl-surface-muted)] flex items-center justify-center font-mono-num text-[11px] font-bold">
                            {formatDigits(slotIdx + 1, digits)}
                          </span>
                          <span>{mainThreeTasks.length === 0 ? t.mainThreeEmpty : (isFa ? 'جایگاه اولویت خالی' : 'Open priority slot')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {candidateMainThreeTasks.length > 0 && (
                            <select
                              aria-label={isFa ? 'انتخاب از کارهای امروز' : 'Pin task from Today'}
                              value=""
                              onChange={(e) => {
                                if (e.target.value) updateTask(e.target.value, { isMainThree: true });
                              }}
                              className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)]"
                            >
                              <option value="">{isFa ? 'انتخاب از کارهای امروز...' : 'Pick from Today...'}</option>
                              {candidateMainThreeTasks.map((c) => (
                                <option key={c.id} value={c.id}>{c.title}</option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            onClick={() => openQuickAddWithDefaults({ scheduledDate: today })}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isFa ? 'جدید' : 'Add'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            )}
          </section>
        );
      }

      case 'deadlines': {
        const collapsed = isCollapsed('deadlines');
        return (
          <section
            key="deadlines"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => toggleDashboardModuleCollapsed('deadlines')}
                aria-expanded={!collapsed}
                className="flex items-center gap-1.5 text-start"
              >
                <CalendarClock className="w-4 h-4 text-[var(--dl-primary-text)]" />
                <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.deadlinesTitle}</h2>
                {collapsed ? <ChevronDown className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" /> : <ChevronUp className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" />}
              </button>
              <button
                type="button"
                onClick={() => openPlannerSection('deadlines')}
                className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
              >
                {t.deadlinesBtn}
              </button>
            </div>
            {!collapsed && (
              upcomingDeadlines.length === 0 ? (
                <p className="text-xs text-[var(--dl-ink-muted)]">{t.noDeadlines}</p>
              ) : (
                <div className="space-y-1.5">
                  {upcomingDeadlines.map((d) => (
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
                      surfaceClassName="border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 hover:border-[var(--dl-primary)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => openDetail({ kind: d.kind, id: d.id })}
                        className="w-full flex items-center justify-between gap-2 text-xs text-start"
                      >
                        <span className="font-medium text-[var(--dl-ink)] truncate" dir="auto">{d.title}</span>
                        <span
                          className={`shrink-0 tabular-nums ${
                            d.isOverdue || d.daysRemaining <= 1
                              ? 'text-[var(--dl-danger)] font-semibold'
                              : 'text-[var(--dl-ink-muted)]'
                          }`}
                        >
                          {formatDateLabel(d.deadline, preferences.primaryCalendar, digits, false, lang)}
                        </span>
                      </button>
                    </SwipeableActionRow>
                  ))}
                </div>
              )
            )}
          </section>
        );
      }

      case 'hourly_preview': {
        const collapsed = isCollapsed('hourly_preview');
        return (
          <section
            key="hourly_preview"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => toggleDashboardModuleCollapsed('hourly_preview')}
                aria-expanded={!collapsed}
                className="flex items-center gap-1.5 text-start"
              >
                <Clock className="w-4 h-4 text-[var(--dl-primary-text)]" />
                <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.scheduleTitle}</h2>
                {collapsed ? <ChevronDown className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" /> : <ChevronUp className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('timeline')}
                className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
              >
                {t.openHourlyBtn}
              </button>
            </div>
            {!collapsed && (
              hourlyPreviewItems.length === 0 ? (
                <div className="py-2 space-y-2">
                  <p className="text-xs text-[var(--dl-ink-muted)]">{t.noTimedTasks}</p>
                  <button
                    type="button"
                    onClick={() => openQuickAddWithDefaults({ scheduledDate: today, startTime: '09:00', endTime: '10:00' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dl-primary-soft-ink)]"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{isFa ? 'زمان‌بندی کار جدید' : 'Schedule Time Block'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {hourlyPreviewItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openDetail({ kind: item.entityKind, id: item.entityId })}
                      className={`w-full text-start flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs hover:border-[var(--dl-primary)] transition-colors ${
                        item.done
                          ? 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-subtle)]'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <span className={`font-medium truncate block ${item.done ? 'line-through' : ''}`} dir="auto">
                          {item.title}
                        </span>
                        {item.meta && (
                          <span className="text-[11px] text-[var(--dl-ink-muted)]">{item.meta}</span>
                        )}
                      </div>
                      <span className="font-mono-num shrink-0 text-[var(--dl-primary-text)] font-medium">
                        {formatDigits(item.startTime, digits)}
                        {item.endTime ? `–${formatDigits(item.endTime, digits)}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )
            )}
          </section>
        );
      }

      case 'tasks':
        return (
          <section
            key="tasks"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 sm:p-5 space-y-3"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.otherTasksTitle}</h2>
                  <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                    {formatDigits(filteredOtherTodayTasks.length, digits)} {t.itemsUnit}
                  </span>
                </div>

                {filteredOtherTodayTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectionMode((v) => !v);
                      setSelectedIds([]);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      selectionMode
                        ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                        : 'border-[var(--dl-border)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>{t.bulkModeBtn}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* All | Pending | Done tabs */}
                <div className="flex items-center rounded-lg bg-[var(--dl-surface-muted)] p-0.5 text-[11px]" role="group" aria-label={isFa ? 'فیلتر وضعیت' : 'Task status filter'}>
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
                      className={`rounded-md px-2 py-1 font-medium ${
                        statusFilter === tab.id ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Priority Filter */}
                <select
                  aria-label={isFa ? 'فیلتر اولویت' : 'Filter by priority'}
                  data-testid="today-priority-filter"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
                  className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs min-h-[32px]"
                >
                  <option value="all">{isFa ? 'همه اولویت‌ها' : 'All flags'}</option>
                  <option value="urgent">{isFa ? 'فوری (قرمز)' : 'Urgent (Red)'}</option>
                  <option value="high">{isFa ? 'بالا (قرمز)' : 'High (Red)'}</option>
                  <option value="medium">{isFa ? 'متوسط (زرد)' : 'Medium (Yellow)'}</option>
                  <option value="low">{isFa ? 'پایین (آبی)' : 'Low (Blue)'}</option>
                  <option value="none">{isFa ? 'بدون پرچم' : 'Unflagged'}</option>
                </select>

                {/* Project Filter */}
                {activeProjects.length > 0 && (
                  <select
                    aria-label={isFa ? 'فیلتر پروژه' : 'Filter by project'}
                    data-testid="today-project-filter"
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs min-h-[32px] max-w-[140px]"
                  >
                    <option value="all">{isFa ? 'همه پروژه‌ها' : 'All projects'}</option>
                    <option value="none">{isFa ? 'بدون پروژه' : 'No project'}</option>
                    {activeProjects.map((pr) => (
                      <option key={pr.id} value={pr.id}>{pr.title}</option>
                    ))}
                  </select>
                )}

                {/* Non-destructive Sort Mode */}
                <select
                  aria-label={t.sortLabel}
                  data-testid="today-sort-mode"
                  value={todaySortMode}
                  onChange={(e) => {
                    setPendingManualOrderIds(null);
                    updateViewPreferences({ todaySortMode: e.target.value as TaskSortMode });
                  }}
                  className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs min-h-[32px]"
                >
                  <option value="priority">{t.sortLabel}: {t.sortPriority}</option>
                  <option value="manual">{t.sortLabel}: {t.sortManual}</option>
                  <option value="due_date">{t.sortLabel}: {t.sortDueDate}</option>
                  <option value="scheduled_time">{t.sortLabel}: {t.sortTime}</option>
                  <option value="created">{t.sortLabel}: {t.sortCreated}</option>
                  <option value="alphabetical">{t.sortLabel}: {t.sortAlpha}</option>
                </select>

                <select
                  aria-label={isFa ? 'نمایش کارهای تکمیل‌شده' : 'Completed tasks visibility'}
                  data-testid="today-completed-visibility"
                  value={completedVisibility}
                  onChange={(e) => updateViewPreferences({ completedVisibility: e.target.value as CompletedVisibility })}
                  className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs min-h-[32px]"
                >
                  <option value="show_all">{isFa ? 'نمایش همه' : 'Show all'}</option>
                  <option value="hide_completed">{isFa ? 'مخفی‌سازی تکمیل‌شده‌ها' : 'Hide completed'}</option>
                  <option value="collapse_completed">{isFa ? 'بستن تکمیل‌شده‌ها' : 'Collapse completed'}</option>
                  <option value="completed_only">{isFa ? 'فقط تکمیل‌شده‌ها' : 'Completed only'}</option>
                </select>
              </div>
            </div>

            {/* Non-destructive priority sort confirmation prompt on drag-drop */}
            {pendingManualOrderIds && (
              <div
                data-testid="manual-sort-confirm-banner"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] px-3.5 py-2.5 text-xs"
              >
                <span className="font-medium text-[var(--dl-primary-soft-ink)]">
                  {isFa
                    ? 'برای ذخیره ترتیب دستی بدون تغییر اولویت کارها، حالت مرتب‌سازی به «دستی» تغییر کند؟'
                    : 'Switch sort mode to Manual to keep this drag order without changing task priority flags?'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      updateViewPreferences({ todaySortMode: 'manual' });
                      reorderTasksDrag(pendingManualOrderIds);
                      setPendingManualOrderIds(null);
                    }}
                    className="rounded-lg bg-[var(--dl-primary)] px-3 py-1.5 font-semibold text-white"
                  >
                    {isFa ? 'بله، مرتب‌سازی دستی' : 'Switch to Manual'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingManualOrderIds(null)}
                    className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1.5 text-[var(--dl-ink-muted)]"
                  >
                    {isFa ? 'انصراف' : 'Keep Priority'}
                  </button>
                </div>
              </div>
            )}

            {selectionMode && selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] px-3 py-2 text-xs">
                <span className="font-semibold text-[var(--dl-primary-soft-ink)] tabular-nums">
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
                    className="rounded-md bg-[var(--dl-primary)] px-2.5 py-1 font-medium text-white"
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

            {filteredOtherTodayTasks.length === 0 ? (
              <div className="py-5 text-center space-y-2">
                <p className="text-xs text-[var(--dl-ink-muted)]">{t.otherTasksEmpty}</p>
                <div className="flex items-center justify-center gap-2">
                  {(priorityFilter !== 'all' || projectFilter !== 'all' || statusFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        setPriorityFilter('all');
                        setProjectFilter('all');
                      }}
                      className="rounded-lg border border-[var(--dl-border)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)]"
                    >
                      {isFa ? 'پاک‌کردن فیلترها' : 'Clear filters'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openQuickAddWithDefaults({ scheduledDate: today })}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isFa ? 'افزودن کار جدید' : 'Quick Add Task'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredOtherTodayTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    showOrderControls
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
            )}

            {collapsedDoneTodayTasks.length > 0 && (
              <div className="pt-2 border-t border-[var(--dl-border-soft)]">
                <button
                  type="button"
                  onClick={() => setShowCollapsedDone((v) => !v)}
                  className="text-xs font-semibold text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] flex items-center gap-1.5"
                >
                  <span>
                    {showCollapsedDone
                      ? isFa ? 'مخفی کردن تکمیل‌شده‌ها' : 'Hide completed'
                      : isFa
                        ? `نمایش ${formatDigits(collapsedDoneTodayTasks.length, digits)} مورد تکمیل‌شده`
                        : `Show ${formatDigits(collapsedDoneTodayTasks.length, digits)} completed`}
                  </span>
                </button>
                {showCollapsedDone && (
                  <div className="mt-2 space-y-2">
                    {collapsedDoneTodayTasks.map((task) => (
                      <TaskRow key={task.id} task={task} compact />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        );

      case 'habits': {
        const collapsed = isCollapsed('habits');
        return (
          <section
            key="habits"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => toggleDashboardModuleCollapsed('habits')}
                aria-expanded={!collapsed}
                className="flex items-center gap-1.5 hover:text-[var(--dl-primary-text)]"
              >
                <Flame className="w-4 h-4 text-[var(--dl-success)]" />
                <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.habitsTitle}</h2>
                {collapsed ? <ChevronDown className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" /> : <ChevronUp className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" />}
              </button>
              <button
                type="button"
                onClick={() => openPlannerSection('habits')}
                className="text-xs text-[var(--dl-ink-muted)] hover:text-[var(--dl-primary-text)] tabular-nums"
              >
                {formatDigits(
                  activeHabits.filter((h) => computeHabitStats(h, habitLogs, today).todayCompleted).length,
                  digits
                )}
                /{formatDigits(activeHabits.length, digits)}
              </button>
            </div>
            {!collapsed && (
              <div className="space-y-2">
                {activeHabits.map((habit) => {
                  const stats = computeHabitStats(habit, habitLogs, today);
                  const habitMoreActions = [
                    {
                      id: 'duplicate',
                      label: isFa ? 'کپی عادت' : 'Duplicate',
                      icon: <Copy className="w-3.5 h-3.5" />,
                      onSelect: () => duplicateHabit(habit.id),
                    },
                    {
                      id: 'rest',
                      label: stats.todayIsRest
                        ? isFa ? 'لغو روز استراحت' : 'Unmark Rest Day'
                        : isFa ? 'ثبت روز استراحت' : 'Rest Day',
                      icon: <Coffee className="w-3.5 h-3.5" />,
                      onSelect: () => toggleHabitRestDay(habit.id, today),
                    },
                  ];

                  if (habit.habitType === 'numeric' || habit.habitType === 'duration') {
                    const isDuration = habit.habitType === 'duration';
                    const stepAmount = isDuration ? 5 : 1;
                    const unitLabel = isDuration ? (habit.unit || t.minUnit) : habit.unit;
                    const target = habit.targetValue ?? (isDuration ? 20 : 1);
                    const pct = Math.min(100, Math.round((stats.todayValue / Math.max(1, target)) * 100));
                    return (
                      <SwipeableActionRow
                        key={habit.id}
                        testId={`today-habit-${habit.id}`}
                        itemLabel={habit.title}
                        onEdit={() => openDetail({ kind: 'habit', id: habit.id })}
                        onDelete={() => deleteHabit(habit.id)}
                        moreActions={habitMoreActions}
                        surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[44px] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openDetail({ kind: 'habit', id: habit.id })}
                            className="min-w-0 flex-1 text-start hover:text-[var(--dl-primary-text)]"
                          >
                            <div className="font-medium text-[var(--dl-ink)] truncate">{habit.title}</div>
                            <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                              {formatDigits(stats.todayValue, digits)} / {formatDigits(target, digits)} {unitLabel}
                              {stats.currentStreak > 0 && ` · ${formatDigits(stats.currentStreak, digits)}d`}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => logHabitNumericValue(habit.id, today, stats.todayValue + stepAmount)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition-colors shrink-0 ${
                              stats.todayCompleted
                                ? 'bg-[var(--dl-success)] text-white'
                                : 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{formatDigits(stepAmount, digits)}{isDuration ? 'm' : ''}</span>
                          </button>
                        </div>
                        <div className="h-1 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: stats.todayCompleted ? 'var(--dl-success)' : 'var(--dl-primary)' }}
                          />
                        </div>
                      </SwipeableActionRow>
                    );
                  }

                  return (
                    <SwipeableActionRow
                      key={habit.id}
                      testId={`today-habit-${habit.id}`}
                      itemLabel={habit.title}
                      onEdit={() => openDetail({ kind: 'habit', id: habit.id })}
                      onDelete={() => deleteHabit(habit.id)}
                      moreActions={habitMoreActions}
                      surfaceClassName={`w-full flex items-center justify-between gap-2 border px-3 py-2 text-xs transition-colors min-h-[44px] ${
                        stats.todayCompleted
                          ? 'border-[#B9D1B3] dark:border-[#2E4D3E] bg-[#E8F3EC] dark:bg-[#16271F] text-[#224A34] dark:text-[#8CD1AC] font-medium'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] hover:bg-[var(--dl-surface-subtle)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openDetail({ kind: 'habit', id: habit.id })}
                        className="min-w-0 flex-1 text-start truncate hover:underline"
                      >
                        {habit.title}
                        {stats.currentStreak > 0 && (
                          <span className="ms-2 text-[11px] opacity-75 tabular-nums">
                            · {formatDigits(stats.currentStreak, digits)}d
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleHabitForDate(habit.id, today)}
                        aria-pressed={stats.todayCompleted}
                        aria-label={habit.title}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                          stats.todayCompleted
                            ? 'border-[var(--dl-success)] bg-[var(--dl-success)] text-white'
                            : 'border-[var(--dl-ink-subtle)] bg-[var(--dl-surface)]'
                        }`}
                      >
                        {stats.todayCompleted && <Check className="w-3.5 h-3.5" />}
                      </button>
                    </SwipeableActionRow>
                  );
                })}
              </div>
            )}
          </section>
        );
      }

      case 'classes':
        return renderClassesCard();

      case 'health_meds':
        return renderHealthMedsCard();

      case 'schedule_health':
        return (
          <div key="schedule_health" className="space-y-6">
            {renderClassesCard()}
            {renderHealthMedsCard()}
          </div>
        );

      default:
        return null;
    }
  };

  const mainIds = new Set(['overview', 'priorities', 'tasks']);
  const mainModules = orderedModules.filter((m) => mainIds.has(m.id));
  const sideModules = orderedModules.filter((m) => !mainIds.has(m.id));

  return (
    <div className="space-y-6">
      {/* Non-blocking Onboarding Welcome Banner */}
      {preferences.onboardingCompleted === false && (
        <div
          data-testid="onboarding-banner"
          className="rounded-2xl border border-[var(--dl-primary)]/35 bg-[var(--dl-primary-soft)] p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--dl-primary-soft-ink)]">{t.onboardingBannerTitle}</h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.onboardingBannerDesc}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOnboardingOpen(true)}
              className="rounded-xl bg-[var(--dl-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--dl-primary-hover)]"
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

      {mainModules.some((m) => m.id === 'overview') && renderModule('overview')}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {mainModules.filter((m) => m.id !== 'overview').map((m) => renderModule(m.id))}
        </div>
        <div className="lg:col-span-4 space-y-6">
          {sideModules.map((m) => renderModule(m.id))}
        </div>
      </div>

      {/* Inline Customize Home Drawer / Modal */}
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
                  {isFa ? 'ترتیب، نمایش یا جمع‌کردن بخش‌های صفحه امروز را تنظیم کنید.' : 'Reorder, show/hide, or collapse Today screen widgets.'}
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
                className="rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--dl-primary-hover)]"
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
              <div className="rounded-xl border border-[#E6BFB8] dark:border-[#63322B] bg-[#FFF5F3] dark:bg-[#2A181A] px-3 py-2 text-xs text-[var(--dl-danger)] tabular-nums">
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
                        className="mt-0.5 h-4 w-4 accent-[var(--dl-primary)]"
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

            <div className="flex items-center justify-end gap-2 border-t border-[var(--dl-border-soft)] pt-3">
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
                  className="rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] min-h-[40px]"
                >
                  {t.smartApplyBtn}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
