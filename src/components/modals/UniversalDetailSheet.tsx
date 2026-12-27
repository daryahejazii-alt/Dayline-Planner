import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  Maximize2,
  Minimize2,
  Paperclip,
  Plus,
  RotateCcw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useDayline, type DetailEntityKind, type SaveStatus } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, formatMinutesLabel, todayIso } from '../../core/calendar';
import {
  computeHabitStats,
  computePlanRollup,
  computeTaskDurationRollup,
  formatCurrencyAmount,
} from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import type {
  ClassSessionSlot,
  CurrencyCode,
  ExerciseLog,
  Medication,
  MenstrualCycleLog,
  MoneyEntry,
  PlanLevel,
  Priority,
  Project,
  Task,
  TaskBucket,
} from '../../schema/dayline';
import { DualDatePicker } from '../shared/DualDatePicker';

const SYMPTOM_CHIPS = [
  { id: 'cramps', en: 'Cramps', fa: 'درد شکمی' },
  { id: 'fatigue', en: 'Fatigue', fa: 'خستگی' },
  { id: 'headache', en: 'Headache', fa: 'سردرد' },
  { id: 'mood', en: 'Mood shift', fa: 'تغییر خلق' },
  { id: 'bloating', en: 'Bloating', fa: 'نفخ' },
  { id: 'backache', en: 'Backache', fa: 'کمردرد' },
];

const CURRENCY_OPTIONS: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'TOMAN', 'IRT', 'IRR', 'CAD', 'TRY', 'AED'];

function getEntityKindLabel(kind: DetailEntityKind, isFa: boolean): string {
  switch (kind) {
    case 'task':
      return isFa ? 'جزئیات تسک' : 'Task Detail';
    case 'project':
      return isFa ? 'جزئیات پروژه' : 'Project Detail';
    case 'plan':
      return isFa ? 'جزئیات برنامه' : 'Plan Detail';
    case 'seasonGoal':
      return isFa ? 'هدف فصل' : 'Season Goal';
    case 'class':
      return isFa ? 'جزئیات کلاس' : 'Class Detail';
    case 'habit':
      return isFa ? 'جزئیات عادت' : 'Habit Detail';
    case 'money':
      return isFa ? 'جزئیات تراکنش' : 'Transaction Detail';
    case 'medication':
      return isFa ? 'جزئیات دارو' : 'Medication Detail';
    case 'exercise':
      return isFa ? 'ثبت ورزش' : 'Exercise Record';
    case 'cycle':
      return isFa ? 'ثبت چرخه قاعدگی' : 'Cycle Record';
    case 'list':
      return isFa ? 'جزئیات لیست' : 'List Detail';
    case 'focus':
      return isFa ? 'جلسه تمرکز' : 'Focus Session';
    case 'reflection':
      return isFa ? 'مرور و بازنگری' : 'Review Record';
  }
}

function getSaveStatusMeta(status: SaveStatus, isFa: boolean) {
  switch (status) {
    case 'saving':
      return {
        label: isFa ? 'در حال ذخیره...' : 'Saving…',
        cls: 'text-[var(--dl-primary-text)] bg-[var(--dl-primary-soft)]',
        icon: Cloud,
      };
    case 'offline':
      return {
        label: isFa ? 'آفلاین · ذخیره محلی' : 'Offline · Saved locally',
        cls: 'text-[var(--dl-ink-muted)] bg-[var(--dl-surface-muted)]',
        icon: CloudOff,
      };
    case 'pending':
      return {
        label: isFa ? 'در صف همگام‌سازی' : 'Saved · Sync queued',
        cls: 'text-[var(--dl-primary-text)] bg-[var(--dl-primary-soft)]',
        icon: Cloud,
      };
    case 'error':
      return {
        label: isFa ? 'خطای همگام‌سازی' : 'Sync error',
        cls: 'text-[var(--dl-danger)] bg-[#FDF5F2] dark:bg-[#33201C]',
        icon: AlertCircle,
      };
    case 'saved':
    default:
      return {
        label: isFa ? 'ذخیره شد' : 'Saved',
        cls: 'text-[var(--dl-success)] bg-[var(--dl-sage-soft)]',
        icon: Check,
      };
  }
}

