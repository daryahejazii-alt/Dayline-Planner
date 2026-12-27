import {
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
  isoToSolarHijri,
  parseIsoDate,
  solarHijriToIso,
  stepMonthIso,
  toIsoDate,
} from './calendar';
import {
  CURRENCY_META,
  DEFAULT_BUDGET_CATEGORIES,
  DEFAULT_USD_EXCHANGE_RATES,
  computeAccountBalances,
  convertCurrencyAmount,
  fromMinorUnits,
  resolveBudgetCategoryColor,
  toMinorUnits,
} from './planner';
import type {
  AppLanguage,
  BudgetCategory,
  CalendarSystem,
  CurrencyCode,
  DaylineStore,
  FinancialAccount,
  MoneyEntry,
  MoneyOverviewWidgetConfig,
  MoneyOverviewWidgetId,
  MoneySettings,
  SavingsGoal,
  Subscription,
} from '../schema/dayline';

export const PRIVACY_MASK = '••••';

export const DEFAULT_MONEY_OVERVIEW_WIDGETS: MoneyOverviewWidgetConfig[] = [
  { id: 'summary', visible: true, order: 0 },
  { id: 'quick_actions', visible: true, order: 1 },
  { id: 'budget', visible: true, order: 2 },
  { id: 'spending', visible: true, order: 3 },
  { id: 'recent_transactions', visible: true, order: 4 },
];

export const MONEY_SEMANTIC_PALETTE = [
  '#80B5EF', // Sky blue (Food / Primary)
  '#B9A5E8', // Lavender (Shopping)
  '#A7C78B', // Sage green (Education)
  '#E8C46E', // Warm amber (Transport)
  '#E5A18B', // Terracotta peach (Other / Housing)
  '#6CB8AE', // Teal (Health)
  '#7D8AA8', // Slate (Subscriptions)
];

export function resolveOverviewWidgets(settings: MoneySettings): MoneyOverviewWidgetConfig[] {
  const existing = settings.overviewWidgets ?? [];
  const map = new Map<MoneyOverviewWidgetId, MoneyOverviewWidgetConfig>();
  for (const w of existing) map.set(w.id, w);
  DEFAULT_MONEY_OVERVIEW_WIDGETS.forEach((def, idx) => {
    if (!map.has(def.id)) {
      map.set(def.id, { ...def, order: existing.length + idx });
    }
  });
  return Array.from(map.values()).sort((a, b) => a.order - b.order);
}

export function isPrivacyModeEnabled(settings: MoneySettings): boolean {
  return Boolean(settings.privacy?.enabled);
}

export function maskMoneyDisplay(
  formatted: string,
  settings: MoneySettings,
  scope: 'balance' | 'amount' | 'chart' = 'amount'
): string {
  if (!settings.privacy?.enabled) return formatted;
  if (scope === 'balance' && settings.privacy.hideBalances === false) return formatted;
  if (scope === 'amount' && settings.privacy.hideAmounts === false) return formatted;
  if (scope === 'chart' && settings.privacy.hideChartValues === false) return formatted;
  return PRIVACY_MASK;
}

export function isConversionRateAvailable(
  fromCur: CurrencyCode,
  toCur: CurrencyCode,
  rates?: Record<string, number>
): boolean {
  if (fromCur === toCur) return true;
  const merged = { ...DEFAULT_USD_EXCHANGE_RATES, ...(rates ?? {}) };
  const fromRate = merged[fromCur];
  const toRate = merged[toCur];
  return Number.isFinite(fromRate) && fromRate > 0 && Number.isFinite(toRate) && toRate > 0;
}

export interface MoneyPeriodBounds {
  periodType: 'monthly' | 'weekly' | 'custom';
  start: string;
  end: string;
  label: string;
  prevAnchor: string;
  nextAnchor: string;
  prevStart: string;
  prevEnd: string;
}

