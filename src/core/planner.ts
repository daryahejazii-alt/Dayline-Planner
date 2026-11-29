import type {
  BudgetCategory,
  CurrencyCode,
  DaylineStore,
  MoneyEntry,
  MoneySettings,
  Plan,
  Project,
  Subtask,
  Task,
} from '../schema/dayline';
import { addDaysIso, diffDaysIso, formatDigits } from './calendar';

export interface ProgressStats {
  totalActive: number; // pending + done (excludes wont_do, archived, deleted)
  doneCount: number;
  pendingCount: number;
  wontDoCount: number;
  percent: number;
  isPartiallyCompleted: boolean;
}

export function computeSubtaskProgress(task: Task, subtasks: Subtask[]): { done: number; total: number; isPartial: boolean } {
  const activeSubs = subtasks.filter((s) => s.taskId === task.id && !s.deletedAt);
  const doneSubs = activeSubs.filter((s) => s.done).length;
  return {
    done: doneSubs,
    total: activeSubs.length,
    isPartial: task.status === 'pending' && activeSubs.length > 0 && doneSubs > 0 && doneSubs < activeSubs.length,
  };
}

export function computeTaskGroupProgress(tasks: Task[], subtasks: Subtask[]): ProgressStats {
  const valid = tasks.filter((t) => !t.deletedAt && !t.archivedAt);
  const doneCount = valid.filter((t) => t.status === 'done').length;
  const wontDoCount = valid.filter((t) => t.status === 'wont_do').length;
  const pendingCount = valid.filter((t) => t.status === 'pending').length;
  // Per spec 24.1: wont_do is NEVER counted as success!
  const denominator = doneCount + pendingCount;
  const percent = denominator === 0 ? 0 : Math.round((doneCount / denominator) * 100);
  const isPartiallyCompleted = valid.some((t) => computeSubtaskProgress(t, subtasks).isPartial);

  return {
    totalActive: denominator,
    doneCount,
    pendingCount,
    wontDoCount,
    percent,
    isPartiallyCompleted,
  };
}

export function collectPlanDescendantIds(planId: string, plans: Plan[]): string[] {
  const ids = [planId];
  const children = plans.filter((p) => !p.deletedAt && p.parentId === planId);
  for (const child of children) {
    ids.push(...collectPlanDescendantIds(child.id, plans));
  }
  return ids;
}

export function computePlanRollup(plan: Plan, allPlans: Plan[], allTasks: Task[], allSubtasks: Subtask[]): ProgressStats {
  const planIds = new Set(collectPlanDescendantIds(plan.id, allPlans));
  const linkedTasks = allTasks.filter((t) => !t.deletedAt && !t.archivedAt && t.planId && planIds.has(t.planId));
  return computeTaskGroupProgress(linkedTasks, allSubtasks);
}

export function isTaskOverdue(task: Task, todayIsoStr: string): boolean {
  if (task.deletedAt || task.archivedAt || task.status !== 'pending') return false;
  if (task.scheduledDate && task.scheduledDate < todayIsoStr) return true;
  if (task.deadline && task.deadline < todayIsoStr) return true;
  return false;
}

export type EisenhowerQuadrant = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export function getEisenhowerQuadrant(task: Task, todayIsoStr?: string): EisenhowerQuadrant {
  const important = task.isImportant || task.priority === 'high' || task.priority === 'urgent';
  const deadlineSoon =
    Boolean(todayIsoStr && task.deadline) && diffDaysIso(todayIsoStr!, task.deadline!) <= 2;
  const urgent = task.isUrgent || task.priority === 'urgent' || deadlineSoon;
  if (important && urgent) return 'Q1';
  if (important && !urgent) return 'Q2';
  if (!important && urgent) return 'Q3';
  return 'Q4';
}

export interface DailyWorkload {
  taskCount: number;
  totalMinutes: number;
  capacityTasks: number;
  capacityMinutes: number;
  loadRatio: number; // 0..N
  isOverloaded: boolean;
}

