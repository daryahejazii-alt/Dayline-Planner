import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { Plan, PlanLevel } from '../../schema/dayline';
import {
  analyzeParentDateChange,
  getPlanEffectiveStatus,
  type ParentDateChangeAnalysis,
} from '../../core/masterPlanner';
import { todayIso } from '../../core/calendar';
import { DualDatePicker } from '../shared/DualDatePicker';
import { useDayline } from '../../state/DaylineContext';

interface PlanNodeFormModalProps {
  mode: 'create' | 'edit';
  level: PlanLevel;
  parentPlan?: Plan | null;
  editingPlan?: Plan | null;
  defaultStartDate?: string;
  defaultEndDate?: string;
  onClose: () => void;
  onRequireRescheduleConfirm: (analysis: ParentDateChangeAnalysis) => void;
}

export const PlanNodeFormModal: React.FC<PlanNodeFormModalProps> = ({
  mode,
  level,
  parentPlan = null,
  editingPlan = null,
  defaultStartDate,
  defaultEndDate,
  onClose,
  onRequireRescheduleConfirm,
}) => {
  const { store, createPlan, updatePlan } = useDayline();
  const lang = store?.preferences.language ?? 'en';
  const cal = store?.preferences.primaryCalendar ?? 'gregorian';
  const isFa = lang === 'fa';
  const today = todayIso();

  const [title, setTitle] = useState(editingPlan?.title ?? '');
  const [description, setDescription] = useState(editingPlan?.description ?? '');
  const [startDate, setStartDate] = useState(
    editingPlan?.startDate ?? defaultStartDate ?? parentPlan?.startDate ?? today
  );
  const [endDate, setEndDate] = useState(
    editingPlan?.endDate ?? defaultEndDate ?? parentPlan?.endDate ?? today
  );
  const [deadline, setDeadline] = useState<string | null>(editingPlan?.deadline ?? null);
  const [parentId, setParentId] = useState<string | null>(
    editingPlan?.parentId ?? parentPlan?.id ?? null
  );
  const [status, setStatus] = useState<'active' | 'paused' | 'completed' | 'archived'>(
    editingPlan ? getPlanEffectiveStatus(editingPlan) : 'active'
  );
  const [error, setError] = useState('');

  if (!store) return null;

  const eligibleParents = store.plans.filter((p) => {
    if (p.deletedAt || getPlanEffectiveStatus(p) === 'archived') return false;
    if (editingPlan && p.id === editingPlan.id) return false;
    if (level === 'yearly') return false;
    if (level === 'monthly') return p.level === 'yearly';
    return p.level === 'yearly' || p.level === 'monthly';
  });

  const levelLabel =
    level === 'yearly'
      ? isFa
        ? 'هدف'
        : 'Goal'
      : level === 'monthly'
        ? isFa
          ? 'مایلستون'
          : 'Milestone'
        : isFa
          ? 'قدم هفتگی'
          : 'Weekly Step';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError(isFa ? 'عنوان را وارد کنید.' : 'Please enter a title.');
      return;
    }
    const safeEnd = endDate >= startDate ? endDate : startDate;

    if (mode === 'create') {
      createPlan({
        level,
        parentId: level === 'yearly' ? null : parentId,
        title: trimmed,
        description: description.trim(),
        goalIds: [],
        startDate,
        endDate: safeEnd,
        deadline,
        calendarSystem: cal,
        status,
        archivedAt: status === 'archived' ? new Date().toISOString() : null,
      });
      onClose();
      return;
    }

    if (!editingPlan) return;

    const datesChanged =
      startDate !== editingPlan.startDate ||
      safeEnd !== editingPlan.endDate ||
      deadline !== editingPlan.deadline;

    // Update non-date fields immediately
    const nonDatePatch: Partial<Plan> = {
      title: trimmed,
      description: description.trim(),
      parentId: level === 'yearly' ? null : parentId,
      status,
      archivedAt: status === 'archived' ? editingPlan.archivedAt ?? new Date().toISOString() : null,
    };

    if (datesChanged) {
      const analysis = analyzeParentDateChange(
        editingPlan,
        startDate,
        safeEnd,
        deadline,
        store.plans,
        store.tasks
      );
      if (analysis.hasImpacts) {
        updatePlan(editingPlan.id, nonDatePatch);
        onClose();
        onRequireRescheduleConfirm(analysis);
        return;
      }
    }

    updatePlan(editingPlan.id, {
      ...nonDatePatch,
      startDate,
      endDate: safeEnd,
      deadline,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'create' ? `Create ${levelLabel}` : `Edit ${levelLabel}`}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] shadow-xl max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] p-4">
          <h3 className="text-sm sm:text-base font-bold text-[var(--dl-ink)]">
            {mode === 'create'
              ? isFa
                ? `افزودن ${levelLabel}`
                : `New ${levelLabel}`
              : isFa
                ? `ویرایش ${levelLabel}`
                : `Edit ${levelLabel}`}
          </h3>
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
            <label htmlFor="mp-node-title" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'عنوان' : 'Title'}
            </label>
            <input
              id="mp-node-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder={isFa ? 'مثلاً تکمیل فصل اول...' : `Enter ${levelLabel.toLowerCase()} title...`}
              autoFocus
              className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-3 py-2.5 text-sm text-[var(--dl-ink)] focus:border-[var(--dl-primary)] focus:outline-none min-h-[42px]"
            />
            {error && <p className="mt-1 text-xs text-[var(--dl-danger)]">{error}</p>}
          </div>

          <div>
            <label htmlFor="mp-node-desc" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'توضیحات (اختیاری)' : 'Description (optional)'}
            </label>
            <textarea
              id="mp-node-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink)] focus:border-[var(--dl-primary)] focus:outline-none"
            />
          </div>

          {level !== 'yearly' && eligibleParents.length > 0 && (
            <div>
              <label htmlFor="mp-node-parent" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'والد' : 'Parent'}
              </label>
              <select
                id="mp-node-parent"
                value={parentId ?? ''}
                onChange={(e) => setParentId(e.target.value || null)}
                className="w-full rounded-xl border border-[var(--dl-border-input)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink)] min-h-[40px]"
              >
                <option value="">{isFa ? 'بدون والد' : 'None (standalone)'}</option>
                {eligibleParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.level === 'yearly' ? (isFa ? 'هدف' : 'Goal') : isFa ? 'مایلستون' : 'Milestone'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DualDatePicker
              id="mp-node-start"
              label={isFa ? 'تاریخ شروع' : 'Start Date'}
              value={startDate}
              onChange={(d) => d && setStartDate(d)}
              allowClear={false}
            />
            <DualDatePicker
              id="mp-node-end"
              label={isFa ? 'تاریخ پایان' : 'Target Date'}
              value={endDate}
              onChange={(d) => d && setEndDate(d)}
              allowClear={false}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DualDatePicker
              id="mp-node-deadline"
              label={isFa ? 'ددلاین سخت (اختیاری)' : 'Deadline (optional)'}
              value={deadline}
              onChange={(d) => setDeadline(d)}
              allowClear
            />

            {mode === 'edit' && (
              <div>
                <label htmlFor="mp-node-status" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">
                  {isFa ? 'وضعیت' : 'Status'}
                </label>
                <select
                  id="mp-node-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'active' | 'paused' | 'completed' | 'archived')}
                  className="w-full rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink)] min-h-[42px]"
                >
                  <option value="active">{isFa ? 'فعال' : 'Active'}</option>
                  <option value="paused">{isFa ? 'متوقف' : 'Paused'}</option>
                  <option value="completed">{isFa ? 'تکمیل‌شده' : 'Completed'}</option>
                  <option value="archived">{isFa ? 'آرشیو' : 'Archived'}</option>
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[var(--dl-border-soft)] p-3 sm:p-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--dl-ink)] min-h-[40px]"
          >
            {isFa ? 'انصراف' : 'Cancel'}
          </button>
          <button
            type="submit"
            data-testid="save-plan-node-btn"
            className="rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[40px]"
          >
            {mode === 'create' ? (isFa ? 'ایجاد' : 'Create') : isFa ? 'ذخیره تغییرات' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};
