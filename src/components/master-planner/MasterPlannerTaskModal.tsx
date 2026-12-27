import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { Priority, Task } from '../../schema/dayline';
import {
  collectGoalScopedPlanIds,
  formatPlanBreadcrumbLabel,
  getPlanEffectiveStatus,
} from '../../core/masterPlanner';
import { todayIso } from '../../core/calendar';
import { DualDatePicker } from '../shared/DualDatePicker';
import { useDayline } from '../../state/DaylineContext';

interface MasterPlannerTaskModalProps {
  goalId?: string | null;
  defaultPlanId?: string | null;
  defaultScheduledDate?: string | null;
  editingTask?: Task | null;
  onClose: () => void;
}

export const MasterPlannerTaskModal: React.FC<MasterPlannerTaskModalProps> = ({
  goalId = null,
  defaultPlanId = null,
  defaultScheduledDate = null,
  editingTask = null,
  onClose,
}) => {
  const { store, createTask, updateTask, addSubtask, toggleSubtask, deleteSubtask, softDeleteTask } = useDayline();
  const lang = store?.preferences.language ?? 'en';
  const isFa = lang === 'fa';
  const today = todayIso();

  const [title, setTitle] = useState(editingTask?.title ?? '');
  const [planId, setPlanId] = useState<string>(editingTask?.planId ?? defaultPlanId ?? goalId ?? '');
  const [scheduledDate, setScheduledDate] = useState<string | null>(
    editingTask ? editingTask.scheduledDate : defaultScheduledDate ?? today
  );
  const [deadline, setDeadline] = useState<string | null>(editingTask?.deadline ?? null);
  const [estimatedMinutes, setEstimatedMinutes] = useState<number>(editingTask?.estimatedMinutes ?? 30);
  const [priority, setPriority] = useState<Priority>(editingTask?.priority ?? 'medium');
  const [reminderTime, setReminderTime] = useState<string>(editingTask?.reminderTime ?? '');
  const [notes, setNotes] = useState<string>(editingTask?.notes ?? '');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(editingTask?.tagIds ?? []);
  const [draftSubtasks, setDraftSubtasks] = useState<string[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [error, setError] = useState('');

  const availablePlans = useMemo(() => {
    if (!store) return [];
    const nonArchived = store.plans.filter((p) => !p.deletedAt && getPlanEffectiveStatus(p) !== 'archived');
    if (goalId) {
      const scopeIds = collectGoalScopedPlanIds(goalId, nonArchived);
      const inScope = nonArchived.filter((p) => scopeIds.has(p.id));
      if (inScope.length > 0) return inScope;
    }
    return nonArchived;
  }, [store, goalId]);

  if (!store) return null;

  const activeTags = store.tags.filter((t) => !t.deletedAt && (t.section === 'all' || t.section === 'tasks'));
  const existingSubtasks = editingTask
    ? store.subtasks.filter((s) => s.taskId === editingTask.id && !s.deletedAt).sort((a, b) => a.sortOrder - b.sortOrder)
    : [];
  const breadcrumb = planId ? formatPlanBreadcrumbLabel(planId, store.plans) : '';

  const toggleTag = (tid: string) => {
    setSelectedTagIds((prev) => (prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid]));
  };

  const handleAddSubtask = () => {
    const clean = newSubtaskText.trim();
    if (!clean) return;
    if (editingTask) {
      addSubtask(editingTask.id, clean, 15);
    } else {
      setDraftSubtasks((prev) => [...prev, clean]);
    }
    setNewSubtaskText('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError(isFa ? 'عنوان تسک را وارد کنید.' : 'Please enter a task title.');
      return;
    }

    if (editingTask) {
      updateTask(editingTask.id, {
        title: cleanTitle,
        planId: planId || null,
        scheduledDate,
        deadline,
        estimatedMinutes: Math.max(0, estimatedMinutes),
        priority,
        reminderTime: reminderTime.trim() || null,
        notes: notes.trim(),
        tagIds: selectedTagIds,
      });
      onClose();
      return;
    }

    const created = createTask({
      title: cleanTitle,
      planId: planId || null,
      scheduledDate,
      deadline,
      estimatedMinutes: Math.max(0, estimatedMinutes),
      priority,
      reminderTime: reminderTime.trim() || null,
      notes: notes.trim(),
      tagIds: selectedTagIds,
      bucket: scheduledDate ? 'active' : 'inbox',
    });

    if (created && draftSubtasks.length > 0) {
      for (const st of draftSubtasks) {
        addSubtask(created.id, st, 15);
      }
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingTask ? (isFa ? 'ویرایش تسک' : 'Edit Task') : isFa ? 'تسک جدید' : 'New Task'}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] shadow-xl max-h-[90vh] flex flex-col"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[var(--dl-border-soft)] p-4">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[var(--dl-ink)]">
              {editingTask ? (isFa ? 'ویرایش تسک' : 'Edit Task') : isFa ? 'افزودن تسک مشترک Dayline' : 'Add Task'}
            </h3>
            {breadcrumb && (
              <p className="mt-0.5 text-[11px] font-medium text-[var(--dl-primary-text)] truncate">{breadcrumb}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="rounded-lg p-1.5 text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-3.5">
          <div>
            <label htmlFor="mp-task-title" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'عنوان تسک' : 'Task title'}
            </label>
            <input
              id="mp-task-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder={isFa ? 'چه کاری باید انجام شود؟' : 'What needs to be done?'}
              autoFocus
              className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-3 py-2.5 text-sm text-[var(--dl-ink)] focus:border-[var(--dl-primary)] focus:outline-none min-h-[42px]"
            />
            {error && <p className="mt-1 text-xs text-[var(--dl-danger)]">{error}</p>}
          </div>

          <div>
            <label htmlFor="mp-task-parent" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'متصل به برنامه' : 'Connected to Goal / Milestone / Step'}
            </label>
            <select
              id="mp-task-parent"
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink)] min-h-[40px]"
            >
              <option value="">{isFa ? 'تسک مستقل (بدون لینک)' : 'Standalone task (unlinked)'}</option>
              {availablePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {formatPlanBreadcrumbLabel(p.id, store.plans)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DualDatePicker
              id="mp-task-scheduled"
              label={isFa ? 'تاریخ اجرا (نمایش در Today)' : 'Scheduled Execution Date'}
              value={scheduledDate}
              onChange={(d) => setScheduledDate(d)}
              allowClear
            />
            <DualDatePicker
              id="mp-task-due"
              label={isFa ? 'مهلت / ددلاین (اختیاری)' : 'Due Date (optional)'}
              value={deadline}
              onChange={(d) => setDeadline(d)}
              allowClear
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="mp-task-dur" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'مدت (دقیقه)' : 'Duration (m)'}
              </label>
              <input
                id="mp-task-dur"
                type="number"
                min={0}
                max={720}
                step={5}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-2.5 py-2 text-xs text-[var(--dl-ink)] tabular-nums min-h-[40px]"
              />
            </div>

            <div>
              <label htmlFor="mp-task-prio" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'اولویت' : 'Priority'}
              </label>
              <select
                id="mp-task-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-2.5 py-2 text-xs text-[var(--dl-ink)] min-h-[40px]"
              >
                <option value="none">{isFa ? 'عادی' : 'None'}</option>
                <option value="low">{isFa ? 'کم' : 'Low'}</option>
                <option value="medium">{isFa ? 'متوسط' : 'Medium'}</option>
                <option value="high">{isFa ? 'بالا' : 'High'}</option>
                <option value="urgent">{isFa ? 'فوری' : 'Urgent'}</option>
              </select>
            </div>

            <div>
              <label htmlFor="mp-task-rem" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'یادآور' : 'Reminder'}
              </label>
              <input
                id="mp-task-rem"
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-2 py-2 text-xs text-[var(--dl-ink)] tabular-nums min-h-[40px]"
              />
            </div>
          </div>

          {activeTags.length > 0 && (
            <div>
              <span className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">
                {isFa ? 'برچسب‌ها' : 'Tags'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeTags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                          : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      #{tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtasks */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--dl-ink-muted)]">
              {isFa ? 'زیرتسک‌ها' : 'Subtasks'}
            </span>
            {existingSubtasks.map((st) => (
              <div key={st.id} className="flex items-center justify-between gap-2 text-xs rounded-lg border border-[var(--dl-border-soft)] px-2.5 py-1.5">
                <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={st.done}
                    onChange={() => toggleSubtask(st.id)}
                    className="rounded border-[var(--dl-border-input)]"
                  />
                  <span className={st.done ? 'line-through text-[var(--dl-ink-subtle)] truncate' : 'text-[var(--dl-ink)] truncate'}>
                    {st.title}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => deleteSubtask(st.id)}
                  aria-label="Delete subtask"
                  className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {draftSubtasks.map((txt, idx) => (
              <div key={`${txt}-${idx}`} className="flex items-center justify-between gap-2 text-xs rounded-lg border border-[var(--dl-border-soft)] px-2.5 py-1.5">
                <span className="text-[var(--dl-ink)] truncate">{txt}</span>
                <button
                  type="button"
                  onClick={() => setDraftSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove subtask"
                  className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newSubtaskText}
                onChange={(e) => setNewSubtaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder={isFa ? 'افزودن زیرتسک...' : 'Add a subtask...'}
                className="flex-1 rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs text-[var(--dl-ink)]"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--dl-ink)] min-h-[34px]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="mp-task-notes" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'یادداشت' : 'Notes'}
            </label>
            <textarea
              id="mp-task-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink)]"
            />
          </div>
        </div>

        <div className="border-t border-[var(--dl-border-soft)] p-3 sm:p-4 flex items-center justify-between gap-2">
          <div>
            {editingTask && (
              <button
                type="button"
                onClick={() => {
                  softDeleteTask(editingTask.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-danger)]/35 px-3 py-2 text-xs font-semibold text-[var(--dl-danger)] min-h-[40px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'حذف' : 'Delete'}</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--dl-ink)] min-h-[40px]"
            >
              {isFa ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="submit"
              data-testid="save-mp-task-btn"
              className="rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[40px]"
            >
              {editingTask ? (isFa ? 'ذخیره' : 'Save') : isFa ? 'افزودن تسک' : 'Create Task'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
