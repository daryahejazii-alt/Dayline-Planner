import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Ban,
  Check,
  Lock,
  Mic,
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
import type { AIDraft, Priority, Task } from '../../schema/dayline';
import { DualDatePicker } from '../shared/DualDatePicker';
import { TaskRow } from '../shared/TaskRow';

export const QuickAddModal: React.FC = () => {
  const { store, quickAddOpen, setQuickAddOpen, quickAddDefaults, createTask, createRecurrenceSeries } = useDayline();
  const [title, setTitle] = useState('');
  const [scheduledDate, setScheduledDate] = useState<string | null>(todayIso());
  const [deadline, setDeadline] = useState<string | null>(null);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [priority, setPriority] = useState<Priority>('medium');
  const [projectId, setProjectId] = useState<string>('');
  const [planId, setPlanId] = useState<string | null>(null);
  const [isMainThree, setIsMainThree] = useState(false);
  const [repeatType, setRepeatType] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [repeatWeeks, setRepeatWeeks] = useState(4);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!quickAddOpen) return;
    setScheduledDate(
      quickAddDefaults && quickAddDefaults.scheduledDate !== undefined
        ? quickAddDefaults.scheduledDate
        : todayIso()
    );
    const nextStart = quickAddDefaults?.startTime ?? '';
    const nextEnd = quickAddDefaults?.endTime ?? '';
    setStartTime(nextStart);
    setEndTime(nextEnd);
    if (typeof quickAddDefaults?.estimatedMinutes === 'number' && quickAddDefaults.estimatedMinutes >= 5) {
      setEstimatedMinutes(quickAddDefaults.estimatedMinutes);
    } else if (nextStart && nextEnd) {
      const [sh, sm] = nextStart.split(':').map(Number);
      const [eh, em] = nextEnd.split(':').map(Number);
      const diff = (eh * 60 + em) - (sh * 60 + sm);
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
        reminderTime: null,
      });
    } else {
      createTask({
        title: title.trim(),
        scheduledDate,
        deadline,
        planId: planId || null,
        startTime: startTime || null,
        endTime: endTime || null,
        estimatedMinutes,
        priority,
        isImportant: priority === 'high' || priority === 'urgent',
        isUrgent: priority === 'urgent',
        isMainThree,
        projectId: projectId || null,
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
    setQuickAddOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.quickAddAria}
    >
      <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#ECEFF5] dark:border-[#272133] pb-3">
          <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.quickAddTitle}</h2>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            aria-label={t.closeQuickAddAria}
            className="rounded-lg p-2 text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {linkedPlan && (
            <div className="flex items-center justify-between rounded-lg border border-[#D4C7E3] dark:border-[#3B304D] bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs text-[var(--dl-primary-soft-ink)]">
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
          <div>
            <label htmlFor="quick-title" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1.5">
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
              className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-3.5 py-2.5 text-sm text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] focus:border-[var(--dl-primary)] focus:outline-none"
            />
            {error && <p className="mt-1 text-xs text-[#B33922] dark:text-[#F09B85]">{error}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DualDatePicker
              id="quick-scheduled"
              label={t.scheduledDate}
              value={scheduledDate}
              onChange={setScheduledDate}
            />
            <DualDatePicker
              id="quick-deadline"
              label={t.deadlineOptional}
              value={deadline}
              onChange={setDeadline}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="quick-start" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1.5">
                {t.start}
              </label>
              <input
                id="quick-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="quick-end" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1.5">
                {t.end}
              </label>
              <input
                id="quick-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="quick-est" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1.5">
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
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="quick-priority" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1.5">
                {t.priority}
              </label>
              <select
                id="quick-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="low">{t.prioLow}</option>
                <option value="medium">{t.prioMedium}</option>
                <option value="high">{t.prioHigh}</option>
                <option value="urgent">{t.prioUrgent}</option>
              </select>
            </div>
            <div>
              <label htmlFor="quick-project" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1.5">
                {t.project}
              </label>
              <select
                id="quick-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-3 py-2 text-sm min-h-[42px]"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center rounded-xl border border-[#ECEFF5] dark:border-[#272133] bg-[#F8FAFD] dark:bg-[#16131C] p-3">
            <div>
              <label htmlFor="quick-repeat" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.recurrenceLabel}
              </label>
              <select
                id="quick-repeat"
                value={repeatType}
                onChange={(e) => setRepeatType(e.target.value as typeof repeatType)}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-1.5 text-xs"
              >
                <option value="none">{t.repeatNone}</option>
                <option value="daily">{t.repeatDaily}</option>
                <option value="weekly">{t.repeatWeekly}</option>
                <option value="monthly">{t.repeatMonthly}</option>
              </select>
            </div>
            {repeatType !== 'none' ? (
              <div>
                <label htmlFor="quick-repeat-weeks" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                  {t.repeatWeeks}
                </label>
                <input
                  id="quick-repeat-weeks"
                  type="number"
                  min={1}
                  max={520}
                  value={repeatWeeks}
                  onChange={(e) => setRepeatWeeks(Number(e.target.value) || 4)}
                  className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
            ) : (
              <label className="flex items-center gap-2 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] cursor-pointer pt-2">
                <input
                  type="checkbox"
                  checked={isMainThree}
                  onChange={(e) => setIsMainThree(e.target.checked)}
                  className="h-4 w-4 accent-[#6F4D8C] dark:accent-[#9B74BE]"
                />
                {t.addToMainThree}
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#ECEFF5] dark:border-[#272133]">
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="rounded-lg px-4 py-2 text-sm text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] min-h-[42px]"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--dl-primary)] px-5 py-2 text-sm font-medium text-white hover:bg-[var(--dl-primary-hover)] min-h-[42px]"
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
    setTaskStatus,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    archiveTask,
    softDeleteTask,
  } = useDayline();
  const [newSubTitle, setNewSubTitle] = useState('');

  if (!store || !selectedTaskId) return null;
  const task = store.tasks.find((t) => t.id === selectedTaskId);
  if (!task) return null;

  const lang = store.preferences.language;
  const t = getTranslations(lang).modals;
  const taskSubtasks = store.subtasks.filter((s) => s.taskId === task.id && !s.deletedAt);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label={t.detailAria(task.title)}
    >
      <div className="w-full max-w-md bg-white dark:bg-[#1B1722] h-full overflow-y-auto border-s border-[#E4EAF2] dark:border-[#30293D] p-5 flex flex-col justify-between shadow-2xl">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#ECEFF5] dark:border-[#272133] pb-3">
            <span className="text-xs font-medium text-[#64596E] dark:text-[#B6ACC2]">{t.detailHeader}</span>
            <button
              type="button"
              onClick={() => setSelectedTaskId(null)}
              aria-label={t.closeDetailAria}
              className="rounded-lg p-2 text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label htmlFor="detail-title" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
              {t.title}
            </label>
            <input
              id="detail-title"
              type="text"
              value={task.title}
              onChange={(e) => updateTask(task.id, { title: e.target.value })}
              className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-3 py-2 text-sm font-medium text-[#342A3D] dark:text-[#F2EDF7]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTaskStatus(task.id, task.status === 'done' ? 'pending' : 'done')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                task.status === 'done'
                  ? 'border-[#3D7A5A] bg-[#E2EBE0] dark:bg-[#1B2C24] text-[#224A34] dark:text-[#8CD1AC]'
                  : 'border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7]'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              {task.status === 'done' ? t.completed : t.completeTask}
            </button>

            <button
              type="button"
              onClick={() => setTaskStatus(task.id, task.status === 'wont_do' ? 'pending' : 'wont_do')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                task.status === 'wont_do'
                  ? 'border-[#8D8298] dark:border-[#5B506B] bg-[#ECE8F0] dark:bg-[#2E263B] text-[#342A3D] dark:text-[#F2EDF7]'
                  : 'border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#64596E] dark:text-[#B6ACC2]'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              {t.wontDo}
            </button>

            <button
              type="button"
              onClick={() => updateTask(task.id, { protected: !task.protected })}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                task.protected
                  ? 'border-[#6F4D8C] dark:border-[#8B63AE] bg-[#E9DFF3] dark:bg-[#2E233D] text-[#4C2F66] dark:text-[#DEC9F2]'
                  : 'border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#64596E] dark:text-[#B6ACC2]'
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
              onChange={(d) => updateTask(task.id, { scheduledDate: d })}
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
              <label htmlFor="detail-start" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.startTime}
              </label>
              <input
                id="detail-start"
                type="time"
                value={task.startTime ?? ''}
                onChange={(e) => updateTask(task.id, { startTime: e.target.value || null })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="detail-end" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.endTime}
              </label>
              <input
                id="detail-end"
                type="time"
                value={task.endTime ?? ''}
                onChange={(e) => updateTask(task.id, { endTime: e.target.value || null })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] cursor-pointer">
              <input
                type="checkbox"
                checked={task.isImportant}
                onChange={(e) => updateTask(task.id, { isImportant: e.target.checked })}
                className="h-4 w-4 accent-[#6F4D8C] dark:accent-[#9B74BE]"
              />
              {t.importantEisen}
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] cursor-pointer">
              <input
                type="checkbox"
                checked={task.isUrgent}
                onChange={(e) => updateTask(task.id, { isUrgent: e.target.checked })}
                className="h-4 w-4 accent-[#6F4D8C] dark:accent-[#9B74BE]"
              />
              {t.urgentEisen}
            </label>
          </div>

          <div>
            <label htmlFor="detail-notes" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
              {t.notes}
            </label>
            <textarea
              id="detail-notes"
              rows={3}
              value={task.notes}
              onChange={(e) => updateTask(task.id, { notes: e.target.value })}
              className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-3 py-2 text-sm text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C]"
              placeholder={t.notesPlaceholder}
            />
          </div>

          <div className="border-t border-[#ECEFF5] dark:border-[#272133] pt-3">
            <h3 className="text-xs font-semibold text-[#342A3D] dark:text-[#F2EDF7] mb-2">
              {t.subtasksTitle}
            </h3>
            <div className="space-y-1.5">
              {taskSubtasks.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#ECEFF5] dark:border-[#2C2538] bg-white dark:bg-[#16131C] px-2.5 py-1.5">
                  <label className="flex items-center gap-2 text-xs text-[#342A3D] dark:text-[#F2EDF7] cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={sub.done}
                      onChange={() => toggleSubtask(sub.id)}
                      className="h-4 w-4 accent-[#6F4D8C] dark:accent-[#9B74BE]"
                    />
                    <span className={sub.done ? 'line-through text-[#8D8298] dark:text-[#7D728C]' : ''}>{sub.title}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => deleteSubtask(sub.id)}
                    aria-label={t.deleteSubtaskAria(sub.title)}
                    className="p-1 text-[#8D8298] dark:text-[#9489A3] hover:text-[#B33922] dark:hover:text-[#F09B85]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                value={newSubTitle}
                onChange={(e) => setNewSubTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSubtask(task.id, newSubTitle);
                    setNewSubTitle('');
                  }
                }}
                placeholder={t.newSubtaskPlaceholder}
                className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  addSubtask(task.id, newSubTitle);
                  setNewSubTitle('');
                }}
                className="rounded-lg bg-[#E9DFF3] dark:bg-[#2E233D] px-3 py-1.5 text-xs font-medium text-[#5D3E78] dark:text-[#DEC9F2] hover:bg-[#DDD0EB] dark:hover:bg-[#3A2B4D]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-[#ECEFF5] dark:border-[#272133] pt-3">
          <button
            type="button"
            onClick={() => {
              archiveTask(task.id);
              setSelectedTaskId(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] px-3 py-2 text-xs text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F0D2CA] dark:border-[#5D362D] bg-[#FDF5F2] dark:bg-[#33201C] px-3 py-2 text-xs font-medium text-[#A94429] dark:text-[#F09B85] hover:bg-[#F9E8E2] dark:hover:bg-[#402823]"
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
  const { store, searchOpen, setSearchOpen, setSelectedTaskId, setActiveTab } = useDayline();
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    if (!store || !query.trim()) return { tasks: [] as Task[], plans: [] as Array<{ id: string; title: string }>, projects: [] as Array<{ id: string; title: string }> };
    const q = query.trim().toLowerCase();
    const tasks = store.tasks
      .filter((t) => !t.deletedAt && (t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q)))
      .slice(0, 12);
    const plans = store.plans
      .filter((p) => !p.deletedAt && p.title.toLowerCase().includes(q))
      .slice(0, 4);
    const projects = store.projects
      .filter((p) => !p.deletedAt && p.title.toLowerCase().includes(q))
      .slice(0, 4);
    return { tasks, plans, projects };
  }, [store, query]);

  if (!searchOpen || !store) return null;
  const t = getTranslations(store.preferences.language).modals;
  const totalResults = matches.tasks.length + matches.plans.length + matches.projects.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-16"
      role="dialog"
      aria-modal="true"
      aria-label={t.searchAria}
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 shadow-2xl">
        <div className="flex items-center gap-2 border-b border-[#ECEFF5] dark:border-[#272133] pb-3">
          <Search className="w-4 h-4 text-[#64596E] dark:text-[#B6ACC2]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="flex-1 bg-transparent text-sm text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label={t.closeSearchAria}
            className="rounded-lg p-1.5 text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 max-h-80 overflow-y-auto space-y-2">
          {!query.trim() ? (
            <p className="py-6 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.searchPrompt}</p>
          ) : totalResults === 0 ? (
            <p className="py-6 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.searchNoResults}</p>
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
                    setActiveTab('plan');
                  }}
                  className="w-full text-start rounded-xl border border-[#ECEFF5] dark:border-[#272133] px-3 py-2 text-xs text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F7F3FB] dark:hover:bg-[#241F2E]"
                >
                  {p.title}
                </button>
              ))}
              {matches.projects.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setActiveTab('plan');
                  }}
                  className="w-full text-start rounded-xl border border-[#ECEFF5] dark:border-[#272133] px-3 py-2 text-xs text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F7F3FB] dark:hover:bg-[#241F2E]"
                >
                  {pr.title}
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

    // Prefer MediaRecorder + Gemini server transcription (accurate Persian + English)
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        chunksRef.current = [];
        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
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
        // Fall through to Web Speech API if available
      }
    }

    // Fallback: Web Speech API (supports fa-IR and en-US)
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
        rec.onend = () => {
          setRecording(false);
        };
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
              protected: tk.protected,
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
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.aiModalAria}
    >
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#ECEFF5] dark:border-[#272133] pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#6F4D8C] dark:text-[#C9B0E3]" />
            <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.aiTitle}</h2>
          </div>
          <button
            type="button"
            onClick={() => setAiModalOpen(false)}
            aria-label={t.closeAiAria}
            className="rounded-lg p-2 text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-[#64596E] dark:text-[#B6ACC2] leading-relaxed">
          {t.aiDesc}
        </p>

        <div className="mt-3 flex items-center gap-1 rounded-lg bg-[#F2F5FA] dark:bg-[#241F2E] p-1 w-fit">
          <button
            type="button"
            onClick={() => setMode('gemini')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'gemini' ? 'bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] shadow-sm' : 'text-[#64596E] dark:text-[#B6ACC2]'
            }`}
          >
            {t.aiServerMode}
          </button>
          <button
            type="button"
            onClick={() => setMode('chatgpt_json')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'chatgpt_json' ? 'bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] shadow-sm' : 'text-[#64596E] dark:text-[#B6ACC2]'
            }`}
          >
            {t.aiJsonMode}
          </button>
        </div>

        {mode === 'gemini' ? (
          <div className="mt-4 space-y-3">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label htmlFor="ai-goal-input" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2]">
                  {t.aiGoalLabel}
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={micLang}
                    onChange={(e) => setMicLang(e.target.value as 'auto' | 'fa' | 'en')}
                    data-testid="ai-mic-lang"
                    aria-label="Voice language"
                    className="rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2 py-1 text-[11px]"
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
                        ? 'border-[#A94429] bg-[#FDF5F2] dark:bg-[#33201C] text-[#A94429] dark:text-[#F09B85] animate-pulse'
                        : 'border-[#D8E0EB] dark:border-[#3B334B] bg-[#FAFBFD] dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] hover:border-[var(--dl-primary)]'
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
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={busy || transcribing}
              onClick={() => void handleGeneratePlan()}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] disabled:opacity-60 min-h-[40px]"
            >
              <Sparkles className="w-4 h-4" />
              {busy ? t.aiGenerating : t.aiGenerateBtn}
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label htmlFor="ai-json-paste" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2]">
              {t.aiJsonLabel}
            </label>
            <textarea
              id="ai-json-paste"
              rows={4}
              dir="ltr"
              value={jsonPaste}
              onChange={(e) => setJsonPaste(e.target.value)}
              placeholder='[{"title": "Design review", "estimatedMinutes": 45, "priority": "high"}]'
              className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-xs font-mono-num"
            />
            <button
              type="button"
              onClick={handleImportChatGptJson}
              className="rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)]"
            >
              {t.aiPreviewJsonBtn}
            </button>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-[#F0D2CA] dark:border-[#5D362D] bg-[#FDF5F2] dark:bg-[#33201C] p-3 text-xs text-[#A94429] dark:text-[#F09B85]">
            {error}
          </div>
        )}

        <div className="mt-5 space-y-4">
          {store.aiDrafts.map((draft) => (
            <div key={draft.id} className="rounded-xl border border-[#E4EAF2] dark:border-[#30293D] bg-[#FAFBFD] dark:bg-[#16131C] p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-semibold text-[#342A3D] dark:text-[#F2EDF7]">{draft.summary}</p>
                <span className="text-[11px] text-[#64596E] dark:text-[#B6ACC2]">
                  {formatDateLabel(draft.createdAt.slice(0, 10), store.preferences.primaryCalendar, store.preferences.digitStyle, false, lang)}
                </span>
              </div>
              <div className="space-y-2">
                {draft.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#342A3D] dark:text-[#F2EDF7]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-[#64596E] dark:text-[#B6ACC2]">
                        {item.action === 'schedule_task' ? t.aiScheduleAction : t.aiCreateAction}
                        {item.startTime ? ` · ${formatDigits(item.startTime, store.preferences.digitStyle)}` : ''}
                        {item.estimatedMinutes ? ` · ${formatDigits(item.estimatedMinutes, store.preferences.digitStyle)} ${minUnit}` : ''}
                      </p>
                      <p className="mt-1 text-xs text-[#5D3E78] dark:text-[#C9B0E3]">{item.reason}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.itemStatus === 'pending' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => approveAIDraftItem(draft.id, item.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E2EBE0] dark:bg-[#1B2C24] px-2.5 py-1.5 text-xs font-medium text-[#224A34] dark:text-[#8CD1AC] hover:bg-[#D2E2CE] dark:hover:bg-[#233A2F]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {t.approve}
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectAIDraftItem(draft.id, item.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E4EAF2] dark:border-[#30293D] px-2.5 py-1.5 text-xs text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
                          >
                            {t.reject}
                          </button>
                        </>
                      ) : (
                        <span className="text-xs font-medium text-[#64596E] dark:text-[#B6ACC2]">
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
