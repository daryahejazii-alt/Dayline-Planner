import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  RotateCcw,
  Settings,
} from 'lucide-react';
import { todayIso } from '../../core/calendar';
import {
  computeMoneyOverviewMetrics,
  isPrivacyModeEnabled,
  resolveMoneyPeriodBounds,
} from '../../core/moneyEngine';
import { useDayline } from '../../state/DaylineContext';
import { MoneyOverviewTab } from './MoneyOverviewTab';
import { MoneyActivityTab } from './MoneyActivityTab';
import { MoneyPlanningTab } from './MoneyPlanningTab';
import { MoneyWalletTab } from './MoneyWalletTab';
import { MoneySettingsPanel } from './MoneySettingsPanel';

export type MoneyTabId = 'overview' | 'activity' | 'planning' | 'wallet';

export const MoneyModuleView: React.FC = () => {
  const { store, toggleMoneyPrivacy, updateMoneySettings } = useDayline();

  const [activeTab, setActiveTab] = useState<MoneyTabId>('overview');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [periodPopoverOpen, setPeriodPopoverOpen] = useState(false);

  const today = todayIso();
  const [anchorIso, setAnchorIso] = useState(today);

  // Cross-tab drill-down state
  const [activityCategoryFilter, setActivityCategoryFilter] = useState<string>('all');
  const [activityDrillKey, setActivityDrillKey] = useState(0);
  const [planningInitialSection, setPlanningInitialSection] = useState<'budgets' | 'goals' | 'bills' | 'whatif' | 'tools'>('budgets');
  const [planningFocusedCategory, setPlanningFocusedCategory] = useState<string | null>(null);
  const [planningDrillKey, setPlanningDrillKey] = useState(0);

  const period = useMemo(() => {
    if (!store) {
      return {
        periodType: 'monthly' as const,
        start: `${today.slice(0, 7)}-01`,
        end: today,
        label: today.slice(0, 7),
        prevAnchor: today,
        nextAnchor: today,
        prevStart: today,
        prevEnd: today,
      };
    }
    return resolveMoneyPeriodBounds(
      anchorIso,
      store.moneySettings,
      store.preferences.primaryCalendar,
      store.preferences.firstDayOfWeek,
      store.preferences.language,
      store.preferences.digitStyle
    );
  }, [store, anchorIso, today]);

  const metrics = useMemo(() => {
    if (!store) return null;
    return computeMoneyOverviewMetrics(store, period, today);
  }, [store, period, today]);

  if (!store || !metrics) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const privacyOn = isPrivacyModeEnabled(store.moneySettings);

  const tabs: Array<{ id: MoneyTabId; label: string }> = [
    { id: 'overview', label: isFa ? 'نمای کلی' : 'Overview' },
    { id: 'activity', label: isFa ? 'تراکنش‌ها' : 'Activity' },
    { id: 'planning', label: isFa ? 'برنامه‌ریزی' : 'Planning' },
    { id: 'wallet', label: isFa ? 'کیف پول' : 'Wallet' },
  ];

  const handleDrillToActivityCategory = (catName: string) => {
    setActivityCategoryFilter(catName);
    setActivityDrillKey((k) => k + 1);
    setActiveTab('activity');
  };

  const handleFocusPlanningCategory = (catName: string) => {
    setPlanningInitialSection('budgets');
    setPlanningFocusedCategory(catName);
    setPlanningDrillKey((k) => k + 1);
    setActiveTab('planning');
  };

  const isCurrentPeriod = today >= period.start && today <= period.end;

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-6" data-testid="money-module-root">
      {/* Header matching editorial Dayline 2.0 reference */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <h1 className="text-[26px] leading-tight font-bold font-editorial tracking-tight text-[var(--dl-ink)]">
          {isFa ? 'امور مالی' : 'Money'}
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMoneyPrivacy}
            data-testid="money-privacy-toggle-btn"
            aria-label={privacyOn ? (isFa ? 'نمایش مبالغ' : 'Show monetary values') : (isFa ? 'مخفی‌سازی مبالغ' : 'Hide monetary values')}
            title={privacyOn ? (isFa ? 'نمایش مبالغ' : 'Show amounts') : (isFa ? 'حالت محرمانه' : 'Privacy mode')}
            className={`inline-flex items-center justify-center w-11 h-11 rounded-full border transition-colors ${
              privacyOn
                ? 'border-[var(--dl-brand)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                : 'border-[var(--dl-border)] bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
            }`}
          >
            {privacyOn ? <Eye className="w-[18px] h-[18px]" /> : <EyeOff className="w-[18px] h-[18px]" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            data-testid="money-settings-gear-btn"
            aria-label={isFa ? 'تنظیمات امور مالی' : 'Money Settings'}
            title={isFa ? 'تنظیمات امور مالی' : 'Money Settings'}
            className={`inline-flex items-center justify-center w-11 h-11 rounded-full border transition-colors ${
              settingsOpen
                ? 'border-[var(--dl-brand)] bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                : 'border-[var(--dl-border)] bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
            }`}
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {settingsOpen ? (
        <MoneySettingsPanel onBack={() => setSettingsOpen(false)} metrics={metrics} />
      ) : (
        <>
          {/* Exact 4-tab compact top navigation */}
          <nav
            aria-label={isFa ? 'بخش‌های امور مالی' : 'Money sections'}
            className="grid grid-cols-4 border-b border-[var(--dl-border)]"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`money-tab-${tab.id}`}
                  onClick={() => {
                    if (tab.id === 'activity' && activeTab !== 'activity') {
                      setActivityCategoryFilter('all');
                      setActivityDrillKey((k) => k + 1);
                    }
                    setActiveTab(tab.id);
                  }}
                  className={`min-h-[44px] px-2 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors border-b-[2.5px] -mb-px ${
                    active
                      ? 'border-[var(--dl-brand)] text-[var(--dl-ink)] font-semibold'
                      : 'border-transparent text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Compact Period Selector Row */}
          <div className="relative flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPeriodPopoverOpen((v) => !v)}
                data-testid="money-period-dropdown-btn"
                className="inline-flex items-center gap-1.5 rounded-xl px-1.5 py-1.5 text-sm font-semibold text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)] min-h-[38px]"
              >
                <span>{period.label}</span>
                <ChevronDown className="w-4 h-4 text-[var(--dl-ink-muted)]" />
              </button>

              {!isCurrentPeriod && (
                <button
                  type="button"
                  onClick={() => setAnchorIso(today)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-1 text-[11px] font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isFa ? 'اکنون' : 'Current'}</span>
                </button>
              )}
            </div>

            {period.periodType !== 'custom' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAnchorIso(isFa ? period.nextAnchor : period.prevAnchor)}
                  aria-label={isFa ? 'دوره بعدی' : 'Previous period'}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setAnchorIso(isFa ? period.prevAnchor : period.nextAnchor)}
                  aria-label={isFa ? 'دوره قبلی' : 'Next period'}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {periodPopoverOpen && (
              <div className="absolute top-11 start-0 z-20 w-60 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] shadow-lg p-3 space-y-2">
                <div className="text-[11px] font-semibold text-[var(--dl-ink-muted)] px-1">
                  {isFa ? 'نوع دوره مالی' : 'Period Cadence'}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'monthly', label: isFa ? 'ماهانه' : 'Monthly' },
                      { id: 'weekly', label: isFa ? 'هفتگی' : 'Weekly' },
                      { id: 'custom', label: isFa ? 'سفارشی' : 'Custom' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        updateMoneySettings({ periodType: opt.id });
                        setPeriodPopoverOpen(false);
                        if (opt.id === 'custom') setSettingsOpen(true);
                      }}
                      className={`rounded-lg py-1.5 text-xs font-semibold ${
                        (store.moneySettings.periodType ?? 'monthly') === opt.id
                          ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                          : 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[var(--dl-border-soft)]">
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorIso(today);
                      setPeriodPopoverOpen(false);
                    }}
                    className="text-xs font-semibold text-[var(--dl-brand-ink)]"
                  >
                    {isFa ? 'پرش به دوره جاری' : 'Jump to current'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPeriodPopoverOpen(false);
                      setSettingsOpen(true);
                    }}
                    className="text-xs font-medium text-[var(--dl-ink-muted)]"
                  >
                    {isFa ? 'تنظیمات' : 'Configure'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Active Tab Content */}
          {activeTab === 'overview' && (
            <MoneyOverviewTab
              metrics={metrics}
              todayIsoStr={today}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onDrillToActivityCategory={handleDrillToActivityCategory}
              onFocusPlanningCategory={handleFocusPlanningCategory}
            />
          )}

          {activeTab === 'activity' && (
            <MoneyActivityTab
              key={`act-${activityDrillKey}`}
              period={period}
              todayIsoStr={today}
              initialCategoryFilter={activityCategoryFilter}
            />
          )}

          {activeTab === 'planning' && (
            <MoneyPlanningTab
              key={`plan-${planningDrillKey}`}
              metrics={metrics}
              todayIsoStr={today}
              initialSection={planningInitialSection}
              focusedCategory={planningFocusedCategory}
            />
          )}

          {activeTab === 'wallet' && <MoneyWalletTab metrics={metrics} />}
        </>
      )}
    </div>
  );
};
