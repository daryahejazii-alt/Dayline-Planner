import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Clock,
  Flame,
  Lightbulb,
  Pill,
  Printer,
  Timer,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { addDaysIso, formatDateLabel, formatDigits, isoToSolarHijri, todayIso } from '../../core/calendar';
import {
  computeAnalyticsSummary,
  computeHabitStats,
  generateCoachInsights,
} from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import type { Reflection } from '../../schema/dayline';

interface AnalyticsViewProps {
  embedded?: boolean;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ embedded = false }) => {
  const { store, saveReflection, setActiveTab, openPlannerSection } = useDayline();
  const today = todayIso();

  const [periodPreset, setPeriodPreset] = useState<'today' | '7d' | '30d' | 'custom'>('7d');
  const [customStart, setCustomStart] = useState(addDaysIso(today, -13));
  const [customEnd, setCustomEnd] = useState(today);

  const [reviewPeriod, setReviewPeriod] = useState<Reflection['period']>('weekly');
  const existingReview = store?.reflections.find(
    (r) => r.date === today && r.period === reviewPeriod && !r.deletedAt
  );
  const [wins, setWins] = useState(existingReview?.wins ?? '');
  const [blockers, setBlockers] = useState(existingReview?.blockers ?? '');
  const [energy, setEnergy] = useState(existingReview?.energyLevel ?? 4);

  const range = useMemo(() => {
    if (periodPreset === 'today') return { start: today, end: today };
    if (periodPreset === '7d') return { start: addDaysIso(today, -6), end: today };
    if (periodPreset === '30d') return { start: addDaysIso(today, -29), end: today };
    return {
      start: customStart <= customEnd ? customStart : customEnd,
      end: customEnd >= customStart ? customEnd : customStart,
    };
  }, [periodPreset, customStart, customEnd, today]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const t = getTranslations(lang).insights;
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const pctSign = isFa ? '٪' : '%';

  const summary = useMemo(
    () => computeAnalyticsSummary(store, range.start, range.end),
    [store, range.start, range.end]
  );
  const coachInsights = useMemo(
    () => generateCoachInsights(store, today, lang),
    [store, today, lang]
  );

  const activeHabits = store.habits.filter((h) => !h.deletedAt);
  const habitCheckinsInRange = store.habitLogs.filter(
    (l) => !l.deletedAt && l.completed && l.date >= range.start && l.date <= range.end
  ).length;

  const heatmapDays = Array.from({ length: 14 }, (_, idx) => {
    const iso = addDaysIso(today, -(13 - idx));
    const done = store.tasks.filter((tk) => !tk.deletedAt && tk.scheduledDate === iso && tk.status === 'done').length;
    const habitDone = store.habitLogs.filter((l) => !l.deletedAt && l.date === iso && l.completed).length;
    return { iso, score: done + habitDone };
  });

  const maxDailyCompleted = Math.max(1, ...summary.dailySeries.map((d) => d.completed));
  const maxHourly = Math.max(15, ...summary.hourlyDistribution);

  return (
    <div className="space-y-5">
      {/* Header & Period Switcher */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          {!embedded && (
            <h1 className="text-lg font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[var(--dl-primary)]" />
              <span>{t.title}</span>
            </h1>
          )}
          {embedded && (
            <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{t.title}</span>
            </h2>
          )}
          <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5 tabular-nums">
            {formatDateLabel(range.start, calSys, digits, false, lang)} — {formatDateLabel(range.end, calSys, digits, true, lang)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-[var(--dl-surface-muted)] p-1">
            {(
              [
                { id: 'today', label: isFa ? 'امروز' : 'Today' },
                { id: '7d', label: isFa ? '۷ روز' : '7 Days' },
                { id: '30d', label: isFa ? '۳۰ روز' : '30 Days' },
                { id: 'custom', label: isFa ? 'بازه دلخواه' : 'Custom' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodPreset(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  periodPreset === opt.id
                    ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs'
                    : 'text-[var(--dl-ink-muted)]'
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
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1.5 text-xs tabular-nums"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1.5 text-xs tabular-nums"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)] print:hidden"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t.printReportBtn}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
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
        </div>

        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
          <div className="text-xs text-[var(--dl-ink-muted)]">{t.wontDoCard}</div>
          <div className="mt-2 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
            {formatDigits(summary.wontDoTasks, digits)}
          </div>
          <div className="mt-1 text-xs text-[var(--dl-ink-muted)]">{t.wontDoDesc}</div>
        </div>

        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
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
        </div>

        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
            <Flame className="w-4 h-4 text-[var(--dl-warning)]" />
            <span>{t.activeHabits}</span>
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
            {formatDigits(activeHabits.length, digits)}
          </div>
          <div className="mt-1 text-xs text-[var(--dl-ink-muted)] tabular-nums">
            {formatDigits(habitCheckinsInRange, digits)} {t.checkinsSuffix}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--dl-ink-muted)]">
            <Pill className="w-4 h-4 text-[var(--dl-success)]" />
            <span>{t.medAdherenceLabel}</span>
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--dl-ink)] tabular-nums">
            {formatDigits(summary.medicationAdherenceRate, digits)}
            {pctSign}
          </div>
          <div className="mt-1 text-xs text-[var(--dl-ink-muted)] tabular-nums">
            {formatDigits(summary.medicationTakenCount, digits)} / {formatDigits(summary.medicationTotalLogged, digits)}
          </div>
        </div>
      </div>

      {/* Charts Row: Daily Trend & Peak Hours */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Daily Completed Tasks SVG Chart */}
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{isFa ? 'روند تکمیل روزانه و زمان واقعی' : 'Daily Completion & Focus Trend'}</span>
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

        {/* 24-Hour Peak Productivity Bar Chart */}
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{t.hourlyDistTitle}</span>
            </h3>
          </div>
          <div className="h-36 flex items-end gap-1 pt-4">
            {summary.hourlyDistribution.map((mins, hr) => {
              const pct = mins > 0 ? Math.max(10, Math.round((mins / maxHourly) * 100)) : 5;
              return (
                <div key={hr} className="flex-1 flex flex-col items-center gap-1">
                  <div className="w-full h-24 flex items-end">
                    <div
                      className="w-full rounded-t-sm bg-[var(--dl-primary)] transition-all"
                      style={{ height: `${pct}%`, opacity: mins > 0 ? 0.88 : 0.14 }}
                      title={`${String(hr).padStart(2, '0')}:00 — ${mins} min`}
                    />
                  </div>
                  {hr % 4 === 0 ? (
                    <span className="text-[10px] text-[var(--dl-ink-muted)] tabular-nums">
                      {formatDigits(hr, digits)}
                    </span>
                  ) : (
                    <span className="text-[10px] opacity-0">0</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Heatmap & Top Projects & Habits */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 14-day Activity Heatmap */}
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
                      : 'bg-[var(--dl-primary)] text-white';
              const dayNum =
                calSys === 'solar_hijri' ? isoToSolarHijri(d.iso).jd : Number(d.iso.slice(8, 10));
              const fullDateLabel = formatDateLabel(d.iso, calSys, digits, false, lang);
              return (
                <div
                  key={d.iso}
                  title={`${fullDateLabel} · ${formatDigits(d.score, digits)}`}
                  className={`rounded-xl px-1 py-2 text-center overflow-hidden ${bg}`}
                >
                  <div className="text-[10px] opacity-80 tabular-nums truncate">
                    {formatDigits(dayNum, digits)}
                  </div>
                  <div className="mt-1 text-xs font-bold tabular-nums">{formatDigits(d.score, digits)}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Projects */}
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.topProjectsTitle}</h3>
          {summary.topProjects.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'در این بازه فعالیت پروژه‌ای ثبت نشده است.' : 'No project activity logged in this period.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.topProjects.map((pr) => (
                <div key={pr.id} className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: pr.color }} />
                    <span className="font-semibold text-[var(--dl-ink)] truncate">{pr.title}</span>
                  </div>
                  <span className="text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                    {formatDigits(pr.completed, digits)} {t.doneSuffix} · {formatDigits(pr.focusMinutes, digits)}m
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Habit Consistency */}
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.habitAnalytics}</h3>
          {activeHabits.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'عادتی تعریف نشده است.' : 'No active habits yet.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {activeHabits.slice(0, 5).map((h) => {
                const st = computeHabitStats(h, store.habitLogs, today);
                return (
                  <div key={h.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--dl-ink)]">{h.title}</span>
                      <span className="text-[var(--dl-ink-muted)] tabular-nums">
                        {formatDigits(st.completionRate30Days, digits)}
                        {pctSign} · {formatDigits(st.currentStreak, digits)}d
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                      <div className="h-full rounded-full bg-[var(--dl-success)]" style={{ width: `${st.completionRate30Days}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Coach Insights */}
      {coachInsights.length > 0 && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-[var(--dl-primary)]" />
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.coachTitle}</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {coachInsights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-bold text-[var(--dl-ink)]">{ins.title}</div>
                  <p className="mt-1 text-xs text-[var(--dl-ink-muted)] leading-relaxed">{ins.message}</p>
                </div>
                {ins.actionLabel && ins.actionTarget && (
                  <button
                    type="button"
                    onClick={() => {
                      if (ins.actionTarget === 'today') setActiveTab('today');
                      else if (ins.actionTarget === 'plan') openPlannerSection('goals');
                      else if (ins.actionTarget === 'workspace') openPlannerSection('inbox');
                    }}
                    className="self-start text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                  >
                    {ins.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Structured Daily / Weekly / Monthly Review & Focus Session History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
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
              className="rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold hover:bg-[var(--dl-primary-hover)]"
            >
              {t.saveReflectionBtn}
            </button>
          </div>
        </div>

        {/* Focus Session History */}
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
          {store.focusSessions.filter((f) => !f.deletedAt).length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'هنوز جلسه فوکوس ثبت نشده است.' : 'No focus sessions recorded yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[var(--dl-border-soft)] max-h-64 overflow-y-auto">
              {store.focusSessions
                .filter((f) => !f.deletedAt)
                .slice(0, 12)
                .map((foc) => (
                  <div key={foc.id} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="font-medium text-[var(--dl-ink)] truncate">
                      {foc.taskTitle ?? t.freeFocus}
                    </span>
                    <span className="text-[var(--dl-ink-muted)] tabular-nums shrink-0 ms-2">
                      {formatDateLabel(foc.startedAt.slice(0, 10), calSys, digits, false, lang)} ·{' '}
                      {formatDigits(foc.durationMinutes, digits)} {t.minUnit}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
