import React from 'react';
import { Droplets, Play, Timer } from 'lucide-react';
import { formatDigits, getWeekdayShortName } from '../../core/calendar';
import type {
  AppLanguage,
  DaylineStore,
  ExerciseLog,
  Habit,
  Medication,
  MenstrualCycleLog,
  PlanLevel,
  Priority,
  ReusableList,
} from '../../schema/dayline';
import type { QuickAddEntityType } from '../../state/DaylineContext';
import { DualDatePicker } from '../shared/DualDatePicker';

export interface ModuleCaptureFormsProps {
  entityType: QuickAddEntityType;
  store: DaylineStore;
  lang: AppLanguage;
  today: string;

  // Shared / contextual state
  scheduledDate: string | null;
  setScheduledDate: (d: string | null) => void;
  deadline: string | null;
  setDeadline: (d: string | null) => void;
  startTime: string;
  setStartTime: (t: string) => void;
  endTime: string;
  setEndTime: (t: string) => void;
  priority: Priority;
  setPriority: (p: Priority) => void;
  projectId: string;
  setProjectId: (id: string) => void;

  // Finance
  moneyAmount: string;
  setMoneyAmount: (v: string) => void;
  moneyCategory: string;
  setMoneyCategory: (v: string) => void;
  moneyAccountId: string;
  setMoneyAccountId: (v: string) => void;

  // Water
  waterMl: number;
  setWaterMl: (ml: number) => void;
  todayWaterMl: number;
  onQuickLogWater: (ml: number) => void;

  // Focus
  focusModeAction: 'start_timer' | 'log_session';
  setFocusModeAction: (m: 'start_timer' | 'log_session') => void;
  focusWorkMinutes: number;
  setFocusWorkMinutes: (m: number) => void;
  focusBreakMinutes: number;
  setFocusBreakMinutes: (m: number) => void;
  focusTaskId: string;
  setFocusTaskId: (id: string) => void;

  // Goal / Plan
  planLevel: PlanLevel;
  setPlanLevel: (lvl: PlanLevel) => void;

  // Class
  classDay: number;
  setClassDay: (d: number) => void;
  classLocation: string;
  setClassLocation: (v: string) => void;

  // Medication
  medDosage: string;
  setMedDosage: (v: string) => void;
  medTimes: string;
  setMedTimes: (v: string) => void;
  medFreq: Medication['frequency'];
  setMedFreq: (f: Medication['frequency']) => void;

  // Exercise
  exerciseMinutes: number;
  setExerciseMinutes: (m: number) => void;
  exerciseIntensity: ExerciseLog['intensity'];
  setExerciseIntensity: (i: ExerciseLog['intensity']) => void;

  // Cycle
  cycleEndDate: string | null;
  setCycleEndDate: (d: string | null) => void;
  cycleFlow: MenstrualCycleLog['flowLevel'];
  setCycleFlow: (f: MenstrualCycleLog['flowLevel']) => void;

  // Habit
  habitFreq: Habit['frequency'];
  setHabitFreq: (f: Habit['frequency']) => void;
  habitType: Habit['habitType'];
  setHabitType: (t: Habit['habitType']) => void;
  habitTargetValue: number;
  setHabitTargetValue: (v: number) => void;

  // List
  listKind: ReusableList['kind'];
  setListKind: (k: ReusableList['kind']) => void;
  listItemsText: string;
  setListItemsText: (v: string) => void;
}

const EXPENSE_CATEGORIES = [
  { en: 'Food & Dining', fa: 'غذا و کافه' },
  { en: 'Groceries', fa: 'خرید روزانه' },
  { en: 'Transport', fa: 'حمل‌ونقل' },
  { en: 'Bills & Rent', fa: 'قبض و اجاره' },
  { en: 'Health', fa: 'سلامت' },
  { en: 'Shopping', fa: 'خرید' },
];

const WATER_PRESETS = [150, 250, 350, 500, 750];
const FOCUS_PRESETS = [15, 25, 45, 60, 90];

