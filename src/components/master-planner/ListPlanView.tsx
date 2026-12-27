import React, { useMemo, useState } from 'react';
import { Calendar, Check, Pencil, Search } from 'lucide-react';
import type { Plan, Task } from '../../schema/dayline';
import {
  filterAndSortListItems,
  flattenHierarchiesForList,
  type GoalHierarchy,
  type ListFilterOptions,
  type PlanItemLifecycleStatus,
} from '../../core/masterPlanner';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { useDayline } from '../../state/DaylineContext';

interface ListPlanViewProps {
  hierarchies: GoalHierarchy[];
  scopedGoalId?: string | null;
  onEditPlan: (plan: Plan) => void;
  onEditTask: (task: Task) => void;
}

export const ListPlanView: React.FC<ListPlanViewProps> = ({
  hierarchies,
  scopedGoalId = null,
  onEditPlan,
  onEditTask,
}) => {
  const { store, setTaskStatus, updateTask, openDetail } = useDayline();
  const cal = store?.preferences.primaryCalendar ?? 'gregorian';
  const lang = store?.preferences.language ?? 'en';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';
  const isFa = lang === 'fa';
  const today = todayIso();

  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'milestone' | 'step' | 'task'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PlanItemLifecycleStatus>('all');
  const [dateFilter, setDateFilter] = useState<NonNullable<ListFilterOptions['dateFilter']>>('all');
  const [goalFilter, setGoalFilter] = useState<string>(scopedGoalId ?? 'all');
  const [sortBy, setSortBy] = useState<NonNullable<ListFilterOptions['sortBy']>>('hierarchy');

  const allRows = useMemo(
    () => flattenHierarchiesForList(hierarchies, today),
    [hierarchies, today]
  );

  const visibleRows = useMemo(
    () =>
      filterAndSortListItems(allRows, {
        query,
        kindFilter,
        statusFilter,
        dateFilter,
        goalFilter: scopedGoalId ?? goalFilter,
        sortBy,
        todayIso: today,
        firstDayOfWeek: firstWd,
      }),
    [allRows, query, kindFilter, statusFilter, dateFilter, goalFilter, scopedGoalId, sortBy, today, firstWd]
  );

  if (!store) return null;

  const statusPill: Record<PlanItemLifecycleStatus, { label: string; className: string }> = {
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

  const kindLabel = (k: 'milestone' | 'step' | 'task') =>
    k === 'milestone'
      ? isFa
        ? 'مایلستون'
        : 'Milestone'
      : k === 'step'
        ? isFa
          ? 'قدم'
          : 'Step'
        : isFa
          ? 'تسک'
          : 'Task';

  return (
    <div className="space-y-3">
      {/* Compact Filter Bar */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--dl-ink-subtle)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label={isFa ? 'جستجو در برنامه' : 'Search master plan items'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isFa ? 'جستجو در مایلستون، قدم یا تسک...' : 'Search milestones, steps, or tasks...'}
            className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface-subtle)] ps-9 pe-3 py-2 text-xs text-[var(--dl-ink)] focus:border-[var(--dl-primary)] focus:outline-none min-h-[38px]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select
            aria-label={isFa ? 'نوع مورد' : 'Filter by type'}
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'all' | 'milestone' | 'step' | 'task')}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)] min-h-[36px]"
          >
            <option value="all">{isFa ? 'همه سطوح' : 'All types'}</option>
            <option value="milestone">{isFa ? 'مایلستون‌ها' : 'Milestones'}</option>
            <option value="step">{isFa ? 'قدم‌های هفتگی' : 'Weekly Steps'}</option>
            <option value="task">{isFa ? 'تسک‌ها' : 'Tasks'}</option>
          </select>

          <select
            aria-label={isFa ? 'وضعیت' : 'Filter by status'}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | PlanItemLifecycleStatus)}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)] min-h-[36px]"
          >
            <option value="all">{isFa ? 'همه وضعیت‌ها' : 'All statuses'}</option>
            <option value="active">{isFa ? 'فعال' : 'Active'}</option>
            <option value="overdue">{isFa ? 'معوق' : 'Overdue'}</option>
            <option value="upcoming">{isFa ? 'پیش‌رو' : 'Upcoming'}</option>
            <option value="completed">{isFa ? 'تکمیل‌شده' : 'Completed'}</option>
            <option value="paused">{isFa ? 'متوقف' : 'Paused'}</option>
          </select>

          <select
            aria-label={isFa ? 'فیلتر تاریخ' : 'Filter by date'}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as NonNullable<ListFilterOptions['dateFilter']>)}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)] min-h-[36px]"
          >
            <option value="all">{isFa ? 'همه تاریخ‌ها' : 'All dates'}</option>
            <option value="today">{isFa ? 'امروز' : 'Today'}</option>
            <option value="this_week">{isFa ? 'این هفته' : 'This week'}</option>
            <option value="this_month">{isFa ? 'این ماه' : 'This month'}</option>
            <option value="overdue">{isFa ? 'معوق' : 'Overdue'}</option>
            <option value="unscheduled">{isFa ? 'بدون تاریخ' : 'Unscheduled'}</option>
          </select>

          <select
            aria-label={isFa ? 'مرتب‌سازی' : 'Sort items'}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as NonNullable<ListFilterOptions['sortBy']>)}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)] min-h-[36px]"
          >
            <option value="hierarchy">{isFa ? 'سلسله‌مراتب' : 'Hierarchy'}</option>
            <option value="date">{isFa ? 'تاریخ' : 'Date'}</option>
            <option value="status">{isFa ? 'وضعیت' : 'Status'}</option>
            <option value="priority">{isFa ? 'اولویت' : 'Priority'}</option>
            <option value="title">{isFa ? 'عنوان' : 'Title'}</option>
          </select>
        </div>

        {!scopedGoalId && hierarchies.length > 1 && (
          <div className="flex items-center gap-2 pt-0.5">
            <select
              aria-label={isFa ? 'فیلتر هدف' : 'Filter by goal'}
              value={goalFilter}
              onChange={(e) => setGoalFilter(e.target.value)}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)] min-h-[36px]"
            >
              <option value="all">{isFa ? 'همه اهداف' : 'All goals'}</option>
              {hierarchies.map((h) => (
                <option key={h.goal.id} value={h.goal.id}>
                  {h.goal.title}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
              {formatDigits(visibleRows.length, digits)} {isFa ? 'مورد' : 'items'}
            </span>
          </div>
        )}
      </div>

      {/* Results List */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] overflow-hidden divide-y divide-[var(--dl-border-soft)]">
        {visibleRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--dl-ink-muted)]">
            {isFa ? 'موردی با فیلترهای انتخاب‌شده پیدا نشد.' : 'No items match your current filters.'}
          </div>
        ) : (
          visibleRows.map((row) => {
            const st = statusPill[row.status];
            const dateText =
              row.entityKind === 'task'
                ? row.scheduledDate
                  ? formatDateLabel(row.scheduledDate, cal, digits, false, lang)
                  : isFa
                    ? 'بدون تاریخ'
                    : 'Unscheduled'
                : row.startDate && row.endDate
                  ? `${formatDateLabel(row.startDate, cal, digits, false, lang)} – ${formatDateLabel(row.endDate, cal, digits, false, lang)}`
                  : '';

            return (
              <div
                key={row.id}
                className="p-3 flex items-center justify-between gap-2.5 hover:bg-[var(--dl-surface-subtle)] transition-colors"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {row.entityKind === 'task' && row.task ? (
                    <button
                      type="button"
                      aria-label={row.task.status === 'done' ? `Mark ${row.title} pending` : `Complete ${row.title}`}
                      onClick={() => setTaskStatus(row.task!.id, row.task!.status === 'done' ? 'pending' : 'done')}
                      className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                        row.task.status === 'done'
                          ? 'bg-[var(--dl-success-fill)] border-[var(--dl-success-fill)] text-white'
                          : 'border-[var(--dl-border-input)] hover:border-[var(--dl-primary)]'
                      }`}
                    >
                      {row.task.status === 'done' && <Check className="w-3 h-3" />}
                    </button>
                  ) : (
                    <span className="mt-1 h-2 w-2 rounded-full bg-[var(--dl-primary)] shrink-0" />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (row.entityKind === 'task' && row.task) openDetail({ kind: 'task', id: row.task.id });
                          else if (row.plan) openDetail({ kind: 'plan', id: row.plan.id });
                        }}
                        className={`text-xs sm:text-sm font-semibold text-start hover:underline truncate ${
                          row.entityKind === 'task' && row.task?.status === 'done'
                            ? 'line-through text-[var(--dl-ink-subtle)]'
                            : 'text-[var(--dl-ink)]'
                        }`}
                      >
                        {row.title}
                      </button>
                      <span className="text-[10px] font-medium text-[var(--dl-ink-subtle)]">
                        {kindLabel(row.entityKind)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--dl-ink-muted)] truncate">{row.breadcrumb}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {row.entityKind === 'task' && row.task ? (
                    <label className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-[11px] text-[var(--dl-ink-muted)] cursor-pointer hover:border-[var(--dl-primary)]">
                      <Calendar className="w-3 h-3" />
                      <input
                        type="date"
                        aria-label={`Change date for ${row.title}`}
                        value={row.task.scheduledDate ?? ''}
                        onChange={(e) =>
                          updateTask(row.task!.id, { scheduledDate: e.target.value || null })
                        }
                        className="bg-transparent text-[11px] text-[var(--dl-ink)] tabular-nums outline-none w-[108px]"
                      />
                    </label>
                  ) : (
                    <span className="hidden sm:inline text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                      {dateText}
                    </span>
                  )}

                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.className}`}>
                    {st.label}
                  </span>

                  <button
                    type="button"
                    aria-label={`Edit ${row.title}`}
                    onClick={() => {
                      if (row.entityKind === 'task' && row.task) onEditTask(row.task);
                      else if (row.plan) onEditPlan(row.plan);
                    }}
                    className="rounded-lg p-1.5 text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
