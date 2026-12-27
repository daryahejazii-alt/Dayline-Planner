import type {
  AppLanguage,
  CalendarSystem,
  ClassSchedule,
  Plan,
  Priority,
  Subtask,
  Task,
} from '../schema/dayline';
import {
  GREGORIAN_MONTHS_EN,
  GREGORIAN_MONTHS_EN_FULL,
  GREGORIAN_MONTHS_FA,
  SOLAR_HIJRI_MONTHS,
  SOLAR_HIJRI_MONTHS_EN,
  addDaysIso,
  diffDaysIso,
  formatDateLabel,
  formatDigits,
  getGregorianMonthLength,
  getSolarHijriMonthLength,
  getWeekStartIso,
  getWeekday,
  isoToSolarHijri,
  parseIsoDate,
  solarHijriToIso,
  toIsoDate,
} from './calendar';
import { PRIORITY_SORT_WEIGHT, computeDailyWorkload, isTaskOverdue } from './planner';

export type PlanEffectiveStatus = 'active' | 'paused' | 'archived' | 'completed';
export type PlanItemLifecycleStatus = 'completed' | 'overdue' | 'active' | 'upcoming' | 'paused';

export interface WeightedProgressResult {
  percent: number;
  hasWork: boolean;
  milestonesCount: number;
  activeMilestonesCount: number;
  stepsCount: number;
  activeStepsCount: number;
  tasksDone: number;
  tasksTotal: number;
  tasksOverdue: number;
  estimatedMinutes: number;
  remainingMinutes: number;
}

export interface WeeklyStepNode {
  plan: Plan;
  tasks: Task[];
  progress: number; // 0..1
  percent: number;
  hasWork: boolean;
  tasksDone: number;
  tasksTotal: number;
  tasksOverdue: number;
  estimatedMinutes: number;
}

export interface MilestoneNode {
  plan: Plan;
  weeklySteps: WeeklyStepNode[];
  directTasks: Task[];
  progress: number; // 0..1
  percent: number;
  hasWork: boolean;
  tasksDone: number;
  tasksTotal: number;
  tasksOverdue: number;
  estimatedMinutes: number;
}

export interface GoalHierarchy {
  goal: Plan;
  effectiveStatus: PlanEffectiveStatus;
  milestones: MilestoneNode[];
  directWeeklySteps: WeeklyStepNode[];
  directTasks: Task[];
  rollup: WeightedProgressResult;
}

export interface MasterPlanDraftTask {
  tempId: string;
  existingTaskId?: string;
  title: string;
  description?: string;
  scheduledDate: string | null;
  dueDate: string | null;
  estimatedMinutes: number;
  priority: Priority;
  accepted: boolean;
}

export interface MasterPlanDraftStep {
  tempId: string;
  existingPlanId?: string;
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  dueDate: string | null;
  accepted: boolean;
  tasks: MasterPlanDraftTask[];
}

export interface MasterPlanDraftMilestone {
  tempId: string;
  existingPlanId?: string;
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  dueDate: string | null;
  accepted: boolean;
  steps: MasterPlanDraftStep[];
  directTasks: MasterPlanDraftTask[];
}

export interface MasterPlanDraftGoal {
  existingGoalId?: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  deadline: string | null;
  scheduleAutomatically: boolean;
  method: 'ai' | 'manual';
  milestones: MasterPlanDraftMilestone[];
  directSteps: MasterPlanDraftStep[];
  directTasks: MasterPlanDraftTask[];
}

export function getPlanEffectiveStatus(plan: Plan): PlanEffectiveStatus {
  if (plan.archivedAt || plan.status === 'archived') return 'archived';
  if (plan.status === 'paused') return 'paused';
  if (plan.status === 'completed') return 'completed';
  return 'active';
}

export function sortPlansOrdered(plans: Plan[]): Plan[] {
  return [...plans].sort((a, b) => {
    const ao = typeof a.sortOrder === 'number' ? a.sortOrder : 1000;
    const bo = typeof b.sortOrder === 'number' ? b.sortOrder : 1000;
    if (ao !== bo) return ao - bo;
    const dateCmp = a.startDate.localeCompare(b.startDate);
    if (dateCmp !== 0) return dateCmp;
    return a.title.localeCompare(b.title);
  });
}

export function getYearBoundsIso(year: number, calendarSystem: CalendarSystem): { start: string; end: string } {
  if (calendarSystem === 'solar_hijri') {
    const lastDay = getSolarHijriMonthLength(year, 12);
    return {
      start: solarHijriToIso(year, 1, 1),
      end: solarHijriToIso(year, 12, lastDay),
    };
  }
  return {
    start: `${String(year).padStart(4, '0')}-01-01`,
    end: `${String(year).padStart(4, '0')}-12-31`,
  };
}

export function getPlanYearNumber(isoDate: string, calendarSystem: CalendarSystem): number {
  if (calendarSystem === 'solar_hijri') {
    return isoToSolarHijri(isoDate).jy;
  }
  return parseIsoDate(isoDate).gy || 2026;
}

export function planOverlapsRange(startA: string, endA: string, startB: string, endB: string): boolean {
  const safeEndA = endA >= startA ? endA : startA;
  const safeEndB = endB >= startB ? endB : startB;
  return startA <= safeEndB && safeEndA >= startB;
}

export function filterGoalRootsByYear(
  plans: Plan[],
  year: number | 'all',
  calendarSystem: CalendarSystem,
  opts?: { includeArchived?: boolean; includePaused?: boolean }
): Plan[] {
  const nonDeleted = plans.filter((p) => !p.deletedAt);
  const idSet = new Set(nonDeleted.map((p) => p.id));
  const roots = nonDeleted.filter((p) => p.level === 'yearly' || !p.parentId || !idSet.has(p.parentId));
  const statusFiltered = roots.filter((g) => {
    const st = getPlanEffectiveStatus(g);
    if (!opts?.includeArchived && st === 'archived') return false;
    if (opts?.includePaused === false && st === 'paused') return false;
    return true;
  });

  if (year === 'all') return sortPlansOrdered(statusFiltered);

  const bounds = getYearBoundsIso(year, calendarSystem);
  const matching = statusFiltered.filter((g) => planOverlapsRange(g.startDate, g.endDate, bounds.start, bounds.end));
  return sortPlansOrdered(matching);
}

export function getPlanBreadcrumb(planId: string, plans: Plan[]): Plan[] {
  const byId = new Map(plans.filter((p) => !p.deletedAt).map((p) => [p.id, p]));
  const chain: Plan[] = [];
  const visited = new Set<string>();
  let cur = byId.get(planId);
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return chain;
}

export function formatPlanBreadcrumbLabel(planId: string | null | undefined, plans: Plan[]): string {
  if (!planId) return '';
  const chain = getPlanBreadcrumb(planId, plans);
  return chain.map((p) => p.title).join(' → ');
}

