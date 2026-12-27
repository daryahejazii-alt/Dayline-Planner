import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Calendar as CalendarIcon,
  Check,
  Copy,
  List as ListIcon,
  Plus,
  Receipt,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  formatDateLabel,
  formatDigits,
  getMonthGrid,
  getOrderedWeekdays,
  getWeekdayShortName,
  stepMonthIso,
} from '../../core/calendar';
import { convertCurrencyAmount, formatCurrencyAmount } from '../../core/planner';
import {
  computeActivityAnalytics,
  filterMoneyEntries,
  isPrivacyModeEnabled,
  maskMoneyDisplay,
  type MoneyActivityFilter,
  type MoneyPeriodBounds,
} from '../../core/moneyEngine';
import type { MoneyEntry } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';
import { SwipeableActionRow } from '../shared/SwipeableActionRow';

interface MoneyActivityTabProps {
  period: MoneyPeriodBounds;
  todayIsoStr: string;
  initialCategoryFilter?: string;
}

export const MoneyActivityTab: React.FC<MoneyActivityTabProps> = ({
  period,
  todayIsoStr,
  initialCategoryFilter = 'all',
}) => {
  const {
    store,
    openDetail,
    openQuickAddWithDefaults,
    duplicateMoneyEntry,
    deleteMoneyEntry,
    confirmScheduledMoneyEntry,
    toggleNoSpendDay,
  } = useDayline();

  const [mode, setMode] = useState<'list' | 'calendar' | 'analysis'>('list');
  const [query, setQuery] = useState('');
  const [accountId, setAccountId] = useState('all');
  const [category, setCategory] = useState(initialCategoryFilter);
  const [kind, setKind] = useState<MoneyActivityFilter['kind']>('all');
  const [respectPeriodWindow, setRespectPeriodWindow] = useState(true);

  // Calendar view state
  const [calendarAnchorIso, setCalendarAnchorIso] = useState(period.start);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const filter: MoneyActivityFilter = useMemo(
    () => ({
      query,
      startDate: respectPeriodWindow && mode !== 'calendar' ? period.start : null,
      endDate: respectPeriodWindow && mode !== 'calendar' ? period.end : null,
      selectedDay: mode === 'calendar' ? selectedDay : null,
      accountId,
      category,
      kind,
    }),
    [query, respectPeriodWindow, mode, period.start, period.end, selectedDay, accountId, category, kind]
  );

  const filteredEntries = useMemo(() => {
    if (!store) return [];
    return filterMoneyEntries(store.moneyEntries, filter);
  }, [store, filter]);

  const calendarGrid = useMemo(() => {
    if (!store) return null;
    return getMonthGrid(
      calendarAnchorIso,
      store.preferences.primaryCalendar,
      store.preferences.firstDayOfWeek,
      store.preferences.language
    );
  }, [store, calendarAnchorIso]);

  const dailyTotals = useMemo(() => {
    const map = new Map<string, { income: number; expenses: number; transfers: number; scheduled: number; count: number }>();
    if (!store) return map;
    const repCur = store.moneySettings.reportingCurrency ?? store.moneySettings.currency;
    const baseFilter: MoneyActivityFilter = { ...filter, selectedDay: null, startDate: null, endDate: null };
    const entries = filterMoneyEntries(store.moneyEntries, baseFilter);
    for (const e of entries) {
      const dateKey = e.kind === 'scheduled' ? e.dueDate || e.date : e.date;
      const cur = map.get(dateKey) ?? { income: 0, expenses: 0, transfers: 0, scheduled: 0, count: 0 };
      const amt = convertCurrencyAmount(e.amount, e.currency ?? store.moneySettings.currency, repCur, store.moneySettings.exchangeRates);
      cur.count += 1;
      if (e.kind === 'scheduled' || e.confirmed === false) cur.scheduled += amt;
      else if (e.kind === 'income' && !e.refundOfId) cur.income += amt;
      else if (e.kind === 'fixed' || e.kind === 'variable') cur.expenses += amt;
      else if (e.kind === 'transfer') cur.transfers += amt;
      map.set(dateKey, cur);
    }
    return map;
  }, [store, filter]);

  const analysis = useMemo(() => {
    if (!store) return null;
    return computeActivityAnalytics(store.moneyEntries, filteredEntries, store.moneySettings, period);
  }, [store, filteredEntries, period]);

  if (!store || !calendarGrid || !analysis) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const firstWd = store.preferences.firstDayOfWeek;
  const settings = store.moneySettings;
  const repCur = settings.reportingCurrency ?? settings.currency;
  const privacyOn = isPrivacyModeEnabled(settings);
  const noSpendSet = new Set(settings.planningItems?.noSpendDates ?? []);

  const fmtAmt = (amt: number, cur = repCur) =>
    maskMoneyDisplay(formatCurrencyAmount(amt, cur, digits, lang), settings, 'amount');

  const activeAccounts = store.financialAccounts.filter((a) => !a.deletedAt);
  const accountNameMap = new Map(activeAccounts.map((a) => [a.id, a.name]));
  const availableCategories = Array.from(
    new Set([
      ...(settings.categories ?? []).map((c) => c.name),
      ...store.moneyEntries.filter((e) => !e.deletedAt).map((e) => e.category || 'General'),
    ])
  ).filter(Boolean);

  // Group filtered entries by effective date for List mode
  const groupedDays = (() => {
    const groups: Array<{ date: string; entries: MoneyEntry[] }> = [];
    for (const e of filteredEntries) {
      const d = e.kind === 'scheduled' ? e.dueDate || e.date : e.date;
      const last = groups[groups.length - 1];
      if (last && last.date === d) last.entries.push(e);
      else groups.push({ date: d, entries: [e] });
    }
    return groups;
  })();

  const selectedDayStats = selectedDay ? dailyTotals.get(selectedDay) : null;

  const renderEntryRow = (entry: MoneyEntry) => {
    const isScheduled = entry.kind === 'scheduled' || entry.confirmed === false;
    const entryCur = entry.currency ?? settings.currency;
    const sign =
      entry.kind === 'income'
        ? '+'
        : entry.kind === 'transfer'
          ? '⇄ '
          : entry.kind === 'adjustment'
            ? entry.adjustmentDirection === 'debit'
              ? '−'
              : '+'
            : '−';
    const accLabel =
      entry.kind === 'transfer'
        ? `${accountNameMap.get(entry.accountId ?? '') ?? '—'} → ${accountNameMap.get(entry.toAccountId ?? '') ?? '—'}`
        : accountNameMap.get(entry.accountId ?? '') ?? '';

    return (
      <SwipeableActionRow
        key={entry.id}
        testId={`activity-row-${entry.id}`}
        itemLabel={entry.title}
        onEdit={() => openDetail({ kind: 'money', id: entry.id })}
        onDelete={() => deleteMoneyEntry(entry.id)}
        moreActions={[
          {
            id: 'duplicate',
            label: isFa ? 'کپی تراکنش' : 'Duplicate',
            icon: <Copy className="w-3.5 h-3.5" />,
            onSelect: () => duplicateMoneyEntry(entry.id),
          },
          ...(isScheduled
            ? [
                {
                  id: 'confirm',
                  label: isFa ? 'تأیید پرداخت' : 'Confirm Paid',
                  icon: <Check className="w-3.5 h-3.5" />,
                  onSelect: () => confirmScheduledMoneyEntry(entry.id),
                },
              ]
            : []),
        ]}
        surfaceClassName="flex items-center justify-between gap-3 border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] px-3.5 py-2.5 rounded-xl"
      >
        <button
          type="button"
          onClick={() => openDetail({ kind: 'money', id: entry.id })}
          className="min-w-0 flex-1 text-start"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold text-[var(--dl-ink)] truncate">
              {entry.title}
            </span>
            {isScheduled && (
              <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                {isFa ? 'در انتظار' : 'Pending'}
              </span>
            )}
            {entry.refundOfId && (
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                {isFa ? 'بازگشت وجه' : 'Refund'}
              </span>
            )}
            {entry.kind === 'adjustment' && (
              <span className="text-[10px] font-semibold text-[var(--dl-primary-text)]">
                {isFa ? 'تعدیل' : 'Adjustment'}
              </span>
            )}
            {entry.receiptDataUrl && <Receipt className="w-3 h-3 text-[var(--dl-ink-muted)] shrink-0" />}
          </div>
          <div className="text-[11px] text-[var(--dl-ink-muted)] truncate mt-0.5">
            {entry.category}
            {entry.subcategory ? ` / ${entry.subcategory}` : ''}
            {accLabel ? ` · ${accLabel}` : ''}
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {isScheduled && (
            <button
              type="button"
              onClick={() => confirmScheduledMoneyEntry(entry.id)}
              className="min-h-[30px] px-2.5 rounded-lg bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-[11px] font-semibold"
            >
              {isFa ? 'تأیید' : 'Pay'}
            </button>
          )}
          <span
            className={`text-sm font-bold font-mono-num tabular-nums ${
              entry.kind === 'income'
                ? 'text-emerald-600 dark:text-emerald-400'
                : entry.kind === 'transfer'
                  ? 'text-[var(--dl-primary-text)]'
                  : 'text-[var(--dl-ink)]'
            }`}
          >
            {privacyOn ? fmtAmt(entry.amount, entryCur) : `${sign}${fmtAmt(entry.amount, entryCur)}`}
          </span>
        </div>
      </SwipeableActionRow>
    );
  };

  return (
    <div className="space-y-4" data-testid="money-activity-tab">
      {/* Display Mode Switcher + Quick Add */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[var(--dl-surface-muted)] p-1 gap-1">
          {(
            [
              { id: 'list', label: isFa ? 'لیست' : 'List', icon: ListIcon },
              { id: 'calendar', label: isFa ? 'تقویم' : 'Calendar', icon: CalendarIcon },
              { id: 'analysis', label: isFa ? 'تحلیل' : 'Analysis', icon: BarChart3 },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`activity-mode-${m.id}`}
                onClick={() => setMode(m.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs'
                    : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => openQuickAddWithDefaults({ defaultType: 'expense', moneyMode: 'expense' })}
          className="min-h-[38px] px-3.5 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isFa ? 'ثبت جدید' : 'Add entry'}</span>
        </button>
      </div>

      {/* Shared Activity Filter Bar across all 3 views */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-4 relative">
            <Search className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isFa ? 'جستجوی عنوان، دسته یا یادداشت...' : 'Search title, category, note...'}
              className="w-full min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] ps-8 pe-3 text-xs text-[var(--dl-ink)]"
            />
          </div>

          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as MoneyActivityFilter['kind'])}
            aria-label={isFa ? 'فیلتر نوع' : 'Filter kind'}
            className="sm:col-span-3 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
          >
            <option value="all">{isFa ? 'همه انواع' : 'All types'}</option>
            <option value="expense">{isFa ? 'همه هزینه‌ها' : 'Expenses (Fixed & Variable)'}</option>
            <option value="income">{isFa ? 'درآمد' : 'Income'}</option>
            <option value="fixed">{isFa ? 'هزینه ثابت' : 'Fixed only'}</option>
            <option value="variable">{isFa ? 'هزینه متغیر' : 'Variable only'}</option>
            <option value="transfer">{isFa ? 'انتقال' : 'Transfers'}</option>
            <option value="scheduled">{isFa ? 'زمان‌بندی‌شده' : 'Scheduled / Pending'}</option>
            <option value="adjustment">{isFa ? 'تعدیل موجودی' : 'Adjustments'}</option>
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label={isFa ? 'فیلتر دسته‌بندی' : 'Filter category'}
            className="sm:col-span-3 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
          >
            <option value="all">{isFa ? 'همه دسته‌ها' : 'All categories'}</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            aria-label={isFa ? 'فیلتر حساب' : 'Filter account'}
            className="sm:col-span-2 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
          >
            <option value="all">{isFa ? 'همه حساب‌ها' : 'All accounts'}</option>
            {activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--dl-ink-muted)]">
          <div className="flex items-center gap-3">
            {mode !== 'calendar' && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={respectPeriodWindow}
                  onChange={(e) => setRespectPeriodWindow(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--dl-brand)]"
                />
                <span>
                  {isFa ? `محدود به دوره (${period.label})` : `Within ${period.label}`}
                </span>
              </label>
            )}
            <span className="tabular-nums">
              {formatDigits(filteredEntries.length, digits)} {isFa ? 'مورد' : 'entries'}
            </span>
          </div>

          {(query || accountId !== 'all' || category !== 'all' || kind !== 'all' || selectedDay) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setAccountId('all');
                setCategory('all');
                setKind('all');
                setSelectedDay(null);
              }}
              className="inline-flex items-center gap-1 text-[var(--dl-primary-text)] font-semibold hover:underline"
            >
              <X className="w-3 h-3" />
              <span>{isFa ? 'پاک کردن فیلترها' : 'Clear filters'}</span>
            </button>
          )}
        </div>
      </section>

      {/* MODE 1: LIST VIEW */}
      {mode === 'list' && (
        <div className="space-y-4">
          {groupedDays.length === 0 ? (
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-8 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'تراکنشی با فیلترهای فعلی پیدا نشد.' : 'No transactions match the current filters.'}
            </div>
          ) : (
            groupedDays.map((grp) => (
              <div key={grp.date} className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--dl-ink-muted)] px-1 tabular-nums">
                  {formatDateLabel(grp.date, calSys, digits, true, lang)}
                </div>
                <div className="space-y-1.5">{grp.entries.map(renderEntryRow)}</div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODE 2: CALENDAR VIEW */}
      {mode === 'calendar' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setCalendarAnchorIso((d) => stepMonthIso(d, calSys, -1))}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--dl-border)] text-xs font-medium text-[var(--dl-ink)]"
              >
                {isFa ? 'ماه قبل' : 'Prev'}
              </button>
              <div className="text-sm font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(calendarGrid.title, digits)}
              </div>
              <button
                type="button"
                onClick={() => setCalendarAnchorIso((d) => stepMonthIso(d, calSys, 1))}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--dl-border)] text-xs font-medium text-[var(--dl-ink)]"
              >
                {isFa ? 'ماه بعد' : 'Next'}
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--dl-ink-muted)]">
              {getOrderedWeekdays(firstWd).map((wd) => (
                <div key={wd} className="py-1">
                  {getWeekdayShortName(wd, lang)}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarGrid.cells.map((cell) => {
                const stats = dailyTotals.get(cell.iso);
                const isSelected = selectedDay === cell.iso;
                const isToday = cell.iso === todayIsoStr;
                const isNoSpend = noSpendSet.has(cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDay(isSelected ? null : cell.iso)}
                    className={`min-h-[54px] rounded-xl p-1 flex flex-col items-center justify-between border transition-colors ${
                      isSelected
                        ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)]'
                        : isToday
                          ? 'border-[var(--dl-brand)]/40 bg-[var(--dl-surface-subtle)]'
                          : 'border-transparent hover:border-[var(--dl-border)]'
                    } ${!cell.inCurrentMonth ? 'opacity-40' : ''}`}
                  >
                    <span className="text-xs font-semibold tabular-nums text-[var(--dl-ink)]">
                      {formatDigits(cell.dayNumber, digits)}
                    </span>
                    <div className="flex items-center gap-1 min-h-[10px]">
                      {stats && stats.income > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      )}
                      {stats && stats.expenses > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      )}
                      {stats && stats.transfers > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--dl-brand)]" />
                      )}
                      {isNoSpend && (
                        <Sparkles className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {selectedDay && (
            <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-[var(--dl-ink)] tabular-nums">
                    {formatDateLabel(selectedDay, calSys, digits, true, lang)}
                  </h4>
                  <div className="text-xs text-[var(--dl-ink-muted)] mt-0.5 tabular-nums font-mono-num flex flex-wrap gap-3">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {isFa ? 'درآمد:' : 'In:'} {fmtAmt(selectedDayStats?.income ?? 0)}
                    </span>
                    <span>
                      {isFa ? 'هزینه:' : 'Out:'} {fmtAmt(selectedDayStats?.expenses ?? 0)}
                    </span>
                    <span>
                      {isFa ? 'خالص:' : 'Net:'}{' '}
                      {fmtAmt((selectedDayStats?.income ?? 0) - (selectedDayStats?.expenses ?? 0))}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleNoSpendDay(selectedDay)}
                  className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                    noSpendSet.has(selectedDay)
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'border-[var(--dl-border)] text-[var(--dl-ink-muted)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{noSpendSet.has(selectedDay) ? (isFa ? 'روز بدون خرج ✓' : 'No-Spend Day ✓') : (isFa ? 'ثبت روز بدون خرج' : 'Mark No-Spend')}</span>
                </button>
              </div>

              {filteredEntries.length === 0 ? (
                <p className="text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'در این تاریخ تراکنشی ثبت نشده است.' : 'No transactions on this date.'}
                </p>
              ) : (
                <div className="space-y-1.5">{filteredEntries.map(renderEntryRow)}</div>
              )}
            </section>
          )}
        </div>
      )}

      {/* MODE 3: ANALYSIS VIEW */}
      {mode === 'analysis' && (
        <div className="space-y-4">
          {/* Cash Flow + Period Comparison */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--dl-ink-muted)]">
                <span>{isFa ? 'درآمد فیلترشده' : 'Income'}</span>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono-num tabular-nums text-[var(--dl-ink)]">
                {fmtAmt(analysis.currentIncome)}
              </div>
              {analysis.incomeDeltaPct !== null && !privacyOn && (
                <div className="mt-1 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                  {analysis.incomeDeltaPct >= 0 ? '+' : ''}
                  {formatDigits(analysis.incomeDeltaPct, digits)}% {isFa ? 'نسبت به دوره قبل' : 'vs previous period'}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--dl-ink-muted)]">
                <span>{isFa ? 'هزینه فیلترشده' : 'Expenses'}</span>
                <TrendingDown className="w-4 h-4 text-rose-500" />
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono-num tabular-nums text-[var(--dl-ink)]">
                {fmtAmt(analysis.currentExpenses)}
              </div>
              {analysis.expenseDeltaPct !== null && !privacyOn && (
                <div className="mt-1 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                  {analysis.expenseDeltaPct >= 0 ? '+' : ''}
                  {formatDigits(analysis.expenseDeltaPct, digits)}% {isFa ? 'نسبت به دوره قبل' : 'vs previous period'}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--dl-ink-muted)]">
                <span>{isFa ? 'جریان نقد خالص' : 'Net Cash Flow'}</span>
                <ArrowLeftRight className="w-4 h-4 text-[var(--dl-brand)]" />
              </div>
              <div
                className={`mt-1.5 text-xl font-bold font-mono-num tabular-nums ${
                  analysis.currentNet >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[var(--dl-danger)]'
                }`}
              >
                {analysis.currentNet >= 0 && !privacyOn ? '+' : ''}
                {fmtAmt(analysis.currentNet)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--dl-ink-muted)] font-mono-num tabular-nums">
                {isFa ? 'دوره قبل:' : 'Prev:'} {fmtAmt(analysis.previousNet)}
              </div>
            </div>
          </section>

          {/* Category Breakdown Bar Analysis */}
          <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
            <h4 className="text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'سهم دسته‌بندی‌ها از هزینه‌ها' : 'Spending Breakdown'}
            </h4>
            {analysis.topCategories.length === 0 ? (
              <p className="text-xs text-[var(--dl-ink-muted)]">
                {isFa ? 'داده‌ای برای تحلیل وجود ندارد.' : 'No expense data matching the active filters.'}
              </p>
            ) : (
              <div className="space-y-3">
                {analysis.topCategories.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setCategory(cat.name);
                      setMode('list');
                    }}
                    className="w-full text-start space-y-1 group"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-[var(--dl-ink)] group-hover:text-[var(--dl-primary-text)]">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                        <span>{cat.name}</span>
                      </span>
                      <span className="font-mono-num tabular-nums text-[var(--dl-ink-muted)]">
                        <strong className="text-[var(--dl-ink)]">{fmtAmt(cat.amount)}</strong>
                        {!privacyOn && ` · ${formatDigits(cat.sharePct, digits)}%`}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(3, cat.sharePct)}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
