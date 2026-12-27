import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  AlertTriangle,
  Coffee,
  CreditCard,
  GraduationCap,
  Home,
  Info,
  Minus,
  Plus,
  ShoppingBag,
  Target,
  Car,
  Wallet,
  ArrowLeftRight,
} from 'lucide-react';
import { formatDateLabel, formatDigits, addDaysIso } from '../../core/calendar';
import { formatCurrencyAmount } from '../../core/planner';
import {
  isPrivacyModeEnabled,
  maskMoneyDisplay,
  resolveOverviewWidgets,
  type MoneyOverviewMetrics,
} from '../../core/moneyEngine';
import type { MoneyEntry } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';

interface MoneyOverviewTabProps {
  metrics: MoneyOverviewMetrics;
  todayIsoStr: string;
  onNavigateTab: (tab: 'activity' | 'planning' | 'wallet') => void;
  onDrillToActivityCategory: (category: string) => void;
  onFocusPlanningCategory: (category: string) => void;
}

function getCategoryIcon(category: string, kind: MoneyEntry['kind']) {
  if (kind === 'transfer') return ArrowLeftRight;
  if (kind === 'income') return Wallet;
  const c = category.toLowerCase();
  if (c.includes('food') || c.includes('dining') || c.includes('grocer') || c.includes('coffee') || c.includes('غذا') || c.includes('خرید روزانه')) {
    return Coffee;
  }
  if (c.includes('shop') || c.includes('خرید')) return ShoppingBag;
  if (c.includes('educat') || c.includes('book') || c.includes('course') || c.includes('آموزش')) return GraduationCap;
  if (c.includes('transp') || c.includes('metro') || c.includes('taxi') || c.includes('حمل')) return Car;
  if (c.includes('hous') || c.includes('rent') || c.includes('مسکن')) return Home;
  return CreditCard;
}

