import React, { useEffect, useState } from 'react';
import { Check, Coffee, Flame, Pause, Play, Plus, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, getWeekdayShortName, todayIso } from '../../core/calendar';
import { computeHabitStats } from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import type { ActiveFocusTimer, Habit } from '../../schema/dayline';

function computeSecondsDisplay(timer: ActiveFocusTimer | null, fallbackWorkMins: number): number {
  if (!timer || timer.status === 'idle') return fallbackWorkMins * 60;
  if (timer.mode === 'continuous') {
    const base = timer.accumulatedElapsedSeconds || 0;
    if (timer.status === 'running' && timer.startedAt) {
      return base + Math.max(0, Math.floor((Date.now() - Date.parse(timer.startedAt)) / 1000));
    }
    return base;
  }
  const totalSecs = (timer.phase === 'work' ? timer.workMinutes : timer.breakMinutes) * 60;
  if (timer.status === 'running' && timer.targetEndAt) {
    return Math.max(0, Math.ceil((Date.parse(timer.targetEndAt) - Date.now()) / 1000));
  }
  return Math.max(0, totalSecs - (timer.accumulatedElapsedSeconds || 0));
}

export const FocusView: React.FC = () => {
  const {
    store,
    openDetail,
    startFocusTimer,
    pauseFocusTimer,
    resumeFocusTimer,
    resetFocusTimer,
    completeFocusTimer,
  } = useDayline();

  const defaultWork = store?.preferences.defaultFocusWorkMinutes ?? 25;
  const defaultBreak = store?.preferences.defaultFocusBreakMinutes ?? 5;

  const [mode, setMode] = useState<ActiveFocusTimer['mode']>(store?.activeFocusTimer?.mode ?? 'standard');
  const [workMins, setWorkMins] = useState(store?.activeFocusTimer?.workMinutes ?? defaultWork);
  const [breakMins, setBreakMins] = useState(store?.activeFocusTimer?.breakMinutes ?? defaultBreak);
  const [focusTaskId, setFocusTaskId] = useState(store?.activeFocusTimer?.taskId ?? '');
  const [secondsVal, setSecondsVal] = useState(() =>
    computeSecondsDisplay(store?.activeFocusTimer ?? null, workMins)
  );

  useEffect(() => {
    const syncTick = () => {
      const tmr = store?.activeFocusTimer ?? null;
      const secs = computeSecondsDisplay(tmr, workMins);
      setSecondsVal(secs);
      if (tmr?.status === 'running' && tmr.mode !== 'continuous' && secs <= 0) {
        completeFocusTimer();
      }
    };
    syncTick();
    const id = window.setInterval(syncTick, 1000);
    window.addEventListener('focus', syncTick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncTick);
    };
  }, [store?.activeFocusTimer, workMins, completeFocusTimer]);

  if (!store) return null;
  const lang = store.preferences.language;
  const t = getTranslations(lang).workspace;
  const digits = store.preferences.digitStyle;
  const activeTasks = store.tasks.filter((tk) => !tk.deletedAt && !tk.archivedAt && tk.status === 'pending');
  const timer = store.activeFocusTimer;
  const isRunning = timer?.status === 'running';
  const isPaused = timer?.status === 'paused';

  const formatMmSs = (secs: number) => {
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    return formatDigits(`${mm}:${ss}`, digits);
  };

  const handleStart = () => {
    const sel = activeTasks.find((tk) => tk.id === focusTaskId);
    const actualWork = mode === 'standard' ? 25 : Math.max(1, workMins);
    const actualBreak = mode === 'standard' ? 5 : Math.max(1, breakMins);
    startFocusTimer({
      mode,
      workMinutes: actualWork,
      breakMinutes: actualBreak,
      taskId: sel?.id ?? null,
      taskTitle: sel?.title ?? null,
      phase: 'work',
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-6 text-center space-y-5 max-w-xl mx-auto">
        <div className="flex items-center justify-center gap-2">
          <Timer className="w-5 h-5 text-[var(--dl-primary-text)]" />
          <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.focusTitle}</h2>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-xl bg-[var(--dl-surface-muted)] p-1">
          {[
            { id: 'standard', label: lang === 'fa' ? 'استاندارد ۲۵/۵' : 'Standard 25/5' },
            { id: 'custom', label: lang === 'fa' ? 'سفارشی' : 'Custom' },
            { id: 'continuous', label: lang === 'fa' ? 'کرونومتر آزاد' : 'Continuous' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={isRunning || isPaused}
              onClick={() => {
                const nextMode = m.id as ActiveFocusTimer['mode'];
                setMode(nextMode);
                if (nextMode === 'standard') {
                  setWorkMins(25);
                  setBreakMins(5);
                }
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                mode === m.id
                  ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-sm'
                  : 'text-[var(--dl-ink-muted)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === 'custom' && !isRunning && !isPaused && (
          <div className="flex items-center justify-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-[var(--dl-ink-muted)]">
              <span>{lang === 'fa' ? 'کار:' : 'Work:'}</span>
              <input
                type="number"
                min={5}
                max={180}
                value={workMins}
                onChange={(e) => setWorkMins(Math.max(5, Number(e.target.value) || 25))}
                className="w-16 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 font-mono-num text-[var(--dl-ink)]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[var(--dl-ink-muted)]">
              <span>{lang === 'fa' ? 'استراحت:' : 'Break:'}</span>
              <input
                type="number"
                min={1}
                max={60}
                value={breakMins}
                onChange={(e) => setBreakMins(Math.max(1, Number(e.target.value) || 5))}
                className="w-16 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 font-mono-num text-[var(--dl-ink)]"
              />
            </label>
          </div>
        )}

        <div className="mx-auto max-w-xs">
          <label htmlFor="focus-task-select" className="block text-xs text-[var(--dl-ink-muted)] mb-1">
            {t.focusAttachLabel}
          </label>
          <select
            id="focus-task-select"
            value={focusTaskId}
            disabled={isRunning || isPaused}
            onChange={(e) => setFocusTaskId(e.target.value)}
            className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
          >
            <option value="">{t.freeFocusOpt}</option>
            {activeTasks.map((tk) => (
              <option key={tk.id} value={tk.id}>
                {tk.title}
              </option>
            ))}
          </select>
        </div>

        <div className="text-5xl font-bold tracking-tight text-[var(--dl-ink)] font-mono-num py-2">
          {formatMmSs(secondsVal)}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {!isRunning && !isPaused ? (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary)] px-6 py-2.5 text-sm font-medium text-white hover:bg-[var(--dl-primary-hover)] min-h-[44px]"
            >
              <Play className="w-4 h-4" />
              {t.startBtn}
            </button>
          ) : isRunning ? (
            <button
              type="button"
              onClick={pauseFocusTimer}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--dl-primary-hover)] min-h-[44px]"
            >
              <Pause className="w-4 h-4" />
              {t.pauseBtn}
            </button>
          ) : (
            <button
              type="button"
              onClick={resumeFocusTimer}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--dl-primary-hover)] min-h-[44px]"
            >
              <Play className="w-4 h-4" />
              {t.resumeBtn}
            </button>
          )}

          {(isRunning || isPaused) && (
            <>
              <button
                type="button"
                onClick={completeFocusTimer}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-success)] px-4 py-2.5 text-xs font-medium text-white min-h-[44px]"
              >
                <Check className="w-4 h-4" />
                {t.completeSessionBtn}
              </button>
              <button
                type="button"
                onClick={resetFocusTimer}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] px-4 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)] min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" />
                {t.resetBtn}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Session History */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 max-w-xl mx-auto">
        <h3 className="text-sm font-bold text-[var(--dl-ink)] mb-3">
          {getTranslations(lang).insights.focusHistoryTitle}
        </h3>
        {store.focusSessions.filter((f) => !f.deletedAt).length === 0 ? (
          <p className="text-xs text-[var(--dl-ink-muted)] py-3">{t.noItems}</p>
        ) : (
          <div className="divide-y divide-[var(--dl-border-soft)]">
            {store.focusSessions
              .filter((f) => !f.deletedAt)
              .slice(0, 8)
              .map((sess) => (
                <button
                  key={sess.id}
                  type="button"
                  onClick={() => openDetail({ kind: 'focus', id: sess.id })}
                  className="w-full text-start flex items-center justify-between gap-2 py-2.5 px-1 rounded-lg text-xs hover:bg-[var(--dl-surface-subtle)] transition-colors"
                >
                  <div>
                    <div className="font-semibold text-[var(--dl-ink)]">{sess.taskTitle || t.freeFocusOpt}</div>
                    <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                      {formatDateLabel(sess.startedAt.slice(0, 10), store.preferences.primaryCalendar, digits, false, lang)}
                    </div>
                  </div>
                  <span className="font-mono-num font-semibold text-[var(--dl-primary-text)] shrink-0">
                    {formatDigits(sess.durationMinutes, digits)} {t.minutesSuffix}
                  </span>
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const HabitsView: React.FC = () => {
  const {
    store,
    openDetail,
    createHabit,
    updateHabit,
    deleteHabit,
    toggleHabitForDate,
    logHabitNumericValue,
    toggleHabitRestDay,
  } = useDayline();

  const [habitTitle, setHabitTitle] = useState('');
  const [habitType, setHabitType] = useState<Habit['habitType']>('boolean');
  const [targetValue, setTargetValue] = useState('8');
  const [unit, setUnit] = useState('glasses');
  const [restWeekdays, setRestWeekdays] = useState<number[]>([]);

  if (!store) return null;
  const lang = store.preferences.language;
  const t = getTranslations(lang).workspace;
  const digits = store.preferences.digitStyle;
  const today = todayIso();

  const activeHabits = store.habits.filter((h) => !h.deletedAt && !h.archivedAt);

  return (
    <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Flame className="w-5 h-5 text-[var(--dl-success)]" />
        <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.habitsTitle}</h2>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!habitTitle.trim()) return;
          createHabit({
            title: habitTitle.trim(),
            habitType,
            targetValue: habitType === 'numeric' ? Math.max(1, Number(targetValue) || 1) : 1,
            unit: habitType === 'numeric' ? unit.trim() : '',
            restWeekdays,
          });
          setHabitTitle('');
          setRestWeekdays([]);
        }}
        className="space-y-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={habitTitle}
            onChange={(e) => setHabitTitle(e.target.value)}
            placeholder={t.habitPlaceholder}
            className="sm:col-span-5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink)]"
          />
          <select
            value={habitType}
            onChange={(e) => setHabitType(e.target.value as Habit['habitType'])}
            className="sm:col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="boolean">{lang === 'fa' ? 'تیکی (انجام شد)' : 'Boolean (Check)'}</option>
            <option value="numeric">{lang === 'fa' ? 'عددی (مثلاً ۸ لیوان)' : 'Numeric (Target)'}</option>
          </select>
          {habitType === 'numeric' && (
            <>
              <input
                type="number"
                min={1}
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                className="sm:col-span-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-2 text-xs font-mono-num text-[var(--dl-ink)]"
              />
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder={lang === 'fa' ? 'واحد' : 'unit'}
                className="sm:col-span-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-2 text-xs text-[var(--dl-ink)]"
              />
            </>
          )}
          <button
            type="submit"
            className={`${habitType === 'numeric' ? 'sm:col-span-1' : 'sm:col-span-4'} rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)]`}
          >
            {t.addBtn}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--dl-ink-muted)]">
          <span>{lang === 'fa' ? 'روزهای استراحت هفتگی:' : 'Rest weekdays:'}</span>
          {[0, 1, 2, 3, 4, 5, 6].map((wd) => {
            const active = restWeekdays.includes(wd);
            return (
              <button
                key={wd}
                type="button"
                onClick={() =>
                  setRestWeekdays((prev) => (prev.includes(wd) ? prev.filter((x) => x !== wd) : [...prev, wd]))
                }
                className={`rounded-md px-2 py-0.5 font-medium ${
                  active
                    ? 'bg-[var(--dl-primary)] text-white'
                    : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                }`}
              >
                {getWeekdayShortName(wd, lang)}
              </button>
            );
          })}
        </div>
      </form>

      <div className="space-y-2.5">
        {activeHabits.map((h) => {
          const stats = computeHabitStats(h, store.habitLogs, today);
          return (
            <div
              key={h.id}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => openDetail({ kind: 'habit', id: h.id })}
                className="min-w-0 flex-1 text-start hover:text-[var(--dl-primary-text)]"
              >
                <div className="text-sm font-semibold text-[var(--dl-ink)] truncate">{h.title}</div>
                <div className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5 tabular-nums">
                  {lang === 'fa' ? 'رشته فعلی:' : 'Streak:'} {formatDigits(stats.currentStreak, digits)}d
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {lang === 'fa' ? 'بهترین:' : 'Best:'} {formatDigits(stats.bestStreak, digits)}d
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {formatDigits(stats.completionRate30Days, digits)}% (30d)
                </div>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {h.habitType === 'numeric' ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono-num text-[var(--dl-ink)]">
                      {formatDigits(stats.todayValue, digits)} / {formatDigits(h.targetValue ?? 1, digits)} {h.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => logHabitNumericValue(h.id, today, stats.todayValue + 1)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary)] px-2.5 py-1.5 text-xs font-medium text-white"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {formatDigits(1, digits)}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleHabitForDate(h.id, today)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      stats.todayCompleted
                        ? 'bg-[var(--dl-success)] text-white'
                        : 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {stats.todayCompleted
                      ? lang === 'fa'
                        ? 'امروز انجام شد'
                        : 'Done Today'
                      : lang === 'fa'
                        ? 'ثبت امروز'
                        : 'Check Today'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleHabitRestDay(h.id, today)}
                  title={lang === 'fa' ? 'روز استراحت' : 'Rest day'}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    stats.todayIsRest
                      ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                  }`}
                >
                  <Coffee className="w-3.5 h-3.5" />
                  <span>{lang === 'fa' ? 'استراحت' : 'Rest'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateHabit(h.id, { targetPerWeek: h.targetPerWeek === 7 ? 5 : 7 })}
                  className="text-[11px] text-[var(--dl-ink-muted)] hover:underline"
                >
                  {formatDigits(h.targetPerWeek, digits)}x/wk
                </button>

                <button
                  type="button"
                  onClick={() => deleteHabit(h.id)}
                  aria-label={t.deleteAria(h.title)}
                  className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