export function computeDailyWorkload(
  tasks: Task[],
  dateIso: string,
  capacityMinutes: number,
  capacityTasks: number
): DailyWorkload {
  const dayTasks = tasks.filter(
    (t) => !t.deletedAt && !t.archivedAt && t.scheduledDate === dateIso && t.status === 'pending'
  );
  const totalMinutes = dayTasks.reduce((acc, t) => acc + (t.estimatedMinutes || 0), 0);
  const minuteRatio = capacityMinutes > 0 ? totalMinutes / capacityMinutes : 0;
  const taskRatio = capacityTasks > 0 ? dayTasks.length / capacityTasks : 0;
  const loadRatio = Math.max(minuteRatio, taskRatio);
  return {
    taskCount: dayTasks.length,
    totalMinutes,
    capacityTasks,
    capacityMinutes,
    loadRatio,
    isOverloaded: totalMinutes > capacityMinutes || dayTasks.length > capacityTasks,
  };
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export interface TimeConflict {
  taskAId: string;
  taskBId: string;
  taskATitle: string;
  taskBTitle: string;
  overlapMinutes: number;
}

export function detectTimeConflicts(tasks: Task[], dateIso: string): TimeConflict[] {
  const timed = tasks
    .filter((t) => !t.deletedAt && !t.archivedAt && t.scheduledDate === dateIso && t.startTime && t.endTime && t.status !== 'wont_do')
    .sort((a, b) => timeToMinutes(a.startTime!) - timeToMinutes(b.startTime!));

  const conflicts: TimeConflict[] = [];
  for (let i = 0; i < timed.length; i++) {
    const a = timed[i];
    const aStart = timeToMinutes(a.startTime!);
    const aEnd = timeToMinutes(a.endTime!);
    if (aEnd <= aStart) continue;
    for (let j = i + 1; j < timed.length; j++) {
      const b = timed[j];
      const bStart = timeToMinutes(b.startTime!);
      const bEnd = timeToMinutes(b.endTime!);
      if (bEnd <= bStart) continue;
      if (bStart < aEnd) {
        conflicts.push({
          taskAId: a.id,
          taskBId: b.id,
          taskATitle: a.title,
          taskBTitle: b.title,
          overlapMinutes: Math.min(aEnd, bEnd) - bStart,
        });
      }
    }
  }
  return conflicts;
}

export interface DeadlineItem {
  id: string;
  kind: 'task' | 'plan' | 'project';
  title: string;
  deadline: string;
  daysRemaining: number;
  isOverdue: boolean;
  status: 'pending' | 'done' | 'wont_do';
}

export function computeDeadlinesDashboard(
  tasks: Task[],
  plans: Plan[],
  projects: Project[],
  todayIsoStr: string
): DeadlineItem[] {
  const items: DeadlineItem[] = [];
  for (const t of tasks) {
    if (!t.deletedAt && !t.archivedAt && t.deadline && t.status === 'pending') {
      const days = diffDaysIso(todayIsoStr, t.deadline);
      items.push({
        id: t.id,
        kind: 'task',
        title: t.title,
        deadline: t.deadline,
        daysRemaining: days,
        isOverdue: days < 0,
        status: t.status,
      });
    }
  }
  for (const p of plans) {
    if (!p.deletedAt && p.deadline) {
      const days = diffDaysIso(todayIsoStr, p.deadline);
      items.push({
        id: p.id,
        kind: 'plan',
        title: p.title,
        deadline: p.deadline,
        daysRemaining: days,
        isOverdue: days < 0,
        status: 'pending',
      });
    }
  }
  for (const pr of projects) {
    if (!pr.deletedAt && pr.status === 'active' && pr.deadline) {
      const days = diffDaysIso(todayIsoStr, pr.deadline);
      items.push({
        id: pr.id,
        kind: 'project',
        title: pr.title,
        deadline: pr.deadline,
        daysRemaining: days,
        isOverdue: days < 0,
        status: 'pending',
      });
    }
  }
  return items.sort((a, b) => a.deadline.localeCompare(b.deadline));
}

export interface CoachInsight {
  id: string;
  severity: 'info' | 'warning' | 'positive';
  title: string;
  message: string;
  actionLabel?: string;
  actionTarget?: 'today' | 'workspace' | 'plan' | 'insights';
}

export function generateCoachInsights(
  store: DaylineStore,
  todayIsoStr: string,
  lang: 'en' | 'fa' = 'en'
): CoachInsight[] {
  const insights: CoachInsight[] = [];
  const activeTasks = store.tasks.filter((t) => !t.deletedAt && !t.archivedAt);
  const todayPending = activeTasks.filter((t) => t.scheduledDate === todayIsoStr && t.status === 'pending');
  const mainThreeCount = activeTasks.filter((t) => t.scheduledDate === todayIsoStr && t.isMainThree).length;
  const overdueTasks = activeTasks.filter((t) => isTaskOverdue(t, todayIsoStr));
  const workload = computeDailyWorkload(
    store.tasks,
    todayIsoStr,
    store.preferences.dailyCapacityMinutes,
    store.preferences.dailyCapacityTasks
  );
  const conflicts = detectTimeConflicts(store.tasks, todayIsoStr);
  const isFa = lang === 'fa';

  if (mainThreeCount === 0 && todayPending.length > 0) {
    insights.push({
      id: 'coach-main-three',
      severity: 'warning',
      title: isFa ? 'سه کار اصلی امروز انتخاب نشده‌اند' : 'No Main Three priorities picked yet',
      message: isFa
        ? 'برای تمرکز عمیق‌تر، حداکثر ۳ کار کلیدی امروز را به عنوان Main Three علامت بزنید.'
        : 'Star up to 3 high-impact tasks for today as your Main Three to sharpen daily focus.',
      actionLabel: isFa ? 'انتخاب در امروز' : 'Pick in Today',
      actionTarget: 'today',
    });
  } else if (mainThreeCount > 3) {
    insights.push({
      id: 'coach-main-three-over',
      severity: 'warning',
      title: isFa ? 'بیش از ۳ کار در فهرست Main Three دارید' : 'More than 3 tasks in Main Three',
      message: isFa
        ? 'فشرده‌کردن اولویت‌های اصلی به ۳ مورد احتمال اتمام آن‌ها را به‌شدت افزایش می‌دهد.'
        : 'Narrowing your Main Three down to 3 key items significantly increases completion rate.',
      actionLabel: isFa ? 'بازبینی اولویت‌ها' : 'Review priorities',
      actionTarget: 'today',
    });
  }

  if (workload.isOverloaded) {
    insights.push({
      id: 'coach-overload',
      severity: 'warning',
      title: isFa ? 'بار کاری امروز بیش از ظرفیت است' : "Today's workload exceeds capacity",
      message: isFa
        ? `زمان تخمینی کارهای امروز (${workload.totalMinutes} دقیقه) از ظرفیت روزانه شما (${workload.capacityMinutes} دقیقه) بیشتر شده است. برخی کارهای کم‌اولویت را به فردا منتقل کنید.`
        : `Estimated workload (${workload.totalMinutes} min) exceeds your daily capacity (${workload.capacityMinutes} min). Consider moving lower-priority items to tomorrow.`,
      actionLabel: isFa ? 'مدیریت برنامه' : 'Adjust schedule',
      actionTarget: 'today',
    });
  }

  if (conflicts.length > 0) {
    insights.push({
      id: 'coach-time-conflict',
      severity: 'warning',
      title: isFa ? 'تداخل زمانی در بلوک‌های امروز' : "Time conflict in today's schedule",
      message: isFa
        ? `بین «${conflicts[0].taskATitle}» و «${conflicts[0].taskBTitle}» به اندازه ${conflicts[0].overlapMinutes} دقیقه هم‌پوشانی وجود دارد.`
        : `"${conflicts[0].taskATitle}" and "${conflicts[0].taskBTitle}" overlap by ${conflicts[0].overlapMinutes} min.`,
      actionLabel: isFa ? 'اصلاح در تقویم' : 'Fix in Today',
      actionTarget: 'today',
    });
  }

  if (overdueTasks.length >= 3) {
    insights.push({
      id: 'coach-overdue',
      severity: 'info',
      title: isFa ? `${overdueTasks.length} کار عقب‌افتاده در انتظار تصمیم` : `${overdueTasks.length} overdue tasks need triage`,
      message: isFa
        ? 'کارهای معوق را یا برای روز جدید زمان‌بندی کنید یا اگر دیگر اولویت ندارند با «انجام نمی‌شود» (Won\'t do) ببندید.'
        : "Reschedule overdue items to an upcoming day or mark outdated items as Won't do.",
      actionLabel: isFa ? 'مشاهده عقب‌افتاده‌ها' : 'Review overdue',
      actionTarget: 'today',
    });
  }

  const todayDone = activeTasks.filter((t) => t.scheduledDate === todayIsoStr && t.status === 'done').length;
  if (todayDone >= 2 && !workload.isOverloaded) {
    insights.push({
      id: 'coach-momentum',
      severity: 'positive',
      title: isFa ? 'پیشرفت پایدار در برنامه امروز' : "Steady momentum on today's plan",
      message: isFa
        ? `تا الان ${todayDone} کار امروز را با موفقیت کامل کرده‌اید و بار کاری شما در محدوده متعادل است.`
        : `You have completed ${todayDone} tasks today while keeping your workload balanced.`,
    });
  }

  const yesterday = addDaysIso(todayIsoStr, -1);
  const recentFocus = store.focusSessions.filter(
    (f) => !f.deletedAt && f.completed && f.startedAt.slice(0, 10) >= yesterday
  );
  if (recentFocus.length > 0) {
    const mins = recentFocus.reduce((a, b) => a + b.durationMinutes, 0);
    insights.push({
      id: 'coach-focus',
      severity: 'positive',
      title: isFa ? 'ثبت جلسات تمرکز عمیق' : 'Deep focus sessions logged',
      message: isFa
        ? `در دو روز اخیر ${mins} دقیقه جلسه فوکوس ثبت شده است.`
        : `${mins} minutes of deep focus sessions logged over the past two days.`,
    });
  }

  return insights;
}

// ---------- Multi-Currency & Budget Engine (from Dayline 30 + Pie Breakdown) ----------

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  symbolFa: string;
  labelEn: string;
  labelFa: string;
  decimals: number;
  suffix: boolean;
}