function summarizeTasksForBranch(
  tasks: Task[],
  subtasks: Subtask[],
  todayIsoStr: string
): {
  done: number;
  total: number;
  overdue: number;
  estimatedMinutes: number;
  remainingMinutes: number;
  ratio: number;
  hasWork: boolean;
} {
  const active = tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== 'wont_do');
  const done = active.filter((t) => t.status === 'done').length;
  const total = active.length;
  const overdue = active.filter((t) => isTaskOverdue(t, todayIsoStr)).length;
  let estimatedMinutes = 0;
  let remainingMinutes = 0;

  for (const t of active) {
    const subs = subtasks.filter((s) => s.taskId === t.id && !s.deletedAt);
    const subEst = subs.reduce((acc, s) => acc + (s.estimatedMinutes || 0), 0);
    const est = Math.max(t.estimatedMinutes || 0, subEst);
    estimatedMinutes += est;
    if (t.status === 'pending') {
      const subRem =
        subs.length > 0 ? subs.filter((s) => !s.done).reduce((a, s) => a + (s.estimatedMinutes || 0), 0) : est;
      remainingMinutes += Math.max(0, subRem - (t.actualMinutes || 0));
    }
  }

  return {
    done,
    total,
    overdue,
    estimatedMinutes,
    remainingMinutes,
    ratio: total > 0 ? done / total : 0,
    hasWork: total > 0,
  };
}

function buildWeeklyStepNode(
  stepPlan: Plan,
  activeTasks: Task[],
  subtasks: Subtask[],
  todayIsoStr: string
): WeeklyStepNode {
  const tasks = activeTasks
    .filter((t) => t.planId === stepPlan.id)
    .sort((a, b) => {
      const da = a.scheduledDate || '9999-12-31';
      const db = b.scheduledDate || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      return a.sortOrder - b.sortOrder;
    });
  const stats = summarizeTasksForBranch(tasks, subtasks, todayIsoStr);
  return {
    plan: stepPlan,
    tasks,
    progress: stats.ratio,
    percent: Math.round(stats.ratio * 100),
    hasWork: stats.hasWork,
    tasksDone: stats.done,
    tasksTotal: stats.total,
    tasksOverdue: stats.overdue,
    estimatedMinutes: stats.estimatedMinutes,
  };
}

function buildMilestoneNode(
  msPlan: Plan,
  activePlans: Plan[],
  activeTasks: Task[],
  subtasks: Subtask[],
  todayIsoStr: string
): MilestoneNode {
  const stepPlans = sortPlansOrdered(activePlans.filter((p) => p.parentId === msPlan.id));
  const weeklySteps = stepPlans.map((sp) => buildWeeklyStepNode(sp, activeTasks, subtasks, todayIsoStr));
  const directTasks = activeTasks
    .filter((t) => t.planId === msPlan.id)
    .sort((a, b) => (a.scheduledDate || '9999-12-31').localeCompare(b.scheduledDate || '9999-12-31'));

  const directStats = summarizeTasksForBranch(directTasks, subtasks, todayIsoStr);

  // Consistent weighting: each started non-empty child branch (step or direct task group) contributes equally
  const branchRatios: number[] = [];
  for (const st of weeklySteps) {
    if (st.hasWork) branchRatios.push(st.progress);
  }
  if (directStats.hasWork) {
    branchRatios.push(directStats.ratio);
  }

  const progress =
    branchRatios.length > 0 ? branchRatios.reduce((acc, r) => acc + r, 0) / branchRatios.length : 0;

  const tasksDone = directStats.done + weeklySteps.reduce((acc, s) => acc + s.tasksDone, 0);
  const tasksTotal = directStats.total + weeklySteps.reduce((acc, s) => acc + s.tasksTotal, 0);
  const tasksOverdue = directStats.overdue + weeklySteps.reduce((acc, s) => acc + s.tasksOverdue, 0);
  const estimatedMinutes =
    directStats.estimatedMinutes + weeklySteps.reduce((acc, s) => acc + s.estimatedMinutes, 0);

  return {
    plan: msPlan,
    weeklySteps,
    directTasks,
    progress,
    percent: Math.round(progress * 100),
    hasWork: branchRatios.length > 0,
    tasksDone,
    tasksTotal,
    tasksOverdue,
    estimatedMinutes,
  };
}

export function buildGoalHierarchy(
  goal: Plan,
  plans: Plan[],
  tasks: Task[],
  subtasks: Subtask[],
  todayIsoStr: string
): GoalHierarchy {
  const activePlans = plans.filter((p) => !p.deletedAt && getPlanEffectiveStatus(p) !== 'archived');
  const activeTasks = tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== 'wont_do');

  const directChildren = sortPlansOrdered(activePlans.filter((p) => p.parentId === goal.id));
  const milestonePlans = directChildren.filter((p) => p.level === 'monthly');
  const directStepPlans = directChildren.filter((p) => p.level === 'weekly');

  const milestones = milestonePlans.map((mp) =>
    buildMilestoneNode(mp, activePlans, activeTasks, subtasks, todayIsoStr)
  );
  const directWeeklySteps = directStepPlans.map((sp) =>
    buildWeeklyStepNode(sp, activeTasks, subtasks, todayIsoStr)
  );
  const directTasks = activeTasks
    .filter((t) => t.planId === goal.id)
    .sort((a, b) => (a.scheduledDate || '9999-12-31').localeCompare(b.scheduledDate || '9999-12-31'));

  const directStats = summarizeTasksForBranch(directTasks, subtasks, todayIsoStr);

  // Exclude empty/unstarted branches so unstarted milestones never distort progress
  const activeBranchRatios: number[] = [];
  for (const ms of milestones) {
    if (ms.hasWork) activeBranchRatios.push(ms.progress);
  }
  for (const st of directWeeklySteps) {
    if (st.hasWork) activeBranchRatios.push(st.progress);
  }
  if (directStats.hasWork) {
    activeBranchRatios.push(directStats.ratio);
  }

  const ratio =
    activeBranchRatios.length > 0
      ? activeBranchRatios.reduce((acc, r) => acc + r, 0) / activeBranchRatios.length
      : 0;

  const tasksDone =
    directStats.done +
    directWeeklySteps.reduce((acc, s) => acc + s.tasksDone, 0) +
    milestones.reduce((acc, m) => acc + m.tasksDone, 0);
  const tasksTotal =
    directStats.total +
    directWeeklySteps.reduce((acc, s) => acc + s.tasksTotal, 0) +
    milestones.reduce((acc, m) => acc + m.tasksTotal, 0);
  const tasksOverdue =
    directStats.overdue +
    directWeeklySteps.reduce((acc, s) => acc + s.tasksOverdue, 0) +
    milestones.reduce((acc, m) => acc + m.tasksOverdue, 0);
  const estimatedMinutes =
    directStats.estimatedMinutes +
    directWeeklySteps.reduce((acc, s) => acc + s.estimatedMinutes, 0) +
    milestones.reduce((acc, m) => acc + m.estimatedMinutes, 0);

  const stepsCount =
    directWeeklySteps.length + milestones.reduce((acc, m) => acc + m.weeklySteps.length, 0);
  const activeStepsCount =
    directWeeklySteps.filter((s) => s.hasWork).length +
    milestones.reduce((acc, m) => acc + m.weeklySteps.filter((s) => s.hasWork).length, 0);

  const remainingMinutes = activeTasks
    .filter((t) => {
      if (t.status !== 'pending' || !t.planId) return false;
      const scopeIds = collectGoalScopedPlanIds(goal.id, activePlans);
      return scopeIds.has(t.planId);
    })
    .reduce((acc, t) => acc + Math.max(0, (t.estimatedMinutes || 0) - (t.actualMinutes || 0)), 0);

  const rollup: WeightedProgressResult = {
    percent: Math.round(ratio * 100),
    hasWork: activeBranchRatios.length > 0,
    milestonesCount: milestones.length,
    activeMilestonesCount: milestones.filter((m) => m.hasWork).length,
    stepsCount,
    activeStepsCount,
    tasksDone,
    tasksTotal,
    tasksOverdue,
    estimatedMinutes,
    remainingMinutes,
  };

  return {
    goal,
    effectiveStatus: getPlanEffectiveStatus(goal),
    milestones,
    directWeeklySteps,
    directTasks,
    rollup,
  };
}