export const ModuleCaptureForms: React.FC<ModuleCaptureFormsProps> = ({
  entityType,
  store,
  lang,
  today,
  scheduledDate,
  setScheduledDate,
  deadline,
  setDeadline,
  startTime,
  setStartTime,
  endTime,
  setEndTime,
  priority,
  setPriority,
  projectId,
  setProjectId,
  moneyAmount,
  setMoneyAmount,
  moneyCategory,
  setMoneyCategory,
  moneyAccountId,
  setMoneyAccountId,
  waterMl,
  setWaterMl,
  todayWaterMl,
  onQuickLogWater,
  focusModeAction,
  setFocusModeAction,
  focusWorkMinutes,
  setFocusWorkMinutes,
  focusBreakMinutes,
  setFocusBreakMinutes,
  focusTaskId,
  setFocusTaskId,
  planLevel,
  setPlanLevel,
  classDay,
  setClassDay,
  classLocation,
  setClassLocation,
  medDosage,
  setMedDosage,
  medTimes,
  setMedTimes,
  medFreq,
  setMedFreq,
  exerciseMinutes,
  setExerciseMinutes,
  exerciseIntensity,
  setExerciseIntensity,
  cycleEndDate,
  setCycleEndDate,
  cycleFlow,
  setCycleFlow,
  habitFreq,
  setHabitFreq,
  habitType,
  setHabitType,
  habitTargetValue,
  setHabitTargetValue,
  listKind,
  setListKind,
  listItemsText,
  setListItemsText,
}) => {
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;

  if (entityType === 'expense' || entityType === 'income') {
    return (
      <div className="space-y-3" data-testid="quick-finance-form">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa
                ? `مبلغ (${store.moneySettings.currency})`
                : `Amount (${store.moneySettings.currency})`}
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={moneyAmount}
              onChange={(e) => setMoneyAmount(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm tabular-nums text-[var(--dl-ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'دسته‌بندی' : 'Category'}
            </label>
            <input
              type="text"
              value={moneyCategory}
              onChange={(e) => setMoneyCategory(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm text-[var(--dl-ink)]"
            />
          </div>
        </div>

        {entityType === 'expense' && (
          <div className="flex flex-wrap gap-1.5">
            {EXPENSE_CATEGORIES.map((cat) => {
              const val = isFa ? cat.fa : cat.en;
              const active = moneyCategory === val || moneyCategory === cat.en;
              return (
                <button
                  key={cat.en}
                  type="button"
                  onClick={() => setMoneyCategory(val)}
                  className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium ${
                    active
                      ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {val}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <DualDatePicker
            id="quick-money-date"
            label={isFa ? 'تاریخ' : 'Date'}
            value={scheduledDate ?? today}
            onChange={setScheduledDate}
            allowClear={false}
          />
          <div>
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'حساب' : 'Account'}
            </label>
            <select
              value={moneyAccountId}
              onChange={(e) => setMoneyAccountId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
            >
              <option value="">{isFa ? 'پیش‌فرض' : 'Default account'}</option>
              {store.financialAccounts
                .filter((a) => !a.deletedAt)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'پروژه' : 'Project'}
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
            >
              <option value="">{isFa ? 'بدون پروژه' : 'No project'}</option>
              {store.projects
                .filter((p) => !p.deletedAt && !p.archivedAt)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  if (entityType === 'water') {
    const goalMl = store.preferences.healthSettings.hydrationGoalMl ?? 2000;
    const pct = Math.min(100, Math.round((todayWaterMl / Math.max(250, goalMl)) * 100));
    return (
      <div className="space-y-3" data-testid="quick-water-form">
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--dl-ink)] flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-[var(--dl-brand)]" />
              <span>{isFa ? 'ثبت سریع آب روزانه' : 'Quick Hydration Log'}</span>
            </span>
            <span className="tabular-nums text-[var(--dl-ink-muted)]">
              {formatDigits(todayWaterMl, digits)} / {formatDigits(goalMl, digits)} ml ({formatDigits(pct, digits)}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--dl-border-soft)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--dl-brand)] transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {WATER_PRESETS.map((ml) => {
              const active = waterMl === ml;
              return (
                <button
                  key={ml}
                  type="button"
                  onClick={() => setWaterMl(ml)}
                  onDoubleClick={() => onQuickLogWater(ml)}
                  className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold tabular-nums ${
                    active
                      ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)]'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)]'
                  }`}
                >
                  +{formatDigits(ml, digits)} ml
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onQuickLogWater(waterMl)}
              className="min-h-[36px] px-3 rounded-xl bg-[var(--dl-brand)] text-white text-xs font-semibold ms-auto"
            >
              {isFa ? 'ثبت فوری همین الان' : 'Log Now'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'مقدار (میلی‌لیتر)' : 'Amount (ml)'}
            </label>
            <input
              type="number"
              min={50}
              max={5000}
              step={50}
              value={waterMl}
              onChange={(e) => setWaterMl(Math.max(50, Number(e.target.value) || 250))}
              className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm tabular-nums text-[var(--dl-ink)]"
            />
          </div>
          <DualDatePicker
            id="quick-water-date"
            label={isFa ? 'تاریخ' : 'Date'}
            value={scheduledDate ?? today}
            onChange={setScheduledDate}
            allowClear={false}
          />
        </div>
      </div>
    );
  }

  if (entityType === 'focus') {
    const activeTasks = store.tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== 'done');
    return (
      <div className="space-y-3" data-testid="quick-focus-form">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--dl-surface-muted)] p-1">
          <button
            type="button"
            onClick={() => setFocusModeAction('start_timer')}
            className={`min-h-[36px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
              focusModeAction === 'start_timer'
                ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs'
                : 'text-[var(--dl-ink-muted)]'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isFa ? 'شروع تایمر زنده' : 'Start Live Timer'}</span>
          </button>
          <button
            type="button"
            onClick={() => setFocusModeAction('log_session')}
            className={`min-h-[36px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
              focusModeAction === 'log_session'
                ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs'
                : 'text-[var(--dl-ink-muted)]'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            <span>{isFa ? 'ثبت جلسه انجام‌شده' : 'Log Past Session'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FOCUS_PRESETS.map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => setFocusWorkMinutes(mins)}
              className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium tabular-nums ${
                focusWorkMinutes === mins
                  ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                  : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)]'
              }`}
            >
              {formatDigits(mins, digits)} {isFa ? 'دقیقه' : 'min'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'مدت تمرکز (دقیقه)' : 'Duration (min)'}
            </label>
            <input
              type="number"
              min={5}
              max={240}
              value={focusWorkMinutes}
              onChange={(e) => setFocusWorkMinutes(Math.max(5, Number(e.target.value) || 25))}
              className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs tabular-nums text-[var(--dl-ink)]"
            />
          </div>
          {focusModeAction === 'start_timer' && (
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'استراحت (دقیقه)' : 'Break (min)'}
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={focusBreakMinutes}
                onChange={(e) => setFocusBreakMinutes(Math.max(1, Number(e.target.value) || 5))}
                className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs tabular-nums text-[var(--dl-ink)]"
              />
            </div>
          )}
          <div className={focusModeAction === 'start_timer' ? '' : 'sm:col-span-2'}>
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'تسک مرتبط (اختیاری)' : 'Link Task (optional)'}
            </label>
            <select
              value={focusTaskId}
              onChange={(e) => setFocusTaskId(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
            >
              <option value="">{isFa ? 'تمرکز آزاد' : 'Free focus session'}</option>
              {activeTasks.slice(0, 40).map((tk) => (
                <option key={tk.id} value={tk.id}>
                  {tk.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  if (entityType === 'project') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="quick-project-form">
        <DualDatePicker
          id="quick-proj-deadline"
          label={isFa ? 'سررسید (اختیاری)' : 'Deadline (optional)'}
          value={deadline}
          onChange={setDeadline}
        />
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'اولویت' : 'Priority'}
          </label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="none">{isFa ? 'عادی' : 'None'}</option>
            <option value="low">{isFa ? 'کم' : 'Low'}</option>
            <option value="medium">{isFa ? 'متوسط' : 'Moderate'}</option>
            <option value="high">{isFa ? 'بالا' : 'High'}</option>
            <option value="urgent">{isFa ? 'فوری' : 'Urgent'}</option>
          </select>
        </div>
      </div>
    );
  }

  if (entityType === 'goal') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="quick-goal-form">
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'سطح هدف / برنامه' : 'Plan level'}
          </label>
          <select
            value={planLevel}
            onChange={(e) => setPlanLevel(e.target.value as PlanLevel)}
            className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="yearly">{isFa ? 'سالانه' : 'Yearly'}</option>
            <option value="seasonal">{isFa ? 'فصلی' : 'Seasonal'}</option>
            <option value="monthly">{isFa ? 'ماهانه' : 'Monthly'}</option>
            <option value="weekly">{isFa ? 'هفتگی' : 'Weekly'}</option>
          </select>
        </div>
        <DualDatePicker
          id="quick-plan-deadline"
          label={isFa ? 'سررسید (اختیاری)' : 'Deadline (optional)'}
          value={deadline}
          onChange={setDeadline}
        />
      </div>
    );
  }

  if (entityType === 'class') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5" data-testid="quick-class-form">
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'روز هفته' : 'Day'}
          </label>
          <select
            value={classDay}
            onChange={(e) => setClassDay(Number(e.target.value))}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
          >
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <option key={d} value={d}>
                {getWeekdayShortName(d, lang)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'شروع' : 'Start'}
          </label>
          <input
            type="time"
            value={startTime || '09:00'}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs tabular-nums text-[var(--dl-ink)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'پایان' : 'End'}
          </label>
          <input
            type="time"
            value={endTime || '10:30'}
            onChange={(e) => setEndTime(e.target.value)}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs tabular-nums text-[var(--dl-ink)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'مکان / لینک' : 'Room / Link'}
          </label>
          <input
            type="text"
            value={classLocation}
            onChange={(e) => setClassLocation(e.target.value)}
            placeholder={isFa ? 'کلاس ۲۰۱' : 'Room 201'}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
          />
        </div>
      </div>
    );
  }

  if (entityType === 'medication') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" data-testid="quick-med-form">
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'دوز' : 'Dosage'}
          </label>
          <input
            type="text"
            value={medDosage}
            onChange={(e) => setMedDosage(e.target.value)}
            placeholder={isFa ? 'مثلاً ۵۰۰mg' : 'e.g. 500mg'}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'ساعت‌ها' : 'Times'}
          </label>
          <input
            type="text"
            dir="ltr"
            value={medTimes}
            onChange={(e) => setMedTimes(e.target.value)}
            placeholder="08:00, 20:00"
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs tabular-nums text-[var(--dl-ink)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'تناوب' : 'Frequency'}
          </label>
          <select
            value={medFreq}
            onChange={(e) => setMedFreq(e.target.value as Medication['frequency'])}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs text-[var(--dl-ink)]"
          >
            <option value="daily">{isFa ? 'هر روز' : 'Daily'}</option>
            <option value="specific_days">{isFa ? 'روزهای مشخص' : 'Specific days'}</option>
            <option value="interval">{isFa ? 'تناوبی' : 'Interval'}</option>
          </select>
        </div>
      </div>
    );
  }

  if (entityType === 'exercise') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" data-testid="quick-exercise-form">
        <DualDatePicker
          id="quick-ex-date"
          label={isFa ? 'تاریخ' : 'Date'}
          value={scheduledDate ?? today}
          onChange={setScheduledDate}
          allowClear={false}
        />
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'مدت (دقیقه)' : 'Minutes'}
          </label>
          <input
            type="number"
            min={1}
            max={1440}
            value={exerciseMinutes}
            onChange={(e) => setExerciseMinutes(Math.max(1, Number(e.target.value) || 30))}
            className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums text-[var(--dl-ink)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'شدت' : 'Intensity'}
          </label>
          <select
            value={exerciseIntensity}
            onChange={(e) => setExerciseIntensity(e.target.value as ExerciseLog['intensity'])}
            className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="low">{isFa ? 'سبک' : 'Low'}</option>
            <option value="moderate">{isFa ? 'متوسط' : 'Moderate'}</option>
            <option value="vigorous">{isFa ? 'شدید' : 'Vigorous'}</option>
          </select>
        </div>
      </div>
    );
  }

  if (entityType === 'cycle') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" data-testid="quick-cycle-form">
        <DualDatePicker
          id="quick-cy-start"
          label={isFa ? 'شروع' : 'Start'}
          value={scheduledDate ?? today}
          onChange={setScheduledDate}
          allowClear={false}
        />
        <DualDatePicker
          id="quick-cy-end"
          label={isFa ? 'پایان (اختیاری)' : 'End (optional)'}
          value={cycleEndDate}
          onChange={setCycleEndDate}
        />
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'شدت' : 'Flow'}
          </label>
          <select
            value={cycleFlow}
            onChange={(e) => setCycleFlow(e.target.value as MenstrualCycleLog['flowLevel'])}
            className="w-full min-h-[42px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="spotting">{isFa ? 'لکه‌بینی' : 'Spotting'}</option>
            <option value="light">{isFa ? 'سبک' : 'Light'}</option>
            <option value="medium">{isFa ? 'متوسط' : 'Medium'}</option>
            <option value="heavy">{isFa ? 'شدید' : 'Heavy'}</option>
          </select>
        </div>
      </div>
    );
  }

  if (entityType === 'habit') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" data-testid="quick-habit-form">
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'تناوب' : 'Frequency'}
          </label>
          <select
            value={habitFreq}
            onChange={(e) => setHabitFreq(e.target.value as Habit['frequency'])}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="daily">{isFa ? 'هر روز' : 'Daily'}</option>
            <option value="weekdays">{isFa ? 'روزهای کاری' : 'Weekdays'}</option>
            <option value="custom">{isFa ? 'سفارشی' : 'Custom'}</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'نوع ثبت' : 'Habit Type'}
          </label>
          <select
            value={habitType}
            onChange={(e) => setHabitType(e.target.value as Habit['habitType'])}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="boolean">{isFa ? 'تیک روزانه' : 'Check-in'}</option>
            <option value="numeric">{isFa ? 'عددی' : 'Numeric'}</option>
            <option value="duration">{isFa ? 'مدت‌دار (دقیقه)' : 'Duration (min)'}</option>
          </select>
        </div>
        {habitType !== 'boolean' && (
          <div>
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {habitType === 'duration' ? (isFa ? 'هدف (دقیقه)' : 'Target (min)') : isFa ? 'هدف روزانه' : 'Target'}
            </label>
            <input
              type="number"
              min={1}
              value={habitTargetValue}
              onChange={(e) => setHabitTargetValue(Math.max(1, Number(e.target.value) || 1))}
              className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs tabular-nums text-[var(--dl-ink)]"
            />
          </div>
        )}
      </div>
    );
  }

  if (entityType === 'list') {
    return (
      <div className="space-y-3" data-testid="quick-list-form">
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'نوع لیست' : 'List kind'}
          </label>
          <select
            value={listKind}
            onChange={(e) => setListKind(e.target.value as ReusableList['kind'])}
            className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="checklist">{isFa ? 'چک‌لیست' : 'Checklist'}</option>
            <option value="shopping">{isFa ? 'خرید' : 'Shopping'}</option>
            <option value="packing">{isFa ? 'بسته‌بندی' : 'Packing'}</option>
            <option value="templates">{isFa ? 'قالب' : 'Templates'}</option>
            <option value="custom">{isFa ? 'سفارشی' : 'Custom'}</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'آیتم‌های اولیه (هر خط یک مورد - اختیاری)' : 'Initial items (one per line, optional)'}
          </label>
          <textarea
            rows={3}
            value={listItemsText}
            onChange={(e) => setListItemsText(e.target.value)}
            placeholder={isFa ? 'نان\nشیر\nمیوه' : 'Milk\nBread\nEggs'}
            className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
          />
        </div>
      </div>
    );
  }

  return null;
};
