import React, { useEffect, useMemo, useState } from 'react';
import { Award, Flame, Lightbulb, Timer } from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { addDaysIso, formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { computeTaskGroupProgress, generateCoachInsights } from '../../core/planner';
import { getTranslations } from '../../i18n/translations';

export const InsightsView: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { store, saveReflection, setActiveTab, setWorkspaceSection } = useDayline();
  const today = todayIso();

  const existingWeekly = store?.reflections.find((r) => r.period === 'weekly' && !r.deletedAt);
  const [wins, setWins] = useState(existingWeekly?.wins ?? '');
  const [blockers, setBlockers] = useState(existingWeekly?.blockers ?? '');
  const [energy, setEnergy] = useState(existingWeekly?.energyLevel ?? 4);

  useEffect(() => {
    setWins(existingWeekly?.wins ?? '');
    setBlockers(existingWeekly?.blockers ?? '');
    setEnergy(existingWeekly?.energyLevel ?? 4);
  }, [existingWeekly?.id, existingWeekly?.updatedAt]);

  const heatmapDays = useMemo(() => {
    if (!store) return [];
    return Array.from({ length: 14 }, (_, i) => {
      const iso = addDaysIso(today, -(13 - i));
      const doneCount = store.tasks.filter(
        (t) => !t.deletedAt && t.scheduledDate === iso && t.status === 'done'
      ).length;
      const habitCount = store.habitLogs.filter(
        (l) => !l.deletedAt && l.date === iso && l.completed
      ).length;
      return { iso, score: doneCount + habitCount };
    });
  }, [store, today]);

  if (!store) return null;
  const lang = store.preferences.language;
  const t = getTranslations(lang).insights;
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const pctSign = lang === 'fa' ? '٪' : '%';

  const overallStats = computeTaskGroupProgress(store.tasks, store.subtasks);
  const totalFocusMinutes = store.focusSessions
    .filter((f) => !f.deletedAt && f.completed)
    .reduce((acc, f) => acc + f.durationMinutes, 0);
  const coachInsights = generateCoachInsights(store, today, lang);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
        {embedded ? (
          <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.title}</h2>
        ) : (
          <h1 className="text-lg font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.title}</h1>
        )}
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#ECEFF5] dark:border-[#272133] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5">
            <div className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.realCompletionRate}</div>
            <div className="mt-1 text-xl font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">
              {formatDigits(overallStats.percent, digits)}{pctSign}
            </div>
            <div className="mt-0.5 text-[11px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
              {formatDigits(overallStats.doneCount, digits)} {t.doneSuffix}
            </div>
          </div>
          <div className="rounded-xl border border-[#ECEFF5] dark:border-[#272133] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5">
            <div className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.wontDoCard}</div>
            <div className="mt-1 text-xl font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">
              {formatDigits(overallStats.wontDoCount, digits)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#64596E] dark:text-[#B6ACC2]">{t.wontDoDesc}</div>
          </div>
          <div className="rounded-xl border border-[#ECEFF5] dark:border-[#272133] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5">
            <div className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.totalFocusTime}</div>
            <div className="mt-1 text-xl font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">
              {formatDigits(totalFocusMinutes, digits)}{' '}
              <span className="text-xs font-normal">{t.minUnit}</span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
              {formatDigits(store.focusSessions.filter((f) => !f.deletedAt).length, digits)} {t.sessionsSuffix}
            </div>
          </div>
          <div className="rounded-xl border border-[#ECEFF5] dark:border-[#272133] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5">
            <div className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.activeHabits}</div>
            <div className="mt-1 text-xl font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">
              {formatDigits(store.habits.filter((h) => !h.deletedAt).length, digits)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
              {formatDigits(store.habitLogs.filter((l) => l.completed).length, digits)} {t.checkinsSuffix}
            </div>
          </div>
        </div>
      </div>

      {/* Rule-based Coach */}
      <section className="rounded-2xl border border-[#D4C7E3] dark:border-[#3B304D] bg-[#FBF9FE] dark:bg-[#1E1928] p-5">
        <div className="flex items-center gap-2 mb-3">
          <Lightbulb className="w-4 h-4 text-[var(--dl-primary-text)]" />
          <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.coachTitle}</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {coachInsights.map((ins) => (
            <div
              key={ins.id}
              className="rounded-xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 flex flex-col justify-between gap-2"
            >
              <div>
                <h3 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">
                  {formatDigits(ins.title, digits)}
                </h3>
                <p className="mt-1 text-xs text-[#64596E] dark:text-[#B6ACC2] leading-relaxed">
                  {formatDigits(ins.message, digits)}
                </p>
              </div>
              {ins.actionLabel && ins.actionTarget && (
                <button
                  type="button"
                  onClick={() => {
                    const target = ins.actionTarget;
                    if (!target || target === 'insights') return;
                    setActiveTab(target);
                  }}
                  className="self-start text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
                >
                  {ins.actionLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 14-day Heatmap & Habit Analytics */}
        <section className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.heatmapTitle}</h2>
            <span className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.heatmapSub}</span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {heatmapDays.map((d) => {
              const bg =
                d.score === 0
                  ? 'bg-[#F2F5FA] dark:bg-[#241F2E] text-[#8D8298] dark:text-[#A398B2]'
                  : d.score <= 2
                    ? 'bg-[#E9DFF3] dark:bg-[#2E233D] text-[#4C2F66] dark:text-[#DEC9F2]'
                    : d.score <= 4
                      ? 'bg-[#B99AD4] dark:bg-[#654980] text-white'
                      : 'bg-[var(--dl-primary)] text-white';
              return (
                <div
                  key={d.iso}
                  className={`rounded-xl p-2 text-center ${bg}`}
                  title={`${formatDateLabel(d.iso, calSys, digits, false, lang)}: ${d.score}`}
                >
                  <div className="text-[10px] opacity-85 truncate">
                    {formatDateLabel(d.iso, calSys, digits, false, lang).split(' ')[0]}
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums">{formatDigits(d.score, digits)}</div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[#ECEFF5] dark:border-[#272133] pt-4">
            <div className="flex items-center gap-1.5 mb-2">
              <Flame className="w-4 h-4 text-[#3D7A5A] dark:text-[#63B589]" />
              <h3 className="text-xs font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.habitAnalytics}</h3>
            </div>
            <div className="space-y-2">
              {store.habits
                .filter((h) => !h.deletedAt)
                .map((h) => {
                  const totalDone = store.habitLogs.filter((l) => l.habitId === h.id && l.completed && !l.deletedAt).length;
                  return (
                    <div key={h.id} className="flex items-center justify-between text-xs">
                      <span className="text-[#342A3D] dark:text-[#F2EDF7]">{h.title}</span>
                      <span className="text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                        {t.habitStats(formatDigits(totalDone, digits), formatDigits(h.targetPerWeek, digits))}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </section>

        {/* Weekly Reflection & Focus History */}
        <section className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--dl-primary-text)]" />
            <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.weeklyReviewTitle}</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="ref-wins" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.winsLabel}
              </label>
              <textarea
                id="ref-wins"
                rows={2}
                value={wins}
                onChange={(e) => setWins(e.target.value)}
                placeholder={t.winsPlaceholder}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="ref-blockers" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.blockersLabel}
              </label>
              <textarea
                id="ref-blockers"
                rows={2}
                value={blockers}
                onChange={(e) => setBlockers(e.target.value)}
                placeholder={t.blockersPlaceholder}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs text-[#64596E] dark:text-[#B6ACC2]">
                {t.weeklyEnergyLabel}
                <select
                  value={energy}
                  onChange={(e) => setEnergy(Number(e.target.value))}
                  className="ms-2 rounded-md border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] px-2 py-1 text-xs"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {t.outOfFive(formatDigits(n, digits))}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() =>
                  saveReflection({
                    date: today,
                    period: 'weekly',
                    energyLevel: energy,
                    mood: t.weeklyMood,
                    wins,
                    blockers,
                    notes: '',
                  })
                }
                className="rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)]"
              >
                {t.saveReflectionBtn}
              </button>
            </div>
          </div>

          <div className="border-t border-[#ECEFF5] dark:border-[#272133] pt-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-[#4A6FA5] dark:text-[#7EA6DE]" />
                <h3 className="text-xs font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.focusHistoryTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceSection('focus');
                  setActiveTab('workspace');
                }}
                className="text-xs font-medium text-[#6F4D8C] dark:text-[#C9B0E3] hover:underline"
              >
                {t.startSessionBtn}
              </button>
            </div>
            <div className="space-y-1.5">
              {store.focusSessions.slice(0, 4).map((f) => (
                <div key={f.id} className="flex items-center justify-between text-xs text-[#342A3D] dark:text-[#F2EDF7]">
                  <span className="truncate">{f.taskTitle || t.freeFocus}</span>
                  <span className="font-mono-num text-[#64596E] dark:text-[#B6ACC2] shrink-0">
                    {formatDigits(f.durationMinutes, digits)} {t.minUnit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