export function computeWeightedMasterPlanProgress(
  plan: Plan,
  plans: Plan[],
  tasks: Task[],
  subtasks: Subtask[],
  todayIsoStr: string
): WeightedProgressResult {
  if (plan.level === 'yearly') {
    return buildGoalHierarchy(plan, plans, tasks, subtasks, todayIsoStr).rollup;
  }
  const activePlans = plans.filter((p) => !p.deletedAt && getPlanEffectiveStatus(p) !== 'archived');
  const activeTasks = tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== 'wont_do');

  if (plan.level === 'monthly') {
    const ms = buildMilestoneNode(plan, activePlans, activeTasks, subtasks, todayIsoStr);
    const remainingMinutes = activeTasks
      .filter((t) => {
        if (t.status !== 'pending' || !t.planId) return false;
        const scope = new Set([plan.id, ...ms.weeklySteps.map((s) => s.plan.id)]);
        return scope.has(t.planId);
      })
      .reduce((acc, t) => acc + Math.max(0, (t.estimatedMinutes || 0) - (t.actualMinutes || 0)), 0);
    return {
      percent: ms.percent,
      hasWork: ms.hasWork,
      milestonesCount: 1,
      activeMilestonesCount: ms.hasWork ? 1 : 0,
      stepsCount: ms.weeklySteps.length,
      activeStepsCount: ms.weeklySteps.filter((s) => s.hasWork).length,
      tasksDone: ms.tasksDone,
      tasksTotal: ms.tasksTotal,
      tasksOverdue: ms.tasksOverdue,
      estimatedMinutes: ms.estimatedMinutes,
      remainingMinutes,
    };
  }

  const sNode = buildWeeklyStepNode(plan, activeTasks, subtasks, todayIsoStr);
  const stats = summarizeTasksForBranch(sNode.tasks, subtasks, todayIsoStr);
  return {
    percent: sNode.percent,
    hasWork: sNode.hasWork,
    milestonesCount: 0,
    activeMilestonesCount: 0,
    stepsCount: 1,
    activeStepsCount: sNode.hasWork ? 1 : 0,
    tasksDone: sNode.tasksDone,
    tasksTotal: sNode.tasksTotal,
    tasksOverdue: sNode.tasksOverdue,
    estimatedMinutes: stats.estimatedMinutes,
    remainingMinutes: stats.remainingMinutes,
  };
}

export function computeAnnualSummary(
  hierarchies: GoalHierarchy[]
): { activeCount: number; pausedCount: number; overallPercent: number; totalTasks: number; doneTasks: number } {
  const nonArchived = hierarchies.filter((h) => h.effectiveStatus !== 'archived');
  const active = nonArchived.filter((h) => h.effectiveStatus === 'active' || h.effectiveStatus === 'completed');
  const pausedCount = nonArchived.filter((h) => h.effectiveStatus === 'paused').length;
  const startedGoals = active.filter((h) => h.rollup.hasWork);
  const overallPercent =
    startedGoals.length > 0
      ? Math.round(startedGoals.reduce((acc, g) => acc + g.rollup.percent, 0) / startedGoals.length)
      : 0;
  const totalTasks = active.reduce((acc, g) => acc + g.rollup.tasksTotal, 0);
  const doneTasks = active.reduce((acc, g) => acc + g.rollup.tasksDone, 0);

  return {
    activeCount: active.length,
    pausedCount,
    overallPercent,
    totalTasks,
    doneTasks,
  };
}

export function formatTimeframeBadge(
  startIso: string,
  endIso: string,
  calendarSystem: CalendarSystem,
  lang: AppLanguage,
  digitStyle: 'persian' | 'latin' = 'latin'
): string {
  if (!startIso || !endIso) return '';
  if (calendarSystem === 'solar_hijri') {
    const a = isoToSolarHijri(startIso);
    const b = isoToSolarHijri(endIso);
    const names = lang === 'fa' ? SOLAR_HIJRI_MONTHS : SOLAR_HIJRI_MONTHS_EN;
    if (a.jy === b.jy && a.jm === b.jm) {
      return formatDigits(`${names[a.jm - 1]} ${a.jd}–${b.jd}`, digitStyle);
    }
    return formatDigits(
      a.jy === b.jy
        ? `${names[a.jm - 1]}–${names[b.jm - 1]}`
        : `${names[a.jm - 1]} ${a.jy}–${names[b.jm - 1]} ${b.jy}`,
      digitStyle
    );
  }
  const a = parseIsoDate(startIso);
  const b = parseIsoDate(endIso);
  const names = lang === 'fa' ? GREGORIAN_MONTHS_FA : GREGORIAN_MONTHS_EN;
  if (a.gy === b.gy && a.gm === b.gm) {
    return formatDigits(`${names[a.gm - 1]} ${a.gd}–${b.gd}`, digitStyle);
  }
  if (a.gy === b.gy) {
    return formatDigits(`${names[a.gm - 1]}–${names[b.gm - 1]}`, digitStyle);
  }
  return formatDigits(`${names[a.gm - 1]} '${String(a.gy).slice(2)}–${names[b.gm - 1]} '${String(b.gy).slice(2)}`, digitStyle);
}

// ---------- Automatic Scheduling Engine ----------

