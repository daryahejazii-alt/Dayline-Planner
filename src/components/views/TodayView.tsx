import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  Clock,
  Flame,
  Pill,
  Plus,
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
} from '../../core/planner';
import { analyzeAndProposeSchedule, type ScheduleProposalItem } from '../../core/scheduler';
import { DEFAULT_DASHBOARD_MODULES, type CompletedVisibility } from '../../schema/dayline';
import { getTranslations } from '../../i18n/translations';
import { TaskRow } from '../shared/TaskRow';

export const TodayView: React.FC = () => {
  const {
    store,
    updateTask,
    bulkUpdateTasks,
    setTaskStatus,
    softDeleteTask,
    applyDailyRollover,
    applySmartScheduleProposals,
    toggleHabitForDate,
    logHabitNumericValue,
    logMedicationDose,
    setActiveTab,
    openPlannerSection,
    openSettingsSection,
    openDetail,
    openQuickAddWithDefaults,
    updateViewPreferences,
    setAiModalOpen,
  } = useDayline();

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [smartModalOpen, setSmartModalOpen] = useState(false);
  const [chosenProposalIds, setChosenProposalIds] = useState<Record<string, boolean>>({});
  const [showCollapsedDone, setShowCollapsedDone] = useState(false);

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
      smartAnalysis: analysis,
    };
  }, [store, today, nowHHMM]);

  if (!store) return null;
  const { preferences, habits, habitLogs } = store;
  const lang = preferences.language;
  const t = getTranslations(lang).today;
  const digits = preferences.digitStyle;
  const dual = formatDualDate(today, preferences.primaryCalendar, digits, lang);
  const pctSign = lang === 'fa' ? '٪' : '%';

  const hr = nowDate.getHours();
  const greeting =
    hr < 12 ? t.greetingMorning : hr < 18 ? t.greetingAfternoon : t.greetingEvening;

  const activeHabits = habits.filter((h) => !h.deletedAt && !h.archivedAt);
  const orderedModules = (
    preferences.dashboardModules?.length > 0 ? preferences.dashboardModules : DEFAULT_DASHBOARD_MODULES
  )
    .slice()
    .sort((a, b) => a.order - b.order)
    .filter((m) => m.visible);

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

  const completedVisibility: CompletedVisibility =
    preferences.viewPreferences?.completedVisibility ?? 'show_all';

  const visibleOtherTodayTasks =
    completedVisibility === 'hide_completed'
      ? otherTodayTasks.filter((tk) => tk.status === 'pending')
      : completedVisibility === 'completed_only'
        ? otherTodayTasks.filter((tk) => tk.status !== 'pending')
        : completedVisibility === 'collapse_completed'
          ? otherTodayTasks.filter((tk) => tk.status === 'pending')
          : otherTodayTasks;

  const collapsedDoneTodayTasks =
    completedVisibility === 'collapse_completed'
      ? otherTodayTasks.filter((tk) => tk.status !== 'pending')
      : [];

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
      meta: tk.kind === 'appointment' ? (lang === 'fa' ? 'قرار' : 'Appt') : undefined,
    })),
    ...todayClasses.map((cls) => ({
      id: `cls-${cls.occurrenceId}`,
      entityKind: 'class' as const,
      entityId: cls.classId,
      title: cls.title,
      startTime: cls.startTime,
      endTime: cls.endTime,
      done: false,
      meta: cls.location || (lang === 'fa' ? 'کلاس' : 'Class'),
    })),
    ...todayMedDoses.map((dose) => ({
      id: `med-${dose.doseKey}`,
      entityKind: 'medication' as const,
      entityId: dose.medication.id,
      title: `${dose.medication.name}${dose.medication.dosage ? ` (${dose.medication.dosage})` : ''}`,
      startTime: dose.scheduledTime,
      endTime: null as string | null,
      done: dose.state === 'taken',
      meta: lang === 'fa' ? 'دارو' : 'Medicine',
    })),
  ]
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .filter((item) => item.startTime >= minPreviewTime || !item.done)
    .slice(0, 6);

  const renderModule = (modId: string) => {
    switch (modId) {
      case 'overview':
        return (
          <section
            key="overview"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4"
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
                <h1 className="mt-1 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                  {dual.primary}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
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
                  onClick={() => setAiModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--dl-primary)] px-3 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] transition-colors whitespace-nowrap min-h-[40px]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {lang === 'fa' ? 'دستیار هوشمند' : 'Assistant'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--dl-border-soft)] pt-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-[var(--dl-ink)]">{t.progressLabel}</span>
                  <span className="text-[var(--dl-ink-muted)] tabular-nums">
                    {formatDigits(`${todayProgress.doneCount}/${todayProgress.totalActive}`, digits)} {t.tasksWord} ({formatDigits(todayProgress.percent, digits)}{pctSign})
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--dl-surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--dl-primary)] transition-all duration-300"
                    style={{ width: `${todayProgress.percent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-[var(--dl-ink)]">{t.capacityLabel}</span>
                  <span
                    className={`tabular-nums ${
                      workload.isOverloaded ? 'font-semibold text-[var(--dl-danger)]' : 'text-[var(--dl-ink-muted)]'
                    }`}
                  >
                    {formatDigits(workload.totalMinutes, digits)} {t.ofWord} {formatDigits(workload.capacityMinutes, digits)} {t.minUnit}
                    {workload.isOverloaded ? ` · ${t.overloadedTag}` : ''}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--dl-surface-muted)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round(workload.loadRatio * 100))}%`,
                      backgroundColor: workload.isOverloaded ? 'var(--dl-danger)' : 'var(--dl-success)',
                    }}
                  />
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
                      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 px-1 text-xs">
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

      case 'priorities':
        return (
          <section
            key="priorities"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-[var(--dl-primary-text)] fill-current" />
                <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.mainThreeTitle}</h2>
              </div>
              <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDigits(mainThreeTasks.length, digits)} {t.ofThree}
              </span>
            </div>

            {mainThreeTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 text-center space-y-2">
                <p className="text-xs text-[var(--dl-ink-muted)]">{t.mainThreeEmpty}</p>
                <button
                  type="button"
                  onClick={() => openQuickAddWithDefaults({ scheduledDate: today })}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'fa' ? 'افزودن اولویت' : 'Quick Add Priority'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {mainThreeTasks.map((task) => (
                  <TaskRow key={task.id} task={task} showOrderControls />
                ))}
              </div>
            )}
          </section>
        );

      case 'deadlines':
        return (
          <section
            key="deadlines"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-[var(--dl-primary-text)]" />
                <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.deadlinesTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => openPlannerSection('deadlines')}
                className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
              >
                {t.deadlinesBtn}
              </button>
            </div>
            {upcomingDeadlines.length === 0 ? (
              <p className="text-xs text-[var(--dl-ink-muted)]">{t.noDeadlines}</p>
            ) : (
              <div className="divide-y divide-[var(--dl-border-soft)]">
                {upcomingDeadlines.map((d) => (
                  <button
                    key={`${d.kind}-${d.id}`}
                    type="button"
                    onClick={() => openDetail({ kind: d.kind, id: d.id })}
                    className="w-full flex items-center justify-between gap-2 py-2 px-1 rounded-lg text-xs text-start hover:bg-[var(--dl-surface-subtle)] transition-colors"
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
                ))}
              </div>
            )}
          </section>
        );

      case 'hourly_preview':
        return (
          <section
            key="hourly_preview"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[var(--dl-primary-text)]" />
                <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.scheduleTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('timeline')}
                className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
              >
                {t.openHourlyBtn}
              </button>
            </div>
            {hourlyPreviewItems.length === 0 ? (
              <div className="py-2 space-y-2">
                <p className="text-xs text-[var(--dl-ink-muted)]">{t.noTimedTasks}</p>
                <button
                  type="button"
                  onClick={() => openQuickAddWithDefaults({ scheduledDate: today, startTime: '09:00', endTime: '10:00' })}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  <Plus className="w-3 h-3" />
                  <span>{lang === 'fa' ? 'زمان‌بندی کار جدید' : 'Schedule Time Block'}</span>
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
            )}
          </section>
        );

      case 'tasks':
        return (
          <section
            key="tasks"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.otherTasksTitle}</h2>
                <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                  {formatDigits(visibleOtherTodayTasks.length, digits)} {t.itemsUnit}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={lang === 'fa' ? 'نمایش کارهای تکمیل‌شده' : 'Completed tasks visibility'}
                  data-testid="today-completed-visibility"
                  value={completedVisibility}
                  onChange={(e) => updateViewPreferences({ completedVisibility: e.target.value as CompletedVisibility })}
                  className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs min-h-[34px]"
                >
                  <option value="show_all">{lang === 'fa' ? 'نمایش همه' : 'Show all'}</option>
                  <option value="hide_completed">{lang === 'fa' ? 'مخفی‌سازی تکمیل‌شده‌ها' : 'Hide completed'}</option>
                  <option value="collapse_completed">{lang === 'fa' ? 'بستن تکمیل‌شده‌ها' : 'Collapse completed'}</option>
                  <option value="completed_only">{lang === 'fa' ? 'فقط تکمیل‌شده‌ها' : 'Completed only'}</option>
                </select>
                {visibleOtherTodayTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectionMode((v) => !v);
                      setSelectedIds([]);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
            </div>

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

            {visibleOtherTodayTasks.length === 0 ? (
              <div className="py-5 text-center space-y-2">
                <p className="text-xs text-[var(--dl-ink-muted)]">{t.otherTasksEmpty}</p>
                <button
                  type="button"
                  onClick={() => openQuickAddWithDefaults({ scheduledDate: today })}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'fa' ? 'افزودن کار جدید' : 'Quick Add Task'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {visibleOtherTodayTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    showOrderControls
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
                      ? lang === 'fa'
                        ? 'مخفی کردن تکمیل‌شده‌ها'
                        : 'Hide completed'
                      : lang === 'fa'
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

      case 'habits':
        return (
          <section
            key="habits"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => openPlannerSection('habits')}
                className="flex items-center gap-1.5 hover:text-[var(--dl-primary-text)]"
              >
                <Flame className="w-4 h-4 text-[var(--dl-success)]" />
                <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.habitsTitle}</h2>
              </button>
              <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDigits(
                  activeHabits.filter((h) => computeHabitStats(h, habitLogs, today).todayCompleted).length,
                  digits
                )}
                /{formatDigits(activeHabits.length, digits)}
              </span>
            </div>
            <div className="space-y-2">
              {activeHabits.map((habit) => {
                const stats = computeHabitStats(habit, habitLogs, today);
                if (habit.habitType === 'numeric') {
                  return (
                    <div
                      key={habit.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[44px]"
                    >
                      <button
                        type="button"
                        onClick={() => openDetail({ kind: 'habit', id: habit.id })}
                        className="min-w-0 flex-1 text-start hover:text-[var(--dl-primary-text)]"
                      >
                        <div className="font-medium text-[var(--dl-ink)] truncate">{habit.title}</div>
                        <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                          {formatDigits(stats.todayValue, digits)} / {formatDigits(habit.targetValue ?? 1, digits)} {habit.unit}
                          {stats.currentStreak > 0 && ` · ${formatDigits(stats.currentStreak, digits)}d`}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => logHabitNumericValue(habit.id, today, stats.todayValue + 1)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition-colors shrink-0 ${
                          stats.todayCompleted
                            ? 'bg-[var(--dl-success)] text-white'
                            : 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{formatDigits('1', digits)}</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={habit.id}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors min-h-[44px] ${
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
                  </div>
                );
              })}
            </div>
          </section>
        );

      case 'schedule_health':
        return (
          <section
            key="schedule_health"
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[var(--dl-primary-text)]" />
                <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.classesMedTitle}</h2>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => openSettingsSection('classes')}
                  className="text-[var(--dl-primary-text)] hover:underline"
                >
                  {lang === 'fa' ? 'کلاس‌ها' : 'Classes'}
                </button>
                <span aria-hidden="true" className="text-[var(--dl-border)]">·</span>
                <button
                  type="button"
                  onClick={() => openSettingsSection('health')}
                  className="text-[var(--dl-primary-text)] hover:underline"
                >
                  {lang === 'fa' ? 'سلامت و دارو' : 'Health & Meds'}
                </button>
              </div>
            </div>

            {todayClasses.length === 0 && todayMedDoses.length === 0 ? (
              <p className="text-xs text-[var(--dl-ink-muted)]">{t.noClassesMedToday}</p>
            ) : (
              <div className="space-y-2">
                {todayClasses.map((cls) => (
                  <button
                    key={cls.occurrenceId}
                    type="button"
                    onClick={() => openDetail({ kind: 'class', id: cls.classId })}
                    className="w-full text-start flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs hover:border-[var(--dl-primary)] transition-colors"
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
                ))}

                {todayMedDoses.map((dose) => (
                  <div
                    key={dose.doseKey}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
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
                          {lang === 'fa'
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
                  </div>
                ))}
              </div>
            )}
          </section>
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
      {mainModules.some((m) => m.id === 'overview') && renderModule('overview')}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {mainModules.filter((m) => m.id !== 'overview').map((m) => renderModule(m.id))}
        </div>
        <div className="lg:col-span-4 space-y-6">
          {sideModules.map((m) => renderModule(m.id))}
        </div>
      </div>

      {/* Smart Schedule Preview Modal (Respects Protected Classes, Meds, Hard Deadlines, Appointments) */}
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
                {lang === 'fa' ? 'انصراف' : 'Cancel'}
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
