import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Clock,
  Flame,
  FolderKanban,
  HeartPulse,
  Lightbulb,
  Pill,
  Printer,
  Timer,
  Wallet,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import {
  addDaysIso,
  formatDateLabel,
  formatDigits,
  getWeekStartIso,
  isoToSolarHijri,
  toIsoDate,
  todayIso,
} from '../../core/calendar';
import {
  computeAnalyticsSummary,
  computeBudgetSummary,
  computeHabitStats,
  computePlanRollup,
  formatCurrencyAmount,
  generateCoachInsights,
} from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import type { Reflection, ViewPreferences } from '../../schema/dayline';

type AnalyticsTabId = ViewPreferences['analyticsTab'];
type AnalyticsPreset = ViewPreferences['analyticsPreset'];

interface AnalyticsViewProps {
  embedded?: boolean;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ embedded = false }) => {
  const {
    store,
    saveReflection,
    setActiveTab,
    openPlannerSection,
    openHealthSection,
    openDetail,
    openQuickAddWithDefaults,
    updateViewPreferences,
  } = useDayline();
  const today = todayIso();

  const vp = store?.preferences.viewPreferences;
  const [activeAnalyticsTab, setActiveAnalyticsTab] = useState<AnalyticsTabId>(vp?.analyticsTab ?? 'overview');
  const [periodPreset, setPeriodPreset] = useState<AnalyticsPreset>(vp?.analyticsPreset ?? 'this_month');
  const [customStart, setCustomStart] = useState(vp?.analyticsCustomStart ?? addDaysIso(today, -13));
  const [customEnd, setCustomEnd] = useState(vp?.analyticsCustomEnd ?? today);

  const [reviewPeriod, setReviewPeriod] = useState<Reflection['period']>('weekly');
  const existingReview = store?.reflections.find(
    (r) => r.date === today && r.period === reviewPeriod && !r.deletedAt
  );
  const [wins, setWins] = useState(existingReview?.wins ?? '');
  const [blockers, setBlockers] = useState(existingReview?.blockers ?? '');
  const [energy, setEnergy] = useState(existingReview?.energyLevel ?? 4);
  const [selectedHeatmapDay, setSelectedHeatmapDay] = useState<string | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';

  const range = useMemo(() => {
    const [yStr, mStr] = today.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (periodPreset === 'today') return { start: today, end: today };
    if (periodPreset === 'this_week') {
      const ws = getWeekStartIso(today, firstWd);
      return { start: ws, end: addDaysIso(ws, 6) };
    }
    if (periodPreset === 'last_week') {
      const ws = addDaysIso(getWeekStartIso(today, firstWd), -7);
      return { start: ws, end: addDaysIso(ws, 6) };
    }
    if (periodPreset === 'this_month') {
      const monthStart = toIsoDate(y, m, 1);
      const nextMonth = m === 12 ? toIsoDate(y + 1, 1, 1) : toIsoDate(y, m + 1, 1);
      return { start: monthStart, end: addDaysIso(nextMonth, -1) };
    }
    if (periodPreset === 'last_month') {
      const prevY = m === 1 ? y - 1 : y;
      const prevM = m === 1 ? 12 : m - 1;
      const prevStart = toIsoDate(prevY, prevM, 1);
      const curStart = toIsoDate(y, m, 1);
      return { start: prevStart, end: addDaysIso(curStart, -1) };
    }
    if (periodPreset === 'this_year') {
      return { start: toIsoDate(y, 1, 1), end: toIsoDate(y, 12, 31) };
    }
    return {
      start: customStart <= customEnd ? customStart : customEnd,
      end: customEnd >= customStart ? customEnd : customStart,
    };
  }, [periodPreset, customStart, customEnd, today, firstWd]);

  const summary = useMemo(
    () => (store ? computeAnalyticsSummary(store, range.start, range.end) : null),
    [store, range.start, range.end]
  );

  const coachInsights = useMemo(
    () => (store ? generateCoachInsights(store, today, store.preferences.language) : []),
    [store, today]
  );

  const budgetSummary = useMemo(
    () =>
      store
        ? computeBudgetSummary(
            { ...store.moneySettings, budgetStart: range.start, budgetEnd: range.end },
            store.moneyEntries,
            today
          )
        : null,
    [store, range.start, range.end, today]
  );

  if (!store || !summary || !budgetSummary) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const t = getTranslations(lang).insights;
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const pctSign = isFa ? '٪' : '%';
  const healthSettings = store.preferences.healthSettings;

  const selectTab = (tab: AnalyticsTabId) => {
    setActiveAnalyticsTab(tab);
    updateViewPreferences({ analyticsTab: tab });
  };

  const selectPreset = (preset: AnalyticsPreset) => {
    setPeriodPreset(preset);
    updateViewPreferences({ analyticsPreset: preset });
  };

  const activeHabits = store.habits.filter((h) => !h.deletedAt && !h.archivedAt);
  const activePlans = store.plans.filter((p) => !p.deletedAt && p.status !== 'archived' && !p.archivedAt);
  const activeProjects = store.projects.filter((p) => !p.deletedAt);
  const periodFocusSessions = store.focusSessions.filter(
    (f) => !f.deletedAt && f.startedAt.slice(0, 10) >= range.start && f.startedAt.slice(0, 10) <= range.end
  );
  const periodTasks = store.tasks.filter(
    (tk) => !tk.deletedAt && !tk.archivedAt && tk.scheduledDate && tk.scheduledDate >= range.start && tk.scheduledDate <= range.end
  );
  const overdueTasks = store.tasks.filter(
    (tk) => !tk.deletedAt && !tk.archivedAt && tk.status === 'pending' && tk.scheduledDate && tk.scheduledDate < today
  );
  const periodExercises = (store.exerciseLogs ?? []).filter(
    (ex) => !ex.deletedAt && ex.date >= range.start && ex.date <= range.end
  );
  const activeMeds = store.medications.filter((m) => !m.deletedAt && m.active);
  const periodMoney = store.moneyEntries.filter(
    (m) => !m.deletedAt && m.kind !== 'scheduled' && m.date >= range.start && m.date <= range.end
  );

  const heatmapDays = Array.from({ length: 14 }, (_, idx) => {
    const iso = addDaysIso(today, -(13 - idx));
    const done = store.tasks.filter((tk) => !tk.deletedAt && tk.scheduledDate === iso && tk.status === 'done').length;
    const habitDone = store.habitLogs.filter((l) => !l.deletedAt && l.date === iso && l.completed).length;
    return { iso, score: done + habitDone };
  });

  const maxDailyCompleted = Math.max(1, ...summary.dailySeries.map((d) => d.completed));
  const maxHourly = Math.max(15, ...summary.hourlyDistribution);

  const tabs: Array<{ id: AnalyticsTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: isFa ? 'نمای کلی' : 'Overview', icon: BarChart3 },
    { id: 'productivity', label: isFa ? 'بهره‌وری' : 'Productivity', icon: Award },
    { id: 'projects', label: isFa ? 'پروژه‌ها و اهداف' : 'Projects & Goals', icon: FolderKanban },
    { id: 'time', label: isFa ? 'زمان و فوکوس' : 'Time & Focus', icon: Timer },
    { id: 'habits', label: isFa ? 'عادت‌ها' : 'Habits', icon: Flame },
    { id: 'health', label: isFa ? 'سلامت' : 'Health', icon: HeartPulse },
    { id: 'finance', label: isFa ? 'مالی' : 'Finance', icon: Wallet },
  ];

  const presets: Array<{ id: AnalyticsPreset; label: string }> = [
    { id: 'today', label: isFa ? 'امروز' : 'Today' },
    { id: 'this_week', label: isFa ? 'این هفته' : 'This week' },
    { id: 'last_week', label: isFa ? 'هفته قبل' : 'Last week' },
    { id: 'this_month', label: isFa ? 'این ماه' : 'This month' },
    { id: 'last_month', label: isFa ? 'ماه قبل' : 'Last month' },
    { id: 'this_year', label: isFa ? 'امسال' : 'This year' },
    { id: 'custom', label: isFa ? 'دلخواه' : 'Custom' },
  ];

  return (
    <div className="space-y-4">
      {/* Sticky Header: 7 Tabs + Sticky Date Range Selector */}
      <div className="sticky top-12 md:top-0 z-20 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)]/95 backdrop-blur-sm p-3.5 space-y-3 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              {!embedded ? (
                <h1 className="font-editorial text-lg sm:text-xl font-bold text-[var(--dl-ink)] flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[var(--dl-primary)]" />
                  <span>{t.title}</span>
                </h1>
              ) : (
                <h2 className="font-editorial text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[var(--dl-primary)]" />
                  <span>{t.title}</span>
                </h2>
              )}
              <p className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5 tabular-nums">
                {formatDateLabel(range.start, calSys, digits, false, lang)} — {formatDateLabel(range.end, calSys, digits, true, lang)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="lg:hidden inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)] print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isFa ? 'چاپ' : 'Print'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex flex-wrap items-center rounded-xl bg-[var(--dl-surface-muted)] p-1 gap-0.5">
              {presets.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => selectPreset(opt.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    periodPreset === opt.id
                      ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs'
                      : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {periodPreset === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => {
                    setCustomStart(e.target.value);
                    updateViewPreferences({ analyticsCustomStart: e.target.value });
                  }}
                  className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs tabular-nums"
                />
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => {
                    setCustomEnd(e.target.value);
                    updateViewPreferences({ analyticsCustomEnd: e.target.value });
                  }}
                  className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs tabular-nums"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)] print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.printReportBtn}</span>
            </button>
          </div>
        </div>

        {/* 7 Domain Analytics Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-t border-[var(--dl-border-soft)] pt-2.5 print:hidden">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeAnalyticsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] shadow-xs'
                    : 'bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] border border-[var(--dl-border-soft)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeAnalyticsTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => selectTab('productivity')}
              className="text-start rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 hover:border-[var(--dl-primary)]"
            >
              <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
                <Award className="w-4 h-4 text-[var(--dl-primary)]" />
                <span>{t.realCompletionRate}</span>
              </div>
              <div className="mt-2 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.completionRate, digits)}
                {pctSign}
              </div>
              <div className="mt-1 text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDigits(summary.completedTasks, digits)} / {formatDigits(summary.completedTasks + summary.pendingTasks, digits)}{' '}
                {t.doneSuffix}
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectTab('time')}
              className="text-start rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 hover:border-[var(--dl-primary)]"
            >
              <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
                <Timer className="w-4 h-4 text-[var(--dl-primary)]" />
                <span>{t.totalFocusTime}</span>
              </div>
              <div className="mt-2 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.focusMinutes, digits)} {t.minUnit}
              </div>
              <div className="mt-1 text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDigits(summary.focusSessionsCount, digits)} {t.sessionsSuffix}
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectTab('habits')}
              className="text-start rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 hover:border-[var(--dl-primary)]"
            >
              <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
                <Flame className="w-4 h-4 text-[var(--dl-warning)]" />
                <span>{t.activeHabits}</span>
              </div>
              <div className="mt-2 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.habitsSummary.averageRate, digits)}
                {pctSign}
              </div>
              <div className="mt-1 text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDigits(summary.habitsSummary.completionsInPeriod, digits)} {t.checkinsSuffix}
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectTab('health')}
              className="text-start rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 hover:border-[var(--dl-primary)]"
            >
              <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
                <HeartPulse className="w-4 h-4 text-rose-500" />
                <span>{isFa ? 'سلامت و دارو' : 'Health & Meds'}</span>
              </div>
              <div className="mt-2 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.healthSummary.exerciseMinutes, digits)} {t.minUnit}
              </div>
              <div className="mt-1 text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {t.medAdherenceLabel}: {formatDigits(summary.medicationAdherenceRate, digits)}
                {pctSign}
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectTab('finance')}
              className="col-span-2 lg:col-span-1 text-start rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 hover:border-[var(--dl-primary)]"
            >
              <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
                <Wallet className="w-4 h-4 text-[var(--dl-success)]" />
                <span>{isFa ? 'تراز خالص' : 'Net Cashflow'}</span>
              </div>
              <div className="mt-2 text-xl font-bold text-[var(--dl-ink)] tabular-nums truncate">
                {formatCurrencyAmount(summary.financeSummary.netBalance, summary.financeSummary.reportingCurrency, digits, lang)}
              </div>
              <div className="mt-1 text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {isFa ? 'پس‌انداز:' : 'Savings:'} {formatDigits(summary.financeSummary.savingsRate, digits)}
                {pctSign}
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 14-day Interactive Activity Heatmap */}
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.heatmapTitle}</h3>
                <span className="text-xs text-[var(--dl-ink-muted)]">{t.heatmapSub}</span>
              </div>
              <div className="grid grid-cols-7 gap-2">
                {heatmapDays.map((d) => {
                  const bg =
                    d.score === 0
                      ? 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)]'
                      : d.score <= 2
                        ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                        : d.score <= 4
                          ? 'bg-[var(--dl-secondary)] text-white'
                          : 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]';
                  const dayNum =
                    calSys === 'solar_hijri' ? isoToSolarHijri(d.iso).jd : Number(d.iso.slice(8, 10));
                  const fullDateLabel = formatDateLabel(d.iso, calSys, digits, false, lang);
                  const activeCell = selectedHeatmapDay === d.iso;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => setSelectedHeatmapDay((prev) => (prev === d.iso ? null : d.iso))}
                      title={`${fullDateLabel} · ${formatDigits(d.score, digits)}`}
                      className={`rounded-xl px-1 py-2 text-center overflow-hidden transition-transform ${bg} ${
                        activeCell ? 'ring-2 ring-[var(--dl-primary)] ring-offset-1 ring-offset-[var(--dl-surface)]' : ''
                      }`}
                    >
                      <div className="text-[10px] opacity-80 tabular-nums truncate">
                        {formatDigits(dayNum, digits)}
                      </div>
                      <div className="mt-1 text-xs font-bold tabular-nums">{formatDigits(d.score, digits)}</div>
                    </button>
                  );
                })}
              </div>
              {selectedHeatmapDay && (() => {
                const match = heatmapDays.find((d) => d.iso === selectedHeatmapDay);
                if (!match) return null;
                return (
                  <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)] flex items-center justify-between">
                    <span className="font-medium">{formatDateLabel(match.iso, calSys, digits, true, lang)}</span>
                    <span className="tabular-nums text-[var(--dl-primary-text)] font-semibold">
                      {formatDigits(match.score, digits)} {isFa ? 'فعالیت تکمیل‌شده' : 'completed actions'}
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Coach & Assistant Link Card */}
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-[var(--dl-primary)]" />
                  <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.coachTitle}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('assistant')}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {isFa ? 'باز کردن در دستیار ←' : 'Open in Assistant →'}
                </button>
              </div>
              {coachInsights.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'برنامه شما متعادل است.' : 'Everything looks balanced right now.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {coachInsights.slice(0, 2).map((ins) => (
                    <div
                      key={ins.id}
                      className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-[var(--dl-ink)]">{ins.title}</div>
                        <p className="mt-0.5 text-xs text-[var(--dl-ink-muted)]">{ins.message}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dl-border-soft)]">
                <button
                  type="button"
                  onClick={() => setActiveTab('assistant')}
                  className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  {isFa ? 'برنامه‌ریزی تطبیقی و مربی در دستیار' : 'Adaptive Reschedule & Coach in Assistant'}
                </button>
                <button
                  type="button"
                  onClick={() => openPlannerSection('reviews')}
                  className="text-xs font-medium text-[var(--dl-ink-muted)] hover:underline"
                >
                  {isFa ? 'مرورها' : 'Reviews →'}
                </button>
              </div>
            </div>
          </div>

          {/* Quick Structured Reflection */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.weeklyReviewTitle}</h3>
              <div className="flex items-center rounded-lg bg-[var(--dl-surface-muted)] p-1">
                {(
                  [
                    { id: 'daily', label: t.dailyReviewOpt },
                    { id: 'weekly', label: t.weeklyReviewOpt },
                    { id: 'monthly', label: t.monthlyReviewOpt },
                  ] as const
                ).map((rp) => (
                  <button
                    key={rp.id}
                    type="button"
                    onClick={() => {
                      setReviewPeriod(rp.id);
                      const match = store.reflections.find((r) => r.date === today && r.period === rp.id && !r.deletedAt);
                      setWins(match?.wins ?? '');
                      setBlockers(match?.blockers ?? '');
                      setEnergy(match?.energyLevel ?? 4);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      reviewPeriod === rp.id ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                    }`}
                  >
                    {rp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="rev-wins" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {t.winsLabel}
                </label>
                <textarea
                  id="rev-wins"
                  rows={2}
                  value={wins}
                  onChange={(e) => setWins(e.target.value)}
                  placeholder={t.winsPlaceholder}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="rev-blockers" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {t.blockersLabel}
                </label>
                <textarea
                  id="rev-blockers"
                  rows={2}
                  value={blockers}
                  onChange={(e) => setBlockers(e.target.value)}
                  placeholder={t.blockersPlaceholder}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-[var(--dl-ink)]">
                <span>{t.weeklyEnergyLabel}</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={energy}
                  onChange={(e) => setEnergy(Number(e.target.value))}
                  className="accent-[var(--dl-primary)]"
                />
                <span className="font-semibold tabular-nums">{t.outOfFive(formatDigits(energy, digits))}</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  saveReflection({
                    date: today,
                    period: reviewPeriod,
                    energyLevel: energy,
                    mood: t.weeklyMood,
                    wins,
                    blockers,
                    notes: '',
                  })
                }
                className="rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] px-4 py-2 text-xs font-semibold hover:bg-[var(--dl-accent-hover)]"
              >
                {t.saveReflectionBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCTIVITY */}
      {activeAnalyticsTab === 'productivity' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{t.realCompletionRate}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.completionRate, digits)}
                {pctSign}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'تکمیل‌شده / باقی‌مانده' : 'Done / Pending'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.completedTasks, digits)} / {formatDigits(summary.pendingTasks, digits)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{t.wontDoCard}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.wontDoTasks, digits)}
              </div>
              <div className="text-[11px] text-[var(--dl-ink-muted)]">{t.wontDoDesc}</div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'عقب‌افتاده کل' : 'Total Overdue'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-danger)] tabular-nums">
                {formatDigits(overdueTasks.length, digits)}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--dl-primary)]" />
                <span>{isFa ? 'روند تکمیل روزانه' : 'Daily Completion Trend'}</span>
              </h3>
              <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {isFa ? 'تخمین:' : 'Est:'} {formatDigits(summary.estimatedMinutes, digits)}m · {isFa ? 'واقعی:' : 'Act:'}{' '}
                {formatDigits(summary.actualMinutes, digits)}m
              </span>
            </div>
            <div className="h-36 flex items-end gap-1.5 pt-4 overflow-x-auto">
              {summary.dailySeries.slice(-14).map((d) => {
                const pct = Math.max(8, Math.round((d.completed / maxDailyCompleted) * 100));
                return (
                  <div key={d.date} className="flex-1 min-w-[20px] flex flex-col items-center gap-1">
                    <div className="w-full h-24 flex items-end justify-center">
                      <div
                        className="w-full max-w-[26px] rounded-t-md bg-[var(--dl-primary)] transition-all"
                        style={{ height: `${d.completed === 0 ? 6 : pct}%`, opacity: d.completed === 0 ? 0.2 : 0.9 }}
                        title={`${d.date}: ${d.completed} tasks · ${d.focusMinutes}m focus`}
                      />
                    </div>
                    <span className="text-[10px] text-[var(--dl-ink-muted)] tabular-nums">
                      {formatDigits(d.date.slice(8, 10), digits)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-2.5">
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'تسک‌های این بازه' : 'Tasks in Period'}</h3>
            {periodTasks.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'تسکی در این بازه ثبت نشده است.' : 'No tasks scheduled in this range.'}</p>
                <button
                  type="button"
                  onClick={() => openQuickAddWithDefaults({ scheduledDate: today })}
                  className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  + {isFa ? 'افزودن تسک' : 'Add Task'}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--dl-border-soft)] max-h-72 overflow-y-auto">
                {periodTasks.slice(0, 20).map((tk) => (
                  <button
                    key={tk.id}
                    type="button"
                    onClick={() => openDetail({ kind: 'task', id: tk.id })}
                    className="w-full text-start flex items-center justify-between py-2 text-xs hover:bg-[var(--dl-surface-subtle)] px-2 rounded-lg"
                  >
                    <span className={`font-medium truncate ${tk.status === 'done' ? 'line-through text-[var(--dl-ink-muted)]' : 'text-[var(--dl-ink)]'}`}>
                      {tk.title}
                    </span>
                    <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0 ms-2">
                      {tk.scheduledDate ? formatDateLabel(tk.scheduledDate, calSys, digits, false, lang) : ''} · {tk.priority.toUpperCase()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PROJECTS & GOALS */}
      {activeAnalyticsTab === 'projects' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'پروژه‌های فعال' : 'Active Projects'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.projectsSummary.activeCount, digits)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'پروژه‌های تکمیل‌شده' : 'Completed Projects'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-success)] tabular-nums">
                {formatDigits(summary.projectsSummary.completedCount, digits)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'برنامه‌های فعال' : 'Active Plans'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(activePlans.length, digits)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.topProjectsTitle}</h3>
                <button
                  type="button"
                  onClick={() => openPlannerSection('projects')}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {isFa ? 'مشاهده همه' : 'All Projects'}
                </button>
              </div>
              {activeProjects.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{isFa ? 'پروژه‌ای وجود ندارد.' : 'No projects yet.'}</p>
              ) : (
                <div className="space-y-2">
                  {activeProjects.map((pr) => {
                    const topMatch = summary.topProjects.find((x) => x.id === pr.id);
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => openDetail({ kind: 'project', id: pr.id })}
                        className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 flex items-center justify-between text-xs hover:border-[var(--dl-primary)]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: pr.color }} />
                          <span className="font-semibold text-[var(--dl-ink)] truncate">{pr.title}</span>
                        </div>
                        <span className="text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                          {formatDigits(topMatch?.completed ?? 0, digits)} {t.doneSuffix} · {formatDigits(topMatch?.focusMinutes ?? 0, digits)}m
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'پیشرفت برنامه‌ها و اهداف' : 'Plan & Goal Progress'}</h3>
                <button
                  type="button"
                  onClick={() => openPlannerSection('master_planner')}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {isFa ? 'مستر پلنر' : 'Master Planner'}
                </button>
              </div>
              {activePlans.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{isFa ? 'برنامه‌ای ثبت نشده است.' : 'No plans created yet.'}</p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {activePlans.slice(0, 12).map((pl) => {
                    const prog = computePlanRollup(pl, store.plans, store.tasks, store.subtasks);
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => openDetail({ kind: 'plan', id: pl.id })}
                        className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-1.5 hover:border-[var(--dl-primary)]"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[var(--dl-ink)] truncate">{pl.title}</span>
                          <span className="text-[var(--dl-ink-muted)] tabular-nums">
                            {formatDigits(prog.percent, digits)}
                            {pctSign}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                          <div className="h-full rounded-full bg-[var(--dl-primary)]" style={{ width: `${prog.percent}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TIME & FOCUS */}
      {activeAnalyticsTab === 'time' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{t.totalFocusTime}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.focusMinutes, digits)} {t.minUnit}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'تعداد جلسات' : 'Sessions'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.focusSessionsCount, digits)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'زمان تخمینی' : 'Estimated'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.estimatedMinutes, digits)} {t.minUnit}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'زمان واقعی' : 'Actual Logged'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.actualMinutes, digits)} {t.minUnit}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--dl-primary)]" />
                <span>{t.hourlyDistTitle}</span>
              </h3>
              <div className="h-36 flex items-end gap-1 pt-4">
                {summary.hourlyDistribution.map((mins, hr) => {
                  const pct = mins > 0 ? Math.max(10, Math.round((mins / maxHourly) * 100)) : 5;
                  const activeHr = selectedHour === hr;
                  return (
                    <button
                      key={hr}
                      type="button"
                      onClick={() => setSelectedHour((prev) => (prev === hr ? null : hr))}
                      className="flex-1 flex flex-col items-center gap-1 group"
                      title={`${String(hr).padStart(2, '0')}:00 — ${mins} min`}
                    >
                      <div className="w-full h-24 flex items-end">
                        <div
                          className={`w-full rounded-t-sm transition-all ${
                            activeHr ? 'bg-[var(--dl-secondary)] ring-1 ring-[var(--dl-primary)]' : 'bg-[var(--dl-primary)]'
                          }`}
                          style={{ height: `${pct}%`, opacity: mins > 0 || activeHr ? 0.9 : 0.16 }}
                        />
                      </div>
                      {hr % 4 === 0 ? (
                        <span className="text-[10px] text-[var(--dl-ink-muted)] tabular-nums">
                          {formatDigits(hr, digits)}
                        </span>
                      ) : (
                        <span className="text-[10px] opacity-0">0</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {selectedHour !== null && (
                <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs flex items-center justify-between">
                  <span className="font-medium text-[var(--dl-ink)] tabular-nums">
                    {formatDigits(`${String(selectedHour).padStart(2, '0')}:00`, digits)}
                  </span>
                  <span className="font-semibold text-[var(--dl-primary-text)] tabular-nums">
                    {formatDigits(summary.hourlyDistribution[selectedHour] ?? 0, digits)} {t.minUnit}
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.focusHistoryTitle}</h3>
                <button
                  type="button"
                  onClick={() => openPlannerSection('focus')}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {t.startSessionBtn}
                </button>
              </div>
              {periodFocusSessions.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'در این بازه جلسه فوکوس ثبت نشده است.' : 'No focus sessions recorded in this range.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--dl-border-soft)] max-h-64 overflow-y-auto">
                  {periodFocusSessions.map((foc) => (
                    <button
                      key={foc.id}
                      type="button"
                      onClick={() => openDetail({ kind: 'focus', id: foc.id })}
                      className="w-full text-start flex items-center justify-between py-2.5 px-2 rounded-lg text-xs hover:bg-[var(--dl-surface-subtle)]"
                    >
                      <span className="font-medium text-[var(--dl-ink)] truncate">
                        {foc.taskTitle ?? t.freeFocus}
                      </span>
                      <span className="text-[var(--dl-ink-muted)] tabular-nums shrink-0 ms-2">
                        {formatDateLabel(foc.startedAt.slice(0, 10), calSys, digits, false, lang)} ·{' '}
                        {formatDigits(foc.durationMinutes, digits)} {t.minUnit}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: HABITS */}
      {activeAnalyticsTab === 'habits' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{t.activeHabits}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.habitsSummary.activeHabitsCount, digits)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'ثبت‌ها در بازه' : 'Completions in Period'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.habitsSummary.completionsInPeriod, digits)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'میانگین نرخ ۳۰ روزه' : 'Average 30d Rate'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-success)] tabular-nums">
                {formatDigits(summary.habitsSummary.averageRate, digits)}
                {pctSign}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.habitAnalytics}</h3>
              <button
                type="button"
                onClick={() => openPlannerSection('habits')}
                className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
              >
                {isFa ? 'مدیریت عادت‌ها' : 'Open Habits'}
              </button>
            </div>
            {activeHabits.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
                {isFa ? 'عادتی تعریف نشده است.' : 'No active habits yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeHabits.map((h) => {
                  const st = computeHabitStats(h, store.habitLogs, today);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => openDetail({ kind: 'habit', id: h.id })}
                      className="text-start rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-1.5 hover:border-[var(--dl-primary)]"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--dl-ink)] truncate">{h.title}</span>
                        <span className="text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                          {formatDigits(st.completionRate30Days, digits)}
                          {pctSign} · {formatDigits(st.currentStreak, digits)}d streak
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                        <div className="h-full rounded-full bg-[var(--dl-success)]" style={{ width: `${st.completionRate30Days}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: HEALTH (Isolated from productivity scoring) */}
      {activeAnalyticsTab === 'health' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-[var(--dl-ink-muted)]">
            <span>
              {isFa
                ? 'آمار سلامت به‌صورت مستقل ردیابی می‌شود و امتیاز بهره‌وری شما را کاهش نمی‌دهد.'
                : 'Health metrics are tracked independently and never penalize productivity scores.'}
            </span>
            <button
              type="button"
              onClick={() => openHealthSection('overview', 'plan')}
              className="font-semibold text-[var(--dl-primary-text)] hover:underline shrink-0"
            >
              {isFa ? 'باز کردن بخش سلامت' : 'Open Health Hub →'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="flex items-center gap-1.5 text-xs text-[var(--dl-ink-muted)]">
                <Pill className="w-4 h-4 text-[var(--dl-success)]" />
                <span>{t.medAdherenceLabel}</span>
              </div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.medicationAdherenceRate, digits)}
                {pctSign}
              </div>
              <div className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDigits(summary.medicationTakenCount, digits)} / {formatDigits(summary.medicationTotalLogged, digits)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'دقیقه ورزش' : 'Exercise Minutes'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.healthSummary.exerciseMinutes, digits)} {t.minUnit}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'جلسات تمرین' : 'Workout Sessions'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(summary.healthSummary.exerciseSessions, digits)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'ثبت‌های چرخه' : 'Cycle Logs'}</div>
              <div className="mt-1.5 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
                {healthSettings.hideCycleDetailsPrivacy ? '••' : formatDigits(summary.healthSummary.cycleLogsCount, digits)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'فعالیت‌های ورزشی' : 'Recent Exercise Logs'}</h3>
                <button
                  type="button"
                  onClick={() => openQuickAddWithDefaults({ defaultType: 'exercise', scheduledDate: today })}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  + {isFa ? 'ثبت تمرین' : 'Log Exercise'}
                </button>
              </div>
              {periodExercises.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'تمرینی در این بازه ثبت نشده است.' : 'No workouts logged in this range.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--dl-border-soft)]">
                  {periodExercises.slice(0, 12).map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => openDetail({ kind: 'exercise', id: ex.id })}
                      className="w-full text-start flex items-center justify-between py-2.5 px-2 rounded-lg text-xs hover:bg-[var(--dl-surface-subtle)]"
                    >
                      <span className="font-medium text-[var(--dl-ink)]">{ex.activityType}</span>
                      <span className="text-[var(--dl-ink-muted)] tabular-nums">
                        {formatDateLabel(ex.date, calSys, digits, false, lang)} · {formatDigits(ex.durationMinutes, digits)}m
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'داروهای فعال' : 'Active Medications'}</h3>
                <button
                  type="button"
                  onClick={() => openHealthSection('medicine', 'plan')}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {isFa ? 'مدیریت داروها' : 'Manage'}
                </button>
              </div>
              {activeMeds.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'داروی فعالی ثبت نشده است.' : 'No active medications.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--dl-border-soft)]">
                  {activeMeds.map((med) => (
                    <button
                      key={med.id}
                      type="button"
                      onClick={() => openDetail({ kind: 'medication', id: med.id })}
                      className="w-full text-start flex items-center justify-between py-2.5 px-2 rounded-lg text-xs hover:bg-[var(--dl-surface-subtle)]"
                    >
                      <span className="font-medium text-[var(--dl-ink)]">{med.name}</span>
                      <span className="text-[var(--dl-ink-muted)] tabular-nums">
                        {med.dosage} · {med.scheduleTimes.map((s) => formatDigits(s, digits)).join(', ')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: FINANCE */}
      {activeAnalyticsTab === 'finance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'درآمد کل' : 'Total Income'}</div>
              <div className="mt-1.5 text-xl font-bold text-[var(--dl-success)] tabular-nums">
                {formatCurrencyAmount(summary.financeSummary.totalIncome, summary.financeSummary.reportingCurrency, digits, lang)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'هزینه کل' : 'Total Expenses'}</div>
              <div className="mt-1.5 text-xl font-bold text-[var(--dl-danger)] tabular-nums">
                {formatCurrencyAmount(summary.financeSummary.totalExpenses, summary.financeSummary.reportingCurrency, digits, lang)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'تراز خالص' : 'Net Balance'}</div>
              <div className="mt-1.5 text-xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatCurrencyAmount(summary.financeSummary.netBalance, summary.financeSummary.reportingCurrency, digits, lang)}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
              <div className="text-xs text-[var(--dl-ink-muted)]">{isFa ? 'نرخ پس‌انداز' : 'Savings Rate'}</div>
              <div className="mt-1.5 text-xl font-bold text-[var(--dl-primary-text)] tabular-nums">
                {formatDigits(summary.financeSummary.savingsRate, digits)}
                {pctSign}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'بودجه و دسته‌بندی هزینه‌ها' : 'Budget & Category Breakdown'}</h3>
                <button
                  type="button"
                  onClick={() => openPlannerSection('finance')}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {isFa ? 'بخش مالی' : 'Open Finance →'}
                </button>
              </div>
              {budgetSummary.categoryBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'هزینه‌ای در این بازه ثبت نشده است.' : 'No expenses recorded in this period.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {budgetSummary.categoryBreakdown.map((cat) => (
                    <div key={cat.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--dl-ink)]">{cat.name}</span>
                        <span className="text-[var(--dl-ink-muted)] tabular-nums">
                          {formatCurrencyAmount(cat.amount, budgetSummary.reportingCurrency, digits, lang)}
                          {cat.limit > 0 ? ` / ${formatCurrencyAmount(cat.limit, budgetSummary.reportingCurrency, digits, lang)}` : ''}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, cat.limit > 0 ? Math.round((cat.amount / cat.limit) * 100) : cat.percent)}%`,
                            backgroundColor: cat.color || 'var(--dl-primary)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'تراکنش‌های اخیر بازه' : 'Period Transactions'}</h3>
              {periodMoney.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'تراکنشی وجود ندارد.' : 'No transactions in this range.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--dl-border-soft)] max-h-64 overflow-y-auto">
                  {periodMoney.slice(0, 15).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => openDetail({ kind: 'money', id: m.id })}
                      className="w-full text-start flex items-center justify-between py-2.5 px-2 rounded-lg text-xs hover:bg-[var(--dl-surface-subtle)]"
                    >
                      <span className="font-medium text-[var(--dl-ink)] truncate">{m.title}</span>
                      <span
                        className={`font-semibold tabular-nums shrink-0 ms-2 ${
                          m.kind === 'income' ? 'text-[var(--dl-success)]' : 'text-[var(--dl-ink)]'
                        }`}
                      >
                        {m.kind === 'income' ? '+' : '-'}
                        {formatCurrencyAmount(m.amount, m.currency ?? budgetSummary.reportingCurrency, digits, lang)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