export interface ScheduleContextInput {
  existingTasks: Task[];
  classes: ClassSchedule[];
  dailyCapacityMinutes: number;
  dailyCapacityTasks: number;
  restDays?: number[];
}

function clampDateIso(dateIso: string, minIso: string, maxIso: string): string {
  if (dateIso < minIso) return minIso;
  if (dateIso > maxIso) return maxIso;
  return dateIso;
}

function hasClassSessionOnDate(dateIso: string, classes: ClassSchedule[]): boolean {
  const wd = getWeekday(dateIso);
  return classes.some(
    (cls) =>
      !cls.deletedAt &&
      cls.startDate <= dateIso &&
      cls.endDate >= dateIso &&
      cls.sessions.some((s) => s.dayOfWeek === wd)
  );
}

function pickBestExecutionDate(
  windowStart: string,
  windowEnd: string,
  preferredOffsetRatio: number,
  estimatedMinutes: number,
  extraLoadByDate: Map<string, { count: number; minutes: number }>,
  ctx: ScheduleContextInput
): string {
  const safeStart = windowStart <= windowEnd ? windowStart : windowEnd;
  const safeEnd = windowEnd >= safeStart ? windowEnd : safeStart;
  const totalDays = Math.max(1, diffDaysIso(safeStart, safeEnd) + 1);
  const targetOffset = Math.min(totalDays - 1, Math.max(0, Math.round(preferredOffsetRatio * (totalDays - 1))));
  const idealDate = addDaysIso(safeStart, targetOffset);
  const restSet = new Set(ctx.restDays ?? []);

  let bestDate = idealDate;
  let bestScore = Number.POSITIVE_INFINITY;

  const step = Math.max(1, Math.floor(totalDays / 45));
  const candidates = new Set<string>([idealDate, safeStart, safeEnd]);
  for (let d = 0; d < totalDays; d += step) {
    candidates.add(addDaysIso(safeStart, d));
  }
  for (let delta = -4; delta <= 4; delta++) {
    const near = addDaysIso(idealDate, delta);
    if (near >= safeStart && near <= safeEnd) candidates.add(near);
  }

  for (const cand of candidates) {
    const workload = computeDailyWorkload(
      ctx.existingTasks,
      cand,
      ctx.dailyCapacityMinutes,
      ctx.dailyCapacityTasks
    );
    const added = extraLoadByDate.get(cand) ?? { count: 0, minutes: 0 };
    const totalCount = workload.taskCount + added.count;
    const totalMinutes = workload.totalMinutes + added.minutes;

    const capacityPenalty =
      totalCount >= ctx.dailyCapacityTasks || totalMinutes + estimatedMinutes > ctx.dailyCapacityMinutes
        ? 500
        : 0;
    const restPenalty = restSet.has(getWeekday(cand)) ? 250 : 0;
    const classPenalty = hasClassSessionOnDate(cand, ctx.classes) ? 25 : 0;
    const stackingPenalty = added.count * 80 + totalCount * 20 + totalMinutes * 0.1;
    const distancePenalty = Math.abs(diffDaysIso(idealDate, cand)) * 4;

    const score = capacityPenalty + restPenalty + classPenalty + stackingPenalty + distancePenalty;
    if (score < bestScore) {
      bestScore = score;
      bestDate = cand;
    }
  }

  const prevAdded = extraLoadByDate.get(bestDate) ?? { count: 0, minutes: 0 };
  extraLoadByDate.set(bestDate, {
    count: prevAdded.count + 1,
    minutes: prevAdded.minutes + (estimatedMinutes || 30),
  });

  return bestDate;
}

function distributeTasksInWindow(
  tasks: MasterPlanDraftTask[],
  winStart: string,
  winEnd: string,
  extraLoadByDate: Map<string, { count: number; minutes: number }>,
  ctx: ScheduleContextInput
): MasterPlanDraftTask[] {
  const acceptedCount = tasks.filter((t) => t.accepted).length;
  let acceptedIndex = 0;

  return tasks.map((t) => {
    if (!t.accepted) return { ...t };
    const ratio = acceptedCount <= 1 ? 0.25 : acceptedIndex / Math.max(1, acceptedCount - 1);
    acceptedIndex += 1;
    const scheduledDate = pickBestExecutionDate(
      winStart,
      winEnd,
      ratio,
      t.estimatedMinutes || 30,
      extraLoadByDate,
      ctx
    );
    const dueDate = winEnd >= scheduledDate ? winEnd : scheduledDate;
    return {
      ...t,
      scheduledDate,
      dueDate: t.dueDate && t.dueDate >= winStart && t.dueDate <= winEnd ? t.dueDate : dueDate,
    };
  });
}