export const CURRENCY_META: Record<CurrencyCode, CurrencyMeta> = {
  USD: { code: 'USD', symbol: '$', symbolFa: 'دلار', labelEn: 'USD ($)', labelFa: 'دلار ($)', decimals: 2, suffix: false },
  EUR: { code: 'EUR', symbol: '€', symbolFa: 'یورو', labelEn: 'EUR (€)', labelFa: 'یورو (€)', decimals: 2, suffix: false },
  GBP: { code: 'GBP', symbol: '£', symbolFa: 'پوند', labelEn: 'GBP (£)', labelFa: 'پوند (£)', decimals: 2, suffix: false },
  TOMAN: { code: 'TOMAN', symbol: 'T', symbolFa: 'تومان', labelEn: 'Toman', labelFa: 'تومان', decimals: 0, suffix: true },
  IRT: { code: 'IRT', symbol: 'T', symbolFa: 'تومان', labelEn: 'IRT (Toman)', labelFa: 'تومان (IRT)', decimals: 0, suffix: true },
  IRR: { code: 'IRR', symbol: 'IRR', symbolFa: 'ریال', labelEn: 'IRR (Rial)', labelFa: 'ریال (IRR)', decimals: 0, suffix: true },
  CAD: { code: 'CAD', symbol: 'C$', symbolFa: 'دلار کانادا', labelEn: 'CAD (C$)', labelFa: 'دلار کانادا (C$)', decimals: 2, suffix: false },
  TRY: { code: 'TRY', symbol: '₺', symbolFa: 'لیر', labelEn: 'TRY (₺)', labelFa: 'لیر ترکیه (₺)', decimals: 2, suffix: false },
  AED: { code: 'AED', symbol: 'AED', symbolFa: 'درهم', labelEn: 'AED (د.إ)', labelFa: 'درهم امارات (AED)', decimals: 2, suffix: true },
};

