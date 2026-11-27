import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CalendarClock,
  Check,
  Flame,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, formatDualDate, todayIso } from '../../core/calendar';
import {
  computeDailyWorkload,
  computeDeadlinesDashboard,
  computeTaskGroupProgress,
  detectTimeConflicts,
  isTaskOverdue,
} from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import { TaskRow } from '../shared/TaskRow';

export const TodayView: React.FC = () => {
  const {
    store,
    createTask,
    updateTask,
    setTaskStatus,
    toggleHabitForDate,
    saveReflection,
    setActiveTab,
    setAiModalOpen,
  } = useDayline();
  const [quickTitle, setQuickTitle] = useState('');

  const today = todayIso();

  const {
    mainThreeTasks,
    otherTodayTasks,
    overdueTasks,
    timedTasks,
    timeConflicts,
    workload,
    todayProgress,
    upcomingDeadlines,
    todayReflection,
  } = useMemo(() => {
    if (!store) {
      return {
        mainThreeTasks: [],
        otherTodayTasks: [],
        overdueTasks: [],
        timedTasks: [],
        timeConflicts: [],
        workload: { taskCount: 0, totalMinutes: 0, capacityTasks: 7, capacityMinutes: 360, loadRatio: 0, isOverloaded: false },
        todayProgress: { totalActive: 0, doneCount: 0, pendingCount: 0, wontDoCount: 0, percent: 0, isPartiallyCompleted: false },
        upcomingDeadlines: [],
        todayReflection: undefined,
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
      upcomingDeadlines: computeDeadlinesDashboard(store.tasks, store.plans, store.projects, today).slice(0, 4),
      todayReflection: store.reflections.find((r) => r.date === today && r.period === 'daily' && !r.deletedAt),
    };
  }, [store, today]);

  if (!store) return null;
  const { preferences, habits, habitLogs } = store;
  const lang = preferences.language;
  const t = getTranslations(lang).today;
  const digits = preferences.digitStyle;
  const dual = formatDualDate(today, preferences.primaryCalendar, digits, lang);
  const pctSign = lang === 'fa' ? '٪' : '%';

  const handleInlineAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    createTask({ title: quickTitle.trim(), scheduledDate: today });
    setQuickTitle('');
  };

  const currentEnergy = todayReflection?.energyLevel ?? 3;

  return (
    <div className="space-y-6">
      {/* Header & Capacity Summary */}
      <section className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#64596E] dark:text-[#B6ACC2]">
              {dual.weekdayName}
              {preferences.showDualDates && (
                <>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span className="tabular-nums">{dual.secondary}</span>
                </>
              )}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">{dual.primary}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Energy check-in */}
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-[#64596E] dark:text-[#B6ACC2]">
                <BatteryCharging className="w-4 h-4 text-[#6F4D8C] dark:text-[#C9B0E3]" />
                {t.energyToday}
              </span>
              <div className="flex items-center gap-1" role="group" aria-label={t.energyAria}>
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() =>
                      saveReflection({
                        date: today,
                        period: 'daily',
                        energyLevel: lvl,
                        mood: todayReflection?.mood ?? t.energyDefaultMood,
                        wins: todayReflection?.wins ?? '',
                        blockers: todayReflection?.blockers ?? '',
                        notes: todayReflection?.notes ?? '',
                      })
                    }
                    aria-label={t.energyLevelAria(lvl)}
                    aria-pressed={currentEnergy === lvl}
                    className={`h-8 w-8 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                      currentEnergy >= lvl
                        ? 'bg-[#E9DFF3] dark:bg-[#2E233D] text-[#4C2F66] dark:text-[#DEC9F2]'
                        : 'bg-[#F2F5FA] dark:bg-[#241F2E] text-[#8D8298] dark:text-[#9489A3] hover:bg-[#E8EEF8] dark:hover:bg-[#31293E]'
                    }`}
                  >
                    {formatDigits(lvl, digits)}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C7E3] dark:border-[#4A3B5E] bg-[#F7F3FB] dark:bg-[#2E233D] px-3 py-2 text-xs font-medium text-[#5D3E78] dark:text-[#DEC9F2] hover:bg-[#E9DFF3] dark:hover:bg-[#3A2B4D] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t.smartLayoutBtn}
            </button>
          </div>
        </div>

        {/* Workload & Progress */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#ECEFF5] dark:border-[#272133] pt-4">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-[#342A3D] dark:text-[#F2EDF7]">{t.progressLabel}</span>
              <span className="text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                {formatDigits(`${todayProgress.doneCount}/${todayProgress.totalActive}`, digits)} {t.tasksWord} ({formatDigits(todayProgress.percent, digits)}{pctSign})
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2F5FA] dark:bg-[#241F2E]">
              <div
                className="h-full rounded-full bg-[var(--dl-primary)] transition-all duration-300"
                style={{ width: `${todayProgress.percent}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-[#342A3D] dark:text-[#F2EDF7]">{t.capacityLabel}</span>
              <span className={`tabular-nums ${workload.isOverloaded ? 'font-semibold text-[#A94429] dark:text-[#F09B85]' : 'text-[#64596E] dark:text-[#B6ACC2]'}`}>
                {formatDigits(workload.totalMinutes, digits)} {t.ofWord} {formatDigits(workload.capacityMinutes, digits)} {t.minUnit}
                {workload.isOverloaded ? ` ${t.overloadedTag}` : ''}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2F5FA] dark:bg-[#241F2E]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  workload.isOverloaded ? 'bg-[#C45135]' : 'bg-[#3D7A5A]'
                }`}
                style={{ width: `${Math.min(100, Math.round(workload.loadRatio * 100))}%` }}
              />
            </div>
          </div>
        </div>

        {timeConflicts.length > 0 && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#E5C6B8] dark:border-[#5D362D] bg-[#FDF5F2] dark:bg-[#33201C] px-3.5 py-2.5 text-xs text-[#A94429] dark:text-[#F09B85]">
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
      </section>

      {/* Inline Quick Capture */}
      <form onSubmit={handleInlineAdd} className="flex items-center gap-2">
        <label htmlFor="today-quick-add" className="sr-only">
          {t.quickInputSr}
        </label>
        <input
          id="today-quick-add"
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder={t.quickInputPlaceholder}
          className="flex-1 rounded-xl border border-[#DCE3EE] dark:border-[#3B334B] bg-white dark:bg-[#1B1722] px-4 py-3 text-sm text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] focus:border-[#6F4D8C] dark:focus:border-[#9B74BE] focus:outline-none min-h-[46px]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary)] px-4 py-3 text-sm font-medium text-white hover:bg-[var(--dl-primary-hover)] transition-colors whitespace-nowrap min-h-[46px]"
        >
          <Plus className="w-4 h-4" />
          <span>{t.addBtn}</span>
        </button>
      </form>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Main Three */}
          <section className="rounded-2xl border border-[#D4C7E3] dark:border-[#423457] bg-[#FBF9FE] dark:bg-[#1E1928] p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-[#6F4D8C] dark:text-[#C9B0E3] fill-[#6F4D8C] dark:fill-[#C9B0E3]" />
                <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.mainThreeTitle}</h2>
              </div>
              <span className="text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                {formatDigits(mainThreeTasks.length, digits)} {t.ofThree}
              </span>
            </div>

            {mainThreeTasks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#D4C7E3] dark:border-[#4A3B5E] bg-white/70 dark:bg-[#16131C]/70 p-4 text-xs text-[#64596E] dark:text-[#B6ACC2] text-center">
                {t.mainThreeEmpty}
              </p>
            ) : (
              <div className="space-y-2.5">
                {mainThreeTasks.map((task) => (
                  <TaskRow key={task.id} task={task} showOrderControls />
                ))}
              </div>
            )}
          </section>

          {/* Other Today Tasks */}
          <section className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.otherTasksTitle}</h2>
              <span className="text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                {formatDigits(otherTodayTasks.length, digits)} {t.itemsUnit}
              </span>
            </div>
            {otherTodayTasks.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">
                {t.otherTasksEmpty}
              </p>
            ) : (
              <div className="space-y-2.5">
                {otherTodayTasks.map((task) => (
                  <TaskRow key={task.id} task={task} showOrderControls />
                ))}
              </div>
            )}
          </section>

          {/* Overdue Tasks */}
          {overdueTasks.length > 0 && (
            <section className="rounded-2xl border border-[#E5C6B8] dark:border-[#5D362D] bg-[#FFFDFC] dark:bg-[#221818] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-[#8A341E] dark:text-[#F09B85]">
                  {t.overdueTitle(formatDigits(overdueTasks.length, digits))}
                </h2>
                <span className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.quickDecision}</span>
              </div>
              <div className="space-y-2.5">
                {overdueTasks.map((task) => (
                  <div key={task.id} className="space-y-1.5">
                    <TaskRow task={task} />
                    <div className="flex items-center justify-end gap-2 px-1">
                      <button
                        type="button"
                        onClick={() => updateTask(task.id, { scheduledDate: today })}
                        className="text-xs font-medium text-[#6F4D8C] dark:text-[#C9B0E3] hover:underline"
                      >
                        {t.moveToToday}
                      </button>
                      <span aria-hidden="true" className="text-[#C2B8CC] dark:text-[#4F4561]">·</span>
                      <button
                        type="button"
                        onClick={() => setTaskStatus(task.id, 'wont_do')}
                        className="text-xs text-[#64596E] dark:text-[#B6ACC2] hover:underline"
                      >
                        {t.wontDoBtn}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Side Column: Schedule, Habits, Deadlines */}
        <div className="lg:col-span-4 space-y-6">
          {/* Today's Time-Blocked Schedule */}
          <section className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.scheduleTitle}</h2>
              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className="text-xs font-medium text-[#6F4D8C] dark:text-[#C9B0E3] hover:underline"
              >
                {t.fullCalendarBtn}
              </button>
            </div>
            {timedTasks.length === 0 ? (
              <p className="text-xs text-[#64596E] dark:text-[#B6ACC2] py-3">
                {t.noTimedTasks}
              </p>
            ) : (
              <div className="space-y-2">
                {timedTasks.map((tk) => (
                  <div
                    key={tk.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      tk.status === 'done'
                        ? 'border-[#E4EAF2] dark:border-[#2C2538] bg-[#FAFBFD] dark:bg-[#16131C] text-[#7B7085] dark:text-[#8E839D]'
                        : 'border-[#DCE5F4] dark:border-[#303B52] bg-[#F4F7FC] dark:bg-[#192131] text-[#342A3D] dark:text-[#E7EEFA]'
                    }`}
                  >
                    <span className={`font-medium truncate ${tk.status === 'done' ? 'line-through' : ''}`}>{tk.title}</span>
                    <span className="font-mono-num shrink-0 text-[#4A6FA5] dark:text-[#9BB8E8]">
                      {formatDigits(tk.startTime ?? '', digits)}
                      {tk.endTime ? `–${formatDigits(tk.endTime, digits)}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Habits Today */}
          <section className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#3D7A5A] dark:text-[#74BA94]" />
                <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.habitsTitle}</h2>
              </div>
              <span className="text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                {formatDigits(
                  habits.filter(
                    (h) => !h.deletedAt && habitLogs.some((l) => l.habitId === h.id && l.date === today && l.completed)
                  ).length,
                  digits
                )}
                /{formatDigits(habits.filter((h) => !h.deletedAt).length, digits)}
              </span>
            </div>
            <div className="space-y-2">
              {habits
                .filter((h) => !h.deletedAt)
                .map((habit) => {
                  const doneToday = habitLogs.some(
                    (l) => l.habitId === habit.id && l.date === today && l.completed && !l.deletedAt
                  );
                  return (
                    <button
                      key={habit.id}
                      type="button"
                      onClick={() => toggleHabitForDate(habit.id, today)}
                      aria-pressed={doneToday}
                      className={`w-full flex items-center justify-between rounded-xl border px-3 py-2.5 text-start text-xs transition-colors min-h-[42px] ${
                        doneToday
                          ? 'border-[#B9D1B3] dark:border-[#2E4D3E] bg-[#E2EBE0] dark:bg-[#1B2C24] text-[#224A34] dark:text-[#8CD1AC] font-medium'
                          : 'border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F8FAFD] dark:hover:bg-[#241F2E]'
                      }`}
                    >
                      <span>{habit.title}</span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                          doneToday ? 'border-[#3D7A5A] bg-[#3D7A5A] text-white' : 'border-[#C2B8CC] dark:border-[#564B68]'
                        }`}
                      >
                        {doneToday && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
            </div>
          </section>

          {/* Deadlines Preview */}
          <section className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-[#6F4D8C] dark:text-[#C9B0E3]" />
                <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.deadlinesTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('plan')}
                className="text-xs font-medium text-[#6F4D8C] dark:text-[#C9B0E3] hover:underline"
              >
                {t.deadlinesBtn}
              </button>
            </div>
            {upcomingDeadlines.length === 0 ? (
              <p className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.noDeadlines}</p>
            ) : (
              <div className="space-y-2">
                {upcomingDeadlines.map((d) => (
                  <div key={`${d.kind}-${d.id}`} className="flex items-center justify-between gap-2 border-b border-[#F2F5FA] dark:border-[#272133] pb-2 last:border-0 last:pb-0 text-xs">
                    <span className="font-medium text-[#342A3D] dark:text-[#F2EDF7] truncate">{d.title}</span>
                    <span className={`shrink-0 tabular-nums ${d.isOverdue ? 'text-[#A94429] dark:text-[#F09B85] font-medium' : 'text-[#64596E] dark:text-[#B6ACC2]'}`}>
                      {formatDateLabel(d.deadline, preferences.primaryCalendar, digits, false, lang)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
