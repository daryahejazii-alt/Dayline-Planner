import type {
  BudgetCategory,
  ClassException,
  ClassSchedule,
  CurrencyCode,
  DaylineStore,
  ExerciseLog,
  FinancialAccount,
  FocusSession,
  Habit,
  HabitLog,
  HealthSettings,
  Medication,
  MedicationLog,
  MenstrualCycleLog,
  MoneyEntry,
  MoneySettings,
  Plan,
  Priority,
  Project,
  Subtask,
  Task,
  TaskSortMode,
} from '../schema/dayline';
import { addDaysIso, diffDaysIso, formatDigits, getWeekday } from './calendar';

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

export function timeToMinutes(hhmm: string): number {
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
  { id: 'bcat-housing', name: 'Housing', color: '#8E7AB5', monthlyLimit: 0 },
  { id: 'bcat-groceries', name: 'Groceries', color: '#5FA876', monthlyLimit: 0 },
  { id: 'bcat-dining', name: 'Food & Dining', color: '#E28B6D', monthlyLimit: 0 },
  { id: 'bcat-transport', name: 'Transport', color: '#5D8FC2', monthlyLimit: 0 },
  { id: 'bcat-shopping', name: 'Shopping', color: '#D984A7', monthlyLimit: 0 },
  { id: 'bcat-education', name: 'Education', color: '#D6AD4B', monthlyLimit: 0 },
  { id: 'bcat-health', name: 'Health', color: '#4AA39A', monthlyLimit: 0 },
  { id: 'bcat-subs', name: 'Subscriptions', color: '#7D7496', monthlyLimit: 0 },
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

export const DEFAULT_USD_EXCHANGE_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.38,
  AED: 3.67,
  TRY: 34.5,
  TOMAN: 70000,
  IRT: 70000,
  IRR: 700000,
};

export function convertCurrencyAmount(
  amount: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  exchangeRates?: Record<string, number>
): number {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (fromCurrency === toCurrency) return safe;
  const rates = { ...DEFAULT_USD_EXCHANGE_RATES, ...(exchangeRates ?? {}) };
  const fromRate = rates[fromCurrency] || 1;
  const toRate = rates[toCurrency] || 1;
  const usdValue = safe / fromRate;
  return usdValue * toRate;
}

export interface BudgetCategoryBreakdownItem {
  name: string;
  color: string;
  amount: number;
  percent: number;
  limit: number;
  overLimit: boolean;
}

export interface BudgetSummary {
  reportingCurrency: CurrencyCode;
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
  totalTransfers: number;
  scheduledPendingTotal: number;
  remaining: number;
  usedPct: number;
  fixedPct: number;
  variablePct: number;
  remainingPct: number;
  safeDailySpend: number;
  status: 'healthy' | 'low' | 'over';
  categoryBreakdown: BudgetCategoryBreakdownItem[];
  filteredEntries: MoneyEntry[];
  scheduledPendingEntries: MoneyEntry[];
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

  const baseCurrency = settings.currency;
  const reportingCurrency = settings.reportingCurrency ?? baseCurrency;
  const rates = settings.exchangeRates;

  const convertEntryMinor = (e: MoneyEntry): number => {
    const entryCur = e.currency ?? baseCurrency;
    const converted = convertCurrencyAmount(e.amount, entryCur, reportingCurrency, rates);
    return toMinorUnits(converted, reportingCurrency);
  };

  const baseBudgetConverted = convertCurrencyAmount(
    Math.max(0, Number(settings.monthlyBudget) || 0),
    baseCurrency,
    reportingCurrency,
    rates
  );
  const baseBudgetMinor = toMinorUnits(baseBudgetConverted, reportingCurrency);

  const scheduledPendingEntries = filteredEntries.filter(
    (e) => e.kind === 'scheduled' || e.confirmed === false
  );
  const confirmedEntries = filteredEntries.filter(
    (e) => e.kind !== 'scheduled' && e.confirmed !== false
  );

  const totalIncomeMinor = confirmedEntries
    .filter((e) => e.kind === 'income')
    .reduce((acc, e) => acc + convertEntryMinor(e), 0);
  const totalFixedMinor = confirmedEntries
    .filter((e) => e.kind === 'fixed')
    .reduce((acc, e) => acc + convertEntryMinor(e), 0);
  const totalVariableMinor = confirmedEntries
    .filter((e) => e.kind === 'variable')
    .reduce((acc, e) => acc + convertEntryMinor(e), 0);
  const totalTransferMinor = confirmedEntries
    .filter((e) => e.kind === 'transfer')
    .reduce((acc, e) => acc + convertEntryMinor(e), 0);
  const scheduledPendingMinor = scheduledPendingEntries.reduce(
    (acc, e) => acc + convertEntryMinor(e),
    0
  );

  const availableMinor = baseBudgetMinor + totalIncomeMinor;
  const totalOutMinor = totalFixedMinor + totalVariableMinor;
  const remainingMinor = availableMinor - totalOutMinor;

  const baseBudget = fromMinorUnits(baseBudgetMinor, reportingCurrency);
  const totalIncome = fromMinorUnits(totalIncomeMinor, reportingCurrency);
  const totalFixed = fromMinorUnits(totalFixedMinor, reportingCurrency);
  const totalVariable = fromMinorUnits(totalVariableMinor, reportingCurrency);
  const totalTransfers = fromMinorUnits(totalTransferMinor, reportingCurrency);
  const scheduledPendingTotal = fromMinorUnits(scheduledPendingMinor, reportingCurrency);
  const available = fromMinorUnits(availableMinor, reportingCurrency);
  const totalOut = fromMinorUnits(totalOutMinor, reportingCurrency);
  const remaining = fromMinorUnits(remainingMinor, reportingCurrency);