export const DEFAULT_BUDGET_CATEGORIES: BudgetCategory[] = [
  { id: 'bcat-housing', name: 'Housing', color: '#8E7AB5' },
  { id: 'bcat-groceries', name: 'Groceries', color: '#5FA876' },
  { id: 'bcat-dining', name: 'Food & Dining', color: '#E28B6D' },
  { id: 'bcat-transport', name: 'Transport', color: '#5D8FC2' },
  { id: 'bcat-shopping', name: 'Shopping', color: '#D984A7' },
  { id: 'bcat-education', name: 'Education', color: '#D6AD4B' },
  { id: 'bcat-health', name: 'Health', color: '#4AA39A' },
  { id: 'bcat-subs', name: 'Subscriptions', color: '#7D7496' },
];

const FALLBACK_PIE_COLORS = [
  '#8E7AB5',
  '#5FA876',
  '#E28B6D',
  '#5D8FC2',
  '#D984A7',
  '#D6AD4B',
  '#4AA39A',
  '#A56CC1',
  '#E06D53',
];

export function formatCurrencyAmount(
  amount: number,
  currency: CurrencyCode,
  digitStyle: 'persian' | 'latin',
  lang: 'en' | 'fa' = 'en'
): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.USD;
  const safe = Number.isFinite(amount) ? amount : 0;
  const isWhole = Math.abs(safe - Math.round(safe)) < 0.005;
  const numStr = safe.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals === 0 || isWhole ? 0 : 2,
    maximumFractionDigits: meta.decimals,
  });
  const formattedNum = formatDigits(numStr, digitStyle);
  const sym = lang === 'fa' ? meta.symbolFa : meta.symbol;
  if (meta.suffix) return `${formattedNum} ${sym}`;
  return `${sym}${formattedNum}`;
}

