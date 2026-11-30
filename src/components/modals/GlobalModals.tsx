import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Link2,
  Lock,
  Mic,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { getTranslations } from '../../i18n/translations';
import type { AIDraft, Priority, Task, TaskBucket } from '../../schema/dayline';
import { DualDatePicker } from '../shared/DualDatePicker';
import { TaskRow } from '../shared/TaskRow';

export const QuickAddModal: React.FC = () => {
  const { store, quickAddOpen, setQuickAddOpen, quickAddDefaults, createTask, createRecurrenceSeries } = useDayline();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'task' | 'appointment'>('task');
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
  const [error, setError] = useState('');

  useEffect(() => {
    if (!quickAddOpen) return;
    setScheduledDate(
      quickAddDefaults && quickAddDefaults.scheduledDate !== undefined
        ? quickAddDefaults.scheduledDate
        : todayIso()
    );
    setKind(quickAddDefaults?.kind ?? 'task');
    setBucket(quickAddDefaults?.bucket ?? 'active');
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
    setError('');
  }, [quickAddOpen, quickAddDefaults]);

  if (!quickAddOpen || !store) return null;
  const lang = store.preferences.language;
  const t = getTranslations(lang).modals;
  const linkedPlan = planId ? store.plans.find((p) => p.id === planId && !p.deletedAt) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t.titleRequiredError);
      return;
    }

    if (repeatType !== 'none' && scheduledDate) {
      createRecurrenceSeries({
        title: title.trim(),
        type: repeatType,
        interval: 1,
        daysOfWeek: [],
        calendarSystem: store.preferences.primaryCalendar,
        startDate: scheduledDate,
        endCondition: 'after_weeks',
        afterWeeks: repeatWeeks,
        startTime: startTime || null,
        endTime: endTime || null,
        estimatedMinutes,
        priority,
        isImportant: priority === 'high' || priority === 'urgent',
        isUrgent: priority === 'urgent',
        projectId: projectId || null,
        kind,
        tagIds: [],
        reminderTime: null,
      });
    } else {
      createTask({
        title: title.trim(),
        scheduledDate: bucket === 'active' ? scheduledDate : null,
        deadline,
        isHardDeadline,
        planId: planId || null,
        startTime: startTime || null,
        endTime: endTime || null,
        estimatedMinutes,
        priority,
        isImportant: priority === 'high' || priority === 'urgent',
        isUrgent: priority === 'urgent',
        isMainThree,
        projectId: projectId || null,
        kind,
        bucket,
        protected: kind === 'appointment' || isHardDeadline,
      });
    }

    setTitle('');
    setStartTime('');
    setEndTime('');
    setEstimatedMinutes(30);
    setPlanId(null);
    setError('');
    setRepeatType('none');
    setIsMainThree(false);
    setIsHardDeadline(false);
    setQuickAddOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.quickAddAria}
    >
      <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
          <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.quickAddTitle}</h2>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            aria-label={t.closeQuickAddAria}
            className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {linkedPlan && (
            <div className="flex items-center justify-between rounded-lg border border-[var(--dl-border)] bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs text-[var(--dl-primary-soft-ink)]">
              <span className="truncate font-medium">↳ {linkedPlan.title}</span>
              <button type="button" onClick={() => setPlanId(null)} aria-label="Unlink plan" className="ms-2 font-bold hover:opacity-75">
                ×
              </button>
            </div>
          )}

          <div>
            <label htmlFor="quick-title" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">
              {t.taskTitleLabel}
            </label>
            <input
              id="quick-title"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder={t.taskTitlePlaceholder}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--dl-ink)] focus:border-[var(--dl-primary)] focus:outline-none"
            />
            {error && <p className="mt-1 text-xs text-[var(--dl-danger)]">{error}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">{t.kindLabel}</label>
              <div className="flex rounded-xl bg-[var(--dl-surface-muted)] p-1">
                <button
                  type="button"
                  onClick={() => setKind('task')}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-medium ${
                    kind === 'task' ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {t.kindTask}
                </button>
                <button
                  type="button"
                  onClick={() => setKind('appointment')}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-medium ${
                    kind === 'appointment' ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {t.kindAppointment}
                </button>
              </div>
            </div>

            <DualDatePicker
              id="quick-scheduled"
              label={t.scheduledDate}
              value={scheduledDate}
              onChange={setScheduledDate}
            />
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
            <div className="space-y-4 pt-2 border-t border-[var(--dl-border-soft)]">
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

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="quick-start" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                    {t.start}
                  </label>
                  <input
                    id="quick-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="quick-end" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                    {t.end}
                  </label>
                  <input
                    id="quick-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="quick-est" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                    {t.durationMin}
                  </label>
                  <input
                    id="quick-est"
                    type="number"
                    min={5}
                    max={480}
                    step={5}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 30)}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="quick-priority" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                    {t.priority}
                  </label>
                  <select
                    id="quick-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as Priority)}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
                  >
                    <option value="low">{t.prioLow}</option>
                    <option value="medium">{t.prioMedium}</option>
                    <option value="high">{t.prioHigh}</option>
                    <option value="urgent">{t.prioUrgent}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="quick-project" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                    {t.project}
                  </label>
                  <select
                    id="quick-project"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
                  >
                    <option value="">{t.noProject}</option>
                    {store.projects
                      .filter((p) => !p.deletedAt)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3">
                <div>
                  <label htmlFor="quick-repeat" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                    {t.recurrenceLabel}
                  </label>
                  <select
                    id="quick-repeat"
                    value={repeatType}
                    onChange={(e) => setRepeatType(e.target.value as typeof repeatType)}
                    className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs"
                  >
                    <option value="none">{t.repeatNone}</option>
                    <option value="daily">{t.repeatDaily}</option>
                    <option value="weekdays">{t.repeatWeekdays}</option>
                    <option value="weekly">{t.repeatWeekly}</option>
                    <option value="monthly">{t.repeatMonthly}</option>
                  </select>
                </div>
                {repeatType !== 'none' ? (
                  <div>
                    <label htmlFor="quick-repeat-weeks" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                      {t.repeatWeeks}
                    </label>
                    <input
                      id="quick-repeat-weeks"
                      type="number"
                      min={1}
                      max={520}
                      value={repeatWeeks}
                      onChange={(e) => setRepeatWeeks(Number(e.target.value) || 4)}
                      className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                ) : (
                  <label className="flex items-center gap-2 text-xs font-medium text-[var(--dl-ink)] cursor-pointer pt-2">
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

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--dl-border-soft)]">
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="rounded-xl px-4 py-2 text-sm text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] min-h-[42px]"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--dl-primary)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--dl-primary-hover)] min-h-[42px]"
            >
              {t.saveTask}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const TaskDetailDrawer: React.FC = () => {
  const {
    store,
    selectedTaskId,
    setSelectedTaskId,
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
  } = useDayline();

  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubMin, setNewSubMin] = useState(15);
  const [blockerPickId, setBlockerPickId] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [pendingScopePatch, setPendingScopePatch] = useState<Partial<Task> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!store || !selectedTaskId) return null;
  const task = store.tasks.find((t) => t.id === selectedTaskId);
  if (!task) return null;

  const lang = store.preferences.language;
  const t = getTranslations(lang).modals;
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const taskSubtasks = store.subtasks.filter((s) => s.taskId === task.id && !s.deletedAt);
  const remainingMinutes = Math.max(0, (task.estimatedMinutes || 0) - (task.actualMinutes || 0));

  const candidateBlockers = store.tasks.filter(
    (other) => !other.deletedAt && other.id !== task.id && !(task.blockedByIds ?? []).includes(other.id)
  );

  const applyTaskChange = (patch: Partial<Task>, promptScope = false) => {
    if (promptScope && task.seriesId) {
      setPendingScopePatch(patch);
    } else {
      updateTask(task.id, patch);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55" role="dialog" aria-modal="true" aria-label={t.detailAria(task.title)}>
      <div className="w-full max-w-md bg-[var(--dl-surface)] h-full overflow-y-auto border-s border-[var(--dl-border)] p-5 flex flex-col justify-between shadow-2xl">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
            <span className="text-xs font-semibold text-[var(--dl-ink-muted)]">{t.detailHeader}</span>
            <button
              type="button"
              onClick={() => {
                setPendingScopePatch(null);
                setSelectedTaskId(null);
              }}
              aria-label={t.closeDetailAria}
              className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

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

          <div>
            <label htmlFor="detail-title" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {t.title}
            </label>
            <input
              id="detail-title"
              type="text"
              value={task.title}
              onChange={(e) => applyTaskChange({ title: e.target.value }, false)}
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm font-medium text-[var(--dl-ink)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTaskStatus(task.id, task.status === 'done' ? 'pending' : 'done')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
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
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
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
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                task.protected
                  ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                  : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
              }`}
            >
              {task.protected ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {task.protected ? t.aiLockActive : t.aiLock}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="detail-start" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {t.startTime}
              </label>
              <input
                id="detail-start"
                type="time"
                value={task.startTime ?? ''}
                onChange={(e) => applyTaskChange({ startTime: e.target.value || null }, true)}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="detail-end" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {t.endTime}
              </label>
              <input
                id="detail-end"
                type="time"
                value={task.endTime ?? ''}
                onChange={(e) => applyTaskChange({ endTime: e.target.value || null }, true)}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Est / Actual / Remaining */}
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
                {formatDigits(remainingMinutes, digits)}m
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={task.isImportant}
                onChange={(e) => updateTask(task.id, { isImportant: e.target.checked })}
                className="h-4 w-4 accent-[var(--dl-primary)]"
              />
              {t.importantEisen}
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={task.isUrgent}
                onChange={(e) => updateTask(task.id, { isUrgent: e.target.checked })}
                className="h-4 w-4 accent-[var(--dl-primary)]"
              />
              {t.urgentEisen}
            </label>
          </div>

          <div>
            <label htmlFor="detail-notes" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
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
          </div>

          {/* Subtasks with per-subtask estimated minutes */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3">
            <h3 className="text-xs font-semibold text-[var(--dl-ink)] mb-2">{t.subtasksTitle}</h3>
            <div className="space-y-1.5">
              {taskSubtasks.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5">
                  <label className="flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={sub.done}
                      onChange={() => toggleSubtask(sub.id)}
                      className="h-4 w-4 accent-[var(--dl-primary)]"
                    />
                    <span className={`truncate ${sub.done ? 'line-through text-[var(--dl-ink-subtle)]' : ''}`}>{sub.title}</span>
                  </label>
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
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSubtask(task.id, newSubTitle, newSubMin);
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
                  addSubtask(task.id, newSubTitle, newSubMin);
                  setNewSubTitle('');
                }}
                className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-medium text-[var(--dl-primary-soft-ink)]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Prerequisite Dependencies */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2">
            <h3 className="text-xs font-semibold text-[var(--dl-ink)]">{t.dependenciesTitle}</h3>
            {(task.blockedByIds ?? []).length === 0 ? (
              <p className="text-[11px] text-[var(--dl-ink-muted)]">{t.noBlockers}</p>
            ) : (
              <div className="space-y-1">
                {(task.blockedByIds ?? []).map((bId) => {
                  const blocker = store.tasks.find((x) => x.id === bId);
                  if (!blocker) return null;
                  return (
                    <div key={bId} className="flex items-center justify-between rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs">
                      <span className="truncate text-[var(--dl-ink)]">{blocker.title}</span>
                      <button type="button" onClick={() => removeTaskDependency(task.id, bId)} className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]">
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

          {/* Links & File Attachments */}
          <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--dl-ink)]">{t.linksTitle}</h3>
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
                    links: [...(task.links ?? []), { id: `lnk-${Date.now()}`, label: linkLabel.trim() || linkUrl.trim(), url: linkUrl.trim() }],
                  });
                  setLinkLabel('');
                  setLinkUrl('');
                }}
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

          {/* Schedule History */}
          {(task.scheduleHistory ?? []).length > 0 && (
            <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-1">
              <h3 className="text-xs font-semibold text-[var(--dl-ink-muted)]">{t.historyTitle}</h3>
              {(task.scheduleHistory ?? []).slice(-4).map((h, i) => (
                <div key={i} className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                  {h.fromDate ?? 'Inbox'} → {h.toDate ?? 'Inbox'} ({formatDateLabel(h.at.slice(0, 10), calSys, digits, false, lang)})
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-[var(--dl-border-soft)] pt-3">
          <button
            type="button"
            onClick={() => {
              archiveTask(task.id);
              setSelectedTaskId(null);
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
              setSelectedTaskId(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-danger)]/40 bg-[#FDF5F2] dark:bg-[#33201C] px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t.moveToTrash}
          </button>
        </div>
      </div>
    </div>
  );
};

export const GlobalSearchModal: React.FC = () => {
  const {
    store,
    searchOpen,
    setSearchOpen,
    setSelectedTaskId,
    openPlannerSection,
    openSettingsSection,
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
    matches.lists.length +
    matches.tags.length;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-16" role="dialog" aria-modal="true" aria-label={t.searchAria}>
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
                    setSelectedTaskId(task.id);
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
                    openPlannerSection('goals');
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
                    openPlannerSection('projects');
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
                    openPlannerSection('habits');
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
                    openSettingsSection('classes');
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
                    openSettingsSection('medicine');
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Medicine · {m.name}
                </button>
              ))}
              {matches.lists.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openSettingsSection('lists');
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
  const { store, authUser, authToken, aiModalOpen, setAiModalOpen, addAIDraft, approveAIDraftItem, rejectAIDraftItem } = useDayline();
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
          priority: (['low', 'medium', 'high', 'urgent'].includes(String(item.priority)) ? item.priority : 'medium') as Priority,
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
        <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[var(--dl-primary)]" />
            <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.aiTitle}</h2>
          </div>
          <button
            type="button"
            onClick={() => setAiModalOpen(false)}
            aria-label={t.closeAiAria}
            className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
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
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--dl-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--dl-primary-hover)] disabled:opacity-60 min-h-[40px]"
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
              className="rounded-xl bg-[var(--dl-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--dl-primary-hover)]"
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
