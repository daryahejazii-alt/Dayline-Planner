import React, { useMemo, useState } from 'react';
import {
  Archive,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  Flame,
  FolderKanban,
  GitBranch,
  Grid2x2,
  Inbox,
  Layers,
  LayoutGrid,
  Lightbulb,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Sparkles,
  Tag as TagIcon,
  Target,
  Timer,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useDayline, type PlannerSection } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import {
  buildPlanTree,
  computeBudgetSummary,
  computeDeadlinesDashboard,
  computePlanRollup,
  computeTaskGroupProgress,
  formatCurrencyAmount,
  generateCoachInsights,
  getEisenhowerQuadrant,
  type PlanTreeNode,
} from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import type { Plan, PlanLevel, Project, TagSection, TaskBucket } from '../../schema/dayline';
import { BudgetView } from './BudgetView';
import { FocusView, HabitsView } from './FocusAndHabitsViews';
import { TaskRow } from '../shared/TaskRow';

const SECTION_TO_TAG_FILTER: Partial<Record<PlannerSection, TagSection>> = {
  inbox: 'tasks',
  eisenhower: 'tasks',
  budget: 'budget',
  habits: 'habits',
  projects: 'projects',
  deadlines: 'deadlines',
};

export const PlanView: React.FC = () => {
  const {
    store,
    plannerSection,
    setPlannerSection,
    openPlannerTagsManager,
    createPlan,
    deletePlan,
    createProject,
    updateProject,
    restoreProject,
    createSeasonGoal,
    incrementSeasonGoal,
    applyTemplateToDay,
    createTask,
    updateTask,
    restoreTask,
    setActiveTab,
    setTaskStatus,
    setSelectedTaskId,
    openQuickAddWithDefaults,
    openInsights,
  } = useDayline();

  // Goals Tree states
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanLevel, setNewPlanLevel] = useState<PlanLevel>('yearly');
  const [newPlanParentId, setNewPlanParentId] = useState<string>('');
  const [newPlanDeadline, setNewPlanDeadline] = useState<string>('');
  const [selectedYearId, setSelectedYearId] = useState<string | null>(null);
  const [selectedMonthId, setSelectedMonthId] = useState<string | null>(null);
  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);
  const [treeModalOpen, setTreeModalOpen] = useState(false);
  const [inlineChildParent, setInlineChildParent] = useState<{ parentId: string; level: PlanLevel } | null>(null);
  const [inlineChildTitle, setInlineChildTitle] = useState('');

  // Inbox states
  const [inboxInput, setInboxInput] = useState('');
  const [inboxBucket, setInboxBucket] = useState<Exclude<TaskBucket, 'active'>>('inbox');
  const [inboxFilter, setInboxFilter] = useState<'all' | Exclude<TaskBucket, 'active'>>('all');

  // Projects states
  const [projView, setProjView] = useState<'list' | 'kanban' | 'timeline'>('list');
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjPriority, setNewProjPriority] = useState<Project['priority']>('medium');
  const [newProjDeadline, setNewProjDeadline] = useState('');
  const [newProjBudget, setNewProjBudget] = useState('');
  const [expandedProjId, setExpandedProjId] = useState<string | null>(null);
  const [milestoneTitleByProj, setMilestoneTitleByProj] = useState<Record<string, string>>({});

  // Season goal inline creation
  const [seasonGoalTitleById, setSeasonGoalTitleById] = useState<Record<string, string>>({});
  const [seasonGoalTargetById, setSeasonGoalTargetById] = useState<Record<string, string>>({});

  const activePlans = useMemo(
    () => (store?.plans ?? []).filter((p) => !p.deletedAt),
    [store?.plans]
  );

  const planTree = useMemo(() => {
    if (!store) return { roots: [], unlinkedPlanTasks: [] };
    return buildPlanTree(store.plans, store.tasks, store.subtasks);
  }, [store]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const t = getTranslations(lang).plan;
  const wT = getTranslations(lang).workspace;
  const taskTr = getTranslations(lang).taskRow;
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const today = todayIso();
  const pctSign = isFa ? '٪' : '%';

  const deadlines = computeDeadlinesDashboard(store.tasks, store.plans, store.projects, today);
  const budgetSummary = computeBudgetSummary(store.moneySettings, store.moneyEntries, today);
  const coachInsights = generateCoachInsights(store, today, lang);

  const activeTasks = store.tasks.filter((tk) => !tk.deletedAt && !tk.archivedAt);
  const inboxAllTasks = activeTasks.filter(
    (tk) => tk.status === 'pending' && (!tk.scheduledDate || tk.bucket !== 'active')
  );
  const inboxTasks =
    inboxFilter === 'all'
      ? inboxAllTasks
      : inboxAllTasks.filter((tk) => (tk.bucket === 'active' ? 'inbox' : tk.bucket) === inboxFilter);

  const openTasks = activeTasks.filter((tk) => tk.status === 'pending');
  const q1 = openTasks.filter((tk) => getEisenhowerQuadrant(tk, today) === 'Q1');
  const q2 = openTasks.filter((tk) => getEisenhowerQuadrant(tk, today) === 'Q2');
  const q3 = openTasks.filter((tk) => getEisenhowerQuadrant(tk, today) === 'Q3');
  const q4 = openTasks.filter((tk) => getEisenhowerQuadrant(tk, today) === 'Q4');

  const wontDoTasks = store.tasks.filter((tk) => !tk.deletedAt && tk.status === 'wont_do');
  const archivedAndDeleted = store.tasks.filter((tk) => tk.archivedAt || tk.deletedAt);

  const sectionTabs: Array<{ id: PlannerSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: t.sections.overview, icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'inbox', label: t.sections.inbox, icon: <Inbox className="w-3.5 h-3.5" /> },
    { id: 'eisenhower', label: t.sections.eisenhower, icon: <Grid2x2 className="w-3.5 h-3.5" /> },
    { id: 'budget', label: t.sections.budget, icon: <Wallet className="w-3.5 h-3.5" /> },
    { id: 'focus', label: t.sections.focus, icon: <Timer className="w-3.5 h-3.5" /> },
    { id: 'habits', label: t.sections.habits, icon: <Flame className="w-3.5 h-3.5" /> },
    { id: 'projects', label: t.sections.projects, icon: <FolderKanban className="w-3.5 h-3.5" /> },
    { id: 'goals', label: t.sections.goals, icon: <Target className="w-3.5 h-3.5" /> },
    { id: 'deadlines', label: t.sections.deadlines, icon: <CalendarClock className="w-3.5 h-3.5" /> },
    { id: 'seasons', label: t.sections.seasons, icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'coach', label: t.sections.coach, icon: <Lightbulb className="w-3.5 h-3.5" /> },
    { id: 'templates', label: t.sections.templates, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'wontdo', label: t.sections.wontdo, icon: <Ban className="w-3.5 h-3.5" /> },
  ];

  // Goals hierarchy computations
  const yearlyPlans = activePlans.filter((p) => p.level === 'yearly');
  const monthlyPlansAll = activePlans.filter((p) => p.level === 'monthly');
  const weeklyPlansAll = activePlans.filter((p) => p.level === 'weekly');

  const visibleMonthly = selectedYearId ? monthlyPlansAll.filter((p) => p.parentId === selectedYearId) : monthlyPlansAll;
  const visibleWeekly = selectedMonthId
    ? weeklyPlansAll.filter((p) => p.parentId === selectedMonthId)
    : selectedYearId
      ? weeklyPlansAll.filter((p) => p.parentId === selectedYearId || visibleMonthly.some((m) => m.id === p.parentId))
      : weeklyPlansAll;

  const activeFilterPlanId = selectedWeekId ?? selectedMonthId ?? selectedYearId;
  const visibleDailyTasks = store.tasks.filter((tk) => {
    if (tk.deletedAt || tk.archivedAt) return false;
    if (activeFilterPlanId) {
      if (tk.planId === activeFilterPlanId) return true;
      if (!selectedWeekId && selectedMonthId) {
        return weeklyPlansAll.some((w) => w.parentId === selectedMonthId && tk.planId === w.id);
      }
      if (!selectedWeekId && !selectedMonthId && selectedYearId) {
        return visibleMonthly.some((m) => tk.planId === m.id) || visibleWeekly.some((w) => tk.planId === w.id);
      }
      return false;
    }
    return Boolean(tk.planId) || tk.scheduledDate === today;
  });

  const parentCandidates: Plan[] =
    newPlanLevel === 'yearly' ? [] : newPlanLevel === 'monthly' ? yearlyPlans : [...monthlyPlansAll, ...yearlyPlans];

  const handleCreateMainPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanTitle.trim()) return;
    const created = createPlan({
      title: newPlanTitle.trim(),
      level: newPlanLevel,
      parentId: newPlanLevel === 'yearly' ? null : newPlanParentId || null,
      description: '',
      goalIds: [],
      startDate: today,
      endDate: newPlanDeadline || today,
      deadline: newPlanDeadline || null,
      calendarSystem: calSys,
    });
    setNewPlanTitle('');
    setNewPlanDeadline('');
    if (created.level === 'yearly') {
      setSelectedYearId(created.id);
      setSelectedMonthId(null);
      setSelectedWeekId(null);
    } else if (created.level === 'monthly') {
      setSelectedMonthId(created.id);
      setSelectedWeekId(null);
    } else {
      setSelectedWeekId(created.id);
    }
  };

  const handleAddInlineChild = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineChildParent || !inlineChildTitle.trim()) return;
    const created = createPlan({
      title: inlineChildTitle.trim(),
      level: inlineChildParent.level,
      parentId: inlineChildParent.parentId,
      description: '',
      goalIds: [],
      startDate: today,
      endDate: today,
      deadline: null,
      calendarSystem: calSys,
    });
    setInlineChildTitle('');
    setInlineChildParent(null);
    if (created.level === 'monthly') {
      setSelectedYearId(inlineChildParent.parentId);
      setSelectedMonthId(created.id);
    } else if (created.level === 'weekly') {
      setSelectedWeekId(created.id);
    }
  };

  const renderPlanCard = (plan: Plan, isSelected: boolean, onSelect: () => void) => {
    const rollup = computePlanRollup(plan, store.plans, store.tasks, store.subtasks);
    const childPlanLevel: PlanLevel | null =
      plan.level === 'yearly' ? 'monthly' : plan.level === 'monthly' ? 'weekly' : null;
    const childBtnLabel =
      plan.level === 'yearly' ? t.addChildMonthly : plan.level === 'monthly' ? t.addChildWeekly : t.addChildTask;
    const isInlineHere = inlineChildParent?.parentId === plan.id;

    return (
      <div
        key={plan.id}
        data-testid={`plan-card-${plan.id}`}
        className={`rounded-xl border p-3.5 transition-colors ${
          isSelected
            ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]'
            : 'border-[var(--dl-border)] bg-[var(--dl-surface)] hover:border-[var(--dl-secondary)]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={onSelect} className="text-start flex-1 min-w-0">
            <h3 className="text-xs font-bold text-[var(--dl-ink)] leading-snug">{plan.title}</h3>
            {plan.deadline && (
              <div className="mt-1 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                {t.deadlineLabel}: {formatDateLabel(plan.deadline, calSys, digits, false, lang)}
              </div>
            )}
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[11px] font-semibold text-[var(--dl-primary-text)] tabular-nums">
              {formatDigits(rollup.percent, digits)}
              {pctSign}
            </span>
            <button
              type="button"
              onClick={() => deletePlan(plan.id)}
              aria-label={t.deletePlanAria(plan.title)}
              className="p-1 rounded-md text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--dl-surface-muted)]">
          <div className="h-full rounded-full bg-[var(--dl-primary)] transition-all" style={{ width: `${rollup.percent}%` }} />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[10px] text-[var(--dl-ink-muted)] tabular-nums">
            {formatDigits(rollup.doneCount, digits)} {t.ofWord} {formatDigits(rollup.totalActive, digits)}
          </span>
          <div className="flex items-center gap-1">
            {childPlanLevel && (
              <button
                type="button"
                onClick={() => {
                  setInlineChildParent({ parentId: plan.id, level: childPlanLevel });
                  setInlineChildTitle('');
                }}
                className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90"
              >
                {childBtnLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => openQuickAddWithDefaults({ scheduledDate: today, planId: plan.id })}
              className="rounded-md border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-1 text-[10px] font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
            >
              {t.addChildTask}
            </button>
          </div>
        </div>

        {isInlineHere && (
          <form onSubmit={handleAddInlineChild} className="mt-2.5 flex items-center gap-1.5 pt-2 border-t border-[var(--dl-border-soft)]">
            <input
              type="text"
              autoFocus
              value={inlineChildTitle}
              onChange={(e) => setInlineChildTitle(e.target.value)}
              placeholder={t.newPlanPlaceholder}
              className="flex-1 min-w-0 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="rounded-lg bg-[var(--dl-primary)] px-2.5 py-1.5 text-[11px] font-medium text-white">
              {t.addGoalBtn}
            </button>
            <button type="button" onClick={() => setInlineChildParent(null)} className="p-1 text-[var(--dl-ink-subtle)]" aria-label={t.closeTree}>
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>
    );
  };

  const renderTreeNode = (node: PlanTreeNode, depth = 0): React.ReactNode => {
    const levelLabel =
      node.plan.level === 'yearly' ? t.yearly : node.plan.level === 'monthly' ? t.monthly : t.weekly;
    const childPlanLevel: PlanLevel | null =
      node.plan.level === 'yearly' ? 'monthly' : node.plan.level === 'monthly' ? 'weekly' : null;
    const isInlineHere = inlineChildParent?.parentId === node.plan.id;

    return (
      <div
        key={node.plan.id}
        className={depth > 0 ? 'relative ps-5 ms-3 border-s-2 border-[var(--dl-primary)]/35 pt-2' : 'pt-2'}
      >
        {depth > 0 && (
          <span aria-hidden="true" className="absolute start-0 top-6 w-4 border-t-2 border-[var(--dl-primary)]/35" />
        )}
        <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 font-semibold text-[var(--dl-primary-soft-ink)]">
                  {levelLabel}
                </span>
                {node.plan.deadline && (
                  <span className="text-[var(--dl-ink-muted)] tabular-nums">
                    {t.deadlineLabel}: {formatDateLabel(node.plan.deadline, calSys, digits, false, lang)}
                  </span>
                )}
              </div>
              <h4 className="mt-1 text-sm font-bold text-[var(--dl-ink)]">{node.plan.title}</h4>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[var(--dl-primary-text)] tabular-nums">
                {formatDigits(node.rollup.doneCount, digits)}/{formatDigits(node.rollup.totalActive, digits)} ({formatDigits(node.rollup.percent, digits)}{pctSign})
              </span>
              {childPlanLevel && (
                <button
                  type="button"
                  onClick={() => {
                    setInlineChildParent({ parentId: node.plan.id, level: childPlanLevel });
                    setInlineChildTitle('');
                  }}
                  className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-1 text-[11px] font-medium text-[var(--dl-primary-soft-ink)]"
                >
                  {node.plan.level === 'yearly' ? t.addChildMonthly : t.addChildWeekly}
                </button>
              )}
              <button
                type="button"
                onClick={() => openQuickAddWithDefaults({ scheduledDate: today, planId: node.plan.id })}
                className="rounded-md border border-[var(--dl-border)] px-2 py-1 text-[11px] font-medium text-[var(--dl-ink)]"
              >
                {t.addChildTask}
              </button>
            </div>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--dl-surface-muted)]">
            <div className="h-full rounded-full bg-[var(--dl-primary)]" style={{ width: `${node.rollup.percent}%` }} />
          </div>

          {isInlineHere && (
            <form onSubmit={handleAddInlineChild} className="mt-2.5 flex items-center gap-1.5 pt-2 border-t border-[var(--dl-border-soft)]">
              <input
                type="text"
                autoFocus
                value={inlineChildTitle}
                onChange={(e) => setInlineChildTitle(e.target.value)}
                placeholder={t.newPlanPlaceholder}
                className="flex-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs"
              />
              <button type="submit" className="rounded-lg bg-[var(--dl-primary)] px-3 py-1.5 text-xs font-medium text-white">
                {t.addGoalBtn}
              </button>
              <button type="button" onClick={() => setInlineChildParent(null)} className="p-1 text-[var(--dl-ink-subtle)]">
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>

        {node.directTasks.length > 0 && (
          <div className="relative ps-5 ms-3 border-s-2 border-[var(--dl-border)] pt-2 space-y-1.5">
            {node.directTasks.map((tk) => (
              <div
                key={tk.id}
                className="relative flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              >
                <span aria-hidden="true" className="absolute -start-5 top-1/2 w-4 border-t-2 border-[var(--dl-border)]" />
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setTaskStatus(tk.id, tk.status === 'done' ? 'pending' : 'done')}
                    aria-label={tk.status === 'done' ? taskTr.returnPendingAria(tk.title) : taskTr.completeAria(tk.title)}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      tk.status === 'done' ? 'border-[var(--dl-success)] bg-[var(--dl-success)] text-white' : 'border-[var(--dl-border)]'
                    }`}
                  >
                    {tk.status === 'done' && <Check className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(tk.id)}
                    className={`truncate text-start font-medium ${
                      tk.status === 'done' ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                    }`}
                  >
                    {tk.title}
                  </button>
                </div>
                <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                  {formatDigits(tk.estimatedMinutes, digits)} {taskTr.minUnit}
                </span>
              </div>
            ))}
          </div>
        )}

        {node.children.map((child) => renderTreeNode(child, depth + 1))}
      </div>
    );
  };

  const activeProjects = store.projects.filter((p) => !p.deletedAt);
  const tagTargetSection: TagSection = SECTION_TO_TAG_FILTER[plannerSection] ?? 'all';

  return (
    <div className="space-y-5">
      {/* Planner Hub Header & Section Navigation */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg font-bold text-[var(--dl-ink)]">{t.title}</h1>
          <button
            type="button"
            onClick={() => openPlannerTagsManager(tagTargetSection)}
            aria-label={t.manageTagsBtn}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[36px]"
          >
            <TagIcon className="w-3.5 h-3.5" />
            <span>{t.manageTagsBtn}</span>
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap md:overflow-visible pb-1">
          {sectionTabs.map((tab) => {
            const active = plannerSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`planner-tab-${tab.id}`}
                onClick={() => setPlannerSection(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors min-h-[38px] ${
                  active
                    ? 'bg-[var(--dl-primary)] text-white shadow-xs'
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

      {/* SECTION 0: PLANNER OVERVIEW LAUNCHPAD */}
      {plannerSection === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {[
            {
              id: 'inbox' as PlannerSection,
              title: t.sections.inbox,
              metric: `${formatDigits(inboxAllTasks.length, digits)} ${isFa ? 'باز' : 'open'}`,
              desc: t.sectionDescs.inbox,
              icon: <Inbox className="w-5 h-5" />,
            },
            {
              id: 'eisenhower' as PlannerSection,
              title: t.sections.eisenhower,
              metric: `${formatDigits(q1.length, digits)} Q1 · ${formatDigits(q2.length, digits)} Q2`,
              desc: t.sectionDescs.eisenhower,
              icon: <Grid2x2 className="w-5 h-5" />,
            },
            {
              id: 'budget' as PlannerSection,
              title: t.sections.budget,
              metric: formatCurrencyAmount(budgetSummary.remaining, budgetSummary.reportingCurrency, digits, lang),
              desc: t.sectionDescs.budget,
              icon: <Wallet className="w-5 h-5" />,
            },
            {
              id: 'focus' as PlannerSection,
              title: t.sections.focus,
              metric: `${formatDigits(store.focusSessions.filter((f) => !f.deletedAt).length, digits)} ${isFa ? 'جلسه' : 'sessions'}`,
              desc: t.sectionDescs.focus,
              icon: <Timer className="w-5 h-5" />,
            },
            {
              id: 'habits' as PlannerSection,
              title: t.sections.habits,
              metric: `${formatDigits(store.habits.filter((h) => !h.deletedAt).length, digits)} ${isFa ? 'عادت' : 'habits'}`,
              desc: t.sectionDescs.habits,
              icon: <Flame className="w-5 h-5" />,
            },
            {
              id: 'projects' as PlannerSection,
              title: t.sections.projects,
              metric: `${formatDigits(activeProjects.filter((p) => p.status === 'active').length, digits)} ${isFa ? 'فعال' : 'active'}`,
              desc: t.sectionDescs.projects,
              icon: <FolderKanban className="w-5 h-5" />,
            },
            {
              id: 'goals' as PlannerSection,
              title: t.sections.goals,
              metric: `${formatDigits(activePlans.length, digits)} ${isFa ? 'هدف' : 'plans'}`,
              desc: t.sectionDescs.goals,
              icon: <Target className="w-5 h-5" />,
            },
            {
              id: 'deadlines' as PlannerSection,
              title: t.sections.deadlines,
              metric: `${formatDigits(deadlines.length, digits)} ${isFa ? 'مورد' : 'due'}`,
              desc: t.sectionDescs.deadlines,
              icon: <CalendarClock className="w-5 h-5" />,
            },
            {
              id: 'seasons' as PlannerSection,
              title: t.sections.seasons,
              metric: `${formatDigits(store.seasons.filter((s) => !s.deletedAt).length, digits)} ${isFa ? 'فصل' : 'seasons'}`,
              desc: t.sectionDescs.seasons,
              icon: <Sparkles className="w-5 h-5" />,
            },
            {
              id: 'coach' as PlannerSection,
              title: t.sections.coach,
              metric: `${formatDigits(coachInsights.length, digits)} ${isFa ? 'پیشنهاد' : 'tips'}`,
              desc: t.sectionDescs.coach,
              icon: <Lightbulb className="w-5 h-5" />,
            },
            {
              id: 'templates' as PlannerSection,
              title: t.sections.templates,
              metric: `${formatDigits(store.templates.filter((tp) => !tp.deletedAt).length, digits)} ${isFa ? 'قالب' : 'routines'}`,
              desc: t.sectionDescs.templates,
              icon: <Layers className="w-5 h-5" />,
            },
            {
              id: 'wontdo' as PlannerSection,
              title: t.sections.wontdo,
              metric: `${formatDigits(wontDoTasks.length + archivedAndDeleted.length, digits)} ${isFa ? 'مورد' : 'items'}`,
              desc: t.sectionDescs.wontdo,
              icon: <Ban className="w-5 h-5" />,
            },
          ].map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => setPlannerSection(card.id)}
              className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 text-start flex flex-col justify-between gap-3 hover:border-[var(--dl-primary)] transition-colors min-h-[116px]"
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <div className="rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] p-2">
                  {card.icon}
                </div>
                <span className="text-xs font-bold text-[var(--dl-primary-text)] tabular-nums">{card.metric}</span>
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--dl-ink)]">{card.title}</div>
                <div className="text-xs text-[var(--dl-ink-muted)] mt-0.5 line-clamp-2">{card.desc}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* SECTION 1: INBOX / SOMEDAY / WAITING */}
      {plannerSection === 'inbox' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--dl-ink)]">{wT.inboxTitle}</h2>
            <div className="flex items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1">
              {(
                [
                  { id: 'all', label: isFa ? 'همه' : 'All' },
                  { id: 'inbox', label: isFa ? 'صندوق ورودی' : 'Inbox' },
                  { id: 'someday', label: isFa ? 'در آینده' : 'Someday' },
                  { id: 'waiting', label: isFa ? 'در انتظار' : 'Waiting' },
                ] as const
              ).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setInboxFilter(b.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                    inboxFilter === b.id ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!inboxInput.trim()) return;
              createTask({ title: inboxInput.trim(), scheduledDate: null, bucket: inboxBucket });
              setInboxInput('');
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <select
              value={inboxBucket}
              onChange={(e) => setInboxBucket(e.target.value as Exclude<TaskBucket, 'active'>)}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[42px]"
            >
              <option value="inbox">{isFa ? 'صندوق ورودی' : 'Inbox'}</option>
              <option value="someday">{isFa ? 'در آینده' : 'Someday'}</option>
              <option value="waiting">{isFa ? 'در انتظار' : 'Waiting'}</option>
            </select>
            <input
              type="text"
              value={inboxInput}
              onChange={(e) => setInboxInput(e.target.value)}
              placeholder={wT.inboxPlaceholder}
              className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--dl-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--dl-primary-hover)] min-h-[42px]"
            >
              <Plus className="w-4 h-4" />
              <span>{wT.addBtn}</span>
            </button>
          </form>

          {inboxTasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--dl-ink-muted)]">{wT.inboxEmpty}</p>
          ) : (
            <div className="space-y-2">
              {inboxTasks.map((tk) => (
                <div key={tk.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <TaskRow task={tk} compact />
                  </div>
                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    <select
                      value={tk.bucket === 'active' ? 'inbox' : tk.bucket}
                      onChange={(e) => updateTask(tk.id, { bucket: e.target.value as TaskBucket })}
                      aria-label="Bucket"
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1.5 text-[11px]"
                    >
                      <option value="inbox">Inbox</option>
                      <option value="someday">Someday</option>
                      <option value="waiting">Waiting</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => updateTask(tk.id, { scheduledDate: today, bucket: 'active' })}
                      className="rounded-lg bg-[var(--dl-primary-soft)] px-3 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                    >
                      {wT.scheduleTodayBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: EISENHOWER 2x2 SQUARE MATRIX */}
      {plannerSection === 'eisenhower' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)]">{wT.eisenhowerTitle}</h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{wT.eisenhowerSubtitle}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 border border-[var(--dl-border)] rounded-2xl overflow-hidden bg-[var(--dl-border)] gap-px">
            {[
              { id: 'Q1', title: wT.q1Title, items: q1, badgeColor: 'text-[var(--dl-danger)]', bg: 'bg-[#FDF5F2] dark:bg-[#231618]' },
              { id: 'Q2', title: wT.q2Title, items: q2, badgeColor: 'text-[var(--dl-primary-text)]', bg: 'bg-[var(--dl-primary-soft)]/50' },
              { id: 'Q3', title: wT.q3Title, items: q3, badgeColor: 'text-[var(--dl-warning)]', bg: 'bg-[#FFF9EE] dark:bg-[#221D15]' },
              { id: 'Q4', title: wT.q4Title, items: q4, badgeColor: 'text-[var(--dl-ink-muted)]', bg: 'bg-[var(--dl-surface-subtle)]' },
            ].map((q) => (
              <div key={q.id} className={`p-4 flex flex-col min-h-[260px] ${q.bg}`}>
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--dl-border-soft)]">
                  <span className={`text-xs font-bold ${q.badgeColor}`}>{q.title}</span>
                  <span className="text-xs font-bold text-[var(--dl-ink-muted)] tabular-nums">
                    {formatDigits(q.items.length, digits)}
                  </span>
                </div>
                {q.items.length === 0 ? (
                  <p className="flex-1 flex items-center justify-center text-xs text-[var(--dl-ink-subtle)]">{wT.emptyWord}</p>
                ) : (
                  <div className="space-y-2 max-h-[260px] overflow-y-auto pe-1">
                    {q.items.map((tk) => (
                      <TaskRow key={tk.id} task={tk} compact />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTIONS 3, 4, 5: BUDGET, FOCUS, HABITS */}
      {plannerSection === 'budget' && <BudgetView />}
      {plannerSection === 'focus' && <FocusView />}
      {plannerSection === 'habits' && <HabitsView />}

      {/* SECTION 6: PROJECTS (LIST | KANBAN | TIMELINE + MILESTONES & ARCHIVE) */}
      {plannerSection === 'projects' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newProjTitle.trim()) return;
                createProject({
                  title: newProjTitle.trim(),
                  lifeAreaId: store.lifeAreas[0]?.id ?? null,
                  priority: newProjPriority,
                  startDate: today,
                  deadline: newProjDeadline || null,
                  budgetLimit: newProjBudget ? Number(newProjBudget) : null,
                });
                setNewProjTitle('');
                setNewProjDeadline('');
                setNewProjBudget('');
              }}
              className="flex flex-wrap items-center gap-2 flex-1"
            >
              <input
                type="text"
                value={newProjTitle}
                onChange={(e) => setNewProjTitle(e.target.value)}
                placeholder={t.newProjectPlaceholder}
                className="flex-1 min-w-[180px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[40px]"
              />
              <select
                value={newProjPriority}
                onChange={(e) => setNewProjPriority(e.target.value as Project['priority'])}
                aria-label="Project priority"
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs min-h-[40px]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
              <input
                type="date"
                value={newProjDeadline}
                onChange={(e) => setNewProjDeadline(e.target.value)}
                aria-label={t.deadlineLabel}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
              />
              <input
                type="number"
                min={0}
                value={newProjBudget}
                onChange={(e) => setNewProjBudget(e.target.value)}
                placeholder={t.projectBudgetLabel}
                className="w-32 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--dl-primary-hover)] min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>{t.createProjectBtn}</span>
              </button>
            </form>

            <div className="flex items-center rounded-xl bg-[var(--dl-surface-muted)] p-1 self-start lg:self-auto">
              {(
                [
                  { id: 'list', label: t.viewList },
                  { id: 'kanban', label: t.viewKanban },
                  { id: 'timeline', label: t.viewTimeline },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setProjView(v.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    projView === v.id ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {projView === 'list' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeProjects.map((proj) => {
                const area = store.lifeAreas.find((a) => a.id === proj.lifeAreaId);
                const projTasks = store.tasks.filter((tk) => tk.projectId === proj.id && !tk.deletedAt && !tk.archivedAt);
                const stats = computeTaskGroupProgress(projTasks, store.subtasks);
                const estTotal = projTasks.reduce((s, tk) => s + (tk.estimatedMinutes || 0), 0);
                const actTotal = projTasks.reduce((s, tk) => s + (tk.actualMinutes || 0), 0);
                const isExpanded = expandedProjId === proj.id;
                const msInput = milestoneTitleByProj[proj.id] ?? '';

                return (
                  <div key={proj.id} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedProjId(isExpanded ? null : proj.id)}
                        className="text-start flex items-center gap-2 min-w-0"
                      >
                        <FolderKanban className="w-4 h-4 shrink-0" style={{ color: proj.color }} />
                        <h3 className="text-sm font-bold text-[var(--dl-ink)] truncate">{proj.title}</h3>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-[var(--dl-primary-text)] tabular-nums">
                          {formatDigits(stats.percent, digits)}
                          {pctSign}
                        </span>
                        {proj.status === 'archived' ? (
                          <button
                            type="button"
                            onClick={() => restoreProject(proj.id)}
                            className="rounded-lg border border-[var(--dl-border)] px-2 py-1 text-[11px] font-medium text-[var(--dl-ink)]"
                          >
                            {t.projectRestoreBtn}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateProject(proj.id, { status: 'archived', archivedAt: new Date().toISOString() })}
                            className="rounded-lg border border-[var(--dl-border)] px-2 py-1 text-[11px] text-[var(--dl-ink-muted)]"
                          >
                            {t.projectArchiveBtn}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                      <span>{area ? `${t.areaPrefix}: ${area.title}` : t.areaGeneral}</span>
                      <span className="mx-1.5">·</span>
                      <span>
                        {formatDigits(stats.totalActive, digits)} {t.activeTasksSuffix}
                      </span>
                      <span className="mx-1.5">·</span>
                      <span>
                        {formatDigits(actTotal, digits)}/{formatDigits(estTotal, digits)}m
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                      <div className="h-full rounded-full bg-[var(--dl-success)]" style={{ width: `${stats.percent}%` }} />
                    </div>

                    {/* Milestones & Notes (always expand cleanly) */}
                    {isExpanded && (
                      <div className="pt-3 border-t border-[var(--dl-border-soft)] space-y-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--dl-ink-muted)] mb-1">
                            {t.projectNotesLabel}
                          </label>
                          <textarea
                            rows={2}
                            value={proj.notes}
                            onChange={(e) => updateProject(proj.id, { notes: e.target.value })}
                            className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-[var(--dl-ink-muted)]">{t.projectMilestonesLabel}</div>
                          {proj.milestones.map((ms) => (
                            <label key={ms.id} className="flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={ms.done}
                                onChange={() =>
                                  updateProject(proj.id, {
                                    milestones: proj.milestones.map((m) => (m.id === ms.id ? { ...m, done: !m.done } : m)),
                                  })
                                }
                                className="h-4 w-4 accent-[var(--dl-primary)]"
                              />
                              <span className={ms.done ? 'line-through text-[var(--dl-ink-subtle)]' : ''}>{ms.title}</span>
                            </label>
                          ))}
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={msInput}
                              onChange={(e) => setMilestoneTitleByProj((p) => ({ ...p, [proj.id]: e.target.value }))}
                              placeholder={isFa ? 'مایلستون جدید...' : 'Add milestone...'}
                              className="flex-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!msInput.trim()) return;
                                updateProject(proj.id, {
                                  milestones: [
                                    ...proj.milestones,
                                    { id: `ms-${Date.now()}`, title: msInput.trim(), date: null, done: false },
                                  ],
                                });
                                setMilestoneTitleByProj((p) => ({ ...p, [proj.id]: '' }));
                              }}
                              className="rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {projView === 'kanban' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(['active', 'completed', 'archived'] as const).map((colStatus) => {
                const colProjects = activeProjects.filter((p) => p.status === colStatus);
                return (
                  <div key={colStatus} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold uppercase text-[var(--dl-ink-muted)]">
                      <span>{colStatus}</span>
                      <span className="tabular-nums">{formatDigits(colProjects.length, digits)}</span>
                    </div>
                    {colProjects.map((proj) => (
                      <div key={proj.id} className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 space-y-2">
                        <div className="text-xs font-bold text-[var(--dl-ink)]">{proj.title}</div>
                        <div className="flex items-center gap-1.5">
                          {colStatus !== 'active' && (
                            <button
                              type="button"
                              onClick={() => updateProject(proj.id, { status: 'active', archivedAt: null })}
                              className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-1 text-[10px] font-medium text-[var(--dl-primary-soft-ink)]"
                            >
                              Active
                            </button>
                          )}
                          {colStatus !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => updateProject(proj.id, { status: 'completed' })}
                              className="rounded-md border border-[var(--dl-border)] px-2 py-1 text-[10px] text-[var(--dl-ink)]"
                            >
                              Done
                            </button>
                          )}
                          {colStatus !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => updateProject(proj.id, { status: 'archived', archivedAt: new Date().toISOString() })}
                              className="rounded-md border border-[var(--dl-border)] px-2 py-1 text-[10px] text-[var(--dl-ink-muted)]"
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          {projView === 'timeline' && (
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              {activeProjects
                .filter((p) => p.status !== 'archived')
                .map((proj) => {
                  const projTasks = store.tasks.filter((tk) => tk.projectId === proj.id && !tk.deletedAt && !tk.archivedAt);
                  const stats = computeTaskGroupProgress(projTasks, store.subtasks);
                  return (
                    <div key={proj.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[var(--dl-ink)]">{proj.title}</span>
                        <span className="text-[var(--dl-ink-muted)] tabular-nums">
                          {proj.startDate ? formatDateLabel(proj.startDate, calSys, digits, false, lang) : '—'} →{' '}
                          {proj.deadline ? formatDateLabel(proj.deadline, calSys, digits, true, lang) : 'Open'}
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(6, stats.percent)}%`, backgroundColor: proj.color }} />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 7: GOALS TREE (4-LANE CASCADING + FULL TREE CHART MODAL PRESERVED) */}
      {plannerSection === 'goals' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateMainPlan} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
              <select
                value={newPlanLevel}
                onChange={(e) => {
                  const lvl = e.target.value as PlanLevel;
                  setNewPlanLevel(lvl);
                  if (lvl === 'yearly') setNewPlanParentId('');
                  else if (lvl === 'monthly') setNewPlanParentId(selectedYearId ?? yearlyPlans[0]?.id ?? '');
                  else setNewPlanParentId(selectedMonthId ?? monthlyPlansAll[0]?.id ?? yearlyPlans[0]?.id ?? '');
                }}
                aria-label={t.planLevelAria}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs font-medium min-h-[40px]"
              >
                <option value="yearly">{t.yearlyOpt}</option>
                <option value="monthly">{t.monthlyOpt}</option>
                <option value="weekly">{t.weeklyOpt}</option>
              </select>

              {newPlanLevel !== 'yearly' && (
                <select
                  value={newPlanParentId}
                  onChange={(e) => setNewPlanParentId(e.target.value)}
                  aria-label={t.parentLabel}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs font-medium max-w-xs min-h-[40px]"
                >
                  <option value="">{t.noParentOpt}</option>
                  {parentCandidates.map((par) => (
                    <option key={par.id} value={par.id}>
                      ({par.level === 'yearly' ? t.yearly : t.monthly}) {par.title}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="text"
                value={newPlanTitle}
                onChange={(e) => setNewPlanTitle(e.target.value)}
                placeholder={t.newPlanPlaceholder}
                className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[40px]"
              />

              <input
                type="date"
                value={newPlanDeadline}
                onChange={(e) => setNewPlanDeadline(e.target.value)}
                aria-label={t.deadlineLabel}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
              />

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--dl-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--dl-primary-hover)] whitespace-nowrap min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addGoalBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => setTreeModalOpen(true)}
                data-testid="open-tree-chart-btn"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90 whitespace-nowrap min-h-[40px]"
              >
                <GitBranch className="w-4 h-4" />
                <span>{t.treeChartBtn}</span>
              </button>
            </div>

            {activeFilterPlanId && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs">
                <span className="text-[var(--dl-primary-soft-ink)] font-medium">{t.filteredByParent}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedYearId(null);
                    setSelectedMonthId(null);
                    setSelectedWeekId(null);
                  }}
                  className="font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {t.showAllFilter}
                </button>
              </div>
            )}
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--dl-ink-muted)]">{t.yearly}</h2>
                <span className="text-[11px] font-semibold text-[var(--dl-ink-muted)] tabular-nums">{formatDigits(yearlyPlans.length, digits)}</span>
              </div>
              {yearlyPlans.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-subtle)]">{t.noItemsLane}</p>
              ) : (
                <div className="space-y-2.5">
                  {yearlyPlans.map((p) =>
                    renderPlanCard(p, selectedYearId === p.id, () => {
                      const next = selectedYearId === p.id ? null : p.id;
                      setSelectedYearId(next);
                      setSelectedMonthId(null);
                      setSelectedWeekId(null);
                    })
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--dl-ink-muted)]">{t.monthly}</h2>
                <span className="text-[11px] font-semibold text-[var(--dl-ink-muted)] tabular-nums">{formatDigits(visibleMonthly.length, digits)}</span>
              </div>
              {visibleMonthly.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-subtle)]">{t.noItemsLane}</p>
              ) : (
                <div className="space-y-2.5">
                  {visibleMonthly.map((p) =>
                    renderPlanCard(p, selectedMonthId === p.id, () => {
                      const next = selectedMonthId === p.id ? null : p.id;
                      setSelectedMonthId(next);
                      setSelectedWeekId(null);
                    })
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--dl-ink-muted)]">{t.weekly}</h2>
                <span className="text-[11px] font-semibold text-[var(--dl-ink-muted)] tabular-nums">{formatDigits(visibleWeekly.length, digits)}</span>
              </div>
              {visibleWeekly.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-subtle)]">{t.noItemsLane}</p>
              ) : (
                <div className="space-y-2.5">
                  {visibleWeekly.map((p) =>
                    renderPlanCard(p, selectedWeekId === p.id, () => {
                      setSelectedWeekId(selectedWeekId === p.id ? null : p.id);
                    })
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--dl-ink-muted)]">{t.dailyCol}</h2>
                <button
                  type="button"
                  onClick={() => openQuickAddWithDefaults({ scheduledDate: today, planId: activeFilterPlanId })}
                  className="text-[11px] font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {t.addChildTask}
                </button>
              </div>
              {visibleDailyTasks.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-subtle)]">{t.noTasksLane}</p>
              ) : (
                <div className="space-y-2">
                  {visibleDailyTasks.map((tk) => (
                    <TaskRow key={tk.id} task={tk} compact />
                  ))}
                </div>
              )}
            </div>
          </div>

          {treeModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={t.treeChartTitle}>
              <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-bg)] shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-[var(--dl-border)] bg-[var(--dl-surface)] px-5 py-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-5 h-5 text-[var(--dl-primary)]" />
                      <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.treeChartTitle}</h2>
                    </div>
                    <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.treeChartDesc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTreeModalOpen(false)}
                    aria-label={t.closeTree}
                    className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {planTree.roots.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[var(--dl-ink-muted)]">{t.noItemsLane}</p>
                  ) : (
                    planTree.roots.map((root) => renderTreeNode(root, 0))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 8: TIME-GROUPED DEADLINES */}
      {plannerSection === 'deadlines' && (
        <div className="space-y-4">
          {[
            { label: isFa ? 'عقب‌افتاده' : 'Overdue', items: deadlines.filter((d) => d.daysRemaining < 0), tone: 'text-[var(--dl-danger)]' },
            { label: t.today, items: deadlines.filter((d) => d.daysRemaining === 0), tone: 'text-[var(--dl-warning)]' },
            { label: isFa ? '۷ روز آینده' : 'Next 7 Days', items: deadlines.filter((d) => d.daysRemaining > 0 && d.daysRemaining <= 7), tone: 'text-[var(--dl-primary-text)]' },
            { label: isFa ? 'بعدتر' : 'Later', items: deadlines.filter((d) => d.daysRemaining > 7), tone: 'text-[var(--dl-ink-muted)]' },
          ].map((grp) => (
            <div key={grp.label} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className={`text-xs font-bold uppercase ${grp.tone}`}>{grp.label}</h2>
                <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">{formatDigits(grp.items.length, digits)}</span>
              </div>
              {grp.items.length === 0 ? (
                <p className="py-2 text-xs text-[var(--dl-ink-subtle)]">{t.noDeadlines}</p>
              ) : (
                <div className="divide-y divide-[var(--dl-border-soft)]">
                  {grp.items.map((d) => (
                    <div key={`${d.kind}-${d.id}`} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          if (d.kind === 'task') setSelectedTaskId(d.id);
                        }}
                        className="text-start font-semibold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)]"
                      >
                        {d.title}
                        <span className="ms-2 font-normal text-[var(--dl-ink-muted)]">
                          ({d.kind === 'task' ? t.kindTask : d.kind === 'plan' ? t.kindPlan : t.kindProject})
                        </span>
                      </button>
                      <div className="text-end tabular-nums">
                        <div className={d.isOverdue ? 'font-bold text-[var(--dl-danger)]' : 'text-[var(--dl-ink)]'}>
                          {formatDateLabel(d.deadline, calSys, digits, true, lang)}
                        </div>
                        <div className="text-[11px] text-[var(--dl-ink-muted)]">
                          {d.daysRemaining < 0
                            ? t.daysOverdue(formatDigits(Math.abs(d.daysRemaining), digits))
                            : d.daysRemaining === 0
                              ? t.today
                              : t.daysLeft(formatDigits(d.daysRemaining, digits))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* SECTION 9: SEASONS (PRESERVED WITH + ADD GOAL & +1/-1) */}
      {plannerSection === 'seasons' && (
        <div className="space-y-4">
          {store.seasons
            .filter((s) => !s.deletedAt)
            .map((season) => {
              const goals = store.seasonGoals.filter((g) => g.seasonId === season.id && !g.deletedAt);
              const gTitle = seasonGoalTitleById[season.id] ?? '';
              const gTarget = seasonGoalTargetById[season.id] ?? '10';
              return (
                <div key={season.id} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[var(--dl-primary-text)] font-medium">
                      <Sparkles className="w-4 h-4" />
                      <span>{t.activeSeason}</span>
                    </div>
                    <h2 className="text-base font-bold text-[var(--dl-ink)] mt-1">{season.title}</h2>
                    <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{season.theme}</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {goals.map((g) => {
                      const pct = Math.min(100, Math.round((g.currentCount / g.targetCount) * 100));
                      return (
                        <div key={g.id} className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--dl-ink)]">{g.title}</span>
                            <span className="text-xs text-[var(--dl-primary-text)] tabular-nums">
                              {formatDigits(g.currentCount, digits)} / {formatDigits(g.targetCount, digits)} {g.unit}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                            <div className="h-full rounded-full bg-[var(--dl-primary)]" style={{ width: `${pct}%` }} />
                          </div>
                          <div className="mt-2.5 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => incrementSeasonGoal(g.id, -1)}
                              className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2.5 py-1 text-xs"
                            >
                              {formatDigits('-1', digits)}
                            </button>
                            <button
                              type="button"
                              onClick={() => incrementSeasonGoal(g.id, 1)}
                              className="rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-xs font-medium text-[var(--dl-primary-soft-ink)]"
                            >
                              {t.progressPlusOne}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!gTitle.trim()) return;
                      createSeasonGoal(season.id, gTitle.trim(), Math.max(1, Number(gTarget) || 10), isFa ? 'مورد' : 'items');
                      setSeasonGoalTitleById((p) => ({ ...p, [season.id]: '' }));
                    }}
                    className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--dl-border-soft)]"
                  >
                    <input
                      type="text"
                      value={gTitle}
                      onChange={(e) => setSeasonGoalTitleById((p) => ({ ...p, [season.id]: e.target.value }))}
                      placeholder={isFa ? 'افزودن هدف فصلی جدید...' : 'Add seasonal goal...'}
                      className="flex-1 min-w-[160px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      value={gTarget}
                      onChange={(e) => setSeasonGoalTargetById((p) => ({ ...p, [season.id]: e.target.value }))}
                      className="w-20 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs tabular-nums"
                    />
                    <button type="submit" className="rounded-xl bg-[var(--dl-primary)] text-white px-3.5 py-1.5 text-xs font-semibold">
                      + {t.addGoalBtn}
                    </button>
                  </form>
                </div>
              );
            })}
        </div>
      )}

      {/* SECTION 10: COACH (PRESERVED) */}
      {plannerSection === 'coach' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{t.sections.coach}</span>
            </h2>
            <button type="button" onClick={openInsights} className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline">
              {isFa ? 'تحلیل‌های کامل' : 'Open Analytics'}
            </button>
          </div>
          {coachInsights.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'برنامه امروز شما کاملاً متعادل است!' : "Your schedule looks balanced and conflict-free."}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {coachInsights.map((ins) => (
                <div key={ins.id} className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-2">
                  <div className="text-sm font-bold text-[var(--dl-ink)]">{ins.title}</div>
                  <p className="text-xs text-[var(--dl-ink-muted)] leading-relaxed">{ins.message}</p>
                  {ins.actionLabel && ins.actionTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        if (ins.actionTarget === 'today') setActiveTab('today');
                        else if (ins.actionTarget === 'insights') openInsights();
                        else if (ins.actionTarget === 'workspace') setPlannerSection('inbox');
                        else setPlannerSection('goals');
                      }}
                      className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                    >
                      {ins.actionLabel}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 11: TEMPLATES (PRESERVED) */}
      {plannerSection === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {store.templates
            .filter((tpl) => !tpl.deletedAt)
            .map((tpl) => (
              <div key={tpl.id} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[var(--dl-primary)]" />
                    <h3 className="text-sm font-bold text-[var(--dl-ink)]">{tpl.title}</h3>
                  </div>
                  <p className="mt-1 text-xs text-[var(--dl-ink-muted)]">{tpl.description}</p>
                  <ul className="mt-3 space-y-1 text-xs text-[var(--dl-ink)]">
                    {tpl.items.map((it, idx) => (
                      <li key={idx} className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--dl-success)]" />
                        <span>{it.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    applyTemplateToDay(tpl.id, today);
                    setActiveTab('today');
                  }}
                  className="w-full rounded-xl bg-[var(--dl-primary-soft)] py-2.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90"
                >
                  {t.applyTemplateBtn}
                </button>
              </div>
            ))}
        </div>
      )}

      {/* SECTION 12: WON'T DO & ARCHIVE/TRASH (PRESERVED) */}
      {plannerSection === 'wontdo' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5">
            <h2 className="text-base font-bold text-[var(--dl-ink)] mb-3">
              {wT.wontDoSectionTitle(formatDigits(wontDoTasks.length, digits))}
            </h2>
            {wontDoTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{wT.noItems}</p>
            ) : (
              <div className="space-y-2">
                {wontDoTasks.map((tk) => (
                  <TaskRow key={tk.id} task={tk} compact />
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5">
            <h2 className="text-base font-bold text-[var(--dl-ink)] mb-3">{wT.archiveSectionTitle}</h2>
            {archivedAndDeleted.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{wT.archiveEmpty}</p>
            ) : (
              <div className="divide-y divide-[var(--dl-border-soft)]">
                {archivedAndDeleted.map((tk) => (
                  <div key={tk.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Archive className="w-3.5 h-3.5 text-[var(--dl-ink-muted)] shrink-0" />
                      <span className="text-[var(--dl-ink)] font-medium truncate">{tk.title}</span>
                      <span className="text-[11px] text-[var(--dl-ink-muted)] shrink-0">
                        {tk.deletedAt ? wT.softDeletedTag : wT.archivedTag}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => restoreTask(tk.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border)] px-2.5 py-1 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{wT.restoreBtn}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