export function getMonthBoundsIso(isoDate: string): { start: string; end: string } {
  const [y, m] = isoDate.split('-').map(Number);
  const year = y || 2026;
  const month = m || 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

export interface BudgetCategoryBreakdownItem {
  name: string;
  color: string;
  amount: number;
  percent: number;
}

export interface BudgetSummary {
  periodStart: string;
  periodEnd: string;
  totalDays: number;
  remainingDays: number;
  baseBudget: number;
  totalIncome: number;
  available: number;
  totalFixed: number;
  totalVariable: number;
  totalOut: number;
  remaining: number;
  usedPct: number;
  fixedPct: number;
  variablePct: number;
  remainingPct: number;
  safeDailySpend: number;
  status: 'healthy' | 'low' | 'over';
  categoryBreakdown: BudgetCategoryBreakdownItem[];
  filteredEntries: MoneyEntry[];
}

export function resolveBudgetCategoryColor(
  categoryName: string,
  categories: BudgetCategory[]
): string {
  const normalized = categoryName.trim().toLowerCase();
  const match = categories.find((c) => c.name.trim().toLowerCase() === normalized);
  if (match) return match.color;
  const defaultMatch = DEFAULT_BUDGET_CATEGORIES.find((c) => c.name.trim().toLowerCase() === normalized);
  if (defaultMatch) return defaultMatch.color;
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PIE_COLORS[hash % FALLBACK_PIE_COLORS.length];
}

export function toMinorUnits(amount: number, currency: CurrencyCode): number {
  const decimals = CURRENCY_META[currency]?.decimals ?? 2;
  const factor = 10 ** decimals;
  const safe = Number.isFinite(amount) ? amount : 0;
  return Math.round(safe * factor);
}

export function fromMinorUnits(minorUnits: number, currency: CurrencyCode): number {
  const decimals = CURRENCY_META[currency]?.decimals ?? 2;
  const factor = 10 ** decimals;
  return minorUnits / factor;
}

export function computeBudgetSummary(
  settings: MoneySettings,
  entries: MoneyEntry[],
  todayIsoStr: string
): BudgetSummary {
  const defaultBounds = getMonthBoundsIso(todayIsoStr);
  const periodStart = settings.budgetStart || defaultBounds.start;
  const periodEnd = settings.budgetEnd && settings.budgetEnd >= periodStart ? settings.budgetEnd : defaultBounds.end;

  const totalDays = Math.max(1, diffDaysIso(periodStart, periodEnd) + 1);
  const remainingDays =
    todayIsoStr > periodEnd
      ? 1
      : todayIsoStr < periodStart
        ? totalDays
        : Math.max(1, diffDaysIso(todayIsoStr, periodEnd) + 1);

  const activeEntries = entries.filter((e) => !e.deletedAt);
  const filteredEntries = activeEntries.filter((e) => {
    if (e.recurringMonthly) return true;
    return e.date >= periodStart && e.date <= periodEnd;
  });

  const currency = settings.currency;
  const baseBudgetMinor = toMinorUnits(Math.max(0, Number(settings.monthlyBudget) || 0), currency);
  const totalIncomeMinor = filteredEntries
    .filter((e) => e.kind === 'income')
    .reduce((acc, e) => acc + toMinorUnits(e.amount, currency), 0);
  const totalFixedMinor = filteredEntries
    .filter((e) => e.kind === 'fixed')
    .reduce((acc, e) => acc + toMinorUnits(e.amount, currency), 0);
  const totalVariableMinor = filteredEntries
    .filter((e) => e.kind === 'variable')
    .reduce((acc, e) => acc + toMinorUnits(e.amount, currency), 0);

  const availableMinor = baseBudgetMinor + totalIncomeMinor;
  const totalOutMinor = totalFixedMinor + totalVariableMinor;
  const remainingMinor = availableMinor - totalOutMinor;

  const baseBudget = fromMinorUnits(baseBudgetMinor, currency);
  const totalIncome = fromMinorUnits(totalIncomeMinor, currency);
  const totalFixed = fromMinorUnits(totalFixedMinor, currency);
  const totalVariable = fromMinorUnits(totalVariableMinor, currency);
  const available = fromMinorUnits(availableMinor, currency);
  const totalOut = fromMinorUnits(totalOutMinor, currency);
  const remaining = fromMinorUnits(remainingMinor, currency);

  const usedPct = availableMinor > 0 ? Math.round((totalOutMinor / availableMinor) * 100) : totalOutMinor > 0 ? 100 : 0;

  const totalPool = Math.max(available, totalOut, 1);
  const fixedPct = Math.round((totalFixed / totalPool) * 100);
  const variablePct = Math.round((totalVariable / totalPool) * 100);
  const remainingPct = remaining <= 0 ? 0 : Math.max(0, 100 - fixedPct - variablePct);

  const safeDailySpend = Math.max(0, remaining) / remainingDays;
  const status: BudgetSummary['status'] =
    remainingMinor < 0 ? 'over' : availableMinor > 0 && remainingMinor / availableMinor < 0.2 ? 'low' : 'healthy';

  const categories = settings.categories.length > 0 ? settings.categories : DEFAULT_BUDGET_CATEGORIES;
  const byCat = new Map<string, { name: string; color: string; amountMinor: number }>();

  for (const entry of filteredEntries) {
    if (entry.kind === 'income') continue;
    const catName = entry.category?.trim() || 'General';
    const key = catName.toLowerCase();
    const prev = byCat.get(key);
    const minor = toMinorUnits(entry.amount, currency);
    if (prev) {
      prev.amountMinor += minor;
    } else {
      byCat.set(key, {
        name: catName,
        color: resolveBudgetCategoryColor(catName, categories),
        amountMinor: minor,
      });
    }
  }

  const categoryBreakdown: BudgetCategoryBreakdownItem[] = Array.from(byCat.values())
    .filter((item) => item.amountMinor > 0)
    .sort((a, b) => b.amountMinor - a.amountMinor)
    .map((item) => ({
      name: item.name,
      color: item.color,
      amount: fromMinorUnits(item.amountMinor, currency),
      percent: totalOutMinor > 0 ? Math.round((item.amountMinor / totalOutMinor) * 100) : 0,
    }));

  return {
    periodStart,
    periodEnd,
    totalDays,
    remainingDays,
    baseBudget,
    totalIncome,
    available,
    totalFixed,
    totalVariable,
    totalOut,
    remaining,
    usedPct,
    fixedPct,
    variablePct,
    remainingPct,
    safeDailySpend,
    status,
    categoryBreakdown,
    filteredEntries,
  };
}

// ---------- Hierarchical Plan Tree Engine ----------

export interface PlanTreeNode {
  plan: Plan;
  children: PlanTreeNode[];
  directTasks: Task[];
  rollup: ProgressStats;
}

export function buildPlanTree(
  plans: Plan[],
  tasks: Task[],
  subtasks: Subtask[]
): { roots: PlanTreeNode[]; unlinkedPlanTasks: Task[] } {
  const activePlans = plans.filter((p) => !p.deletedAt);
  const activeTasks = tasks.filter((t) => !t.deletedAt && !t.archivedAt);
  const planIdSet = new Set(activePlans.map((p) => p.id));

  const buildNode = (plan: Plan): PlanTreeNode => {
    const childPlans = activePlans.filter((p) => p.parentId === plan.id);
    const directTasks = activeTasks.filter((t) => t.planId === plan.id);
    return {
      plan,
      children: childPlans.map(buildNode),
      directTasks,
      rollup: computePlanRollup(plan, activePlans, activeTasks, subtasks),
    };
  };

  const rootPlans = activePlans.filter((p) => !p.parentId || !planIdSet.has(p.parentId));
  const unlinkedPlanTasks = activeTasks.filter((t) => t.planId && !planIdSet.has(t.planId));

  return {
    roots: rootPlans.map(buildNode),
    unlinkedPlanTasks,
  };
}

// ---------- Structured-Style Hourly Timeline Engine ----------

export interface TimelineBlock {
  task: Task;
  startMinutes: number;
  endMinutes: number;
  durationMinutes: number;
  lane: number;
  laneCount: number;
}

export interface TimelineGap {
  startMinutes: number;
  endMinutes: number;
  durationMinutes: number;
}

export interface HourlyTimelineData {
  blocks: TimelineBlock[];
  gaps: TimelineGap[];
  untimedTasks: Task[];
  totalBlockedMinutes: number;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function buildHourlyTimeline(
  tasks: Task[],
  dateIso: string,
  startHour = 6,
  endHour = 23
): HourlyTimelineData {
  const dayTasks = tasks.filter(
    (t) => !t.deletedAt && !t.archivedAt && t.scheduledDate === dateIso
  );

  const rawBlocks: Array<{ task: Task; startMinutes: number; endMinutes: number; durationMinutes: number }> = [];
  const untimedTasks: Task[] = [];

  for (const t of dayTasks) {
    if (t.startTime) {
      const sMin = timeToMinutes(t.startTime);
      const dur = t.estimatedMinutes > 0 ? t.estimatedMinutes : 30;
      let eMin = t.endTime ? timeToMinutes(t.endTime) : sMin + dur;
      if (eMin <= sMin) eMin = Math.min(24 * 60, sMin + Math.max(15, dur));
      rawBlocks.push({
        task: t,
        startMinutes: sMin,
        endMinutes: eMin,
        durationMinutes: eMin - sMin,
      });
    } else {
      untimedTasks.push(t);
    }
  }

  rawBlocks.sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);

  // Assign overlap lanes cleanly
  const laneEnds: number[] = [];
  const tempBlocks = rawBlocks.map((b) => {
    let lane = laneEnds.findIndex((endMin) => endMin <= b.startMinutes);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(b.endMinutes);
    } else {
      laneEnds[lane] = b.endMinutes;
    }
    return { ...b, lane };
  });

  const blocks: TimelineBlock[] = tempBlocks.map((b) => {
    const overlapping = tempBlocks.filter(
      (other) => other.startMinutes < b.endMinutes && other.endMinutes > b.startMinutes
    );
    const maxLane = overlapping.reduce((m, o) => Math.max(m, o.lane), 0);
    return {
      ...b,
      laneCount: Math.max(1, maxLane + 1),
    };
  });

  // Compute free gaps (>= 15 mins) inside the window
  const windowStart = startHour * 60;
  const windowEnd = endHour * 60;
  const gaps: TimelineGap[] = [];
  let cursor = windowStart;
  for (const b of blocks) {
    if (b.endMinutes <= windowStart || b.startMinutes >= windowEnd) continue;
    const clampedStart = Math.max(windowStart, b.startMinutes);
    const clampedEnd = Math.min(windowEnd, b.endMinutes);
    if (clampedStart - cursor >= 15) {
      gaps.push({
        startMinutes: cursor,
        endMinutes: clampedStart,
        durationMinutes: clampedStart - cursor,
      });
    }
    cursor = Math.max(cursor, clampedEnd);
  }
  if (windowEnd - cursor >= 15 && blocks.length > 0) {
    gaps.push({
      startMinutes: cursor,
      endMinutes: windowEnd,
      durationMinutes: windowEnd - cursor,
    });
  }

  const totalBlockedMinutes = blocks.reduce((acc, b) => acc + b.durationMinutes, 0);

  return {
    blocks,
    gaps,
    untimedTasks,
    totalBlockedMinutes,
  };
}

