import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import type { Plan, PlanLevel, Task } from '../../schema/dayline';
import {
  formatTimeframeBadge,
  getMonthDetailData,
  getMonthSlotsForYear,
  type WeekSlotData,
} from '../../core/masterPlanner';
import { addDaysIso, formatDateLabel, formatDigits, stepMonthIso, todayIso } from '../../core/calendar';
import { useDayline } from '../../state/DaylineContext';

interface MonthWeekPlannerProps {
  selectedYear: number;
  scopedGoal?: Plan | null;
  initialAnchorIso?: string | null;
  onAddPlanNode: (parentPlan: Plan | null, level: PlanLevel, startIso: string, endIso: string) => void;
  onAddTask: (planId: string | null, dateIso: string) => void;
  onEditTask: (task: Task) => void;
}

export const MonthWeekPlanner: React.FC<MonthWeekPlannerProps> = ({
  selectedYear,
  scopedGoal = null,
  initialAnchorIso = null,
  onAddPlanNode,
  onAddTask,
  onEditTask,
}) => {
  const { store, openDetail, setTaskStatus, updateTask } = useDayline();
  const today = todayIso();

  const [anchorIso, setAnchorIso] = useState<string>(() => {
    if (initialAnchorIso) return initialAnchorIso;
    const tYear = Number(today.slice(0, 4));
    if (scopedGoal) {
      if (today >= scopedGoal.startDate && today <= scopedGoal.endDate) return today;
      return scopedGoal.startDate;
    }
    return tYear === selectedYear ? today : `${String(selectedYear).padStart(4, '0')}-01-01`;
  });
  const [selectedWeekStartIso, setSelectedWeekStartIso] = useState<string | null>(null);
  const [movingTaskId, setMovingTaskId] = useState<string | null>(null);

  const cal = store?.preferences.primaryCalendar ?? 'gregorian';
  const lang = store?.preferences.language ?? 'en';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';
  const isFa = lang === 'fa';

  const monthSlots = useMemo(() => {
    if (!store) return [];
    return getMonthSlotsForYear(selectedYear, cal, lang, store.plans, store.tasks, scopedGoal?.id ?? null);
  }, [store, selectedYear, cal, lang, scopedGoal?.id]);

  const monthDetail = useMemo(() => {
    if (!store) return null;
    return getMonthDetailData(
      anchorIso,
      cal,
      firstWd,
      lang,
      digits,
      store.plans,
      store.tasks,
      scopedGoal?.id ?? null
    );
  }, [store, anchorIso, cal, firstWd, lang, digits, scopedGoal?.id]);

  const selectedWeek: WeekSlotData | null = useMemo(() => {
    if (!monthDetail || !selectedWeekStartIso) return null;
    return monthDetail.weeks.find((w) => w.startIso === selectedWeekStartIso) ?? null;
  }, [monthDetail, selectedWeekStartIso]);

  if (!store || !monthDetail) return null;

  const targetParentForNewMilestone: Plan | null =
    scopedGoal ?? store.plans.find((p) => !p.deletedAt && p.level === 'yearly' && p.status !== 'archived') ?? null;

  const targetParentForNewStep: Plan | null =
    monthDetail.activeMilestones[0] ?? targetParentForNewMilestone;

  // Week drilldown dates (7 days)
  const weekDays = selectedWeek
    ? Array.from({ length: 7 }, (_, i) => addDaysIso(selectedWeek.startIso, i))
    : [];

  if (selectedWeek) {
    const remainingTasks = selectedWeek.tasks.filter((t) => t.status === 'pending');
    const weekPct =
      selectedWeek.totalTasksCount > 0
        ? Math.round((selectedWeek.doneTasksCount / selectedWeek.totalTasksCount) * 100)
        : 0;

    return (
      <div className="space-y-4" data-testid="master-planner-week-view">
        {/* Week Header */}
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedWeekStartIso(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[38px]"
            >
              {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              <span>{monthDetail.title}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={isFa ? 'هفته قبل' : 'Previous week'}
                onClick={() => {
                  const prevStart = addDaysIso(selectedWeek.startIso, -7);
                  setAnchorIso(prevStart);
                  setSelectedWeekStartIso(prevStart);
                }}
                className="rounded-xl border border-[var(--dl-border)] p-2 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
              >
                {isFa ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
              <button
                type="button"
                aria-label={isFa ? 'هفته بعد' : 'Next week'}
                onClick={() => {
                  const nextStart = addDaysIso(selectedWeek.startIso, 7);
                  setAnchorIso(nextStart);
                  setSelectedWeekStartIso(nextStart);
                }}
                className="rounded-xl border border-[var(--dl-border)] p-2 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
              >
                {isFa ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[var(--dl-ink)] tabular-nums">
                {isFa ? `هفته ${formatDigits(selectedWeek.weekNumber, digits)}` : `Week ${selectedWeek.weekNumber}`} ·{' '}
                {selectedWeek.label}
              </h3>
              <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5 tabular-nums">
                {formatDigits(selectedWeek.doneTasksCount, digits)}/{formatDigits(selectedWeek.totalTasksCount, digits)}{' '}
                {isFa ? 'تسک تکمیل‌شده' : 'completed'} · {formatDigits(remainingTasks.length, digits)}{' '}
                {isFa ? 'اقدام باقی‌مانده' : 'remaining actions'}
              </p>
            </div>
            <span className="rounded-full bg-[var(--dl-sage-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--dl-success)] tabular-nums">
              {formatDigits(weekPct, digits)}%
            </span>
          </div>

          <div className="h-2 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
            <div className="h-full bg-[var(--dl-success-fill)] transition-all" style={{ width: `${weekPct}%` }} />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                onAddPlanNode(targetParentForNewStep, 'weekly', selectedWeek.startIso, selectedWeek.endIso)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن قدم هفتگی' : 'Add Weekly Step'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onAddTask(
                  selectedWeek.steps[0]?.id ?? targetParentForNewStep?.id ?? null,
                  selectedWeek.startIso >= today ? selectedWeek.startIso : today <= selectedWeek.endIso ? today : selectedWeek.startIso
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن تسک تاریخ‌دار' : 'Add Dated Task'}</span>
            </button>
          </div>
        </div>

        {/* Weekly Steps */}
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--dl-ink-muted)]">
            {isFa ? 'قدم‌های هفتگی' : 'Weekly Steps'} ({formatDigits(selectedWeek.steps.length, digits)})
          </h4>
          {selectedWeek.steps.length === 0 ? (
            <p className="text-xs text-[var(--dl-ink-subtle)]">
              {isFa ? 'هنوز قدم هفتگی برای این هفته ثبت نشده است.' : 'No weekly steps assigned to this week yet.'}
            </p>
          ) : (
            <div className="space-y-2">
              {selectedWeek.steps.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'plan', id: st.id })}
                    className="text-start font-semibold text-[var(--dl-ink)] hover:underline truncate flex-1"
                  >
                    {st.title}
                  </button>
                  <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                    {formatTimeframeBadge(st.startDate, st.endDate, cal, lang, digits)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dated Tasks in Week (with move between dates) */}
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--dl-ink-muted)]">
            {isFa ? 'تسک‌های تاریخ‌دار این هفته' : 'Dated Tasks'} ({formatDigits(selectedWeek.tasks.length, digits)})
          </h4>
          {selectedWeek.tasks.length === 0 ? (
            <p className="text-xs text-[var(--dl-ink-subtle)]">
              {isFa ? 'هیچ تسکی در این هفته زمان‌بندی نشده است.' : 'No dated tasks scheduled in this week yet.'}
            </p>
          ) : (
            <div className="space-y-2">
              {selectedWeek.tasks.map((tk) => {
                const isDone = tk.status === 'done';
                return (
                  <div
                    key={tk.id}
                    className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        aria-label={isDone ? `Mark ${tk.title} pending` : `Complete ${tk.title}`}
                        onClick={() => setTaskStatus(tk.id, isDone ? 'pending' : 'done')}
                        className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                          isDone ? 'bg-[var(--dl-success)] border-[var(--dl-success)] text-white' : 'border-[var(--dl-border-input)]'
                        }`}
                      >
                        {isDone && <Check className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openDetail({ kind: 'task', id: tk.id })}
                        className={`text-start font-medium hover:underline truncate ${
                          isDone ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                        }`}
                      >
                        {tk.title}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {movingTaskId === tk.id ? (
                        <select
                          aria-label={isFa ? `انتقال ${tk.title} به روز جدید` : `Move ${tk.title} to date`}
                          value={tk.scheduledDate ?? ''}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            if (nextDate) {
                              updateTask(tk.id, { scheduledDate: nextDate, bucket: 'active' });
                            }
                            setMovingTaskId(null);
                          }}
                          className="rounded-lg border border-[var(--dl-border)] px-2 py-1 text-[11px]"
                        >
                          {weekDays.map((day) => (
                            <option key={day} value={day}>
                              {formatDateLabel(day, cal, digits, false, lang)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setMovingTaskId(tk.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-surface)] border border-[var(--dl-border-soft)] px-2 py-1 text-[11px] text-[var(--dl-ink-muted)] hover:border-[var(--dl-primary)] tabular-nums"
                        >
                          <Calendar className="w-3 h-3" />
                          <span>
                            {tk.scheduledDate
                              ? formatDateLabel(tk.scheduledDate, cal, digits, false, lang)
                              : isFa
                                ? 'تعیین روز'
                                : 'Pick day'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditTask(tk)}
                        className="rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--dl-primary-text)] hover:bg-[var(--dl-primary-soft)]"
                      >
                        {isFa ? 'ویرایش' : 'Edit'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="master-planner-month-view">
      {/* Direct 12-Month Jump Grid */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[var(--dl-ink)]">
            {isFa ? `انتخاب مستقیم ماه (${formatDigits(selectedYear, digits)})` : `Jump to Month (${selectedYear})`}
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={isFa ? 'ماه قبل' : 'Previous month'}
              onClick={() => setAnchorIso((a) => stepMonthIso(a, cal, -1))}
              className="rounded-lg border border-[var(--dl-border)] p-1.5 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
            >
              {isFa ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              type="button"
              aria-label={isFa ? 'ماه بعد' : 'Next month'}
              onClick={() => setAnchorIso((a) => stepMonthIso(a, cal, 1))}
              className="rounded-lg border border-[var(--dl-border)] p-1.5 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
            >
              {isFa ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
          {monthSlots.map((slot) => {
            const isSelected = slot.startIso === monthDetail.startIso;
            return (
              <button
                key={slot.monthIndex}
                type="button"
                onClick={() => {
                  setAnchorIso(slot.anchorIso);
                  setSelectedWeekStartIso(null);
                }}
                className={`rounded-xl border px-3 py-2.5 text-start transition-colors ${
                  isSelected
                    ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                    : slot.inGoalRange
                      ? 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] hover:border-[var(--dl-brand)]'
                      : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface)] text-[var(--dl-ink-subtle)] opacity-70'
                }`}
              >
                <div className="text-xs font-bold">{slot.labelShort}</div>
                <div className="text-[10px] mt-0.5 tabular-nums opacity-85">
                  {formatDigits(slot.milestonesCount, digits)}m · {formatDigits(slot.tasksCount, digits)}t
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Month Detail */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[var(--dl-ink)]">{monthDetail.title}</h3>
            <p className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
              {formatDigits(monthDetail.activeMilestones.length, digits)}{' '}
              {isFa ? 'مایلستون فعال' : monthDetail.activeMilestones.length === 1 ? 'active milestone' : 'active milestones'} ·{' '}
              {formatDigits(monthDetail.weeklySteps.length, digits)}{' '}
              {isFa ? 'قدم هفتگی' : monthDetail.weeklySteps.length === 1 ? 'weekly step' : 'weekly steps'} ·{' '}
              {formatDigits(monthDetail.scheduledTasks.length, digits)}{' '}
              {isFa ? 'تسک زمان‌بندی‌شده' : monthDetail.scheduledTasks.length === 1 ? 'scheduled task' : 'scheduled tasks'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                onAddPlanNode(targetParentForNewMilestone, 'monthly', monthDetail.startIso, monthDetail.endIso)
              }
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'مایلستون جدید' : 'Add Milestone'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onAddPlanNode(targetParentForNewStep, 'weekly', monthDetail.startIso, monthDetail.endIso)
              }
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'قدم هفتگی' : 'Add Step'}</span>
            </button>
          </div>
        </div>

        {/* Active Milestones */}
        {monthDetail.activeMilestones.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--dl-ink-muted)]">
              {isFa ? 'مایلستون‌های فعال این ماه' : 'Active Milestones'}
            </div>
            <div className="space-y-1.5">
              {monthDetail.activeMilestones.map((ms) => (
                <button
                  key={ms.id}
                  type="button"
                  onClick={() => openDetail({ kind: 'plan', id: ms.id })}
                  className="w-full text-start flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs hover:border-[var(--dl-primary)]"
                >
                  <span className="font-semibold text-[var(--dl-ink)] truncate">{ms.title}</span>
                  <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                    {formatTimeframeBadge(ms.startDate, ms.endDate, cal, lang, digits)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Weeks inside Selected Month */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--dl-ink-muted)]">
            {isFa ? 'هفته‌های این ماه (برای مدیریت باز کنید)' : 'Weeks (Open to Manage)'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {monthDetail.weeks.map((wk) => {
              const pct = wk.totalTasksCount > 0 ? Math.round((wk.doneTasksCount / wk.totalTasksCount) * 100) : 0;
              return (
                <button
                  key={wk.weekNumber}
                  type="button"
                  onClick={() => setSelectedWeekStartIso(wk.startIso)}
                  className="w-full text-start rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 space-y-2 hover:border-[var(--dl-primary)] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--dl-ink)] tabular-nums">
                      {isFa ? `هفته ${formatDigits(wk.weekNumber, digits)}` : `Week ${wk.weekNumber}`}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--dl-primary-text)] tabular-nums">
                      {formatDigits(pct, digits)}%
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">{wk.label}</div>
                  <div className="h-1.5 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                    <div className="h-full bg-[var(--dl-secondary)]" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                    <span>
                      {formatDigits(wk.steps.length, digits)} {isFa ? 'قدم' : wk.steps.length === 1 ? 'step' : 'steps'} ·{' '}
                      {formatDigits(wk.doneTasksCount, digits)}/{formatDigits(wk.totalTasksCount, digits)}{' '}
                      {isFa ? 'تسک' : wk.totalTasksCount === 1 ? 'task' : 'tasks'}
                    </span>
                    <span className="font-semibold text-[var(--dl-primary-text)]">
                      {isFa ? 'باز کردن' : 'Open'} {isFa ? '←' : '→'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