export const UniversalDetailSheet: React.FC = () => {
  const {
    store,
    detailTarget,
    detailStack,
    openDetail,
    popDetail,
    closeDetail,
    saveStatus,
    updateTask,
    updateRecurrenceWithScope,
    setTaskStatus,
    addSubtask,
    updateSubtask,
    toggleSubtask,
    deleteSubtask,
    addTaskDependency,
    removeTaskDependency,
    archiveTask,
    softDeleteTask,
    createTask,
    updateProject,
    deleteProject,
    createPlan,
    updatePlan,
    deletePlan,
    updateSeasonGoal,
    incrementSeasonGoal,
    deleteSeasonGoal,
    updateClass,
    deleteClass,
    updateHabit,
    deleteHabit,
    toggleHabitForDate,
    toggleHabitRestDay,
    updateMoneyEntry,
    deleteMoneyEntry,
    confirmScheduledMoneyEntry,
    updateMedication,
    deleteMedication,
    logMedicationDose,
    updateExerciseLog,
    deleteExerciseLog,
    updateMenstrualCycle,
    deleteMenstrualCycle,
    updateReusableList,
    deleteReusableList,
    toggleReusableListItem,
    resetReusableListChecks,
    duplicateReusableList,
    promoteListItemToTask,
    updateFocusSession,
    deleteFocusSession,
    saveReflection,
    deleteReflection,
  } = useDayline();

  const [isFullScreen, setIsFullScreen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Task ephemeral inputs
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubMin, setNewSubMin] = useState(15);
  const [blockerPickId, setBlockerPickId] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [pendingScopePatch, setPendingScopePatch] = useState<Partial<Task> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Project ephemeral inputs
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState<string | null>(null);
  const [projLinkLabel, setProjLinkLabel] = useState('');
  const [projLinkUrl, setProjLinkUrl] = useState('');
  const [newProjectTaskTitle, setNewProjectTaskTitle] = useState('');

  // Plan ephemeral inputs
  const [newChildTitle, setNewChildTitle] = useState('');
  const [newPlanTaskTitle, setNewPlanTaskTitle] = useState('');

  // List ephemeral inputs
  const [newListItemTitle, setNewListItemTitle] = useState('');
  const [newListItemSec, setNewListItemSec] = useState('');

  // Reset ephemeral state on target change
  useEffect(() => {
    setPendingScopePatch(null);
    setNewSubTitle('');
    setBlockerPickId('');
    setNewMilestoneTitle('');
    setNewProjectTaskTitle('');
    setNewChildTitle('');
    setNewPlanTaskTitle('');
    setNewListItemTitle('');
    setNewListItemSec('');
  }, [detailTarget?.kind, detailTarget?.id]);

  // Escape key closes sheet
  useEffect(() => {
    if (!detailTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDetail();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailTarget, closeDetail]);

  const today = todayIso();

  const entityData = useMemo(() => {
    if (!store || !detailTarget) return null;
    switch (detailTarget.kind) {
      case 'task':
        return store.tasks.find((x) => x.id === detailTarget.id) ?? null;
      case 'project':
        return store.projects.find((x) => x.id === detailTarget.id) ?? null;
      case 'plan':
        return store.plans.find((x) => x.id === detailTarget.id) ?? null;
      case 'seasonGoal':
        return store.seasonGoals.find((x) => x.id === detailTarget.id) ?? null;
      case 'class':
        return store.classes.find((x) => x.id === detailTarget.id) ?? null;
      case 'habit':
        return store.habits.find((x) => x.id === detailTarget.id) ?? null;
      case 'money':
        return store.moneyEntries.find((x) => x.id === detailTarget.id) ?? null;
      case 'medication':
        return store.medications.find((x) => x.id === detailTarget.id) ?? null;
      case 'exercise':
        return (store.exerciseLogs ?? []).find((x) => x.id === detailTarget.id) ?? null;
      case 'cycle':
        return (store.menstrualCycles ?? []).find((x) => x.id === detailTarget.id) ?? null;
      case 'list':
        return store.reusableLists.find((x) => x.id === detailTarget.id) ?? null;
      case 'focus':
        return store.focusSessions.find((x) => x.id === detailTarget.id) ?? null;
      case 'reflection':
        return store.reflections.find((x) => x.id === detailTarget.id) ?? null;
    }
  }, [store, detailTarget]);

  if (!store || !detailTarget || !entityData) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const t = getTranslations(lang).modals;
  const statusMeta = getSaveStatusMeta(saveStatus, isFa);
  const StatusIcon = statusMeta.icon;

  const activeProjects = store.projects.filter((p) => !p.deletedAt);
  const activePlans = store.plans.filter((p) => !p.deletedAt);
  const activeTasks = store.tasks.filter((tk) => !tk.deletedAt && !tk.archivedAt);

  const wrapperLayout = isFullScreen
    ? 'inset-0 items-stretch justify-center p-0 sm:p-4'
    : 'inset-0 items-end md:items-stretch md:justify-end p-0';

  const panelClass = isFullScreen
    ? 'w-full h-full sm:rounded-2xl max-w-4xl mx-auto border border-[var(--dl-border)] bg-[var(--dl-surface)] flex flex-col justify-between shadow-2xl overflow-hidden'
    : 'w-full md:max-w-lg rounded-t-3xl md:rounded-none md:rounded-s-2xl border-t md:border-t-0 md:border-s border-[var(--dl-border)] bg-[var(--dl-surface)] max-h-[90vh] md:max-h-none md:h-full flex flex-col justify-between shadow-2xl overflow-hidden';

  const renderTaskDetail = () => {
    const task = entityData as Task;
    const taskSubtasks = store.subtasks
      .filter((s) => s.taskId === task.id && !s.deletedAt)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const durationRollup = computeTaskDurationRollup(task, store.subtasks);
    const parentPlan = task.planId ? activePlans.find((p) => p.id === task.planId) : null;
    const parentProject = task.projectId ? activeProjects.find((p) => p.id === task.projectId) : null;
    const candidateBlockers = activeTasks.filter(
      (other) => other.id !== task.id && !(task.blockedByIds ?? []).includes(other.id)
    );

    const applyTaskChange = (patch: Partial<Task>, promptScope = false) => {
      if (promptScope && task.seriesId) {
        setPendingScopePatch(patch);
      } else {
        updateTask(task.id, patch);
      }
    };

    return (
      <>
        <div className="space-y-4">
          {pendingScopePatch && task.seriesId && (
            <div className="rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] p-3 space-y-2 text-xs">
              <div className="font-bold text-[var(--dl-primary-soft-ink)]">{t.recurrenceScopeTitle}</div>
              <p className="text-[var(--dl-ink)]">{t.recurrenceScopeDesc}</p>
              <div className="flex flex-wrap gap-1.5">
                {(['single', 'this_and_future', 'series'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => {
                      updateRecurrenceWithScope(task.id, sc, pendingScopePatch);
                      setPendingScopePatch(null);
                    }}
                    className="rounded-lg bg-[var(--dl-primary)] text-white px-2.5 py-1.5 font-medium"
                  >
                    {sc === 'single' ? t.scopeSingle : sc === 'this_and_future' ? t.scopeFuture : t.scopeSeries}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 1. Title & completion status */}
          <div className="space-y-2.5">
            <input
              id="detail-title"
              type="text"
              value={task.title}
              onChange={(e) => applyTaskChange({ title: e.target.value }, false)}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTaskStatus(task.id, task.status === 'done' ? 'pending' : 'done')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium min-h-[38px] ${
                  task.status === 'done'
                    ? 'border-[var(--dl-success)] bg-[var(--dl-success)] text-white'
                    : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                {task.status === 'done' ? t.completed : t.completeTask}
              </button>
              <button
                type="button"
                onClick={() => setTaskStatus(task.id, task.status === 'wont_do' ? 'pending' : 'wont_do')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium min-h-[38px] ${
                  task.status === 'wont_do'
                    ? 'border-[var(--dl-ink-muted)] bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]'
                    : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                }`}
              >
                <Ban className="w-3.5 h-3.5" />
                {t.wontDo}
              </button>
              <button
                type="button"
                onClick={() => updateTask(task.id, { protected: !task.protected })}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium min-h-[38px] ${
                  task.protected
                    ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                    : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                }`}
              >
                {task.protected ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                {task.protected ? t.aiLockActive : t.aiLock}
              </button>
              <select
                aria-label={t.kindLabel}
                value={task.kind}
                onChange={(e) => {
                  const nextKind = e.target.value as Task['kind'];
                  updateTask(task.id, {
                    kind: nextKind,
                    protected: nextKind === 'appointment' ? true : task.protected,
                  });
                }}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--dl-ink)] min-h-[38px]"
              >
                <option value="task">{t.kindTask}</option>
                <option value="appointment">{t.kindAppointment}</option>
                <option value="note">{t.kindNote}</option>
              </select>
            </div>
          </div>

          {/* 2. Parent hierarchy & associated project */}
          <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-2">
            <div className="text-[11px] font-semibold text-[var(--dl-ink-muted)]">
              {isFa ? 'جایگاه در برنامه و پروژه' : 'Hierarchy & Project'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <select
                  aria-label={isFa ? 'برنامه والد' : 'Parent plan'}
                  value={task.planId ?? ''}
                  onChange={(e) => updateTask(task.id, { planId: e.target.value || null })}
                  className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)]"
                >
                  <option value="">{isFa ? 'بدون برنامه والد' : 'No parent plan'}</option>
                  {activePlans.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      [{pl.level}] {pl.title}
                    </option>
                  ))}
                </select>
                {parentPlan && (
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'plan', id: parentPlan.id }, { push: true })}
                    className="text-[11px] font-semibold text-[var(--dl-primary-text)] hover:underline truncate max-w-full block"
                  >
                    ↳ {isFa ? 'باز کردن برنامه:' : 'Open plan:'} {parentPlan.title}
                  </button>
                )}
              </div>
              <div className="space-y-1">
                <select
                  aria-label={isFa ? 'پروژه مرتبط' : 'Project'}
                  value={task.projectId ?? ''}
                  onChange={(e) => updateTask(task.id, { projectId: e.target.value || null })}
                  className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)]"
                >
                  <option value="">{isFa ? 'بدون پروژه' : 'No project'}</option>
                  {activeProjects.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.title}
                    </option>
                  ))}
                </select>
                {parentProject && (
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'project', id: parentProject.id }, { push: true })}
                    className="text-[11px] font-semibold text-[var(--dl-primary-text)] hover:underline truncate max-w-full block"
                  >
                    ↳ {isFa ? 'باز کردن پروژه:' : 'Open project:'} {parentProject.title}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 3. Essential properties */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DualDatePicker
              id="detail-scheduled"
              label={t.scheduledDate}
              value={task.scheduledDate}
              onChange={(d) => applyTaskChange({ scheduledDate: d, bucket: d ? 'active' : 'inbox' }, true)}
            />
            <DualDatePicker
              id="detail-deadline"
              label={t.deadlineOptional}
              value={task.deadline}
              onChange={(d) => updateTask(task.id, { deadline: d })}
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="detail-start" className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                {t.startTime}
              </label>
              <input
                id="detail-start"
                type="time"
                value={task.startTime ?? ''}
                onChange={(e) => applyTaskChange({ startTime: e.target.value || null }, true)}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="detail-end" className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                {t.endTime}
              </label>
              <input
                id="detail-end"
                type="time"
                value={task.endTime ?? ''}
                onChange={(e) => applyTaskChange({ endTime: e.target.value || null }, true)}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="detail-priority" className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                {t.priority}
              </label>
              <select
                id="detail-priority"
                value={task.priority}
                onChange={(e) => {
                  const nextP = e.target.value as Priority;
                  updateTask(task.id, {
                    priority: nextP,
                    isImportant: nextP === 'high' || nextP === 'urgent',
                    isUrgent: nextP === 'urgent',
                  });
                }}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-2 text-xs"
              >
                <option value="none">{t.prioNone}</option>
                <option value="low">{t.prioLow}</option>
                <option value="medium">{t.prioMedium}</option>
                <option value="high">{t.prioHigh}</option>
                <option value="urgent">{t.prioUrgent}</option>
              </select>
            </div>
          </div>

          {/* 4. Progress & Duration */}
          <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3">
            <div>
              <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{t.durationMin}</label>
              <input
                type="number"
                min={0}
                value={task.estimatedMinutes}
                onChange={(e) => applyTaskChange({ estimatedMinutes: Math.max(0, Number(e.target.value) || 0) }, false)}
                className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2 py-1 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{t.actualMin}</label>
              <input
                type="number"
                min={0}
                value={task.actualMinutes}
                onChange={(e) => updateTask(task.id, { actualMinutes: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2 py-1 text-xs tabular-nums"
              />
            </div>
            <div>
              <div className="text-[11px] text-[var(--dl-ink-muted)] mb-1">{t.remainingMin}</div>
              <div className="rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] px-2 py-1 text-xs font-bold text-[var(--dl-primary-text)] tabular-nums">
                {formatMinutesLabel(durationRollup.remainingMinutes, digits, lang)}
              </div>
              {durationRollup.subtaskEstimatedMinutes > 0 && (
                <div className="text-[10px] text-[var(--dl-ink-subtle)] mt-0.5 tabular-nums">
                  {isFa ? 'زیرتسک:' : 'Sub:'} {formatMinutesLabel(durationRollup.subtaskEstimatedMinutes, digits, lang)}
                </div>
              )}
            </div>
          </div>

          {/* 5. Subtasks */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3">
            <h3 className="text-xs font-semibold text-[var(--dl-ink)] mb-2">{t.subtasksTitle}</h3>
            <div className="space-y-1.5">
              {taskSubtasks.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5"
                >
                  <input
                    type="checkbox"
                    checked={sub.done}
                    onChange={() => toggleSubtask(sub.id)}
                    aria-label={sub.title}
                    className="h-4 w-4 accent-[var(--dl-primary)] shrink-0"
                  />
                  <input
                    type="text"
                    value={sub.title}
                    onChange={(e) => updateSubtask(sub.id, { title: e.target.value })}
                    className={`flex-1 min-w-0 bg-transparent text-xs focus:outline-none ${
                      sub.done ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                    }`}
                  />
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={sub.estimatedMinutes}
                    onChange={(e) => updateSubtask(sub.id, { estimatedMinutes: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-12 rounded border border-[var(--dl-border)] bg-[var(--dl-surface)] px-1 py-0.5 text-[11px] tabular-nums text-[var(--dl-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => deleteSubtask(sub.id)}
                    aria-label={t.deleteSubtaskAria(sub.title)}
                    className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                value={newSubTitle}
                onChange={(e) => setNewSubTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newSubTitle.trim()) {
                    e.preventDefault();
                    addSubtask(task.id, newSubTitle.trim(), newSubMin);
                    setNewSubTitle('');
                  }
                }}
                placeholder={t.newSubtaskPlaceholder}
                className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-1.5 text-xs"
              />
              <input
                type="number"
                min={5}
                max={120}
                value={newSubMin}
                onChange={(e) => setNewSubMin(Number(e.target.value) || 15)}
                className="w-14 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1.5 text-xs tabular-nums"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSubTitle.trim()) return;
                  addSubtask(task.id, newSubTitle.trim(), newSubMin);
                  setNewSubTitle('');
                }}
                aria-label="Add subtask"
                className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-medium text-[var(--dl-primary-soft-ink)]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 6. Additional properties (expandable) */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-semibold text-[var(--dl-primary-text)]"
            >
              <span>{isFa ? 'ویژگی‌های پیشرفته و وابستگی‌ها' : 'Additional Properties & Dependencies'}</span>
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showAdvanced && (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{t.bucketLabel}</label>
                    <select
                      value={task.bucket}
                      onChange={(e) => updateTask(task.id, { bucket: e.target.value as TaskBucket })}
                      className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1.5 text-xs text-[var(--dl-ink)]"
                    >
                      <option value="active">{t.bucketActive}</option>
                      <option value="inbox">{t.bucketInbox}</option>
                      <option value="someday">{t.bucketSomeday}</option>
                      <option value="waiting">{t.bucketWaiting}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">
                      {isFa ? 'یادآور (ساعت)' : 'Reminder time'}
                    </label>
                    <input
                      type="time"
                      value={task.reminderTime ?? ''}
                      onChange={(e) => updateTask(task.id, { reminderTime: e.target.value || null })}
                      className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1.5 text-xs text-[var(--dl-ink)] tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={task.isImportant}
                      onChange={(e) => updateTask(task.id, { isImportant: e.target.checked })}
                      className="h-4 w-4 accent-[var(--dl-primary)]"
                    />
                    {t.importantEisen}
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={task.isUrgent}
                      onChange={(e) => updateTask(task.id, { isUrgent: e.target.checked })}
                      className="h-4 w-4 accent-[var(--dl-primary)]"
                    />
                    {t.urgentEisen}
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={task.isHardDeadline}
                      onChange={(e) => updateTask(task.id, { isHardDeadline: e.target.checked })}
                      className="h-4 w-4 accent-[var(--dl-primary)]"
                    />
                    {t.hardDeadlineLabel}
                  </label>
                </div>

                {/* Dependencies */}
                <div className="space-y-2 pt-2 border-t border-[var(--dl-border-soft)]">
                  <div className="text-xs font-semibold text-[var(--dl-ink)]">{t.dependenciesTitle}</div>
                  {(task.blockedByIds ?? []).length === 0 ? (
                    <p className="text-[11px] text-[var(--dl-ink-muted)]">{t.noBlockers}</p>
                  ) : (
                    <div className="space-y-1">
                      {(task.blockedByIds ?? []).map((bId) => {
                        const blocker = store.tasks.find((x) => x.id === bId);
                        if (!blocker) return null;
                        return (
                          <div
                            key={bId}
                            className="flex items-center justify-between rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => openDetail({ kind: 'task', id: blocker.id }, { push: true })}
                              className="truncate text-[var(--dl-primary-text)] hover:underline text-start"
                            >
                              {blocker.title}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeTaskDependency(task.id, bId)}
                              className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <select
                      value={blockerPickId}
                      onChange={(e) => setBlockerPickId(e.target.value)}
                      className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs"
                    >
                      <option value="">{t.addBlockerPlaceholder}</option>
                      {candidateBlockers.slice(0, 40).map((cb) => (
                        <option key={cb.id} value={cb.id}>
                          {cb.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!blockerPickId}
                      onClick={() => {
                        if (blockerPickId) {
                          addTaskDependency(task.id, blockerPickId);
                          setBlockerPickId('');
                        }
                      }}
                      className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 7. Notes & Attachments */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2.5">
            <label htmlFor="detail-notes" className="block text-xs font-semibold text-[var(--dl-ink)]">
              {t.notes}
            </label>
            <textarea
              id="detail-notes"
              rows={3}
              value={task.notes}
              onChange={(e) => updateTask(task.id, { notes: e.target.value })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm text-[var(--dl-ink)]"
              placeholder={t.notesPlaceholder}
            />
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-semibold text-[var(--dl-ink)]">{t.linksTitle}</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--dl-primary-text)] hover:underline"
              >
                <Paperclip className="w-3 h-3" />
                <span>{t.addAttachmentBtn}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    updateTask(task.id, {
                      attachments: [
                        ...(task.attachments ?? []),
                        {
                          id: `att-${Date.now()}`,
                          name: file.name,
                          size: file.size,
                          mimeType: file.type || 'application/octet-stream',
                          urlOrData: file.size <= 512000 ? String(reader.result || '') : undefined,
                        },
                      ],
                    });
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Label"
                className="w-24 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs"
              />
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!linkUrl.trim()) return;
                  updateTask(task.id, {
                    links: [
                      ...(task.links ?? []),
                      { id: `lnk-${Date.now()}`, label: linkLabel.trim() || linkUrl.trim(), url: linkUrl.trim() },
                    ],
                  });
                  setLinkLabel('');
                  setLinkUrl('');
                }}
                aria-label="Add link"
                className="rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
              >
                <Link2 className="w-3.5 h-3.5" />
              </button>
            </div>
            {(task.links ?? []).map((l) => (
              <div key={l.id} className="flex items-center justify-between text-xs text-[var(--dl-primary-text)]">
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 truncate hover:underline">
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span className="truncate">{l.label}</span>
                </a>
                <button
                  type="button"
                  onClick={() => updateTask(task.id, { links: (task.links ?? []).filter((x) => x.id !== l.id) })}
                  className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {(task.attachments ?? []).map((att) => (
              <div key={att.id} className="flex items-center justify-between text-xs text-[var(--dl-ink-muted)]">
                <span className="truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => updateTask(task.id, { attachments: (task.attachments ?? []).filter((x) => x.id !== att.id) })}
                  className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* 8. Relevant history */}
          {(task.scheduleHistory ?? []).length > 0 && (
            <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-1">
              <h3 className="text-xs font-semibold text-[var(--dl-ink-muted)]">{t.historyTitle}</h3>
              {(task.scheduleHistory ?? []).slice(-5).map((h, i) => (
                <div key={i} className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                  {h.fromDate ?? 'Inbox'} → {h.toDate ?? 'Inbox'} ({formatDateLabel(h.at.slice(0, 10), calSys, digits, false, lang)})
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-[var(--dl-border-soft)] pt-3">
          <button
            type="button"
            onClick={() => {
              archiveTask(task.id);
              closeDetail();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] px-3 py-2 text-xs text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <Archive className="w-3.5 h-3.5" />
            {t.archive}
          </button>
          <button
            type="button"
            onClick={() => {
              softDeleteTask(task.id);
              closeDetail();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 bg-[#FDF5F2] dark:bg-[#33201C] px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t.moveToTrash}
          </button>
        </div>
      </>
    );
  };

  const renderProjectDetail = () => {
    const project = entityData as Project;
    const projectTasks = activeTasks.filter((tk) => tk.projectId === project.id);
    const doneTasks = projectTasks.filter((tk) => tk.status === 'done').length;
    const pct = projectTasks.length > 0 ? Math.round((doneTasks / projectTasks.length) * 100) : 0;
    const projectExpenses = store.moneyEntries
      .filter((m) => !m.deletedAt && m.projectId === project.id && m.kind !== 'income' && m.kind !== 'transfer')
      .reduce((s, m) => s + m.amount, 0);

    return (
      <>
        <div className="space-y-4">
          <div className="space-y-2">
            <input
              type="text"
              value={project.title}
              onChange={(e) => updateProject(project.id, { title: e.target.value })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={project.status}
                onChange={(e) => updateProject(project.id, { status: e.target.value as Project['status'] })}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)]"
              >
                <option value="active">{isFa ? 'فعال' : 'Active'}</option>
                <option value="completed">{isFa ? 'تکمیل شده' : 'Completed'}</option>
                <option value="archived">{isFa ? 'بایگانی' : 'Archived'}</option>
              </select>
              <select
                value={project.priority}
                onChange={(e) => updateProject(project.id, { priority: e.target.value as Priority })}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)]"
              >
                <option value="none">{t.prioNone}</option>
                <option value="low">{t.prioLow}</option>
                <option value="medium">{t.prioMedium}</option>
                <option value="high">{t.prioHigh}</option>
                <option value="urgent">{t.prioUrgent}</option>
              </select>
              <input
                type="color"
                value={project.color}
                onChange={(e) => updateProject(project.id, { color: e.target.value })}
                aria-label="Project color"
                className="h-8 w-9 rounded-lg border border-[var(--dl-border)] cursor-pointer bg-transparent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DualDatePicker
              id="proj-start"
              label={isFa ? 'تاریخ شروع' : 'Start date'}
              value={project.startDate}
              onChange={(d) => updateProject(project.id, { startDate: d })}
            />
            <DualDatePicker
              id="proj-deadline"
              label={isFa ? 'ددلاین پروژه' : 'Deadline'}
              value={project.deadline}
              onChange={(d) => updateProject(project.id, { deadline: d })}
            />
          </div>

          <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--dl-ink)]">{isFa ? 'پیشرفت تسک‌ها' : 'Task Progress'}</span>
              <span className="font-bold text-[var(--dl-primary-text)] tabular-nums">
                {formatDigits(doneTasks, digits)}/{formatDigits(projectTasks.length, digits)} ({formatDigits(pct, digits)}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
              <div className="h-full bg-[var(--dl-primary)]" style={{ width: `${pct}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'سقف بودجه پروژه' : 'Budget limit'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={project.budgetLimit ?? ''}
                  onChange={(e) => updateProject(project.id, { budgetLimit: e.target.value ? Number(e.target.value) : null })}
                  placeholder="0"
                  className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-1 text-xs tabular-nums"
                />
              </div>
              <div>
                <div className="text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'هزینه ثبت‌شده' : 'Linked Spend'}</div>
                <div className="rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] px-2 py-1 text-xs font-semibold tabular-nums">
                  {formatCurrencyAmount(projectExpenses, store.moneySettings.currency, digits)}
                </div>
              </div>
            </div>
          </div>

          {/* Milestones */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2">
            <h3 className="text-xs font-semibold text-[var(--dl-ink)]">{isFa ? 'نقاط عطف (Milestones)' : 'Milestones'}</h3>
            {project.milestones.map((ms) => (
              <div key={ms.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs">
                <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ms.done}
                    onChange={() =>
                      updateProject(project.id, {
                        milestones: project.milestones.map((x) => (x.id === ms.id ? { ...x, done: !x.done } : x)),
                      })
                    }
                    className="h-4 w-4 accent-[var(--dl-primary)]"
                  />
                  <span className={`truncate ${ms.done ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'}`}>
                    {ms.title}
                  </span>
                </label>
                {ms.date && (
                  <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                    {formatDateLabel(ms.date, calSys, digits, false, lang)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateProject(project.id, { milestones: project.milestones.filter((x) => x.id !== ms.id) })
                  }
                  className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                placeholder={isFa ? 'افزودن نقطه عطف...' : 'Add milestone...'}
                className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs"
              />
              <input
                type="date"
                value={newMilestoneDate ?? ''}
                onChange={(e) => setNewMilestoneDate(e.target.value || null)}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1.5 text-xs tabular-nums"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newMilestoneTitle.trim()) return;
                  updateProject(project.id, {
                    milestones: [
                      ...project.milestones,
                      { id: `ms-${Date.now()}`, title: newMilestoneTitle.trim(), date: newMilestoneDate, done: false },
                    ],
                  });
                  setNewMilestoneTitle('');
                }}
                className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Linked tasks (push detail) */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2">
            <h3 className="text-xs font-semibold text-[var(--dl-ink)]">
              {isFa ? 'تسک‌های مرتبط' : 'Project Tasks'} ({formatDigits(projectTasks.length, digits)})
            </h3>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {projectTasks.map((pt) => (
                <div
                  key={pt.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setTaskStatus(pt.id, pt.status === 'done' ? 'pending' : 'done')}
                    className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                      pt.status === 'done' ? 'bg-[var(--dl-success)] border-[var(--dl-success)] text-white' : 'border-[var(--dl-border)]'
                    }`}
                  >
                    {pt.status === 'done' && <Check className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openDetail({ kind: 'task', id: pt.id }, { push: true })}
                    className={`flex-1 text-start truncate hover:underline ${
                      pt.status === 'done' ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                    }`}
                  >
                    {pt.title}
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newProjectTaskTitle}
                onChange={(e) => setNewProjectTaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newProjectTaskTitle.trim()) {
                    e.preventDefault();
                    createTask({ title: newProjectTaskTitle.trim(), projectId: project.id, scheduledDate: today });
                    setNewProjectTaskTitle('');
                  }
                }}
                placeholder={isFa ? 'افزودن تسک به این پروژه...' : 'Quick add task to project...'}
                className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newProjectTaskTitle.trim()) return;
                  createTask({ title: newProjectTaskTitle.trim(), projectId: project.id, scheduledDate: today });
                  setNewProjectTaskTitle('');
                }}
                className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2">
            <label className="block text-xs font-semibold text-[var(--dl-ink)]">{t.notes}</label>
            <textarea
              rows={3}
              value={project.notes || project.description}
              onChange={(e) => updateProject(project.id, { notes: e.target.value, description: e.target.value })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={projLinkLabel}
                onChange={(e) => setProjLinkLabel(e.target.value)}
                placeholder="Label"
                className="w-24 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs"
              />
              <input
                type="url"
                value={projLinkUrl}
                onChange={(e) => setProjLinkUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!projLinkUrl.trim()) return;
                  updateProject(project.id, {
                    links: [
                      ...(project.links ?? []),
                      { id: `plnk-${Date.now()}`, label: projLinkLabel.trim() || projLinkUrl.trim(), url: projLinkUrl.trim() },
                    ],
                  });
                  setProjLinkLabel('');
                  setProjLinkUrl('');
                }}
                className="rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-xs text-[var(--dl-primary-soft-ink)]"
              >
                <Link2 className="w-3.5 h-3.5" />
              </button>
            </div>
            {(project.links ?? []).map((l) => (
              <div key={l.id} className="flex items-center justify-between text-xs text-[var(--dl-primary-text)]">
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 truncate hover:underline">
                  <ExternalLink className="w-3 h-3" /> {l.label}
                </a>
                <button
                  type="button"
                  onClick={() => updateProject(project.id, { links: project.links.filter((x) => x.id !== l.id) })}
                  className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end border-t border-[var(--dl-border-soft)] pt-3">
          <button
            type="button"
            onClick={() => {
              deleteProject(project.id);
              closeDetail();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 bg-[#FDF5F2] dark:bg-[#33201C] px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {isFa ? 'حذف پروژه' : 'Delete Project'}
          </button>
        </div>
      </>
    );
  };

  const renderPlanDetail = () => {
    const plan = entityData as NonNullable<typeof store>['plans'][number];
    const parentPlan = plan.parentId ? activePlans.find((p) => p.id === plan.parentId) : null;
    const childPlans = activePlans.filter((p) => p.parentId === plan.id);
    const directTasks = activeTasks.filter((tk) => tk.planId === plan.id);
    const rollup = computePlanRollup(plan, activePlans, activeTasks, store.subtasks);
    const childLevel: PlanLevel = plan.level === 'yearly' ? 'monthly' : 'weekly';

    return (
      <>
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={plan.level}
                onChange={(e) => updatePlan(plan.id, { level: e.target.value as PlanLevel })}
                className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--dl-primary-text)]"
              >
                <option value="yearly">{isFa ? 'سالانه' : 'Yearly'}</option>
                <option value="monthly">{isFa ? 'ماهانه' : 'Monthly'}</option>
                <option value="weekly">{isFa ? 'هفتگی' : 'Weekly'}</option>
              </select>
              <select
                aria-label={isFa ? 'وضعیت برنامه' : 'Plan status'}
                value={plan.archivedAt ? 'archived' : plan.status}
                onChange={(e) => {
                  const st = e.target.value as 'active' | 'paused' | 'completed' | 'archived';
                  updatePlan(plan.id, {
                    status: st,
                    archivedAt: st === 'archived' ? new Date().toISOString() : null,
                  });
                }}
                className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--dl-ink)]"
              >
                <option value="active">{isFa ? 'فعال' : 'Active'}</option>
                <option value="paused">{isFa ? 'متوقف' : 'Paused'}</option>
                <option value="completed">{isFa ? 'تکمیل‌شده' : 'Completed'}</option>
                <option value="archived">{isFa ? 'آرشیو' : 'Archived'}</option>
              </select>
              {parentPlan && (
                <button
                  type="button"
                  onClick={() => openDetail({ kind: 'plan', id: parentPlan.id }, { push: true })}
                  className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline truncate"
                >
                  ↑ {parentPlan.title}
                </button>
              )}
            </div>
            <input
              type="text"
              value={plan.title}
              onChange={(e) => updatePlan(plan.id, { title: e.target.value })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <DualDatePicker
              id="plan-start"
              label={isFa ? 'شروع' : 'Start'}
              value={plan.startDate}
              onChange={(d) => d && updatePlan(plan.id, { startDate: d })}
            />
            <DualDatePicker
              id="plan-end"
              label={isFa ? 'پایان' : 'End'}
              value={plan.endDate}
              onChange={(d) => d && updatePlan(plan.id, { endDate: d })}
            />
            <DualDatePicker
              id="plan-deadline"
              label={isFa ? 'ددلاین' : 'Deadline'}
              value={plan.deadline}
              onChange={(d) => updatePlan(plan.id, { deadline: d })}
            />
          </div>

          <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--dl-ink)]">{isFa ? 'پیشرفت تجمیعی' : 'Rollup Progress'}</span>
              <span className="font-bold text-[var(--dl-primary-text)] tabular-nums">
                {formatDigits(rollup.doneCount, digits)}/{formatDigits(rollup.totalActive, digits)} ({formatDigits(rollup.percent, digits)}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
              <div className="h-full bg-[var(--dl-primary)]" style={{ width: `${rollup.percent}%` }} />
            </div>
          </div>

          {/* Child Plans */}
          {plan.level !== 'weekly' && (
            <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--dl-ink)]">
                {isFa ? 'زیربرنامه‌ها' : 'Child Plans'} ({formatDigits(childPlans.length, digits)})
              </h3>
              {childPlans.map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => openDetail({ kind: 'plan', id: cp.id }, { push: true })}
                  className="w-full text-start flex items-center justify-between rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs hover:border-[var(--dl-primary)]"
                >
                  <span className="font-medium text-[var(--dl-ink)] truncate">{cp.title}</span>
                  <span className="text-[11px] text-[var(--dl-ink-muted)]">{cp.level}</span>
                </button>
              ))}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newChildTitle}
                  onChange={(e) => setNewChildTitle(e.target.value)}
                  placeholder={isFa ? `افزودن برنامه ${childLevel === 'monthly' ? 'ماهانه' : 'هفتگی'}...` : `Add ${childLevel} child plan...`}
                  className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newChildTitle.trim()) return;
                    createPlan({
                      level: childLevel,
                      parentId: plan.id,
                      title: newChildTitle.trim(),
                      description: '',
                      goalIds: [],
                      startDate: plan.startDate,
                      endDate: plan.endDate,
                      deadline: plan.deadline,
                      calendarSystem: calSys,
                    });
                    setNewChildTitle('');
                  }}
                  className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Direct Tasks */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2">
            <h3 className="text-xs font-semibold text-[var(--dl-ink)]">
              {isFa ? 'تسک‌های مستقیم' : 'Direct Tasks'} ({formatDigits(directTasks.length, digits)})
            </h3>
            {directTasks.map((tk) => (
              <div
                key={tk.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setTaskStatus(tk.id, tk.status === 'done' ? 'pending' : 'done')}
                  className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                    tk.status === 'done' ? 'bg-[var(--dl-success)] border-[var(--dl-success)] text-white' : 'border-[var(--dl-border)]'
                  }`}
                >
                  {tk.status === 'done' && <Check className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => openDetail({ kind: 'task', id: tk.id }, { push: true })}
                  className={`flex-1 text-start truncate hover:underline ${
                    tk.status === 'done' ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                  }`}
                >
                  {tk.title}
                </button>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newPlanTaskTitle}
                onChange={(e) => setNewPlanTaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newPlanTaskTitle.trim()) {
                    e.preventDefault();
                    createTask({ title: newPlanTaskTitle.trim(), planId: plan.id, scheduledDate: today });
                    setNewPlanTaskTitle('');
                  }
                }}
                placeholder={isFa ? 'افزودن تسک به این برنامه...' : 'Add task under this plan...'}
                className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newPlanTaskTitle.trim()) return;
                  createTask({ title: newPlanTaskTitle.trim(), planId: plan.id, scheduledDate: today });
                  setNewPlanTaskTitle('');
                }}
                className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="border-t border-[var(--dl-border-soft)] pt-3">
            <label className="block text-xs font-semibold text-[var(--dl-ink)] mb-1">
              {isFa ? 'توضیحات برنامه' : 'Description'}
            </label>
            <textarea
              rows={3}
              value={plan.description}
              onChange={(e) => updatePlan(plan.id, { description: e.target.value })}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)]"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end border-t border-[var(--dl-border-soft)] pt-3">
          <button
            type="button"
            onClick={() => {
              deletePlan(plan.id);
              closeDetail();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 bg-[#FDF5F2] dark:bg-[#33201C] px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {isFa ? 'حذف برنامه' : 'Delete Plan'}
          </button>
        </div>
      </>
    );
  };

  const renderRemainingEntities = () => {
    switch (detailTarget.kind) {
      case 'seasonGoal': {
        const sg = entityData as NonNullable<typeof store>['seasonGoals'][number];
        const season = store.seasons.find((s) => s.id === sg.seasonId);
        const pct = Math.min(100, Math.round((sg.currentCount / Math.max(1, sg.targetCount)) * 100));
        return (
          <>
            <div className="space-y-4">
              {season && (
                <div className="text-xs font-semibold text-[var(--dl-primary-text)]">
                  {season.title} ({formatDateLabel(season.startDate, calSys, digits, false, lang)} – {formatDateLabel(season.endDate, calSys, digits, false, lang)})
                </div>
              )}
              <input
                type="text"
                value={sg.title}
                onChange={(e) => updateSeasonGoal(sg.id, { title: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
              />
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'فعلی' : 'Current'}</label>
                  <input
                    type="number"
                    min={0}
                    value={sg.currentCount}
                    onChange={(e) => updateSeasonGoal(sg.id, { currentCount: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'هدف' : 'Target'}</label>
                  <input
                    type="number"
                    min={1}
                    value={sg.targetCount}
                    onChange={(e) => updateSeasonGoal(sg.id, { targetCount: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'واحد' : 'Unit'}</label>
                  <input
                    type="text"
                    value={sg.unit}
                    onChange={(e) => updateSeasonGoal(sg.id, { unit: e.target.value })}
                    className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="space-y-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span>{formatDigits(sg.currentCount, digits)} / {formatDigits(sg.targetCount, digits)} {sg.unit}</span>
                  <span className="font-bold text-[var(--dl-primary-text)]">{formatDigits(pct, digits)}%</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                  <div className="h-full bg-[var(--dl-primary)]" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => incrementSeasonGoal(sg.id, -1)}
                    className="rounded-lg border border-[var(--dl-border)] px-3 py-1 text-xs font-semibold"
                  >
                    -1
                  </button>
                  <button
                    type="button"
                    onClick={() => incrementSeasonGoal(sg.id, 1)}
                    className="rounded-lg bg-[var(--dl-primary)] text-white px-3 py-1 text-xs font-semibold"
                  >
                    +1
                  </button>
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteSeasonGoal(sg.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف هدف' : 'Delete Goal'}
              </button>
            </div>
          </>
        );
      }

      case 'class': {
        const cls = entityData as NonNullable<typeof store>['classes'][number];
        return (
          <>
            <div className="space-y-4">
              <input
                type="text"
                value={cls.title}
                onChange={(e) => updateClass(cls.id, { title: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={cls.instructor}
                  onChange={(e) => updateClass(cls.id, { instructor: e.target.value })}
                  placeholder={isFa ? 'استاد' : 'Instructor'}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                />
                <input
                  type="color"
                  value={cls.color}
                  onChange={(e) => updateClass(cls.id, { color: e.target.value })}
                  className="h-9 w-full rounded-xl border border-[var(--dl-border)] cursor-pointer bg-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <DualDatePicker
                  id="cls-start"
                  label={isFa ? 'شروع ترم' : 'Start'}
                  value={cls.startDate}
                  onChange={(d) => d && updateClass(cls.id, { startDate: d })}
                />
                <DualDatePicker
                  id="cls-end"
                  label={isFa ? 'پایان ترم' : 'End'}
                  value={cls.endDate}
                  onChange={(d) => d && updateClass(cls.id, { endDate: d })}
                />
              </div>
              <div className="space-y-2 border-t border-[var(--dl-border-soft)] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--dl-ink)]">{isFa ? 'جلسات هفتگی' : 'Weekly Slots'}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateClass(cls.id, {
                        sessions: [
                          ...cls.sessions,
                          { id: `slot-${Date.now()}`, dayOfWeek: 1, startTime: '09:00', endTime: '10:30', location: '' },
                        ],
                      })
                    }
                    className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                  >
                    + {isFa ? 'جلسه جدید' : 'Add Slot'}
                  </button>
                </div>
                {cls.sessions.map((s: ClassSessionSlot, idx: number) => (
                  <div key={s.id} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="time"
                      value={s.startTime}
                      onChange={(e) =>
                        updateClass(cls.id, {
                          sessions: cls.sessions.map((x, i) => (i === idx ? { ...x, startTime: e.target.value } : x)),
                        })
                      }
                      className="col-span-4 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs tabular-nums"
                    />
                    <input
                      type="time"
                      value={s.endTime}
                      onChange={(e) =>
                        updateClass(cls.id, {
                          sessions: cls.sessions.map((x, i) => (i === idx ? { ...x, endTime: e.target.value } : x)),
                        })
                      }
                      className="col-span-4 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs tabular-nums"
                    />
                    <input
                      type="text"
                      value={s.location}
                      onChange={(e) =>
                        updateClass(cls.id, {
                          sessions: cls.sessions.map((x, i) => (i === idx ? { ...x, location: e.target.value } : x)),
                        })
                      }
                      placeholder={isFa ? 'مکان' : 'Room'}
                      className="col-span-3 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateClass(cls.id, { sessions: cls.sessions.filter((x) => x.id !== s.id) })
                      }
                      className="col-span-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <textarea
                rows={3}
                value={cls.notes}
                onChange={(e) => updateClass(cls.id, { notes: e.target.value })}
                placeholder={t.notesPlaceholder}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              />
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteClass(cls.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف کلاس' : 'Delete Class'}
              </button>
            </div>
          </>
        );
      }

      case 'habit': {
        const habit = entityData as NonNullable<typeof store>['habits'][number];
        const stats = computeHabitStats(habit, store.habitLogs, today);
        const todayLog = store.habitLogs.find((l) => l.habitId === habit.id && l.date === today && !l.deletedAt);
        return (
          <>
            <div className="space-y-4">
              <input
                type="text"
                value={habit.title}
                onChange={(e) => updateHabit(habit.id, { title: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => toggleHabitForDate(habit.id, today)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    todayLog?.completed && !todayLog.isRestDay
                      ? 'border-[var(--dl-success)] bg-[var(--dl-success)] text-white'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                  }`}
                >
                  {todayLog?.completed ? (isFa ? 'امروز انجام شد ✓' : 'Done Today ✓') : isFa ? 'تیک امروز' : 'Check-in Today'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleHabitRestDay(habit.id, today)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    todayLog?.isRestDay
                      ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {isFa ? 'روز استراحت' : 'Rest Day'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 text-center">
                  <div className="text-[11px] text-[var(--dl-ink-muted)]">{isFa ? 'استمرار فعلی' : 'Streak'}</div>
                  <div className="text-base font-bold text-[var(--dl-ink)] tabular-nums">{formatDigits(stats.currentStreak, digits)}</div>
                </div>
                <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 text-center">
                  <div className="text-[11px] text-[var(--dl-ink-muted)]">{isFa ? 'بهترین' : 'Best'}</div>
                  <div className="text-base font-bold text-[var(--dl-ink)] tabular-nums">{formatDigits(stats.bestStreak, digits)}</div>
                </div>
                <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 text-center">
                  <div className="text-[11px] text-[var(--dl-ink-muted)]">{isFa ? '۳۰ روزه' : '30d Rate'}</div>
                  <div className="text-base font-bold text-[var(--dl-primary-text)] tabular-nums">{formatDigits(stats.completionRate30Days, digits)}%</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'نوع' : 'Type'}</label>
                  <select
                    value={habit.habitType}
                    onChange={(e) => updateHabit(habit.id, { habitType: e.target.value as 'boolean' | 'numeric' | 'duration' })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  >
                    <option value="boolean">{isFa ? 'تیک روزانه' : 'Check-in'}</option>
                    <option value="numeric">{isFa ? 'عددی' : 'Numeric'}</option>
                    <option value="duration">{isFa ? 'مدت‌دار (دقیقه)' : 'Duration (min)'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'هدف در هفته' : 'Weekly target'}</label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={habit.targetPerWeek}
                    onChange={(e) => updateHabit(habit.id, { targetPerWeek: Math.max(1, Math.min(7, Number(e.target.value) || 7)) })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteHabit(habit.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف عادت' : 'Delete Habit'}
              </button>
            </div>
          </>
        );
      }

      case 'money': {
        const entry = entityData as MoneyEntry;
        const expenseCandidates = store.moneyEntries.filter(
          (m) => !m.deletedAt && m.id !== entry.id && (m.kind === 'fixed' || m.kind === 'variable')
        );
        return (
          <>
            <div className="space-y-4">
              <input
                type="text"
                value={entry.title}
                onChange={(e) => updateMoneyEntry(entry.id, { title: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'نوع' : 'Kind'}</label>
                  <select
                    value={entry.kind}
                    onChange={(e) => updateMoneyEntry(entry.id, { kind: e.target.value as MoneyEntry['kind'] })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  >
                    <option value="variable">{isFa ? 'هزینه متغیر' : 'Variable Expense'}</option>
                    <option value="fixed">{isFa ? 'هزینه ثابت' : 'Fixed Expense'}</option>
                    <option value="income">{isFa ? 'درآمد' : 'Income'}</option>
                    <option value="transfer">{isFa ? 'انتقال' : 'Transfer'}</option>
                    <option value="scheduled">{isFa ? 'زمان‌بندی‌شده' : 'Scheduled'}</option>
                    <option value="adjustment">{isFa ? 'تعدیل موجودی' : 'Balance Adjustment'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'مبلغ' : 'Amount'}</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={entry.amount}
                    onChange={(e) => updateMoneyEntry(entry.id, { amount: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'ارز' : 'Currency'}</label>
                  <select
                    value={entry.currency ?? store.moneySettings.currency}
                    onChange={(e) => updateMoneyEntry(entry.id, { currency: e.target.value as CurrencyCode })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'دسته‌بندی' : 'Category'}</label>
                  <input
                    type="text"
                    value={entry.category}
                    onChange={(e) => updateMoneyEntry(entry.id, { category: e.target.value })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'زیردسته' : 'Subcategory'}</label>
                  <input
                    type="text"
                    value={entry.subcategory ?? ''}
                    onChange={(e) => updateMoneyEntry(entry.id, { subcategory: e.target.value || null })}
                    placeholder={isFa ? 'اختیاری' : 'Optional'}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  />
                </div>
                {entry.kind === 'income' && (
                  <div>
                    <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'بازگشت هزینه برای' : 'Refund for expense'}</label>
                    <select
                      value={entry.refundOfId ?? ''}
                      onChange={(e) => updateMoneyEntry(entry.id, { refundOfId: e.target.value || null })}
                      className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                    >
                      <option value="">{isFa ? 'درآمد عادی' : 'Regular income'}</option>
                      {expenseCandidates.slice(0, 30).map((ex) => (
                        <option key={ex.id} value={ex.id}>{ex.title}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <DualDatePicker
                id="money-date"
                label={isFa ? 'تاریخ' : 'Date'}
                value={entry.date}
                onChange={(d) => d && updateMoneyEntry(entry.id, { date: d })}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={entry.accountId ?? ''}
                  onChange={(e) => updateMoneyEntry(entry.id, { accountId: e.target.value || null })}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                >
                  <option value="">{isFa ? 'بدون حساب' : 'No account'}</option>
                  {store.financialAccounts.filter((a) => !a.deletedAt).map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
                {entry.kind === 'transfer' ? (
                  <select
                    value={entry.toAccountId ?? ''}
                    onChange={(e) => updateMoneyEntry(entry.id, { toAccountId: e.target.value || null })}
                    className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  >
                    <option value="">{isFa ? 'حساب مقصد' : 'Destination account'}</option>
                    {store.financialAccounts.filter((a) => !a.deletedAt).map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={entry.projectId ?? ''}
                    onChange={(e) => updateMoneyEntry(entry.id, { projectId: e.target.value || null })}
                    className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  >
                    <option value="">{isFa ? 'بدون پروژه' : 'No project'}</option>
                    {activeProjects.map((p) => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                )}
              </div>
              <textarea
                rows={2}
                value={entry.note ?? ''}
                onChange={(e) => updateMoneyEntry(entry.id, { note: e.target.value })}
                placeholder={isFa ? 'یادداشت تراکنش...' : 'Transaction note...'}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
              />
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={entry.confirmed}
                    onChange={(e) => updateMoneyEntry(entry.id, { confirmed: e.target.checked })}
                    className="h-4 w-4 accent-[var(--dl-primary)]"
                  />
                  {isFa ? 'تأیید شده' : 'Confirmed'}
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={entry.recurringMonthly}
                    onChange={(e) => updateMoneyEntry(entry.id, { recurringMonthly: e.target.checked })}
                    className="h-4 w-4 accent-[var(--dl-primary)]"
                  />
                  {isFa ? 'تکرار ماهانه' : 'Recurring monthly'}
                </label>
                {!entry.confirmed && (
                  <button
                    type="button"
                    onClick={() => confirmScheduledMoneyEntry(entry.id)}
                    className="rounded-lg bg-[var(--dl-success)] text-white px-2.5 py-1 text-xs font-semibold"
                  >
                    {isFa ? 'تأیید پرداخت' : 'Confirm Now'}
                  </button>
                )}
              </div>
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteMoneyEntry(entry.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف تراکنش' : 'Delete Entry'}
              </button>
            </div>
          </>
        );
      }

      case 'medication': {
        const med = entityData as Medication;
        const recentLogs = store.medicationLogs
          .filter((l) => !l.deletedAt && l.medicationId === med.id)
          .slice(-6)
          .reverse();
        return (
          <>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={med.name}
                  onChange={(e) => updateMedication(med.id, { name: e.target.value })}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm font-semibold"
                />
                <input
                  type="text"
                  value={med.dosage}
                  onChange={(e) => updateMedication(med.id, { dosage: e.target.value })}
                  placeholder={isFa ? 'دوز' : 'Dosage'}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'ساعات مصرف' : 'Times (HH:MM)'}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={med.scheduleTimes.join(', ')}
                    onChange={(e) => {
                      const times = e.target.value.split(',').map((s) => s.trim()).filter((s) => /^\d{2}:\d{2}$/.test(s));
                      if (times.length > 0) updateMedication(med.id, { scheduleTimes: times });
                    }}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'تناوب' : 'Frequency'}</label>
                  <select
                    value={med.frequency}
                    onChange={(e) => updateMedication(med.id, { frequency: e.target.value as Medication['frequency'] })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  >
                    <option value="daily">{isFa ? 'روزانه' : 'Daily'}</option>
                    <option value="specific_days">{isFa ? 'روزهای هفته' : 'Specific weekdays'}</option>
                    <option value="interval">{isFa ? 'هر N روز' : 'Interval'}</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={med.active}
                  onChange={(e) => updateMedication(med.id, { active: e.target.checked })}
                  className="h-4 w-4 accent-[var(--dl-primary)]"
                />
                {isFa ? 'یادآور فعال است' : 'Schedule Active'}
              </label>
              <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-2">
                <div className="text-xs font-semibold">{isFa ? 'ثبت مصرف امروز' : "Today's Check-in"}</div>
                {med.scheduleTimes.map((tm) => (
                  <div key={tm} className="flex items-center justify-between text-xs">
                    <span className="tabular-nums font-semibold">{formatDigits(tm, digits)}</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => logMedicationDose(med.id, today, tm, 'taken')}
                        className="rounded-lg bg-[var(--dl-success)] text-white px-2.5 py-1 text-xs"
                      >
                        {isFa ? 'مصرف شد' : 'Taken'}
                      </button>
                      <button
                        type="button"
                        onClick={() => logMedicationDose(med.id, today, tm, 'skipped')}
                        className="rounded-lg border border-[var(--dl-border)] px-2.5 py-1 text-xs"
                      >
                        {isFa ? 'رد شد' : 'Skip'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <textarea
                rows={2}
                value={med.notes}
                onChange={(e) => updateMedication(med.id, { notes: e.target.value })}
                placeholder={t.notesPlaceholder}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              />
              {recentLogs.length > 0 && (
                <div className="space-y-1 border-t border-[var(--dl-border-soft)] pt-2">
                  <div className="text-[11px] font-semibold text-[var(--dl-ink-muted)]">{isFa ? 'سوابق اخیر' : 'Recent Logs'}</div>
                  {recentLogs.map((rl) => (
                    <div key={rl.id} className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                      {formatDateLabel(rl.date, calSys, digits, false, lang)} · {formatDigits(rl.scheduledTime, digits)} · {rl.status}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteMedication(med.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف دارو' : 'Delete Medication'}
              </button>
            </div>
          </>
        );
      }

      case 'exercise': {
        const ex = entityData as ExerciseLog;
        return (
          <>
            <div className="space-y-4">
              <input
                type="text"
                value={ex.activityType}
                onChange={(e) => updateExerciseLog(ex.id, { activityType: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
              />
              <DualDatePicker
                id="ex-date"
                label={isFa ? 'تاریخ تمرین' : 'Workout Date'}
                value={ex.date}
                onChange={(d) => d && updateExerciseLog(ex.id, { date: d })}
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'مدت (دقیقه)' : 'Minutes'}</label>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={ex.durationMinutes}
                    onChange={(e) => updateExerciseLog(ex.id, { durationMinutes: Math.max(1, Number(e.target.value) || 30) })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'شدت' : 'Intensity'}</label>
                  <select
                    value={ex.intensity}
                    onChange={(e) => updateExerciseLog(ex.id, { intensity: e.target.value as ExerciseLog['intensity'] })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs"
                  >
                    <option value="low">{isFa ? 'سبک' : 'Low'}</option>
                    <option value="moderate">{isFa ? 'متوسط' : 'Moderate'}</option>
                    <option value="vigorous">{isFa ? 'شدید' : 'Vigorous'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'مسافت (km)' : 'Distance km'}</label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={ex.distanceKm ?? ''}
                    onChange={(e) => updateExerciseLog(ex.id, { distanceKm: e.target.value ? Number(e.target.value) : null })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'کالری' : 'Calories'}</label>
                  <input
                    type="number"
                    min={0}
                    value={ex.calories ?? ''}
                    onChange={(e) => updateExerciseLog(ex.id, { calories: e.target.value ? Number(e.target.value) : null })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>
              <textarea
                rows={3}
                value={ex.notes}
                onChange={(e) => updateExerciseLog(ex.id, { notes: e.target.value })}
                placeholder={t.notesPlaceholder}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              />
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteExerciseLog(ex.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف تمرین' : 'Delete Exercise'}
              </button>
            </div>
          </>
        );
      }

      case 'cycle': {
        const cy = entityData as MenstrualCycleLog;
        return (
          <>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DualDatePicker
                  id="cy-start"
                  label={isFa ? 'تاریخ شروع' : 'Start date'}
                  value={cy.startDate}
                  onChange={(d) => d && updateMenstrualCycle(cy.id, { startDate: d })}
                />
                <DualDatePicker
                  id="cy-end"
                  label={isFa ? 'تاریخ پایان' : 'End date'}
                  value={cy.endDate}
                  onChange={(d) => updateMenstrualCycle(cy.id, { endDate: d })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'شدت' : 'Flow level'}
                </label>
                <select
                  value={cy.flowLevel}
                  onChange={(e) => updateMenstrualCycle(cy.id, { flowLevel: e.target.value as MenstrualCycleLog['flowLevel'] })}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                >
                  <option value="spotting">{isFa ? 'لکه‌بینی' : 'Spotting'}</option>
                  <option value="light">{isFa ? 'سبک' : 'Light'}</option>
                  <option value="medium">{isFa ? 'متوسط' : 'Medium'}</option>
                  <option value="heavy">{isFa ? 'شدید' : 'Heavy'}</option>
                </select>
              </div>
              <div>
                <div className="text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">{isFa ? 'علائم' : 'Symptoms'}</div>
                <div className="flex flex-wrap gap-1.5">
                  {SYMPTOM_CHIPS.map((sc) => {
                    const active = cy.symptoms.includes(sc.id);
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() =>
                          updateMenstrualCycle(cy.id, {
                            symptoms: active ? cy.symptoms.filter((x) => x !== sc.id) : [...cy.symptoms, sc.id],
                          })
                        }
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium border ${
                          active
                            ? 'bg-[var(--dl-primary)] text-white border-[var(--dl-primary)]'
                            : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                        }`}
                      >
                        {isFa ? sc.fa : sc.en}
                      </button>
                    );
                  })}
                </div>
              </div>
              <textarea
                rows={3}
                value={cy.notes}
                onChange={(e) => updateMenstrualCycle(cy.id, { notes: e.target.value })}
                placeholder={t.notesPlaceholder}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              />
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteMenstrualCycle(cy.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف رکورد' : 'Delete Record'}
              </button>
            </div>
          </>
        );
      }

      case 'list': {
        const list = entityData as NonNullable<typeof store>['reusableLists'][number];
        return (
          <>
            <div className="space-y-4">
              <input
                type="text"
                value={list.title}
                onChange={(e) => updateReusableList(list.id, { title: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={list.kind}
                  onChange={(e) => updateReusableList(list.id, { kind: e.target.value as typeof list.kind })}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs"
                >
                  <option value="shopping">{isFa ? 'خرید' : 'Shopping'}</option>
                  <option value="packing">{isFa ? 'بسته‌بندی' : 'Packing'}</option>
                  <option value="checklist">{isFa ? 'چک‌لیست' : 'Checklist'}</option>
                  <option value="templates">{isFa ? 'قالب' : 'Template'}</option>
                  <option value="custom">{isFa ? 'سفارشی' : 'Custom'}</option>
                </select>
                <button
                  type="button"
                  onClick={() => resetReusableListChecks(list.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] px-2.5 py-1.5 text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> {isFa ? 'ریست تیک‌ها' : 'Reset Checks'}
                </button>
                <button
                  type="button"
                  onClick={() => duplicateReusableList(list.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] px-2.5 py-1.5 text-xs"
                >
                  <Copy className="w-3.5 h-3.5" /> {isFa ? 'کپی' : 'Duplicate'}
                </button>
              </div>
              <div className="space-y-1.5">
                {list.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleReusableListItem(list.id, it.id)}
                      className="flex items-center gap-2 flex-1 min-w-0 text-start"
                    >
                      <span
                        className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                          it.checked ? 'bg-[var(--dl-success)] border-[var(--dl-success)] text-white' : 'border-[var(--dl-border)]'
                        }`}
                      >
                        {it.checked && <Check className="w-3 h-3" />}
                      </span>
                      <span className={`truncate ${it.checked ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'}`}>
                        {it.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => promoteListItemToTask(list.id, it.id, today)}
                      className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dl-primary-soft-ink)]"
                    >
                      + {isFa ? 'تسک' : 'Task'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateReusableList(list.id, { items: list.items.filter((x) => x.id !== it.id) })}
                      className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newListItemTitle}
                  onChange={(e) => setNewListItemTitle(e.target.value)}
                  placeholder={isFa ? 'مورد جدید...' : 'Add item...'}
                  className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newListItemSec}
                  onChange={(e) => setNewListItemSec(e.target.value)}
                  placeholder={isFa ? 'بخش' : 'Section'}
                  className="w-24 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newListItemTitle.trim()) return;
                    updateReusableList(list.id, {
                      items: [
                        ...list.items,
                        {
                          id: `litem-${Date.now()}`,
                          title: newListItemTitle.trim(),
                          section: newListItemSec.trim() || (isFa ? 'عمومی' : 'General'),
                          checked: false,
                          promotedTaskId: null,
                        },
                      ],
                    });
                    setNewListItemTitle('');
                  }}
                  className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteReusableList(list.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف لیست' : 'Delete List'}
              </button>
            </div>
          </>
        );
      }

      case 'focus': {
        const fs = entityData as NonNullable<typeof store>['focusSessions'][number];
        return (
          <>
            <div className="space-y-4">
              <input
                type="text"
                value={fs.taskTitle ?? ''}
                onChange={(e) => updateFocusSession(fs.id, { taskTitle: e.target.value })}
                placeholder={isFa ? 'عنوان جلسه تمرکز...' : 'Focus session label...'}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-base font-semibold text-[var(--dl-ink)]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'مدت (دقیقه)' : 'Duration (min)'}</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={fs.durationMinutes}
                    onChange={(e) => updateFocusSession(fs.id, { durationMinutes: Math.max(1, Number(e.target.value) || 25) })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'تسک مرتبط' : 'Linked task'}</label>
                  <select
                    value={fs.taskId ?? ''}
                    onChange={(e) => {
                      const tk = activeTasks.find((x) => x.id === e.target.value);
                      updateFocusSession(fs.id, { taskId: tk?.id ?? null, taskTitle: tk?.title ?? fs.taskTitle });
                    }}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-2 text-xs"
                  >
                    <option value="">{isFa ? 'عمومی' : 'General focus'}</option>
                    {activeTasks.slice(0, 50).map((tk) => (
                      <option key={tk.id} value={tk.id}>{tk.title}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={fs.completed}
                  onChange={(e) => updateFocusSession(fs.id, { completed: e.target.checked })}
                  className="h-4 w-4 accent-[var(--dl-primary)]"
                />
                {isFa ? 'تکمیل شده' : 'Completed'}
              </label>
              <div className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDateLabel(fs.startedAt.slice(0, 10), calSys, digits, false, lang)} · {formatDigits(fs.startedAt.slice(11, 16), digits)}
              </div>
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteFocusSession(fs.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف جلسه' : 'Delete Session'}
              </button>
            </div>
          </>
        );
      }

      case 'reflection': {
        const ref = entityData as NonNullable<typeof store>['reflections'][number];
        return (
          <>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase text-[var(--dl-primary-text)]">{ref.period}</span>
                <span className="text-[var(--dl-ink-muted)] tabular-nums">
                  {formatDateLabel(ref.date, calSys, digits, store.preferences.showDualDates, lang)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'حال و هوا' : 'Mood'}</label>
                  <input
                    type="text"
                    value={ref.mood}
                    onChange={(e) =>
                      saveReflection({
                        date: ref.date,
                        period: ref.period,
                        energyLevel: ref.energyLevel,
                        mood: e.target.value,
                        wins: ref.wins,
                        blockers: ref.blockers,
                        notes: ref.notes,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dl-ink-muted)] mb-1">{isFa ? 'انرژی (۱ تا ۵)' : 'Energy (1–5)'}</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={ref.energyLevel}
                    onChange={(e) =>
                      saveReflection({
                        date: ref.date,
                        period: ref.period,
                        energyLevel: Math.min(5, Math.max(1, Number(e.target.value) || 3)),
                        mood: ref.mood,
                        wins: ref.wins,
                        blockers: ref.blockers,
                        notes: ref.notes,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'دستاوردها' : 'Wins'}</label>
                <textarea
                  rows={2}
                  value={ref.wins}
                  onChange={(e) =>
                    saveReflection({
                      date: ref.date,
                      period: ref.period,
                      energyLevel: ref.energyLevel,
                      mood: ref.mood,
                      wins: e.target.value,
                      blockers: ref.blockers,
                      notes: ref.notes,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{isFa ? 'موانع' : 'Blockers'}</label>
                <textarea
                  rows={2}
                  value={ref.blockers}
                  onChange={(e) =>
                    saveReflection({
                      date: ref.date,
                      period: ref.period,
                      energyLevel: ref.energyLevel,
                      mood: ref.mood,
                      wins: ref.wins,
                      blockers: e.target.value,
                      notes: ref.notes,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.notes}</label>
                <textarea
                  rows={3}
                  value={ref.notes}
                  onChange={(e) =>
                    saveReflection({
                      date: ref.date,
                      period: ref.period,
                      energyLevel: ref.energyLevel,
                      mood: ref.mood,
                      wins: ref.wins,
                      blockers: ref.blockers,
                      notes: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end border-t border-[var(--dl-border-soft)] pt-3">
              <button
                type="button"
                onClick={() => {
                  deleteReflection(ref.id);
                  closeDetail();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isFa ? 'حذف مرور' : 'Delete Review'}
              </button>
            </div>
          </>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div
      className={`fixed z-50 flex bg-black/55 ${wrapperLayout}`}
      role="dialog"
      aria-modal="true"
      aria-label={getEntityKindLabel(detailTarget.kind, isFa)}
      data-testid="universal-detail-sheet"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeDetail();
      }}
    >
      <div className={panelClass}>
        {/* Mobile drag handle indicator */}
        {!isFullScreen && (
          <div className="md:hidden flex justify-center pt-2 pb-1 shrink-0">
            <div className="h-1 w-10 rounded-full bg-[var(--dl-border)]" />
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--dl-border-soft)] px-5 py-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {detailStack.length > 1 && (
              <button
                type="button"
                onClick={popDetail}
                aria-label={isFa ? 'بازگشت' : 'Back'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
              >
                {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              </button>
            )}
            <span className="text-xs font-bold text-[var(--dl-ink)] truncate">
              {getEntityKindLabel(detailTarget.kind, isFa)}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${statusMeta.cls}`}
              data-testid="detail-save-status"
            >
              <StatusIcon className="w-3 h-3" />
              <span>{statusMeta.label}</span>
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsFullScreen((v) => !v)}
              aria-label={isFullScreen ? (isFa ? 'حالت پنل' : 'Exit fullscreen') : isFa ? 'تمام‌صفحه' : 'Expand fullscreen'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
            >
              {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={closeDetail}
              aria-label={t.closeDetailAria}
              data-testid="close-detail-sheet"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {detailTarget.kind === 'task'
            ? renderTaskDetail()
            : detailTarget.kind === 'project'
              ? renderProjectDetail()
              : detailTarget.kind === 'plan'
                ? renderPlanDetail()
                : renderRemainingEntities()}
        </div>
      </div>
    </div>
  );
};