export function proposeAutomaticSchedule(
  draft: MasterPlanDraftGoal,
  ctx: ScheduleContextInput
): MasterPlanDraftGoal {
  const gStart = draft.startDate;
  const gEnd = draft.endDate >= gStart ? draft.endDate : gStart;
  const totalGoalDays = Math.max(1, diffDaysIso(gStart, gEnd) + 1);
  const extraLoadByDate = new Map<string, { count: number; minutes: number }>();

  const acceptedMilestones = draft.milestones.filter((m) => m.accepted);
  const weights = acceptedMilestones.map((m) => {
    const activeSteps = m.steps.filter((s) => s.accepted);
    const taskCount =
      m.directTasks.filter((t) => t.accepted).length +
      activeSteps.reduce((acc, s) => acc + Math.max(1, s.tasks.filter((t) => t.accepted).length), 0);
    return Math.max(1, activeSteps.length * 2 + taskCount);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  let dayCursor = 0;
  let msCursorIdx = 0;

  const milestones = draft.milestones.map((ms) => {
    if (!ms.accepted) return { ...ms };
    const w = weights[msCursorIdx] ?? 1;
    const isLast = msCursorIdx === acceptedMilestones.length - 1;
    const remainingSlots = Math.max(0, acceptedMilestones.length - 1 - msCursorIdx);
    const rawSpan = isLast
      ? totalGoalDays - dayCursor
      : Math.max(1, Math.round((w / totalWeight) * totalGoalDays));
    const maxAllowedSpan = Math.max(1, totalGoalDays - dayCursor - remainingSlots);
    const spanDays = Math.min(rawSpan, maxAllowedSpan);

    const msStart = clampDateIso(addDaysIso(gStart, dayCursor), gStart, gEnd);
    const msEnd = isLast
      ? gEnd
      : clampDateIso(addDaysIso(msStart, Math.max(0, spanDays - 1)), msStart, gEnd);
    dayCursor = Math.min(totalGoalDays - 1, dayCursor + spanDays);
    msCursorIdx += 1;

    const msTotalDays = Math.max(1, diffDaysIso(msStart, msEnd) + 1);
    const acceptedSteps = ms.steps.filter((s) => s.accepted);
    let stepCursor = 0;
    let stepIdx = 0;

    const steps = ms.steps.map((st) => {
      if (!st.accepted) return { ...st };
      const stIsLast = stepIdx === acceptedSteps.length - 1;
      const stRemaining = Math.max(0, acceptedSteps.length - 1 - stepIdx);
      const stRawSpan = stIsLast
        ? msTotalDays - stepCursor
        : Math.max(1, Math.floor((msTotalDays - stepCursor) / Math.max(1, acceptedSteps.length - stepIdx)));
      const stMaxSpan = Math.max(1, msTotalDays - stepCursor - stRemaining);
      const stSpan = Math.min(stRawSpan, stMaxSpan);

      const stStart = clampDateIso(addDaysIso(msStart, stepCursor), msStart, msEnd);
      const stEnd = stIsLast
        ? msEnd
        : clampDateIso(addDaysIso(stStart, Math.max(0, stSpan - 1)), stStart, msEnd);
      stepCursor = Math.min(msTotalDays - 1, stepCursor + stSpan);
      stepIdx += 1;

      return {
        ...st,
        startDate: stStart,
        endDate: stEnd,
        dueDate: stEnd,
        tasks: distributeTasksInWindow(st.tasks, stStart, stEnd, extraLoadByDate, ctx),
      };
    });

    return {
      ...ms,
      startDate: msStart,
      endDate: msEnd,
      dueDate: msEnd,
      steps,
      directTasks: distributeTasksInWindow(ms.directTasks, msStart, msEnd, extraLoadByDate, ctx),
    };
  });

  const acceptedDirectSteps = draft.directSteps.filter((s) => s.accepted);
  let dsCursor = 0;
  let dsIdx = 0;
  const directSteps = draft.directSteps.map((st) => {
    if (!st.accepted) return { ...st };
    const stIsLast = dsIdx === acceptedDirectSteps.length - 1;
    const stSpan = stIsLast
      ? totalGoalDays - dsCursor
      : Math.max(1, Math.floor((totalGoalDays - dsCursor) / Math.max(1, acceptedDirectSteps.length - dsIdx)));
    const stStart = clampDateIso(addDaysIso(gStart, dsCursor), gStart, gEnd);
    const stEnd = stIsLast ? gEnd : clampDateIso(addDaysIso(stStart, Math.max(0, stSpan - 1)), stStart, gEnd);
    dsCursor = Math.min(totalGoalDays - 1, dsCursor + stSpan);
    dsIdx += 1;
    return {
      ...st,
      startDate: stStart,
      endDate: stEnd,
      dueDate: stEnd,
      tasks: distributeTasksInWindow(st.tasks, stStart, stEnd, extraLoadByDate, ctx),
    };
  });

  const directTasks = distributeTasksInWindow(draft.directTasks, gStart, gEnd, extraLoadByDate, ctx);

  return {
    ...draft,
    milestones,
    directSteps,
    directTasks,
  };
}

// ---------- Parent Date Change Impact & Rescheduling Engine ----------

export interface AffectedChildPlanProposal {
  planId: string;
  title: string;
  level: Plan['level'];
  currentStartDate: string;
  currentEndDate: string;
  currentDeadline: string | null;
  suggestedStartDate: string;
  suggestedEndDate: string;
  suggestedDeadline: string | null;
  selected: boolean;
}

export interface AffectedChildTaskProposal {
  taskId: string;
  title: string;
  currentScheduledDate: string | null;
  currentDeadline: string | null;
  suggestedScheduledDate: string | null;
  suggestedDeadline: string | null;
  selected: boolean;
}

export interface ParentDateChangeAnalysis {
  parentPlan: Plan;
  newStartDate: string;
  newEndDate: string;
  newDeadline: string | null;
  hasImpacts: boolean;
  affectedPlans: AffectedChildPlanProposal[];
  affectedPendingTasks: AffectedChildTaskProposal[];
  preservedDoneTasks: Task[];
}

export function analyzeParentDateChange(
  parentPlan: Plan,
  newStartDate: string,
  newEndDate: string,
  newDeadline: string | null,
  plans: Plan[],
  tasks: Task[]
): ParentDateChangeAnalysis {
  const safeEnd = newEndDate >= newStartDate ? newEndDate : newStartDate;
  const startDelta = diffDaysIso(parentPlan.startDate, newStartDate);

  const activePlans = plans.filter((p) => !p.deletedAt);
  const childPlanList: Plan[] = [];
  const queue = [parentPlan.id];
  const descendantIds = new Set<string>([parentPlan.id]);

  while (queue.length > 0) {
    const curId = queue.shift()!;
    for (const p of activePlans) {
      if (p.parentId === curId && !descendantIds.has(p.id)) {
        descendantIds.add(p.id);
        childPlanList.push(p);
        queue.push(p.id);
      }
    }
  }

  const affectedPlans: AffectedChildPlanProposal[] = [];
  for (const cp of childPlanList) {
    const outOfRange =
      cp.startDate < newStartDate ||
      cp.endDate > safeEnd ||
      (cp.deadline !== null && cp.deadline > safeEnd);
    if (!outOfRange) continue;

    const span = Math.max(0, diffDaysIso(cp.startDate, cp.endDate));
    const shiftedStart = addDaysIso(cp.startDate, startDelta);
    const suggestedStartDate = clampDateIso(shiftedStart, newStartDate, safeEnd);
    const shiftedEnd = addDaysIso(suggestedStartDate, span);
    const suggestedEndDate = clampDateIso(shiftedEnd, suggestedStartDate, safeEnd);
    const suggestedDeadline = cp.deadline
      ? clampDateIso(addDaysIso(cp.deadline, startDelta), suggestedStartDate, safeEnd)
      : null;

    affectedPlans.push({
      planId: cp.id,
      title: cp.title,
      level: cp.level,
      currentStartDate: cp.startDate,
      currentEndDate: cp.endDate,
      currentDeadline: cp.deadline,
      suggestedStartDate,
      suggestedEndDate,
      suggestedDeadline,
      selected: true,
    });
  }

  const affectedPendingTasks: AffectedChildTaskProposal[] = [];
  const preservedDoneTasks: Task[] = [];

  for (const tk of tasks) {
    if (tk.deletedAt || tk.archivedAt || !tk.planId || !descendantIds.has(tk.planId)) continue;
    const dateOutside =
      (tk.scheduledDate !== null && (tk.scheduledDate < newStartDate || tk.scheduledDate > safeEnd)) ||
      (tk.deadline !== null && (tk.deadline < newStartDate || tk.deadline > safeEnd));
    if (!dateOutside) continue;

    if (tk.status === 'done') {
      // NEVER silently reschedule completed tasks
      preservedDoneTasks.push(tk);
      continue;
    }
    if (tk.status === 'wont_do') continue;

    const suggestedScheduledDate = tk.scheduledDate
      ? clampDateIso(addDaysIso(tk.scheduledDate, startDelta), newStartDate, safeEnd)
      : null;
    const suggestedDeadline = tk.deadline
      ? clampDateIso(addDaysIso(tk.deadline, startDelta), newStartDate, safeEnd)
      : null;

    affectedPendingTasks.push({
      taskId: tk.id,
      title: tk.title,
      currentScheduledDate: tk.scheduledDate,
      currentDeadline: tk.deadline,
      suggestedScheduledDate,
      suggestedDeadline,
      selected: true,
    });
  }

  return {
    parentPlan,
    newStartDate,
    newEndDate: safeEnd,
    newDeadline,
    hasImpacts: affectedPlans.length > 0 || affectedPendingTasks.length > 0 || preservedDoneTasks.length > 0,
    affectedPlans,
    affectedPendingTasks,
    preservedDoneTasks,
  };
}

// ---------- Month & Week Navigation Helpers ----------

export interface MonthNavSlot {
  monthIndex: number;
  year: number;
  labelShort: string;
  labelFull: string;
  anchorIso: string;
  startIso: string;
  endIso: string;
  inGoalRange: boolean;
  milestonesCount: number;
  stepsCount: number;
  tasksCount: number;
}

export interface WeekSlotData {
  weekNumber: number;
  startIso: string;
  endIso: string;
  label: string;
  steps: Plan[];
  tasks: Task[];
  doneTasksCount: number;
  totalTasksCount: number;
}

export interface MonthDetailData {
  anchorIso: string;
  startIso: string;
  endIso: string;
  title: string;
  activeMilestones: Plan[];
  weeklySteps: Plan[];
  scheduledTasks: Task[];
  weeks: WeekSlotData[];
}

export function getMonthSlotsForYear(
  year: number,
  calendarSystem: CalendarSystem,
  lang: AppLanguage,
  plans: Plan[],
  tasks: Task[],
  scopeGoalId?: string | null
): MonthNavSlot[] {
  const scopePlanIds = scopeGoalId ? collectGoalScopedPlanIds(scopeGoalId, plans) : null;
  const activePlans = plans.filter(
    (p) => !p.deletedAt && getPlanEffectiveStatus(p) !== 'archived' && (!scopePlanIds || scopePlanIds.has(p.id))
  );
  const scopeGoal = scopeGoalId ? plans.find((p) => p.id === scopeGoalId) : null;
  const activeTasks = tasks.filter(
    (t) =>
      !t.deletedAt &&
      !t.archivedAt &&
      t.status !== 'wont_do' &&
      t.planId &&
      (!scopePlanIds ? activePlans.some((p) => p.id === t.planId) : scopePlanIds.has(t.planId))
  );

  const slots: MonthNavSlot[] = [];
  for (let m = 1; m <= 12; m++) {
    let startIso = '';
    let endIso = '';
    let labelShort = '';
    let labelFull = '';
    if (calendarSystem === 'solar_hijri') {
      const len = getSolarHijriMonthLength(year, m);
      startIso = solarHijriToIso(year, m, 1);
      endIso = solarHijriToIso(year, m, len);
      labelShort = SOLAR_HIJRI_MONTHS[m - 1];
      labelFull = lang === 'fa' ? `${SOLAR_HIJRI_MONTHS[m - 1]} ${year}` : `${SOLAR_HIJRI_MONTHS_EN[m - 1]} ${year}`;
    } else {
      const len = getGregorianMonthLength(year, m);
      startIso = toIsoDate(year, m, 1);
      endIso = toIsoDate(year, m, len);
      labelShort = lang === 'fa' ? GREGORIAN_MONTHS_FA[m - 1] : GREGORIAN_MONTHS_EN[m - 1];
      labelFull = lang === 'fa' ? `${GREGORIAN_MONTHS_FA[m - 1]} ${year}` : `${GREGORIAN_MONTHS_EN_FULL[m - 1]} ${year}`;
    }

    const milestonesCount = activePlans.filter(
      (p) => p.level === 'monthly' && planOverlapsRange(p.startDate, p.endDate, startIso, endIso)
    ).length;
    const stepsCount = activePlans.filter(
      (p) => p.level === 'weekly' && planOverlapsRange(p.startDate, p.endDate, startIso, endIso)
    ).length;
    const tasksCount = activeTasks.filter(
      (t) => t.scheduledDate && t.scheduledDate >= startIso && t.scheduledDate <= endIso
    ).length;

    const inGoalRange = scopeGoal ? planOverlapsRange(scopeGoal.startDate, scopeGoal.endDate, startIso, endIso) : true;

    slots.push({
      monthIndex: m,
      year,
      labelShort,
      labelFull,
      anchorIso: startIso,
      startIso,
      endIso,
      inGoalRange,
      milestonesCount,
      stepsCount,
      tasksCount,
    });
  }
  return slots;
}

export function collectGoalScopedPlanIds(goalId: string, plans: Plan[]): Set<string> {
  const result = new Set<string>([goalId]);
  const active = plans.filter((p) => !p.deletedAt);
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of active) {
      if (p.parentId && result.has(p.parentId) && !result.has(p.id)) {
        result.add(p.id);
        changed = true;
      }
    }
  }
  return result;
}

