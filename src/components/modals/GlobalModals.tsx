import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Mic,
  MoreHorizontal,
  Sparkles,
  Search,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import { useDayline, type QuickAddEntityType } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { parseQuickCapture } from '../../core/nlp';
import { getTranslations } from '../../i18n/translations';
import type {
  AIDraft,
  ExerciseLog,
  Habit,
  Medication,
  MenstrualCycleLog,
  PlanLevel,
  Priority,
  ReusableList,
  Task,
  TaskBucket,
} from '../../schema/dayline';
import { DualDatePicker } from '../shared/DualDatePicker';
import { TaskRow } from '../shared/TaskRow';
import { UniversalDetailSheet } from './UniversalDetailSheet';

export { UniversalDetailSheet, UniversalDetailSheet as TaskDetailDrawer };

const QUICK_ADD_DRAFT_KEY = 'dayline_quick_add_draft_v2';

const PRIMARY_TYPES: Array<{ id: QuickAddEntityType; en: string; fa: string }> = [
  { id: 'task', en: 'Task', fa: 'تسک' },
  { id: 'appointment', en: 'Event', fa: 'رویداد' },
  { id: 'project', en: 'Project', fa: 'پروژه' },
  { id: 'note', en: 'Note', fa: 'یادداشت' },
];

const MORE_TYPES: Array<{ id: QuickAddEntityType; en: string; fa: string }> = [
  { id: 'habit', en: 'Habit', fa: 'عادت' },
  { id: 'goal', en: 'Goal / Plan', fa: 'هدف / برنامه' },
  { id: 'expense', en: 'Expense', fa: 'هزینه' },
  { id: 'income', en: 'Income', fa: 'درآمد' },
  { id: 'class', en: 'Class', fa: 'کلاس' },
  { id: 'medication', en: 'Medication', fa: 'دارو' },
  { id: 'exercise', en: 'Exercise', fa: 'ورزش' },
  { id: 'cycle', en: 'Cycle Log', fa: 'چرخه قاعدگی' },
  { id: 'list', en: 'List', fa: 'لیست' },
];

