import React, { useState } from 'react';
import { AlertTriangle, Check, Lock, X } from 'lucide-react';
import type { ParentDateChangeAnalysis } from '../../core/masterPlanner';
import { formatDateLabel, formatDigits } from '../../core/calendar';
import { useDayline } from '../../state/DaylineContext';

interface RescheduleConfirmModalProps {
  analysis: ParentDateChangeAnalysis;
  onClose: () => void;
  onApplyWithReschedule: (updated: ParentDateChangeAnalysis) => void;
  onUpdateParentOnly: (orig: ParentDateChangeAnalysis) => void;
}

export const RescheduleConfirmModal: React.FC<RescheduleConfirmModalProps> = ({
  analysis,
  onClose,
  onApplyWithReschedule,
  onUpdateParentOnly,
}) => {
  const { store } = useDayline();
  const cal = store?.preferences.primaryCalendar ?? 'gregorian';
  const lang = store?.preferences.language ?? 'en';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const isFa = lang === 'fa';

  const [selectedPlanIds, setSelectedPlanIds] = useState<Set<string>>(
    () => new Set(analysis.affectedPlans.filter((p) => p.selected).map((p) => p.planId))
  );
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(
    () => new Set(analysis.affectedPendingTasks.filter((t) => t.selected).map((t) => t.taskId))
  );

  const togglePlan = (id: string) => {
    setSelectedPlanIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleTask = (id: string) => {
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalSelected = selectedPlanIds.size + selectedTaskIds.size;

  const handleConfirm = () => {
    const updated: ParentDateChangeAnalysis = {
      ...analysis,
      affectedPlans: analysis.affectedPlans.map((p) => ({
        ...p,
        selected: selectedPlanIds.has(p.planId),
      })),
      affectedPendingTasks: analysis.affectedPendingTasks.map((t) => ({
        ...t,
        selected: selectedTaskIds.has(t.taskId),
      })),
    };
    onApplyWithReschedule(updated);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'بررسی تغییر تاریخ موارد فرزند' : 'Review affected child dates'}
    >
      <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] shadow-xl max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--dl-border-soft)] p-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 rounded-xl bg-[var(--dl-peach-soft)] p-2 text-[var(--dl-warning)] shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--dl-ink)]">
                {isFa ? 'تأثیر تغییر تاریخ روی زیرمجموعه‌ها' : 'Items outside new timeframe'}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--dl-ink-muted)]">
                {isFa
                  ? `بازه جدید «${analysis.parentPlan.title}»: ${formatDateLabel(analysis.newStartDate, cal, digits, false, lang)} – ${formatDateLabel(analysis.newEndDate, cal, digits, false, lang)}`
                  : `New window for "${analysis.parentPlan.title}": ${formatDateLabel(analysis.newStartDate, cal, digits, false, lang)} – ${formatDateLabel(analysis.newEndDate, cal, digits, false, lang)}`}
              </p>
            </div>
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

        {/* Body */}
        <div className="overflow-y-auto p-4 space-y-4">
          {analysis.affectedPlans.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[var(--dl-ink)]">
                {isFa
                  ? `مایلستون‌ها و قدم‌های نیازمند تنظیم (${formatDigits(analysis.affectedPlans.length, digits)})`
                  : `Milestones & Steps to adjust (${formatDigits(analysis.affectedPlans.length, digits)})`}
              </h4>
              <div className="space-y-2">
                {analysis.affectedPlans.map((ap) => {
                  const checked = selectedPlanIds.has(ap.planId);
                  return (
                    <button
                      key={ap.planId}
                      type="button"
                      onClick={() => togglePlan(ap.planId)}
                      className={`w-full text-start rounded-xl border p-3 flex items-start gap-2.5 transition-colors ${
                        checked
                          ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/35'
                          : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[var(--dl-primary)] border-[var(--dl-primary)] text-white'
                            : 'border-[var(--dl-border-input)] bg-[var(--dl-surface)]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-semibold text-[var(--dl-ink)] truncate">{ap.title}</div>
                        <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                          {formatDateLabel(ap.currentStartDate, cal, digits, false, lang)}–
                          {formatDateLabel(ap.currentEndDate, cal, digits, false, lang)}{' '}
                          →{' '}
                          <span className="font-semibold text-[var(--dl-primary-text)]">
                            {formatDateLabel(ap.suggestedStartDate, cal, digits, false, lang)}–
                            {formatDateLabel(ap.suggestedEndDate, cal, digits, false, lang)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {analysis.affectedPendingTasks.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[var(--dl-ink)]">
                {isFa
                  ? `تسک‌های در انتظار نیازمند جابه‌جایی (${formatDigits(analysis.affectedPendingTasks.length, digits)})`
                  : `Pending tasks to reschedule (${formatDigits(analysis.affectedPendingTasks.length, digits)})`}
              </h4>
              <div className="space-y-2">
                {analysis.affectedPendingTasks.map((at) => {
                  const checked = selectedTaskIds.has(at.taskId);
                  return (
                    <button
                      key={at.taskId}
                      type="button"
                      onClick={() => toggleTask(at.taskId)}
                      className={`w-full text-start rounded-xl border p-3 flex items-start gap-2.5 transition-colors ${
                        checked
                          ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/35'
                          : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[var(--dl-primary)] border-[var(--dl-primary)] text-white'
                            : 'border-[var(--dl-border-input)] bg-[var(--dl-surface)]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-semibold text-[var(--dl-ink)] truncate">{at.title}</div>
                        <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                          {at.currentScheduledDate
                            ? formatDateLabel(at.currentScheduledDate, cal, digits, false, lang)
                            : isFa
                              ? 'بدون تاریخ'
                              : 'Unscheduled'}{' '}
                          →{' '}
                          <span className="font-semibold text-[var(--dl-primary-text)]">
                            {at.suggestedScheduledDate
                              ? formatDateLabel(at.suggestedScheduledDate, cal, digits, false, lang)
                              : isFa
                                ? 'بدون تاریخ'
                                : 'Unscheduled'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {analysis.preservedDoneTasks.length > 0 && (
            <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-sage-soft)]/50 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--dl-success)]">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isFa
                    ? `${formatDigits(analysis.preservedDoneTasks.length, digits)} تسک تکمیل‌شده دست‌نخورده باقی می‌ماند`
                    : `${formatDigits(analysis.preservedDoneTasks.length, digits)} completed task(s) preserved`}
                </span>
              </div>
              <p className="text-[11px] text-[var(--dl-ink-muted)]">
                {isFa
                  ? 'برای حفظ تاریخچه واقعی، تسک‌های انجام‌شده هرگز به‌طور خودکار جابه‌جا نمی‌شوند.'
                  : 'Completed task history is never silently rescheduled.'}
              </p>
              <ul className="space-y-0.5 pt-0.5">
                {analysis.preservedDoneTasks.slice(0, 5).map((tk) => (
                  <li key={tk.id} className="text-[11px] text-[var(--dl-ink)] flex items-center justify-between gap-2">
                    <span className="truncate">{tk.title}</span>
                    {tk.scheduledDate && (
                      <span className="text-[var(--dl-ink-subtle)] tabular-nums shrink-0">
                        {formatDateLabel(tk.scheduledDate, cal, digits, false, lang)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[var(--dl-border-soft)] p-3 sm:p-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-ink)] min-h-[40px]"
          >
            {isFa ? 'انصراف' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => onUpdateParentOnly(analysis)}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[40px]"
          >
            {isFa ? 'حفظ تاریخ فرزندان' : 'Keep Child Dates'}
          </button>
          <button
            type="button"
            data-testid="confirm-reschedule-btn"
            onClick={handleConfirm}
            className="rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[40px]"
          >
            {isFa
              ? `تأیید تغییر (${formatDigits(totalSelected, digits)} مورد)`
              : `Confirm Reschedule (${formatDigits(totalSelected, digits)})`}
          </button>
        </div>
      </div>
    </div>
  );
};