export function resolveMoneyPeriodBounds(
  anchorIso: string,
  settings: MoneySettings,
  calendarSystem: CalendarSystem,
  firstDayOfWeek: 'saturday' | 'monday',
  lang: AppLanguage,
  digitStyle: 'persian' | 'latin'
): MoneyPeriodBounds {
  const periodType = settings.periodType ?? 'monthly';

  if (periodType === 'custom' && settings.budgetStart && settings.budgetEnd && settings.budgetEnd >= settings.budgetStart) {
    const start = settings.budgetStart;
    const end = settings.budgetEnd;
    const spanDays = Math.max(1, diffDaysIso(start, end) + 1);
    const prevEnd = addDaysIso(start, -1);
    const prevStart = addDaysIso(prevEnd, -(spanDays - 1));
    const label = `${formatDateLabel(start, calendarSystem, digitStyle, false, lang)} – ${formatDateLabel(end, calendarSystem, digitStyle, true, lang)}`;
    return {
      periodType: 'custom',
      start,
      end,
      label,
      prevAnchor: addDaysIso(anchorIso, -spanDays),
      nextAnchor: addDaysIso(anchorIso, spanDays),
      prevStart,
      prevEnd,
    };
  }

  if (periodType === 'weekly') {
    const start = getWeekStartIso(anchorIso, firstDayOfWeek);
    const end = addDaysIso(start, 6);
    const prevStart = addDaysIso(start, -7);
    const prevEnd = addDaysIso(start, -1);
    const label = `${formatDateLabel(start, calendarSystem, digitStyle, false, lang)} – ${formatDateLabel(end, calendarSystem, digitStyle, true, lang)}`;
    return {
      periodType: 'weekly',
      start,
      end,
      label,
      prevAnchor: addDaysIso(anchorIso, -7),
      nextAnchor: addDaysIso(anchorIso, 7),
      prevStart,
      prevEnd,
    };
  }

  // Monthly (supports both Gregorian & Solar Hijri)
  if (calendarSystem === 'solar_hijri') {
    const sh = isoToSolarHijri(anchorIso);
    const len = getSolarHijriMonthLength(sh.jy, sh.jm);
    const start = solarHijriToIso(sh.jy, sh.jm, 1);
    const end = solarHijriToIso(sh.jy, sh.jm, len);
    const prevAnchor = stepMonthIso(anchorIso, 'solar_hijri', -1);
    const nextAnchor = stepMonthIso(anchorIso, 'solar_hijri', 1);
    const prevSh = isoToSolarHijri(prevAnchor);
    const prevLen = getSolarHijriMonthLength(prevSh.jy, prevSh.jm);
    const prevStart = solarHijriToIso(prevSh.jy, prevSh.jm, 1);
    const prevEnd = solarHijriToIso(prevSh.jy, prevSh.jm, prevLen);
    const mName = lang === 'fa' ? SOLAR_HIJRI_MONTHS[sh.jm - 1] : SOLAR_HIJRI_MONTHS_EN[sh.jm - 1];
    return {
      periodType: 'monthly',
      start,
      end,
      label: formatDigits(`${mName} ${sh.jy}`, digitStyle),
      prevAnchor,
      nextAnchor,
      prevStart,
      prevEnd,
    };
  }

  const g = parseIsoDate(anchorIso);
  const len = getGregorianMonthLength(g.gy, g.gm);
  const start = toIsoDate(g.gy, g.gm, 1);
  const end = toIsoDate(g.gy, g.gm, len);
  const prevAnchor = stepMonthIso(anchorIso, 'gregorian', -1);
  const nextAnchor = stepMonthIso(anchorIso, 'gregorian', 1);
  const prevG = parseIsoDate(prevAnchor);
  const prevLen = getGregorianMonthLength(prevG.gy, prevG.gm);
  const prevStart = toIsoDate(prevG.gy, prevG.gm, 1);
  const prevEnd = toIsoDate(prevG.gy, prevG.gm, prevLen);
  const mName = lang === 'fa' ? GREGORIAN_MONTHS_FA[g.gm - 1] : GREGORIAN_MONTHS_EN_FULL[g.gm - 1];
  return {
    periodType: 'monthly',
    start,
    end,
    label: formatDigits(`${mName} ${g.gy}`, digitStyle),
    prevAnchor,
    nextAnchor,
    prevStart,
    prevEnd,
  };
}

export interface CategoryBudgetStatus {
  id: string;
  name: string;
  color: string;
  limit: number;
  rollover: number;
  effectiveLimit: number;
  spent: number;
  remaining: number;
  spentPct: number;
  allocationSharePct: number;
  overBudget: boolean;
  subcategories: string[];
}

export interface MoneyOverviewMetrics {
  reportingCurrency: CurrencyCode;
  period: MoneyPeriodBounds;
  totalDays: number;
  remainingDays: number;
  daysProgressPct: number;
  hasSetupData: boolean;
  hasMissingConversionRate: boolean;
  totalBalance: number;
  liquidBalance: number;
  reservedFunds: number;
  unpaidObligations: number;
  periodIncome: number;
  periodExpenses: number;
  periodFixed: number;
  periodVariable: number;
  periodTransfers: number;
  overallBudget: number;
  budgetRemaining: number;
  budgetUsedPct: number;
  availableToSpend: number;
  dailyAllowance: number;
  availableFormulaUsed: 'constrained_by_budget_and_cash' | 'cash_minus_reserves_and_bills' | 'budget_remaining' | 'setup_needed';
  totalCategoryAllocations: number;
  allocationExceedsOverall: boolean;
  categories: CategoryBudgetStatus[];
  spendingBreakdown: CategoryBudgetStatus[];
  periodEntries: MoneyEntry[];
  recentEntries: MoneyEntry[];
  upcomingObligations: Array<{
    id: string;
    source: 'entry' | 'subscription';
    title: string;
    amount: number;
    currency: CurrencyCode;
    dueDate: string;
    category: string;
  }>;
  status: 'healthy' | 'low' | 'over';
}