export const QuickAddModal: React.FC = () => {
  const {
    store,
    quickAddOpen,
    setQuickAddOpen,
    quickAddDefaults,
    createTask,
    createRecurrenceSeries,
    addMoneyEntry,
    createProject,
    createPlan,
    createClass,
    createMedication,
    createExerciseLog,
    createMenstrualCycle,
    createHabit,
    createReusableList,
  } = useDayline();

  const [entityType, setEntityType] = useState<QuickAddEntityType>('task');
  const [moreOpen, setMoreOpen] = useState(false);
  const [quickCaptureText, setQuickCaptureText] = useState('');

  // Shared primary title / name
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  // Task / Event fields
  const [bucket, setBucket] = useState<TaskBucket>('active');
  const [scheduledDate, setScheduledDate] = useState<string | null>(todayIso());
  const [deadline, setDeadline] = useState<string | null>(null);
  const [isHardDeadline, setIsHardDeadline] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [priority, setPriority] = useState<Priority>('medium');
  const [projectId, setProjectId] = useState<string>('');
  const [planId, setPlanId] = useState<string | null>(null);
  const [isMainThree, setIsMainThree] = useState(false);
  const [repeatType, setRepeatType] = useState<'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly'>('none');
  const [repeatWeeks, setRepeatWeeks] = useState(4);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Finance fields
  const [moneyAmount, setMoneyAmount] = useState('');
  const [moneyCategory, setMoneyCategory] = useState('General');
  const [moneyAccountId, setMoneyAccountId] = useState('');

  // Goal / Plan fields
  const [planLevel, setPlanLevel] = useState<PlanLevel>('monthly');

  // Class fields
  const [classDay, setClassDay] = useState(1);
  const [classLocation, setClassLocation] = useState('');

  // Medication fields
  const [medDosage, setMedDosage] = useState('');
  const [medTimes, setMedTimes] = useState('08:00');
  const [medFreq, setMedFreq] = useState<Medication['frequency']>('daily');

  // Exercise fields
  const [exerciseMinutes, setExerciseMinutes] = useState(30);
  const [exerciseIntensity, setExerciseIntensity] = useState<ExerciseLog['intensity']>('moderate');

  // Cycle fields
  const [cycleEndDate, setCycleEndDate] = useState<string | null>(null);
  const [cycleFlow, setCycleFlow] = useState<MenstrualCycleLog['flowLevel']>('medium');

  // Habit fields
  const [habitFreq, setHabitFreq] = useState<'daily' | 'weekdays' | 'custom'>('daily');
  const [habitType, setHabitType] = useState<Habit['habitType']>('boolean');
  const [habitTargetValue, setHabitTargetValue] = useState(20);

  // List fields
  const [listKind, setListKind] = useState<ReusableList['kind']>('checklist');

  // Note text
  const [noteBody, setNoteBody] = useState('');

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!quickAddOpen) return;
    const hasDefaults = Boolean(
      quickAddDefaults?.defaultType ||
        quickAddDefaults?.kind ||
        quickAddDefaults?.startTime ||
        quickAddDefaults?.planId ||
        quickAddDefaults?.projectId ||
        quickAddDefaults?.bucket
    );
    let restoredDraft: {
      entityType?: QuickAddEntityType;
      title?: string;
      quickCaptureText?: string;
      noteBody?: string;
      moneyAmount?: string;
    } | null = null;
    if (!hasDefaults && typeof window !== 'undefined') {
      try {
        const raw = window.sessionStorage.getItem(QUICK_ADD_DRAFT_KEY);
        if (raw) restoredDraft = JSON.parse(raw);
      } catch {
        // ignore
      }
    }

    const defaultEntity: QuickAddEntityType =
      quickAddDefaults?.defaultType ??
      (quickAddDefaults?.kind === 'appointment'
        ? 'appointment'
        : quickAddDefaults?.kind === 'note'
          ? 'note'
          : restoredDraft?.entityType ?? 'task');
    setEntityType(defaultEntity);
    setMoreOpen(false);
    setScheduledDate(
      quickAddDefaults && quickAddDefaults.scheduledDate !== undefined
        ? quickAddDefaults.scheduledDate
        : todayIso()
    );
    setBucket(quickAddDefaults?.bucket ?? (defaultEntity === 'note' ? 'inbox' : 'active'));
    setProjectId(quickAddDefaults?.projectId ?? '');
    const nextStart = quickAddDefaults?.startTime ?? '';
    const nextEnd = quickAddDefaults?.endTime ?? '';
    setStartTime(nextStart);
    setEndTime(nextEnd);
    setShowAdvanced(Boolean(nextStart || nextEnd || quickAddDefaults?.projectId || quickAddDefaults?.planId));
    if (typeof quickAddDefaults?.estimatedMinutes === 'number' && quickAddDefaults.estimatedMinutes >= 5) {
      setEstimatedMinutes(quickAddDefaults.estimatedMinutes);
    } else if (nextStart && nextEnd) {
      const [sh, sm] = nextStart.split(':').map(Number);
      const [eh, em] = nextEnd.split(':').map(Number);
      const diff = eh * 60 + em - (sh * 60 + sm);
      setEstimatedMinutes(diff >= 5 ? diff : 30);
    } else {
      setEstimatedMinutes(30);
    }
    setPlanId(quickAddDefaults?.planId ?? null);
    setTitle(restoredDraft?.title ?? '');
    setQuickCaptureText(restoredDraft?.quickCaptureText ?? '');
    setNoteBody(restoredDraft?.noteBody ?? '');
    setMoneyAmount(restoredDraft?.moneyAmount ?? '');
    setError('');
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [quickAddOpen, quickAddDefaults]);

  useEffect(() => {
    if (!quickAddOpen || typeof window === 'undefined') return;
    if (!title && !quickCaptureText && !noteBody && !moneyAmount) {
      window.sessionStorage.removeItem(QUICK_ADD_DRAFT_KEY);
      return;
    }
    try {
      window.sessionStorage.setItem(
        QUICK_ADD_DRAFT_KEY,
        JSON.stringify({ entityType, title, quickCaptureText, noteBody, moneyAmount })
      );
    } catch {
      // ignore
    }
  }, [quickAddOpen, entityType, title, quickCaptureText, noteBody, moneyAmount]);

  const lang = store?.preferences.language ?? 'en';
  const today = todayIso();

  const parsedCapture = useMemo(() => {
    if (!quickAddOpen || !store || !quickCaptureText.trim()) return null;
    return parseQuickCapture(quickCaptureText, today, lang);
  }, [quickAddOpen, store, quickCaptureText, today, lang]);

  if (!quickAddOpen || !store) return null;
  const isFa = lang === 'fa';
  const t = getTranslations(lang).modals;
  const linkedPlan = planId ? store.plans.find((p) => p.id === planId && !p.deletedAt) : null;

  const isMoreSelected = MORE_TYPES.some((m) => m.id === entityType);
  const selectedMoreLabel = MORE_TYPES.find((m) => m.id === entityType);

  const applyQuickCaptureFields = () => {
    if (!parsedCapture) return;
    setTitle(parsedCapture.title);
    if (parsedCapture.kind === 'note') {
      setEntityType('note');
      setBucket('inbox');
    } else if (parsedCapture.kind === 'appointment') {
      setEntityType('appointment');
    } else if (entityType !== 'task' && entityType !== 'appointment' && entityType !== 'note') {
      setEntityType('task');
    }
    if (parsedCapture.scheduledDate) {
      setScheduledDate(parsedCapture.scheduledDate);
      setBucket('active');
    }
    if (parsedCapture.startTime) {
      setStartTime(parsedCapture.startTime);
    }
    if (parsedCapture.endTime) {
      setEndTime(parsedCapture.endTime);
    }
    if (parsedCapture.estimatedMinutes) {
      setEstimatedMinutes(parsedCapture.estimatedMinutes);
    }
    if (parsedCapture.priority) {
      setPriority(parsedCapture.priority);
    }
    setQuickCaptureText('');
    setError('');
  };

  const resetDraft = () => {
    setTitle('');
    setQuickCaptureText('');
    setNoteBody('');
    setMoneyAmount('');
    setStartTime('');
    setEndTime('');
    setEstimatedMinutes(30);
    setPriority('medium');
    setRepeatType('none');
    setIsMainThree(false);
    setIsHardDeadline(false);
    setError('');
    if (typeof window !== 'undefined') window.sessionStorage.removeItem(QUICK_ADD_DRAFT_KEY);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const dateVal = scheduledDate ?? today;

    let finalTitle = title.trim();
    let finalType = entityType;
    let finalDate = scheduledDate;
    let finalBucket = bucket;
    let finalStart = startTime;
    let finalEnd = endTime;
    let finalEst = estimatedMinutes;
    let finalPrio = priority;

    if (!finalTitle && parsedCapture) {
      finalTitle = parsedCapture.title;
      if (parsedCapture.kind === 'note') {
        finalType = 'note';
        finalBucket = 'inbox';
      } else if (parsedCapture.kind === 'appointment') {
        finalType = 'appointment';
      }
      if (parsedCapture.scheduledDate) {
        finalDate = parsedCapture.scheduledDate;
        finalBucket = 'active';
      }
      if (parsedCapture.startTime) finalStart = parsedCapture.startTime;
      if (parsedCapture.endTime) finalEnd = parsedCapture.endTime;
      if (parsedCapture.estimatedMinutes) finalEst = parsedCapture.estimatedMinutes;
      if (parsedCapture.priority) finalPrio = parsedCapture.priority;
    }

    if (finalType !== 'cycle' && !finalTitle) {
      setError(t.titleRequiredError);
      return;
    }

    if (finalType === 'task' || finalType === 'appointment' || finalType === 'note') {
      const kindVal = finalType === 'appointment' ? 'appointment' : finalType === 'note' ? 'note' : 'task';
      if (kindVal !== 'note' && repeatType !== 'none' && finalDate) {
        createRecurrenceSeries({
          title: finalTitle,
          type: repeatType,
          interval: 1,
          daysOfWeek: [],
          calendarSystem: store.preferences.primaryCalendar,
          startDate: finalDate,
          endCondition: 'after_weeks',
          afterWeeks: repeatWeeks,
          startTime: finalStart || null,
          endTime: finalEnd || null,
          estimatedMinutes: finalEst,
          priority: finalPrio,
          isImportant: finalPrio === 'high' || finalPrio === 'urgent',
          isUrgent: finalPrio === 'urgent',
          projectId: projectId || null,
          kind: kindVal,
          tagIds: [],
          reminderTime: null,
        });
      } else {
        createTask({
          title: finalTitle,
          notes: finalType === 'note' ? noteBody.trim() : '',
          scheduledDate: finalBucket === 'active' ? finalDate : null,
          deadline,
          isHardDeadline,
          planId: planId || null,
          startTime: finalStart || null,
          endTime: finalEnd || null,
          estimatedMinutes: finalType === 'note' ? 0 : finalEst,
          priority: finalType === 'note' ? 'none' : finalPrio,
          isImportant: finalPrio === 'high' || finalPrio === 'urgent',
          isUrgent: finalPrio === 'urgent',
          isMainThree: finalType === 'note' ? false : isMainThree,
          projectId: projectId || null,
          kind: kindVal,
          bucket: finalBucket,
          protected: kindVal === 'appointment' || isHardDeadline,
        });
      }
    } else if (finalType === 'expense' || finalType === 'income') {
      const amt = Math.max(0, Number(moneyAmount) || 0);
      addMoneyEntry({
        kind: finalType === 'income' ? 'income' : 'variable',
        title: finalTitle,
        amount: amt,
        currency: store.moneySettings.currency,
        category: moneyCategory.trim() || (entityType === 'income' ? 'Income' : 'General'),
        date: dateVal,
        dueDate: null,
        confirmed: true,
        accountId: moneyAccountId || null,
        toAccountId: null,
        projectId: projectId || null,
        tagIds: [],
        receiptDataUrl: null,
        receiptName: null,
        recurringMonthly: false,
      });
    } else if (finalType === 'project') {
      createProject({
        title: finalTitle,
        priority: finalPrio,
        startDate: dateVal,
        deadline,
      });
    } else if (finalType === 'goal') {
      createPlan({
        level: planLevel,
        parentId: planId || null,
        title: finalTitle,
        description: '',
        goalIds: [],
        startDate: dateVal,
        endDate: deadline && deadline >= dateVal ? deadline : dateVal,
        deadline,
        calendarSystem: store.preferences.primaryCalendar,
      });
    } else if (finalType === 'class') {
      createClass({
        title: finalTitle,
        instructor: '',
        color: '#193B60',
        startDate: dateVal,
        endDate: `${dateVal.slice(0, 4)}-12-31`,
        sessions: [
          {
            id: `slot-${Date.now()}`,
            dayOfWeek: classDay,
            startTime: startTime || '09:00',
            endTime: endTime || '10:30',
            location: classLocation.trim(),
          },
        ],
        tagIds: [],
        notes: '',
        protected: true,
      });
    } else if (finalType === 'medication') {
      const parsedTimes = medTimes
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{2}:\d{2}$/.test(s));
      createMedication({
        name: finalTitle,
        dosage: medDosage.trim(),
        scheduleTimes: parsedTimes.length > 0 ? parsedTimes : ['08:00'],
        frequency: medFreq,
        daysOfWeek: [],
        intervalDays: 1,
        startDate: dateVal,
        notes: '',
        active: true,
        protected: true,
        color: '#2D7A67',
        tagIds: [],
      });
    } else if (finalType === 'exercise') {
      createExerciseLog({
        date: dateVal,
        activityType: finalTitle,
        durationMinutes: Math.max(1, exerciseMinutes),
        intensity: exerciseIntensity,
        distanceKm: null,
        calories: null,
        notes: '',
        source: 'manual',
      });
    } else if (finalType === 'cycle') {
      createMenstrualCycle({
        startDate: dateVal,
        endDate: cycleEndDate && cycleEndDate >= dateVal ? cycleEndDate : null,
        flowLevel: cycleFlow,
        symptoms: [],
        notes: finalTitle,
        source: 'manual',
      });
    } else if (finalType === 'habit') {
      createHabit({
        title: finalTitle,
        frequency: habitFreq,
        habitType,
        targetValue: habitType === 'duration' ? Math.max(5, habitTargetValue) : habitType === 'numeric' ? Math.max(1, habitTargetValue) : 1,
        unit: habitType === 'duration' ? (isFa ? 'دقیقه' : 'min') : '',
      });
    } else if (finalType === 'list') {
      createReusableList({
        title: finalTitle,
        kind: listKind,
        icon: 'list',
        color: '#193B60',
        items: [],
        tagIds: [],
      });
    }

    resetDraft();
    setPlanId(null);
    setQuickAddOpen(false);
  };

  const titlePlaceholder =
    entityType === 'note'
      ? isFa ? 'عنوان یادداشت کوتاه...' : 'Note headline...'
      : entityType === 'expense'
        ? isFa ? 'عنوان هزینه (مثلاً خرید کتاب)...' : 'Expense title (e.g. Groceries)...'
        : entityType === 'income'
          ? isFa ? 'عنوان درآمد (مثلاً حقوق)...' : 'Income source...'
          : entityType === 'project'
            ? isFa ? 'عنوان پروژه جدید...' : 'Project title...'
            : entityType === 'goal'
              ? isFa ? 'عنوان هدف یا برنامه...' : 'Goal or plan title...'
              : entityType === 'class'
                ? isFa ? 'نام کلاس یا درس...' : 'Course or class name...'
                : entityType === 'medication'
                  ? isFa ? 'نام دارو یا مکمل...' : 'Medication or supplement name...'
                  : entityType === 'exercise'
                    ? isFa ? 'نوع ورزش (مثلاً دویدن، پیاده‌روی)...' : 'Workout type (e.g. Running, Yoga)...'
                    : entityType === 'cycle'
                      ? isFa ? 'یادداشت کوتاه (اختیاری)...' : 'Optional cycle note...'
                      : entityType === 'habit'
                        ? isFa ? 'نام عادت...' : 'Habit title...'
                        : entityType === 'list'
                          ? isFa ? 'عنوان لیست...' : 'List title...'
                          : t.taskTitlePlaceholder;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.quickAddAria}
      data-testid="universal-quick-add"
      onClick={(e) => {
        if (e.target === e.currentTarget) setQuickAddOpen(false);
      }}
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
          <h2 className="text-base font-bold text-[var(--dl-ink)]">
            {isFa ? 'افزودن سریع' : 'Universal Quick Add'}
          </h2>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            aria-label={t.closeQuickAddAria}
            className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Horizontal selector bar */}
        <div className="mt-3 relative">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1">
            {PRIMARY_TYPES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setEntityType(item.id);
                  setMoreOpen(false);
                  window.setTimeout(() => inputRef.current?.focus(), 10);
                }}
                className={`flex-1 min-w-[60px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  entityType === item.id
                    ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs'
                    : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                }`}
              >
                {isFa ? item.fa : item.en}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                isMoreSelected || moreOpen
                  ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                  : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              <span>{isMoreSelected ? (isFa ? selectedMoreLabel?.fa : selectedMoreLabel?.en) : isFa ? 'بیشتر' : 'More'}</span>
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          {moreOpen && (
            <div className="mt-1.5 flex flex-wrap gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-2 shadow-md">
              {MORE_TYPES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setEntityType(item.id);
                    setMoreOpen(false);
                    window.setTimeout(() => inputRef.current?.focus(), 10);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border ${
                    entityType === item.id
                      ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                      : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                  }`}
                >
                  {isFa ? item.fa : item.en}
                </button>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Quick Capture (natural language input with live preview) */}
          {(entityType === 'task' || entityType === 'appointment' || entityType === 'note') && (
            <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-primary-soft)]/35 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="quick-capture-nlp" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--dl-primary-text)]">
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{t.quickCaptureLabel}</span>
                </label>
                {parsedCapture && (
                  <button
                    type="button"
                    onClick={applyQuickCaptureFields}
                    className="rounded-lg bg-[var(--dl-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dl-accent-ink)]"
                  >
                    {t.quickCaptureApply}
                  </button>
                )}
              </div>
              <input
                id="quick-capture-nlp"
                data-testid="quick-capture-input"
                type="text"
                dir="auto"
                value={quickCaptureText}
                onChange={(e) => setQuickCaptureText(e.target.value)}
                placeholder={t.quickCapturePlaceholder}
                className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs text-[var(--dl-ink)] focus:border-[var(--dl-primary)] focus:outline-none"
              />
              {parsedCapture && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                  <span className="font-semibold text-[var(--dl-ink)]">{t.quickCapturePreview}</span>
                  <span>{parsedCapture.title}</span>
                  {parsedCapture.scheduledDate && <span>· {parsedCapture.scheduledDate}</span>}
                  {parsedCapture.startTime && <span>· {parsedCapture.startTime}</span>}
                  {parsedCapture.estimatedMinutes && <span>· {parsedCapture.estimatedMinutes}m</span>}
                  {parsedCapture.priority && <span>· !{parsedCapture.priority}</span>}
                  {parsedCapture.kind !== 'task' && <span>· {parsedCapture.kind}</span>}
                </div>
              )}
            </div>
          )}

          {linkedPlan && (entityType === 'task' || entityType === 'appointment' || entityType === 'goal') && (
            <div className="flex items-center justify-between rounded-lg border border-[var(--dl-border)] bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs text-[var(--dl-primary-soft-ink)]">
              <span className="truncate font-medium">↳ {linkedPlan.title}</span>
              <button type="button" onClick={() => setPlanId(null)} aria-label="Unlink plan" className="ms-2 font-bold hover:opacity-75">
                ×
              </button>
            </div>
          )}

          <div>
            <label htmlFor="quick-title" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">
              {entityType === 'cycle'
                ? isFa ? 'یادداشت چرخه (اختیاری)' : 'Cycle Note (optional)'
                : isFa ? 'عنوان / نام' : 'Title / Name'}
            </label>
            <input
              ref={inputRef}
              id="quick-title"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder={titlePlaceholder}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--dl-ink)] focus:border-[var(--dl-primary)] focus:outline-none"
            />
            {error && <p className="mt-1 text-xs text-[var(--dl-danger)]">{error}</p>}
          </div>

          {entityType === 'note' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {t.notes}
                </label>
                <textarea
                  rows={3}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder={t.notesPlaceholder}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DualDatePicker id="quick-note-date" label={t.scheduledDate} value={scheduledDate} onChange={setScheduledDate} />
                <div>
                  <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.project}</label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[42px]"
                  >
                    <option value="">{t.noProject}</option>
                    {store.projects.filter((p) => !p.deletedAt).map((p) => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Dynamic body by entity type */}
          {(entityType === 'task' || entityType === 'appointment') && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DualDatePicker
                  id="quick-scheduled"
                  label={t.scheduledDate}
                  value={scheduledDate}
                  onChange={setScheduledDate}
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="quick-start-inline" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">
                      {t.start}
                    </label>
                    <input
                      id="quick-start-inline"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs tabular-nums min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="quick-est-inline" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">
                      {t.durationMin}
                    </label>
                    <input
                      id="quick-est-inline"
                      type="number"
                      min={5}
                      max={480}
                      step={5}
                      value={estimatedMinutes}
                      onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 30)}
                      className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs tabular-nums min-h-[42px]"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
              >
                {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{showAdvanced ? t.hideMoreOptions : t.showMoreOptions}</span>
              </button>

              {showAdvanced && (
                <div className="space-y-3 pt-2 border-t border-[var(--dl-border-soft)]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="quick-bucket" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                        {t.bucketLabel}
                      </label>
                      <select
                        id="quick-bucket"
                        value={bucket}
                        onChange={(e) => setBucket(e.target.value as TaskBucket)}
                        className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[40px]"
                      >
                        <option value="active">{t.bucketActive}</option>
                        <option value="inbox">{t.bucketInbox}</option>
                        <option value="someday">{t.bucketSomeday}</option>
                        <option value="waiting">{t.bucketWaiting}</option>
                      </select>
                    </div>
                    <DualDatePicker id="quick-deadline" label={t.deadlineOptional} value={deadline} onChange={setDeadline} />
                  </div>
                  {deadline && (
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isHardDeadline}
                        onChange={(e) => setIsHardDeadline(e.target.checked)}
                        className="h-4 w-4 accent-[var(--dl-primary)]"
                      />
                      <span>{t.hardDeadlineLabel}</span>
                    </label>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as Priority)}
                      aria-label={t.priority}
                      className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[40px]"
                    >
                      <option value="none">{t.prioNone}</option>
                      <option value="low">{t.prioLow}</option>
                      <option value="medium">{t.prioMedium}</option>
                      <option value="high">{t.prioHigh}</option>
                      <option value="urgent">{t.prioUrgent}</option>
                    </select>
                    <select
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      aria-label={t.project}
                      className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[40px]"
                    >
                      <option value="">{t.noProject}</option>
                      {store.projects.filter((p) => !p.deletedAt).map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3">
                    <select
                      value={repeatType}
                      onChange={(e) => setRepeatType(e.target.value as typeof repeatType)}
                      aria-label={t.recurrenceLabel}
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1.5 text-xs"
                    >
                      <option value="none">{t.repeatNone}</option>
                      <option value="daily">{t.repeatDaily}</option>
                      <option value="weekdays">{t.repeatWeekdays}</option>
                      <option value="weekly">{t.repeatWeekly}</option>
                      <option value="monthly">{t.repeatMonthly}</option>
                    </select>
                    {repeatType !== 'none' ? (
                      <input
                        type="number"
                        min={1}
                        max={520}
                        value={repeatWeeks}
                        onChange={(e) => setRepeatWeeks(Number(e.target.value) || 4)}
                        className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1.5 text-xs tabular-nums"
                      />
                    ) : (
                      <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isMainThree}
                          onChange={(e) => setIsMainThree(e.target.checked)}
                          className="h-4 w-4 accent-[var(--dl-primary)]"
                        />
                        <span>{t.addToMainThree}</span>
                      </label>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {(entityType === 'expense' || entityType === 'income') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? `مبلغ (${store.moneySettings.currency})` : `Amount (${store.moneySettings.currency})`}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={moneyAmount}
                  onChange={(e) => setMoneyAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm tabular-nums"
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
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm"
                />
              </div>
              <DualDatePicker id="quick-money-date" label={isFa ? 'تاریخ' : 'Date'} value={scheduledDate} onChange={setScheduledDate} />
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'حساب' : 'Account'}
                </label>
                <select
                  value={moneyAccountId}
                  onChange={(e) => setMoneyAccountId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[42px]"
                >
                  <option value="">{isFa ? 'پیش‌فرض' : 'Default account'}</option>
                  {store.financialAccounts.filter((a) => !a.deletedAt).map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {entityType === 'project' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <DualDatePicker id="quick-proj-deadline" label={t.deadlineOptional} value={deadline} onChange={setDeadline} />
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.priority}</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[42px]"
                >
                  <option value="none">{t.prioNone}</option>
                  <option value="low">{t.prioLow}</option>
                  <option value="medium">{t.prioMedium}</option>
                  <option value="high">{t.prioHigh}</option>
                  <option value="urgent">{t.prioUrgent}</option>
                </select>
              </div>
            </div>
          )}

          {entityType === 'goal' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'سطح' : 'Plan level'}</label>
                <select
                  value={planLevel}
                  onChange={(e) => setPlanLevel(e.target.value as PlanLevel)}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[42px]"
                >
                  <option value="yearly">{isFa ? 'سالانه' : 'Yearly'}</option>
                  <option value="monthly">{isFa ? 'ماهانه' : 'Monthly'}</option>
                  <option value="weekly">{isFa ? 'هفتگی' : 'Weekly'}</option>
                </select>
              </div>
              <DualDatePicker id="quick-plan-deadline" label={t.deadlineOptional} value={deadline} onChange={setDeadline} />
            </div>
          )}

          {entityType === 'class' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={classDay}
                onChange={(e) => setClassDay(Number(e.target.value))}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
              >
                <option value={0}>Sun</option>
                <option value={1}>Mon</option>
                <option value={2}>Tue</option>
                <option value={3}>Wed</option>
                <option value={4}>Thu</option>
                <option value={5}>Fri</option>
                <option value={6}>Sat</option>
              </select>
              <input
                type="time"
                value={startTime || '09:00'}
                onChange={(e) => setStartTime(e.target.value)}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
              />
              <input
                type="text"
                value={classLocation}
                onChange={(e) => setClassLocation(e.target.value)}
                placeholder={isFa ? 'کلاس / لینک' : 'Room / Link'}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
              />
            </div>
          )}

          {entityType === 'medication' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={medDosage}
                onChange={(e) => setMedDosage(e.target.value)}
                placeholder={isFa ? 'دوز (مثلاً ۵۰۰mg)' : 'Dosage'}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                dir="ltr"
                value={medTimes}
                onChange={(e) => setMedTimes(e.target.value)}
                placeholder="08:00, 20:00"
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
              />
              <select
                value={medFreq}
                onChange={(e) => setMedFreq(e.target.value as Medication['frequency'])}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
              >
                <option value="daily">{isFa ? 'هر روز' : 'Daily'}</option>
                <option value="specific_days">{isFa ? 'روزهای مشخص' : 'Specific days'}</option>
                <option value="interval">{isFa ? 'تناوبی' : 'Interval'}</option>
              </select>
            </div>
          )}

          {entityType === 'exercise' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <DualDatePicker id="quick-ex-date" label={isFa ? 'تاریخ' : 'Date'} value={scheduledDate} onChange={setScheduledDate} />
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'دقیقه' : 'Minutes'}</label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={exerciseMinutes}
                  onChange={(e) => setExerciseMinutes(Number(e.target.value) || 30)}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'شدت' : 'Intensity'}</label>
                <select
                  value={exerciseIntensity}
                  onChange={(e) => setExerciseIntensity(e.target.value as ExerciseLog['intensity'])}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs min-h-[42px]"
                >
                  <option value="low">{isFa ? 'سبک' : 'Low'}</option>
                  <option value="moderate">{isFa ? 'متوسط' : 'Moderate'}</option>
                  <option value="vigorous">{isFa ? 'شدید' : 'Vigorous'}</option>
                </select>
              </div>
            </div>
          )}

          {entityType === 'cycle' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <DualDatePicker id="quick-cy-start" label={isFa ? 'شروع' : 'Start'} value={scheduledDate} onChange={setScheduledDate} />
              <DualDatePicker id="quick-cy-end" label={isFa ? 'پایان (اختیاری)' : 'End (opt)'} value={cycleEndDate} onChange={setCycleEndDate} />
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'شدت' : 'Flow'}</label>
                <select
                  value={cycleFlow}
                  onChange={(e) => setCycleFlow(e.target.value as MenstrualCycleLog['flowLevel'])}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs min-h-[42px]"
                >
                  <option value="spotting">{isFa ? 'لکه‌بینی' : 'Spotting'}</option>
                  <option value="light">{isFa ? 'سبک' : 'Light'}</option>
                  <option value="medium">{isFa ? 'متوسط' : 'Medium'}</option>
                  <option value="heavy">{isFa ? 'شدید' : 'Heavy'}</option>
                </select>
              </div>
            </div>
          )}

          {entityType === 'habit' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'تناوب' : 'Frequency'}</label>
                <select
                  value={habitFreq}
                  onChange={(e) => setHabitFreq(e.target.value as 'daily' | 'weekdays' | 'custom')}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[40px]"
                >
                  <option value="daily">{isFa ? 'هر روز' : 'Daily'}</option>
                  <option value="weekdays">{isFa ? 'روزهای کاری' : 'Weekdays'}</option>
                  <option value="custom">{isFa ? 'سفارشی' : 'Custom'}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'نوع ثبت' : 'Habit Type'}</label>
                <select
                  value={habitType}
                  onChange={(e) => setHabitType(e.target.value as Habit['habitType'])}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[40px]"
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
                    onChange={(e) => setHabitTargetValue(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs tabular-nums min-h-[40px]"
                  />
                </div>
              )}
            </div>
          )}

          {entityType === 'list' && (
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'نوع لیست' : 'List kind'}</label>
              <select
                value={listKind}
                onChange={(e) => setListKind(e.target.value as ReusableList['kind'])}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              >
                <option value="checklist">{isFa ? 'چک‌لیست' : 'Checklist'}</option>
                <option value="shopping">{isFa ? 'خرید' : 'Shopping'}</option>
                <option value="packing">{isFa ? 'بسته‌بندی' : 'Packing'}</option>
                <option value="templates">{isFa ? 'قالب' : 'Templates'}</option>
                <option value="custom">{isFa ? 'سفارشی' : 'Custom'}</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--dl-border-soft)]">
            {(title || quickCaptureText || noteBody || moneyAmount) ? (
              <button
                type="button"
                onClick={resetDraft}
                className="text-xs font-medium text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
              >
                {isFa ? 'پاک کردن پیش‌نویس' : 'Clear draft'}
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                className="rounded-xl px-4 py-2 text-sm text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] min-h-[42px]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[var(--dl-accent)] px-5 py-2 text-sm font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[42px]"
              >
                {isFa ? 'ثبت' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export const GlobalSearchModal: React.FC = () => {
  const {
    store,
    searchOpen,
    setSearchOpen,
    openDetail,
    openPlannerTagsManager,
  } = useDayline();
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    if (!store || !query.trim()) {
      return {
        tasks: [] as Task[],
        plans: [] as Array<{ id: string; title: string }>,
        projects: [] as Array<{ id: string; title: string }>,
        habits: [] as Array<{ id: string; title: string }>,
        classes: [] as Array<{ id: string; title: string }>,
        medications: [] as Array<{ id: string; name: string }>,
        exercises: [] as Array<{ id: string; activityType: string; date: string }>,
        lists: [] as Array<{ id: string; title: string }>,
        tags: [] as Array<{ id: string; name: string }>,
      };
    }
    const q = query.trim().toLowerCase();
    return {
      tasks: store.tasks.filter((t) => !t.deletedAt && (t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q))).slice(0, 10),
      plans: store.plans.filter((p) => !p.deletedAt && p.title.toLowerCase().includes(q)).slice(0, 4),
      projects: store.projects.filter((p) => !p.deletedAt && p.title.toLowerCase().includes(q)).slice(0, 4),
      habits: store.habits.filter((h) => !h.deletedAt && h.title.toLowerCase().includes(q)).slice(0, 4),
      classes: store.classes.filter((c) => !c.deletedAt && c.title.toLowerCase().includes(q)).slice(0, 4),
      medications: store.medications.filter((m) => !m.deletedAt && m.name.toLowerCase().includes(q)).slice(0, 4),
      exercises: (store.exerciseLogs ?? []).filter((e) => !e.deletedAt && e.activityType.toLowerCase().includes(q)).slice(0, 4),
      lists: store.reusableLists.filter((l) => !l.deletedAt && l.title.toLowerCase().includes(q)).slice(0, 4),
      tags: store.tags.filter((tg) => !tg.deletedAt && tg.name.toLowerCase().includes(q)).slice(0, 5),
    };
  }, [store, query]);

  if (!searchOpen || !store) return null;
  const t = getTranslations(store.preferences.language).modals;
  const totalResults =
    matches.tasks.length +
    matches.plans.length +
    matches.projects.length +
    matches.habits.length +
    matches.classes.length +
    matches.medications.length +
    matches.exercises.length +
    matches.lists.length +
    matches.tags.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-16"
      role="dialog"
      aria-modal="true"
      aria-label={t.searchAria}
      onClick={(e) => {
        if (e.target === e.currentTarget) setSearchOpen(false);
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 shadow-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--dl-border-soft)] pb-3">
          <Search className="w-4 h-4 text-[var(--dl-ink-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="flex-1 bg-transparent text-sm text-[var(--dl-ink)] placeholder:text-[var(--dl-ink-subtle)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label={t.closeSearchAria}
            className="rounded-lg p-1.5 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 max-h-80 overflow-y-auto space-y-2">
          {!query.trim() ? (
            <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{t.searchPrompt}</p>
          ) : totalResults === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{t.searchNoResults}</p>
          ) : (
            <>
              {matches.tasks.map((task: Task) => (
                <div
                  key={task.id}
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'task', id: task.id });
                  }}
                >
                  <TaskRow task={task} compact />
                </div>
              ))}
              {matches.plans.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'plan', id: p.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Plan · {p.title}
                </button>
              ))}
              {matches.projects.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'project', id: pr.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Project · {pr.title}
                </button>
              ))}
              {matches.habits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'habit', id: h.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Habit · {h.title}
                </button>
              ))}
              {matches.classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'class', id: c.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Class · {c.title}
                </button>
              ))}
              {matches.medications.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'medication', id: m.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Medicine · {m.name}
                </button>
              ))}
              {matches.exercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'exercise', id: ex.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Exercise · {ex.activityType} ({ex.date})
                </button>
              ))}
              {matches.lists.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'list', id: l.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  List · {l.title}
                </button>
              ))}
              {matches.tags.map((tg) => (
                <button
                  key={tg.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openPlannerTagsManager('all');
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Tag · #{tg.name}
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const AIPlannerModal: React.FC = () => {
  const { store, authUser, authToken, aiModalOpen, setAiModalOpen, setActiveTab, addAIDraft, approveAIDraftItem, rejectAIDraftItem } = useDayline();
  const [mode, setMode] = useState<'gemini' | 'chatgpt_json'>('gemini');
  const [goalPrompt, setGoalPrompt] = useState('');
  const [jsonPaste, setJsonPaste] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [micLang, setMicLang] = useState<'auto' | 'fa' | 'en'>('auto');
  const [error, setError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  const stopAllMicResources = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    speechRecRef.current = null;
  };

  useEffect(() => {
    if (!aiModalOpen) {
      stopAllMicResources();
      setRecording(false);
    }
    return () => {
      stopAllMicResources();
    };
  }, [aiModalOpen]);

  if (!aiModalOpen || !store) return null;
  const lang = store.preferences.language;
  const bundle = getTranslations(lang);
  const t = bundle.modals;
  const minUnit = bundle.taskRow.minUnit;
  const today = todayIso();
  const todayRef = store.reflections.find((r) => r.date === today && !r.deletedAt);

  const handleToggleMic = async () => {
    setError('');
    if (recording) {
      setRecording(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (speechRecRef.current) {
        speechRecRef.current.stop();
        speechRecRef.current = null;
      }
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        chunksRef.current = [];
        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((tr) => tr.stop());
          streamRef.current = null;
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          chunksRef.current = [];
          if (blob.size === 0) return;

          setTranscribing(true);
          try {
            const reader = new FileReader();
            const base64: string = await new Promise((resolve, reject) => {
              reader.onerror = () => reject(new Error('read_failed'));
              reader.onload = () => {
                const resStr = String(reader.result || '');
                const commaIdx = resStr.indexOf(',');
                resolve(commaIdx >= 0 ? resStr.slice(commaIdx + 1) : resStr);
              };
              reader.readAsDataURL(blob);
            });
            const resp = await fetch('/api/ai/transcribe', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'Dayline',
                ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
              },
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: blob.type || 'audio/webm',
                languageHint: micLang,
              }),
            });
            const data = await resp.json();
            const transcriptText = data.transcript || data.text;
            if (!resp.ok || !transcriptText) {
              setError(resp.status === 401 ? t.aiSignInRequired : data.error || t.aiMicError);
            } else {
              setGoalPrompt((prev) => (prev.trim() ? `${prev.trim()} ${transcriptText}` : transcriptText));
            }
          } catch {
            setError(t.aiMicError);
          } finally {
            setTranscribing(false);
          }
        };

        recorder.start();
        setRecording(true);
        return;
      } catch {
        // Fallback to Web Speech API
      }
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = micLang === 'en' ? 'en-US' : 'fa-IR';
        rec.interimResults = false;
        rec.onresult = (ev) => {
          const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
          if (transcript) {
            setGoalPrompt((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          }
        };
        rec.onerror = () => {
          setError(t.aiMicError);
          setRecording(false);
        };
        rec.onend = () => setRecording(false);
        speechRecRef.current = rec;
        rec.start();
        setRecording(true);
        return;
      } catch {
        // fall through
      }
    }

    setError(t.aiMicError);
  };

  const handleGeneratePlan = async () => {
    if (!authUser) {
      setError(t.aiSignInRequired);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/ai/plan', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Dayline',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          todayIso: today,
          capacityMinutes: store.preferences.dailyCapacityMinutes,
          energyLevel: todayRef?.energyLevel ?? 3,
          goalPrompt,
          language: lang,
          tasks: store.tasks
            .filter((tk) => !tk.deletedAt && !tk.archivedAt)
            .map((tk) => ({
              id: tk.id,
              title: tk.title,
              scheduledDate: tk.scheduledDate,
              deadline: tk.deadline,
              estimatedMinutes: tk.estimatedMinutes,
              priority: tk.priority,
              status: tk.status,
              protected: tk.protected || tk.kind === 'appointment' || tk.isHardDeadline,
            })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(res.status === 401 ? t.aiSignInRequired : data.error || t.aiDraftEmptyError);
      } else {
        addAIDraft(data as AIDraft);
      }
    } catch {
      setError(t.aiOfflineError);
    } finally {
      setBusy(false);
    }
  };

  const handleImportChatGptJson = () => {
    setError('');
    try {
      const parsed = JSON.parse(jsonPaste);
      const rawItems = Array.isArray(parsed) ? parsed : parsed.items || parsed.tasks || [];
      if (!Array.isArray(rawItems) || rawItems.length === 0) {
        setError(t.aiJsonNoItems);
        return;
      }
      const draft: AIDraft = {
        id: `draft-json-${Date.now()}`,
        createdAt: new Date().toISOString(),
        summary: t.aiJsonSummary,
        status: 'pending',
        items: rawItems.map((item: Record<string, unknown>, idx: number) => ({
          id: `json-item-${Date.now()}-${idx}`,
          action: 'create_task',
          title: String(item.title || t.aiDefaultItemTitle(idx + 1)),
          scheduledDate: typeof item.scheduledDate === 'string' ? item.scheduledDate : today,
          startTime: typeof item.startTime === 'string' ? item.startTime : undefined,
          endTime: typeof item.endTime === 'string' ? item.endTime : undefined,
          estimatedMinutes: typeof item.estimatedMinutes === 'number' ? item.estimatedMinutes : 30,
          priority: (['none', 'low', 'medium', 'high', 'urgent'].includes(String(item.priority)) ? item.priority : 'medium') as Priority,
          reason: String(item.reason || t.aiDefaultJsonReason),
          itemStatus: 'pending',
        })),
      };
      addAIDraft(draft);
      setJsonPaste('');
    } catch {
      setError(t.aiJsonInvalid);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={t.aiModalAria}>
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3 gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[var(--dl-primary)]" />
            <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.aiTitle}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAiModalOpen(false);
                setActiveTab('assistant');
              }}
              className="rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
            >
              {lang === 'fa' ? 'باز کردن دستیار و حافظه' : 'Open Full Assistant'}
            </button>
            <button
              type="button"
              onClick={() => setAiModalOpen(false)}
              aria-label={t.closeAiAria}
              className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="mt-3 text-xs text-[var(--dl-ink-muted)] leading-relaxed">{t.aiDesc}</p>

        <div className="mt-3 flex items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1 w-fit">
          <button
            type="button"
            onClick={() => setMode('gemini')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'gemini' ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
            }`}
          >
            {t.aiServerMode}
          </button>
          <button
            type="button"
            onClick={() => setMode('chatgpt_json')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'chatgpt_json' ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
            }`}
          >
            {t.aiJsonMode}
          </button>
        </div>

        {mode === 'gemini' ? (
          <div className="mt-4 space-y-3">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label htmlFor="ai-goal-input" className="block text-xs font-medium text-[var(--dl-ink-muted)]">
                  {t.aiGoalLabel}
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={micLang}
                    onChange={(e) => setMicLang(e.target.value as 'auto' | 'fa' | 'en')}
                    data-testid="ai-mic-lang"
                    aria-label="Voice language"
                    className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-[11px]"
                  >
                    <option value="auto">{t.aiMicLangAuto}</option>
                    <option value="fa">{t.aiMicLangFa}</option>
                    <option value="en">{t.aiMicLangEn}</option>
                  </select>
                  <button
                    type="button"
                    data-testid="ai-mic-btn"
                    onClick={() => void handleToggleMic()}
                    disabled={transcribing}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      recording
                        ? 'border-[var(--dl-danger)] bg-[#FDF5F2] dark:bg-[#33201C] text-[var(--dl-danger)] animate-pulse'
                        : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] hover:border-[var(--dl-primary)]'
                    }`}
                  >
                    {recording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-[var(--dl-primary)]" />}
                    <span>{transcribing ? t.aiMicTranscribing : recording ? t.aiMicStop : t.aiMicBtn}</span>
                  </button>
                </div>
              </div>
              <textarea
                id="ai-goal-input"
                rows={3}
                dir="auto"
                value={goalPrompt}
                onChange={(e) => setGoalPrompt(e.target.value)}
                placeholder={t.aiGoalPlaceholder}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={busy || transcribing}
              onClick={() => void handleGeneratePlan()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] disabled:opacity-60 min-h-[40px]"
            >
              <Sparkles className="w-4 h-4" />
              {busy ? t.aiGenerating : t.aiGenerateBtn}
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label htmlFor="ai-json-paste" className="block text-xs font-medium text-[var(--dl-ink-muted)]">
              {t.aiJsonLabel}
            </label>
            <textarea
              id="ai-json-paste"
              rows={4}
              dir="ltr"
              value={jsonPaste}
              onChange={(e) => setJsonPaste(e.target.value)}
              placeholder='[{"title": "Design review", "estimatedMinutes": 45, "priority": "high"}]'
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs font-mono"
            />
            <button
              type="button"
              onClick={handleImportChatGptJson}
              className="rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
            >
              {t.aiPreviewJsonBtn}
            </button>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-[var(--dl-danger)]/40 bg-[#FDF5F2] dark:bg-[#33201C] p-3 text-xs text-[var(--dl-danger)]">
            {error}
          </div>
        )}

        <div className="mt-5 space-y-4">
          {store.aiDrafts.map((draft) => (
            <div key={draft.id} className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-semibold text-[var(--dl-ink)]">{draft.summary}</p>
                <span className="text-[11px] text-[var(--dl-ink-muted)]">
                  {formatDateLabel(draft.createdAt.slice(0, 10), store.preferences.primaryCalendar, store.preferences.digitStyle, false, lang)}
                </span>
              </div>
              <div className="space-y-2">
                {draft.items.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--dl-ink)]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--dl-ink-muted)]">
                        {item.action === 'schedule_task' ? t.aiScheduleAction : t.aiCreateAction}
                        {item.startTime ? ` · ${formatDigits(item.startTime, store.preferences.digitStyle)}` : ''}
                        {item.estimatedMinutes ? ` · ${formatDigits(item.estimatedMinutes, store.preferences.digitStyle)} ${minUnit}` : ''}
                      </p>
                      <p className="mt-1 text-xs text-[var(--dl-primary-text)]">{item.reason}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.itemStatus === 'pending' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => approveAIDraftItem(draft.id, item.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-success)] px-2.5 py-1.5 text-xs font-medium text-white"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {t.approve}
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectAIDraftItem(draft.id, item.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border)] px-2.5 py-1.5 text-xs text-[var(--dl-ink-muted)]"
                          >
                            {t.reject}
                          </button>
                        </>
                      ) : (
                        <span className="text-xs font-medium text-[var(--dl-ink-muted)]">
                          {item.itemStatus === 'approved' ? t.applied : t.rejected}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
