import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Ban,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  FolderKanban,
  FolderTree,
  GitBranch,
  Grid2x2,
  GripVertical,
  HeartPulse,
  Inbox,
  Layers,
  LayoutGrid,
  Lightbulb,
  ListChecks,
  MoreHorizontal,
  PencilLine,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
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
import {
  DEFAULT_PLANNER_MODULES,
  type CompletedVisibility,
  type Plan,
  type PlanLevel,
  type PlannerModuleConfig,
  type Project,
  type Reflection,
  type TagSection,
  type TaskBucket,
} from '../../schema/dayline';
import { BudgetView } from './BudgetView';
import { FocusView, HabitsView } from './FocusAndHabitsViews';
import { MasterPlannerView } from './MasterPlannerView';
import { HealthModuleView } from './HealthModuleView';
import { ListsModuleView } from './PersonalModules';
import { TaskRow } from '../shared/TaskRow';

const SECTION_TO_TAG_FILTER: Partial<Record<PlannerSection, TagSection>> = {
  inbox: 'tasks',
  eisenhower: 'tasks',
  finance: 'budget',
  budget: 'budget',
  health: 'health',
  habits: 'habits',
  projects: 'projects',
  deadlines: 'deadlines',
  lists: 'lists',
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
    openDetail,
    openQuickAddWithDefaults,
    openInsights,
    updateViewPreferences,
    updatePlannerModules,
    resetPlannerModulesDefault,
    saveReflection,
    deleteReflection,
  } = useDayline();

  // Customize Planner layout states
  const [customizeMode, setCustomizeMode] = useState(false);
  const [dragModuleId, setDragModuleId] = useState<string | null>(null);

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

  // Reviews states
  const [reviewPeriod, setReviewPeriod] = useState<Reflection['period']>('weekly');
  const [reviewWins, setReviewWins] = useState('');
  const [reviewBlockers, setReviewBlockers] = useState('');
  const [reviewEnergy, setReviewEnergy] = useState(4);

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

  const activeSection: PlannerSection = plannerSection === 'budget' ? 'finance' : plannerSection;
  const completedVisibility: CompletedVisibility =
    store.preferences.viewPreferences?.completedVisibility ?? 'show_all';

  const activeTasks = store.tasks.filter((tk) => !tk.deletedAt && !tk.archivedAt);
  const inboxBaseTasks = activeTasks.filter((tk) => !tk.scheduledDate || tk.bucket !== 'active');
  const inboxByVisibility =
    completedVisibility === 'hide_completed'
      ? inboxBaseTasks.filter((tk) => tk.status === 'pending')
      : completedVisibility === 'completed_only'
        ? inboxBaseTasks.filter((tk) => tk.status !== 'pending')
        : inboxBaseTasks;
  const inboxAllTasks = inboxBaseTasks.filter((tk) => tk.status === 'pending');
  const inboxTasks =
    inboxFilter === 'all'
      ? inboxByVisibility
      : inboxByVisibility.filter((tk) => (tk.bucket === 'active' ? 'inbox' : tk.bucket) === inboxFilter);

  const openTasks = activeTasks.filter((tk) => tk.status === 'pending');
  const q1 = openTasks.filter((tk) => getEisenhowerQuadrant(tk, today) === 'Q1');
  const q2 = openTasks.filter((tk) => getEisenhowerQuadrant(tk, today) === 'Q2');
  const q3 = openTasks.filter((tk) => getEisenhowerQuadrant(tk, today) === 'Q3');
  const q4 = openTasks.filter((tk) => getEisenhowerQuadrant(tk, today) === 'Q4');

  const wontDoTasks = store.tasks.filter((tk) => !tk.deletedAt && tk.status === 'wont_do');
  const archivedAndDeleted = store.tasks.filter((tk) => tk.archivedAt || tk.deletedAt);
  const activeProjects = store.projects.filter((p) => !p.deletedAt);
  const activeReviews = store.reflections.filter((r) => !r.deletedAt);
  const activeLists = store.reusableLists.filter((l) => !l.deletedAt);
  const activeExercises = (store.exerciseLogs ?? []).filter((e) => !e.deletedAt);
  const activeMeds = store.medications.filter((m) => !m.deletedAt);

  const orderedPlannerModules: PlannerModuleConfig[] = (() => {
    const existing = store.preferences.plannerModules?.length
      ? store.preferences.plannerModules
      : DEFAULT_PLANNER_MODULES;
    const map = new Map<string, PlannerModuleConfig>();
    existing.forEach((m) => {
      const normalizedId = m.id === 'budget' ? 'finance' : m.id;
      if (!map.has(normalizedId)) map.set(normalizedId, { ...m, id: normalizedId });
    });
    DEFAULT_PLANNER_MODULES.forEach((def, idx) => {
      if (!map.has(def.id)) {
        map.set(def.id, { ...def, order: existing.length + idx });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  })();

  const movePlannerModule = (id: string, dir: -1 | 1) => {
    const visibleList = orderedPlannerModules.filter((m) => m.visible);
    const idx = visibleList.findIndex((m) => m.id === id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= visibleList.length) return;
    const swapped = [...visibleList];
    const tmp = swapped[idx];
    swapped[idx] = swapped[targetIdx];
    swapped[targetIdx] = tmp;
    const hiddenList = orderedPlannerModules.filter((m) => !m.visible);
    updatePlannerModules([...swapped, ...hiddenList].map((m, i) => ({ ...m, order: i })));
  };

  const reorderPlannerModuleDrag = (sourceId: string, targetId: string) => {
    if (!sourceId || sourceId === targetId) return;
    const list = [...orderedPlannerModules];
    const fromIdx = list.findIndex((m) => m.id === sourceId);
    const toIdx = list.findIndex((m) => m.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    updatePlannerModules(list.map((m, i) => ({ ...m, order: i })));
  };

  const togglePlannerModuleVisibility = (id: string) => {
    updatePlannerModules(
      orderedPlannerModules.map((m, i) => (m.id === id ? { ...m, visible: !m.visible, order: i } : { ...m, order: i }))
    );
  };

  const moduleMetaMap: Record<
    string,
    { id: PlannerSection; title: string; desc: string; metric: string; icon: React.ReactNode }
  > = {
    master_planner: {
      id: 'master_planner',
      title: isFa ? 'برنامه‌ریز جامع' : 'Master Planner',
      desc: isFa ? 'سلسله‌مراتب یکپارچه سالانه تا زیرتسک' : 'Unified Yearly → Monthly → Weekly → Task → Subtask hierarchy',
      metric: `${formatDigits(activePlans.length, digits)} ${isFa ? 'برنامه' : 'plans'}`,
      icon: <FolderTree className="w-5 h-5" />,
    },
    projects: {
      id: 'projects',
      title: t.sections.projects,
      desc: t.sectionDescs.projects,
      metric: `${formatDigits(activeProjects.filter((p) => p.status === 'active').length, digits)} ${isFa ? 'فعال' : 'active'}`,
      icon: <FolderKanban className="w-5 h-5" />,
    },
    goals: {
      id: 'goals',
      title: t.sections.goals,
      desc: t.sectionDescs.goals,
      metric: `${formatDigits(activePlans.length, digits)} ${isFa ? 'هدف' : 'plans'}`,
      icon: <Target className="w-5 h-5" />,
    },
    finance: {
      id: 'finance',
      title: t.sections.budget,
      desc: t.sectionDescs.budget,
      metric: formatCurrencyAmount(budgetSummary.remaining, budgetSummary.reportingCurrency, digits, lang),
      icon: <Wallet className="w-5 h-5" />,
    },
    focus: {
      id: 'focus',
      title: t.sections.focus,
      desc: t.sectionDescs.focus,
      metric: `${formatDigits(store.focusSessions.filter((f) => !f.deletedAt).length, digits)} ${isFa ? 'جلسه' : 'sessions'}`,
      icon: <Timer className="w-5 h-5" />,
    },
    health: {
      id: 'health',
      title: isFa ? 'سلامت و دارو' : 'Health & Medicine',
      desc: isFa ? 'داروها، ورزش، چرخه قاعدگی و ورود داده سلامت' : 'Medicine, exercise, menstrual cycle & manual import',
      metric: `${formatDigits(activeMeds.length + activeExercises.length, digits)} ${isFa ? 'مورد' : 'records'}`,
      icon: <HeartPulse className="w-5 h-5" />,
    },
    habits: {
      id: 'habits',
      title: t.sections.habits,
      desc: t.sectionDescs.habits,
      metric: `${formatDigits(store.habits.filter((h) => !h.deletedAt).length, digits)} ${isFa ? 'عادت' : 'habits'}`,
      icon: <Flame className="w-5 h-5" />,
    },
    reviews: {
      id: 'reviews',
      title: isFa ? 'مرورها و بازبینی' : 'Reviews',
      desc: isFa ? 'مرور روزانه، هفتگی و ماهانه با خروجی گزارش' : 'Daily, weekly & monthly structured reflections & PDF report',
      metric: `${formatDigits(activeReviews.length, digits)} ${isFa ? 'مرور' : 'saved'}`,
      icon: <PencilLine className="w-5 h-5" />,
    },
    seasons: {
      id: 'seasons',
      title: t.sections.seasons,
      desc: t.sectionDescs.seasons,
      metric: `${formatDigits(store.seasons.filter((s) => !s.deletedAt).length, digits)} ${isFa ? 'فصل' : 'seasons'}`,
      icon: <Sparkles className="w-5 h-5" />,
    },
    coach: {
      id: 'coach',
      title: t.sections.coach,
      desc: t.sectionDescs.coach,
      metric: `${formatDigits(coachInsights.length, digits)} ${isFa ? 'پیشنهاد' : 'tips'}`,
      icon: <Lightbulb className="w-5 h-5" />,
    },
    wontdo: {
      id: 'wontdo',
      title: t.sections.wontdo,
      desc: t.sectionDescs.wontdo,
      metric: `${formatDigits(wontDoTasks.length + archivedAndDeleted.length, digits)} ${isFa ? 'مورد' : 'items'}`,
      icon: <Ban className="w-5 h-5" />,
    },
    deadlines: {
      id: 'deadlines',
      title: t.sections.deadlines,
      desc: t.sectionDescs.deadlines,
      metric: `${formatDigits(deadlines.length, digits)} ${isFa ? 'مورد' : 'due'}`,
      icon: <CalendarClock className="w-5 h-5" />,
    },
    inbox: {
      id: 'inbox',
      title: t.sections.inbox,
      desc: t.sectionDescs.inbox,
      metric: `${formatDigits(inboxAllTasks.length, digits)} ${isFa ? 'باز' : 'open'}`,
      icon: <Inbox className="w-5 h-5" />,
    },
    lists: {
      id: 'lists',
      title: isFa ? 'لیست‌های تکرارپذیر' : 'Lists',
      desc: isFa ? 'چک‌لیست خرید، سفر، قالب‌ها و روتین‌ها' : 'Shopping, packing, checklists, templates & custom lists',
      metric: `${formatDigits(activeLists.length, digits)} ${isFa ? 'لیست' : 'lists'}`,
      icon: <ListChecks className="w-5 h-5" />,
    },
    templates: {
      id: 'templates',
      title: t.sections.templates,
      desc: t.sectionDescs.templates,
      metric: `${formatDigits(store.templates.filter((tp) => !tp.deletedAt).length, digits)} ${isFa ? 'قالب' : 'routines'}`,
      icon: <Layers className="w-5 h-5" />,
    },
    eisenhower: {
      id: 'eisenhower',
      title: t.sections.eisenhower,
      desc: t.sectionDescs.eisenhower,
      metric: `${formatDigits(q1.length, digits)} Q1 · ${formatDigits(q2.length, digits)} Q2`,
      icon: <Grid2x2 className="w-5 h-5" />,
    },
  };

  const tabIconSmall = (id: string): React.ReactNode => {
    switch (id) {
      case 'master_planner': return <FolderTree className="w-3.5 h-3.5" />;
      case 'inbox': return <Inbox className="w-3.5 h-3.5" />;
      case 'eisenhower': return <Grid2x2 className="w-3.5 h-3.5" />;
      case 'finance': return <Wallet className="w-3.5 h-3.5" />;
      case 'focus': return <Timer className="w-3.5 h-3.5" />;
      case 'health': return <HeartPulse className="w-3.5 h-3.5" />;
      case 'habits': return <Flame className="w-3.5 h-3.5" />;
      case 'reviews': return <PencilLine className="w-3.5 h-3.5" />;
      case 'projects': return <FolderKanban className="w-3.5 h-3.5" />;
      case 'goals': return <Target className="w-3.5 h-3.5" />;
      case 'deadlines': return <CalendarClock className="w-3.5 h-3.5" />;
      case 'seasons': return <Sparkles className="w-3.5 h-3.5" />;
      case 'coach': return <Lightbulb className="w-3.5 h-3.5" />;
      case 'lists': return <ListChecks className="w-3.5 h-3.5" />;
      case 'templates': return <Layers className="w-3.5 h-3.5" />;
      case 'wontdo': return <Ban className="w-3.5 h-3.5" />;
      default: return <LayoutGrid className="w-3.5 h-3.5" />;
    }
  };

  const sectionTabs: Array<{ id: PlannerSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: t.sections.overview, icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    ...orderedPlannerModules
      .filter((m) => m.visible && moduleMetaMap[m.id])
      .map((m) => ({
        id: moduleMetaMap[m.id].id,
        label: moduleMetaMap[m.id].title,
        icon: tabIconSmall(m.id),
      })),
    { id: 'eisenhower', label: t.sections.eisenhower, icon: <Grid2x2 className="w-3.5 h-3.5" /> },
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
              onClick={() => openDetail({ kind: 'plan', id: plan.id })}
              aria-label={isFa ? `جزئیات ${plan.title}` : `Details for ${plan.title}`}
              className="p-1 rounded-md text-[var(--dl-ink-subtle)] hover:text-[var(--dl-primary-text)]"
            >
              <PencilLine className="w-3.5 h-3.5" />
            </button>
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
            <button
              type="button"
              onClick={() => openDetail({ kind: 'plan', id: node.plan.id })}
              className="min-w-0 text-start hover:text-[var(--dl-primary-text)]"
            >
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
            </button>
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
                    onClick={() => openDetail({ kind: 'task', id: tk.id })}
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

  const tagTargetSection: TagSection = SECTION_TO_TAG_FILTER[activeSection] ?? 'all';
  const hiddenPlannerModules = orderedPlannerModules.filter((m) => !m.visible && moduleMetaMap[m.id]);

  return (
    <div className="space-y-5">
      {/* Planner Hub Header & Section Navigation */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-[var(--dl-ink)]">{t.title}</h1>
          <div className="flex items-center gap-2">
            {activeSection === 'overview' && (
              <>
                <button
                  type="button"
                  data-testid="planner-analytics-btn"
                  onClick={() => openInsights()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[36px]"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>{isFa ? 'تحلیل و آمار' : 'Analytics'}</span>
                </button>
                <button
                  type="button"
                  data-testid="customize-planner-btn"
                  onClick={() => setCustomizeMode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium min-h-[36px] ${
                    customizeMode
                      ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{customizeMode ? (isFa ? 'پایان شخصی‌سازی' : 'Done Customizing') : (isFa ? 'شخصی‌سازی مرکز' : 'Customize Planner')}</span>
                </button>
              </>
            )}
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
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap md:overflow-visible pb-1">
          {sectionTabs.map((tab) => {
            const active = activeSection === tab.id;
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

      {/* SECTION 0: PLANNER OVERVIEW LAUNCHPAD (REORDERABLE + HIDE/RESTORE) */}
      {activeSection === 'overview' && (
        <div className="space-y-4">
          {customizeMode && (
            <div className="rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--dl-primary-soft-ink)] font-medium">
                {isFa
                  ? 'ترتیب بخش‌ها را با کشیدن یا دکمه‌های بالا/پایین تغییر دهید یا موقتاً مخفی کنید (هیچ داده‌ای حذف نمی‌شود).'
                  : 'Drag or move modules to reorder, or hide modules you rarely use. Hiding never deletes your data.'}
              </span>
              <button
                type="button"
                data-testid="restore-planner-default-btn"
                onClick={resetPlannerModulesDefault}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-surface)] border border-[var(--dl-border)] px-3 py-1.5 font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isFa ? 'بازنشانی پیش‌فرض' : 'Restore Default'}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {orderedPlannerModules
              .filter((m) => m.visible && moduleMetaMap[m.id])
              .map((mod, idx, visibleArr) => {
                const card = moduleMetaMap[mod.id];
                return (
                  <div
                    key={mod.id}
                    draggable={customizeMode}
                    onDragStart={() => setDragModuleId(mod.id)}
                    onDragOver={(e) => {
                      if (customizeMode) e.preventDefault();
                    }}
                    onDrop={() => {
                      if (customizeMode && dragModuleId) {
                        reorderPlannerModuleDrag(dragModuleId, mod.id);
                        setDragModuleId(null);
                      }
                    }}
                    className={`rounded-2xl border bg-[var(--dl-surface)] p-4 flex flex-col justify-between gap-3 transition-colors min-h-[116px] ${
                      customizeMode
                        ? 'border-dashed border-[var(--dl-primary)]'
                        : 'border-[var(--dl-border)] hover:border-[var(--dl-primary)]'
                    }`}
                  >
                    {customizeMode && (
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--dl-border-soft)] pb-2">
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--dl-ink-muted)] cursor-grab">
                          <GripVertical className="w-3.5 h-3.5" />
                          <span>{isFa ? 'جابجایی' : 'Drag'}</span>
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => movePlannerModule(mod.id, -1)}
                            aria-label={`Move ${card.title} up`}
                            className="p-1 rounded-md border border-[var(--dl-border)] text-[var(--dl-ink-muted)] disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === visibleArr.length - 1}
                            onClick={() => movePlannerModule(mod.id, 1)}
                            aria-label={`Move ${card.title} down`}
                            className="p-1 rounded-md border border-[var(--dl-border)] text-[var(--dl-ink-muted)] disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePlannerModuleVisibility(mod.id)}
                            aria-label={`Hide ${card.title}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--dl-border)] px-2 py-0.5 text-[10px] font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-danger)]"
                          >
                            <EyeOff className="w-3 h-3" />
                            <span>{isFa ? 'مخفی' : 'Hide'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setPlannerSection(card.id)}
                      className="text-start flex flex-col justify-between gap-3 flex-1 w-full"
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
                  </div>
                );
              })}
          </div>

          {customizeMode && hiddenPlannerModules.length > 0 && (
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-2.5">
              <div className="text-xs font-bold text-[var(--dl-ink-muted)]">
                {isFa ? 'بخش‌های مخفی‌شده (بازگردانی در هر زمان):' : 'Hidden Modules (restore anytime without data loss):'}
              </div>
              <div className="flex flex-wrap gap-2">
                {hiddenPlannerModules.map((hm) => {
                  const meta = moduleMetaMap[hm.id];
                  return (
                    <button
                      key={hm.id}
                      type="button"
                      onClick={() => togglePlannerModuleVisibility(hm.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
                    >
                      <Eye className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                      <span>{meta.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MASTER PLANNER */}
      {activeSection === 'master_planner' && <MasterPlannerView />}

      {/* SECTION 1: INBOX / SOMEDAY / WAITING */}
      {activeSection === 'inbox' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--dl-ink)]">{wT.inboxTitle}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={isFa ? 'نمایش تکمیل‌شده‌ها' : 'Completed visibility'}
                value={completedVisibility}
                onChange={(e) => updateViewPreferences({ completedVisibility: e.target.value as CompletedVisibility })}
                className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs min-h-[34px]"
              >
                <option value="show_all">{isFa ? 'نمایش همه' : 'Show all'}</option>
                <option value="hide_completed">{isFa ? 'مخفی‌سازی تکمیل‌شده‌ها' : 'Hide completed'}</option>
                <option value="collapse_completed">{isFa ? 'بستن تکمیل‌شده‌ها' : 'Collapse completed'}</option>
                <option value="completed_only">{isFa ? 'فقط تکمیل‌شده‌ها' : 'Completed only'}</option>
              </select>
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
            <div className="py-8 text-center space-y-2">
              <p className="text-xs text-[var(--dl-ink-muted)]">{wT.inboxEmpty}</p>
              <button
                type="button"
                onClick={() => openQuickAddWithDefaults({ scheduledDate: null, bucket: inboxBucket })}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isFa ? 'ثبت سریع کار' : 'Quick Capture'}</span>
              </button>
            </div>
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
      {activeSection === 'eisenhower' && (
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

      {/* SECTIONS: FINANCE, FOCUS, HEALTH, HABITS, LISTS, REVIEWS */}
      {activeSection === 'finance' && <BudgetView />}
      {activeSection === 'focus' && <FocusView />}
      {activeSection === 'health' && <HealthModuleView />}
      {activeSection === 'habits' && <HabitsView />}
      {activeSection === 'lists' && <ListsModuleView />}

      {activeSection === 'reviews' && (
        <div className="space-y-5" data-testid="reviews-section">
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
                  <PencilLine className="w-4 h-4 text-[var(--dl-primary)]" />
                  <span>{isFa ? 'مرور و بازبینی ساختاریافته' : 'Structured Reviews'}</span>
                </h2>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
                  {isFa
                    ? 'مرورهای روزانه، هفتگی و ماهانه خود را ثبت کنید و تاریخچه را در یک جا مرور نمایید.'
                    : 'Capture daily, weekly, and monthly reflections and export printable reports.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isFa ? 'چاپ / PDF' : 'Print / PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={openInsights}
                  className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  {isFa ? 'گزارش‌های تحلیلی' : 'Open Analytics'}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1 w-fit">
              {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setReviewPeriod(p)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    reviewPeriod === p
                      ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs'
                      : 'text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {p === 'daily'
                    ? isFa ? 'روزانه' : 'Daily'
                    : p === 'weekly'
                      ? isFa ? 'هفتگی' : 'Weekly'
                      : isFa ? 'ماهانه' : 'Monthly'}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!reviewWins.trim() && !reviewBlockers.trim()) return;
                saveReflection({
                  period: reviewPeriod,
                  date: today,
                  wins: reviewWins.trim(),
                  blockers: reviewBlockers.trim(),
                  notes: '',
                  mood: reviewEnergy >= 4 ? 'Energized' : reviewEnergy === 3 ? 'Steady' : 'Reflective',
                  energyLevel: reviewEnergy,
                });
                setReviewWins('');
                setReviewBlockers('');
              }}
              className="grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'دستاوردها و نکات مثبت' : 'Key wins & highlights'}
                </label>
                <textarea
                  rows={3}
                  value={reviewWins}
                  onChange={(e) => setReviewWins(e.target.value)}
                  placeholder={isFa ? 'چه کارهایی خوب پیش رفت؟' : 'What went well in this period?'}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'موانع و اصلاحات بعدی' : 'Blockers & adjustments'}
                </label>
                <textarea
                  rows={3}
                  value={reviewBlockers}
                  onChange={(e) => setReviewBlockers(e.target.value)}
                  placeholder={isFa ? 'چه چیزی تمرکز را مختل کرد؟' : 'What slowed momentum or needs adjusting?'}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
                />
              </div>
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
                  <span>{isFa ? 'سطح انرژی:' : 'Energy:'}</span>
                  {[1, 2, 3, 4, 5].map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setReviewEnergy(lv)}
                      className={`h-7 w-7 rounded-lg font-mono-num text-xs font-semibold ${
                        reviewEnergy === lv
                          ? 'bg-[var(--dl-primary)] text-white'
                          : 'border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                      }`}
                    >
                      {formatDigits(lv, digits)}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--dl-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--dl-primary-hover)] min-h-[40px]"
                >
                  {isFa ? 'ذخیره مرور' : 'Save Review'}
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'تاریخچه مرورهای ثبت‌شده' : 'Saved Reflections'}
            </h3>
            {activeReviews.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
                {isFa ? 'هنوز مروری ثبت نشده است.' : 'No reflections saved yet. Capture your first check-in above.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeReviews.map((ref) => (
                  <div
                    key={ref.id}
                    className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 flex items-start justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => openDetail({ kind: 'reflection', id: ref.id })}
                      className="text-start flex-1 min-w-0 hover:text-[var(--dl-primary-text)]"
                    >
                      <div className="flex items-center gap-2 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                        <span className="rounded bg-[var(--dl-primary-soft)] px-1.5 py-0.5 font-semibold text-[var(--dl-primary-soft-ink)] uppercase">
                          {ref.period}
                        </span>
                        <span>{formatDateLabel(ref.date, calSys, digits, false, lang)}</span>
                        <span>· {formatDigits(ref.energyLevel, digits)}/5</span>
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-[var(--dl-ink)] line-clamp-2">
                        {ref.wins || ref.blockers || ref.mood}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReflection(ref.id)}
                      aria-label="Delete review"
                      className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 6: PROJECTS (LIST | KANBAN | TIMELINE + MILESTONES & ARCHIVE) */}
      {activeSection === 'projects' && (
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
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setExpandedProjId(isExpanded ? null : proj.id)}
                          aria-label={isExpanded ? 'Collapse milestones' : 'Expand milestones'}
                          className="p-1 rounded text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] shrink-0"
                        >
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openDetail({ kind: 'project', id: proj.id })}
                          className="text-start flex items-center gap-2 min-w-0 flex-1 hover:text-[var(--dl-primary-text)]"
                        >
                          <FolderKanban className="w-4 h-4 shrink-0" style={{ color: proj.color }} />
                          <h3 className="text-sm font-bold text-[var(--dl-ink)] truncate">{proj.title}</h3>
                        </button>
                      </div>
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
                        <button
                          type="button"
                          onClick={() => openDetail({ kind: 'project', id: proj.id })}
                          className="text-xs font-bold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)] text-start block w-full truncate"
                        >
                          {proj.title}
                        </button>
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
                        <button
                          type="button"
                          onClick={() => openDetail({ kind: 'project', id: proj.id })}
                          className="font-bold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)] text-start"
                        >
                          {proj.title}
                        </button>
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
      {activeSection === 'goals' && (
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
      {activeSection === 'deadlines' && (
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
                        onClick={() => openDetail({ kind: d.kind, id: d.id })}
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
      {activeSection === 'seasons' && (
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
                            <button
                              type="button"
                              onClick={() => openDetail({ kind: 'seasonGoal', id: g.id })}
                              className="text-xs font-semibold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)] text-start"
                            >
                              {g.title}
                            </button>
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
      {activeSection === 'coach' && (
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
      {activeSection === 'templates' && (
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
      {activeSection === 'wontdo' && (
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