export function resolveCategoryPaletteColor(cat: BudgetCategory, idx: number, allCategories: BudgetCategory[]): string {
  if (cat.color && cat.color !== '#142D50') return cat.color;
  const fallback = resolveBudgetCategoryColor(cat.name, allCategories);
  return fallback || MONEY_SEMANTIC_PALETTE[idx % MONEY_SEMANTIC_PALETTE.length];
}

export function computeMoneyOverviewMetrics(
  store: Pick<DaylineStore, 'moneySettings' | 'moneyEntries' | 'financialAccounts' | 'subscriptions' | 'savingsGoals' | 'preferences'>,
  period: MoneyPeriodBounds,
  todayIsoStr: string
): MoneyOverviewMetrics {
  const settings = store.moneySettings;
  const baseCurrency = settings.currency;
  const reportingCurrency = settings.reportingCurrency ?? baseCurrency;
  const rates = settings.exchangeRates;

  let hasMissingConversionRate = !isConversionRateAvailable(baseCurrency, reportingCurrency, rates);

  const toReportingMinor = (amount: number, cur: CurrencyCode): number => {
    if (!isConversionRateAvailable(cur, reportingCurrency, rates)) {
      hasMissingConversionRate = true;
      return 0;
    }
    const conv = convertCurrencyAmount(amount, cur, reportingCurrency, rates);
    return toMinorUnits(conv, reportingCurrency);
  };

  const totalDays = Math.max(1, diffDaysIso(period.start, period.end) + 1);
  const remainingDays =
    todayIsoStr > period.end
      ? 1
      : todayIsoStr < period.start
        ? totalDays
        : Math.max(1, diffDaysIso(todayIsoStr, period.end) + 1);
  const daysElapsed = Math.max(0, totalDays - remainingDays);
  const daysProgressPct = Math.max(0, Math.min(100, Math.round(((totalDays - remainingDays) / totalDays) * 100) || (daysElapsed === 0 ? 15 : 100)));

  // Active accounts & balances
  const allActiveAccounts = store.financialAccounts.filter((a) => !a.deletedAt && !a.archivedAt);
  const balances = computeAccountBalances(store.financialAccounts, store.moneyEntries, baseCurrency, rates);
  const balanceByAccId = new Map(balances.map((b) => [b.account.id, b.balance]));

  let totalBalanceMinor = 0;
  let liquidBalanceMinor = 0;
  for (const acc of allActiveAccounts) {
    const bal = balanceByAccId.get(acc.id) ?? acc.initialBalance;
    const minor = toReportingMinor(bal, acc.currency);
    totalBalanceMinor += minor;
    if (acc.accountType === 'cash' || acc.accountType === 'bank' || acc.accountType === 'card') {
      liquidBalanceMinor += minor;
    }
  }

  // Virtual reserves / savings goal allocations without double-counting account reserves
  const activeGoals = store.savingsGoals.filter((g) => !g.deletedAt);
  const goalReservedByAcc = new Map<string, number>();
  let unlinkedGoalReserveMinor = 0;
  for (const g of activeGoals) {
    const gMinor = toReportingMinor(Math.max(0, g.currentAmount), g.currency);
    if (g.accountId && allActiveAccounts.some((a) => a.id === g.accountId)) {
      goalReservedByAcc.set(g.accountId, (goalReservedByAcc.get(g.accountId) ?? 0) + gMinor);
    } else {
      unlinkedGoalReserveMinor += gMinor;
    }
  }
  let reservedFundsMinor = unlinkedGoalReserveMinor;
  for (const acc of allActiveAccounts) {
    const explicitMinor = toReportingMinor(Math.max(0, acc.reservedAmount ?? 0), acc.currency);
    const linkedGoalsMinor = goalReservedByAcc.get(acc.id) ?? 0;
    reservedFundsMinor += Math.max(explicitMinor, linkedGoalsMinor);
  }

  // Filter period entries
  const activeEntries = store.moneyEntries.filter((e) => !e.deletedAt);
  const periodEntries = activeEntries
    .filter((e) => {
      if (e.recurringMonthly && e.kind === 'fixed' && e.date <= period.end) return true;
      const targetDate = e.kind === 'scheduled' ? e.dueDate || e.date : e.date;
      return targetDate >= period.start && targetDate <= period.end;
    })
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.updatedAt.localeCompare(a.updatedAt);
    });

  const confirmedEntries = periodEntries.filter((e) => e.kind !== 'scheduled' && e.confirmed !== false);

  // Refund tracking
  const refundByTargetId = new Map<string, number>();
  for (const e of confirmedEntries) {
    if (e.kind === 'income' && e.refundOfId) {
      const m = toReportingMinor(e.amount, e.currency ?? baseCurrency);
      refundByTargetId.set(e.refundOfId, (refundByTargetId.get(e.refundOfId) ?? 0) + m);
    }
  }

  let periodIncomeMinor = 0;
  let periodFixedMinor = 0;
  let periodVariableMinor = 0;
  let periodTransfersMinor = 0;

  for (const e of confirmedEntries) {
    const m = toReportingMinor(e.amount, e.currency ?? baseCurrency);
    if (e.kind === 'income' && !e.refundOfId) {
      periodIncomeMinor += m;
    } else if (e.kind === 'fixed') {
      periodFixedMinor += Math.max(0, m - (refundByTargetId.get(e.id) ?? 0));
    } else if (e.kind === 'variable') {
      periodVariableMinor += Math.max(0, m - (refundByTargetId.get(e.id) ?? 0));
    } else if (e.kind === 'transfer') {
      periodTransfersMinor += m;
    }
  }
  const periodExpensesMinor = Math.max(0, periodFixedMinor + periodVariableMinor);

  // Upcoming unpaid obligations in period (pending scheduled entries + active subscriptions due in period)
  const scheduledPendingEntries = periodEntries.filter(
    (e) => e.kind === 'scheduled' || e.confirmed === false
  );
  const upcomingObligations: MoneyOverviewMetrics['upcomingObligations'] = [];
  const seenObligationKeys = new Set<string>();
  let unpaidObligationsMinor = 0;

  for (const e of scheduledPendingEntries) {
    const due = e.dueDate || e.date;
    if (due <= period.end) {
      unpaidObligationsMinor += toReportingMinor(e.amount, e.currency ?? baseCurrency);
      seenObligationKeys.add(`${e.title.trim().toLowerCase()}|${due}`);
      upcomingObligations.push({
        id: e.id,
        source: 'entry',
        title: e.title,
        amount: e.amount,
        currency: e.currency ?? baseCurrency,
        dueDate: due,
        category: e.category,
      });
    }
  }

  for (const sub of store.subscriptions) {
    if (sub.deletedAt || !sub.active) continue;
    if (sub.nextBillingDate >= period.start && sub.nextBillingDate <= period.end) {
      const dedupKey = `${sub.title.trim().toLowerCase()}|${sub.nextBillingDate}`;
      if (seenObligationKeys.has(dedupKey)) continue;
      unpaidObligationsMinor += toReportingMinor(sub.amount, sub.currency);
      upcomingObligations.push({
        id: sub.id,
        source: 'subscription',
        title: sub.title,
        amount: sub.amount,
        currency: sub.currency,
        dueDate: sub.nextBillingDate,
        category: sub.category,
      });
    }
  }
  upcomingObligations.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // Budget Pool & Category Limits
  const rawMonthlyBudget = Math.max(0, Number(settings.monthlyBudget) || 0);
  const rolloverAddon = settings.rolloverEnabled ? Number(settings.rolloverBalance ?? 0) : 0;
  const overallBudgetMinor = Math.max(0, toReportingMinor(rawMonthlyBudget + rolloverAddon, baseCurrency));

  const configuredCategories = settings.categories.length > 0 ? settings.categories : DEFAULT_BUDGET_CATEGORIES;
  const spentByCatMinor = new Map<string, number>();
  for (const e of confirmedEntries) {
    if (e.kind !== 'fixed' && e.kind !== 'variable') continue;
    const key = (e.category?.trim() || 'General').toLowerCase();
    const netMinor = Math.max(0, toReportingMinor(e.amount, e.currency ?? baseCurrency) - (refundByTargetId.get(e.id) ?? 0));
    spentByCatMinor.set(key, (spentByCatMinor.get(key) ?? 0) + netMinor);
  }

  let totalCategoryAllocMinor = 0;
  const knownKeys = new Set<string>();
  const categories: CategoryBudgetStatus[] = configuredCategories.map((cat, idx) => {
    const key = cat.name.trim().toLowerCase();
    knownKeys.add(key);
    const limitMinor = toReportingMinor(Math.max(0, cat.monthlyLimit ?? 0), baseCurrency);
    const catRolloverMinor = settings.rolloverEnabled
      ? toReportingMinor(Math.max(0, cat.rolloverBalance ?? 0), baseCurrency)
      : 0;
    const effectiveLimitMinor = limitMinor + catRolloverMinor;
    totalCategoryAllocMinor += effectiveLimitMinor;
    const spentMinor = spentByCatMinor.get(key) ?? 0;
    const spent = fromMinorUnits(spentMinor, reportingCurrency);
    const limit = fromMinorUnits(limitMinor, reportingCurrency);
    const effectiveLimit = fromMinorUnits(effectiveLimitMinor, reportingCurrency);
    const remaining = fromMinorUnits(effectiveLimitMinor - spentMinor, reportingCurrency);
    const spentPct = effectiveLimitMinor > 0 ? Math.round((spentMinor / effectiveLimitMinor) * 100) : 0;
    return {
      id: cat.id,
      name: cat.name,
      color: resolveCategoryPaletteColor(cat, idx, configuredCategories),
      limit,
      rollover: fromMinorUnits(catRolloverMinor, reportingCurrency),
      effectiveLimit,
      spent,
      remaining,
      spentPct,
      allocationSharePct: 0,
      overBudget: effectiveLimitMinor > 0 && spentMinor > effectiveLimitMinor,
      subcategories: cat.subcategories ?? [],
    };
  });

  // Add ad-hoc categories present in transactions that aren't in settings.categories
  for (const [key, spentMinor] of spentByCatMinor.entries()) {
    if (!knownKeys.has(key) && spentMinor > 0) {
      const sampleEntry = confirmedEntries.find((e) => (e.category?.trim() || 'General').toLowerCase() === key);
      const label = sampleEntry?.category?.trim() || 'Other';
      const idx = categories.length;
      categories.push({
        id: `adhoc-${key}`,
        name: label,
        color: resolveBudgetCategoryColor(label, configuredCategories) || MONEY_SEMANTIC_PALETTE[idx % MONEY_SEMANTIC_PALETTE.length],
        limit: 0,
        rollover: 0,
        effectiveLimit: 0,
        spent: fromMinorUnits(spentMinor, reportingCurrency),
        remaining: 0,
        spentPct: 0,
        allocationSharePct: 0,
        overBudget: false,
        subcategories: [],
      });
    }
  }

  const allocationDenominatorMinor = Math.max(overallBudgetMinor, totalCategoryAllocMinor, 1);
  for (const cat of categories) {
    const effMinor = toReportingMinor(cat.effectiveLimit, reportingCurrency);
    cat.allocationSharePct = effMinor > 0 ? Math.round((effMinor / allocationDenominatorMinor) * 1000) / 10 : 0;
  }

  const spendingBreakdown = [...categories]
    .filter((c) => c.spent > 0)
    .sort((a, b) => b.spent - a.spent);

  const budgetPoolMinor = overallBudgetMinor > 0 ? overallBudgetMinor : periodIncomeMinor;
  const budgetRemainingMinor = budgetPoolMinor - periodExpensesMinor;
  const budgetUsedPct = budgetPoolMinor > 0 ? Math.round((periodExpensesMinor / budgetPoolMinor) * 100) : 0;

  // Safe Available-to-Spend calculation without double counting
  const hasAccounts = allActiveAccounts.length > 0;
  const hasBudget = overallBudgetMinor > 0;
  const hasAnyEntries = periodEntries.length > 0;
  const hasSetupData = hasAccounts || hasBudget || hasAnyEntries;

  let availableToSpendMinor = 0;
  let availableFormulaUsed: MoneyOverviewMetrics['availableFormulaUsed'] = 'setup_needed';

  if (hasSetupData) {
    const liquidAfterReservesAndBills = liquidBalanceMinor - reservedFundsMinor - unpaidObligationsMinor;
    const budgetAfterExpensesAndBills = budgetPoolMinor - periodExpensesMinor - unpaidObligationsMinor;

    if (hasAccounts && hasBudget) {
      availableToSpendMinor = Math.min(liquidAfterReservesAndBills, budgetAfterExpensesAndBills);
      availableFormulaUsed = 'constrained_by_budget_and_cash';
    } else if (hasAccounts) {
      availableToSpendMinor = liquidAfterReservesAndBills;
      availableFormulaUsed = 'cash_minus_reserves_and_bills';
    } else {
      availableToSpendMinor = budgetAfterExpensesAndBills;
      availableFormulaUsed = 'budget_remaining';
    }
  }

  const totalBalance = fromMinorUnits(totalBalanceMinor, reportingCurrency);
  const liquidBalance = fromMinorUnits(liquidBalanceMinor, reportingCurrency);
  const reservedFunds = fromMinorUnits(reservedFundsMinor, reportingCurrency);
  const unpaidObligations = fromMinorUnits(unpaidObligationsMinor, reportingCurrency);
  const periodIncome = fromMinorUnits(periodIncomeMinor, reportingCurrency);
  const periodExpenses = fromMinorUnits(periodExpensesMinor, reportingCurrency);
  const periodFixed = fromMinorUnits(periodFixedMinor, reportingCurrency);
  const periodVariable = fromMinorUnits(periodVariableMinor, reportingCurrency);
  const periodTransfers = fromMinorUnits(periodTransfersMinor, reportingCurrency);
  const overallBudget = fromMinorUnits(overallBudgetMinor, reportingCurrency);
  const budgetRemaining = fromMinorUnits(budgetRemainingMinor, reportingCurrency);
  const availableToSpend = fromMinorUnits(availableToSpendMinor, reportingCurrency);
  const dailyAllowance = availableToSpend > 0 ? Math.round((availableToSpend / remainingDays) * 100) / 100 : 0;
  const totalCategoryAllocations = fromMinorUnits(totalCategoryAllocMinor, reportingCurrency);
  const allocationExceedsOverall = overallBudgetMinor > 0 && totalCategoryAllocMinor > overallBudgetMinor;

  const recentEntries = periodEntries
    .filter((e) => e.kind !== 'adjustment')
    .slice(0, 5);

  const status: MoneyOverviewMetrics['status'] =
    availableToSpendMinor < 0 || budgetRemainingMinor < 0
      ? 'over'
      : budgetPoolMinor > 0 && budgetRemainingMinor / budgetPoolMinor < 0.2
        ? 'low'
        : 'healthy';

  return {
    reportingCurrency,
    period,
    totalDays,
    remainingDays,
    daysProgressPct,
    hasSetupData,
    hasMissingConversionRate,
    totalBalance,
    liquidBalance,
    reservedFunds,
    unpaidObligations,
    periodIncome,
    periodExpenses,
    periodFixed,
    periodVariable,
    periodTransfers,
    overallBudget,
    budgetRemaining,
    budgetUsedPct,
    availableToSpend,
    dailyAllowance,
    availableFormulaUsed,
    totalCategoryAllocations,
    allocationExceedsOverall,
    categories,
    spendingBreakdown,
    periodEntries,
    recentEntries,
    upcomingObligations,
    status,
  };
}