export function getMonthDetailData(
  anchorIso: string,
  calendarSystem: CalendarSystem,
  firstDayOfWeek: 'saturday' | 'monday',
  lang: AppLanguage,
  digitStyle: 'persian' | 'latin',
  plans: Plan[],
  tasks: Task[],
  scopeGoalId?: string | null
): MonthDetailData {
  let startIso = '';
  let endIso = '';
  let title = '';

  if (calendarSystem === 'solar_hijri') {
    const sh = isoToSolarHijri(anchorIso);
    const len = getSolarHijriMonthLength(sh.jy, sh.jm);
    startIso = solarHijriToIso(sh.jy, sh.jm, 1);
    endIso = solarHijriToIso(sh.jy, sh.jm, len);
    const name = lang === 'fa' ? SOLAR_HIJRI_MONTHS[sh.jm - 1] : SOLAR_HIJRI_MONTHS_EN[sh.jm - 1];
    title = formatDigits(`${name} ${sh.jy}`, digitStyle);
  } else {
    const g = parseIsoDate(anchorIso);
    const len = getGregorianMonthLength(g.gy, g.gm);
    startIso = toIsoDate(g.gy, g.gm, 1);
    endIso = toIsoDate(g.gy, g.gm, len);
    const name = lang === 'fa' ? GREGORIAN_MONTHS_FA[g.gm - 1] : GREGORIAN_MONTHS_EN_FULL[g.gm - 1];
    title = formatDigits(`${name} ${g.gy}`, digitStyle);
  }

  const scopeIds = scopeGoalId ? collectGoalScopedPlanIds(scopeGoalId, plans) : null;
  const activePlans = sortPlansOrdered(
    plans.filter(
      (p) => !p.deletedAt && getPlanEffectiveStatus(p) !== 'archived' && (!scopeIds || scopeIds.has(p.id))
    )
  );
  const validPlanIds = new Set(activePlans.map((p) => p.id));

  const activeMilestones = activePlans.filter(
    (p) => p.level === 'monthly' && planOverlapsRange(p.startDate, p.endDate, startIso, endIso)
  );
  const weeklySteps = activePlans.filter(
    (p) => p.level === 'weekly' && planOverlapsRange(p.startDate, p.endDate, startIso, endIso)
  );
  const scheduledTasks = tasks
    .filter(
      (t) =>
        !t.deletedAt &&
        !t.archivedAt &&
        t.planId &&
        validPlanIds.has(t.planId) &&
        ((t.scheduledDate && t.scheduledDate >= startIso && t.scheduledDate <= endIso) ||
          (t.deadline && t.deadline >= startIso && t.deadline <= endIso))
    )
    .sort((a, b) => (a.scheduledDate || a.deadline || '9999').localeCompare(b.scheduledDate || b.deadline || '9999'));

  const weeks: WeekSlotData[] = [];
  let cursorStart = getWeekStartIso(startIso, firstDayOfWeek);
  let weekNum = 1;
  while (cursorStart <= endIso && weekNum <= 6) {
    const wEnd = addDaysIso(cursorStart, 6);
    const wSteps = weeklySteps.filter((s) => planOverlapsRange(s.startDate, s.endDate, cursorStart, wEnd));
    const wTasks = scheduledTasks.filter(
      (t) => t.scheduledDate && t.scheduledDate >= cursorStart && t.scheduledDate <= wEnd
    );
    const nonWontDo = wTasks.filter((t) => t.status !== 'wont_do');
    const doneTasksCount = nonWontDo.filter((t) => t.status === 'done').length;

    const label = `${formatDateLabel(cursorStart, calendarSystem, digitStyle, false, lang)} – ${formatDateLabel(
      wEnd,
      calendarSystem,
      digitStyle,
      false,
      lang
    )}`;

    weeks.push({
      weekNumber: weekNum,
      startIso: cursorStart,
      endIso: wEnd,
      label,
      steps: wSteps,
      tasks: wTasks,
      doneTasksCount,
      totalTasksCount: nonWontDo.length,
    });
    cursorStart = addDaysIso(cursorStart, 7);
    weekNum += 1;
  }

  return {
    anchorIso: startIso,
    startIso,
    endIso,
    title,
    activeMilestones,
    weeklySteps,
    scheduledTasks,
    weeks,
  };
}