  const usedPct = availableMinor > 0 ? Math.round((totalOutMinor / availableMinor) * 100) : totalOutMinor > 0 ? 100 : 0;

  const totalPool = Math.max(available, totalOut, 1);
  const fixedPct = Math.round((totalFixed / totalPool) * 100);
  const variablePct = Math.round((totalVariable / totalPool) * 100);
  const remainingPct = remaining <= 0 ? 0 : Math.max(0, 100 - fixedPct - variablePct);

  const safeDailySpend = Math.max(0, remaining) / remainingDays;
  const status: BudgetSummary['status'] =
    remainingMinor < 0 ? 'over' : availableMinor > 0 && remainingMinor / availableMinor < 0.2 ? 'low' : 'healthy';

  const categories = settings.categories.length > 0 ? settings.categories : DEFAULT_BUDGET_CATEGORIES;
  const limitByCat = new Map<string, number>();
  for (const c of categories) {
    limitByCat.set(c.name.trim().toLowerCase(), convertCurrencyAmount(c.monthlyLimit ?? 0, baseCurrency, reportingCurrency, rates));
  }

  const byCat = new Map<string, { name: string; color: string; amountMinor: number }>();
  for (const entry of confirmedEntries) {
    if (entry.kind === 'income' || entry.kind === 'transfer') continue;
    const catName = entry.category?.trim() || 'General';
    const key = catName.toLowerCase();
    const prev = byCat.get(key);
    const minor = convertEntryMinor(entry);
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

  const categoryBreakdown: BudgetCategoryBreakdownItem[] = Array.from(byCat.entries())
    .filter(([, item]) => item.amountMinor > 0)
    .sort((a, b) => b[1].amountMinor - a[1].amountMinor)
    .map(([key, item]) => {
      const amount = fromMinorUnits(item.amountMinor, reportingCurrency);
      const limit = limitByCat.get(key) ?? 0;
      return {
        name: item.name,
        color: item.color,
        amount,
        percent: totalOutMinor > 0 ? Math.round((item.amountMinor / totalOutMinor) * 100) : 0,
        limit,
        overLimit: limit > 0 && amount > limit,
      };
    });

  return {
    reportingCurrency,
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
    totalTransfers,
    scheduledPendingTotal,
    remaining,
    usedPct,
    fixedPct,
    variablePct,
    remainingPct,
    safeDailySpend,
    status,
    categoryBreakdown,
    filteredEntries,
    scheduledPendingEntries,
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
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [25, 59, 96];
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
  secondary: string;
  softBlue: string;
  primaryHover: string;
  primarySoft: string;
  primarySoftInk: string;
  primaryText: string;
}

export function buildAccentPalette(accentHex: string, isDark: boolean): AccentPalette {
  const base = parseHexRgb(accentHex);
  const white: [number, number, number] = [255, 255, 255];
  const darkSurface: [number, number, number] = [20, 34, 53];
  const black: [number, number, number] = [13, 23, 38];

  if (isDark) {
    return {
      primary: mixHex(base, white, 0.28),
      secondary: mixHex(base, white, 0.42),
      softBlue: mixHex(base, white, 0.58),
      primaryHover: mixHex(base, white, 0.36),
      primarySoft: mixHex(darkSurface, base, 0.34),
      primarySoftInk: mixHex(base, white, 0.78),
      primaryText: mixHex(base, white, 0.62),
    };
  }

  return {
    primary: mixHex(base, black, 0),
    secondary: mixHex(base, white, 0.24),
    softBlue: mixHex(base, white, 0.56),
    primaryHover: mixHex(base, black, 0.16),
    primarySoft: mixHex(white, base, 0.12),
    primarySoftInk: mixHex(base, black, 0.24),
    primaryText: mixHex(base, black, 0.1),
  };
}

// ---------- Priority Flags & Non-Destructive Task Sorting ----------

export type PriorityFlagTier = 'red' | 'yellow' | 'blue' | 'none';

export function getPriorityFlagTier(priority: Priority): PriorityFlagTier {
  if (priority === 'urgent' || priority === 'high') return 'red';
  if (priority === 'medium') return 'yellow';
  if (priority === 'low') return 'blue';
  return 'none';
}

export const PRIORITY_SORT_WEIGHT: Record<Priority, number> = {
  urgent: 5,
  high: 4,
  medium: 3,
  low: 2,
  none: 1,
};

export function sortTasksByMode(tasks: Task[], mode: TaskSortMode): Task[] {
  const list = tasks.slice();
  list.sort((a, b) => {
    // Keep completed / won't do items gently below active pending items when sorting by priority
    if (mode === 'priority') {
      const aDone = a.status !== 'pending' ? 1 : 0;
      const bDone = b.status !== 'pending' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const pw = (PRIORITY_SORT_WEIGHT[b.priority] ?? 3) - (PRIORITY_SORT_WEIGHT[a.priority] ?? 3);
      if (pw !== 0) return pw;
      return a.sortOrder - b.sortOrder;
    }
    if (mode === 'manual') {
      return a.sortOrder - b.sortOrder;
    }
    if (mode === 'due_date') {
      const ad = a.deadline || a.scheduledDate || '9999-12-31';
      const bd = b.deadline || b.scheduledDate || '9999-12-31';
      const cmp = ad.localeCompare(bd);
      if (cmp !== 0) return cmp;
      return a.sortOrder - b.sortOrder;
    }
    if (mode === 'scheduled_time') {
      const at = a.startTime || '99:99';
      const bt = b.startTime || '99:99';
      const cmp = at.localeCompare(bt);
      if (cmp !== 0) return cmp;
      return a.sortOrder - b.sortOrder;
    }
    if (mode === 'created') {
      return b.updatedAt.localeCompare(a.updatedAt);
    }
    if (mode === 'alphabetical') {
      return a.title.localeCompare(b.title);
    }
    return a.sortOrder - b.sortOrder;
  });
  return list;
}

export function computeReorderedSortOrders(
  orderedVisibleIds: string[],
  allTasks: Task[]
): Array<{ id: string; sortOrder: number }> {
  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  const existingOrders = orderedVisibleIds
    .map((id) => taskMap.get(id)?.sortOrder ?? 1000)
    .sort((a, b) => a - b);
  return orderedVisibleIds.map((id, idx) => ({
    id,
    sortOrder: existingOrders[idx] ?? (idx + 1) * 100,
  }));
}

// ---------- Task Dependency DAG Engine ----------

export function wouldCreateDependencyCycle(
  taskId: string,
  candidateBlockerId: string,
  allTasks: Task[]
): boolean {
  if (taskId === candidateBlockerId) return true;
  const byId = new Map<string, Task>();
  for (const t of allTasks) {
    if (!t.deletedAt) byId.set(t.id, t);
  }
  const visited = new Set<string>();
  const stack = [candidateBlockerId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const curTask = byId.get(cur);
    if (!curTask) continue;
    for (const parentBlocker of curTask.blockedByIds ?? []) {
      stack.push(parentBlocker);
    }
  }
  return false;
}

export function isTaskBlockedByDependencies(task: Task, allTasks: Task[]): { blocked: boolean; blockerTitles: string[] } {
  const deps = task.blockedByIds ?? [];
  if (deps.length === 0) return { blocked: false, blockerTitles: [] };
  const byId = new Map(allTasks.filter((t) => !t.deletedAt).map((t) => [t.id, t]));
  const blockerTitles: string[] = [];
  for (const depId of deps) {
    const blocker = byId.get(depId);
    if (blocker && blocker.status === 'pending') {
      blockerTitles.push(blocker.title);
    }
  }
  return { blocked: blockerTitles.length > 0, blockerTitles };
}

// ---------- Account Balances Engine ----------

export interface AccountBalanceSummary {
  account: FinancialAccount;
  balance: number;
  inflow: number;
  outflow: number;
}

export function computeAccountBalances(
  accounts: FinancialAccount[],
  entries: MoneyEntry[],
  defaultCurrency: CurrencyCode,
  exchangeRates?: Record<string, number>
): AccountBalanceSummary[] {
  const activeAccounts = accounts.filter((a) => !a.deletedAt);
  const confirmed = entries.filter((e) => !e.deletedAt && e.confirmed !== false && e.kind !== 'scheduled');

  return activeAccounts.map((acc) => {
    let balance = acc.initialBalance;
    let inflow = 0;
    let outflow = 0;
    for (const e of confirmed) {
      const entryCur = e.currency ?? defaultCurrency;
      if (e.kind === 'transfer') {
        if (e.accountId === acc.id) {
          const outAmt = convertCurrencyAmount(e.amount, entryCur, acc.currency, exchangeRates);
          balance -= outAmt;
          outflow += outAmt;
        }
        if (e.toAccountId === acc.id) {
          const inAmt = convertCurrencyAmount(e.amount, entryCur, acc.currency, exchangeRates);
          balance += inAmt;
          inflow += inAmt;
        }
      } else if (e.accountId === acc.id) {
        const amt = convertCurrencyAmount(e.amount, entryCur, acc.currency, exchangeRates);
        if (e.kind === 'income') {
          balance += amt;
          inflow += amt;
        } else {
          balance -= amt;
          outflow += amt;
        }
      }
    }
    return {
      account: acc,
      balance: Math.round(balance * 100) / 100,
      inflow: Math.round(inflow * 100) / 100,
      outflow: Math.round(outflow * 100) / 100,
    };
  });
}

// ---------- Habit Streaks & Rest-Day Engine ----------

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  completionsLast7Days: number;
  completionRate30Days: number;
  todayCompleted: boolean;
  todayValue: number;
  todayIsRest: boolean;
}

export function computeHabitStats(
  habit: Habit,
  logs: HabitLog[],
  todayIsoStr: string
): HabitStats {
  const logByDate = new Map<string, HabitLog>();
  for (const log of logs) {
    if (log.habitId === habit.id && !log.deletedAt) {
      logByDate.set(log.date, log);
    }
  }

  const isTargetBased = habit.habitType === 'numeric' || habit.habitType === 'duration';
  const targetVal = isTargetBased ? Math.max(1, habit.targetValue ?? (habit.habitType === 'duration' ? 20 : 1)) : 1;
  const restWeekdays = new Set(habit.restWeekdays ?? []);

  const isCompletedOn = (dateIso: string): boolean => {
    const log = logByDate.get(dateIso);
    if (!log || log.isRestDay) return false;
    if (isTargetBased) {
      return (log.value ?? (log.completed ? targetVal : 0)) >= targetVal || log.completed;
    }
    return log.completed;
  };

  const isRestOn = (dateIso: string): boolean => {
    const log = logByDate.get(dateIso);
    if (log?.isRestDay) return true;
    return restWeekdays.has(getWeekday(dateIso));
  };

  let currentStreak = 0;
  for (let i = 0; i < 180; i++) {
    const d = addDaysIso(todayIsoStr, -i);
    if (isCompletedOn(d)) {
      currentStreak += 1;
    } else if (isRestOn(d)) {
      // Rest days preserve streak without inflating completion count
      continue;
    } else if (i === 0) {
      // Today not yet logged doesn't break yesterday's active streak
      continue;
    } else {
      break;
    }
  }

  let bestStreak = 0;
  let run = 0;
  let activeDays30 = 0;
  let completedDays30 = 0;
  let completionsLast7Days = 0;
  for (let i = 29; i >= 0; i--) {
    const d = addDaysIso(todayIsoStr, -i);
    const done = isCompletedOn(d);
    const rest = isRestOn(d);
    if (i < 7 && done) completionsLast7Days += 1;
    if (!rest) {
      activeDays30 += 1;
      if (done) completedDays30 += 1;
    }
    if (done) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else if (!rest) {
      run = 0;
    }
  }
  if (currentStreak > bestStreak) bestStreak = currentStreak;

  const todayLog = logByDate.get(todayIsoStr);
  return {
    currentStreak,
    bestStreak,
    completionsLast7Days,
    completionRate30Days: activeDays30 > 0 ? Math.round((completedDays30 / activeDays30) * 100) : 0,
    todayCompleted: isCompletedOn(todayIsoStr),
    todayValue: todayLog?.value ?? (todayLog?.completed ? targetVal : 0),
    todayIsRest: isRestOn(todayIsoStr),
  };
}

// ---------- Classes Weekly Timetable & Exceptions Projection ----------

export interface ProjectedClassOccurrence {
  occurrenceId: string;
  classId: string;
  title: string;
  instructor: string;
  location: string;
  color: string;
  date: string;
  startTime: string;
  endTime: string;
  cancelled: boolean;
  exceptionAction?: 'cancelled' | 'rescheduled' | 'holiday';
  note?: string;
}

export function projectClassesForDateRange(
  classes: ClassSchedule[],
  exceptions: ClassException[],
  startIso: string,
  endIso: string
): ProjectedClassOccurrence[] {
  const activeClasses = classes.filter((c) => !c.deletedAt);
  const exMap = new Map<string, ClassException>();
  for (const ex of exceptions) {
    if (!ex.deletedAt) exMap.set(`${ex.classId}::${ex.date}`, ex);
  }

  const out: ProjectedClassOccurrence[] = [];
  const totalDays = Math.max(0, Math.min(370, diffDaysIso(startIso, endIso)));
  for (let i = 0; i <= totalDays; i++) {
    const d = addDaysIso(startIso, i);
    const dow = getWeekday(d);
    for (const cls of activeClasses) {
      if (d < cls.startDate || d > cls.endDate) continue;
      const ex = exMap.get(`${cls.id}::${d}`);
      for (const slot of cls.sessions) {
        if (slot.dayOfWeek !== dow) continue;
        const cancelled = ex?.action === 'cancelled' || ex?.action === 'holiday';
        out.push({
          occurrenceId: `${cls.id}::${slot.id}::${d}`,
          classId: cls.id,
          title: cls.title,
          instructor: cls.instructor,
          location: ex?.overrideLocation ?? slot.location,
          color: cls.color,
          date: d,
          startTime: ex?.overrideStartTime ?? slot.startTime,
          endTime: ex?.overrideEndTime ?? slot.endTime,
          cancelled,
          exceptionAction: ex?.action,
          note: ex?.note || cls.notes,
        });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
}

// ---------- Medication Dose Projection (Strict Non-Diagnostic Adherence Log) ----------

export type MedicationDoseState = 'upcoming' | 'taken' | 'not_taken' | 'skipped' | 'missed';

export interface ProjectedMedicationDose {
  doseKey: string;
  medication: Medication;
  date: string;
  scheduledTime: string;
  state: MedicationDoseState;
  loggedAt: string | null;
}

export function projectMedicationDosesForDate(
  medications: Medication[],
  logs: MedicationLog[],
  dateIso: string,
  nowDateIso: string,
  nowHHMM: string
): ProjectedMedicationDose[] {
  const activeMeds = medications.filter((m) => !m.deletedAt && m.active);
  const logMap = new Map<string, MedicationLog>();
  for (const log of logs) {
    if (!log.deletedAt && log.date === dateIso) {
      logMap.set(`${log.medicationId}::${log.scheduledTime}`, log);
    }
  }

  const dow = getWeekday(dateIso);
  const out: ProjectedMedicationDose[] = [];

  for (const med of activeMeds) {
    if (dateIso < med.startDate) continue;
    let dueToday = true;
    if (med.frequency === 'specific_days') {
      dueToday = med.daysOfWeek.length === 0 || med.daysOfWeek.includes(dow);
    } else if (med.frequency === 'interval') {
      const daysSince = diffDaysIso(med.startDate, dateIso);
      dueToday = daysSince >= 0 && daysSince % Math.max(1, med.intervalDays) === 0;
    }
    if (!dueToday) continue;

    for (const time of med.scheduleTimes) {
      const log = logMap.get(`${med.id}::${time}`);
      let state: MedicationDoseState;
      if (log) {
        state = log.status;
      } else if (dateIso < nowDateIso || (dateIso === nowDateIso && time < nowHHMM)) {
        state = 'missed';
      } else {
        state = 'upcoming';
      }
      out.push({
        doseKey: `${med.id}::${dateIso}::${time}`,
        medication: med,
        date: dateIso,
        scheduledTime: time,
        state,
        loggedAt: log?.loggedAt ?? null,
      });
    }
  }

  return out.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
}

// ---------- Task Duration Rollups ----------

export interface TaskDurationRollup {
  baseEstimatedMinutes: number;
  subtaskEstimatedMinutes: number;
  totalEstimatedMinutes: number;
  actualMinutes: number;
  remainingMinutes: number;
}

export function computeTaskDurationRollup(task: Task, subtasks: Subtask[]): TaskDurationRollup {
  const activeSubs = subtasks.filter((s) => s.taskId === task.id && !s.deletedAt);
  const subtaskEstimatedMinutes = activeSubs.reduce((acc, s) => acc + Math.max(0, s.estimatedMinutes || 0), 0);
  const remainingSubtaskMinutes = activeSubs
    .filter((s) => !s.done)
    .reduce((acc, s) => acc + Math.max(0, s.estimatedMinutes || 0), 0);
  const baseEstimatedMinutes = Math.max(0, task.estimatedMinutes || 0);
  const totalEstimatedMinutes = subtaskEstimatedMinutes > 0 ? Math.max(baseEstimatedMinutes, subtaskEstimatedMinutes) : baseEstimatedMinutes;
  const actualMinutes = Math.max(0, task.actualMinutes || 0);
  const remainingMinutes =
    task.status === 'done' || task.status === 'wont_do'
      ? 0
      : subtaskEstimatedMinutes > 0
        ? Math.max(0, remainingSubtaskMinutes - actualMinutes)
        : Math.max(0, totalEstimatedMinutes - actualMinutes);
  return {
    baseEstimatedMinutes,
    subtaskEstimatedMinutes,
    totalEstimatedMinutes,
    actualMinutes,
    remainingMinutes,
  };
}

// ---------- Menstrual Cycle Prediction & Calendar Mapping ----------

export interface CycleWindowPrediction {
  recordedPeriodDates: Set<string>;
  predictedPeriodDates: Set<string>;
  nextPredictedStart: string | null;
  nextPredictedEnd: string | null;
  effectiveCycleLengthDays: number;
  effectivePeriodLengthDays: number;
  currentCycleDay: number | null;
}

export function predictMenstrualCycleWindows(
  cycles: MenstrualCycleLog[],
  settings: Pick<HealthSettings, 'cycleTrackingEnabled' | 'averageCycleLengthDays' | 'averagePeriodLengthDays' | 'showCyclePredictions'>,
  horizonStartIso: string,
  horizonEndIso: string,
  todayIsoStr?: string
): CycleWindowPrediction {
  const recordedPeriodDates = new Set<string>();
  const predictedPeriodDates = new Set<string>();

  const activeCycles = cycles
    .filter((c) => !c.deletedAt && /^\d{4}-\d{2}-\d{2}$/.test(c.startDate))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  if (!settings.cycleTrackingEnabled || activeCycles.length === 0) {
    return {
      recordedPeriodDates,
      predictedPeriodDates,
      nextPredictedStart: null,
      nextPredictedEnd: null,
      effectiveCycleLengthDays: settings.averageCycleLengthDays,
      effectivePeriodLengthDays: settings.averagePeriodLengthDays,
      currentCycleDay: null,
    };
  }

  // Record historical logged period days exactly as entered (never alter past logs)
  const observedPeriodLengths: number[] = [];
  for (const c of activeCycles) {
    const end = c.endDate && /^\d{4}-\d{2}-\d{2}$/.test(c.endDate) && c.endDate >= c.startDate
      ? c.endDate
      : addDaysIso(c.startDate, Math.max(0, settings.averagePeriodLengthDays - 1));
    const span = Math.max(1, Math.min(14, diffDaysIso(c.startDate, end) + 1));
    if (c.endDate && c.endDate >= c.startDate) {
      observedPeriodLengths.push(span);
    }
    for (let i = 0; i < span; i++) {
      const d = addDaysIso(c.startDate, i);
      if (d >= horizonStartIso && d <= horizonEndIso) {
        recordedPeriodDates.add(d);
      }
    }
  }

  // Average observed cycle lengths (clamped 18..60 days)
  const observedCycleGaps: number[] = [];
  for (let i = 1; i < activeCycles.length; i++) {
    const gap = diffDaysIso(activeCycles[i - 1].startDate, activeCycles[i].startDate);
    if (gap >= 18 && gap <= 60) observedCycleGaps.push(gap);
  }
  const effectiveCycleLengthDays =
    observedCycleGaps.length > 0
      ? Math.round(observedCycleGaps.reduce((a, b) => a + b, 0) / observedCycleGaps.length)
      : settings.averageCycleLengthDays;
  const effectivePeriodLengthDays =
    observedPeriodLengths.length > 0
      ? Math.round(observedPeriodLengths.reduce((a, b) => a + b, 0) / observedPeriodLengths.length)
      : settings.averagePeriodLengthDays;

  const latest = activeCycles[activeCycles.length - 1];
  const nextPredictedStart = addDaysIso(latest.startDate, effectiveCycleLengthDays);
  const nextPredictedEnd = addDaysIso(nextPredictedStart, Math.max(0, effectivePeriodLengthDays - 1));

  if (settings.showCyclePredictions) {
    // Project up to 4 future cycles inside the requested calendar horizon
    for (let cycleOffset = 1; cycleOffset <= 4; cycleOffset++) {
      const pStart = addDaysIso(latest.startDate, effectiveCycleLengthDays * cycleOffset);
      if (pStart > horizonEndIso) break;
      for (let dIdx = 0; dIdx < effectivePeriodLengthDays; dIdx++) {
        const d = addDaysIso(pStart, dIdx);
        if (d >= horizonStartIso && d <= horizonEndIso && !recordedPeriodDates.has(d)) {
          predictedPeriodDates.add(d);
        }
      }
    }
  }

  let currentCycleDay: number | null = null;
  if (todayIsoStr && todayIsoStr >= latest.startDate) {
    const diff = diffDaysIso(latest.startDate, todayIsoStr) + 1;
    if (diff >= 1 && diff <= Math.max(60, effectiveCycleLengthDays + 14)) {
      currentCycleDay = diff;
    }
  }

  return {
    recordedPeriodDates,
    predictedPeriodDates,
    nextPredictedStart,
    nextPredictedEnd,
    effectiveCycleLengthDays,
    effectivePeriodLengthDays,
    currentCycleDay,
  };
}

// ---------- Manual Health Import (JSON & CSV) ----------

export interface ParsedHealthImportResult {
  format: 'json' | 'csv' | 'invalid';
  exercises: Array<Omit<ExerciseLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>>;
  cycles: Array<Omit<MenstrualCycleLog, 'id' | 'version' | 'updatedAt' | 'deletedAt'>>;
  skipped: number;
  error?: string;
}

export function parseManualHealthImport(rawText: string): ParsedHealthImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { format: 'invalid', exercises: [], cycles: [], skipped: 0, error: 'Empty input' };
  }

  const exercises: ParsedHealthImportResult['exercises'] = [];
  const cycles: ParsedHealthImportResult['cycles'] = [];
  let skipped = 0;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const pushObj = (rec: Record<string, unknown>) => {
        const typeStr = String(rec.recordType ?? rec.type ?? '').toLowerCase();
        if (typeStr === 'cycle' || typeStr === 'menstrual' || (typeof rec.startDate === 'string' && !rec.activityType)) {
          const startDate = String(rec.startDate ?? rec.date ?? '').slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
            skipped += 1;
            return;
          }
          const rawEnd = typeof rec.endDate === 'string' ? rec.endDate.slice(0, 10) : null;
          const flowRaw = String(rec.flowLevel ?? 'medium').toLowerCase();
          const flowLevel: MenstrualCycleLog['flowLevel'] =
            flowRaw === 'spotting' || flowRaw === 'light' || flowRaw === 'medium' || flowRaw === 'heavy'
              ? flowRaw
              : 'medium';
          cycles.push({
            startDate,
            endDate: rawEnd && /^\d{4}-\d{2}-\d{2}$/.test(rawEnd) ? rawEnd : null,
            flowLevel,
            symptoms: Array.isArray(rec.symptoms) ? rec.symptoms.map(String) : [],
            notes: typeof rec.notes === 'string' ? rec.notes : '',
            source: 'import',
          });
          return;
        }
        const date = String(rec.date ?? rec.startDate ?? '').slice(0, 10);
        const activityType = String(rec.activityType ?? rec.activity ?? rec.workoutType ?? '').trim();
        const dur = Number(rec.durationMinutes ?? rec.duration ?? 0);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !activityType || !Number.isFinite(dur) || dur <= 0) {
          skipped += 1;
          return;
        }
        const intRaw = String(rec.intensity ?? 'moderate').toLowerCase();
        const intensity: ExerciseLog['intensity'] =
          intRaw === 'low' || intRaw === 'moderate' || intRaw === 'vigorous' ? intRaw : 'moderate';
        exercises.push({
          date,
          activityType,
          durationMinutes: Math.min(1440, Math.round(dur)),
          intensity,
          distanceKm: typeof rec.distanceKm === 'number' && rec.distanceKm >= 0 ? rec.distanceKm : null,
          calories: typeof rec.calories === 'number' && rec.calories >= 0 ? Math.round(rec.calories) : null,
          notes: typeof rec.notes === 'string' ? rec.notes : '',
          source: 'import',
        });
      };

      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') pushObj(item as Record<string, unknown>);
          else skipped += 1;
        }
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.exercises) || Array.isArray(obj.workouts) || Array.isArray(obj.cycles)) {
          for (const item of [...(Array.isArray(obj.exercises) ? obj.exercises : []), ...(Array.isArray(obj.workouts) ? obj.workouts : [])]) {
            if (item && typeof item === 'object') pushObj(item as Record<string, unknown>);
          }
          for (const item of Array.isArray(obj.cycles) ? obj.cycles : []) {
            if (item && typeof item === 'object') pushObj({ ...(item as Record<string, unknown>), recordType: 'cycle' });
          }
        } else {
          pushObj(obj);
        }
      }
      return { format: 'json', exercises, cycles, skipped };
    } catch {
      return { format: 'invalid', exercises: [], cycles: [], skipped: 0, error: 'Invalid JSON syntax' };
    }
  }

  // CSV parsing: header row supported (date,activity,durationMinutes,intensity,distanceKm,calories,notes)
  // or cycle CSV (startDate,endDate,flowLevel,notes)
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) {
    return { format: 'invalid', exercises: [], cycles: [], skipped: 0, error: 'No CSV rows' };
  }
  const splitCsv = (line: string) => line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
  const firstCols = splitCsv(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCols.some((c) => ['date', 'startdate', 'activity', 'activitytype', 'duration', 'durationminutes', 'flowlevel'].includes(c));
  const dataLines = hasHeader ? lines.slice(1) : lines;
  const isCycleCsv = hasHeader && (firstCols.includes('flowlevel') || firstCols.includes('startdate'));

  for (const line of dataLines) {
    const cols = splitCsv(line);
    if (isCycleCsv || (cols.length >= 3 && ['spotting', 'light', 'medium', 'heavy'].includes((cols[2] || '').toLowerCase()))) {
      const startDate = (cols[0] || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        skipped += 1;
        continue;
      }
      const endDate = (cols[1] || '').slice(0, 10);
      const flowRaw = (cols[2] || 'medium').toLowerCase();
      const flowLevel: MenstrualCycleLog['flowLevel'] =
        flowRaw === 'spotting' || flowRaw === 'light' || flowRaw === 'medium' || flowRaw === 'heavy'
          ? flowRaw
          : 'medium';
      cycles.push({
        startDate,
        endDate: /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : null,
        flowLevel,
        symptoms: [],
        notes: cols[3] || '',
        source: 'import',
      });
    } else {
      const date = (cols[0] || '').slice(0, 10);
      const activityType = cols[1] || '';
      const dur = Number(cols[2] || 0);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !activityType || !Number.isFinite(dur) || dur <= 0) {
        skipped += 1;
        continue;
      }
      const intRaw = (cols[3] || 'moderate').toLowerCase();
      const intensity: ExerciseLog['intensity'] =
        intRaw === 'low' || intRaw === 'moderate' || intRaw === 'vigorous' ? intRaw : 'moderate';
      const dist = cols[4] ? Number(cols[4]) : NaN;
      const cals = cols[5] ? Number(cols[5]) : NaN;
      exercises.push({
        date,
        activityType,
        durationMinutes: Math.min(1440, Math.round(dur)),
        intensity,
        distanceKm: Number.isFinite(dist) && dist >= 0 ? dist : null,
        calories: Number.isFinite(cals) && cals >= 0 ? Math.round(cals) : null,
        notes: cols[6] || '',
        source: 'import',
      });
    }
  }

  return { format: 'csv', exercises, cycles, skipped };
}

