import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Copy,
  CreditCard,
  FileText,
  PiggyBank,
  Plus,
  Receipt,
  Repeat,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import {
  CURRENCY_META,
  DEFAULT_BUDGET_CATEGORIES,
  computeAccountBalances,
  computeBudgetSummary,
  formatCurrencyAmount,
  resolveBudgetCategoryColor,
} from '../../core/planner';
import type { CurrencyCode, FinancialAccount, MoneyEntry, Subscription } from '../../schema/dayline';
import { getTranslations } from '../../i18n/translations';
import { SwipeableActionRow } from '../shared/SwipeableActionRow';

const BUDGET_COLOR_PRESETS = ['#142D50', '#27466B', '#2F6F5E', '#5D8FC2', '#C27D38', '#B85C5C', '#7D7496', '#3A7D8C'];

export const BudgetView: React.FC = () => {
  const {
    store,
    openDetail,
    addMoneyEntry,
    duplicateMoneyEntry,
    deleteMoneyEntry,
    confirmScheduledMoneyEntry,
    updateMoneySettings,
    addBudgetCategory,
    updateBudgetCategory,
    deleteBudgetCategory,
    createFinancialAccount,
    deleteFinancialAccount,
    createSubscription,
    deleteSubscription,
    createSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
  } = useDayline();

  const [subTab, setSubTab] = useState<'transactions' | 'accounts' | 'bills' | 'savings'>('transactions');
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // Transaction form state
  const [moneyTitle, setMoneyTitle] = useState('');
  const [moneyAmount, setMoneyAmount] = useState('');
  const [moneyKind, setMoneyKind] = useState<MoneyEntry['kind']>('variable');
  const [moneyCurrency, setMoneyCurrency] = useState<CurrencyCode | ''>('');
  const [moneyCategory, setMoneyCategory] = useState('');
  const [moneyDate, setMoneyDate] = useState(todayIso());
  const [moneyDueDate, setMoneyDueDate] = useState(todayIso());
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptName, setReceiptName] = useState<string | null>(null);

  // Category creation state
  const [newBudgetTag, setNewBudgetTag] = useState('');
  const [newBudgetTagColor, setNewBudgetTagColor] = useState('#142D50');
  const [newBudgetLimit, setNewBudgetLimit] = useState('');
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  // Account creation state
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<FinancialAccount['accountType']>('bank');
  const [accCur, setAccCur] = useState<CurrencyCode>('USD');
  const [accBalance, setAccBalance] = useState('0');

  // Subscription creation state
  const [subTitle, setSubTitle] = useState('');
  const [subAmt, setSubAmt] = useState('');
  const [subCycle, setSubCycle] = useState<Subscription['billingCycle']>('monthly');
  const [subNextDate, setSubNextDate] = useState(todayIso());

  // Savings goal creation state
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');

  const today = todayIso();

  const summary = useMemo(() => {
    if (!store) return null;
    return computeBudgetSummary(store.moneySettings, store.moneyEntries, today);
  }, [store, today]);

  const accountBalances = useMemo(() => {
    if (!store) return [];
    return computeAccountBalances(
      store.financialAccounts,
      store.moneyEntries,
      store.moneySettings.currency,
      store.moneySettings.exchangeRates
    );
  }, [store]);

  if (!store || !summary) return null;
  const lang = store.preferences.language;
  const t = getTranslations(lang).workspace;
  const digits = store.preferences.digitStyle;
  const baseCurrency = store.moneySettings.currency;
  const repCurrency = summary.reportingCurrency;

  const budgetCategories =
    store.moneySettings.categories?.length > 0 ? store.moneySettings.categories : DEFAULT_BUDGET_CATEGORIES;
  const effectiveMoneyCategory = moneyCategory || budgetCategories[0]?.name || t.moneyGeneralCat;
  const effectiveAccountId = accountId || store.financialAccounts.find((a) => !a.deletedAt)?.id || '';

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;
  const pieSegments = summary.categoryBreakdown.map((item) => {
    const share = summary.totalOut > 0 ? item.amount / summary.totalOut : 0;
    const dash = share * circumference;
    const seg = { ...item, dash, offset: -runningOffset };
    runningOffset += dash;
    return seg;
  });

  const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) return; // keep local store lightweight
    const reader = new FileReader();
    reader.onload = () => {
      setReceiptDataUrl(String(reader.result || ''));
      setReceiptName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(moneyAmount);
    if (!moneyTitle.trim() || !amt || amt <= 0) return;
    addMoneyEntry({
      kind: moneyKind,
      title: moneyTitle.trim(),
      amount: amt,
      currency: (moneyCurrency || baseCurrency) as CurrencyCode,
      category: moneyKind === 'transfer' ? 'Transfer' : effectiveMoneyCategory,
      date: moneyDate || today,
      dueDate: moneyKind === 'scheduled' ? moneyDueDate || moneyDate || today : null,
      confirmed: moneyKind !== 'scheduled',
      accountId: effectiveAccountId || null,
      toAccountId: moneyKind === 'transfer' ? toAccountId || null : null,
      projectId: projectId || null,
      tagIds: [],
      receiptDataUrl,
      receiptName,
      recurringMonthly: moneyKind === 'fixed',
    });
    setMoneyTitle('');
    setMoneyAmount('');
    setReceiptDataUrl(null);
    setReceiptName(null);
    setQuickAddOpen(false);
  };

  return (
    <div className="space-y-5" data-testid="budget-workspace">
      {/* Compact Hero Budget Pool + Controls */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.moneyTitle}</h2>
              <span className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dl-primary-soft-ink)]">
                {lang === 'fa' ? 'بودجه و سقف هزینه‌ها' : 'Budget & Caps'}
              </span>
            </div>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5 tabular-nums">
              {t.daysLeftBadge(formatDigits(summary.remainingDays, digits))}
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span
                className={
                  summary.status === 'over'
                    ? 'font-semibold text-[var(--dl-danger)]'
                    : summary.status === 'low'
                      ? 'font-semibold text-[var(--dl-warning)]'
                      : 'font-semibold text-[var(--dl-success)]'
                }
              >
                {summary.status === 'over' ? t.statusOver : summary.status === 'low' ? t.statusLow : t.statusHealthy}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setQuickAddOpen((v) => !v)}
            data-testid="budget-quick-add-toggle"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-3.5 py-2 text-xs font-medium text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[40px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{quickAddOpen ? t.collapseQuickAdd : t.quickAddTransaction}</span>
          </button>
        </div>

        {/* Settings Bar: Base Currency, Reporting Currency, Budget Cap, Date Range */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label htmlFor="budget-currency" className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {t.currencyLabel}
            </label>
            <select
              id="budget-currency"
              data-testid="budget-currency-select"
              value={baseCurrency}
              onChange={(e) => updateMoneySettings({ currency: e.target.value as CurrencyCode })}
              className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs font-medium min-h-[38px]"
            >
              {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {lang === 'fa' ? CURRENCY_META[code].labelFa : CURRENCY_META[code].labelEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="budget-rep-currency" className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {t.reportingCurrencyLabel}
            </label>
            <select
              id="budget-rep-currency"
              value={repCurrency}
              onChange={(e) => updateMoneySettings({ reportingCurrency: e.target.value as CurrencyCode })}
              className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs font-medium min-h-[38px]"
            >
              {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {lang === 'fa' ? CURRENCY_META[code].labelFa : CURRENCY_META[code].labelEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="budget-base" className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {t.baseBudgetLabel}
            </label>
            <input
              id="budget-base"
              type="number"
              min={0}
              step="any"
              value={store.moneySettings.monthlyBudget}
              onChange={(e) => updateMoneySettings({ monthlyBudget: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs font-mono-num min-h-[38px]"
            />
          </div>

          <div>
            <label htmlFor="budget-start" className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {t.periodStartLabel}
            </label>
            <input
              id="budget-start"
              type="date"
              value={summary.periodStart}
              onChange={(e) => updateMoneySettings({ budgetStart: e.target.value })}
              className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs font-mono-num min-h-[38px]"
            />
          </div>

          <div>
            <label htmlFor="budget-end" className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {t.periodEndLabel}
            </label>
            <input
              id="budget-end"
              type="date"
              value={summary.periodEnd}
              onChange={(e) => updateMoneySettings({ budgetEnd: e.target.value })}
              className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs font-mono-num min-h-[38px]"
            />
          </div>
        </div>

        {/* 4 Single-Elevation KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3">
            <div className="text-xs text-[var(--dl-ink-muted)]">{t.availablePool}</div>
            <div className="mt-1 text-base font-bold text-[var(--dl-ink)] font-mono-num">
              {formatCurrencyAmount(summary.available, repCurrency, digits, lang)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3">
            <div className="text-xs text-[var(--dl-ink-muted)]">{t.totalOutLabel}</div>
            <div className="mt-1 text-base font-bold text-[var(--dl-danger)] font-mono-num">
              {formatCurrencyAmount(summary.totalOut, repCurrency, digits, lang)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] p-3">
            <div className="text-xs text-[var(--dl-primary-soft-ink)]">{t.netBalance}</div>
            <div className="mt-1 text-base font-bold text-[var(--dl-primary-soft-ink)] font-mono-num" data-testid="budget-remaining">
              {formatCurrencyAmount(summary.remaining, repCurrency, digits, lang)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3">
            <div className="text-xs text-[var(--dl-ink-muted)]">{t.safeDailyLabel}</div>
            <div className="mt-1 text-base font-bold text-[var(--dl-success)] font-mono-num">
              {formatCurrencyAmount(summary.safeDailySpend, repCurrency, digits, lang)}
            </div>
          </div>
        </div>

        {/* Stacked Allocation Bar */}
        <div className="space-y-1.5">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--dl-surface-muted)] flex">
            <div className="bg-[#27466B] transition-all duration-300" style={{ width: `${summary.fixedPct}%` }} />
            <div className="bg-[#C27D38] transition-all duration-300" style={{ width: `${summary.variablePct}%` }} />
            <div className="bg-[#2F6F5E] transition-all duration-300" style={{ width: `${summary.remainingPct}%` }} />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#27466B]" />
              {t.fixedExpenses}: {formatCurrencyAmount(summary.totalFixed, repCurrency, digits, lang)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C27D38]" />
              {t.variableExpenses}: {formatCurrencyAmount(summary.totalVariable, repCurrency, digits, lang)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#2F6F5E]" />
              {t.totalIncome}: {formatCurrencyAmount(summary.totalIncome, repCurrency, digits, lang)}
            </span>
          </div>
        </div>
      </section>

      {/* Collapsible Quick Add Transaction Form */}
      {quickAddOpen && (
        <form
          onSubmit={handleAddTransaction}
          className="rounded-2xl border border-[var(--dl-primary)] bg-[var(--dl-surface)] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={moneyKind}
              onChange={(e) => setMoneyKind(e.target.value as MoneyEntry['kind'])}
              aria-label={t.kindAria}
              className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs font-medium"
            >
              <option value="variable">{t.variableOpt}</option>
              <option value="fixed">{t.fixedOpt}</option>
              <option value="income">{t.incomeOpt}</option>
              <option value="transfer">{t.transferOpt}</option>
              <option value="scheduled">{t.scheduledOpt}</option>
            </select>

            <input
              type="text"
              required
              value={moneyTitle}
              onChange={(e) => setMoneyTitle(e.target.value)}
              placeholder={t.moneyTitlePlaceholder}
              className="sm:col-span-4 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
            />

            <input
              type="number"
              required
              min={0.01}
              step="any"
              value={moneyAmount}
              onChange={(e) => setMoneyAmount(e.target.value)}
              placeholder={t.moneyAmountPlaceholder}
              className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs font-mono-num"
            />

            <select
              value={moneyCurrency || baseCurrency}
              onChange={(e) => setMoneyCurrency(e.target.value as CurrencyCode)}
              aria-label="Transaction currency"
              className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs"
            >
              {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            {moneyKind !== 'transfer' ? (
              <select
                value={effectiveMoneyCategory}
                onChange={(e) => setMoneyCategory(e.target.value)}
                aria-label={t.categoryAria}
                data-testid="budget-entry-category"
                className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs"
              >
                {budgetCategories.map((cat) => (
                  <option key={cat.id} value={cat.name}>{cat.name}</option>
                ))}
                <option value={t.moneyGeneralCat}>{t.moneyGeneralCat}</option>
              </select>
            ) : (
              <select
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                aria-label="Destination account"
                className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs"
              >
                <option value="">{lang === 'fa' ? 'حساب مقصد...' : 'Destination account...'}</option>
                {store.financialAccounts.filter((a) => !a.deletedAt && a.id !== effectiveAccountId).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            )}

            <select
              value={effectiveAccountId}
              onChange={(e) => setAccountId(e.target.value)}
              aria-label="Account"
              className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs"
            >
              <option value="">{lang === 'fa' ? 'بدون حساب' : 'No account'}</option>
              {store.financialAccounts.filter((a) => !a.deletedAt).map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
              ))}
            </select>

            <input
              type="date"
              value={moneyKind === 'scheduled' ? moneyDueDate : moneyDate}
              onChange={(e) => (moneyKind === 'scheduled' ? setMoneyDueDate(e.target.value) : setMoneyDate(e.target.value))}
              aria-label={t.moneyDateAria}
              className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs font-mono-num"
            />

            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              aria-label="Project link"
              className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs"
            >
              <option value="">{lang === 'fa' ? 'پروژه (اختیاری)' : 'Project (optional)'}</option>
              {store.projects.filter((p) => !p.deletedAt).map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>

            <label className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs text-[var(--dl-ink)] cursor-pointer hover:border-[var(--dl-primary)] truncate">
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{receiptName || (lang === 'fa' ? 'رسید' : 'Receipt')}</span>
              <input type="file" accept="image/*,.pdf" onChange={handleReceiptChange} className="hidden" />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              data-testid="budget-submit-btn"
              className="rounded-lg bg-[var(--dl-accent)] px-4 py-2 text-xs font-medium text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
            >
              {t.moneySubmit}
            </button>
          </div>
        </form>
      )}

      {/* Pie Chart + Categories & Limits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.pieChartTitle}</h3>
            <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
              {formatDigits(summary.usedPct, digits)}%
            </span>
          </div>

          {pieSegments.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--dl-ink-muted)]">{t.pieEmpty}</p>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="relative h-44 w-44 shrink-0" data-testid="budget-pie-chart">
                <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    className="text-[var(--dl-surface-muted)]"
                    strokeWidth="24"
                  />
                  {pieSegments.map((seg) => (
                    <circle
                      key={seg.name}
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={hoveredSlice === seg.name ? 28 : 24}
                      strokeDasharray={`${seg.dash} ${circumference}`}
                      strokeDashoffset={seg.offset}
                      onMouseEnter={() => setHoveredSlice(seg.name)}
                      onMouseLeave={() => setHoveredSlice(null)}
                      className="transition-all duration-200 cursor-pointer"
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                  <span className="text-[10px] font-medium text-[var(--dl-ink-muted)]">
                    {hoveredSlice ?? t.pieTotalLabel}
                  </span>
                  <span className="text-xs font-bold text-[var(--dl-ink)] font-mono-num mt-0.5 truncate max-w-[100px]">
                    {hoveredSlice
                      ? formatCurrencyAmount(
                          pieSegments.find((s) => s.name === hoveredSlice)?.amount ?? summary.totalOut,
                          repCurrency,
                          digits,
                          lang
                        )
                      : formatCurrencyAmount(summary.totalOut, repCurrency, digits, lang)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 max-h-48 overflow-y-auto">
                {pieSegments.map((seg) => (
                  <div
                    key={seg.name}
                    onMouseEnter={() => setHoveredSlice(seg.name)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] px-2.5 py-1.5 text-xs hover:bg-[var(--dl-surface-subtle)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                      <span className="font-medium text-[var(--dl-ink)] truncate">{seg.name}</span>
                      {seg.overLimit && (
                        <span title="Over monthly limit" className="inline-flex shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5 text-[var(--dl-danger)]" />
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono-num">
                      <span className="text-[var(--dl-ink)] font-semibold">
                        {formatCurrencyAmount(seg.amount, repCurrency, digits, lang)}
                      </span>
                      <span className="text-[11px] text-[var(--dl-ink-muted)]">
                        {formatDigits(seg.percent, digits)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Category Tags & Monthly Limits */}
        <div
          className="lg:col-span-5 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4"
          data-testid="budget-tags-panel"
        >
          <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.budgetTagsTitle}</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newBudgetTag.trim()) return;
              addBudgetCategory(newBudgetTag.trim(), newBudgetTagColor, Number(newBudgetLimit) || 0);
              setMoneyCategory(newBudgetTag.trim());
              setNewBudgetTag('');
              setNewBudgetLimit('');
            }}
            className="space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newBudgetTag}
                onChange={(e) => setNewBudgetTag(e.target.value)}
                placeholder={t.newTagNamePlaceholder}
                data-testid="new-budget-tag-input"
                className="flex-1 min-w-0 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={0}
                step="any"
                value={newBudgetLimit}
                onChange={(e) => setNewBudgetLimit(e.target.value)}
                placeholder={lang === 'fa' ? 'سقف' : 'Limit'}
                className="w-20 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs font-mono-num"
              />
              <input
                type="color"
                value={newBudgetTagColor}
                onChange={(e) => setNewBudgetTagColor(e.target.value)}
                aria-label="Category color"
                className="h-9 w-9 cursor-pointer rounded-lg border border-[var(--dl-border)] p-0.5 shrink-0"
              />
              <button
                type="submit"
                data-testid="add-budget-tag-btn"
                className="rounded-lg bg-[var(--dl-accent)] px-3 py-2 text-xs font-medium text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] whitespace-nowrap"
              >
                {t.addBudgetTagBtn}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {BUDGET_COLOR_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewBudgetTagColor(hex)}
                  aria-label={`Color ${hex}`}
                  className={`h-5 w-5 rounded-full border-2 transition-transform ${
                    newBudgetTagColor.toLowerCase() === hex.toLowerCase()
                      ? 'scale-110 border-[var(--dl-ink)]'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </form>

          <div className="space-y-1.5 max-h-48 overflow-y-auto pt-1">
            {budgetCategories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="font-medium text-[var(--dl-ink)] truncate">{cat.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={cat.monthlyLimit ?? 0}
                    onChange={(e) => updateBudgetCategory(cat.id, { monthlyLimit: Math.max(0, Number(e.target.value) || 0) })}
                    aria-label={`${cat.name} limit`}
                    className="w-20 rounded border border-[var(--dl-border)] bg-[var(--dl-surface)] px-1.5 py-0.5 text-[11px] font-mono-num text-[var(--dl-ink)]"
                  />
                  {budgetCategories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteBudgetCategory(cat.id)}
                      aria-label={t.deleteAria(cat.name)}
                      className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sub-Tabs: Transactions | Accounts | Bills & Subscriptions | Savings Goals */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1 w-fit">
          {[
            { id: 'transactions', label: t.transactionsTab, icon: Receipt },
            { id: 'accounts', label: t.accountsTab, icon: CreditCard },
            { id: 'bills', label: t.billsSubsTab, icon: Repeat },
            { id: 'savings', label: t.savingsTab, icon: PiggyBank },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id as typeof subTab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  active
                    ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-sm'
                    : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* TRANSACTIONS LEDGER */}
        {subTab === 'transactions' && (
          <div className="space-y-1.5">
            {summary.filteredEntries.length === 0 ? (
              <div className="py-8 text-center space-y-2.5">
                <p className="text-xs text-[var(--dl-ink-muted)]">{t.noItems}</p>
                <button
                  type="button"
                  onClick={() => setQuickAddOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.quickAddTransaction}</span>
                </button>
              </div>
            ) : (
              summary.filteredEntries.map((m) => {
                const catColor = resolveBudgetCategoryColor(m.category, budgetCategories);
                const entryCur = m.currency ?? baseCurrency;
                const isScheduled = m.kind === 'scheduled' || m.confirmed === false;
                return (
                  <SwipeableActionRow
                    key={m.id}
                    testId={`money-row-${m.id}`}
                    itemLabel={m.title}
                    onEdit={() => openDetail({ kind: 'money', id: m.id })}
                    onDelete={() => deleteMoneyEntry(m.id)}
                    moreActions={[
                      {
                        id: 'duplicate',
                        label: lang === 'fa' ? 'کپی تراکنش' : 'Duplicate',
                        icon: <Copy className="w-3.5 h-3.5" />,
                        onSelect: () => duplicateMoneyEntry(m.id),
                      },
                      ...(isScheduled
                        ? [
                            {
                              id: 'confirm_paid',
                              label: t.confirmPaidBtn,
                              icon: <Check className="w-3.5 h-3.5" />,
                              onSelect: () => confirmScheduledMoneyEntry(m.id),
                            },
                          ]
                        : []),
                    ]}
                    surfaceClassName="flex items-center justify-between gap-3 border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: m.kind === 'income' ? 'var(--dl-success)' : catColor }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openDetail({ kind: 'money', id: m.id })}
                            className="font-semibold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)] truncate text-start"
                          >
                            {m.title}
                          </button>
                          {m.receiptDataUrl && (
                            <a
                              href={m.receiptDataUrl}
                              download={m.receiptName || 'receipt'}
                              className="inline-flex items-center gap-1 text-[11px] text-[var(--dl-primary-text)] hover:underline"
                            >
                              <FileText className="w-3 h-3" />
                              {m.receiptName || 'Receipt'}
                            </a>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openDetail({ kind: 'money', id: m.id })}
                          className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5 tabular-nums text-start hover:text-[var(--dl-ink)] block"
                        >
                          {m.category}
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          {m.kind === 'income'
                            ? t.incomeOpt
                            : m.kind === 'fixed'
                              ? t.fixedOpt
                              : m.kind === 'transfer'
                                ? t.transferOpt
                                : isScheduled
                                  ? t.scheduledOpt
                                  : t.variableOpt}
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          {formatDateLabel(m.dueDate || m.date, store.preferences.primaryCalendar, digits, false, lang)}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {isScheduled && (
                        <button
                          type="button"
                          onClick={() => confirmScheduledMoneyEntry(m.id)}
                          className="rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--dl-primary-soft-ink)]"
                        >
                          {t.confirmPaidBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openDetail({ kind: 'money', id: m.id })}
                        className={`font-mono-num font-bold hover:underline ${
                          m.kind === 'income'
                            ? 'text-[var(--dl-success)]'
                            : m.kind === 'transfer'
                              ? 'text-[var(--dl-primary-text)]'
                              : 'text-[var(--dl-ink)]'
                        }`}
                      >
                        {m.kind === 'income' ? '+' : m.kind === 'transfer' ? '⇄ ' : '-'}
                        {formatCurrencyAmount(m.amount, entryCur, digits, lang)}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMoneyEntry(m.id)}
                        aria-label={t.deleteAria(m.title)}
                        className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </SwipeableActionRow>
                );
              })
            )}
          </div>
        )}

        {/* FINANCIAL ACCOUNTS */}
        {subTab === 'accounts' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!accName.trim()) return;
                createFinancialAccount({
                  name: accName.trim(),
                  accountType: accType,
                  currency: accCur,
                  initialBalance: Number(accBalance) || 0,
                  color: '#142D50',
                });
                setAccName('');
                setAccBalance('0');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder={lang === 'fa' ? 'نام حساب (مثلاً کارت بانکی)...' : 'Account name...'}
                className="sm:col-span-4 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
              />
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as FinancialAccount['accountType'])}
                className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs text-[var(--dl-ink)]"
              >
                <option value="bank">Bank</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="savings">Savings</option>
                <option value="investment">Investment</option>
              </select>
              <select
                value={accCur}
                onChange={(e) => setAccCur(e.target.value as CurrencyCode)}
                className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs text-[var(--dl-ink)]"
              >
                {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="number"
                step="any"
                value={accBalance}
                onChange={(e) => setAccBalance(e.target.value)}
                placeholder="Balance"
                className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <button
                type="submit"
                className="sm:col-span-1 rounded-lg bg-[var(--dl-accent)] px-3 py-2 text-xs font-medium text-[var(--dl-accent-ink)]"
              >
                {t.addBtn}
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {accountBalances.map((ab) => (
                <div
                  key={ab.account.id}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Wallet className="w-4 h-4 text-[var(--dl-primary-text)] shrink-0" />
                      <span className="text-xs font-bold text-[var(--dl-ink)] truncate">{ab.account.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteFinancialAccount(ab.account.id)}
                      className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                      aria-label={t.deleteAria(ab.account.name)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-base font-bold text-[var(--dl-ink)] font-mono-num">
                    {formatCurrencyAmount(ab.balance, ab.account.currency, digits, lang)}
                  </div>
                  <div className="text-[11px] text-[var(--dl-ink-muted)] font-mono-num">
                    +{formatCurrencyAmount(ab.inflow, ab.account.currency, digits, lang)} · -
                    {formatCurrencyAmount(ab.outflow, ab.account.currency, digits, lang)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BILLS & SUBSCRIPTIONS */}
        {subTab === 'bills' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number(subAmt);
                if (!subTitle.trim() || !amt || amt <= 0) return;
                createSubscription({
                  title: subTitle.trim(),
                  amount: amt,
                  currency: baseCurrency,
                  billingCycle: subCycle,
                  nextBillingDate: subNextDate || today,
                  category: 'Subscriptions',
                  accountId: effectiveAccountId || null,
                  autoConfirm: false,
                  active: true,
                });
                setSubTitle('');
                setSubAmt('');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={subTitle}
                onChange={(e) => setSubTitle(e.target.value)}
                placeholder={lang === 'fa' ? 'نام اشتراک یا قبض...' : 'Subscription or bill...'}
                className="sm:col-span-4 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
              />
              <input
                type="number"
                step="any"
                value={subAmt}
                onChange={(e) => setSubAmt(e.target.value)}
                placeholder={t.moneyAmountPlaceholder}
                className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <select
                value={subCycle}
                onChange={(e) => setSubCycle(e.target.value as Subscription['billingCycle'])}
                className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs text-[var(--dl-ink)]"
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="weekly">Weekly</option>
              </select>
              <input
                type="date"
                value={subNextDate}
                onChange={(e) => setSubNextDate(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <button
                type="submit"
                className="sm:col-span-1 rounded-lg bg-[var(--dl-accent)] px-3 py-2 text-xs font-medium text-[var(--dl-accent-ink)]"
              >
                {t.addBtn}
              </button>
            </form>

            {summary.scheduledPendingEntries.length > 0 && (
              <div className="space-y-2">
                {summary.scheduledPendingEntries.map((entry) => (
                  <SwipeableActionRow
                    key={entry.id}
                    testId={`bill-row-${entry.id}`}
                    itemLabel={entry.title}
                    onEdit={() => openDetail({ kind: 'money', id: entry.id })}
                    onDelete={() => deleteMoneyEntry(entry.id)}
                    moreActions={[
                      {
                        id: 'duplicate',
                        label: lang === 'fa' ? 'کپی قبض' : 'Duplicate',
                        icon: <Copy className="w-3.5 h-3.5" />,
                        onSelect: () => duplicateMoneyEntry(entry.id),
                      },
                      {
                        id: 'confirm_paid',
                        label: t.confirmPaidBtn,
                        icon: <Check className="w-3.5 h-3.5" />,
                        onSelect: () => confirmScheduledMoneyEntry(entry.id),
                      },
                    ]}
                    surfaceClassName="flex items-center justify-between gap-3 border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => openDetail({ kind: 'money', id: entry.id })}
                      className="text-start min-w-0 flex-1 hover:text-[var(--dl-primary-text)]"
                    >
                      <span className="font-semibold text-[var(--dl-ink)]">{entry.title}</span>
                      <span className="ms-2 text-[var(--dl-ink-muted)] tabular-nums">
                        {formatDateLabel(entry.dueDate || entry.date, store.preferences.primaryCalendar, digits, false, lang)}
                      </span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num font-bold text-[var(--dl-ink)]">
                        {formatCurrencyAmount(entry.amount, entry.currency ?? baseCurrency, digits, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => confirmScheduledMoneyEntry(entry.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-accent)] px-2.5 py-1 text-[11px] font-medium text-[var(--dl-accent-ink)]"
                      >
                        <Check className="w-3 h-3" />
                        {t.confirmPaidBtn}
                      </button>
                    </div>
                  </SwipeableActionRow>
                ))}
              </div>
            )}

            <div className="divide-y divide-[var(--dl-border-soft)]">
              {store.subscriptions
                .filter((s) => !s.deletedAt)
                .map((sub) => (
                  <div key={sub.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-[var(--dl-ink)]">{sub.title}</div>
                      <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                        {sub.billingCycle} · {formatDateLabel(sub.nextBillingDate, store.preferences.primaryCalendar, digits, false, lang)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num font-bold text-[var(--dl-ink)]">
                        {formatCurrencyAmount(sub.amount, sub.currency, digits, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteSubscription(sub.id)}
                        className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                        aria-label={t.deleteAria(sub.title)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* SAVINGS GOALS */}
        {subTab === 'savings' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const target = Number(goalTarget);
                if (!goalTitle.trim() || !target || target <= 0) return;
                createSavingsGoal({
                  title: goalTitle.trim(),
                  targetAmount: target,
                  currentAmount: Math.max(0, Number(goalCurrent) || 0),
                  currency: baseCurrency,
                  deadline: null,
                  accountId: effectiveAccountId || null,
                  color: '#2F6F5E',
                });
                setGoalTitle('');
                setGoalTarget('');
                setGoalCurrent('0');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder={lang === 'fa' ? 'نام هدف پس‌انداز...' : 'Savings goal title...'}
                className="sm:col-span-5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
              />
              <input
                type="number"
                step="any"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder={lang === 'fa' ? 'مبلغ هدف' : 'Target amount'}
                className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <input
                type="number"
                step="any"
                value={goalCurrent}
                onChange={(e) => setGoalCurrent(e.target.value)}
                placeholder={lang === 'fa' ? 'موجودی فعلی' : 'Current'}
                className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <button
                type="submit"
                className="sm:col-span-1 rounded-lg bg-[var(--dl-accent)] px-3 py-2 text-xs font-medium text-[var(--dl-accent-ink)]"
              >
                {t.addBtn}
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {store.savingsGoals
                .filter((g) => !g.deletedAt)
                .map((goal) => {
                  const pct = Math.min(100, Math.round((goal.currentAmount / Math.max(1, goal.targetAmount)) * 100));
                  return (
                    <div
                      key={goal.id}
                      className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--dl-ink)]">{goal.title}</span>
                        <button
                          type="button"
                          onClick={() => deleteSavingsGoal(goal.id)}
                          className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                          aria-label={t.deleteAria(goal.title)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono-num text-[var(--dl-ink-muted)]">
                        <span>
                          {formatCurrencyAmount(goal.currentAmount, goal.currency, digits, lang)} /{' '}
                          {formatCurrencyAmount(goal.targetAmount, goal.currency, digits, lang)}
                        </span>
                        <span className="font-semibold text-[var(--dl-success)]">{formatDigits(pct, digits)}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                        <div className="h-full bg-[var(--dl-success)]" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        {[10, 50, 100].map((step) => (
                          <button
                            key={step}
                            type="button"
                            onClick={() => updateSavingsGoal(goal.id, { currentAmount: goal.currentAmount + step })}
                            className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--dl-primary-soft-ink)] font-mono-num"
                          >
                            +{formatDigits(step, digits)}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