// ---------- List & Timeline Unified View Helpers ----------

export interface FlattenedMasterPlanItem {
  id: string;
  entityKind: 'milestone' | 'step' | 'task';
  title: string;
  goalId: string;
  goalTitle: string;
  milestoneId?: string;
  milestoneTitle?: string;
  stepId?: string;
  stepTitle?: string;
  breadcrumb: string;
  startDate: string | null;
  endDate: string | null;
  scheduledDate: string | null;
  deadline: string | null;
  status: PlanItemLifecycleStatus;
  progressPercent: number;
  priority?: Priority;
  plan?: Plan;
  task?: Task;
}

export function classifyPlanLifecycleStatus(
  plan: Plan,
  progressPercent: number,
  hasWork: boolean,
  todayIsoStr: string
): PlanItemLifecycleStatus {
  if (getPlanEffectiveStatus(plan) === 'paused') return 'paused';
  if ((hasWork && progressPercent >= 100) || plan.status === 'completed') return 'completed';
  if (plan.endDate < todayIsoStr) return 'overdue';
  if (plan.startDate > todayIsoStr) return 'upcoming';
  return 'active';
}

export function classifyTaskLifecycleStatus(task: Task, todayIsoStr: string): PlanItemLifecycleStatus {
  if (task.status === 'done') return 'completed';
  if (isTaskOverdue(task, todayIsoStr)) return 'overdue';
  if (task.scheduledDate && task.scheduledDate > todayIsoStr) return 'upcoming';
  return 'active';
}

export function flattenHierarchiesForList(
  hierarchies: GoalHierarchy[],
  todayIsoStr: string
): FlattenedMasterPlanItem[] {
  const rows: FlattenedMasterPlanItem[] = [];

  for (const h of hierarchies) {
    if (h.effectiveStatus === 'archived') continue;

    for (const ms of h.milestones) {
      rows.push({
        id: `plan:${ms.plan.id}`,
        entityKind: 'milestone',
        title: ms.plan.title,
        goalId: h.goal.id,
        goalTitle: h.goal.title,
        milestoneId: ms.plan.id,
        milestoneTitle: ms.plan.title,
        breadcrumb: h.goal.title,
        startDate: ms.plan.startDate,
        endDate: ms.plan.endDate,
        scheduledDate: null,
        deadline: ms.plan.deadline,
        status: classifyPlanLifecycleStatus(ms.plan, ms.percent, ms.hasWork, todayIsoStr),
        progressPercent: ms.percent,
        plan: ms.plan,
      });

      for (const st of ms.weeklySteps) {
        rows.push({
          id: `plan:${st.plan.id}`,
          entityKind: 'step',
          title: st.plan.title,
          goalId: h.goal.id,
          goalTitle: h.goal.title,
          milestoneId: ms.plan.id,
          milestoneTitle: ms.plan.title,
          stepId: st.plan.id,
          stepTitle: st.plan.title,
          breadcrumb: `${h.goal.title} → ${ms.plan.title}`,
          startDate: st.plan.startDate,
          endDate: st.plan.endDate,
          scheduledDate: null,
          deadline: st.plan.deadline,
          status: classifyPlanLifecycleStatus(st.plan, st.percent, st.hasWork, todayIsoStr),
          progressPercent: st.percent,
          plan: st.plan,
        });

        for (const tk of st.tasks) {
          rows.push({
            id: `task:${tk.id}`,
            entityKind: 'task',
            title: tk.title,
            goalId: h.goal.id,
            goalTitle: h.goal.title,
            milestoneId: ms.plan.id,
            milestoneTitle: ms.plan.title,
            stepId: st.plan.id,
            stepTitle: st.plan.title,
            breadcrumb: `${h.goal.title} → ${ms.plan.title} → ${st.plan.title}`,
            startDate: null,
            endDate: null,
            scheduledDate: tk.scheduledDate,
            deadline: tk.deadline,
            status: classifyTaskLifecycleStatus(tk, todayIsoStr),
            progressPercent: tk.status === 'done' ? 100 : 0,
            priority: tk.priority,
            task: tk,
          });
        }
      }

      for (const tk of ms.directTasks) {
        rows.push({
          id: `task:${tk.id}`,
          entityKind: 'task',
          title: tk.title,
          goalId: h.goal.id,
          goalTitle: h.goal.title,
          milestoneId: ms.plan.id,
          milestoneTitle: ms.plan.title,
          breadcrumb: `${h.goal.title} → ${ms.plan.title}`,
          startDate: null,
          endDate: null,
          scheduledDate: tk.scheduledDate,
          deadline: tk.deadline,
          status: classifyTaskLifecycleStatus(tk, todayIsoStr),
          progressPercent: tk.status === 'done' ? 100 : 0,
          priority: tk.priority,
          task: tk,
        });
      }
    }

    for (const st of h.directWeeklySteps) {
      rows.push({
        id: `plan:${st.plan.id}`,
        entityKind: 'step',
        title: st.plan.title,
        goalId: h.goal.id,
        goalTitle: h.goal.title,
        stepId: st.plan.id,
        stepTitle: st.plan.title,
        breadcrumb: h.goal.title,
        startDate: st.plan.startDate,
        endDate: st.plan.endDate,
        scheduledDate: null,
        deadline: st.plan.deadline,
        status: classifyPlanLifecycleStatus(st.plan, st.percent, st.hasWork, todayIsoStr),
        progressPercent: st.percent,
        plan: st.plan,
      });

      for (const tk of st.tasks) {
        rows.push({
          id: `task:${tk.id}`,
          entityKind: 'task',
          title: tk.title,
          goalId: h.goal.id,
          goalTitle: h.goal.title,
          stepId: st.plan.id,
          stepTitle: st.plan.title,
          breadcrumb: `${h.goal.title} → ${st.plan.title}`,
          startDate: null,
          endDate: null,
          scheduledDate: tk.scheduledDate,
          deadline: tk.deadline,
          status: classifyTaskLifecycleStatus(tk, todayIsoStr),
          progressPercent: tk.status === 'done' ? 100 : 0,
          priority: tk.priority,
          task: tk,
        });
      }
    }

    for (const tk of h.directTasks) {
      rows.push({
        id: `task:${tk.id}`,
        entityKind: 'task',
        title: tk.title,
        goalId: h.goal.id,
        goalTitle: h.goal.title,
        breadcrumb: h.goal.title,
        startDate: null,
        endDate: null,
        scheduledDate: tk.scheduledDate,
        deadline: tk.deadline,
        status: classifyTaskLifecycleStatus(tk, todayIsoStr),
        progressPercent: tk.status === 'done' ? 100 : 0,
        priority: tk.priority,
        task: tk,
      });
    }
  }

  return rows;
}