export interface MoneyActivityFilter {
  query: string;
  startDate: string | null;
  endDate: string | null;
  selectedDay: string | null;
  accountId: string;
  category: string;
  kind: 'all' | 'income' | 'expense' | 'fixed' | 'variable' | 'transfer' | 'scheduled' | 'adjustment';
}

export function filterMoneyEntries(entries: MoneyEntry[], filter: MoneyActivityFilter): MoneyEntry[] {
  const q = filter.query.trim().toLowerCase();
  return entries
    .filter((e) => {
      if (e.deletedAt) return false;
      const effDate = e.kind === 'scheduled' ? e.dueDate || e.date : e.date;
      if (filter.selectedDay && effDate !== filter.selectedDay) return false;
      if (filter.startDate && effDate < filter.startDate) return false;
      if (filter.endDate && effDate > filter.endDate) return false;
      if (filter.accountId !== 'all') {
        if (e.accountId !== filter.accountId && e.toAccountId !== filter.accountId) return false;
      }
      if (filter.category !== 'all') {
        if ((e.category || 'General').toLowerCase() !== filter.category.toLowerCase()) return false;
      }
      if (filter.kind === 'expense') {
        if (e.kind !== 'fixed' && e.kind !== 'variable') return false;
      } else if (filter.kind !== 'all' && e.kind !== filter.kind) {
        return false;
      }
      if (q) {
        const match =
          e.title.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          (e.subcategory ?? '').toLowerCase().includes(q) ||
          (e.note ?? '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const da = a.kind === 'scheduled' ? a.dueDate || a.date : a.date;
      const db = b.kind === 'scheduled' ? b.dueDate || b.date : b.date;
      if (db !== da) return db.localeCompare(da);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export interface ActivityComparisonStats {
  currentIncome: number;
  currentExpenses: number;
  currentNet: number;
  previousIncome: number;
  previousExpenses: number;
  previousNet: number;
  expenseDeltaPct: number | null;
  incomeDeltaPct: number | null;
  topCategories: Array<{ name: string; color: string; amount: number; sharePct: number }>;
}

export function computeActivityAnalytics(
  allEntries: MoneyEntry[],
  currentFiltered: MoneyEntry[],
  settings: MoneySettings,
  period: MoneyPeriodBounds
): ActivityComparisonStats {
  const repCur = settings.reportingCurrency ?? settings.currency;
  const toRep = (e: MoneyEntry) =>
    convertCurrencyAmount(e.amount, e.currency ?? settings.currency, repCur, settings.exchangeRates);

  const sumPeriod = (list: MoneyEntry[]) => {
    let income = 0;
    let expenses = 0;
    for (const e of list) {
      if (e.deletedAt || e.confirmed === false || e.kind === 'scheduled' || e.kind === 'transfer' || e.kind === 'adjustment') continue;
      if (e.kind === 'income' && !e.refundOfId) income += toRep(e);
      else if (e.kind === 'fixed' || e.kind === 'variable') expenses += toRep(e);
    }
    return {
      income: Math.round(income * 100) / 100,
      expenses: Math.round(expenses * 100) / 100,
      net: Math.round((income - expenses) * 100) / 100,
    };
  };

  const cur = sumPeriod(currentFiltered);
  const prevEntries = allEntries.filter(
    (e) => !e.deletedAt && e.date >= period.prevStart && e.date <= period.prevEnd
  );
  const prev = sumPeriod(prevEntries);

  const expenseDeltaPct =
    prev.expenses > 0 ? Math.round(((cur.expenses - prev.expenses) / prev.expenses) * 100) : null;
  const incomeDeltaPct =
    prev.income > 0 ? Math.round(((cur.income - prev.income) / prev.income) * 100) : null;

  const byCat = new Map<string, { name: string; amount: number }>();
  for (const e of currentFiltered) {
    if (e.deletedAt || e.confirmed === false || e.kind === 'scheduled' || e.kind === 'transfer' || e.kind === 'adjustment' || e.kind === 'income') continue;
    const cat = e.category?.trim() || 'General';
    const key = cat.toLowerCase();
    const existing = byCat.get(key);
    const val = toRep(e);
    if (existing) existing.amount += val;
    else byCat.set(key, { name: cat, amount: val });
  }
  const configuredCats = settings.categories.length > 0 ? settings.categories : DEFAULT_BUDGET_CATEGORIES;
  const topCategories = Array.from(byCat.values())
    .sort((a, b) => b.amount - a.amount)
    .map((item, idx) => ({
      name: item.name,
      color: resolveBudgetCategoryColor(item.name, configuredCats) || MONEY_SEMANTIC_PALETTE[idx % MONEY_SEMANTIC_PALETTE.length],
      amount: Math.round(item.amount * 100) / 100,
      sharePct: cur.expenses > 0 ? Math.round((item.amount / cur.expenses) * 100) : 0,
    }));

  return {
    currentIncome: cur.income,
    currentExpenses: cur.expenses,
    currentNet: cur.net,
    previousIncome: prev.income,
    previousExpenses: prev.expenses,
    previousNet: prev.net,
    expenseDeltaPct,
    incomeDeltaPct,
    topCategories,
  };
}

export interface WhatIfPurchaseInput {
  amount: number;
  currency: CurrencyCode;
  category: string;
}

export interface WhatIfSimulationResult {
  purchaseAmountReporting: number;
  beforeAvailable: number;
  afterAvailable: number;
  beforeDaily: number;
  afterDaily: number;
  beforeBudgetPct: number;
  afterBudgetPct: number;
  categoryLimit: number;
  categoryBeforeSpent: number;
  categoryAfterSpent: number;
  willExceedOverallBudget: boolean;
  willExceedCategoryLimit: boolean;
  willExhaustAvailableFunds: boolean;
}

export function simulateWhatIfPurchase(
  input: WhatIfPurchaseInput,
  metrics: MoneyOverviewMetrics,
  settings: MoneySettings
): WhatIfSimulationResult {
  const purchaseAmountReporting = Math.max(
    0,
    convertCurrencyAmount(input.amount, input.currency, metrics.reportingCurrency, settings.exchangeRates)
  );
  const beforeAvailable = metrics.availableToSpend;
  const afterAvailable = Math.round((beforeAvailable - purchaseAmountReporting) * 100) / 100;
  const beforeDaily = metrics.dailyAllowance;
  const afterDaily = afterAvailable > 0 ? Math.round((afterAvailable / metrics.remainingDays) * 100) / 100 : 0;

  const pool = metrics.overallBudget > 0 ? metrics.overallBudget : metrics.periodIncome;
  const beforeBudgetPct = metrics.budgetUsedPct;
  const afterBudgetPct =
    pool > 0 ? Math.round(((metrics.periodExpenses + purchaseAmountReporting) / pool) * 100) : beforeBudgetPct;

  const matchedCat = metrics.categories.find(
    (c) => c.name.trim().toLowerCase() === input.category.trim().toLowerCase()
  );
  const categoryLimit = matchedCat?.effectiveLimit ?? 0;
  const categoryBeforeSpent = matchedCat?.spent ?? 0;
  const categoryAfterSpent = Math.round((categoryBeforeSpent + purchaseAmountReporting) * 100) / 100;

  return {
    purchaseAmountReporting: Math.round(purchaseAmountReporting * 100) / 100,
    beforeAvailable,
    afterAvailable,
    beforeDaily,
    afterDaily,
    beforeBudgetPct,
    afterBudgetPct,
    categoryLimit,
    categoryBeforeSpent,
    categoryAfterSpent,
    willExceedOverallBudget: metrics.overallBudget > 0 && metrics.periodExpenses + purchaseAmountReporting > metrics.overallBudget,
    willExceedCategoryLimit: categoryLimit > 0 && categoryAfterSpent > categoryLimit,
    willExhaustAvailableFunds: afterAvailable < 0,
  };
}

export interface CsvImportCandidate {
  lineNumber: number;
  date: string;
  title: string;
  amount: number;
  kind: MoneyEntry['kind'];
  category: string;
  currency: CurrencyCode;
  accountName: string;
  note: string;
  isDuplicate: boolean;
  error: string | null;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseMoneyCsvImport(
  csvText: string,
  existingEntries: MoneyEntry[],
  defaultCurrency: CurrencyCode
): {
  rows: CsvImportCandidate[];
  validRows: CsvImportCandidate[];
  duplicateCount: number;
  errorCount: number;
} {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) {
    return { rows: [], validRows: [], duplicateCount: 0, errorCount: 0 };
  }

  const headerCells = splitCsvLine(rawLines[0]).map((h) => h.toLowerCase());
  const hasHeader =
    headerCells.some((h) => ['date', 'amount', 'title', 'description', 'category', 'kind'].includes(h));

  const idxOf = (names: string[], fallback: number): number => {
    if (!hasHeader) return fallback;
    const idx = headerCells.findIndex((h) => names.some((n) => h.includes(n)));
    return idx >= 0 ? idx : -1;
  };

  const dateCol = idxOf(['date'], 0);
  const titleCol = idxOf(['title', 'description', 'memo', 'name'], 1);
  const amountCol = idxOf(['amount', 'value'], 2);
  const kindCol = idxOf(['kind', 'type'], 3);
  const catCol = idxOf(['category'], 4);
  const curCol = idxOf(['currency'], 5);
  const accCol = idxOf(['account'], 6);
  const noteCol = idxOf(['note'], 7);

  const existingFingerprints = new Set(
    existingEntries
      .filter((e) => !e.deletedAt)
      .map((e) => `${e.date}|${Math.round(e.amount * 100)}|${e.title.trim().toLowerCase()}`)
  );

  const rows: CsvImportCandidate[] = [];
  const startIdx = hasHeader ? 1 : 0;

  for (let i = startIdx; i < rawLines.length; i++) {
    const cols = splitCsvLine(rawLines[i]);
    const rawDate = (dateCol >= 0 ? cols[dateCol] : '') ?? '';
    const rawTitle = (titleCol >= 0 ? cols[titleCol] : '') ?? '';
    const rawAmount = ((amountCol >= 0 ? cols[amountCol] : '') ?? '').replace(/[^0-9.-]/g, '');
    const rawKind = ((kindCol >= 0 ? cols[kindCol] : '') ?? 'variable').toLowerCase();
    const rawCat = (catCol >= 0 ? cols[catCol] : '') || 'General';
    const rawCur = ((curCol >= 0 ? cols[curCol] : '') || defaultCurrency).toUpperCase();
    const rawAcc = (accCol >= 0 ? cols[accCol] : '') || '';
    const rawNote = (noteCol >= 0 ? cols[noteCol] : '') || '';

    const numAmt = Math.abs(Number(rawAmount));
    const parsedKind: MoneyEntry['kind'] =
      rawKind === 'income' || rawKind === 'credit'
        ? 'income'
        : rawKind === 'fixed'
          ? 'fixed'
          : rawKind === 'transfer'
            ? 'transfer'
            : rawKind === 'scheduled'
              ? 'scheduled'
              : 'variable';

    const validCurrency = (Object.keys(CURRENCY_META) as CurrencyCode[]).includes(rawCur as CurrencyCode)
      ? (rawCur as CurrencyCode)
      : defaultCurrency;

    let error: string | null = null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) error = 'Invalid date (use YYYY-MM-DD)';
    else if (!rawTitle.trim()) error = 'Missing title';
    else if (!Number.isFinite(numAmt) || numAmt <= 0) error = 'Invalid amount';

    const fingerprint = `${rawDate}|${Math.round(numAmt * 100)}|${rawTitle.trim().toLowerCase()}`;
    const isDuplicate = !error && existingFingerprints.has(fingerprint);

    rows.push({
      lineNumber: i + 1,
      date: rawDate,
      title: rawTitle.trim(),
      amount: Math.round(numAmt * 100) / 100,
      kind: parsedKind,
      category: rawCat,
      currency: validCurrency,
      accountName: rawAcc,
      note: rawNote,
      isDuplicate,
      error,
    });
  }

  return {
    rows,
    validRows: rows.filter((r) => !r.error && !r.isDuplicate),
    duplicateCount: rows.filter((r) => r.isDuplicate).length,
    errorCount: rows.filter((r) => Boolean(r.error)).length,
  };
}

export function exportMoneyEntriesToCsv(
  entries: MoneyEntry[],
  accounts: FinancialAccount[],
  defaultCurrency: CurrencyCode
): string {
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const header = ['date', 'title', 'kind', 'amount', 'currency', 'category', 'account', 'confirmed', 'note'].join(',');
  const lines = entries
    .filter((e) => !e.deletedAt)
    .map((e) =>
      [
        e.date,
        escape(e.title),
        e.kind,
        String(e.amount),
        e.currency ?? defaultCurrency,
        escape(e.category),
        escape(accMap.get(e.accountId ?? '') ?? ''),
        e.confirmed ? 'true' : 'false',
        escape(e.note ?? ''),
      ].join(',')
    );
  return [header, ...lines].join('\n');
}
