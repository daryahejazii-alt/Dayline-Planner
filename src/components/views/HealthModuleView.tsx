import React, { useMemo, useState } from 'react';
import {
  Activity,
  CalendarHeart,
  Copy,
  Droplets,
  Dumbbell,
  EyeOff,
  FileSpreadsheet,
  HeartPulse,
  Info,
  Pill,
  Plus,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { useDayline, type HealthSubsection } from '../../state/DaylineContext';
import { addDaysIso, formatDateLabel, formatDigits, formatMinutesLabel, todayIso } from '../../core/calendar';
import {
  parseManualHealthImport,
  predictMenstrualCycleWindows,
  projectMedicationDosesForDate,
} from '../../core/planner';
import type { ExerciseLog, MenstrualCycleLog } from '../../schema/dayline';
import { MedicineModuleView } from './PersonalModules';
import { SwipeableActionRow } from '../shared/SwipeableActionRow';

const EXERCISE_PRESETS = [
  { id: 'Walk', en: 'Walk', fa: 'پیاده‌روی' },
  { id: 'Run', en: 'Run', fa: 'دویدن' },
  { id: 'Strength', en: 'Strength', fa: 'قدرتی' },
  { id: 'Yoga', en: 'Yoga', fa: 'یوگا' },
  { id: 'Cycling', en: 'Cycling', fa: 'دوچرخه‌سواری' },
  { id: 'Swim', en: 'Swim', fa: 'شنا' },
];

const SYMPTOMS_LIST = [
  { id: 'cramps', en: 'Cramps', fa: 'درد شکمی' },
  { id: 'fatigue', en: 'Fatigue', fa: 'خستگی' },
  { id: 'headache', en: 'Headache', fa: 'سردرد' },
  { id: 'mood', en: 'Mood shift', fa: 'تغییر خلق' },
  { id: 'bloating', en: 'Bloating', fa: 'نفخ' },
  { id: 'backache', en: 'Backache', fa: 'کمردرد' },
];

interface HealthModuleViewProps {
  embeddedFromSettings?: boolean;
}

export const HealthModuleView: React.FC<HealthModuleViewProps> = ({ embeddedFromSettings = false }) => {
  const {
    store,
    healthSubsection,
    setHealthSubsection,
    openDetail,
    updateHealthSettings,
    createExerciseLog,
    deleteExerciseLog,
    createMenstrualCycle,
    deleteMenstrualCycle,
    importHealthData,
    logWater,
    deleteWaterLog,
  } = useDayline();

  const today = todayIso();

  // Exercise form state
  const [activityType, setActivityType] = useState('Walk');
  const [exDate, setExDate] = useState(today);
  const [exDuration, setExDuration] = useState(30);
  const [exIntensity, setExIntensity] = useState<ExerciseLog['intensity']>('moderate');
  const [exDistance, setExDistance] = useState('');
  const [exCalories, setExCalories] = useState('');
  const [exNotes, setExNotes] = useState('');

  // Cycle form state
  const [cyStart, setCyStart] = useState(today);
  const [cyEnd, setCyEnd] = useState('');
  const [cyFlow, setCyFlow] = useState<MenstrualCycleLog['flowLevel']>('medium');
  const [cySymptoms, setCySymptoms] = useState<string[]>([]);
  const [cyNotes, setCyNotes] = useState('');

  // Import state
  const [rawImportText, setRawImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState('');

  const importPreview = useMemo(() => {
    if (!rawImportText.trim()) return null;
    return parseManualHealthImport(rawImportText);
  }, [rawImportText]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const hs = store.preferences.healthSettings;

  const nowHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const todayDoses = projectMedicationDosesForDate(store.medications, store.medicationLogs, today, today, nowHHMM);
  const takenDoses = todayDoses.filter((d) => d.state === 'taken').length;
  const todayWaterLogs = (store.waterLogs ?? []).filter((w) => !w.deletedAt && w.date === today);
  const todayWaterMl = todayWaterLogs.reduce((sum, w) => sum + w.amountMl, 0);

  const activeExercises = (store.exerciseLogs ?? [])
    .filter((x) => !x.deletedAt)
    .sort((a, b) => b.date.localeCompare(a.date));
  const weekStart = addDaysIso(today, -6);
  const weeklyExerciseMinutes = activeExercises
    .filter((x) => x.date >= weekStart && x.date <= today)
    .reduce((s, x) => s + x.durationMinutes, 0);
  const weeklyExerciseCount = activeExercises.filter((x) => x.date >= weekStart && x.date <= today).length;

  const activeCycles = (store.menstrualCycles ?? [])
    .filter((c) => !c.deletedAt)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const cyclePrediction = predictMenstrualCycleWindows(
    activeCycles,
    hs,
    addDaysIso(today, -60),
    addDaysIso(today, 90),
    today
  );

  const tabs: Array<{ id: HealthSubsection; en: string; fa: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', en: 'Overview', fa: 'نمای کلی', icon: HeartPulse },
    { id: 'medicine', en: 'Medicine', fa: 'داروها', icon: Pill },
    { id: 'cycle', en: 'Menstrual Cycle', fa: 'چرخه قاعدگی', icon: CalendarHeart },
    { id: 'exercise', en: 'Exercise', fa: 'ورزش', icon: Dumbbell },
    { id: 'import', en: 'Import & Apple Health', fa: 'ورود داده و Apple Health', icon: Upload },
  ];

  return (
    <div className="space-y-5" data-testid="health-module-view">
      {/* Header & Subsection Tabs */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{isFa ? 'سلامت و تندرستی یکپارچه' : 'Unified Health Hub'}</span>
            </h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
              {embeddedFromSettings
                ? isFa
                  ? 'مدیریت یادآور دارو، چرخه قاعدگی، فعالیت ورزشی و ورود داده‌های سلامت.'
                  : 'Personal medication reminders, opt-in menstrual cycle tracking, workouts, and data imports.'
                : isFa
                  ? 'ثبت شخصی سلامت بدون تأثیر منفی بر امتیاز بهره‌وری روزانه.'
                  : 'Personal wellness tracking kept independent from productivity scoring.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1">
          {tabs.map((tb) => {
            const Icon = tb.icon;
            const active = healthSubsection === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setHealthSubsection(tb.id)}
                data-testid={`health-tab-${tb.id}`}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs' : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{isFa ? tb.fa : tb.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* OVERVIEW */}
      {healthSubsection === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--dl-ink-muted)]">
                <span>{isFa ? 'دوزهای داروی امروز' : "Today's Medication"}</span>
                <Pill className="w-4 h-4 text-[var(--dl-success)]" />
              </div>
              <div className="text-xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(takenDoses, digits)} / {formatDigits(todayDoses.length, digits)}
              </div>
              <button
                type="button"
                onClick={() => setHealthSubsection('medicine')}
                className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
              >
                {isFa ? 'ثبت دوزها ←' : 'Log doses →'}
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--dl-ink-muted)]">
                <span>{isFa ? 'ورزش ۷ روز اخیر' : 'Exercise (Last 7 Days)'}</span>
                <Dumbbell className="w-4 h-4 text-[var(--dl-primary)]" />
              </div>
              <div className="text-xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatMinutesLabel(weeklyExerciseMinutes, digits, lang)}
                <span className="text-xs font-normal text-[var(--dl-ink-muted)] ms-2">
                  ({formatDigits(weeklyExerciseCount, digits)} {isFa ? 'جلسه' : 'sessions'})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setHealthSubsection('exercise')}
                className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
              >
                {isFa ? 'ثبت تمرین ←' : 'Log workout →'}
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--dl-ink-muted)]">
                <span>{isFa ? 'چرخه قاعدگی' : 'Menstrual Cycle'}</span>
                <CalendarHeart className="w-4 h-4 text-[#C25978]" />
              </div>
              {!hs.cycleTrackingEnabled ? (
                <div className="text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'اختیاری · غیرفعال' : 'Optional · Opt-in disabled'}
                </div>
              ) : hs.hideCycleDetailsPrivacy ? (
                <div className="text-xs font-medium text-[var(--dl-ink)] flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>{isFa ? 'جزئیات در حالت حریم خصوصی مخفی است' : 'Hidden in privacy mode'}</span>
                </div>
              ) : (
                <div className="text-sm font-bold text-[var(--dl-ink)] tabular-nums">
                  {cyclePrediction.currentCycleDay
                    ? `${isFa ? 'روز چرخه:' : 'Cycle Day'} ${formatDigits(cyclePrediction.currentCycleDay, digits)}`
                    : isFa ? 'ثبت جدید اضافه کنید' : 'Log a cycle start'}
                </div>
              )}
              <button
                type="button"
                onClick={() => setHealthSubsection('cycle')}
                className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
              >
                {isFa ? 'مدیریت چرخه ←' : 'Manage cycle →'}
              </button>
            </div>

            {/* Hydration Overview Card */}
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2" data-testid="health-hydration-card">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--dl-ink-muted)]">
                <span>{isFa ? 'نوشیدن آب امروز' : "Today's Hydration"}</span>
                <Droplets className="w-4 h-4 text-[var(--dl-brand)]" />
              </div>
              <div className="text-xl font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(todayWaterMl, digits)} ml
                {hs.hydrationGoalMl ? (
                  <span className="text-xs font-normal text-[var(--dl-ink-muted)] ms-1.5">
                    / {formatDigits(hs.hydrationGoalMl, digits)} ml
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => logWater(250, today)}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] text-[11px] font-semibold"
                >
                  +{formatDigits(250, digits)} ml
                </button>
                <button
                  type="button"
                  onClick={() => logWater(500, today)}
                  className="min-h-[30px] px-2.5 rounded-lg border border-[var(--dl-border)] text-[var(--dl-ink)] text-[11px] font-medium"
                >
                  +{formatDigits(500, digits)} ml
                </button>
              </div>
              {todayWaterLogs.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {todayWaterLogs.slice(0, 3).map((wl) => (
                    <span
                      key={wl.id}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--dl-surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--dl-ink-muted)] tabular-nums"
                    >
                      {formatDigits(wl.amountMl, digits)} ml
                      <button
                        type="button"
                        onClick={() => deleteWaterLog(wl.id)}
                        aria-label={isFa ? 'حذف' : 'Remove water entry'}
                        className="hover:text-[var(--dl-danger)]"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--dl-ink-muted)]">
            <Info className="w-4 h-4 text-[var(--dl-primary)] shrink-0 mt-0.5" />
            <p>
              {isFa
                ? 'تمامی داده‌های سلامت (دارو، ورزش و چرخه) صرفاً برای ثبت شخصی شماست، بر امتیاز بهره‌وری تأثیر منفی ندارد و هرگز توصیه پزشکی ارائه نمی‌دهد.'
                : 'Health records are strictly for personal tracking, never penalize productivity metrics, and do not constitute medical advice.'}
            </p>
          </div>
        </div>
      )}

      {/* MEDICINE */}
      {healthSubsection === 'medicine' && <MedicineModuleView />}

      {/* MENSTRUAL CYCLE */}
      {healthSubsection === 'cycle' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--dl-ink)]">
                  {isFa ? 'پیگیری اختیاری چرخه قاعدگی' : 'Opt-In Menstrual Cycle Tracking'}
                </h3>
                <p className="text-xs text-[var(--dl-ink-muted)]">
                  {isFa
                    ? 'با پیش‌بینی چرخه بعدی، کنترل حریم خصوصی و نمایش ملایم روی تقویم.'
                    : 'Track cycle dates, symptoms, subtle calendar dots, and future predictions with full privacy controls.'}
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={hs.cycleTrackingEnabled}
                  onChange={(e) => updateHealthSettings({ cycleTrackingEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[var(--dl-primary)]"
                />
                <span>{hs.cycleTrackingEnabled ? (isFa ? 'فعال' : 'Enabled') : isFa ? 'غیرفعال' : 'Enable'}</span>
              </label>
            </div>

            {hs.cycleTrackingEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--dl-border-soft)]">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'طول میانگین چرخه (روز)' : 'Avg cycle length (days)'}
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={60}
                    value={hs.averageCycleLengthDays}
                    onChange={(e) =>
                      updateHealthSettings({ averageCycleLengthDays: Math.min(60, Math.max(18, Number(e.target.value) || 28)) })
                    }
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'طول میانگین دوره (روز)' : 'Avg period length (days)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={hs.averagePeriodLengthDays}
                    onChange={(e) =>
                      updateHealthSettings({ averagePeriodLengthDays: Math.min(14, Math.max(1, Number(e.target.value) || 5)) })
                    }
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer pt-4">
                  <input
                    type="checkbox"
                    checked={hs.showCycleOnCalendar}
                    onChange={(e) => updateHealthSettings({ showCycleOnCalendar: e.target.checked })}
                    className="h-4 w-4 accent-[var(--dl-primary)]"
                  />
                  <span>{isFa ? 'نمایش نشانگر روی تقویم' : 'Show on Calendar'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer pt-4">
                  <input
                    type="checkbox"
                    checked={hs.hideCycleDetailsPrivacy}
                    onChange={(e) => updateHealthSettings({ hideCycleDetailsPrivacy: e.target.checked })}
                    className="h-4 w-4 accent-[var(--dl-primary)]"
                  />
                  <span>{isFa ? 'مخفی‌سازی جزئیات (حریم خصوصی)' : 'Hide Details (Privacy)'}</span>
                </label>
              </div>
            )}
          </div>

          {hs.cycleTrackingEnabled && (
            <>
              {cyclePrediction.nextPredictedStart && !hs.hideCycleDetailsPrivacy && (
                <div className="rounded-xl border border-[#DFB6C4] bg-[#FDF5F8] dark:bg-[#2A1921] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#9F3659] dark:text-[#F4A7BE]">
                    {isFa ? 'پیش‌بینی دوره بعدی:' : 'Predicted Next Window:'}{' '}
                    {formatDateLabel(cyclePrediction.nextPredictedStart, calSys, digits, false, lang)} →{' '}
                    {formatDateLabel(cyclePrediction.nextPredictedEnd!, calSys, digits, false, lang)}
                  </span>
                  <span className="text-[var(--dl-ink-muted)] tabular-nums">
                    {isFa ? 'میانگین چرخه:' : 'Avg cycle:'} {formatDigits(cyclePrediction.effectiveCycleLengthDays, digits)}d
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!cyStart) return;
                    createMenstrualCycle({
                      startDate: cyStart,
                      endDate: cyEnd && cyEnd >= cyStart ? cyEnd : null,
                      flowLevel: cyFlow,
                      symptoms: cySymptoms,
                      notes: cyNotes.trim(),
                      source: 'manual',
                    });
                    setCyEnd('');
                    setCySymptoms([]);
                    setCyNotes('');
                  }}
                  className="lg:col-span-5 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3"
                >
                  <h4 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'ثبت دوره جدید' : 'Log Cycle'}</h4>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'شروع' : 'Start date'}</label>
                      <input
                        type="date"
                        value={cyStart}
                        onChange={(e) => setCyStart(e.target.value)}
                        className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'پایان (اختیاری)' : 'End date'}</label>
                      <input
                        type="date"
                        value={cyEnd}
                        onChange={(e) => setCyEnd(e.target.value)}
                        className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'شدت' : 'Flow level'}</label>
                    <select
                      value={cyFlow}
                      onChange={(e) => setCyFlow(e.target.value as MenstrualCycleLog['flowLevel'])}
                      className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                    >
                      <option value="spotting">{isFa ? 'لکه‌بینی' : 'Spotting'}</option>
                      <option value="light">{isFa ? 'سبک' : 'Light'}</option>
                      <option value="medium">{isFa ? 'متوسط' : 'Medium'}</option>
                      <option value="heavy">{isFa ? 'شدید' : 'Heavy'}</option>
                    </select>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--dl-ink-muted)] mb-1.5">{isFa ? 'علائم' : 'Symptoms'}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {SYMPTOMS_LIST.map((sym) => {
                        const active = cySymptoms.includes(sym.id);
                        return (
                          <button
                            key={sym.id}
                            type="button"
                            onClick={() =>
                              setCySymptoms((p) => (active ? p.filter((x) => x !== sym.id) : [...p, sym.id]))
                            }
                            className={`rounded-lg px-2.5 py-1 text-xs border ${
                              active
                                ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] border-[var(--dl-accent)]'
                                : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                            }`}
                          >
                            {isFa ? sym.fa : sym.en}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={cyNotes}
                    onChange={(e) => setCyNotes(e.target.value)}
                    placeholder={isFa ? 'یادداشت (اختیاری)...' : 'Notes (optional)...'}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] min-h-[40px]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isFa ? 'ثبت دوره' : 'Save Cycle Log'}</span>
                  </button>
                </form>

                <div className="lg:col-span-7 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'تاریخچه چرخه‌ها' : 'Cycle History'}</h4>
                  {activeCycles.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
                      {isFa ? 'هنوز موردی ثبت نشده است.' : 'No cycle logs recorded yet.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activeCycles.map((cy) => (
                        <SwipeableActionRow
                          key={cy.id}
                          testId={`cycle-row-${cy.id}`}
                          itemLabel={cy.startDate}
                          onEdit={() => openDetail({ kind: 'cycle', id: cy.id })}
                          onDelete={() => deleteMenstrualCycle(cy.id)}
                          moreActions={[
                            {
                              id: 'duplicate',
                              label: isFa ? 'کپی سابقه' : 'Duplicate',
                              icon: <Copy className="w-3.5 h-3.5" />,
                              onSelect: () =>
                                createMenstrualCycle({
                                  startDate: cy.startDate,
                                  endDate: cy.endDate,
                                  flowLevel: cy.flowLevel,
                                  symptoms: [...cy.symptoms],
                                  notes: cy.notes,
                                  source: 'manual',
                                }),
                            },
                          ]}
                          surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 hover:border-[var(--dl-primary)]"
                        >
                          <button
                            type="button"
                            onClick={() => openDetail({ kind: 'cycle', id: cy.id })}
                            className="w-full text-start flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-xs font-bold text-[var(--dl-ink)] tabular-nums">
                                {formatDateLabel(cy.startDate, calSys, digits, false, lang)}
                                {cy.endDate ? ` → ${formatDateLabel(cy.endDate, calSys, digits, false, lang)}` : ''}
                              </div>
                              {!hs.hideCycleDetailsPrivacy && (
                                <div className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5">
                                  {cy.flowLevel}
                                  {cy.symptoms.length > 0 ? ` · ${cy.symptoms.join(', ')}` : ''}
                                </div>
                              )}
                            </div>
                            <span className="text-[11px] font-semibold text-[var(--dl-primary-text)]">
                              {isFa ? 'ویرایش' : 'Details'}
                            </span>
                          </button>
                        </SwipeableActionRow>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* EXERCISE */}
      {healthSubsection === 'exercise' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!activityType.trim()) return;
              createExerciseLog({
                date: exDate,
                activityType: activityType.trim(),
                durationMinutes: Math.max(1, exDuration),
                intensity: exIntensity,
                distanceKm: exDistance ? Number(exDistance) : null,
                calories: exCalories ? Number(exCalories) : null,
                notes: exNotes.trim(),
                source: 'manual',
              });
              setExDistance('');
              setExCalories('');
              setExNotes('');
            }}
            className="lg:col-span-5 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{isFa ? 'ثبت فعالیت ورزشی' : 'Log Exercise'}</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {EXERCISE_PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => setActivityType(pr.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium border ${
                    activityType === pr.id
                      ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] border-[var(--dl-accent)]'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {isFa ? pr.fa : pr.en}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={activityType}
              onChange={(e) => setActivityType(e.target.value)}
              placeholder={isFa ? 'نوع فعالیت...' : 'Activity type...'}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                value={exDate}
                onChange={(e) => setExDate(e.target.value)}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs tabular-nums"
              />
              <input
                type="number"
                min={1}
                max={1440}
                value={exDuration}
                onChange={(e) => setExDuration(Number(e.target.value) || 30)}
                placeholder={isFa ? 'دقیقه' : 'Min'}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
              />
              <select
                value={exIntensity}
                onChange={(e) => setExIntensity(e.target.value as ExerciseLog['intensity'])}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs"
              >
                <option value="low">{isFa ? 'سبک' : 'Low'}</option>
                <option value="moderate">{isFa ? 'متوسط' : 'Moderate'}</option>
                <option value="vigorous">{isFa ? 'شدید' : 'Vigorous'}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                step="0.1"
                value={exDistance}
                onChange={(e) => setExDistance(e.target.value)}
                placeholder={isFa ? 'مسافت km (اختیاری)' : 'Distance km (opt)'}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
              />
              <input
                type="number"
                min={0}
                value={exCalories}
                onChange={(e) => setExCalories(e.target.value)}
                placeholder={isFa ? 'کالری (اختیاری)' : 'Calories (opt)'}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
              />
            </div>
            <input
              type="text"
              value={exNotes}
              onChange={(e) => setExNotes(e.target.value)}
              placeholder={isFa ? 'یادداشت...' : 'Notes...'}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>{isFa ? 'ثبت تمرین' : 'Save Workout'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--dl-ink)]">{isFa ? 'سوابق ورزشی' : 'Workout History'}</h3>
              <span className="text-xs font-semibold text-[var(--dl-primary-text)] tabular-nums">
                {isFa ? 'این هفته:' : '7d total:'} {formatMinutesLabel(weeklyExerciseMinutes, digits, lang)}
              </span>
            </div>
            {activeExercises.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">
                {isFa ? 'هنوز فعالیتی ثبت نشده است.' : 'No workouts logged yet.'}
              </p>
            ) : (
              <div className="space-y-2">
                {activeExercises.map((ex) => (
                  <SwipeableActionRow
                    key={ex.id}
                    testId={`exercise-row-${ex.id}`}
                    itemLabel={ex.activityType}
                    onEdit={() => openDetail({ kind: 'exercise', id: ex.id })}
                    onDelete={() => deleteExerciseLog(ex.id)}
                    moreActions={[
                      {
                        id: 'duplicate',
                        label: isFa ? 'کپی تمرین' : 'Duplicate',
                        icon: <Copy className="w-3.5 h-3.5" />,
                        onSelect: () =>
                          createExerciseLog({
                            date: ex.date,
                            activityType: ex.activityType,
                            durationMinutes: ex.durationMinutes,
                            intensity: ex.intensity,
                            distanceKm: ex.distanceKm,
                            calories: ex.calories,
                            notes: ex.notes,
                            source: 'manual',
                          }),
                      },
                    ]}
                    surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 hover:border-[var(--dl-primary)]"
                  >
                    <button
                      type="button"
                      onClick={() => openDetail({ kind: 'exercise', id: ex.id })}
                      className="w-full text-start flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-sm font-bold text-[var(--dl-ink)]">{ex.activityType}</div>
                        <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                          {formatDateLabel(ex.date, calSys, digits, false, lang)} · {formatMinutesLabel(ex.durationMinutes, digits, lang)} · {ex.intensity}
                          {ex.distanceKm ? ` · ${formatDigits(ex.distanceKm, digits)} km` : ''}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[var(--dl-primary-text)]">{isFa ? 'جزئیات' : 'Details'}</span>
                    </button>
                  </SwipeableActionRow>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* IMPORT & APPLE HEALTH */}
      {healthSubsection === 'import' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[var(--dl-primary)]" />
                  <span>{isFa ? 'ورود دستی داده‌های سلامت (CSV / JSON)' : 'Manual Health Import (CSV / JSON)'}</span>
                </h3>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
                  {isFa
                    ? 'فایل CSV یا JSON تمرین‌ها و چرخه‌ها را بارگذاری یا جای‌گذاری کنید و پیش از ثبت پیش‌نمایش بگیرید.'
                    : 'Upload or paste CSV/JSON workouts or cycle logs with full row validation before importing.'}
                </p>
              </div>
              <label className="cursor-pointer rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--dl-primary)]">
                {isFa ? 'انتخاب فایل' : 'Choose File'}
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setRawImportText(String(reader.result || ''));
                    reader.readAsText(file);
                  }}
                />
              </label>
            </div>

            <textarea
              rows={5}
              dir="ltr"
              value={rawImportText}
              onChange={(e) => {
                setRawImportText(e.target.value);
                setImportFeedback('');
              }}
              placeholder={'date,activity,durationMinutes,intensity,distanceKm,calories\n2026-11-28,Run,35,vigorous,5.2,320'}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-mono"
            />

            {importPreview && (
              <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 text-xs space-y-2">
                {importPreview.format === 'invalid' ? (
                  <p className="text-[var(--dl-danger)] font-medium">{importPreview.error}</p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-4 tabular-nums">
                      <span>
                        {isFa ? 'تمرین‌های معتبر:' : 'Valid workouts:'}{' '}
                        <strong>{formatDigits(importPreview.exercises.length, digits)}</strong>
                      </span>
                      <span>
                        {isFa ? 'سوابق چرخه:' : 'Cycle records:'}{' '}
                        <strong>{formatDigits(importPreview.cycles.length, digits)}</strong>
                      </span>
                      <span>
                        {isFa ? 'ردیف‌های نامعتبر:' : 'Skipped:'}{' '}
                        <strong>{formatDigits(importPreview.skipped, digits)}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={importPreview.exercises.length + importPreview.cycles.length === 0}
                      onClick={() => {
                        importHealthData(importPreview.exercises, importPreview.cycles);
                        setImportFeedback(
                          isFa
                            ? `${importPreview.exercises.length + importPreview.cycles.length} مورد با موفقیت وارد شد.`
                            : `Imported ${importPreview.exercises.length + importPreview.cycles.length} health records.`
                        );
                        setRawImportText('');
                      }}
                      className="rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] px-4 py-2 text-xs font-semibold disabled:opacity-40"
                    >
                      {isFa ? 'تأیید و ورود داده‌ها' : 'Confirm Import'}
                    </button>
                  </>
                )}
              </div>
            )}

            {importFeedback && (
              <p className="text-xs font-semibold text-[var(--dl-success)]">{importFeedback}</p>
            )}
          </div>

          {/* Native Apple HealthKit Architecture & Capability Note */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{isFa ? 'همگام‌سازی Apple HealthKit' : 'Apple HealthKit Readiness'}</span>
            </h3>
            <p className="text-xs text-[var(--dl-ink-muted)] leading-relaxed">
              {isFa
                ? 'مرورگر وب و PWA به دلیل محدودیت امنیتی iOS دسترسی مستقیم به HealthKit ندارد. داده‌های سلامت شما در همین ساختار استاندارد ذخیره و روی Cloudflare همگام‌سازی می‌شوند تا با نصب پل بومی iOS (Capacitor / Swift HealthKit) بدون تغییر مدل داده همگام شوند.'
                : 'Standard web browsers and PWAs cannot directly query iOS HealthKit due to Apple platform sandboxing. Dayline stores workouts and cycle logs in an Apple HealthKit-compatible schema synced via Cloudflare D1, ready for a native Swift/Capacitor HealthKit bridge—or instant CSV/JSON import right now.'}
            </p>
            <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 text-[11px] text-[var(--dl-ink-muted)] space-y-1">
              <div className="font-semibold text-[var(--dl-ink)]">
                {isFa ? 'وضعیت فعلی در این مرورگر:' : 'Current Browser Environment:'}
              </div>
              <div>
                {isFa
                  ? 'ورود دستی CSV/JSON فعال · پل مستقیم iOS HealthKit نیازمند کانتینر بومی iOS است.'
                  : 'Manual CSV/JSON import active · Direct HealthKit read requires native iOS shell.'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
