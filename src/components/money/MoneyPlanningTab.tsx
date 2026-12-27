import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Calculator,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Layers,
  PiggyBank,
  Plus,
  Repeat,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { CURRENCY_META, DEFAULT_BUDGET_CATEGORIES, convertCurrencyAmount, formatCurrencyAmount } from '../../core/planner';
import {
  isPrivacyModeEnabled,
  maskMoneyDisplay,
  MONEY_SEMANTIC_PALETTE,
  simulateWhatIfPurchase,
  type MoneyOverviewMetrics,
} from '../../core/moneyEngine';
import type { CurrencyCode, MoneyDebtItem, MoneyWishlistItem, Subscription } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';
import { DualDatePicker } from '../shared/DualDatePicker';
import { SwipeableActionRow } from '../shared/SwipeableActionRow';

interface MoneyPlanningTabProps {
  metrics: MoneyOverviewMetrics;
  todayIsoStr: string;
  initialSection?: 'budgets' | 'goals' | 'bills' | 'whatif' | 'tools';
  focusedCategory?: string | null;
}

export const MoneyPlanningTab: React.FC<MoneyPlanningTabProps> = ({
  metrics,
  todayIsoStr,
  initialSection = 'budgets',
  focusedCategory = null,
}) => {
  const {
    store,
    openDetail,
    updateMoneySettings,
    addBudgetCategory,
    updateBudgetCategory,
    deleteBudgetCategory,
    createSavingsGoal,
    contributeToSavingsGoal,
    deleteSavingsGoal,
    createSubscription,
    updateSubscription,
    deleteSubscription,
    addMoneyEntry,
    duplicateMoneyEntry,
    deleteMoneyEntry,
    confirmScheduledMoneyEntry,
    toggleNoSpendDay,
  } = useDayline();

  const [subTab, setSubTab] = useState<'budgets' | 'goals' | 'bills' | 'whatif' | 'tools'>(initialSection);

  // Budget category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatLimit, setNewCatLimit] = useState('');
  const [newCatColor, setNewCatColor] = useState(MONEY_SEMANTIC_PALETTE[0]);
  const [subcatDrafts, setSubcatDrafts] = useState<Record<string, string>>({});

  // Envelope reallocation form
  const [fromCatId, setFromCatId] = useState('');
  const [toCatId, setToCatId] = useState('');
  const [reallocAmount, setReallocAmount] = useState('');

  // Savings goal form
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalDeadline, setGoalDeadline] = useState<string | null>(null);
  const [goalAccountId, setGoalAccountId] = useState('');
  const [goalProjectId, setGoalProjectId] = useState('');
  const [goalContribInput, setGoalContribInput] = useState<Record<string, string>>({});

  // Subscription / Scheduled bill form
  const [subTitle, setSubTitle] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subCycle, setSubCycle] = useState<Subscription['billingCycle']>('monthly');
  const [subNextDate, setSubNextDate] = useState(todayIsoStr);
  const [subCategory, setSubCategory] = useState('Subscriptions');

  // What-if simulator state (does NOT touch store unless user commits)
  const [simTitle, setSimTitle] = useState('');
  const [simAmount, setSimAmount] = useState('120');
  const [simCurrency, setSimCurrency] = useState<CurrencyCode>(
    store?.moneySettings.currency ?? 'USD'
  );
  const [simCategory, setSimCategory] = useState(
    focusedCategory || store?.moneySettings.categories?.[0]?.name || 'Shopping'
  );

  // Progressive disclosure extra planning tools
  const [openTool, setOpenTool] = useState<'wishlist' | 'debts' | 'nospend' | 'review' | null>(null);
  const [wishTitle, setWishTitle] = useState('');
  const [wishCost, setWishCost] = useState('');
  const [wishPriority, setWishPriority] = useState<MoneyWishlistItem['priority']>('medium');
  const [debtPerson, setDebtPerson] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtDir, setDebtDir] = useState<MoneyDebtItem['direction']>('owed_to_me');
  const [debtShared, setDebtShared] = useState(false);

  const simResult = useMemo(() => {
    if (!store) return null;
    return simulateWhatIfPurchase(
      {
        amount: Math.max(0, Number(simAmount) || 0),
        currency: simCurrency,
        category: simCategory || 'General',
      },
      metrics,
      store.moneySettings
    );
  }, [store, simAmount, simCurrency, simCategory, metrics]);

  if (!store) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const settings = store.moneySettings;
  const baseCur = settings.currency;
  const repCur = metrics.reportingCurrency;
  const privacyOn = isPrivacyModeEnabled(settings);

  const fmtAmt = (amt: number, cur: CurrencyCode = repCur) =>
    maskMoneyDisplay(formatCurrencyAmount(amt, cur, digits, lang), settings, 'amount');

  const categories =
    settings.categories?.length > 0 ? settings.categories : DEFAULT_BUDGET_CATEGORIES;
  const activeAccounts = store.financialAccounts.filter((a) => !a.deletedAt && !a.archivedAt);
  const activeProjects = store.projects.filter((p) => !p.deletedAt && !p.archivedAt);
  const activeGoals = store.savingsGoals.filter((g) => !g.deletedAt);
  const activeSubs = store.subscriptions.filter((s) => !s.deletedAt);
  const scheduledEntries = store.moneyEntries.filter(
    (e) => !e.deletedAt && (e.kind === 'scheduled' || e.confirmed === false)
  );

  const monthlySubEquiv = activeSubs
    .filter((s) => s.active)
    .reduce((sum, s) => {
      const converted = convertCurrencyAmount(s.amount, s.currency, repCur, settings.exchangeRates);
      if (s.billingCycle === 'weekly') return sum + converted * 4.33;
      if (s.billingCycle === 'yearly') return sum + converted / 12;
      return sum + converted;
    }, 0);
  const yearlySubEquiv = monthlySubEquiv * 12;

  const planningItems = settings.planningItems ?? {
    wishlist: [],
    debts: [],
    noSpendDates: [],
  };
  const wishlist = planningItems.wishlist ?? [];
  const debts = planningItems.debts ?? [];
  const noSpendDates = planningItems.noSpendDates ?? [];

  const handleApplyRolloverCarryover = () => {
    const unusedOverall = Math.max(0, Math.round((metrics.overallBudget - metrics.periodExpenses) * 100) / 100);
    const updatedCats = categories.map((cat) => {
      const status = metrics.categories.find((c) => c.id === cat.id);
      const unusedCat = status ? Math.max(0, Math.round((cat.monthlyLimit - status.spent) * 100) / 100) : 0;
      return { ...cat, rolloverBalance: unusedCat };
    });
    updateMoneySettings({
      rolloverEnabled: true,
      rolloverBalance: unusedOverall,
      categories: updatedCats,
    });
  };

  const handleReallocate = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(reallocAmount);
    if (!fromCatId || !toCatId || fromCatId === toCatId || !amt || amt <= 0) return;
    const fromCat = categories.find((c) => c.id === fromCatId);
    const toCat = categories.find((c) => c.id === toCatId);
    if (!fromCat || !toCat) return;
    const transferable = Math.min(amt, fromCat.monthlyLimit);
    updateMoneySettings({
      categories: categories.map((c) => {
        if (c.id === fromCatId) return { ...c, monthlyLimit: Math.max(0, Math.round((c.monthlyLimit - transferable) * 100) / 100) };
        if (c.id === toCatId) return { ...c, monthlyLimit: Math.round((c.monthlyLimit + transferable) * 100) / 100 };
        return c;
      }),
    });
    setReallocAmount('');
  };

  return (
    <div className="space-y-4" data-testid="money-planning-tab">
      {/* Compact Planning Navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[var(--dl-surface-muted)] p-1">
        {(
          [
            { id: 'budgets', label: isFa ? 'بودجه‌بندی' : 'Budgets', icon: Layers },
            { id: 'goals', label: isFa ? 'اهداف پس‌انداز' : 'Goals', icon: PiggyBank },
            { id: 'bills', label: isFa ? 'قبوض و اشتراک' : 'Bills & Subs', icon: CalendarClock },
            { id: 'whatif', label: isFa ? 'شبیه‌ساز خرید' : 'What-if', icon: Calculator },
            { id: 'tools', label: isFa ? 'ابزارهای بیشتر' : 'More Tools', icon: Sparkles },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`planning-tab-${tab.id}`}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs'
                  : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. BUDGETS & ENVELOPES */}
      {subTab === 'budgets' && (
        <div className="space-y-4">
          {/* Budgeting Method, Overall Budget & Rollover Controls */}
          <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">
                  {isFa ? 'پیکربندی بودجه دوره' : 'Budgeting Method & Overall Cap'}
                </h3>
                <p className="text-[11px] text-[var(--dl-ink-muted)]">
                  {isFa
                    ? 'سقف کل بودجه مستقل از جمع دسته‌بندی‌ها محاسبه می‌شود.'
                    : 'Your overall budget remains independent from category allocations.'}
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[var(--dl-surface-muted)] p-0.5 text-[11px]">
                {(
                  [
                    { id: 'simple', label: isFa ? 'ساده' : 'Simple' },
                    { id: 'category', label: isFa ? 'دسته‌بندی' : 'Category' },
                    { id: 'envelope', label: isFa ? 'پاکتی (Envelope)' : 'Envelope' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateMoneySettings({ budgetMethod: m.id })}
                    className={`min-h-[30px] px-2.5 rounded-lg font-medium whitespace-nowrap ${
                      (settings.budgetMethod ?? 'category') === m.id
                        ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs'
                        : 'text-[var(--dl-ink-muted)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? `بودجه کل دوره (${baseCur})` : `Overall Period Budget (${baseCur})`}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={settings.monthlyBudget}
                  onChange={(e) =>
                    updateMoneySettings({ monthlyBudget: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs font-mono-num text-[var(--dl-ink)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'بازه بودجه‌بندی' : 'Budget Period'}
                </label>
                <select
                  value={settings.periodType ?? 'monthly'}
                  onChange={(e) =>
                    updateMoneySettings({ periodType: e.target.value as 'monthly' | 'weekly' | 'custom' })
                  }
                  className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs text-[var(--dl-ink)]"
                >
                  <option value="monthly">{isFa ? 'ماهانه' : 'Monthly'}</option>
                  <option value="weekly">{isFa ? 'هفتگی' : 'Weekly'}</option>
                  <option value="custom">{isFa ? 'بازه دلخواه' : 'Custom Range'}</option>
                </select>
              </div>

              <div className="flex flex-col justify-end gap-1.5">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.rolloverEnabled)}
                    onChange={(e) => updateMoneySettings({ rolloverEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[var(--dl-brand)]"
                  />
                  <span>{isFa ? 'انتقال مانده دوره قبل (Rollover)' : 'Enable unused rollover'}</span>
                </label>
                {settings.rolloverEnabled && (
                  <button
                    type="button"
                    onClick={handleApplyRolloverCarryover}
                    className="min-h-[32px] rounded-xl bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] px-3 text-[11px] font-semibold"
                  >
                    {isFa ? 'انتقال مانده مصرف‌نشده به دوره جدید' : 'Carry Over Unused Funds'}
                  </button>
                )}
              </div>
            </div>

            {metrics.allocationExceedsOverall && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {isFa
                    ? `جمع سقف دسته‌بندی‌ها (${fmtAmt(metrics.totalCategoryAllocations)}) از بودجه کل دوره (${fmtAmt(metrics.overallBudget)}) بیشتر است.`
                    : `Category limits (${fmtAmt(metrics.totalCategoryAllocations)}) exceed your overall budget (${fmtAmt(metrics.overallBudget)}).`}
                </span>
              </div>
            )}
          </section>

          {/* Category Limits + Subcategories + Reallocation */}
          {(settings.budgetMethod ?? 'category') !== 'simple' && (
            <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[var(--dl-ink)]">
                  {isFa ? 'دسته‌بندی‌ها و پاکت‌های بودجه' : 'Categories, Envelopes & Subcategories'}
                </h4>
                <span className="text-xs font-mono-num text-[var(--dl-ink-muted)]">
                  {isFa ? 'کل تخصیص:' : 'Allocated:'} {fmtAmt(metrics.totalCategoryAllocations)}
                </span>
              </div>

              {/* Add category */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newCatName.trim()) return;
                  addBudgetCategory(newCatName.trim(), newCatColor, Math.max(0, Number(newCatLimit) || 0));
                  setNewCatName('');
                  setNewCatLimit('');
                }}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2"
              >
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder={isFa ? 'نام دسته‌بندی جدید...' : 'New category name...'}
                  className="sm:col-span-5 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs text-[var(--dl-ink)]"
                />
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={newCatLimit}
                  onChange={(e) => setNewCatLimit(e.target.value)}
                  placeholder={isFa ? `سقف (${baseCur})` : `Limit (${baseCur})`}
                  className="sm:col-span-3 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs font-mono-num text-[var(--dl-ink)]"
                />
                <div className="sm:col-span-2 flex items-center gap-1">
                  {MONEY_SEMANTIC_PALETTE.slice(0, 5).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setNewCatColor(col)}
                      aria-label={col}
                      className={`w-6 h-6 rounded-full border-2 ${
                        newCatColor === col ? 'border-[var(--dl-ink)] scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[38px] rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
                >
                  {isFa ? 'افزودن' : 'Add'}
                </button>
              </form>

              {/* Existing Categories List */}
              <div className="space-y-2.5">
                {categories.map((cat) => {
                  const status = metrics.categories.find((c) => c.id === cat.id);
                  const spent = status?.spent ?? 0;
                  const isFocused = focusedCategory && focusedCategory.toLowerCase() === cat.name.toLowerCase();
                  return (
                    <div
                      key={cat.id}
                      className={`rounded-xl border p-3 space-y-2 ${
                        isFocused
                          ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)]/30'
                          : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                          <span className="text-xs font-bold text-[var(--dl-ink)] truncate">{cat.name}</span>
                          {status && status.overBudget && (
                            <span className="text-[10px] font-semibold text-[var(--dl-danger)]">
                              {isFa ? 'خروج از سقف' : 'Over'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono-num text-[var(--dl-ink-muted)]">
                            {isFa ? 'مصرف:' : 'Spent:'} {fmtAmt(spent)}
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            aria-label={`${cat.name} limit`}
                            value={cat.monthlyLimit}
                            onChange={(e) =>
                              updateBudgetCategory(cat.id, {
                                monthlyLimit: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-24 min-h-[32px] rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 text-xs font-mono-num text-[var(--dl-ink)]"
                          />
                          <button
                            type="button"
                            onClick={() => deleteBudgetCategory(cat.id)}
                            aria-label={`Delete ${cat.name}`}
                            className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)] p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Subcategories */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {(cat.subcategories ?? []).map((sub) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={() =>
                              updateBudgetCategory(cat.id, {
                                subcategories: (cat.subcategories ?? []).filter((s) => s !== sub),
                              })
                            }
                            className="px-2 py-0.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-danger)]"
                          >
                            {sub} ×
                          </button>
                        ))}
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            value={subcatDrafts[cat.id] ?? ''}
                            onChange={(e) =>
                              setSubcatDrafts((prev) => ({ ...prev, [cat.id]: e.target.value }))
                            }
                            placeholder={isFa ? '+ زیردسته' : '+ subcategory'}
                            className="w-24 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] px-2 py-0.5 text-[11px] text-[var(--dl-ink)]"
                          />
                          {(subcatDrafts[cat.id] ?? '').trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                const val = (subcatDrafts[cat.id] ?? '').trim();
                                if (!val) return;
                                updateBudgetCategory(cat.id, {
                                  subcategories: Array.from(new Set([...(cat.subcategories ?? []), val])),
                                });
                                setSubcatDrafts((prev) => ({ ...prev, [cat.id]: '' }));
                              }}
                              className="px-2 py-0.5 rounded-lg bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold"
                            >
                              +
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reallocate Funds Between Categories / Envelopes */}
              {categories.length >= 2 && (
                <form
                  onSubmit={handleReallocate}
                  className="pt-3 border-t border-[var(--dl-border-soft)] grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                >
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">
                      {isFa ? 'انتقال بودجه از دسته' : 'Move budget from'}
                    </label>
                    <select
                      value={fromCatId}
                      onChange={(e) => setFromCatId(e.target.value)}
                      className="w-full min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
                    >
                      <option value="">{isFa ? 'انتخاب...' : 'Select...'}</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">
                      {isFa ? 'به دسته' : 'To'}
                    </label>
                    <select
                      value={toCatId}
                      onChange={(e) => setToCatId(e.target.value)}
                      className="w-full min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
                    >
                      <option value="">{isFa ? 'انتخاب...' : 'Select...'}</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">
                      {isFa ? 'مبلغ' : 'Amount'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={reallocAmount}
                      onChange={(e) => setReallocAmount(e.target.value)}
                      className="w-full min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs font-mono-num text-[var(--dl-ink)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="sm:col-span-2 min-h-[36px] rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>{isFa ? 'جابجایی' : 'Move'}</span>
                  </button>
                </form>
              )}
            </section>
          )}
        </div>
      )}

      {/* 2. SAVINGS GOALS */}
      {subTab === 'goals' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'هدف پس‌انداز جدید' : 'Create Savings Goal'}
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const target = Number(goalTarget);
                if (!goalTitle.trim() || !target || target <= 0) return;
                createSavingsGoal({
                  title: goalTitle.trim(),
                  targetAmount: target,
                  currentAmount: Math.max(0, Number(goalCurrent) || 0),
                  currency: baseCur,
                  deadline: goalDeadline,
                  accountId: goalAccountId || null,
                  projectId: goalProjectId || null,
                  color: '#2F6F5E',
                });
                setGoalTitle('');
                setGoalTarget('');
                setGoalCurrent('0');
                setGoalDeadline(null);
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
            >
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder={isFa ? 'عنوان هدف پس‌انداز...' : 'Goal title (e.g. Emergency Fund)...'}
                className="sm:col-span-4 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs text-[var(--dl-ink)]"
              />
              <input
                type="number"
                min={1}
                step="any"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder={isFa ? `مبلغ هدف (${baseCur})` : `Target (${baseCur})`}
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <input
                type="number"
                min={0}
                step="any"
                value={goalCurrent}
                onChange={(e) => setGoalCurrent(e.target.value)}
                placeholder={isFa ? 'پس‌انداز فعلی' : 'Starting'}
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <select
                value={goalAccountId}
                onChange={(e) => setGoalAccountId(e.target.value)}
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs text-[var(--dl-ink)]"
              >
                <option value="">{isFa ? 'بدون حساب متصل' : 'No linked account'}</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <select
                value={goalProjectId}
                onChange={(e) => setGoalProjectId(e.target.value)}
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs text-[var(--dl-ink)]"
              >
                <option value="">{isFa ? 'بدون پروژه' : 'No project'}</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
              <div className="sm:col-span-8">
                <DualDatePicker
                  id="goal-deadline"
                  label={isFa ? 'تاریخ هدف (اختیاری)' : 'Target date (optional)'}
                  value={goalDeadline}
                  onChange={setGoalDeadline}
                />
              </div>
              <button
                type="submit"
                className="sm:col-span-4 min-h-[40px] self-end rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isFa ? 'ایجاد هدف' : 'Create Goal'}</span>
              </button>
            </form>
          </section>

          {activeGoals.length === 0 ? (
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-6 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'هنوز هدف پس‌اندازی تعریف نشده است.' : 'No savings goals yet. Create one to reserve funds without inflating expenses.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeGoals.map((goal) => {
                const pct = Math.min(100, Math.round((goal.currentAmount / Math.max(1, goal.targetAmount)) * 100));
                const linkedAcc = activeAccounts.find((a) => a.id === goal.accountId);
                const linkedProj = activeProjects.find((p) => p.id === goal.projectId);
                return (
                  <div
                    key={goal.id}
                    className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[var(--dl-ink)]">{goal.title}</div>
                        <div className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5">
                          {linkedAcc ? linkedAcc.name : isFa ? 'رزرو مجازی' : 'Virtual reserve'}
                          {linkedProj ? ` · ${linkedProj.title}` : ''}
                          {goal.deadline ? ` · ${formatDateLabel(goal.deadline, calSys, digits, true, lang)}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteSavingsGoal(goal.id)}
                        aria-label={`Delete ${goal.title}`}
                        className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)] p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs font-mono-num tabular-nums">
                      <span className="text-[var(--dl-ink)] font-semibold">
                        {fmtAmt(goal.currentAmount, goal.currency)} / {fmtAmt(goal.targetAmount, goal.currency)}
                      </span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {privacyOn ? '••%' : `${formatDigits(pct, digits)}%`}
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={goalContribInput[goal.id] ?? ''}
                        onChange={(e) =>
                          setGoalContribInput((prev) => ({ ...prev, [goal.id]: e.target.value }))
                        }
                        placeholder={isFa ? 'مبلغ واریز...' : 'Amount...'}
                        className="flex-1 min-w-[90px] min-h-[34px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const amt = Number(goalContribInput[goal.id]);
                          if (!amt || amt <= 0) return;
                          contributeToSavingsGoal(goal.id, amt, goal.accountId);
                          setGoalContribInput((prev) => ({ ...prev, [goal.id]: '' }));
                        }}
                        className="min-h-[34px] px-3 rounded-xl bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Target className="w-3.5 h-3.5" />
                        <span>{isFa ? 'افزودن پس‌انداز' : 'Contribute'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. SCHEDULED BILLS & SUBSCRIPTIONS */}
      {subTab === 'bills' && (
        <div className="space-y-4">
          {/* Subscription Summary Strip */}
          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">
                {isFa ? 'میانگین هزینه ماهانه اشتراک‌ها' : 'Monthly Subscriptions'}
              </div>
              <div className="mt-1 text-lg font-bold font-mono-num tabular-nums text-[var(--dl-ink)]">
                {fmtAmt(monthlySubEquiv)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">
                {isFa ? 'معادل سالانه' : 'Yearly Cost'}
              </div>
              <div className="mt-1 text-lg font-bold font-mono-num tabular-nums text-[var(--dl-ink)]">
                {fmtAmt(yearlySubEquiv)}
              </div>
            </div>
          </section>

          {/* Add Recurring Subscription */}
          <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'افزودن اشتراک یا قبض دوره‌ای' : 'Add Recurring Subscription / Bill'}
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number(subAmount);
                if (!subTitle.trim() || !amt || amt <= 0) return;
                createSubscription({
                  title: subTitle.trim(),
                  amount: amt,
                  currency: baseCur,
                  billingCycle: subCycle,
                  nextBillingDate: subNextDate || todayIsoStr,
                  category: subCategory || 'Subscriptions',
                  accountId: activeAccounts[0]?.id ?? null,
                  autoConfirm: false,
                  active: true,
                });
                setSubTitle('');
                setSubAmount('');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={subTitle}
                onChange={(e) => setSubTitle(e.target.value)}
                placeholder={isFa ? 'عنوان (مثلاً اینترنت، کرایه)...' : 'Title (e.g. Internet, Rent)...'}
                className="sm:col-span-4 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs text-[var(--dl-ink)]"
              />
              <input
                type="number"
                min={0}
                step="any"
                value={subAmount}
                onChange={(e) => setSubAmount(e.target.value)}
                placeholder={isFa ? `مبلغ (${baseCur})` : `Amount (${baseCur})`}
                className="sm:col-span-2 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <select
                value={subCycle}
                onChange={(e) => setSubCycle(e.target.value as Subscription['billingCycle'])}
                className="sm:col-span-2 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs text-[var(--dl-ink)]"
              >
                <option value="monthly">{isFa ? 'ماهانه' : 'Monthly'}</option>
                <option value="weekly">{isFa ? 'هفتگی' : 'Weekly'}</option>
                <option value="yearly">{isFa ? 'سالانه' : 'Yearly'}</option>
              </select>
              <input
                type="date"
                value={subNextDate}
                onChange={(e) => setSubNextDate(e.target.value)}
                className="sm:col-span-2 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[38px] rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
              >
                {isFa ? 'ثبت' : 'Add'}
              </button>
            </form>
          </section>

          {/* Pending Scheduled Entries */}
          {scheduledEntries.length > 0 && (
            <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
              <h4 className="text-sm font-bold text-[var(--dl-ink)]">
                {isFa ? 'پرداخت‌های زمان‌بندی‌شده (در انتظار)' : 'Scheduled Payments (Pending)'}
              </h4>
              <div className="space-y-1.5">
                {scheduledEntries.map((entry) => (
                  <SwipeableActionRow
                    key={entry.id}
                    testId={`bill-row-${entry.id}`}
                    itemLabel={entry.title}
                    onEdit={() => openDetail({ kind: 'money', id: entry.id })}
                    onDelete={() => deleteMoneyEntry(entry.id)}
                    moreActions={[
                      {
                        id: 'duplicate',
                        label: isFa ? 'کپی' : 'Duplicate',
                        icon: <Copy className="w-3.5 h-3.5" />,
                        onSelect: () => duplicateMoneyEntry(entry.id),
                      },
                      {
                        id: 'confirm',
                        label: isFa ? 'تأیید پرداخت' : 'Confirm Paid',
                        icon: <Check className="w-3.5 h-3.5" />,
                        onSelect: () => confirmScheduledMoneyEntry(entry.id),
                      },
                    ]}
                    surfaceClassName="flex items-center justify-between gap-3 border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 rounded-xl text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => openDetail({ kind: 'money', id: entry.id })}
                      className="text-start min-w-0 flex-1"
                    >
                      <span className="font-semibold text-[var(--dl-ink)]">{entry.title}</span>
                      <span className="ms-2 text-[var(--dl-ink-muted)] tabular-nums">
                        {formatDateLabel(entry.dueDate || entry.date, calSys, digits, true, lang)}
                      </span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num font-bold text-[var(--dl-ink)]">
                        {fmtAmt(entry.amount, entry.currency ?? baseCur)}
                      </span>
                      <button
                        type="button"
                        onClick={() => confirmScheduledMoneyEntry(entry.id)}
                        className="min-h-[30px] px-2.5 rounded-lg bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        <span>{isFa ? 'تأیید پرداخت' : 'Pay'}</span>
                      </button>
                    </div>
                  </SwipeableActionRow>
                ))}
              </div>
            </section>
          )}

          {/* Active Subscriptions List */}
          <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2">
            <h4 className="text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'اشتراک‌های فعال' : 'Subscriptions'}
            </h4>
            {activeSubs.length === 0 ? (
              <p className="text-xs text-[var(--dl-ink-muted)]">
                {isFa ? 'اشتراکی ثبت نشده است.' : 'No recurring subscriptions recorded.'}
              </p>
            ) : (
              <div className="divide-y divide-[var(--dl-border-soft)]">
                {activeSubs.map((sub) => (
                  <div key={sub.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--dl-ink)] truncate">{sub.title}</div>
                      <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                        <Repeat className="w-3 h-3 inline me-1" />
                        {sub.billingCycle} · {formatDateLabel(sub.nextBillingDate, calSys, digits, true, lang)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono-num font-bold text-[var(--dl-ink)]">
                        {fmtAmt(sub.amount, sub.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateSubscription(sub.id, { active: !sub.active })}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-medium ${
                          sub.active
                            ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--dl-border)] text-[var(--dl-ink-muted)]'
                        }`}
                      >
                        {sub.active ? (isFa ? 'فعال' : 'Active') : (isFa ? 'متوقف' : 'Paused')}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubscription(sub.id)}
                        aria-label={`Delete ${sub.title}`}
                        className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 4. WHAT-IF PURCHASE SIMULATOR (ONLY INSIDE PLANNING) */}
      {subTab === 'whatif' && simResult && (
        <section
          data-testid="money-whatif-simulator"
          className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-4"
        >
          <div>
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'شبیه‌ساز خرید (بدون تغییر داده‌ها)' : 'What-If Purchase Simulator'}
            </h3>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
              {isFa
                ? 'پیش‌نمایش اثر یک خرید روی مانده بودجه، سهمیه روزانه و بودجه دسته‌بندی پیش از ثبت واقعی.'
                : 'Preview the impact of a potential purchase on your budget and daily allowance before committing.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={simTitle}
              onChange={(e) => setSimTitle(e.target.value)}
              placeholder={isFa ? 'نام خرید فرضی (اختیاری)...' : 'Purchase item (optional)...'}
              className="sm:col-span-4 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs text-[var(--dl-ink)]"
            />
            <input
              type="number"
              min={0}
              step="any"
              value={simAmount}
              onChange={(e) => setSimAmount(e.target.value)}
              placeholder={isFa ? 'مبلغ' : 'Amount'}
              className="sm:col-span-3 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs font-mono-num text-[var(--dl-ink)]"
            />
            <select
              value={simCurrency}
              onChange={(e) => setSimCurrency(e.target.value as CurrencyCode)}
              className="sm:col-span-2 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs text-[var(--dl-ink)]"
            >
              {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={simCategory}
              onChange={(e) => setSimCategory(e.target.value)}
              className="sm:col-span-3 min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs text-[var(--dl-ink)]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Impact Readout */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--dl-ink-muted)]">
                {isFa ? 'مبلغ قابل خرج پس از خرید' : 'Available After Purchase'}
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono-num tabular-nums">
                <span className="text-xs line-through text-[var(--dl-ink-subtle)]">
                  {fmtAmt(simResult.beforeAvailable)}
                </span>
                <span className={`text-base font-bold ${simResult.willExhaustAvailableFunds ? 'text-[var(--dl-danger)]' : 'text-[var(--dl-ink)]'}`}>
                  {fmtAmt(simResult.afterAvailable)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--dl-ink-muted)]">
                {isFa ? 'سهمیه روزانه جدید' : 'Daily Allowance Impact'}
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono-num tabular-nums">
                <span className="text-xs line-through text-[var(--dl-ink-subtle)]">
                  {fmtAmt(simResult.beforeDaily)}
                </span>
                <span className="text-base font-bold text-[var(--dl-ink)]">
                  {fmtAmt(simResult.afterDaily)} / {isFa ? 'روز' : 'd'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3">
              <div className="text-[11px] text-[var(--dl-ink-muted)]">
                {simCategory} {isFa ? 'بودجه' : 'Category'}
              </div>
              <div className="mt-1 font-mono-num tabular-nums text-sm font-bold text-[var(--dl-ink)]">
                <span className={simResult.willExceedCategoryLimit ? 'text-[var(--dl-danger)]' : ''}>
                  {fmtAmt(simResult.categoryAfterSpent)}
                </span>
                {simResult.categoryLimit > 0 && (
                  <span className="text-xs font-normal text-[var(--dl-ink-muted)]">
                    {' / '}
                    {fmtAmt(simResult.categoryLimit)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {(simResult.willExceedOverallBudget || simResult.willExceedCategoryLimit || simResult.willExhaustAvailableFunds) && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {simResult.willExhaustAvailableFunds
                  ? isFa
                    ? 'این خرید موجودی قابل خرج مطمئن شما را منفی می‌کند.'
                    : 'This purchase exhausts your safe available funds.'
                  : simResult.willExceedCategoryLimit
                    ? isFa
                      ? `این خرید سقف دسته ${simCategory} را رد می‌کند.`
                      : `This purchase exceeds your ${simCategory} category budget.`
                    : isFa
                      ? 'این خرید از بودجه کل دوره فراتر می‌رود.'
                      : 'This purchase pushes total expenses over your period budget.'}
              </span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                const amt = Number(simAmount);
                if (!amt || amt <= 0) return;
                addMoneyEntry({
                  kind: 'variable',
                  title: simTitle.trim() || (isFa ? `خرید ${simCategory}` : `${simCategory} purchase`),
                  amount: amt,
                  currency: simCurrency,
                  category: simCategory || 'Shopping',
                  date: todayIso(),
                  dueDate: null,
                  confirmed: true,
                  accountId: activeAccounts[0]?.id ?? null,
                  toAccountId: null,
                  projectId: null,
                  tagIds: [],
                  receiptDataUrl: null,
                  receiptName: null,
                  recurringMonthly: false,
                });
                setSimTitle('');
              }}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
            >
              {isFa ? 'ثبت واقعی این خرید' : 'Record This Purchase'}
            </button>
          </div>
        </section>
      )}

      {/* 5. PROGRESSIVE DISCLOSURE TOOLS (Wishlist, Debts, No-Spend, Period Review) */}
      {subTab === 'tools' && (
        <div className="space-y-3">
          {/* Wishlist */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenTool(openTool === 'wishlist' ? null : 'wishlist')}
              className="w-full px-4 py-3 flex items-center justify-between text-start"
            >
              <div>
                <div className="text-sm font-bold text-[var(--dl-ink)]">
                  {isFa ? 'لیست آرزوها و خریدهای برنامه‌ریزی‌شده' : 'Wishlist & Purchase Planning'}
                </div>
                <div className="text-[11px] text-[var(--dl-ink-muted)]">
                  {formatDigits(wishlist.filter((w) => !w.purchased).length, digits)} {isFa ? 'مورد فعال' : 'planned items'}
                </div>
              </div>
              {openTool === 'wishlist' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {openTool === 'wishlist' && (
              <div className="px-4 pb-4 space-y-3 border-t border-[var(--dl-border-soft)] pt-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cost = Number(wishCost);
                    if (!wishTitle.trim() || !cost || cost <= 0) return;
                    const item: MoneyWishlistItem = {
                      id: `wish-${crypto.randomUUID().slice(0, 8)}`,
                      title: wishTitle.trim(),
                      estimatedCost: cost,
                      currency: baseCur,
                      category: 'Shopping',
                      priority: wishPriority,
                      targetDate: null,
                      purchased: false,
                      notes: '',
                    };
                    updateMoneySettings({
                      planningItems: { ...planningItems, wishlist: [...wishlist, item] },
                    });
                    setWishTitle('');
                    setWishCost('');
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    value={wishTitle}
                    onChange={(e) => setWishTitle(e.target.value)}
                    placeholder={isFa ? 'آیتم مورد نظر...' : 'Planned item...'}
                    className="sm:col-span-5 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={wishCost}
                    onChange={(e) => setWishCost(e.target.value)}
                    placeholder={isFa ? 'برآورد هزینه' : 'Est. cost'}
                    className="sm:col-span-3 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs font-mono-num"
                  />
                  <select
                    value={wishPriority}
                    onChange={(e) => setWishPriority(e.target.value as MoneyWishlistItem['priority'])}
                    className="sm:col-span-2 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs"
                  >
                    <option value="high">{isFa ? 'فوری' : 'High'}</option>
                    <option value="medium">{isFa ? 'متوسط' : 'Medium'}</option>
                    <option value="low">{isFa ? 'کم' : 'Low'}</option>
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 min-h-[36px] rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
                  >
                    {isFa ? 'افزودن' : 'Add'}
                  </button>
                </form>

                {wishlist.map((w) => (
                  <div key={w.id} className="flex items-center justify-between gap-2 text-xs py-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateMoneySettings({
                          planningItems: {
                            ...planningItems,
                            wishlist: wishlist.map((x) =>
                              x.id === w.id ? { ...x, purchased: !x.purchased } : x
                            ),
                          },
                        })
                      }
                      className={`text-start flex-1 truncate ${w.purchased ? 'line-through text-[var(--dl-ink-subtle)]' : 'font-medium text-[var(--dl-ink)]'}`}
                    >
                      {w.title}
                    </button>
                    <span className="font-mono-num font-semibold text-[var(--dl-ink)]">
                      {fmtAmt(w.estimatedCost, w.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSimTitle(w.title);
                        setSimAmount(String(w.estimatedCost));
                        setSimCurrency(w.currency);
                        setSubTab('whatif');
                      }}
                      className="text-[11px] font-semibold text-[var(--dl-primary-text)] hover:underline"
                    >
                      {isFa ? 'شبیه‌سازی' : 'Simulate'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Debts, Loans & Shared Expenses */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenTool(openTool === 'debts' ? null : 'debts')}
              className="w-full px-4 py-3 flex items-center justify-between text-start"
            >
              <div>
                <div className="text-sm font-bold text-[var(--dl-ink)]">
                  {isFa ? 'طلب، بدهی و هزینه‌های مشترک' : 'Debts, Loans & Shared Expenses'}
                </div>
                <div className="text-[11px] text-[var(--dl-ink-muted)]">
                  {formatDigits(debts.filter((d) => !d.settled).length, digits)} {isFa ? 'مورد باز' : 'open balances'}
                </div>
              </div>
              {openTool === 'debts' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {openTool === 'debts' && (
              <div className="px-4 pb-4 space-y-3 border-t border-[var(--dl-border-soft)] pt-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const amt = Number(debtAmount);
                    if (!debtPerson.trim() || !amt || amt <= 0) return;
                    const item: MoneyDebtItem = {
                      id: `debt-${crypto.randomUUID().slice(0, 8)}`,
                      person: debtPerson.trim(),
                      direction: debtDir,
                      amount: amt,
                      paidAmount: 0,
                      currency: baseCur,
                      dueDate: null,
                      note: '',
                      settled: false,
                      isSharedExpense: debtShared,
                    };
                    updateMoneySettings({
                      planningItems: { ...planningItems, debts: [...debts, item] },
                    });
                    setDebtPerson('');
                    setDebtAmount('');
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    value={debtPerson}
                    onChange={(e) => setDebtPerson(e.target.value)}
                    placeholder={isFa ? 'نام شخص / گروه...' : 'Person / group...'}
                    className="sm:col-span-4 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={debtAmount}
                    onChange={(e) => setDebtAmount(e.target.value)}
                    placeholder={isFa ? 'مبلغ' : 'Amount'}
                    className="sm:col-span-3 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs font-mono-num"
                  />
                  <select
                    value={debtDir}
                    onChange={(e) => setDebtDir(e.target.value as MoneyDebtItem['direction'])}
                    className="sm:col-span-3 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs"
                  >
                    <option value="owed_to_me">{isFa ? 'طلبکارم' : 'Owed to me'}</option>
                    <option value="i_owe">{isFa ? 'بدهکارم' : 'I owe'}</option>
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 min-h-[36px] rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
                  >
                    {isFa ? 'ثبت' : 'Add'}
                  </button>
                  <label className="sm:col-span-12 inline-flex items-center gap-2 text-[11px] text-[var(--dl-ink-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={debtShared}
                      onChange={(e) => setDebtShared(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--dl-brand)]"
                    />
                    <span>{isFa ? 'هزینه مشترک (Split expense)' : 'Shared / split expense'}</span>
                  </label>
                </form>

                {debts.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-2 text-xs py-1">
                    <div>
                      <span className={d.settled ? 'line-through text-[var(--dl-ink-subtle)]' : 'font-semibold text-[var(--dl-ink)]'}>
                        {d.person}
                      </span>
                      <span className="ms-2 text-[11px] text-[var(--dl-ink-muted)]">
                        {d.direction === 'owed_to_me' ? (isFa ? 'طلب' : 'Owed to you') : (isFa ? 'بدهی' : 'You owe')}
                        {d.isSharedExpense ? (isFa ? ' · مشترک' : ' · Shared') : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-[var(--dl-ink)]">
                        {fmtAmt(d.amount, d.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateMoneySettings({
                            planningItems: {
                              ...planningItems,
                              debts: debts.map((x) =>
                                x.id === d.id ? { ...x, settled: !x.settled } : x
                              ),
                            },
                          })
                        }
                        className="px-2 py-0.5 rounded-lg border border-[var(--dl-border)] text-[11px]"
                      >
                        {d.settled ? (isFa ? 'بازگشایی' : 'Reopen') : (isFa ? 'تسویه' : 'Settle')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* No-Spend Days & Period Review */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenTool(openTool === 'nospend' ? null : 'nospend')}
              className="w-full px-4 py-3 flex items-center justify-between text-start"
            >
              <div>
                <div className="text-sm font-bold text-[var(--dl-ink)]">
                  {isFa ? 'روزهای بدون خرج و مرور مالی دوره' : 'No-Spend Challenge & Period Review'}
                </div>
                <div className="text-[11px] text-[var(--dl-ink-muted)]">
                  {formatDigits(noSpendDates.length, digits)} {isFa ? 'روز بدون خرج ثبت‌شده' : 'no-spend days logged'}
                </div>
              </div>
              {openTool === 'nospend' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {openTool === 'nospend' && (
              <div className="px-4 pb-4 space-y-3 border-t border-[var(--dl-border-soft)] pt-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--dl-ink-muted)]">
                    {isFa ? `آیا امروز (${formatDateLabel(todayIsoStr, calSys, digits, false, lang)}) بدون خرج بوده است؟` : `Keep today (${formatDateLabel(todayIsoStr, calSys, digits, false, lang)}) spend-free?`}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleNoSpendDay(todayIsoStr)}
                    className={`min-h-[34px] px-3 rounded-xl font-semibold ${
                      noSpendDates.includes(todayIsoStr)
                        ? 'bg-emerald-500 text-white'
                        : 'bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)]'
                    }`}
                  >
                    {noSpendDates.includes(todayIsoStr) ? (isFa ? 'ثبت شد ✓' : 'Logged ✓') : (isFa ? 'ثبت امروز' : 'Log Today')}
                  </button>
                </div>

                <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-1.5 font-mono-num">
                  <div className="font-bold text-[var(--dl-ink)]">
                    {isFa ? `خلاصه دوره ${metrics.period.label}` : `${metrics.period.label} Financial Review`}
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--dl-ink-muted)]">{isFa ? 'درآمد کل:' : 'Total income:'}</span>
                    <span>{fmtAmt(metrics.periodIncome)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--dl-ink-muted)]">{isFa ? 'هزینه‌های ثابت / متغیر:' : 'Fixed / Variable spend:'}</span>
                    <span>{fmtAmt(metrics.periodFixed)} / {fmtAmt(metrics.periodVariable)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--dl-ink-muted)]">{isFa ? 'پس‌انداز خالص دوره:' : 'Net period savings:'}</span>
                    <span className={metrics.periodIncome - metrics.periodExpenses >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-[var(--dl-danger)] font-bold'}>
                      {fmtAmt(metrics.periodIncome - metrics.periodExpenses)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
