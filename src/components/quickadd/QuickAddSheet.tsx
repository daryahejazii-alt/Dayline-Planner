import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Droplets,
  Dumbbell,
  Flag,
  FolderKanban,
  GraduationCap,
  HeartPulse,
  Layers,
  Link2,
  ListChecks,
  ListPlus,
  Mic,
  MicOff,
  MoreHorizontal,
  Pill,
  Plus,
  PlusCircle,
  Receipt,
  RefreshCw,
  Repeat,
  Sparkles,
  StickyNote,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { addDaysIso, formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { parseQuickCapture, type ParsedQuickCapture } from '../../core/nlp';
import { formatRecurrenceSummary, type RecurrenceDraftConfig } from '../../core/recurrence';
import type {
  ExerciseLog,
  Habit,
  Medication,
  MenstrualCycleLog,
  PlanLevel,
  Priority,
  QuickAddCaptureType,
  ReusableList,
  TaskBucket,
} from '../../schema/dayline';
import { useDayline, type QuickAddEntityType } from '../../state/DaylineContext';
import { DualDatePicker } from '../shared/DualDatePicker';
import { BatchCaptureView } from './BatchCaptureView';
import { ModuleCaptureForms } from './ModuleCaptureForms';
import { QuickDateTimePicker } from './QuickDateTimePicker';
import { QuickPriorityPicker, QuickProjectTagPicker, QuickReminderPicker } from './QuickPickers';
import { QuickRepeatPicker } from './QuickRepeatPicker';
import { QuickTemplatesDrawer } from './QuickTemplatesDrawer';

export const QUICK_ADD_TYPE_META: Record<
  QuickAddEntityType,
  { en: string; fa: string; icon: React.ComponentType<{ className?: string }> }
> = {
  task: { en: 'Task', fa: 'تسک', icon: CheckSquare },
  appointment: { en: 'Event', fa: 'رویداد', icon: Calendar },
  note: { en: 'Note', fa: 'یادداشت', icon: StickyNote },
  expense: { en: 'Expense', fa: 'هزینه', icon: Receipt },
  income: { en: 'Income', fa: 'درآمد', icon: TrendingUp },
  water: { en: 'Water', fa: 'آب', icon: Droplets },
  habit: { en: 'Habit', fa: 'عادت', icon: RefreshCw },
  focus: { en: 'Focus', fa: 'تمرکز', icon: Timer },
  project: { en: 'Project', fa: 'پروژه', icon: FolderKanban },
  goal: { en: 'Goal / Plan', fa: 'هدف / برنامه', icon: Target },
  class: { en: 'Class', fa: 'کلاس', icon: GraduationCap },
  medication: { en: 'Medication', fa: 'دارو', icon: Pill },
  exercise: { en: 'Exercise', fa: 'ورزش', icon: Dumbbell },
  cycle: { en: 'Cycle Log', fa: 'چرخه', icon: HeartPulse },
  list: { en: 'List', fa: 'لیست', icon: ListChecks },
};

const HEADER_PRIMARY_TYPES: QuickAddCaptureType[] = ['task', 'appointment', 'expense', 'water', 'note'];
const ALL_TYPES_ORDER: QuickAddCaptureType[] = [
  'task',
  'appointment',
  'note',
  'expense',
  'income',
  'water',
  'habit',
  'focus',
  'project',
  'goal',
  'class',
  'medication',
  'exercise',
  'cycle',
  'list',
];

const QUICK_ADD_DRAFT_KEY = 'dayline_quick_add_draft_v3';

type ActivePicker = 'none' | 'datetime' | 'repeat' | 'priority' | 'project' | 'reminder';

interface AIExtractedItem {
  id: string;
  entityType: 'task' | 'appointment' | 'note' | 'expense' | 'income' | 'water' | 'habit';
  title: string;
  scheduledDate: string | null;
  startTime: string | null;
  endTime: string | null;
  estimatedMinutes: number | null;
  priority: Priority;
  projectId: string | null;
  projectName: string | null;
  tagNames: string[];
  subtasks: string[];
  amount: number | null;
  currency: string;
  category: string | null;
  waterMl: number | null;
  habitTitle: string | null;
  reason: string;
}

export const QuickAddSheet: React.FC = () => {
  const {
    store,
    authToken,
    quickAddOpen,
    setQuickAddOpen,
    quickAddDefaults,
    quickAddSubpanel,
    setQuickAddSubpanel,
    createTask,
    addSubtask,
    createRecurrenceSeries,
    addMoneyEntry,
    logWater,
    recordFocusSession,
    startFocusTimer,
    createProject,
    createPlan,
    createClass,
    createMedication,
    createExerciseLog,
    createMenstrualCycle,
    createHabit,
    createReusableList,
    createTag,
    captureBatchItems,
    recordQuickAddShortcutUsage,
  } = useDayline();

  const [entityType, setEntityType] = useState<QuickAddEntityType>('task');
  const [allTypesOpen, setAllTypesOpen] = useState(false);
  const [activePicker, setActivePicker] = useState<ActivePicker>('none');
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [expandedSheet, setExpandedSheet] = useState(false);

  // Core input & flags
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [savedFeedback, setSavedFeedback] = useState('');
  const [nlpDismissed, setNlpDismissed] = useState(false);
  const [manualTypeTouched, setManualTypeTouched] = useState(false);
  const [manualDateTouched, setManualDateTouched] = useState(false);
  const [manualTimeTouched, setManualTimeTouched] = useState(false);
  const [manualPriorityTouched, setManualPriorityTouched] = useState(false);
  const [manualProjectTouched, setManualProjectTouched] = useState(false);
  const [manualTagsTouched, setManualTagsTouched] = useState(false);

  // Task / Event / Note fields
  const [bucket, setBucket] = useState<TaskBucket>('active');
  const [scheduledDate, setScheduledDate] = useState<string | null>(todayIso());
  const [deadline, setDeadline] = useState<string | null>(null);
  const [isHardDeadline, setIsHardDeadline] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [priority, setPriority] = useState<Priority>('medium');
  const [projectId, setProjectId] = useState('');
  const [planId, setPlanId] = useState<string | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [reminders, setReminders] = useState<string[]>([]);
  const [recurrence, setRecurrence] = useState<RecurrenceDraftConfig | null>(null);
  const [isMainThree, setIsMainThree] = useState(false);
  const [notesText, setNotesText] = useState('');
  const [subtaskDrafts, setSubtaskDrafts] = useState<Array<{ id: string; title: string; minutes: number }>>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [links, setLinks] = useState<Array<{ id: string; label: string; url: string }>>([]);
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  // Module-specific fields
  const [moneyAmount, setMoneyAmount] = useState('');
  const [moneyCategory, setMoneyCategory] = useState('General');
  const [moneyAccountId, setMoneyAccountId] = useState('');
  const [waterMl, setWaterMl] = useState(250);
  const [focusModeAction, setFocusModeAction] = useState<'start_timer' | 'log_session'>('start_timer');
  const [focusWorkMinutes, setFocusWorkMinutes] = useState(25);
  const [focusBreakMinutes, setFocusBreakMinutes] = useState(5);
  const [focusTaskId, setFocusTaskId] = useState('');
  const [planLevel, setPlanLevel] = useState<PlanLevel>('monthly');
  const [classDay, setClassDay] = useState(1);
  const [classLocation, setClassLocation] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medTimes, setMedTimes] = useState('08:00');
  const [medFreq, setMedFreq] = useState<Medication['frequency']>('daily');
  const [exerciseMinutes, setExerciseMinutes] = useState(30);
  const [exerciseIntensity, setExerciseIntensity] = useState<ExerciseLog['intensity']>('moderate');
  const [cycleEndDate, setCycleEndDate] = useState<string | null>(null);
  const [cycleFlow, setCycleFlow] = useState<MenstrualCycleLog['flowLevel']>('medium');
  const [habitFreq, setHabitFreq] = useState<Habit['frequency']>('daily');
  const [habitType, setHabitType] = useState<Habit['habitType']>('boolean');
  const [habitTargetValue, setHabitTargetValue] = useState(20);
  const [listKind, setListKind] = useState<ReusableList['kind']>('checklist');
  const [listItemsText, setListItemsText] = useState('');

  // Voice & AI state
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [aiExtracting, setAiExtracting] = useState(false);
  const [aiSummary, setAiSummary] = useState('');
  const [aiItems, setAiItems] = useState<AIExtractedItem[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const today = todayIso();
  const lang = store?.preferences.language ?? 'en';
  const isFa = lang === 'fa';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const calSys = store?.preferences.primaryCalendar ?? 'gregorian';
  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';
  const qaPrefs = store?.preferences.quickAddPreferences;

  // Hydrate sheet when opened
  useEffect(() => {
    if (!quickAddOpen || !store) return;

    const hasExplicitDefaults = Boolean(
      quickAddDefaults?.title ||
        quickAddDefaults?.defaultType ||
        quickAddDefaults?.kind ||
        quickAddDefaults?.startTime ||
        quickAddDefaults?.planId ||
        quickAddDefaults?.projectId ||
        quickAddDefaults?.bucket ||
        quickAddDefaults?.priority ||
        quickAddDefaults?.subpanel ||
        quickAddDefaults?.batchMode
    );

    let restored: {
      entityType?: QuickAddEntityType;
      title?: string;
      notesText?: string;
      moneyAmount?: string;
      scheduledDate?: string | null;
      priority?: Priority;
      projectId?: string;
    } | null = null;

    if (!hasExplicitDefaults && typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(QUICK_ADD_DRAFT_KEY);
        if (raw) restored = JSON.parse(raw);
      } catch {
        // ignore invalid stored draft
      }
    }

    const prefDefaultType = qaPrefs?.defaultType ?? 'task';
    const nextType: QuickAddEntityType =
      quickAddDefaults?.defaultType ??
      (quickAddDefaults?.kind === 'appointment'
        ? 'appointment'
        : quickAddDefaults?.kind === 'note'
          ? 'note'
          : restored?.entityType ?? prefDefaultType);

    setEntityType(nextType);
    setManualTypeTouched(Boolean(quickAddDefaults?.defaultType || quickAddDefaults?.kind));

    const prefDateMode = qaPrefs?.defaultTaskDate ?? 'today';
    const fallbackDate =
      prefDateMode === 'tomorrow'
        ? addDaysIso(today, 1)
        : prefDateMode === 'none'
          ? null
          : today;

    const nextDate =
      quickAddDefaults && quickAddDefaults.scheduledDate !== undefined
        ? quickAddDefaults.scheduledDate
        : restored?.scheduledDate !== undefined
          ? restored.scheduledDate
          : fallbackDate;

    setScheduledDate(nextDate);
    setManualDateTouched(Boolean(quickAddDefaults && quickAddDefaults.scheduledDate !== undefined));

    setBucket(quickAddDefaults?.bucket ?? (nextType === 'note' ? 'inbox' : nextDate ? 'active' : 'inbox'));
    setProjectId(quickAddDefaults?.projectId ?? restored?.projectId ?? qaPrefs?.defaultProjectId ?? '');
    setManualProjectTouched(Boolean(quickAddDefaults?.projectId));

    const nextStart = quickAddDefaults?.startTime ?? '';
    const nextEnd = quickAddDefaults?.endTime ?? '';
    setStartTime(nextStart);
    setEndTime(nextEnd);
    setManualTimeTouched(Boolean(nextStart || nextEnd));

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

    setPriority(quickAddDefaults?.priority ?? restored?.priority ?? qaPrefs?.defaultPriority ?? 'medium');
    setManualPriorityTouched(Boolean(quickAddDefaults?.priority));
    setManualTagsTouched(false);

    setPlanId(quickAddDefaults?.planId ?? null);
    setTitle(quickAddDefaults?.title ?? restored?.title ?? '');
    setNotesText(restored?.notesText ?? '');
    setMoneyAmount(restored?.moneyAmount ?? '');
    setWaterMl(qaPrefs?.defaultHydrationMl ?? 250);
    setFocusWorkMinutes(store.preferences.defaultFocusWorkMinutes ?? 25);
    setFocusBreakMinutes(store.preferences.defaultFocusBreakMinutes ?? 5);
    setSelectedTagIds([]);
    setReminders([]);
    setRecurrence(null);
    setDeadline(null);
    setIsHardDeadline(false);
    setIsMainThree(false);
    setSubtaskDrafts([]);
    setLinks([]);
    setAiItems([]);
    setAiSummary('');
    setAllTypesOpen(false);
    setActivePicker('none');
    setShowMoreDetails(Boolean(quickAddDefaults?.planId));
    setExpandedSheet(false);
    setNlpDismissed(false);
    setError('');
    setSavedFeedback('');

    window.setTimeout(() => inputRef.current?.focus(), 25);
  }, [quickAddOpen, quickAddDefaults]);

  // Persist draft in localStorage
  useEffect(() => {
    if (!quickAddOpen || typeof window === 'undefined') return;
    if (!title && !notesText && !moneyAmount) {
      window.localStorage.removeItem(QUICK_ADD_DRAFT_KEY);
      return;
    }
    try {
      window.localStorage.setItem(
        QUICK_ADD_DRAFT_KEY,
        JSON.stringify({
          entityType,
          title,
          notesText,
          moneyAmount,
          scheduledDate,
          priority,
          projectId,
        })
      );
    } catch {
      // ignore quota error
    }
  }, [quickAddOpen, entityType, title, notesText, moneyAmount, scheduledDate, priority, projectId]);

  // Cleanup active recording if modal closes
  useEffect(() => {
    if (quickAddOpen) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (speechRecRef.current) {
      speechRecRef.current.stop();
      speechRecRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setRecording(false);
  }, [quickAddOpen]);

  // Escape handler
  useEffect(() => {
    if (!quickAddOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (allTypesOpen) {
          setAllTypesOpen(false);
        } else if (activePicker !== 'none') {
          setActivePicker('none');
        } else {
          setQuickAddOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickAddOpen, allTypesOpen, activePicker, setQuickAddOpen]);

  const nlpEnabled = (qaPrefs?.nlpAutoDetect ?? true) && !nlpDismissed;

  const parsedCapture = useMemo<ParsedQuickCapture | null>(() => {
    if (!quickAddOpen || !store || !nlpEnabled || !title.trim()) return null;
    if (entityType !== 'task' && entityType !== 'appointment' && entityType !== 'note') return null;
    const parsed = parseQuickCapture(title, today, lang, {
      projects: store.projects,
      tags: store.tags,
      calendarSystem: calSys,
      firstDayOfWeek: firstWd,
    });
    return parsed.detectedChips.length > 0 ? parsed : null;
  }, [quickAddOpen, store, nlpEnabled, title, entityType, today, lang, calSys, firstWd]);

  const todayWaterMl = useMemo(() => {
    if (!store) return 0;
    return (store.waterLogs ?? [])
      .filter((w) => !w.deletedAt && w.date === (scheduledDate ?? today))
      .reduce((acc, w) => acc + w.amountMl, 0);
  }, [store, scheduledDate, today]);

  if (!quickAddOpen || !store) return null;

  const subpanelMode: 'main' | 'templates' | 'batch' =
    quickAddSubpanel === 'templates' || quickAddDefaults?.subpanel === 'templates'
      ? 'templates'
      : quickAddSubpanel === 'batch' || quickAddDefaults?.batchMode || quickAddDefaults?.subpanel === 'batch'
        ? 'batch'
        : 'main';

  const linkedPlan = planId ? store.plans.find((p) => p.id === planId && !p.deletedAt) : null;

  const triggerHaptic = () => {
    if (qaPrefs?.hapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(12);
    }
  };

  const resetDraft = (preserveCarryOver = false) => {
    const carry = qaPrefs?.continuousAddCarryOver;
    setTitle('');
    setNotesText('');
    setMoneyAmount('');
    setNewSubtaskTitle('');
    setSubtaskDrafts([]);
    setNewLinkLabel('');
    setNewLinkUrl('');
    setLinks([]);
    setListItemsText('');
    setAiItems([]);
    setAiSummary('');
    setError('');
    setNlpDismissed(false);

    if (!preserveCarryOver || !carry?.date) {
      const prefDateMode = qaPrefs?.defaultTaskDate ?? 'today';
      setScheduledDate(prefDateMode === 'tomorrow' ? addDaysIso(today, 1) : prefDateMode === 'none' ? null : today);
      setManualDateTouched(false);
    }
    if (!preserveCarryOver || !carry?.project) {
      setProjectId(qaPrefs?.defaultProjectId ?? '');
      setManualProjectTouched(false);
    }
    if (!preserveCarryOver || !carry?.priority) {
      setPriority(qaPrefs?.defaultPriority ?? 'medium');
      setManualPriorityTouched(false);
    }
    if (!preserveCarryOver || !carry?.tags) {
      setSelectedTagIds([]);
      setManualTagsTouched(false);
    }
    if (!preserveCarryOver) {
      setStartTime('');
      setEndTime('');
      setEstimatedMinutes(30);
      setManualTimeTouched(false);
      setRecurrence(null);
      setReminders([]);
      setDeadline(null);
      setIsHardDeadline(false);
      setIsMainThree(false);
    }
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(QUICK_ADD_DRAFT_KEY);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return;
      const clip = (await navigator.clipboard.readText()).trim();
      if (!clip) return;
      if (clip.includes('\n')) {
        setTitle(clip.replace(/\s*\n+\s*/g, ' · '));
      } else {
        setTitle((prev) => (prev.trim() ? `${prev.trim()} ${clip}` : clip));
      }
      setNlpDismissed(false);
      inputRef.current?.focus();
    } catch {
      setError(isFa ? 'دسترسی به کلیپ‌بورد مجاز نبود.' : 'Clipboard access was denied.');
    }
  };

  const handleToggleVoice = async () => {
    setError('');
    if (recording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (speechRecRef.current) {
        speechRecRef.current.stop();
        speechRecRef.current = null;
      }
      setRecording(false);
      return;
    }

    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined' &&
      navigator.onLine
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        audioChunksRef.current = [];
        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((tr) => tr.stop());
          streamRef.current = null;
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          audioChunksRef.current = [];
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
                languageHint: lang,
              }),
            });
            const data = await resp.json();
            const txt = data.transcript || data.text;
            if (resp.ok && txt) {
              setTitle((prev) => (prev.trim() ? `${prev.trim()} ${txt}` : txt));
              setNlpDismissed(false);
            } else {
              setError(data.error || (isFa ? 'تبدیل گفتار انجام نشد.' : 'Voice transcription failed.'));
            }
          } catch {
            setError(isFa ? 'خطا در تبدیل گفتار.' : 'Voice transcription error.');
          } finally {
            setTranscribing(false);
          }
        };

        recorder.start();
        setRecording(true);
        return;
      } catch {
        // fallback to Web Speech API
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
        rec.lang = isFa ? 'fa-IR' : 'en-US';
        rec.interimResults = false;
        rec.onresult = (ev) => {
          const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
          if (transcript) {
            setTitle((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
            setNlpDismissed(false);
          }
        };
        rec.onerror = () => {
          setError(isFa ? 'میکروفون در دسترس نیست.' : 'Microphone unavailable.');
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
    setError(isFa ? 'ورودی صوتی در این مرورگر پشتیبانی نمی‌شود.' : 'Voice input is unavailable in this browser.');
  };

  const handleAiExtract = async () => {
    if (!title.trim() || aiExtracting) return;
    setError('');
    setAiExtracting(true);
    try {
      const resp = await fetch('/api/ai/capture', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Dayline',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          text: title.trim(),
          language: lang,
          todayIso: today,
          primaryCalendar: calSys,
          defaultCurrency: store.moneySettings.currency,
          projects: store.projects
            .filter((p) => !p.deletedAt && !p.archivedAt)
            .slice(0, 30)
            .map((p) => ({ id: p.id, title: p.title })),
          tags: store.tags
            .filter((t) => !t.deletedAt)
            .slice(0, 30)
            .map((t) => ({ id: t.id, name: t.name })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || (isFa ? 'استخراج هوشمند انجام نشد.' : 'AI extraction failed.'));
        return;
      }
      setAiSummary(data.summary || '');
      setAiItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      setError(isFa ? 'اتصال به سرویس هوش مصنوعی برقرار نشد.' : 'Could not reach AI Smart Capture service.');
    } finally {
      setAiExtracting(false);
    }
  };

  const handleSaveAiItems = () => {
    if (aiItems.length === 0) return;
    const mapped: ParsedQuickCapture[] = aiItems.map((it) => ({
      raw: it.title,
      title: it.title,
      kind: it.entityType === 'appointment' ? 'appointment' : it.entityType === 'note' ? 'note' : 'task',
      entityType: it.entityType,
      scheduledDate: it.scheduledDate,
      startTime: it.startTime,
      endTime: it.endTime,
      estimatedMinutes: it.estimatedMinutes,
      priority: it.priority,
      projectId: it.projectId,
      projectName: it.projectName,
      matchedTagIds: [],
      tagNames: it.tagNames,
      amount: it.amount,
      currency: store.moneySettings.currency,
      categoryHint: it.category,
      waterMl: it.waterMl,
      recurrence: null,
      reminderMinutesBefore: null,
      confidence: 0.9,
      detectedChips: [],
    }));
    captureBatchItems(mapped, {
      scheduledDate,
      projectId: projectId || null,
      priority,
      tagIds: selectedTagIds,
    });
    triggerHaptic();
    resetDraft(false);
    setQuickAddOpen(false);
  };

  const handleQuickLogWater = (ml: number) => {
    logWater(ml, scheduledDate ?? today, title.trim() || (isFa ? 'آب روزانه' : 'Water intake'));
    recordQuickAddShortcutUsage('water');
    triggerHaptic();
    resetDraft(false);
    setQuickAddOpen(false);
  };

  const performSave = (continuous: boolean) => {
    setError('');
    const dateVal = scheduledDate ?? today;

    // Resolve final fields, seamlessly folding NLP parsed results without overriding manual picks
    let finalType = entityType;
    let finalTitle = title.trim();
    let finalDate = scheduledDate;
    let finalBucket = bucket;
    let finalStart = startTime;
    let finalEnd = endTime;
    let finalEst = estimatedMinutes;
    let finalPrio = priority;
    let finalProjectId = projectId;
    const tagSet = new Set(selectedTagIds);
    let finalReminders = [...reminders];
    let finalRecurrence = recurrence;
    let finalAmount = Number(moneyAmount) || 0;
    let finalCategory = moneyCategory.trim();
    let finalWaterMl = waterMl;

    if (parsedCapture && (entityType === 'task' || entityType === 'appointment' || entityType === 'note')) {
      finalTitle = parsedCapture.title || finalTitle;

      if (!manualTypeTouched) {
        if (parsedCapture.entityType === 'appointment') finalType = 'appointment';
        else if (parsedCapture.entityType === 'note') finalType = 'note';
        else if (parsedCapture.entityType === 'expense' && parsedCapture.amount !== null) finalType = 'expense';
        else if (parsedCapture.entityType === 'income' && parsedCapture.amount !== null) finalType = 'income';
        else if (parsedCapture.entityType === 'water' && parsedCapture.waterMl !== null) finalType = 'water';
      }
      if (!manualDateTouched && parsedCapture.scheduledDate) {
        finalDate = parsedCapture.scheduledDate;
        finalBucket = 'active';
      }
      if (!manualTimeTouched) {
        if (parsedCapture.startTime) finalStart = parsedCapture.startTime;
        if (parsedCapture.endTime) finalEnd = parsedCapture.endTime;
        if (parsedCapture.estimatedMinutes) finalEst = parsedCapture.estimatedMinutes;
      }
      if (!manualPriorityTouched && parsedCapture.priority) {
        finalPrio = parsedCapture.priority;
      }
      if (!manualProjectTouched && parsedCapture.projectId) {
        finalProjectId = parsedCapture.projectId;
      }
      if (!manualTagsTouched) {
        parsedCapture.matchedTagIds.forEach((tid) => tagSet.add(tid));
        parsedCapture.tagNames.forEach((tn) => {
          const existing = store.tags.find(
            (t) => !t.deletedAt && t.name.trim().toLowerCase() === tn.toLowerCase()
          );
          if (existing) {
            tagSet.add(existing.id);
          } else {
            const created = createTag(tn, null);
            if (created) tagSet.add(created.id);
          }
        });
      }
      if (parsedCapture.reminderMinutesBefore !== null && finalReminders.length === 0) {
        finalReminders = [`-${parsedCapture.reminderMinutesBefore}m`];
      }
      if (!finalRecurrence && parsedCapture.recurrence) {
        finalRecurrence = {
          type: parsedCapture.recurrence.type,
          interval: parsedCapture.recurrence.interval,
          daysOfWeek: parsedCapture.recurrence.daysOfWeek,
          endCondition: parsedCapture.recurrence.endCondition,
          endDate: parsedCapture.recurrence.endDate ?? null,
          afterWeeks: parsedCapture.recurrence.afterWeeks ?? 8,
          afterCount: parsedCapture.recurrence.afterCount ?? 10,
          calendarSystem: parsedCapture.recurrence.calendarSystem ?? calSys,
        };
      }
      if (parsedCapture.amount !== null && !moneyAmount) {
        finalAmount = parsedCapture.amount;
      }
      if (parsedCapture.categoryHint && moneyCategory === 'General') {
        finalCategory = parsedCapture.categoryHint;
      }
      if (parsedCapture.waterMl !== null) {
        finalWaterMl = parsedCapture.waterMl;
      }
    }

    const canSkipTitle = finalType === 'cycle' || finalType === 'water' || finalType === 'focus';
    if (!canSkipTitle && !finalTitle) {
      setError(isFa ? 'لطفاً عنوان را وارد کنید.' : 'Please enter a title.');
      return;
    }

    const finalTagIds = Array.from(tagSet);

    if (finalType === 'task' || finalType === 'appointment' || finalType === 'note') {
      const kindVal: 'task' | 'appointment' | 'note' =
        finalType === 'appointment' ? 'appointment' : finalType === 'note' ? 'note' : 'task';
      if (kindVal !== 'note' && finalRecurrence) {
        createRecurrenceSeries({
          title: finalTitle,
          type: finalRecurrence.type,
          interval: finalRecurrence.interval,
          daysOfWeek: finalRecurrence.daysOfWeek,
          calendarSystem: finalRecurrence.calendarSystem ?? calSys,
          startDate: finalDate ?? today,
          endCondition: finalRecurrence.endCondition,
          endDate: finalRecurrence.endDate ?? undefined,
          afterWeeks: finalRecurrence.afterWeeks ?? undefined,
          afterCount: finalRecurrence.afterCount ?? undefined,
          startTime: finalStart || null,
          endTime: finalEnd || null,
          estimatedMinutes: finalEst,
          priority: finalPrio,
          isImportant: finalPrio === 'high' || finalPrio === 'urgent',
          isUrgent: finalPrio === 'urgent',
          projectId: finalProjectId || null,
          kind: kindVal,
          tagIds: finalTagIds,
          reminderTime: null,
          reminders: finalReminders.length > 0 ? finalReminders : undefined,
        });
      } else {
        const created = createTask({
          title: finalTitle,
          notes: notesText.trim(),
          scheduledDate: finalBucket === 'active' ? finalDate : null,
          deadline,
          isHardDeadline,
          planId: planId || null,
          startTime: finalStart || null,
          endTime: finalEnd || null,
          estimatedMinutes: kindVal === 'note' ? 0 : finalEst,
          priority: kindVal === 'note' ? 'none' : finalPrio,
          isImportant: finalPrio === 'high' || finalPrio === 'urgent',
          isUrgent: finalPrio === 'urgent',
          isMainThree: kindVal === 'note' ? false : isMainThree,
          projectId: finalProjectId || null,
          kind: kindVal,
          bucket: finalBucket,
          tagIds: finalTagIds,
          reminders: finalReminders.length > 0 ? finalReminders : undefined,
          links,
          protected: kindVal === 'appointment' || isHardDeadline,
        });
        subtaskDrafts.forEach((st) => {
          if (st.title.trim()) addSubtask(created.id, st.title.trim(), st.minutes);
        });
      }
    } else if (finalType === 'expense' || finalType === 'income') {
      addMoneyEntry({
        kind: finalType === 'income' ? 'income' : 'variable',
        title: finalTitle,
        amount: Math.max(0, finalAmount),
        currency: store.moneySettings.currency,
        category: finalCategory || (finalType === 'income' ? 'Income' : 'General'),
        date: finalDate ?? dateVal,
        dueDate: null,
        confirmed: true,
        accountId: moneyAccountId || null,
        toAccountId: null,
        projectId: finalProjectId || null,
        tagIds: finalTagIds,
        receiptDataUrl: null,
        receiptName: null,
        recurringMonthly: false,
      });
    } else if (finalType === 'water') {
      logWater(finalWaterMl, finalDate ?? dateVal, finalTitle || (isFa ? 'آب روزانه' : 'Water intake'));
    } else if (finalType === 'focus') {
      const linkedTask = focusTaskId
        ? store.tasks.find((tk) => tk.id === focusTaskId && !tk.deletedAt)
        : null;
      const focusTitle = finalTitle || linkedTask?.title || null;
      if (focusModeAction === 'start_timer') {
        startFocusTimer({
          mode: focusWorkMinutes === 25 ? 'standard' : 'custom',
          workMinutes: focusWorkMinutes,
          breakMinutes: focusBreakMinutes,
          taskId: linkedTask?.id ?? null,
          taskTitle: focusTitle,
          phase: 'work',
        });
      } else {
        const endIso = new Date().toISOString();
        const startIso = new Date(Date.now() - focusWorkMinutes * 60_000).toISOString();
        recordFocusSession({
          taskId: linkedTask?.id ?? null,
          taskTitle: focusTitle,
          durationMinutes: focusWorkMinutes,
          startedAt: startIso,
          endedAt: endIso,
          completed: true,
        });
      }
    } else if (finalType === 'project') {
      createProject({
        title: finalTitle,
        priority: finalPrio,
        startDate: finalDate ?? dateVal,
        deadline,
        tagIds: finalTagIds,
      });
    } else if (finalType === 'goal') {
      createPlan({
        level: planLevel,
        parentId: planId || null,
        title: finalTitle,
        description: notesText.trim(),
        goalIds: [],
        startDate: finalDate ?? dateVal,
        endDate: deadline && deadline >= (finalDate ?? dateVal) ? deadline : (finalDate ?? dateVal),
        deadline,
        calendarSystem: calSys,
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
        tagIds: finalTagIds,
        notes: notesText.trim(),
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
        notes: notesText.trim(),
        active: true,
        protected: true,
        color: '#2D7A67',
        tagIds: finalTagIds,
      });
    } else if (finalType === 'exercise') {
      createExerciseLog({
        date: finalDate ?? dateVal,
        activityType: finalTitle,
        durationMinutes: Math.max(1, exerciseMinutes),
        intensity: exerciseIntensity,
        distanceKm: null,
        calories: null,
        notes: notesText.trim(),
        source: 'manual',
      });
    } else if (finalType === 'cycle') {
      createMenstrualCycle({
        startDate: finalDate ?? dateVal,
        endDate: cycleEndDate && cycleEndDate >= (finalDate ?? dateVal) ? cycleEndDate : null,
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
        targetValue:
          habitType === 'duration'
            ? Math.max(5, habitTargetValue)
            : habitType === 'numeric'
              ? Math.max(1, habitTargetValue)
              : 1,
        unit: habitType === 'duration' ? (isFa ? 'دقیقه' : 'min') : '',
        tagIds: finalTagIds,
      });
    } else if (finalType === 'list') {
      const parsedListItems = listItemsText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line, idx) => ({
          id: `item-${Date.now()}-${idx}`,
          title: line,
          section: 'General',
          checked: false,
          promotedTaskId: null,
        }));
      createReusableList({
        title: finalTitle,
        kind: listKind,
        icon: 'list',
        color: '#193B60',
        items: parsedListItems,
        tagIds: finalTagIds,
      });
    }

    recordQuickAddShortcutUsage(finalType);
    triggerHaptic();

    if (continuous) {
      resetDraft(true);
      setSavedFeedback(isFa ? 'ثبت شد ✓ بعدی را بنویسید' : 'Saved ✓ Ready for next');
      window.setTimeout(() => {
        setSavedFeedback('');
        inputRef.current?.focus();
      }, 1500);
    } else {
      resetDraft(false);
      setPlanId(null);
      setQuickAddSubpanel(null);
      setQuickAddOpen(false);
    }
  };

  const titlePlaceholder = (() => {
    switch (entityType) {
      case 'appointment':
        return isFa ? 'عنوان رویداد و زمان (مثلاً جلسه تیم فردا ساعت ۱۰)...' : 'Event & time (e.g. Team sync tomorrow 10am)...';
      case 'note':
        return isFa ? 'یادداشت سریع...' : 'Quick note headline...';
      case 'expense':
        return isFa ? 'عنوان هزینه (مثلاً قهوه یا خرید)...' : 'Expense title (e.g. Coffee, Groceries)...';
      case 'income':
        return isFa ? 'عنوان درآمد (مثلاً حقوق)...' : 'Income source...';
      case 'water':
        return isFa ? 'یادداشت اختیاری برای آب...' : 'Optional hydration note...';
      case 'focus':
        return isFa ? 'عنوان جلسه تمرکز (اختیاری)...' : 'Focus session label (optional)...';
      case 'project':
        return isFa ? 'عنوان پروژه جدید...' : 'Project title...';
      case 'goal':
        return isFa ? 'عنوان هدف یا برنامه...' : 'Goal or plan title...';
      case 'class':
        return isFa ? 'نام درس یا کلاس...' : 'Course or class name...';
      case 'medication':
        return isFa ? 'نام دارو یا مکمل...' : 'Medication or supplement name...';
      case 'exercise':
        return isFa ? 'نوع ورزش (مثلاً دویدن)...' : 'Workout type (e.g. Running, Yoga)...';
      case 'cycle':
        return isFa ? 'یادداشت کوتاه چرخه (اختیاری)...' : 'Optional cycle note...';
      case 'habit':
        return isFa ? 'نام عادت...' : 'Habit title...';
      case 'list':
        return isFa ? 'عنوان لیست...' : 'List title...';
      default:
        return isFa
          ? 'کار بعدی چیه؟ (مثلاً گزارش فردا ۱۰ صبح !بالا #کار)'
          : 'What needs doing? (e.g. Review draft tomorrow 10am !high #work)';
    }
  })();

  const isTaskLike = entityType === 'task' || entityType === 'appointment' || entityType === 'note';
  const activeProject = projectId ? store.projects.find((p) => p.id === projectId && !p.deletedAt) : null;
  const activeTypeMeta = QUICK_ADD_TYPE_META[entityType];
  const isSecondaryType = !HEADER_PRIMARY_TYPES.includes(entityType);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'ثبت سریع هوشمند' : 'Quick Capture'}
      data-testid="universal-quick-add"
      onClick={(e) => {
        if (e.target === e.currentTarget) setQuickAddOpen(false);
      }}
    >
      <div
        dir={isFa ? 'rtl' : 'ltr'}
        className={`w-full max-w-xl rounded-t-3xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] shadow-xl flex flex-col transition-all ${
          expandedSheet ? 'max-h-[94vh]' : 'max-h-[88vh]'
        }`}
      >
        {/* Mobile Drag Handle */}
        <div
          className="sm:hidden flex justify-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing touch-none"
          onTouchStart={(e) => {
            touchStartYRef.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchEnd={(e) => {
            const startY = touchStartYRef.current;
            const endY = e.changedTouches[0]?.clientY ?? null;
            touchStartYRef.current = null;
            if (startY === null || endY === null) return;
            const dy = endY - startY;
            if (dy > 70) setQuickAddOpen(false);
            else if (dy < -55) setExpandedSheet(true);
          }}
        >
          <span className="w-10 h-1 rounded-full bg-[var(--dl-border)]" />
        </div>

        {/* Sheet Header */}
        <div className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-[var(--dl-border-soft)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold text-[var(--dl-ink)] truncate">
              {isFa ? 'ثبت سریع' : 'Quick Capture'}
            </span>
            {savedFeedback && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold"
                data-testid="quick-saved-feedback"
              >
                <Check className="w-3 h-3" />
                <span>{savedFeedback}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setQuickAddSubpanel(subpanelMode === 'templates' ? null : 'templates')}
              aria-label={isFa ? 'قالب‌های آماده' : 'Templates'}
              data-testid="quick-open-templates"
              className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                subpanelMode === 'templates'
                  ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                  : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">{isFa ? 'قالب‌ها' : 'Templates'}</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickAddSubpanel(subpanelMode === 'batch' ? null : 'batch')}
              aria-label={isFa ? 'ثبت گروهی' : 'Batch capture'}
              data-testid="quick-open-batch"
              className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                subpanelMode === 'batch'
                  ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                  : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">{isFa ? 'گروهی' : 'Batch'}</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              aria-label={isFa ? 'بستن پنجره' : 'Close Quick Add'}
              className="min-h-[36px] min-w-[36px] rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {subpanelMode === 'templates' ? (
            <QuickTemplatesDrawer
              targetDateIso={scheduledDate ?? today}
              onBack={() => setQuickAddSubpanel(null)}
              onApplied={() => {
                triggerHaptic();
                setQuickAddSubpanel(null);
                setQuickAddOpen(false);
              }}
            />
          ) : subpanelMode === 'batch' ? (
            <BatchCaptureView
              defaultDate={scheduledDate ?? today}
              defaultProjectId={projectId}
              defaultPriority={priority}
              defaultTagIds={selectedTagIds}
              onBack={() => setQuickAddSubpanel(null)}
              onComplete={() => {
                setQuickAddSubpanel(null);
                setQuickAddOpen(false);
              }}
            />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                performSave(false);
              }}
              className="space-y-3.5"
            >
              {/* Primary Type Switcher + All Types Popover */}
              <div className="relative">
                <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1">
                  {HEADER_PRIMARY_TYPES.map((typeId) => {
                    const meta = QUICK_ADD_TYPE_META[typeId];
                    const Icon = meta.icon;
                    const active = entityType === typeId;
                    return (
                      <button
                        key={typeId}
                        type="button"
                        onClick={() => {
                          setEntityType(typeId);
                          setManualTypeTouched(true);
                          setAllTypesOpen(false);
                          window.setTimeout(() => inputRef.current?.focus(), 10);
                        }}
                        className={`flex-1 min-w-[58px] min-h-[34px] px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs'
                            : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{isFa ? meta.fa : meta.en}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setAllTypesOpen((v) => !v)}
                    aria-expanded={allTypesOpen}
                    data-testid="quick-all-types-btn"
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap ${
                      isSecondaryType || allTypesOpen
                        ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                        : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                    }`}
                  >
                    <span>{isSecondaryType ? (isFa ? activeTypeMeta.fa : activeTypeMeta.en) : isFa ? 'همه' : 'More'}</span>
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>

                {allTypesOpen && (
                  <div
                    className="mt-2 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-2.5 shadow-lg grid grid-cols-3 sm:grid-cols-5 gap-1.5"
                    data-testid="quick-all-types-grid"
                  >
                    {ALL_TYPES_ORDER.map((typeId) => {
                      const meta = QUICK_ADD_TYPE_META[typeId];
                      const Icon = meta.icon;
                      const active = entityType === typeId;
                      return (
                        <button
                          key={typeId}
                          type="button"
                          onClick={() => {
                            setEntityType(typeId);
                            setManualTypeTouched(true);
                            setAllTypesOpen(false);
                            setActivePicker('none');
                            window.setTimeout(() => inputRef.current?.focus(), 10);
                          }}
                          className={`min-h-[42px] px-2 py-1.5 rounded-xl border text-[11px] font-medium flex flex-col items-center justify-center gap-1 transition-colors ${
                            active
                              ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                              : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] hover:border-[var(--dl-brand)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span className="truncate max-w-full">{isFa ? meta.fa : meta.en}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {linkedPlan && (entityType === 'task' || entityType === 'appointment' || entityType === 'goal') && (
                <div className="flex items-center justify-between rounded-xl border border-[var(--dl-border)] bg-[var(--dl-brand-tint)] px-3 py-1.5 text-xs text-[var(--dl-primary-text)]">
                  <span className="truncate font-medium">↳ {linkedPlan.title}</span>
                  <button
                    type="button"
                    onClick={() => setPlanId(null)}
                    aria-label="Unlink plan"
                    className="ms-2 font-bold hover:opacity-75"
                  >
                    ×
                  </button>
                </div>
              )}

              {/* Primary Input Box */}
              <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-2.5 focus-within:border-[var(--dl-brand)] transition-colors space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    id="quick-title"
                    data-testid="quick-capture-input"
                    type="text"
                    dir="auto"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={titlePlaceholder}
                    className="flex-1 bg-transparent px-1.5 py-1 text-sm sm:text-base font-medium text-[var(--dl-ink)] placeholder:text-[var(--dl-ink-subtle)] focus:outline-none"
                  />

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      title={isFa ? 'چسباندن از کلیپ‌بورد' : 'Paste from clipboard'}
                      aria-label={isFa ? 'چسباندن' : 'Paste'}
                      className="min-h-[36px] min-w-[36px] rounded-xl text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] hover:bg-[var(--dl-surface)] flex items-center justify-center"
                    >
                      <ClipboardPaste className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleVoice}
                      disabled={transcribing}
                      title={isFa ? 'ورودی صوتی' : 'Voice dictation'}
                      aria-label={isFa ? 'ورودی صوتی' : 'Voice capture'}
                      className={`min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center ${
                        recording
                          ? 'bg-red-500/15 text-red-600 dark:text-red-400 animate-pulse'
                          : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] hover:bg-[var(--dl-surface)]'
                      }`}
                    >
                      {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                    {(qaPrefs?.aiSmartCaptureEnabled ?? true) && title.trim().length >= 6 && (
                      <button
                        type="button"
                        onClick={handleAiExtract}
                        disabled={aiExtracting}
                        title={isFa ? 'استخراج هوشمند با هوش مصنوعی' : 'AI Smart Extract'}
                        aria-label={isFa ? 'استخراج هوشمند' : 'AI Extract'}
                        data-testid="quick-ai-extract-btn"
                        className="min-h-[36px] px-2.5 rounded-xl bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {aiExtracting ? (isFa ? 'در حال تحلیل...' : 'Parsing...') : 'AI'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live NLP Detected Chips */}
                {parsedCapture && (
                  <div
                    className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[var(--dl-border-soft)]"
                    data-testid="quick-nlp-chips"
                  >
                    <span className="text-[10px] font-semibold text-[var(--dl-primary-text)] px-1">
                      {isFa ? 'تشخیص هوشمند:' : 'Detected:'}
                    </span>
                    {parsedCapture.detectedChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          if (chip.field === 'date' || chip.field === 'time' || chip.field === 'duration') {
                            setActivePicker('datetime');
                          } else if (chip.field === 'priority') {
                            setActivePicker('priority');
                          } else if (chip.field === 'project' || chip.field === 'tag') {
                            setActivePicker('project');
                          } else if (chip.field === 'recurrence') {
                            setActivePicker('repeat');
                          } else if (chip.field === 'reminder') {
                            setActivePicker('reminder');
                          } else if (chip.field === 'type') {
                            if (
                              parsedCapture.entityType === 'appointment' ||
                              parsedCapture.entityType === 'note' ||
                              parsedCapture.entityType === 'expense' ||
                              parsedCapture.entityType === 'income' ||
                              parsedCapture.entityType === 'water' ||
                              parsedCapture.entityType === 'habit'
                            ) {
                              setEntityType(parsedCapture.entityType);
                              setManualTypeTouched(true);
                            }
                          }
                        }}
                        className="px-2 py-0.5 rounded-lg bg-[var(--dl-surface)] border border-[var(--dl-border)] text-[11px] font-medium text-[var(--dl-ink)] hover:border-[var(--dl-brand)] tabular-nums"
                      >
                        {formatDigits(chip.label, digits)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setNlpDismissed(true)}
                      aria-label={isFa ? 'نادیده گرفتن تشخیص خودکار' : 'Dismiss auto-detection'}
                      className="ms-auto text-[10px] text-[var(--dl-ink-subtle)] hover:text-[var(--dl-ink)] px-1"
                    >
                      {isFa ? 'متن خام' : 'Keep raw'}
                    </button>
                  </div>
                )}
              </div>

              {error && (
                <p className="text-xs font-medium text-[var(--dl-danger)] px-1" role="alert">
                  {error}
                </p>
              )}

              {/* AI Multi-Item Extraction Preview */}
              {aiItems.length > 0 && (
                <div
                  className="rounded-2xl border border-[var(--dl-brand)]/40 bg-[var(--dl-brand-tint)]/45 p-3 space-y-2"
                  data-testid="quick-ai-preview"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--dl-ink)] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
                      <span>{aiSummary || (isFa ? 'آیتم‌های استخراج‌شده' : 'Extracted items')}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAiItems([])}
                        className="text-xs text-[var(--dl-ink-muted)] px-2 py-1"
                      >
                        {isFa ? 'لغو' : 'Dismiss'}
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveAiItems}
                        className="min-h-[30px] px-3 rounded-lg bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
                      >
                        {isFa
                          ? `ثبت همه (${formatDigits(aiItems.length, digits)})`
                          : `Save All (${aiItems.length})`}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    {aiItems.map((it) => (
                      <div
                        key={it.id}
                        className="rounded-xl bg-[var(--dl-surface)] border border-[var(--dl-border-soft)] px-2.5 py-1.5 text-xs flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-[var(--dl-ink)] truncate">{it.title}</span>
                        <span className="text-[10px] text-[var(--dl-ink-muted)] shrink-0">
                          {QUICK_ADD_TYPE_META[it.entityType]?.[isFa ? 'fa' : 'en'] ?? it.entityType}
                          {it.scheduledDate ? ` · ${it.scheduledDate}` : ''}
                          {it.startTime ? ` · ${it.startTime}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Note body */}
              {entityType === 'note' && (
                <textarea
                  rows={3}
                  dir="auto"
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  placeholder={isFa ? 'متن یادداشت...' : 'Write your note...'}
                  className="w-full rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--dl-ink)] placeholder:text-[var(--dl-ink-subtle)] focus:border-[var(--dl-brand)] focus:outline-none"
                />
              )}

              {/* One-Hand Thumb Action Bar for Task / Appointment / Note */}
              {isTaskLike && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActivePicker((p) => (p === 'datetime' ? 'none' : 'datetime'))}
                      data-testid="quick-toolbar-datetime"
                      className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                        activePicker === 'datetime' || scheduledDate || startTime
                          ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                      }`}
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>
                        {scheduledDate
                          ? `${formatDateLabel(scheduledDate, calSys, digits, false, lang)}${startTime ? ` · ${formatDigits(startTime, digits)}` : ''}`
                          : isFa
                            ? 'تاریخ و ساعت'
                            : 'Date & Time'}
                      </span>
                    </button>

                    {entityType !== 'note' && (
                      <button
                        type="button"
                        onClick={() => setActivePicker((p) => (p === 'repeat' ? 'none' : 'repeat'))}
                        data-testid="quick-toolbar-repeat"
                        className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                          activePicker === 'repeat' || recurrence
                            ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                            : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                        }`}
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>
                          {recurrence
                            ? formatDigits(formatRecurrenceSummary(recurrence, lang, digits, firstWd), digits)
                            : isFa
                              ? 'تکرار'
                              : 'Repeat'}
                        </span>
                      </button>
                    )}

                    {entityType !== 'note' && (
                      <button
                        type="button"
                        onClick={() => setActivePicker((p) => (p === 'priority' ? 'none' : 'priority'))}
                        data-testid="quick-toolbar-priority"
                        className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                          activePicker === 'priority' || priority !== 'medium'
                            ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                            : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>
                          {priority === 'urgent'
                            ? isFa ? 'فوری' : 'Urgent'
                            : priority === 'high'
                              ? isFa ? 'بالا' : 'High'
                              : priority === 'low'
                                ? isFa ? 'کم' : 'Low'
                                : priority === 'none'
                                  ? isFa ? 'عادی' : 'None'
                                  : isFa ? 'متوسط' : 'Moderate'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActivePicker((p) => (p === 'project' ? 'none' : 'project'))}
                      data-testid="quick-toolbar-project"
                      className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                        activePicker === 'project' || activeProject || selectedTagIds.length > 0
                          ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                      }`}
                    >
                      <FolderKanban className="w-3.5 h-3.5" />
                      <span>
                        {activeProject
                          ? activeProject.title
                          : selectedTagIds.length > 0
                            ? `${formatDigits(selectedTagIds.length, digits)} #`
                            : isFa
                              ? 'پروژه / برچسب'
                              : 'Project / Tags'}
                      </span>
                    </button>

                    {entityType !== 'note' && (
                      <button
                        type="button"
                        onClick={() => setActivePicker((p) => (p === 'reminder' ? 'none' : 'reminder'))}
                        data-testid="quick-toolbar-reminder"
                        className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                          activePicker === 'reminder' || reminders.length > 0
                            ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                            : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>
                          {reminders.length > 0
                            ? `${formatDigits(reminders.length, digits)} ${isFa ? 'یادآور' : 'rem'}`
                            : isFa
                              ? 'یادآور'
                              : 'Remind'}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Inline Picker Drawers */}
                  {activePicker === 'datetime' && (
                    <QuickDateTimePicker
                      store={store}
                      scheduledDate={scheduledDate}
                      onChangeDate={(d) => {
                        setScheduledDate(d);
                        setManualDateTouched(true);
                        if (d && bucket === 'inbox') setBucket('active');
                      }}
                      startTime={startTime}
                      onChangeStartTime={(t) => {
                        setStartTime(t);
                        setManualTimeTouched(true);
                      }}
                      endTime={endTime}
                      onChangeEndTime={(t) => {
                        setEndTime(t);
                        setManualTimeTouched(true);
                      }}
                      estimatedMinutes={estimatedMinutes}
                      onChangeEstimatedMinutes={(m) => {
                        setEstimatedMinutes(m);
                        setManualTimeTouched(true);
                      }}
                      onClose={() => setActivePicker('none')}
                    />
                  )}

                  {activePicker === 'repeat' && (
                    <QuickRepeatPicker
                      value={recurrence}
                      onChange={setRecurrence}
                      startDate={scheduledDate}
                      lang={lang}
                      digitStyle={digits}
                      calendarSystem={calSys}
                      firstDayOfWeek={firstWd}
                      onClose={() => setActivePicker('none')}
                    />
                  )}

                  {activePicker === 'priority' && (
                    <QuickPriorityPicker
                      value={priority}
                      onChange={(p) => {
                        setPriority(p);
                        setManualPriorityTouched(true);
                      }}
                      lang={lang}
                      onClose={() => setActivePicker('none')}
                    />
                  )}

                  {activePicker === 'project' && (
                    <QuickProjectTagPicker
                      projects={store.projects}
                      tags={store.tags}
                      projectId={projectId}
                      onChangeProjectId={(id) => {
                        setProjectId(id);
                        setManualProjectTouched(true);
                      }}
                      selectedTagIds={selectedTagIds}
                      onChangeTagIds={(ids) => {
                        setSelectedTagIds(ids);
                        setManualTagsTouched(true);
                      }}
                      onCreateTag={(name) => createTag(name, null)}
                      lang={lang}
                      onClose={() => setActivePicker('none')}
                    />
                  )}

                  {activePicker === 'reminder' && (
                    <QuickReminderPicker
                      reminders={reminders}
                      onChange={setReminders}
                      lang={lang}
                      onClose={() => setActivePicker('none')}
                    />
                  )}

                  {/* Progressive More Details Toggle */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowMoreDetails((v) => !v)}
                      data-testid="quick-more-details-btn"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] py-1"
                    >
                      {showMoreDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>{isFa ? 'جزئیات بیشتر (زیرکارها، یادداشت، سررسید)' : 'More details (subtasks, notes, deadline)'}</span>
                    </button>

                    {showMoreDetails && (
                      <div className="mt-2 rounded-2xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                              {isFa ? 'باکس / وضعیت' : 'Bucket'}
                            </label>
                            <select
                              value={bucket}
                              onChange={(e) => setBucket(e.target.value as TaskBucket)}
                              className="w-full min-h-[40px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 text-xs text-[var(--dl-ink)]"
                            >
                              <option value="active">{isFa ? 'برنامه فعال' : 'Active schedule'}</option>
                              <option value="inbox">{isFa ? 'صندوق ورودی' : 'Inbox'}</option>
                              <option value="someday">{isFa ? 'بعداً / شاید' : 'Someday'}</option>
                              <option value="waiting">{isFa ? 'در انتظار' : 'Waiting'}</option>
                            </select>
                          </div>
                          <DualDatePicker
                            id="quick-deadline-picker"
                            label={isFa ? 'سررسید (اختیاری)' : 'Deadline (optional)'}
                            value={deadline}
                            onChange={setDeadline}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          {deadline && (
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isHardDeadline}
                                onChange={(e) => setIsHardDeadline(e.target.checked)}
                                className="h-4 w-4 accent-[var(--dl-brand)]"
                              />
                              <span>{isFa ? 'سررسید قطعی (محافظت‌شده)' : 'Hard deadline (protected)'}</span>
                            </label>
                          )}
                          {entityType !== 'note' && (
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isMainThree}
                                onChange={(e) => setIsMainThree(e.target.checked)}
                                className="h-4 w-4 accent-[var(--dl-brand)]"
                              />
                              <span>{isFa ? 'افزودن به ۳ کار اصلی امروز' : 'Pin to Today Main 3'}</span>
                            </label>
                          )}
                        </div>

                        {entityType !== 'note' && (
                          <div>
                            <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                              {isFa ? 'یادداشت / توضیحات' : 'Notes'}
                            </label>
                            <textarea
                              rows={2}
                              dir="auto"
                              value={notesText}
                              onChange={(e) => setNotesText(e.target.value)}
                              placeholder={isFa ? 'توضیحات تکمیلی...' : 'Extra details...'}
                              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink)]"
                            />
                          </div>
                        )}

                        {entityType !== 'note' && (
                          <div className="space-y-1.5">
                            <span className="block text-xs font-medium text-[var(--dl-ink-muted)]">
                              {isFa ? 'زیرکارها' : 'Subtasks'}
                            </span>
                            {subtaskDrafts.map((st) => (
                              <div key={st.id} className="flex items-center gap-2 text-xs">
                                <span className="flex-1 rounded-lg bg-[var(--dl-surface)] border border-[var(--dl-border-soft)] px-2.5 py-1.5 text-[var(--dl-ink)]">
                                  {st.title}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSubtaskDrafts((prev) => prev.filter((x) => x.id !== st.id))}
                                  aria-label="Remove subtask"
                                  className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={newSubtaskTitle}
                                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && newSubtaskTitle.trim()) {
                                    e.preventDefault();
                                    setSubtaskDrafts((prev) => [
                                      ...prev,
                                      { id: `sub-${Date.now()}`, title: newSubtaskTitle.trim(), minutes: 15 },
                                    ]);
                                    setNewSubtaskTitle('');
                                  }
                                }}
                                placeholder={isFa ? 'افزودن زیرکار...' : 'Add subtask...'}
                                className="flex-1 min-h-[34px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs text-[var(--dl-ink)]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newSubtaskTitle.trim()) return;
                                  setSubtaskDrafts((prev) => [
                                    ...prev,
                                    { id: `sub-${Date.now()}`, title: newSubtaskTitle.trim(), minutes: 15 },
                                  ]);
                                  setNewSubtaskTitle('');
                                }}
                                className="min-h-[34px] px-2.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-xs font-medium text-[var(--dl-ink)] inline-flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{isFa ? 'افزودن' : 'Add'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {entityType !== 'note' && (
                          <div className="space-y-1.5">
                            <span className="block text-xs font-medium text-[var(--dl-ink-muted)] flex items-center gap-1">
                              <Link2 className="w-3 h-3" />
                              <span>{isFa ? 'پیوندها' : 'Links'}</span>
                            </span>
                            {links.map((lk) => (
                              <div key={lk.id} className="flex items-center gap-2 text-xs">
                                <span className="flex-1 truncate rounded-lg bg-[var(--dl-surface)] border border-[var(--dl-border-soft)] px-2.5 py-1.5 text-[var(--dl-ink)]">
                                  {lk.label} ({lk.url})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setLinks((prev) => prev.filter((x) => x.id !== lk.id))}
                                  aria-label="Remove link"
                                  className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                              <input
                                type="text"
                                value={newLinkLabel}
                                onChange={(e) => setNewLinkLabel(e.target.value)}
                                placeholder={isFa ? 'عنوان لینک' : 'Label'}
                                className="min-h-[34px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs text-[var(--dl-ink)]"
                              />
                              <input
                                type="url"
                                dir="ltr"
                                value={newLinkUrl}
                                onChange={(e) => setNewLinkUrl(e.target.value)}
                                placeholder="https://..."
                                className="min-h-[34px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs text-[var(--dl-ink)]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newLinkUrl.trim()) return;
                                  setLinks((prev) => [
                                    ...prev,
                                    {
                                      id: `lnk-${Date.now()}`,
                                      label: newLinkLabel.trim() || newLinkUrl.trim(),
                                      url: newLinkUrl.trim(),
                                    },
                                  ]);
                                  setNewLinkLabel('');
                                  setNewLinkUrl('');
                                }}
                                className="min-h-[34px] px-2.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-xs font-medium text-[var(--dl-ink)]"
                              >
                                {isFa ? '+ افزودن پیوند' : '+ Add link'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Module-Specific Capture Forms */}
              <ModuleCaptureForms
                entityType={entityType}
                store={store}
                lang={lang}
                today={today}
                scheduledDate={scheduledDate}
                setScheduledDate={(d) => {
                  setScheduledDate(d);
                  setManualDateTouched(true);
                }}
                deadline={deadline}
                setDeadline={setDeadline}
                startTime={startTime}
                setStartTime={(t) => {
                  setStartTime(t);
                  setManualTimeTouched(true);
                }}
                endTime={endTime}
                setEndTime={(t) => {
                  setEndTime(t);
                  setManualTimeTouched(true);
                }}
                priority={priority}
                setPriority={(p) => {
                  setPriority(p);
                  setManualPriorityTouched(true);
                }}
                projectId={projectId}
                setProjectId={(id) => {
                  setProjectId(id);
                  setManualProjectTouched(true);
                }}
                moneyAmount={moneyAmount}
                setMoneyAmount={setMoneyAmount}
                moneyCategory={moneyCategory}
                setMoneyCategory={setMoneyCategory}
                moneyAccountId={moneyAccountId}
                setMoneyAccountId={setMoneyAccountId}
                waterMl={waterMl}
                setWaterMl={setWaterMl}
                todayWaterMl={todayWaterMl}
                onQuickLogWater={handleQuickLogWater}
                focusModeAction={focusModeAction}
                setFocusModeAction={setFocusModeAction}
                focusWorkMinutes={focusWorkMinutes}
                setFocusWorkMinutes={setFocusWorkMinutes}
                focusBreakMinutes={focusBreakMinutes}
                setFocusBreakMinutes={setFocusBreakMinutes}
                focusTaskId={focusTaskId}
                setFocusTaskId={setFocusTaskId}
                planLevel={planLevel}
                setPlanLevel={setPlanLevel}
                classDay={classDay}
                setClassDay={setClassDay}
                classLocation={classLocation}
                setClassLocation={setClassLocation}
                medDosage={medDosage}
                setMedDosage={setMedDosage}
                medTimes={medTimes}
                setMedTimes={setMedTimes}
                medFreq={medFreq}
                setMedFreq={setMedFreq}
                exerciseMinutes={exerciseMinutes}
                setExerciseMinutes={setExerciseMinutes}
                exerciseIntensity={exerciseIntensity}
                setExerciseIntensity={setExerciseIntensity}
                cycleEndDate={cycleEndDate}
                setCycleEndDate={setCycleEndDate}
                cycleFlow={cycleFlow}
                setCycleFlow={setCycleFlow}
                habitFreq={habitFreq}
                setHabitFreq={setHabitFreq}
                habitType={habitType}
                setHabitType={setHabitType}
                habitTargetValue={habitTargetValue}
                setHabitTargetValue={setHabitTargetValue}
                listKind={listKind}
                setListKind={setListKind}
                listItemsText={listItemsText}
                setListItemsText={setListItemsText}
              />

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--dl-border-soft)]">
                {title || notesText || moneyAmount ? (
                  <button
                    type="button"
                    onClick={() => resetDraft(false)}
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
                    className="min-h-[42px] px-3.5 rounded-xl text-sm text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
                  >
                    {isFa ? 'لغو' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => performSave(true)}
                    data-testid="quick-add-next-btn"
                    className="min-h-[42px] px-3.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] hover:border-[var(--dl-brand)] text-xs sm:text-sm font-medium text-[var(--dl-ink)] inline-flex items-center gap-1.5"
                  >
                    <PlusCircle className="w-4 h-4 text-[var(--dl-brand)]" />
                    <span>{isFa ? 'ثبت و بعدی' : 'Add & Next'}</span>
                  </button>
                  <button
                    type="submit"
                    data-testid="quick-save-btn"
                    className="min-h-[42px] px-5 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-sm font-semibold hover:bg-[var(--dl-accent-hover)]"
                  >
                    {entityType === 'focus' && focusModeAction === 'start_timer'
                      ? isFa
                        ? 'شروع تایمر'
                        : 'Start Focus'
                      : isFa
                        ? 'ثبت'
                        : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
