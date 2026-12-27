import React, { useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderOpen,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Plan, PlanLevel, Task } from '../../schema/dayline';
import {
  formatTimeframeBadge,
  getPlanEffectiveStatus,
  type GoalHierarchy,
  type MilestoneNode,
  type WeeklyStepNode,
} from '../../core/masterPlanner';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { isTaskOverdue } from '../../core/planner';
import { useDayline } from '../../state/DaylineContext';

interface StructureTreeViewProps {
  hierarchies: GoalHierarchy[];
  scopedToGoal?: boolean;
  onOpenGoal?: (goalId: string) => void;
  onAddChildPlan: (parentPlan: Plan, childLevel: PlanLevel) => void;
  onEditPlan: (plan: Plan) => void;
  onBreakDownPlan: (plan: Plan) => void;
  onAddTaskToPlan: (plan: Plan) => void;
  onEditTask: (task: Task) => void;
}

export const StructureTreeView: React.FC<StructureTreeViewProps> = ({
  hierarchies,
  scopedToGoal = false,
  onOpenGoal,
  onAddChildPlan,
  onEditPlan,
  onBreakDownPlan,
  onAddTaskToPlan,
  onEditTask,
}) => {
  const { store, setTaskStatus, updatePlan, reorderPlans, deletePlan, openDetail } = useDayline();
  const cal = store?.preferences.primaryCalendar ?? 'gregorian';
  const lang = store?.preferences.language ?? 'en';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const isFa = lang === 'fa';
  const today = todayIso();

  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  if (!store) return null;

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setCollapsed(new Set());

  const collapseAll = () => {
    const ids = new Set<string>();
    for (const h of hierarchies) {
      if (!scopedToGoal) ids.add(h.goal.id);
      for (const ms of h.milestones) {
        ids.add(ms.plan.id);
        for (const st of ms.weeklySteps) ids.add(st.plan.id);
      }
      for (const st of h.directWeeklySteps) ids.add(st.plan.id);
    }
    setCollapsed(ids);
  };

  const moveSibling = (siblings: Plan[], index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= siblings.length) return;
    const ids = siblings.map((s) => s.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    reorderPlans(ids);
  };

  const renderPlanMenu = (plan: Plan, siblings: Plan[], index: number) => {
    const isMenuOpen = openMenuId === plan.id;
    const st = getPlanEffectiveStatus(plan);

    return (
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={`Actions for ${plan.title}`}
          onClick={(e) => {
            e.stopPropagation();
            setOpenMenuId(isMenuOpen ? null : plan.id);
          }}
          className="rounded-lg p-1.5 text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>

        {isMenuOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setOpenMenuId(null)} />
            <div className="absolute end-0 top-8 z-30 w-48 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-lg space-y-0.5 text-xs">
              {plan.level === 'yearly' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onAddChildPlan(plan, 'monthly');
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                    <span>{isFa ? 'افزودن مایلستون' : 'Add Milestone'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onBreakDownPlan(plan);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-primary-text)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isFa ? 'شکستن به مراحل' : 'Build / Break down'}</span>
                  </button>
                </>
              )}
              {plan.level === 'monthly' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onAddChildPlan(plan, 'weekly');
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                    <span>{isFa ? 'افزودن قدم هفتگی' : 'Add Step'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuId(null);
                      onBreakDownPlan(plan);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-primary-text)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isFa ? 'خرد کردن به قدم‌ها' : 'Break into Steps'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpenMenuId(null);
                  onAddTaskToPlan(plan);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isFa ? 'افزودن تسک' : 'Add Task'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenuId(null);
                  onEditPlan(plan);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{isFa ? 'ویرایش و تاریخ‌ها' : 'Edit & Dates'}</span>
              </button>
              {index > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenuId(null);
                    moveSibling(siblings, index, 'up');
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>{isFa ? 'انتقال به بالا' : 'Move Up'}</span>
                </button>
              )}
              {index < siblings.length - 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenuId(null);
                    moveSibling(siblings, index, 'down');
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>{isFa ? 'انتقال به پایین' : 'Move Down'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpenMenuId(null);
                  updatePlan(plan.id, {
                    status: st === 'paused' ? 'active' : 'paused',
                  });
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
              >
                {st === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{st === 'paused' ? (isFa ? 'فعال کردن' : 'Resume') : isFa ? 'توقف موقت' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenuId(null);
                  updatePlan(plan.id, {
                    status: 'archived',
                    archivedAt: new Date().toISOString(),
                  });
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{isFa ? 'آرشیو' : 'Archive'}</span>
              </button>
              <div className="my-1 border-t border-[var(--dl-border-soft)]" />
              <button
                type="button"
                onClick={() => {
                  setOpenMenuId(null);
                  deletePlan(plan.id);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-danger)] hover:bg-[var(--dl-peach-soft)]/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'حذف' : 'Delete'}</span>
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderTaskLeaf = (tk: Task) => {
    const done = tk.status === 'done';
    const overdue = isTaskOverdue(tk, today);
    return (
      <div
        key={tk.id}
        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] px-3 py-2 text-xs hover:border-[var(--dl-primary)]/60 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            aria-label={done ? `Mark ${tk.title} pending` : `Complete ${tk.title}`}
            onClick={() => setTaskStatus(tk.id, done ? 'pending' : 'done')}
            className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
              done
                ? 'bg-[var(--dl-success-fill)] border-[var(--dl-success-fill)] text-white'
                : 'border-[var(--dl-border-input)] hover:border-[var(--dl-primary)]'
            }`}
          >
            {done && <Check className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => openDetail({ kind: 'task', id: tk.id })}
            className={`text-start font-medium truncate hover:underline ${
              done ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
            }`}
          >
            {tk.title}
          </button>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {tk.scheduledDate && (
            <span
              className={`text-[11px] tabular-nums ${
                overdue ? 'text-[var(--dl-danger)] font-semibold' : 'text-[var(--dl-ink-muted)]'
              }`}
            >
              {formatDateLabel(tk.scheduledDate, cal, digits, false, lang)}
            </span>
          )}
          <button
            type="button"
            aria-label={`Edit task ${tk.title}`}
            onClick={() => onEditTask(tk)}
            className="rounded-lg p-1 text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
          >
            <Pencil className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  const renderStepBranch = (st: WeeklyStepNode, siblings: Plan[], index: number) => {
    const isOpen = !collapsed.has(st.plan.id);
    const stStatus = getPlanEffectiveStatus(st.plan);

    return (
      <div key={st.plan.id} className="space-y-1.5">
        <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => toggleCollapse(st.plan.id)}
            className="flex items-center gap-2 min-w-0 flex-1 text-start"
          >
            {isOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--dl-ink-muted)] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[var(--dl-ink-muted)] shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--dl-ink)] truncate">{st.plan.title}</span>
                {stStatus === 'paused' && (
                  <span className="text-[10px] font-medium text-[var(--dl-warning)]">
                    ({isFa ? 'متوقف' : 'Paused'})
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                {formatTimeframeBadge(st.plan.startDate, st.plan.endDate, cal, lang, digits)} ·{' '}
                {formatDigits(st.tasksDone, digits)}/{formatDigits(st.tasksTotal, digits)}{' '}
                {isFa ? 'تسک' : st.tasksTotal === 1 ? 'task' : 'tasks'}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-bold text-[var(--dl-primary-text)] tabular-nums">
              {formatDigits(st.percent, digits)}%
            </span>
            {renderPlanMenu(st.plan, siblings, index)}
          </div>
        </div>

        {isOpen && (
          <div className="ms-4 ps-3 border-s border-[var(--dl-border)] space-y-1.5">
            {st.tasks.map(renderTaskLeaf)}
            <button
              type="button"
              onClick={() => onAddTaskToPlan(st.plan)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--dl-primary-text)] hover:bg-[var(--dl-primary-soft)]/50"
            >
              <Plus className="w-3 h-3" />
              <span>{isFa ? 'افزودن تسک' : 'Add task'}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderMilestoneBranch = (ms: MilestoneNode, siblings: Plan[], index: number) => {
    const isOpen = !collapsed.has(ms.plan.id);
    const msStatus = getPlanEffectiveStatus(ms.plan);
    const stepPlans = ms.weeklySteps.map((s) => s.plan);

    return (
      <div key={ms.plan.id} className="space-y-2">
        <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => toggleCollapse(ms.plan.id)}
            className="flex items-center gap-2 min-w-0 flex-1 text-start"
          >
            {isOpen ? (
              <ChevronDown className="w-4 h-4 text-[var(--dl-primary-text)] shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-[var(--dl-ink-muted)] shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--dl-primary-text)]">
                  {isFa ? 'مایلستون' : 'Milestone'}
                </span>
                {msStatus === 'paused' && (
                  <span className="text-[10px] font-semibold text-[var(--dl-warning)]">
                    {isFa ? 'متوقف' : 'Paused'}
                  </span>
                )}
              </div>
              <div className="text-sm font-bold text-[var(--dl-ink)] truncate">{ms.plan.title}</div>
              <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                {formatTimeframeBadge(ms.plan.startDate, ms.plan.endDate, cal, lang, digits)} ·{' '}
                {formatDigits(ms.weeklySteps.length, digits)}{' '}
                {isFa ? 'قدم' : ms.weeklySteps.length === 1 ? 'step' : 'steps'} ·{' '}
                {formatDigits(ms.tasksDone, digits)}/{formatDigits(ms.tasksTotal, digits)}{' '}
                {isFa ? 'تسک' : ms.tasksTotal === 1 ? 'task' : 'tasks'}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span className="rounded-full bg-[var(--dl-sage-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--dl-success)] tabular-nums">
              {formatDigits(ms.percent, digits)}%
            </span>
            {renderPlanMenu(ms.plan, siblings, index)}
          </div>
        </div>

        {isOpen && (
          <div className="ms-4 sm:ms-5 ps-3 sm:ps-4 border-s-2 border-[var(--dl-border)] space-y-2">
            {ms.weeklySteps.map((st, sIdx) => renderStepBranch(st, stepPlans, sIdx))}
            {ms.directTasks.map(renderTaskLeaf)}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => onAddChildPlan(ms.plan, 'weekly')}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
              >
                <Plus className="w-3 h-3 text-[var(--dl-primary-text)]" />
                <span>{isFa ? 'قدم هفتگی' : 'Add Step'}</span>
              </button>
              <button
                type="button"
                onClick={() => onAddTaskToPlan(ms.plan)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
              >
                <Plus className="w-3 h-3" />
                <span>{isFa ? 'تسک' : 'Add Task'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (hierarchies.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface)] p-8 text-center space-y-2">
        <FolderOpen className="w-8 h-8 mx-auto text-[var(--dl-ink-subtle)]" />
        <p className="text-sm font-semibold text-[var(--dl-ink)]">
          {isFa ? 'هنوز ساختاری وجود ندارد' : 'No goals in Structure view yet'}
        </p>
        <p className="text-xs text-[var(--dl-ink-muted)]">
          {isFa ? 'برای شروع یک هدف جدید بسازید.' : 'Create a goal to see your expandable tree hierarchy.'}
        </p>
      </div>
    );
  }

  const goalPlans = hierarchies.map((h) => h.goal);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--dl-ink-muted)]">
          {isFa ? 'نمای درختی هدف ← مایلستون ← قدم ← تسک' : 'Goal → Milestone → Step → Task'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={expandAll}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
          >
            <ChevronsUpDown className="w-3 h-3" />
            <span>{isFa ? 'باز کردن همه' : 'Expand all'}</span>
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
          >
            <ChevronsDownUp className="w-3 h-3" />
            <span>{isFa ? 'بستن همه' : 'Collapse all'}</span>
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {hierarchies.map((h, gIdx) => {
          const isGoalOpen = scopedToGoal || !collapsed.has(h.goal.id);
          const msPlans = h.milestones.map((m) => m.plan);
          const directStepPlans = h.directWeeklySteps.map((s) => s.plan);

          return (
            <div
              key={h.goal.id}
              className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 sm:p-4 space-y-3"
            >
              {!scopedToGoal && (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-expanded={isGoalOpen}
                    onClick={() => toggleCollapse(h.goal.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-start"
                  >
                    {isGoalOpen ? (
                      <ChevronDown className="w-4 h-4 text-[var(--dl-ink)] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[var(--dl-ink-muted)] shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm sm:text-base font-bold text-[var(--dl-ink)] truncate">
                        {h.goal.title}
                      </div>
                      <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                        {formatTimeframeBadge(h.goal.startDate, h.goal.endDate, cal, lang, digits)} ·{' '}
                        {formatDigits(h.rollup.milestonesCount, digits)}{' '}
                        {isFa ? 'مایلستون' : h.rollup.milestonesCount === 1 ? 'milestone' : 'milestones'} ·{' '}
                        {formatDigits(h.rollup.tasksDone, digits)}/{formatDigits(h.rollup.tasksTotal, digits)}{' '}
                        {isFa ? 'تسک' : h.rollup.tasksTotal === 1 ? 'task' : 'tasks'}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-full bg-[var(--dl-sage-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--dl-success)] tabular-nums">
                      {formatDigits(h.rollup.percent, digits)}%
                    </span>
                    {onOpenGoal && (
                      <button
                        type="button"
                        onClick={() => onOpenGoal(h.goal.id)}
                        className="hidden sm:inline-flex rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dl-primary-text)] hover:border-[var(--dl-primary)]"
                      >
                        {isFa ? 'باز کردن' : 'Open'}
                      </button>
                    )}
                    {renderPlanMenu(h.goal, goalPlans, gIdx)}
                  </div>
                </div>
              )}

              {isGoalOpen && (
                <div className={`${scopedToGoal ? '' : 'ms-2 sm:ms-4 ps-3 sm:ps-4 border-s-2 border-[var(--dl-primary)]/30'} space-y-2.5`}>
                  {h.milestones.map((ms, mIdx) => renderMilestoneBranch(ms, msPlans, mIdx))}
                  {h.directWeeklySteps.map((st, sIdx) => renderStepBranch(st, directStepPlans, sIdx))}
                  {h.directTasks.map(renderTaskLeaf)}

                  {h.milestones.length === 0 && h.directWeeklySteps.length === 0 && h.directTasks.length === 0 && (
                    <p className="text-xs text-[var(--dl-ink-muted)] py-2">
                      {isFa
                        ? 'هنوز زیرمجموعه‌ای ثبت نشده. از دکمه‌های زیر اضافه کنید یا Build Your Plan را بزنید.'
                        : 'No milestones, steps, or tasks yet. Add any level below or break down this goal.'}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onAddChildPlan(h.goal, 'monthly')}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                      <span>{isFa ? 'مایلستون' : 'Add Milestone'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddChildPlan(h.goal, 'weekly')}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                      <span>{isFa ? 'قدم هفتگی' : 'Add Step'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddTaskToPlan(h.goal)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isFa ? 'تسک' : 'Add Task'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
