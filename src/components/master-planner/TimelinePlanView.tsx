import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Plan } from '../../schema/dayline';
import {
  classifyPlanLifecycleStatus,
  classifyTaskLifecycleStatus,
  getMonthDetailData,
  getMonthSlotsForYear,
  planOverlapsRange,
  type GoalHierarchy,
  type PlanItemLifecycleStatus,
} from '../../core/masterPlanner';
import { formatDateLabel, formatDigits, stepMonthIso, todayIso } from '../../core/calendar';
import { useDayline } from '../../state/DaylineContext';

interface TimelinePlanViewProps {
  hierarchies: GoalHierarchy[];
  selectedYear: number;
  scopedGoalId?: string | null;
  onOpenMonthView: (monthAnchorIso: string) => void;
  onAddStepToRange: (parentPlan: Plan, startIso: string, endIso: string) => void;
  onAddTaskToDate: (planId: string | null, dateIso: string) => void;
}

export const TimelinePlanView: React.FC<TimelinePlanViewProps> = ({
  hierarchies,
  selectedYear,
  scopedGoalId = null,
  onOpenMonthView,
  onAddStepToRange,
  onAddTaskToDate,
}) => {
  const { store, openDetail } = useDayline();
  const cal = store?.preferences.primaryCalendar ?? 'gregorian';
  const lang = store?.preferences.language ?? 'en';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';
  const isFa = lang === 'fa';
  const today = todayIso();

  const [scale, setScale] = useState<'monthly' | 'weekly'>('monthly');
  const [monthAnchor, setMonthAnchor] = useState<string>(() => today);

  const monthSlots = useMemo(() => {
    if (!store) return [];
    return getMonthSlotsForYear(selectedYear, cal, lang, store.plans, store.tasks, scopedGoalId);
  }, [store, selectedYear, cal, lang, scopedGoalId]);

  const monthDetail = useMemo(() => {
    if (!store) return null;
    return getMonthDetailData(monthAnchor, cal, firstWd, lang, digits, store.plans, store.tasks, scopedGoalId);
  }, [store, monthAnchor, cal, firstWd, lang, digits, scopedGoalId]);

  if (!store || !monthDetail) return null;

  const statusMeta: Record<PlanItemLifecycleStatus, { label: string; className: string }> = {
    completed: {
      label: isFa ? 'تکمیل' : 'Done',
      className: 'bg-[var(--dl-sage-soft)] text-[var(--dl-success)]',
    },
    overdue: {
      label: isFa ? 'معوق' : 'Overdue',
      className: 'bg-[var(--dl-peach-soft)] text-[var(--dl-danger)]',
    },
    active: {
      label: isFa ? 'فعال' : 'Active',
      className: 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]',
    },
    upcoming: {
      label: isFa ? 'پیش‌رو' : 'Upcoming',
      className: 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)]',
    },
    paused: {
      label: isFa ? 'متوقف' : 'Paused',
      className: 'bg-[var(--dl-surface-muted)] text-[var(--dl-warning)]',
    },
  };

  const firstGoal = hierarchies[0]?.goal ?? null;

  return (
    <div className="space-y-4">
      {/* Scale Switcher & Month Stepper */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-[var(--dl-surface-muted)] p-1">
            <button
              type="button"
              onClick={() => setScale('monthly')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                scale === 'monthly'
                  ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-sm'
                  : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              {isFa ? 'ماهانه' : 'Monthly'}
            </button>
            <button
              type="button"
              onClick={() => setScale('weekly')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                scale === 'weekly'
                  ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-sm'
                  : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              {isFa ? 'هفتگی' : 'Weekly'}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label={isFa ? 'ماه قبل' : 'Previous month'}
              onClick={() => setMonthAnchor((m) => stepMonthIso(m, cal, -1))}
              className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-2 hover:border-[var(--dl-primary)]"
            >
              {isFa ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <span className="min-w-[120px] text-center text-xs sm:text-sm font-bold text-[var(--dl-ink)] tabular-nums">
              {monthDetail.title}
            </span>
            <button
              type="button"
              aria-label={isFa ? 'ماه بعد' : 'Next month'}
              onClick={() => setMonthAnchor((m) => stepMonthIso(m, cal, 1))}
              className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-2 hover:border-[var(--dl-primary)]"
            >
              {isFa ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenMonthView(monthDetail.anchorIso)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-text)] hover:border-[var(--dl-primary)] min-h-[36px]"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>{isFa ? 'جزئیات ماه و هفته' : 'Open Month & Weeks'}</span>
          </button>
        </div>

        {/* 12-Month Direct Jump Strip */}
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {monthSlots.map((slot) => {
            const active = monthDetail.startIso === slot.startIso;
            const hasActivity = slot.milestonesCount > 0 || slot.stepsCount > 0 || slot.tasksCount > 0;
            return (
              <button
                key={slot.monthIndex}
                type="button"
                onClick={() => setMonthAnchor(slot.anchorIso)}
                className={`rounded-xl border px-2 py-2 text-center transition-colors ${
                  active
                    ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                    : hasActivity
                      ? 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] hover:border-[var(--dl-primary)]'
                      : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-subtle)] hover:text-[var(--dl-ink)]'
                }`}
              >
                <div className="text-[11px] font-semibold truncate">{slot.labelShort}</div>
                <div className="mt-0.5 text-[10px] tabular-nums opacity-80">
                  {hasActivity ? formatDigits(slot.milestonesCount + slot.tasksCount, digits) : '·'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* MONTHLY TIMELINE SPAN VIEW */}
      {scale === 'monthly' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-4">
          {hierarchies.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'هیچ هدفی در این بازه زمانی یافت نشد.' : 'No active goals in this planning year.'}
            </p>
          ) : (
            hierarchies.map((h) => (
              <div key={h.goal.id} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'plan', id: h.goal.id })}
                    className="text-sm font-bold text-[var(--dl-ink)] hover:underline truncate"
                  >
                    {h.goal.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddStepToRange(h.goal, monthDetail.startIso, monthDetail.endIso)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--dl-primary-text)] hover:bg-[var(--dl-primary-soft)]/50 shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{isFa ? 'مایلستون در این ماه' : 'Add Milestone'}</span>
                  </button>
                </div>

                {/* Milestone Span Bars across 12 months */}
                {h.milestones.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 text-xs text-[var(--dl-ink-muted)]">
                    {isFa ? 'مایلستونی ثبت نشده است.' : 'No milestones scheduled yet.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {h.milestones.map((ms) => {
                      const st = classifyPlanLifecycleStatus(ms.plan, ms.percent, ms.hasWork, today);
                      const meta = statusMeta[st];
                      return (
                        <div
                          key={ms.plan.id}
                          className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openDetail({ kind: 'plan', id: ms.plan.id })}
                              className="text-xs font-semibold text-[var(--dl-ink)] hover:underline truncate"
                            >
                              {ms.plan.title}
                            </button>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.className}`}>
                                {meta.label}
                              </span>
                              <span className="text-[11px] font-bold text-[var(--dl-ink)] tabular-nums">
                                {formatDigits(ms.percent, digits)}%
                              </span>
                            </div>
                          </div>

                          {/* 12-column month overlap bar */}
                          <div className="grid grid-cols-12 gap-1" aria-label={ms.plan.title}>
                            {monthSlots.map((slot) => {
                              const overlaps = planOverlapsRange(
                                ms.plan.startDate,
                                ms.plan.endDate,
                                slot.startIso,
                                slot.endIso
                              );
                              const isSelectedMonth = slot.startIso === monthDetail.startIso;
                              return (
                                <button
                                  key={slot.monthIndex}
                                  type="button"
                                  title={`${slot.labelFull}`}
                                  onClick={() => setMonthAnchor(slot.anchorIso)}
                                  className={`h-3.5 rounded transition-colors ${
                                    overlaps
                                      ? st === 'completed'
                                        ? 'bg-[var(--dl-success-fill)]'
                                        : st === 'overdue'
                                          ? 'bg-[var(--dl-danger)]/75'
                                          : st === 'paused'
                                            ? 'bg-[var(--dl-warning)]/60'
                                            : 'bg-[var(--dl-secondary)]'
                                      : 'bg-[var(--dl-surface-muted)]'
                                  } ${isSelectedMonth ? 'ring-1 ring-[var(--dl-ink)] ring-offset-1 ring-offset-[var(--dl-surface)]' : ''}`}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* WEEKLY TIMELINE VIEW */}
      {scale === 'weekly' && (
        <div className="space-y-3">
          {monthDetail.weeks.map((wk) => {
            const pct = wk.totalTasksCount > 0 ? Math.round((wk.doneTasksCount / wk.totalTasksCount) * 100) : 0;
            return (
              <div
                key={wk.startIso}
                className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[var(--dl-ink)] tabular-nums">
                      {isFa ? `هفته ${formatDigits(wk.weekNumber, digits)}` : `Week ${wk.weekNumber}`} · {wk.label}
                    </div>
                    <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                      {formatDigits(wk.steps.length, digits)} {isFa ? 'قدم' : wk.steps.length === 1 ? 'step' : 'steps'} ·{' '}
                      {formatDigits(wk.doneTasksCount, digits)}/{formatDigits(wk.totalTasksCount, digits)}{' '}
                      {isFa ? 'تسک تکمیل' : wk.totalTasksCount === 1 ? 'task done' : 'tasks done'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {wk.totalTasksCount > 0 && (
                      <span className="rounded-full bg-[var(--dl-sage-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--dl-success)] tabular-nums">
                        {formatDigits(pct, digits)}%
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onAddTaskToDate(firstGoal?.id ?? null, wk.startIso)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isFa ? 'تسک' : 'Task'}</span>
                    </button>
                  </div>
                </div>

                {wk.steps.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {wk.steps.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => openDetail({ kind: 'plan', id: sp.id })}
                        className="rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90"
                      >
                        {sp.title}
                      </button>
                    ))}
                  </div>
                )}

                {wk.tasks.length === 0 ? (
                  <p className="text-[11px] text-[var(--dl-ink-subtle)]">
                    {isFa ? 'تسکی در این هفته زمان‌بندی نشده است.' : 'No tasks scheduled during this week.'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {wk.tasks.map((tk) => {
                      const st = classifyTaskLifecycleStatus(tk, today);
                      const meta = statusMeta[st];
                      return (
                        <button
                          key={tk.id}
                          type="button"
                          onClick={() => openDetail({ kind: 'task', id: tk.id })}
                          className="w-full text-start flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs hover:border-[var(--dl-primary)]"
                        >
                          <span
                            className={`font-medium truncate ${
                              tk.status === 'done' ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                            }`}
                          >
                            {tk.title}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {tk.scheduledDate && (
                              <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                                {formatDateLabel(tk.scheduledDate, cal, digits, false, lang)}
                              </span>
                            )}
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.className}`}>
                              {meta.label}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
