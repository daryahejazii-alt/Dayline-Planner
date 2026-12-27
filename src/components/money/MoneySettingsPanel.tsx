import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  Check,
  Database,
  Download,
  EyeOff,
  Globe,
  LayoutGrid,
  RefreshCw,
  Settings,
  Upload,
} from 'lucide-react';
import { formatDateLabel, formatDigits } from '../../core/calendar';
import {
  CURRENCY_META,
  DEFAULT_USD_EXCHANGE_RATES,
  formatCurrencyAmount,
} from '../../core/planner';
import {
  exportMoneyEntriesToCsv,
  parseMoneyCsvImport,
  resolveOverviewWidgets,
  type MoneyOverviewMetrics,
} from '../../core/moneyEngine';
import type { CurrencyCode, MoneyOverviewWidgetId } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';
import { DualDatePicker } from '../shared/DualDatePicker';

interface MoneySettingsPanelProps {
  onBack: () => void;
  metrics: MoneyOverviewMetrics;
}

const ALL_CURRENCIES = Object.keys(CURRENCY_META) as CurrencyCode[];

export const MoneySettingsPanel: React.FC<MoneySettingsPanelProps> = ({ onBack, metrics }) => {
  const {
    store,
    updateMoneySettings,
    updatePreferences,
    addMoneyEntriesBatch,
    exportBackupJson,
  } = useDayline();

  const [fxLoading, setFxLoading] = useState(false);
  const [fxNotice, setFxNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [csvText, setCsvText] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const csvPreview = useMemo(() => {
    if (!store || !csvText.trim()) return null;
    return parseMoneyCsvImport(csvText, store.moneyEntries, store.moneySettings.currency);
  }, [store, csvText]);

  if (!store) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const settings = store.moneySettings;
  const rates = { ...DEFAULT_USD_EXCHANGE_RATES, ...(settings.exchangeRates ?? {}) };
  const widgets = resolveOverviewWidgets(settings);

  const widgetLabels: Record<MoneyOverviewWidgetId, string> = {
    summary: isFa ? 'خلاصه موجودی و توان خرج' : 'Balance & Available to spend',
    quick_actions: isFa ? 'دکمه‌های ثبت سریع (۴ مورد)' : 'Quick Actions (4 buttons)',
    budget: isFa ? 'پیشرفت بودجه و دسته‌ها' : 'Budget Progress & Categories',
    spending: isFa ? 'نمودار دونات هزینه‌ها' : 'Spending Breakdown Chart',
    recent_transactions: isFa ? 'تراکنش‌های اخیر' : 'Recent Transactions',
  };

  const handleToggleWidget = (id: MoneyOverviewWidgetId) => {
    const updated = widgets.map((w, idx) =>
      w.id === id ? { ...w, visible: !w.visible, order: idx } : { ...w, order: idx }
    );
    updateMoneySettings({ overviewWidgets: updated });
  };

  const handleMoveWidget = (id: MoneyOverviewWidgetId, dir: -1 | 1) => {
    const idx = widgets.findIndex((w) => w.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= widgets.length) return;
    const copy = [...widgets];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    updateMoneySettings({
      overviewWidgets: copy.map((w, i) => ({ ...w, order: i })),
    });
  };

  const handleRateChange = (code: CurrencyCode, raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val) || val <= 0) return;
    updateMoneySettings({
      exchangeRates: {
        ...rates,
        [code]: val,
      },
      exchangeRateUpdatedAt: new Date().toISOString().slice(0, 10),
      exchangeRateSource: 'manual',
    });
  };

  const handleSyncTomanFromIrr = () => {
    const irr = rates.IRR || 700000;
    const toman = Math.max(1, Math.round((irr / 10) * 100) / 100);
    updateMoneySettings({
      exchangeRates: {
        ...rates,
        TOMAN: toman,
        IRT: toman,
      },
      exchangeRateUpdatedAt: new Date().toISOString().slice(0, 10),
      exchangeRateSource: 'manual',
    });
    setFxNotice({
      kind: 'ok',
      text: isFa ? 'نرخ تومان و IRT دقیقاً برابر یک‌دهم ریال تنظیم شد.' : 'Synced TOMAN and IRT to IRR ÷ 10.',
    });
  };

  const handleFetchOnlineRates = async () => {
    setFxLoading(true);
    setFxNotice(null);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
      if (!json.rates) throw new Error('Missing rates payload');
      const nextRates: Record<string, number> = { ...rates, USD: 1 };
      (['EUR', 'GBP', 'CAD', 'AED', 'TRY'] as CurrencyCode[]).forEach((c) => {
        if (typeof json.rates?.[c] === 'number' && json.rates[c] > 0) {
          nextRates[c] = Math.round(json.rates[c] * 10000) / 10000;
        }
      });
      if (typeof json.rates.IRR === 'number' && json.rates.IRR > 0) {
        nextRates.IRR = Math.round(json.rates.IRR);
      }
      const nowDate = new Date().toISOString().slice(0, 10);
      updateMoneySettings({
        exchangeRates: nextRates,
        exchangeRateUpdatedAt: nowDate,
        exchangeRateSource: 'open.er-api.com',
      });
      setFxNotice({
        kind: 'ok',
        text: isFa
          ? 'نرخ‌های آنلاین ارز دریافت شد. (نرخ بازار آزاد تومان را می‌توانید دستی تنظیم کنید.)'
          : 'Online FX rates updated. Adjust Toman/IRT manually if needed for local market rates.',
      });
    } catch {
      setFxNotice({
        kind: 'error',
        text: isFa
          ? 'امکان دریافت آنلاین نرخ ارز وجود ندارد (آفلاین یا محدودیت شبکه). نرخ‌های دستی فعلی حفظ شدند.'
          : 'Unable to fetch online FX rates right now. Existing manual rates remain active.',
      });
    } finally {
      setFxLoading(false);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setImportNotice(null);
    e.target.value = '';
  };

  const handleCommitCsvImport = () => {
    if (!csvPreview || csvPreview.validRows.length === 0) return;
    const activeAccounts = store.financialAccounts.filter((a) => !a.deletedAt && !a.archivedAt);
    const entriesToAdd = csvPreview.validRows.map((row) => {
      const matchedAcc = row.accountName
        ? activeAccounts.find((a) => a.name.trim().toLowerCase() === row.accountName.trim().toLowerCase())
        : undefined;
      return {
        kind: row.kind,
        title: row.title,
        amount: row.amount,
        currency: row.currency,
        category: row.category || 'General',
        subcategory: null,
        date: row.date,
        dueDate: row.kind === 'scheduled' ? row.date : null,
        confirmed: row.kind !== 'scheduled',
        accountId: matchedAcc?.id ?? activeAccounts[0]?.id ?? null,
        toAccountId: null,
        projectId: null,
        note: row.note || undefined,
        tagIds: [],
        receiptDataUrl: null,
        receiptName: null,
        recurringMonthly: false,
      };
    });
    const inserted = addMoneyEntriesBatch(entriesToAdd);
    setImportNotice(
      isFa
        ? `${formatDigits(inserted, digits)} تراکنش با موفقیت وارد شد.`
        : `Imported ${inserted} transaction${inserted === 1 ? '' : 's'} into Money.`
    );
    setCsvText('');
  };

  const triggerDownload = (filename: string, content: string, mime = 'text/csv;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const csv = exportMoneyEntriesToCsv(store.moneyEntries, store.financialAccounts, settings.currency);
    triggerDownload(`dayline-money-transactions-${metrics.period.start}.csv`, csv);
  };

  const handleExportSummary = () => {
    const rows = [
      ['Metric', 'Value', 'Currency'],
      ['Period', `${metrics.period.start} to ${metrics.period.end}`, ''],
      ['Total Balance', String(metrics.totalBalance), metrics.reportingCurrency],
      ['Liquid Balance', String(metrics.liquidBalance), metrics.reportingCurrency],
      ['Virtual Reserves', String(metrics.reservedFunds), metrics.reportingCurrency],
      ['Unpaid Obligations', String(metrics.unpaidObligations), metrics.reportingCurrency],
      ['Available to Spend', String(metrics.availableToSpend), metrics.reportingCurrency],
      ['Daily Allowance', String(metrics.dailyAllowance), metrics.reportingCurrency],
      ['Period Income', String(metrics.periodIncome), metrics.reportingCurrency],
      ['Period Expenses', String(metrics.periodExpenses), metrics.reportingCurrency],
      ['Overall Budget', String(metrics.overallBudget), metrics.reportingCurrency],
      ...metrics.categories.map((c) => [`Category: ${c.name}`, `${c.spent} / ${c.effectiveLimit}`, metrics.reportingCurrency]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    triggerDownload(`dayline-money-summary-${metrics.period.start}.csv`, csv);
  };

  const handleDownloadJsonBackup = () => {
    const raw = exportBackupJson();
    triggerDownload(`dayline-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`, raw, 'application/json;charset=utf-8');
  };

  const privacy = settings.privacy ?? {
    enabled: false,
    hideBalances: true,
    hideAmounts: true,
    hideChartValues: true,
  };
  const notifications = settings.notifications ?? {
    budgetAlertsEnabled: true,
    budgetAlertThresholdPct: 80,
    upcomingBillsEnabled: true,
    reminderDaysBefore: 3,
  };

  const hasInvalidRate = ALL_CURRENCIES.some((c) => !Number.isFinite(rates[c]) || rates[c] <= 0);

  return (
    <div className="space-y-4" data-testid="money-settings-panel">
      {/* Sub-header */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <button
          type="button"
          onClick={onBack}
          data-testid="money-settings-back-btn"
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[44px]"
        >
          {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
          <span>{isFa ? 'بازگشت به امور مالی' : 'Back to Money'}</span>
        </button>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--dl-ink-muted)]">
          <Settings className="w-4 h-4" />
          <span>{isFa ? 'تنظیمات بخش مالی' : 'Money Settings'}</span>
        </div>
      </div>

      {/* 1. General */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[var(--dl-brand-ink)]" />
          <h2 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'عمومی و دوره مالی' : 'General & Financial Period'}</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'ارز پیش‌فرض ثبت' : 'Default entry currency'}
            </label>
            <select
              value={settings.currency}
              onChange={(e) => updateMoneySettings({ currency: e.target.value as CurrencyCode })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] min-h-[44px]"
            >
              {ALL_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {isFa ? CURRENCY_META[code].labelFa : CURRENCY_META[code].labelEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'ارز گزارش‌گیری و خلاصه' : 'Reporting currency'}
            </label>
            <select
              value={settings.reportingCurrency ?? settings.currency}
              onChange={(e) => updateMoneySettings({ reportingCurrency: e.target.value as CurrencyCode })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] min-h-[44px]"
            >
              {ALL_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {isFa ? CURRENCY_META[code].labelFa : CURRENCY_META[code].labelEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'نوع دوره مالی' : 'Financial period'}
            </label>
            <select
              value={settings.periodType ?? 'monthly'}
              onChange={(e) => updateMoneySettings({ periodType: e.target.value as 'monthly' | 'weekly' | 'custom' })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] min-h-[44px]"
            >
              <option value="monthly">{isFa ? 'ماهانه' : 'Monthly'}</option>
              <option value="weekly">{isFa ? 'هفتگی' : 'Weekly'}</option>
              <option value="custom">{isFa ? 'بازه سفارشی' : 'Custom range'}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'شروع هفته' : 'First day of week'}
            </label>
            <select
              value={store.preferences.firstDayOfWeek}
              onChange={(e) => updatePreferences({ firstDayOfWeek: e.target.value as 'saturday' | 'monday' })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] min-h-[44px]"
            >
              <option value="monday">{isFa ? 'دوشنبه (Monday)' : 'Monday'}</option>
              <option value="saturday">{isFa ? 'شنبه (Saturday)' : 'Saturday'}</option>
            </select>
          </div>
        </div>

        {(settings.periodType ?? 'monthly') === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <DualDatePicker
              id="money-custom-start"
              label={isFa ? 'تاریخ شروع دوره' : 'Period start date'}
              value={settings.budgetStart ?? metrics.period.start}
              onChange={(d) => updateMoneySettings({ budgetStart: d ?? undefined })}
              allowClear={false}
            />
            <DualDatePicker
              id="money-custom-end"
              label={isFa ? 'تاریخ پایان دوره' : 'Period end date'}
              value={settings.budgetEnd ?? metrics.period.end}
              onChange={(d) => updateMoneySettings({ budgetEnd: d ?? undefined })}
              allowClear={false}
            />
          </div>
        )}
      </section>

      {/* 2. Accounts & Currencies */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'نرخ تبدیل ارزها (مبنای ۱ دلار)' : 'Currencies & Exchange Rates (per 1 USD)'}
            </h2>
            <p className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5">
              {isFa
                ? 'ریال (IRR) و تومان (TOMAN / IRT) کاملاً تفکیک شده‌اند: ۱ تومان = ۱۰ ریال.'
                : 'IRR (Rial) and TOMAN / IRT are strictly separate (1 TOMAN = 10 IRR).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleSyncTomanFromIrr}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[36px]"
            >
              {isFa ? 'تنظیم تومان = ریال ÷ ۱۰' : 'Sync Toman = IRR ÷ 10'}
            </button>
            <button
              type="button"
              disabled={fxLoading}
              onClick={handleFetchOnlineRates}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--dl-accent-ink)] disabled:opacity-50 min-h-[36px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fxLoading ? 'animate-spin' : ''}`} />
              <span>{isFa ? 'بررسی نرخ آنلاین' : 'Check online rates'}</span>
            </button>
          </div>
        </div>

        {hasInvalidRate && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{isFa ? 'برخی نرخ‌های ارز نامعتبر هستند.' : 'One or more exchange rates are invalid.'}</span>
          </div>
        )}

        {fxNotice && (
          <div
            className={`rounded-xl px-3 py-2 text-xs border ${
              fxNotice.kind === 'ok'
                ? 'border-[var(--dl-brand)]/40 bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                : 'border-amber-400/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
            }`}
          >
            {fxNotice.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {ALL_CURRENCIES.map((code) => (
            <div
              key={code}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--dl-ink)]">{code}</div>
                <div className="text-[10px] text-[var(--dl-ink-muted)] truncate">
                  {isFa ? CURRENCY_META[code].labelFa : CURRENCY_META[code].labelEn}
                </div>
              </div>
              <input
                type="number"
                step="any"
                min="0.0001"
                disabled={code === 'USD'}
                aria-label={`${code} rate`}
                value={rates[code] ?? 1}
                onChange={(e) => handleRateChange(code, e.target.value)}
                className="w-28 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-1.5 text-end text-xs font-mono-num tabular-nums text-[var(--dl-ink)] disabled:opacity-60"
              />
            </div>
          ))}
        </div>

        {settings.exchangeRateUpdatedAt && (
          <p className="text-[11px] text-[var(--dl-ink-muted)]">
            {isFa
              ? `آخرین به‌روزرسانی نرخ: ${formatDateLabel(settings.exchangeRateUpdatedAt, calSys, digits, true, lang)} (${settings.exchangeRateSource || 'manual'})`
              : `Last updated: ${formatDateLabel(settings.exchangeRateUpdatedAt, calSys, digits, true, lang)} (${settings.exchangeRateSource || 'manual'})`}
          </p>
        )}
      </section>

      {/* 3. Overview Dashboard Customization */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-[var(--dl-brand-ink)]" />
          <h2 className="text-sm font-bold text-[var(--dl-ink)]">
            {isFa ? 'شخصی‌سازی نمای کلی' : 'Overview Dashboard Widgets'}
          </h2>
        </div>
        <div className="space-y-2">
          {widgets.map((w, idx) => (
            <div
              key={w.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2"
            >
              <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--dl-ink)] cursor-pointer flex-1 min-h-[36px]">
                <input
                  type="checkbox"
                  checked={w.visible}
                  onChange={() => handleToggleWidget(w.id)}
                  className="rounded border-[var(--dl-border)] accent-[var(--dl-accent)] w-4 h-4"
                />
                <span>{widgetLabels[w.id]}</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMoveWidget(w.id, -1)}
                  aria-label={`Move ${widgetLabels[w.id]} up`}
                  className="p-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)] disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === widgets.length - 1}
                  onClick={() => handleMoveWidget(w.id, 1)}
                  aria-label={`Move ${widgetLabels[w.id]} down`}
                  className="p-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)] disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Notifications */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--dl-brand-ink)]" />
          <h2 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'هشدارها و یادآورها' : 'Notifications & Alerts'}</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-2">
            <label className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--dl-ink)] cursor-pointer">
              <span>{isFa ? 'هشدار نزدیک‌شدن به سقف بودجه' : 'Budget threshold alerts'}</span>
              <input
                type="checkbox"
                checked={notifications.budgetAlertsEnabled}
                onChange={(e) =>
                  updateMoneySettings({
                    notifications: { ...notifications, budgetAlertsEnabled: e.target.checked },
                  })
                }
                className="accent-[var(--dl-accent)] w-4 h-4"
              />
            </label>
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--dl-ink-muted)]">
              <span>{isFa ? 'آستانه هشدار' : 'Alert at'}</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={5}
                  value={notifications.budgetAlertThresholdPct}
                  onChange={(e) =>
                    updateMoneySettings({
                      notifications: {
                        ...notifications,
                        budgetAlertThresholdPct: Number(e.target.value),
                      },
                    })
                  }
                  className="accent-[var(--dl-accent)] w-24"
                />
                <span className="font-mono-num tabular-nums font-semibold text-[var(--dl-ink)]">
                  {formatDigits(notifications.budgetAlertThresholdPct, digits)}%
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-2">
            <label className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--dl-ink)] cursor-pointer">
              <span>{isFa ? 'یادآور قبوض و اشتراک‌ها' : 'Upcoming bill reminders'}</span>
              <input
                type="checkbox"
                checked={notifications.upcomingBillsEnabled}
                onChange={(e) =>
                  updateMoneySettings({
                    notifications: { ...notifications, upcomingBillsEnabled: e.target.checked },
                  })
                }
                className="accent-[var(--dl-accent)] w-4 h-4"
              />
            </label>
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--dl-ink-muted)]">
              <span>{isFa ? 'روزهای پیش از سررسید' : 'Days before due'}</span>
              <select
                value={notifications.reminderDaysBefore}
                onChange={(e) =>
                  updateMoneySettings({
                    notifications: {
                      ...notifications,
                      reminderDaysBefore: Number(e.target.value),
                    },
                  })
                }
                className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-1 text-xs text-[var(--dl-ink)]"
              >
                {[0, 1, 2, 3, 5, 7, 14].map((d) => (
                  <option key={d} value={d}>
                    {formatDigits(d, digits)} {isFa ? 'روز' : 'days'}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Privacy */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-[var(--dl-brand-ink)]" />
            <h2 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'حریم خصوصی مالی' : 'Privacy Mode'}</h2>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--dl-ink)] cursor-pointer">
            <input
              type="checkbox"
              data-testid="money-privacy-master-toggle"
              checked={privacy.enabled}
              onChange={(e) =>
                updateMoneySettings({
                  privacy: { ...privacy, enabled: e.target.checked },
                })
              }
              className="accent-[var(--dl-accent)] w-4 h-4"
            />
            <span>{privacy.enabled ? (isFa ? 'فعال' : 'Enabled') : (isFa ? 'غیرفعال' : 'Disabled')}</span>
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { key: 'hideBalances' as const, label: isFa ? 'مخفی‌سازی موجودی‌ها' : 'Hide Balances' },
            { key: 'hideAmounts' as const, label: isFa ? 'مخفی‌سازی مبالغ تراکنش' : 'Hide Transaction Amounts' },
            { key: 'hideChartValues' as const, label: isFa ? 'مخفی‌سازی ارقام نمودار' : 'Hide Chart Values' },
          ].map((opt) => (
            <label
              key={opt.key}
              className="flex items-center gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={privacy[opt.key]}
                onChange={(e) =>
                  updateMoneySettings({
                    privacy: { ...privacy, [opt.key]: e.target.checked },
                  })
                }
                className="accent-[var(--dl-accent)] w-4 h-4"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </section>

      {/* 6. Data: CSV Import, Export, Period Summary, Workspace Backup */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[var(--dl-brand-ink)]" />
          <h2 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'داده‌ها، ورود CSV و خروجی' : 'Data, CSV Import & Exports'}</h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="money-export-csv-btn"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isFa ? 'خروجی CSV تراکنش‌ها' : 'Export Transactions CSV'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportSummary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isFa ? 'گزارش خلاصه دوره مالی' : 'Export Period Summary'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJsonBackup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isFa ? 'پشتیبان کامل JSON' : 'Full JSON Backup'}</span>
          </button>
        </div>

        {/* CSV Import */}
        <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[var(--dl-ink)]">
                {isFa ? 'ورود تراکنش از فایل CSV' : 'Import Transactions from CSV'}
              </div>
              <div className="text-[11px] text-[var(--dl-ink-muted)]">
                {isFa
                  ? 'ستون‌ها: date, title, amount, kind, category, currency, account, note'
                  : 'Columns: date (YYYY-MM-DD), title, amount, kind, category, currency, account, note'}
              </div>
            </div>
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] cursor-pointer hover:border-[var(--dl-brand)] min-h-[36px]">
              <Upload className="w-3.5 h-3.5" />
              <span>{isFa ? 'انتخاب فایل CSV' : 'Choose CSV File'}</span>
              <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="hidden" />
            </label>
          </div>

          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setImportNotice(null);
            }}
            placeholder={
              isFa
                ? 'date,title,amount,kind,category,currency\n2026-12-06,Groceries,45,variable,Food,EUR'
                : 'date,title,amount,kind,category,currency\n2026-12-06,Groceries,45,variable,Food,EUR'
            }
            className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs font-mono text-[var(--dl-ink)]"
          />

          {importNotice && (
            <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              <span>{importNotice}</span>
            </div>
          )}

          {csvPreview && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[var(--dl-ink)]">
                    {isFa ? 'معتبر:' : 'Valid:'} {formatDigits(csvPreview.validRows.length, digits)}
                  </span>
                  <span className="text-[var(--dl-ink-muted)]">
                    {isFa ? 'تکراری (رد شده):' : 'Duplicates skipped:'} {formatDigits(csvPreview.duplicateCount, digits)}
                  </span>
                  {csvPreview.errorCount > 0 && (
                    <span className="text-[var(--dl-danger)]">
                      {isFa ? 'خطا:' : 'Errors:'} {formatDigits(csvPreview.errorCount, digits)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={csvPreview.validRows.length === 0}
                  data-testid="money-csv-commit-btn"
                  onClick={handleCommitCsvImport}
                  className="rounded-xl bg-[var(--dl-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] disabled:opacity-40"
                >
                  {isFa ? 'ثبت ردیف‌های معتبر' : `Import ${csvPreview.validRows.length} rows`}
                </button>
              </div>

              <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] divide-y divide-[var(--dl-border-soft)]">
                {csvPreview.rows.slice(0, 15).map((r) => (
                  <div key={r.lineNumber} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-[var(--dl-ink)]">
                      L{r.lineNumber}: {r.date} · {r.title || '—'}
                    </span>
                    {r.error ? (
                      <span className="text-[var(--dl-danger)] shrink-0">{r.error}</span>
                    ) : r.isDuplicate ? (
                      <span className="text-amber-600 dark:text-amber-400 shrink-0">
                        {isFa ? 'تکراری' : 'Duplicate'}
                      </span>
                    ) : (
                      <span className="font-mono-num tabular-nums text-[var(--dl-ink-muted)] shrink-0">
                        {formatCurrencyAmount(r.amount, r.currency, digits, lang)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