// ---------- Personal Analytics Aggregator ----------

export interface AnalyticsPeriodSummary {
  startIso: string;
  endIso: string;
  completedTasks: number;
  pendingTasks: number;
  wontDoTasks: number;
  completionRate: number;
  focusMinutes: number;
  focusSessionsCount: number;
  estimatedMinutes: number;
  actualMinutes: number;
  dailySeries: Array<{ date: string; completed: number; focusMinutes: number }>;
  hourlyDistribution: number[]; // length 24
  topProjects: Array<{ id: string; title: string; color: string; completed: number; focusMinutes: number }>;
  medicationAdherenceRate: number;
  medicationTakenCount: number;
  medicationTotalLogged: number;
  healthSummary: {
    exerciseMinutes: number;
    exerciseSessions: number;
    cycleLogsCount: number;
  };
  financeSummary: {
    reportingCurrency: CurrencyCode;
    totalIncome: number;
    totalExpenses: number;
    netBalance: number;
    savingsRate: number;
  };
  habitsSummary: {
    activeHabitsCount: number;
    completionsInPeriod: number;
    averageRate: number;
  };
  projectsSummary: {
    activeCount: number;
    completedCount: number;
  };
}

export function computeAnalyticsSummary(
  store: DaylineStore,
  startIso: string,
  endIso: string
): AnalyticsPeriodSummary {
  const validTasks = store.tasks.filter((t) => !t.deletedAt && !t.archivedAt);
  const periodTasks = validTasks.filter(
    (t) => t.scheduledDate && t.scheduledDate >= startIso && t.scheduledDate <= endIso
  );

  const completedTasks = periodTasks.filter((t) => t.status === 'done').length;
  const pendingTasks = periodTasks.filter((t) => t.status === 'pending').length;
  const wontDoTasks = periodTasks.filter((t) => t.status === 'wont_do').length;
  const denom = completedTasks + pendingTasks;
  const completionRate = denom > 0 ? Math.round((completedTasks / denom) * 100) : 0;

  const estimatedMinutes = periodTasks.reduce((s, t) => s + (t.estimatedMinutes || 0), 0);
  const actualMinutes = periodTasks.reduce((s, t) => s + (t.actualMinutes || 0), 0);

  const validFocus = store.focusSessions.filter(
    (f) => !f.deletedAt && f.startedAt.slice(0, 10) >= startIso && f.startedAt.slice(0, 10) <= endIso
  );
  const focusMinutes = validFocus.reduce((s, f) => s + f.durationMinutes, 0);

  const days = Math.max(0, Math.min(366, diffDaysIso(startIso, endIso)));
  const dailySeries: Array<{ date: string; completed: number; focusMinutes: number }> = [];
  const sampleDays = Math.min(days, 92);
  for (let i = 0; i <= sampleDays; i++) {
    const d = addDaysIso(startIso, i);
    const doneDay = periodTasks.filter((t) => t.scheduledDate === d && t.status === 'done').length;
    const focDay = validFocus
      .filter((f) => f.startedAt.slice(0, 10) === d)
      .reduce((s, f) => s + f.durationMinutes, 0);
    dailySeries.push({ date: d, completed: doneDay, focusMinutes: focDay });
  }

  const hourlyDistribution = Array.from({ length: 24 }, () => 0);
  for (const f of validFocus) {
    const hr = new Date(f.startedAt).getHours();
    if (hr >= 0 && hr < 24) hourlyDistribution[hr] += f.durationMinutes;
  }
  for (const t of periodTasks) {
    if (t.status === 'done' && t.startTime) {
      const hr = parseInt(t.startTime.slice(0, 2), 10);
      if (hr >= 0 && hr < 24) hourlyDistribution[hr] += Math.max(15, t.estimatedMinutes || 30);
    }
  }

  const topProjects = store.projects
    .filter((p) => !p.deletedAt)
    .map((p) => {
      const pTasks = periodTasks.filter((t) => t.projectId === p.id);
      const pTaskIds = new Set(pTasks.map((t) => t.id));
      const pFocus = validFocus
        .filter((f) => f.taskId && pTaskIds.has(f.taskId))
        .reduce((s, f) => s + f.durationMinutes, 0);
      return {
        id: p.id,
        title: p.title,
        color: p.color,
        completed: pTasks.filter((t) => t.status === 'done').length,
        focusMinutes: pFocus,
      };
    })
    .filter((x) => x.completed > 0 || x.focusMinutes > 0)
    .sort((a, b) => b.completed + b.focusMinutes / 30 - (a.completed + a.focusMinutes / 30))
    .slice(0, 6);

  const medLogs = store.medicationLogs.filter(
    (m) => !m.deletedAt && m.date >= startIso && m.date <= endIso
  );
  const medicationTakenCount = medLogs.filter((m) => m.status === 'taken').length;
  const medicationTotalLogged = medLogs.length;
  const medicationAdherenceRate =
    medicationTotalLogged > 0 ? Math.round((medicationTakenCount / medicationTotalLogged) * 100) : 100;

  // Health metrics computed independently so Health records never penalize Productivity scores
  const periodExercises = (store.exerciseLogs ?? []).filter(
    (ex) => !ex.deletedAt && ex.date >= startIso && ex.date <= endIso
  );
  const exerciseMinutes = periodExercises.reduce((s, ex) => s + ex.durationMinutes, 0);
  const cycleLogsCount = (store.menstrualCycles ?? []).filter(
    (cy) => !cy.deletedAt && cy.startDate >= startIso && cy.startDate <= endIso
  ).length;

  // Finance period summary
  const reportingCurrency = store.moneySettings.reportingCurrency ?? store.moneySettings.currency;
  const rates = store.moneySettings.exchangeRates;
  const periodMoney = store.moneyEntries.filter(
    (m) => !m.deletedAt && m.confirmed !== false && m.kind !== 'scheduled' && m.kind !== 'transfer' && m.date >= startIso && m.date <= endIso
  );
  let totalIncome = 0;
  let totalExpenses = 0;
  for (const m of periodMoney) {
    const converted = convertCurrencyAmount(m.amount, m.currency ?? store.moneySettings.currency, reportingCurrency, rates);
    if (m.kind === 'income') totalIncome += converted;
    else totalExpenses += converted;
  }
  const netBalance = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? Math.round(((totalIncome - totalExpenses) / totalIncome) * 100) : 0;

  // Habits summary
  const activeHabits = store.habits.filter((h) => !h.deletedAt && !h.archivedAt);
  const completionsInPeriod = store.habitLogs.filter(
    (l) => !l.deletedAt && l.completed && !l.isRestDay && l.date >= startIso && l.date <= endIso
  ).length;
  const avgHabitRate =
    activeHabits.length > 0
      ? Math.round(
          activeHabits.reduce((sum, h) => sum + computeHabitStats(h, store.habitLogs, endIso).completionRate30Days, 0) /
            activeHabits.length
        )
      : 0;

  const activeProjectsCount = store.projects.filter((p) => !p.deletedAt && p.status === 'active').length;
  const completedProjectsCount = store.projects.filter((p) => !p.deletedAt && p.status === 'completed').length;

  return {
    startIso,
    endIso,
    completedTasks,
    pendingTasks,
    wontDoTasks,
    completionRate,
    focusMinutes,
    focusSessionsCount: validFocus.length,
    estimatedMinutes,
    actualMinutes,
    dailySeries,
    hourlyDistribution,
    topProjects,
    medicationAdherenceRate,
    medicationTakenCount,
    medicationTotalLogged,
    healthSummary: {
      exerciseMinutes,
      exerciseSessions: periodExercises.length,
      cycleLogsCount,
    },
    financeSummary: {
      reportingCurrency,
      totalIncome: Math.round(totalIncome * 100) / 100,
      totalExpenses: Math.round(totalExpenses * 100) / 100,
      netBalance: Math.round(netBalance * 100) / 100,
      savingsRate,
    },
    habitsSummary: {
      activeHabitsCount: activeHabits.length,
      completionsInPeriod,
      averageRate: avgHabitRate,
    },
    projectsSummary: {
      activeCount: activeProjectsCount,
      completedCount: completedProjectsCount,
    },
  };
}