export const MoneyOverviewTab: React.FC<MoneyOverviewTabProps> = ({
  metrics,
  todayIsoStr,
  onNavigateTab,
  onDrillToActivityCategory,
  onFocusPlanningCategory,
}) => {
  const { store, openQuickAddWithDefaults, openDetail } = useDayline();
  const [selectedSliceCat, setSelectedSliceCat] = useState<string | null>(null);
  const [showFormulaInfo, setShowFormulaInfo] = useState(false);

  const widgets = useMemo(
    () => (store ? resolveOverviewWidgets(store.moneySettings) : []),
    [store]
  );

  if (!store) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const settings = store.moneySettings;
  const repCur = metrics.reportingCurrency;
  const privacyOn = isPrivacyModeEnabled(settings);
  const yesterday = addDaysIso(todayIsoStr, -1);

  const fmtBal = (amt: number) =>
    maskMoneyDisplay(formatCurrencyAmount(amt, repCur, digits, lang), settings, 'balance');
  const fmtAmt = (amt: number) =>
    maskMoneyDisplay(formatCurrencyAmount(amt, repCur, digits, lang), settings, 'amount');
  const fmtChart = (amt: number) =>
    maskMoneyDisplay(formatCurrencyAmount(amt, repCur, digits, lang), settings, 'chart');

  const activeCategoryObj = selectedSliceCat
    ? metrics.spendingBreakdown.find((c) => c.name === selectedSliceCat) ?? null
    : null;

  const formatEntryDate = (dateIso: string) => {
    if (dateIso === todayIsoStr) return isFa ? 'امروز' : 'Today';
    if (dateIso === yesterday) return isFa ? 'دیروز' : 'Yesterday';
    return formatDateLabel(dateIso, calSys, digits, true, lang);
  };

  // Ring geometry for DAYS LEFT
  const ringR = 23;
  const ringC = 2 * Math.PI * ringR;
  const elapsedRatio = Math.max(0.08, Math.min(1, metrics.remainingDays / Math.max(1, metrics.totalDays)));
  const ringDash = elapsedRatio * ringC;

  // Donut geometry for Spending
  const donutR = 56;
  const donutC = 2 * Math.PI * donutR;
  let donutOffset = 0;
  const totalSpending = metrics.spendingBreakdown.reduce((s, c) => s + c.spent, 0);
  const donutSlices = metrics.spendingBreakdown.slice(0, 6).map((cat) => {
    const share = totalSpending > 0 ? cat.spent / totalSpending : 0;
    const dash = Math.max(0, share * donutC);
    const seg = { ...cat, dash, offset: -donutOffset, pct: Math.round(share * 100) };
    donutOffset += dash;
    return seg;
  });

  // Alert banner trigger (only real threshold alerts)
  const alertThreshold = settings.notifications?.budgetAlertThresholdPct ?? 80;
  const alertsEnabled = settings.notifications?.budgetAlertsEnabled ?? true;
  const showBudgetAlert =
    alertsEnabled && metrics.overallBudget > 0 && metrics.budgetUsedPct >= alertThreshold;

  const renderSummaryWidget = () => (
    <section
      key="summary"
      data-testid="money-hero-summary"
      className="rounded-[20px] bg-[#193B60] dark:bg-[#1E2E45] text-white p-5 space-y-4 shadow-xs"
    >
      {/* Top Hero Row: Total Balance + Wallet Icon */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium text-white/75">
            {isFa ? 'موجودی کل' : 'Total balance'}
          </div>
          {metrics.hasSetupData ? (
            <div className="mt-1 text-[32px] leading-[1.15] font-bold tracking-tight tabular-nums font-mono-num">
              {fmtBal(metrics.totalBalance)}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateTab('wallet')}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <span>{isFa ? 'تعریف حساب یا بودجه دوره' : 'Set up an account or budget'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('wallet')}
          aria-label={isFa ? 'کیف پول' : 'Open Wallet'}
          className="w-11 h-11 rounded-2xl bg-[#80B5EF]/20 text-[#80B5EF] flex items-center justify-center shrink-0 hover:bg-[#80B5EF]/30 transition-colors"
        >
          <Wallet className="w-5 h-5" />
        </button>
      </div>

      {/* Supporting Flow Metrics: Income & Expenses */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-full bg-emerald-400/15 text-emerald-300 flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] text-white/70">{isFa ? 'درآمد' : 'Income'}</div>
            <div className="text-sm sm:text-base font-bold tabular-nums font-mono-num truncate">
              {fmtAmt(metrics.periodIncome)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 min-w-0 border-s border-white/15 ps-3">
          <span className="w-7 h-7 rounded-full bg-rose-400/15 text-rose-300 flex items-center justify-center shrink-0">
            <ArrowDownLeft className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] text-white/70">{isFa ? 'هزینه‌ها' : 'Expenses'}</div>
            <div className="text-sm sm:text-base font-bold tabular-nums font-mono-num truncate">
              {fmtAmt(metrics.periodExpenses)}
            </div>
          </div>
        </div>
      </div>

      {/* Integrated Secondary Panel: Available to Spend + Days Left Ring */}
      <div className="rounded-2xl bg-[#EAE4FA] dark:bg-[#383A40] px-4 py-3.5 text-[#172435] dark:text-[#F4F4F5]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#3C3566] dark:text-[#C4B5FD]">
                {isFa ? 'مبلغ قابل خرج مطمئن' : 'Available to spend'}
              </span>
              <button
                type="button"
                onClick={() => setShowFormulaInfo((v) => !v)}
                aria-label={isFa ? 'جزئیات محاسبه' : 'Available calculation details'}
                className="text-[#5B5288] dark:text-[#A1A1AA] hover:opacity-80 p-0.5"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>

            {metrics.hasSetupData ? (
              <div className="mt-1 flex flex-wrap items-baseline gap-2">
                <span
                  data-testid="money-available-to-spend"
                  className={`text-[22px] leading-tight font-bold tabular-nums font-mono-num ${
                    metrics.availableToSpend < 0 ? 'text-rose-700 dark:text-rose-400' : ''
                  }`}
                >
                  {fmtBal(metrics.availableToSpend)}
                </span>
                <span className="text-[#3C3566]/40 dark:text-white/25" aria-hidden="true">|</span>
                <span className="text-xs sm:text-sm font-medium text-[#2B254A] dark:text-[#D4D4D8] tabular-nums font-mono-num">
                  {fmtAmt(metrics.dailyAllowance)} {isFa ? '/ روز' : '/ day'}
                </span>
              </div>
            ) : (
              <div className="mt-1 text-xs font-medium text-[#3C3566] dark:text-[#D4D4D8]">
                {isFa
                  ? 'برای محاسبه سهمیه روزانه، حساب یا بودجه بسازید.'
                  : 'Add an account balance or budget limit in Planning.'}
              </div>
            )}
          </div>

          {/* Remaining Days Circular Ring */}
          <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 56 56" className="w-14 h-14 -rotate-90" aria-hidden="true">
              <circle
                cx="28"
                cy="28"
                r={ringR}
                fill="none"
                stroke="currentColor"
                className="text-[#D4C8F2] dark:text-[#4B4E56]"
                strokeWidth="4.5"
              />
              <circle
                cx="28"
                cy="28"
                r={ringR}
                fill="none"
                stroke="currentColor"
                className="text-[#8B6CE8] dark:text-[#A78BFA]"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={`${ringDash} ${ringC}`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-sm font-bold tabular-nums">
                {formatDigits(metrics.remainingDays, digits)}
              </span>
              <span className="text-[7px] font-bold tracking-wider uppercase opacity-75 mt-0.5">
                {isFa ? 'روز مانده' : 'DAYS LEFT'}
              </span>
            </div>
          </div>
        </div>

        {showFormulaInfo && metrics.hasSetupData && (
          <div className="mt-2.5 pt-2.5 border-t border-[#3C3566]/15 dark:border-white/10 grid grid-cols-3 gap-2 text-[11px] tabular-nums">
            <div>
              <div className="opacity-70">{isFa ? 'نقدینگی' : 'Liquid'}</div>
              <div className="font-semibold font-mono-num">{fmtBal(metrics.liquidBalance)}</div>
            </div>
            <div>
              <div className="opacity-70">{isFa ? 'رزروها' : 'Reserved'}</div>
              <div className="font-semibold font-mono-num">−{fmtBal(metrics.reservedFunds)}</div>
            </div>
            <div>
              <div className="opacity-70">{isFa ? 'تعهدات باز' : 'Due bills'}</div>
              <div className="font-semibold font-mono-num">−{fmtBal(metrics.unpaidObligations)}</div>
            </div>
          </div>
        )}
      </div>
    </section>
  );

  const renderQuickActionsWidget = () => (
    <section key="quick_actions" data-testid="money-quick-actions" className="grid grid-cols-4 gap-2.5">
      {(
        [
          {
            id: 'expense',
            label: isFa ? 'هزینه' : 'Expense',
            icon: Minus,
            onClick: () => openQuickAddWithDefaults({ defaultType: 'expense', moneyMode: 'expense' }),
          },
          {
            id: 'income',
            label: isFa ? 'درآمد' : 'Income',
            icon: Plus,
            onClick: () => openQuickAddWithDefaults({ defaultType: 'income', moneyMode: 'income' }),
          },
          {
            id: 'transfer',
            label: isFa ? 'انتقال' : 'Transfer',
            icon: ArrowLeftRight,
            onClick: () => openQuickAddWithDefaults({ defaultType: 'expense', moneyMode: 'transfer' }),
          },
          {
            id: 'save',
            label: isFa ? 'پس‌انداز' : 'Save',
            icon: Target,
            onClick: () => openQuickAddWithDefaults({ defaultType: 'expense', moneyMode: 'save' }),
          },
        ] as const
      ).map((act) => {
        const Icon = act.icon;
        return (
          <button
            key={act.id}
            type="button"
            data-testid={`money-qa-${act.id}`}
            onClick={act.onClick}
            className="min-h-[76px] rounded-2xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] hover:border-[var(--dl-brand)] transition-colors px-2 py-2.5 flex flex-col items-center justify-center gap-1.5"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--dl-brand-tint)] text-[var(--dl-brand)] flex items-center justify-center">
              <Icon className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold text-[var(--dl-ink)] whitespace-nowrap">
              {act.label}
            </span>
          </button>
        );
      })}
    </section>
  );

  const renderBudgetWidget = () => {
    const budgetedCategories = metrics.categories.filter((c) => c.effectiveLimit > 0 || c.spent > 0);
    const hasAllocations = metrics.totalCategoryAllocations > 0;
    const displayedBudgetPool = metrics.overallBudget > 0 ? metrics.overallBudget : metrics.totalCategoryAllocations;
    const poolPct =
      displayedBudgetPool > 0
        ? Math.round((metrics.periodExpenses / displayedBudgetPool) * 100)
        : 0;

    return (
      <section
        key="budget"
        data-testid="money-overview-budget"
        className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('planning')}
            className="text-base font-bold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)]"
          >
            {isFa ? 'بودجه' : 'Budget'}
          </button>
          {displayedBudgetPool > 0 ? (
            <div className="text-xs font-medium text-[var(--dl-ink-muted)] tabular-nums font-mono-num">
              <span>{fmtAmt(metrics.periodExpenses)}</span>
              <span className="mx-1">{isFa ? 'از' : 'of'}</span>
              <span>{fmtAmt(displayedBudgetPool)}</span>
              <span className="mx-1.5">·</span>
              <span className={poolPct > 100 ? 'font-bold text-[var(--dl-danger)]' : 'font-semibold text-[var(--dl-primary-text)]'}>
                {privacyOn ? '••%' : `${formatDigits(poolPct, digits)}%`}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateTab('planning')}
              className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
            >
              {isFa ? 'تنظیم سقف بودجه' : 'Set period budget'}
            </button>
          )}
        </div>

        {showBudgetAlert && (
          <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {metrics.budgetUsedPct >= 100
                ? isFa
                  ? 'مصرف دوره از سقف کل بودجه فراتر رفته است.'
                  : 'Period spending has exceeded your overall budget limit.'
                : isFa
                  ? `${formatDigits(metrics.budgetUsedPct, digits)}٪ از بودجه دوره مصرف شده است.`
                  : `${metrics.budgetUsedPct}% of your overall period budget is used.`}
            </span>
          </div>
        )}

        {metrics.allocationExceedsOverall && (
          <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-1.5 text-[11px] text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isFa
                ? 'مجموع بودجه دسته‌ها از بودجه کل دوره بیشتر است.'
                : 'Category allocations exceed the overall budget cap.'}
            </span>
          </div>
        )}

        {/* Segmented Horizontal Allocation Diagram (represents planned category allocations cleanly) */}
        {hasAllocations && (
          <div className="space-y-1">
            <div
              className="h-3 w-full rounded-lg bg-[var(--dl-surface-muted)] overflow-hidden flex gap-0.5"
              role="img"
              aria-label={isFa ? 'نمودار تقسیم بودجه دسته‌بندی‌ها' : 'Category budget allocation bar'}
            >
              {budgetedCategories
                .filter((c) => c.allocationSharePct > 0)
                .map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onFocusPlanningCategory(cat.name)}
                    title={`${cat.name}: ${fmtAmt(cat.effectiveLimit)}`}
                    style={{
                      width: `${Math.max(2, cat.allocationSharePct)}%`,
                      backgroundColor: cat.color,
                    }}
                    className="h-full transition-opacity hover:opacity-85"
                  />
                ))}
            </div>
          </div>
        )}

        {/* Per-Category Consumption Progress Rows */}
        {budgetedCategories.length === 0 ? (
          <p className="text-xs text-[var(--dl-ink-muted)] py-2">
            {isFa
              ? 'هنوز بودجه یا هزینه‌ای برای این دوره ثبت نشده است.'
              : 'No category limits or expenses recorded for this period yet.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {budgetedCategories.slice(0, 6).map((cat) => {
              const barPct =
                cat.effectiveLimit > 0
                  ? Math.min(100, Math.round((cat.spent / cat.effectiveLimit) * 100))
                  : metrics.periodExpenses > 0
                    ? Math.min(100, Math.round((cat.spent / metrics.periodExpenses) * 100))
                    : 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onFocusPlanningCategory(cat.name)}
                  className="w-full grid grid-cols-12 items-center gap-2 text-start group"
                >
                  <div className="col-span-4 flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-xs font-medium text-[var(--dl-ink)] truncate group-hover:text-[var(--dl-primary-text)]">
                      {cat.name}
                    </span>
                  </div>
                  <div className="col-span-4 h-2 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: cat.overBudget ? '#DC2626' : cat.color,
                      }}
                    />
                  </div>
                  <div className="col-span-4 text-end text-[11px] font-mono-num tabular-nums truncate">
                    <span className={cat.overBudget ? 'font-bold text-[var(--dl-danger)]' : 'font-semibold text-[var(--dl-ink)]'}>
                      {fmtAmt(cat.spent)}
                    </span>
                    {cat.effectiveLimit > 0 && (
                      <span className="text-[var(--dl-ink-muted)]">
                        {' / '}
                        {fmtAmt(cat.effectiveLimit)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderSpendingWidget = () => (
    <section
      key="spending"
      data-testid="money-overview-spending"
      className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-[var(--dl-ink)]">
          {isFa ? 'هزینه‌کرد' : 'Spending'}
        </h3>
        {activeCategoryObj && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDrillToActivityCategory(activeCategoryObj.name)}
              className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline inline-flex items-center gap-1"
            >
              <span>{isFa ? 'مشاهده تراکنش‌ها' : 'Filter Activity'}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedSliceCat(null)}
              className="text-xs text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
            >
              {isFa ? 'همه' : 'Reset'}
            </button>
          </div>
        )}
      </div>

      {metrics.spendingBreakdown.length === 0 ? (
        <div className="py-5 text-center text-xs text-[var(--dl-ink-muted)]">
          {isFa ? 'هنوز هزینه‌ای در این دوره ثبت نشده است.' : 'No expenses recorded in this period yet.'}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-5">
          {/* Interactive Donut Chart */}
          <div className="relative w-40 h-40 shrink-0">
            <svg viewBox="0 0 156 156" className="w-40 h-40 -rotate-90" role="img" aria-label={isFa ? 'نمودار هزینه‌ها' : 'Expenses donut chart'}>
              <circle
                cx="78"
                cy="78"
                r={donutR}
                fill="none"
                stroke="var(--dl-surface-muted)"
                strokeWidth="22"
              />
              {donutSlices.map((seg) => {
                const isSelected = selectedSliceCat === seg.name;
                const dimmed = selectedSliceCat && !isSelected;
                return (
                  <circle
                    key={seg.id}
                    cx="78"
                    cy="78"
                    r={donutR}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isSelected ? 26 : 22}
                    strokeDasharray={`${Math.max(0, seg.dash - 1.5)} ${donutC}`}
                    strokeDashoffset={seg.offset}
                    className="cursor-pointer transition-all"
                    style={{ opacity: dimmed ? 0.35 : 1 }}
                    onClick={() => {
                      if (selectedSliceCat === seg.name) {
                        onDrillToActivityCategory(seg.name);
                      } else {
                        setSelectedSliceCat(seg.name);
                      }
                    }}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <div className="text-sm font-bold text-[var(--dl-ink)] tabular-nums font-mono-num truncate max-w-full">
                {fmtChart(activeCategoryObj ? activeCategoryObj.spent : metrics.periodExpenses)}
              </div>
              <div className="text-[10px] font-medium text-[var(--dl-ink-muted)] truncate max-w-full mt-0.5">
                {activeCategoryObj
                  ? `${activeCategoryObj.name}${privacyOn ? '' : ` · ${formatDigits(Math.round((activeCategoryObj.spent / Math.max(1, totalSpending)) * 100), digits)}%`}`
                  : isFa ? 'کل هزینه‌ها' : 'Total expenses'}
              </div>
            </div>
          </div>

          {/* Right Legend */}
          <div className="flex-1 w-full space-y-2">
            {donutSlices.map((seg) => {
              const isSelected = selectedSliceCat === seg.name;
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => {
                    if (isSelected) onDrillToActivityCategory(seg.name);
                    else setSelectedSliceCat(seg.name);
                  }}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                    isSelected
                      ? 'bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                      : 'hover:bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                    <span className="truncate">{seg.name}</span>
                  </div>
                  <span className="font-mono-num font-semibold tabular-nums shrink-0">
                    {fmtChart(seg.spent)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );

  const renderRecentTransactionsWidget = () => (
    <section
      key="recent_transactions"
      data-testid="money-overview-recent"
      className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-[var(--dl-ink)]">
          {isFa ? 'تراکنش‌های اخیر' : 'Recent transactions'}
        </h3>
        <button
          type="button"
          data-testid="money-see-all-activity"
          onClick={() => onNavigateTab('activity')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
        >
          <span>{isFa ? 'مشاهده همه' : 'See all'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {metrics.recentEntries.length === 0 ? (
        <p className="text-xs text-[var(--dl-ink-muted)] py-3">
          {isFa ? 'تراکنشی در این دوره ثبت نشده است.' : 'No transactions recorded for this period yet.'}
        </p>
      ) : (
        <div className="divide-y divide-[var(--dl-border-soft)]">
          {metrics.recentEntries.slice(0, 5).map((entry) => {
            const Icon = getCategoryIcon(entry.category, entry.kind);
            const cur = entry.currency ?? settings.currency;
            const formattedAmt = maskMoneyDisplay(
              formatCurrencyAmount(entry.amount, cur, digits, lang),
              settings,
              'amount'
            );
            const sign = entry.kind === 'income' ? '+' : entry.kind === 'transfer' ? '⇄ ' : '−';
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => openDetail({ kind: 'money', id: entry.id })}
                className="w-full flex items-center justify-between gap-3 py-2.5 text-start hover:bg-[var(--dl-surface-subtle)] rounded-xl px-1 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--dl-ink)] truncate">
                      {entry.title}
                    </div>
                    <div className="text-[11px] text-[var(--dl-ink-muted)] truncate">
                      {formatEntryDate(entry.dueDate || entry.date)}
                      {entry.category ? ` · ${entry.category}` : ''}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-sm font-bold font-mono-num tabular-nums shrink-0 ${
                    entry.kind === 'income'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : entry.kind === 'transfer'
                        ? 'text-[var(--dl-primary-text)]'
                        : 'text-[var(--dl-ink)]'
                  }`}
                >
                  {privacyOn ? formattedAmt : `${sign}${formattedAmt}`}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );

  const widgetRenderers: Record<string, () => React.ReactNode> = {
    summary: renderSummaryWidget,
    quick_actions: renderQuickActionsWidget,
    budget: renderBudgetWidget,
    spending: renderSpendingWidget,
    recent_transactions: renderRecentTransactionsWidget,
  };

  return (
    <div className="space-y-4">
      {widgets
        .filter((w) => w.visible)
        .map((w) => widgetRenderers[w.id]?.())}
    </div>
  );
};