export interface ListFilterOptions {
  query?: string;
  statusFilter?: 'all' | PlanItemLifecycleStatus;
  kindFilter?: 'all' | 'milestone' | 'step' | 'task';
  dateFilter?: 'all' | 'today' | 'this_week' | 'this_month' | 'overdue' | 'unscheduled';
  goalFilter?: string;
  milestoneFilter?: string;
  sortBy?: 'date' | 'hierarchy' | 'status' | 'priority' | 'title';
  todayIso: string;
  firstDayOfWeek: 'saturday' | 'monday';
}

export function filterAndSortListItems(
  items: FlattenedMasterPlanItem[],
  opts: ListFilterOptions
): FlattenedMasterPlanItem[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  const weekStart = getWeekStartIso(opts.todayIso, opts.firstDayOfWeek);
  const weekEnd = addDaysIso(weekStart, 6);
  const monthPrefix = opts.todayIso.slice(0, 7);

  const filtered = items.filter((item) => {
    if (opts.goalFilter && opts.goalFilter !== 'all' && item.goalId !== opts.goalFilter) return false;
    if (opts.milestoneFilter && opts.milestoneFilter !== 'all' && item.milestoneId !== opts.milestoneFilter) return false;
    if (opts.kindFilter && opts.kindFilter !== 'all' && item.entityKind !== opts.kindFilter) return false;
    if (opts.statusFilter && opts.statusFilter !== 'all' && item.status !== opts.statusFilter) return false;

    if (q) {
      const haystack = `${item.title} ${item.breadcrumb}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (opts.dateFilter && opts.dateFilter !== 'all') {
      const refDate = item.scheduledDate || item.deadline || item.endDate || item.startDate;
      if (opts.dateFilter === 'overdue') {
        if (item.status !== 'overdue') return false;
      } else if (opts.dateFilter === 'unscheduled') {
        if (item.entityKind === 'task' && item.scheduledDate) return false;
        if (item.entityKind !== 'task') return false;
      } else if (opts.dateFilter === 'today') {
        if (item.entityKind === 'task') {
          if (item.scheduledDate !== opts.todayIso && item.deadline !== opts.todayIso) return false;
        } else if (!item.startDate || !item.endDate || !planOverlapsRange(item.startDate, item.endDate, opts.todayIso, opts.todayIso)) {
          return false;
        }
      } else if (opts.dateFilter === 'this_week') {
        if (item.entityKind === 'task') {
          if (!refDate || refDate < weekStart || refDate > weekEnd) return false;
        } else if (!item.startDate || !item.endDate || !planOverlapsRange(item.startDate, item.endDate, weekStart, weekEnd)) {
          return false;
        }
      } else if (opts.dateFilter === 'this_month') {
        if (item.entityKind === 'task') {
          if (!refDate || !refDate.startsWith(monthPrefix)) return false;
        } else {
          const mStart = `${monthPrefix}-01`;
          const mEnd = `${monthPrefix}-31`;
          if (!item.startDate || !item.endDate || !planOverlapsRange(item.startDate, item.endDate, mStart, mEnd)) {
            return false;
          }
        }
      }
    }

    return true;
  });

  const statusOrder: Record<PlanItemLifecycleStatus, number> = {
    overdue: 0,
    active: 1,
    upcoming: 2,
    paused: 3,
    completed: 4,
  };

  if (opts.sortBy === 'hierarchy') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    if (opts.sortBy === 'status') {
      const cmp = statusOrder[a.status] - statusOrder[b.status];
      if (cmp !== 0) return cmp;
    } else if (opts.sortBy === 'priority') {
      const pa = a.priority ? PRIORITY_SORT_WEIGHT[a.priority] ?? 0 : 0;
      const pb = b.priority ? PRIORITY_SORT_WEIGHT[b.priority] ?? 0 : 0;
      if (pb !== pa) return pb - pa;
    } else if (opts.sortBy === 'title') {
      return a.title.localeCompare(b.title);
    }
    const da = a.scheduledDate || a.startDate || a.deadline || '9999-12-31';
    const db = b.scheduledDate || b.startDate || b.deadline || '9999-12-31';
    const cmp = da.localeCompare(db);
    if (cmp !== 0) return cmp;
    return a.title.localeCompare(b.title);
  });
}
