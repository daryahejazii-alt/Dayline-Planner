import React, { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  GitBranch,
  List,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Plan, PlanLevel, Task } from '../../schema/dayline';
import type { GoalHierarchy } from '../../core/masterPlanner';
import { formatTimeframeBadge } from '../../core/masterPlanner';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { useDayline } from '../../state/DaylineContext';
import { StructureTreeView } from './StructureTreeView';
import { TimelinePlanView } from './TimelinePlanView';
import { ListPlanView } from './ListPlanView';
import { MonthWeekPlanner } from './MonthWeekPlanner';

export type GoalDetailTab = 'summary' | 'structure' | 'timeline' | 'list' | 'months';

interface GoalDetailViewProps {
  hierarchy: GoalHierarchy;
  selectedYear: number;
  initialTab?: GoalDetailTab;
  onBack: () => void;
  onOpenBuildPlan: (goal: Plan, focusMilestone?: Plan | null) => void;
  onEditPlan: (plan: Plan) => void;
  onAddPlanNode: (parentPlan: Plan | null, level: PlanLevel, startIso?: string, endIso?: string) => void;
  onAddTask: (planId: string | null, dateIso?: string | null) => void;
  onEditTask: (task: Task) => void;
}

export const GoalDetailView: React.FC<GoalDetailViewProps> = ({
  hierarchy,
  selectedYear,
  initialTab = 'summary',
  onBack,
  onOpenBuildPlan,
  onEditPlan,
  onAddPlanNode,
  onAddTask,
  onEditTask,
}) => {
  const { store, updatePlan, deletePlan, setTaskStatus, openDetail } = useDayline();
  const [activeTab, setActiveTab] = useState<GoalDetailTab>(initialTab);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedMilestones, setExpandedMilestones] = useState<Set<string>>(
    () => new Set(hierarchy.milestones.map((m) => m.plan.id))
  );
  const [monthAnchorIso, setMonthAnchorIso] = useState<string | null>(null);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const cal = store.preferences.primaryCalendar;
  const digits = store.preferences.digitStyle;
  const today = todayIso();

  const { goal, rollup, milestones, directWeeklySteps, directTasks, effectiveStatus } = hierarchy;
  const isPaused = effectiveStatus === 'paused';

  const toggleMilestone = (id: string) => {
    setExpandedMilestones((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Upcoming steps & pending related tasks for Summary view
  const allSteps = [
    ...milestones.flatMap((m) => m.weeklySteps),
    ...directWeeklySteps,
  ];
  const upcomingSteps = allSteps
    .filter((s) => s.plan.status !== 'paused' && (!s.hasWork || s.percent < 100))
    .sort((a, b) => a.plan.startDate.localeCompare(b.plan.startDate))
    .slice(0, 5);

  const allGoalTasks = [
    ...directTasks,
    ...milestones.flatMap((m) => [...m.directTasks, ...m.weeklySteps.flatMap((s) => s.tasks)]),
    ...directWeeklySteps.flatMap((s) => s.tasks),
  ].filter((t) => t.status !== 'wont_do');

  const pendingTasks = allGoalTasks
    .filter((t) => t.status === 'pending')
    .sort((a, b) => (a.scheduledDate || '9999').localeCompare(b.scheduledDate || '9999'))
    .slice(0, 8);

  const tabs: Array<{ id: GoalDetailTab; label: string; icon?: React.ReactNode }> = [
    { id: 'summary', label: isFa ? 'نمای کلی' : 'Overview' },
    { id: 'structure', label: isFa ? 'ساختار' : 'Structure', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { id: 'timeline', label: isFa ? 'زمان‌بندی' : 'Timeline', icon: <CalendarRange className="w-3.5 h-3.5" /> },
    { id: 'list', label: isFa ? 'لیست' : 'List', icon: <List className="w-3.5 h-3.5" /> },
    { id: 'months', label: isFa ? 'ماه‌ها و هفته‌ها' : 'Months', icon: <Calendar className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4" data-testid="master-planner-goal-detail">
      {/* Header Card */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label={isFa ? 'بازگشت به مستر پلنر' : 'Back to Master Planner'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[38px] shrink-0"
            >
              {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              <span>{isFa ? 'اهداف' : 'Goals'}</span>
            </button>
            {isPaused && (
              <span className="rounded-full bg-[var(--dl-peach-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dl-warning)]">
                {isFa ? 'متوقف' : 'Paused'}
              </span>
            )}
            {effectiveStatus === 'completed' && (
              <span className="rounded-full bg-[var(--dl-sage-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dl-success)]">
                {isFa ? 'تکمیل‌شده' : 'Completed'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 relative shrink-0">
            <button
              type="button"
              data-testid="goal-detail-build-plan-btn"
              onClick={() => onOpenBuildPlan(goal, null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:bg-[var(--dl-brand-tint)] min-h-[38px]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isFa ? 'شکستن به مراحل' : 'Build Your Plan'}</span>
              <span className="sm:hidden">{isFa ? 'برنامه' : 'Plan'}</span>
            </button>

            <button
              type="button"
              aria-label={isFa ? 'گزینه‌های هدف' : 'Goal actions'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-2 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div className="absolute end-0 top-full mt-1 z-30 w-52 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-lg space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onAddPlanNode(goal, 'monthly');
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                  <span>{isFa ? 'افزودن مایلستون' : 'Add Milestone'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onAddPlanNode(goal, 'weekly');
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                  <span>{isFa ? 'افزودن قدم هفتگی' : 'Add Step'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onAddTask(goal.id, today);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                  <span>{isFa ? 'افزودن تسک مستقیم' : 'Add Task'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenBuildPlan(goal, null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-primary-text)] font-medium hover:bg-[var(--dl-primary-soft)]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isFa ? 'شکستن به مراحل (Build)' : 'Break into Steps'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onEditPlan(goal);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{isFa ? 'ویرایش عنوان و تاریخ‌ها' : 'Edit / Change Dates'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    updatePlan(goal.id, { status: isPaused ? 'active' : 'paused' });
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  {isPaused ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
                  <span>{isPaused ? (isFa ? 'ادامه هدف' : 'Resume Goal') : isFa ? 'توقف موقت' : 'Pause Goal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    updatePlan(goal.id, { status: 'archived', archivedAt: new Date().toISOString() });
                    onBack();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>{isFa ? 'بایگانی' : 'Archive Goal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    deletePlan(goal.id);
                    onBack();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-danger)] hover:bg-[var(--dl-peach-soft)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isFa ? 'حذف هدف' : 'Delete Goal'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold font-editorial text-[var(--dl-ink)] leading-snug">
            {goal.title}
          </h2>
          {goal.description && (
            <p className="text-xs sm:text-sm text-[var(--dl-ink-muted)]">{goal.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-[var(--dl-ink-muted)] tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
              {formatDateLabel(goal.startDate, cal, digits, false, lang)} –{' '}
              {formatDateLabel(goal.endDate, cal, digits, false, lang)}
            </span>
            <span>
              {formatDigits(rollup.milestonesCount, digits)}{' '}
              {isFa ? 'مایلستون' : rollup.milestonesCount === 1 ? 'milestone' : 'milestones'}
            </span>
            <span>
              {formatDigits(rollup.tasksDone, digits)}/{formatDigits(rollup.tasksTotal, digits)}{' '}
              {isFa ? 'تسک تکمیل‌شده' : 'tasks done'}
            </span>
          </div>
        </div>

        {/* Weighted Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--dl-ink-muted)]">
              {isFa ? 'پیشرفت محاسبه‌شده از تسک‌ها' : 'Progress from completed actions'}
            </span>
            <span className="rounded-full bg-[var(--dl-sage-soft)] px-2.5 py-0.5 font-bold text-[var(--dl-success)] tabular-nums">
              {formatDigits(rollup.percent, digits)}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--dl-secondary)] transition-all"
              style={{ width: `${rollup.percent}%` }}
            />
          </div>
        </div>

        {/* Synchronized View Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5" role="tablist" aria-label={isFa ? 'نماهای هدف' : 'Goal views'}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                data-testid={`goal-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors min-h-[38px] ${
                  active
                    ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                    : 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SUMMARY */}
      {activeTab === 'summary' && (
        <div className="space-y-4">
          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onAddPlanNode(goal, 'monthly')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
              <span>{isFa ? 'افزودن مایلستون' : 'Add Milestone'}</span>
            </button>
            <button
              type="button"
              onClick={() => onAddPlanNode(goal, 'weekly')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
              <span>{isFa ? 'افزودن قدم هفتگی' : 'Add Step'}</span>
            </button>
            <button
              type="button"
              onClick={() => onAddTask(goal.id, today)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن تسک' : 'Add Task'}</span>
            </button>
          </div>

          {/* Milestones (Expandable) */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--dl-ink)]">
                {isFa ? 'مایلستون‌ها' : 'Milestones'} ({formatDigits(milestones.length, digits)})
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('structure')}
                className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
              >
                {isFa ? 'نمای درختی کامل' : 'Full Structure'}
              </button>
            </div>

            {milestones.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-5 text-center space-y-2.5">
                <p className="text-xs text-[var(--dl-ink-muted)]">
                  {isFa
                    ? 'هنوز مایلستونی نساخته‌اید. می‌توانید با Build Your Plan مراحل را طراحی کنید یا مستقیم تسک اضافه کنید.'
                    : 'No milestones yet. Break down this goal into milestones or add direct tasks whenever you like.'}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBuildPlan(goal, null)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isFa ? 'ساخت برنامه' : 'Build Your Plan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddPlanNode(goal, 'monthly')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-ink)]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isFa ? 'افزودن دستی' : 'Add Milestone'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {milestones.map((ms) => {
                  const isOpen = expandedMilestones.has(ms.plan.id);
                  return (
                    <div
                      key={ms.plan.id}
                      className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] overflow-hidden"
                    >
                      <div className="p-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleMilestone(ms.plan.id)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-start"
                        >
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4 text-[var(--dl-ink-muted)] shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[var(--dl-ink-muted)] shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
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
                          <button
                            type="button"
                            aria-label={`Edit ${ms.plan.title}`}
                            onClick={() => onEditPlan(ms.plan)}
                            className="rounded-lg p-1.5 text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface)] hover:text-[var(--dl-ink)]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="h-1 bg-[var(--dl-surface-muted)]">
                        <div className="h-full bg-[var(--dl-secondary)]" style={{ width: `${ms.percent}%` }} />
                      </div>

                      {isOpen && (
                        <div className="p-3 space-y-2 border-t border-[var(--dl-border-soft)] bg-[var(--dl-surface)]">
                          {ms.weeklySteps.map((st) => (
                            <div
                              key={st.plan.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => openDetail({ kind: 'plan', id: st.plan.id })}
                                className="font-semibold text-[var(--dl-ink)] hover:underline truncate text-start flex-1"
                              >
                                {st.plan.title}
                              </button>
                              <span className="text-[11px] font-bold text-[var(--dl-primary-text)] tabular-nums shrink-0">
                                {formatDigits(st.percent, digits)}%
                              </span>
                            </div>
                          ))}
                          {ms.directTasks.map((tk) => {
                            const done = tk.status === 'done';
                            return (
                              <div key={tk.id} className="flex items-center gap-2 text-xs px-1">
                                <button
                                  type="button"
                                  aria-label={done ? `Mark ${tk.title} pending` : `Complete ${tk.title}`}
                                  onClick={() => setTaskStatus(tk.id, done ? 'pending' : 'done')}
                                  className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                                    done ? 'bg-[var(--dl-success)] border-[var(--dl-success)] text-white' : 'border-[var(--dl-border-input)]'
                                  }`}
                                >
                                  {done && <Check className="w-3 h-3" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openDetail({ kind: 'task', id: tk.id })}
                                  className={`truncate hover:underline ${done ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'}`}
                                >
                                  {tk.title}
                                </button>
                              </div>
                            );
                          })}
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => onAddPlanNode(ms.plan, 'weekly')}
                              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--dl-border)] px-2.5 py-1 text-[11px] text-[var(--dl-ink-muted)] hover:border-[var(--dl-primary)] hover:text-[var(--dl-primary-text)]"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{isFa ? 'قدم هفتگی' : 'Add Step'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenBuildPlan(goal, ms.plan)}
                              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--dl-brand)] px-2.5 py-1 text-[11px] text-[var(--dl-primary-text)] hover:bg-[var(--dl-primary-soft)]"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>{isFa ? 'شکستن به قدم‌ها' : 'Break into Steps'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onAddTask(ms.plan.id, today)}
                              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--dl-border)] px-2.5 py-1 text-[11px] text-[var(--dl-ink-muted)] hover:border-[var(--dl-primary)] hover:text-[var(--dl-primary-text)]"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{isFa ? 'تسک' : 'Add Task'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming Steps & Related Pending Tasks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-[var(--dl-ink)]">
                {isFa ? 'قدم‌های پیش‌رو' : 'Upcoming Steps'}
              </h3>
              {upcomingSteps.length === 0 ? (
                <p className="text-xs text-[var(--dl-ink-subtle)]">
                  {isFa ? 'قدم پیش‌رویی ثبت نشده است.' : 'No upcoming weekly steps yet.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {upcomingSteps.map((st) => (
                    <button
                      key={st.plan.id}
                      type="button"
                      onClick={() => openDetail({ kind: 'plan', id: st.plan.id })}
                      className="w-full text-start flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 text-xs hover:border-[var(--dl-primary)]"
                    >
                      <span className="font-semibold text-[var(--dl-ink)] truncate">{st.plan.title}</span>
                      <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                        {formatTimeframeBadge(st.plan.startDate, st.plan.endDate, cal, lang, digits)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">
                  {isFa ? 'تسک‌های مرتبط' : 'Related Tasks'}
                </h3>
                <button
                  type="button"
                  onClick={() => onAddTask(goal.id, today)}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  + {isFa ? 'تسک جدید' : 'Add Task'}
                </button>
              </div>
              {pendingTasks.length === 0 ? (
                <p className="text-xs text-[var(--dl-ink-subtle)]">
                  {isFa ? 'همه تسک‌های مرتبط انجام شده‌اند یا هنوز تسکی اضافه نشده است.' : 'No pending tasks linked to this goal.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {pendingTasks.map((tk) => (
                    <div
                      key={tk.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          aria-label={`Complete ${tk.title}`}
                          onClick={() => setTaskStatus(tk.id, 'done')}
                          className="h-4 w-4 rounded border border-[var(--dl-border-input)] hover:border-[var(--dl-primary)] shrink-0"
                        />
                        <button
                          type="button"
                          onClick={() => openDetail({ kind: 'task', id: tk.id })}
                          className="text-start font-medium text-[var(--dl-ink)] hover:underline truncate"
                        >
                          {tk.title}
                        </button>
                      </div>
                      {tk.scheduledDate && (
                        <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                          {formatDateLabel(tk.scheduledDate, cal, digits, false, lang)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STRUCTURE */}
      {activeTab === 'structure' && (
        <StructureTreeView
          hierarchies={[hierarchy]}
          scopedToGoal
          onAddChildPlan={(parent, lvl) => onAddPlanNode(parent, lvl)}
          onEditPlan={onEditPlan}
          onBreakDownPlan={(plan) =>
            onOpenBuildPlan(goal, plan.level === 'monthly' ? plan : null)
          }
          onAddTaskToPlan={(plan) => onAddTask(plan.id, today)}
          onEditTask={onEditTask}
        />
      )}

      {/* TAB 3: TIMELINE */}
      {activeTab === 'timeline' && (
        <TimelinePlanView
          hierarchies={[hierarchy]}
          selectedYear={selectedYear}
          scopedGoalId={goal.id}
          onOpenMonthView={(anchor) => {
            setMonthAnchorIso(anchor);
            setActiveTab('months');
          }}
          onAddStepToRange={(parent, s, e) => onAddPlanNode(parent, 'monthly', s, e)}
          onAddTaskToDate={(planId, d) => onAddTask(planId ?? goal.id, d)}
        />
      )}

      {/* TAB 4: LIST */}
      {activeTab === 'list' && (
        <ListPlanView
          hierarchies={[hierarchy]}
          scopedGoalId={goal.id}
          onEditPlan={onEditPlan}
          onEditTask={onEditTask}
        />
      )}

      {/* TAB 5: MONTHS & WEEKS */}
      {activeTab === 'months' && (
        <MonthWeekPlanner
          selectedYear={selectedYear}
          scopedGoal={goal}
          initialAnchorIso={monthAnchorIso}
          onAddPlanNode={(parent, lvl, s, e) => onAddPlanNode(parent ?? goal, lvl, s, e)}
          onAddTask={(planId, d) => onAddTask(planId ?? goal.id, d)}
          onEditTask={onEditTask}
        />
      )}
    </div>
  );
};