// ---------- Dynamic Accent Color Palette Generator ----------

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [111, 77, 140];
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function mixHex(rgbA: [number, number, number], rgbB: [number, number, number], weightB: number): string {
  const r = Math.round(rgbA[0] * (1 - weightB) + rgbB[0] * weightB);
  const g = Math.round(rgbA[1] * (1 - weightB) + rgbB[1] * weightB);
  const b = Math.round(rgbA[2] * (1 - weightB) + rgbB[2] * weightB);
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

export interface AccentPalette {
  primary: string;
  primaryHover: string;
  primarySoft: string;
  primarySoftInk: string;
  primaryText: string;
}

export function buildAccentPalette(accentHex: string, isDark: boolean): AccentPalette {
  const base = parseHexRgb(accentHex);
  const white: [number, number, number] = [255, 255, 255];
  const darkSurface: [number, number, number] = [27, 23, 34];
  const black: [number, number, number] = [18, 12, 28];

  if (isDark) {
    return {
      primary: mixHex(base, white, 0.12),
      primaryHover: mixHex(base, white, 0.02),
      primarySoft: mixHex(darkSurface, base, 0.24),
      primarySoftInk: mixHex(base, white, 0.68),
      primaryText: mixHex(base, white, 0.52),
    };
  }

  return {
    primary: mixHex(base, black, 0),
    primaryHover: mixHex(base, black, 0.16),
    primarySoft: mixHex(white, base, 0.14),
    primarySoftInk: mixHex(base, black, 0.3),
    primaryText: mixHex(base, black, 0.16),
  };
}

