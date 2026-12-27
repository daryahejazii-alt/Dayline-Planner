import React from 'react';
import { ArrowLeft, ArrowRight, Calendar, CheckCircle2, Sparkles, Wand2 } from 'lucide-react';
import type { MasterPlanDraftGoal } from '../../core/masterPlanner';
import { formatDateLabel, formatDigits } from '../../core/calendar';
import { useDayline } from '../../state/DaylineContext';

interface ReviewPlanScreenProps {
  draft: MasterPlanDraftGoal;
  onChangeDraft: (next: MasterPlanDraftGoal) => void;
  onBackToEditing: () => void;
  onConfirmPlan: () => void;
}

export const ReviewPlanScreen: React.FC<ReviewPlanScreenProps> = ({
  draft,
  onChangeDraft,
  onBackToEditing,
  onConfirmPlan,
}) => {
  const { store } = useDayline();
  if (!store) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const cal = store.preferences.primaryCalendar;
  const digits = store.preferences.digitStyle;

  const acceptedMilestones = draft.milestones.filter((m) => m.accepted);
  const acceptedDirectSteps = draft.directSteps.filter((s) => s.accepted);
  const acceptedDirectTasks = draft.directTasks.filter((t) => t.accepted);

  const totalSteps =
    acceptedDirectSteps.length +
    acceptedMilestones.reduce((acc, m) => acc + m.steps.filter((s) => s.accepted).length, 0);
  const totalTasks =
    acceptedDirectTasks.length +
    acceptedDirectSteps.reduce((acc, s) => acc + s.tasks.filter((t) => t.accepted).length, 0) +
    acceptedMilestones.reduce(
      (acc, m) =>
        acc +
        m.directTasks.filter((t) => t.accepted).length +
        m.steps.filter((s) => s.accepted).reduce((a, st) => a + st.tasks.filter((tk) => tk.accepted).length, 0),
      0
    );

  const updateMilestone = (tempId: string, patch: Partial<MasterPlanDraftGoal['milestones'][number]>) => {
    onChangeDraft({
      ...draft,
      milestones: draft.milestones.map((m) => (m.tempId === tempId ? { ...m, ...patch } : m)),
    });
  };

  const updateStep = (
    msTempId: string | null,
    stTempId: string,
    patch: Partial<MasterPlanDraftGoal['directSteps'][number]>
  ) => {
    if (msTempId === null) {
      onChangeDraft({
        ...draft,
        directSteps: draft.directSteps.map((s) => (s.tempId === stTempId ? { ...s, ...patch } : s)),
      });
      return;
    }
    onChangeDraft({
      ...draft,
      milestones: draft.milestones.map((m) =>
        m.tempId !== msTempId
          ? m
          : { ...m, steps: m.steps.map((s) => (s.tempId === stTempId ? { ...s, ...patch } : s)) }
      ),
    });
  };

  const updateTask = (
    msTempId: string | null,
    stTempId: string | null,
    tkTempId: string,
    patch: Partial<MasterPlanDraftGoal['directTasks'][number]>
  ) => {
    const mapTasks = (arr: MasterPlanDraftGoal['directTasks']) =>
      arr.map((t) => (t.tempId === tkTempId ? { ...t, ...patch } : t));

    if (msTempId === null && stTempId === null) {
      onChangeDraft({ ...draft, directTasks: mapTasks(draft.directTasks) });
      return;
    }
    if (msTempId === null && stTempId !== null) {
      onChangeDraft({
        ...draft,
        directSteps: draft.directSteps.map((s) =>
          s.tempId === stTempId ? { ...s, tasks: mapTasks(s.tasks) } : s
        ),
      });
      return;
    }
    onChangeDraft({
      ...draft,
      milestones: draft.milestones.map((m) => {
        if (m.tempId !== msTempId) return m;
        if (stTempId === null) {
          return { ...m, directTasks: mapTasks(m.directTasks) };
        }
        return {
          ...m,
          steps: m.steps.map((s) => (s.tempId === stTempId ? { ...s, tasks: mapTasks(s.tasks) } : s)),
        };
      }),
    });
  };

  return (
    <div className="space-y-4" data-testid="master-planner-review-screen">
      {/* Header */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToEditing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[38px]"
          >
            {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{isFa ? 'بازگشت به ویرایش' : 'Back to Editing'}</span>
          </button>

          <div className="flex items-center gap-2 text-xs font-medium text-[var(--dl-primary-text)]">
            {draft.method === 'ai' ? <Sparkles className="w-3.5 h-3.5" /> : <Wand2 className="w-3.5 h-3.5" />}
            <span>
              {draft.scheduleAutomatically
                ? isFa
                  ? 'زمان‌بندی خودکار فعال'
                  : 'Automatic Schedule'
                : isFa
                  ? 'تاریخ‌های دستی'
                  : 'Manual Dates'}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg sm:text-xl font-bold font-editorial text-[var(--dl-ink)]">
            {isFa ? 'مرور نهایی برنامه' : 'Review Plan'}
          </h2>
          <p className="text-xs text-[var(--dl-ink-muted)]">
            {isFa
              ? 'قبل از ذخیره نهایی می‌توانید عنوان‌ها و تاریخ‌ها را همین‌جا ویرایش کنید. تا پیش از تأیید، چیزی به تقویم یا Today اضافه نمی‌شود.'
              : 'Inspect and adjust any item inline before saving. Nothing is added to Dayline until you explicitly confirm.'}
          </p>
        </div>

        {/* Editable Goal Summary */}
        <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2.5">
          <input
            type="text"
            aria-label={isFa ? 'عنوان هدف' : 'Goal title'}
            value={draft.title}
            onChange={(e) => onChangeDraft({ ...draft, title: e.target.value })}
            className="w-full rounded-lg border border-[var(--dl-border)] px-3 py-1.5 text-sm font-bold text-[var(--dl-ink)]"
          />
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--dl-ink-muted)] tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
              {formatDateLabel(draft.startDate, cal, digits, false, lang)} –{' '}
              {formatDateLabel(draft.endDate, cal, digits, false, lang)}
            </span>
            <span>
              {formatDigits(acceptedMilestones.length, digits)}{' '}
              {isFa ? 'مایلستون' : acceptedMilestones.length === 1 ? 'milestone' : 'milestones'} ·{' '}
              {formatDigits(totalSteps, digits)} {isFa ? 'قدم' : totalSteps === 1 ? 'step' : 'steps'} ·{' '}
              {formatDigits(totalTasks, digits)} {isFa ? 'تسک' : totalTasks === 1 ? 'task' : 'tasks'}
            </span>
          </div>
        </div>
      </div>

      {/* Hierarchy Preview with Inline Edit */}
      <div className="space-y-3">
        {acceptedMilestones.map((ms, mIdx) => (
          <div key={ms.tempId} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--dl-primary-soft-ink)]">
                {isFa ? `مایلستون ${formatDigits(mIdx + 1, digits)}` : `Milestone ${mIdx + 1}`}
              </span>
              <input
                type="text"
                value={ms.title}
                onChange={(e) => updateMilestone(ms.tempId, { title: e.target.value })}
                className="flex-1 min-w-[180px] rounded-lg border border-[var(--dl-border-soft)] px-2.5 py-1 text-xs sm:text-sm font-bold text-[var(--dl-ink)]"
              />
              <input
                type="date"
                aria-label={`${ms.title} start`}
                value={ms.startDate}
                onChange={(e) => updateMilestone(ms.tempId, { startDate: e.target.value })}
                className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
              />
              <input
                type="date"
                aria-label={`${ms.title} end`}
                value={ms.endDate}
                onChange={(e) => updateMilestone(ms.tempId, { endDate: e.target.value })}
                className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
              />
            </div>

            {ms.steps.filter((s) => s.accepted).map((st) => (
              <div key={st.tempId} className="ps-4 border-s-2 border-[var(--dl-border)] space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase text-[var(--dl-ink-muted)]">
                    {isFa ? 'قدم' : 'Step'}
                  </span>
                  <input
                    type="text"
                    value={st.title}
                    onChange={(e) => updateStep(ms.tempId, st.tempId, { title: e.target.value })}
                    className="flex-1 min-w-[160px] rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs font-semibold text-[var(--dl-ink)]"
                  />
                  <input
                    type="date"
                    aria-label={`${st.title} start`}
                    value={st.startDate}
                    onChange={(e) => updateStep(ms.tempId, st.tempId, { startDate: e.target.value })}
                    className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                  />
                  <input
                    type="date"
                    aria-label={`${st.title} end`}
                    value={st.endDate}
                    onChange={(e) => updateStep(ms.tempId, st.tempId, { endDate: e.target.value })}
                    className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                  />
                </div>

                {st.tasks.filter((t) => t.accepted).map((tk) => (
                  <div key={tk.tempId} className="ps-4 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={tk.title}
                      onChange={(e) => updateTask(ms.tempId, st.tempId, tk.tempId, { title: e.target.value })}
                      className="flex-1 min-w-[150px] rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs text-[var(--dl-ink)]"
                    />
                    <input
                      type="date"
                      aria-label={`${tk.title} scheduled date`}
                      value={tk.scheduledDate ?? ''}
                      onChange={(e) =>
                        updateTask(ms.tempId, st.tempId, tk.tempId, {
                          scheduledDate: e.target.value || null,
                        })
                      }
                      className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                    />
                  </div>
                ))}
              </div>
            ))}

            {ms.directTasks.filter((t) => t.accepted).map((tk) => (
              <div key={tk.tempId} className="ps-4 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={tk.title}
                  onChange={(e) => updateTask(ms.tempId, null, tk.tempId, { title: e.target.value })}
                  className="flex-1 min-w-[150px] rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs text-[var(--dl-ink)]"
                />
                <input
                  type="date"
                  aria-label={`${tk.title} scheduled date`}
                  value={tk.scheduledDate ?? ''}
                  onChange={(e) =>
                    updateTask(ms.tempId, null, tk.tempId, { scheduledDate: e.target.value || null })
                  }
                  className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                />
              </div>
            ))}
          </div>
        ))}

        {(acceptedDirectSteps.length > 0 || acceptedDirectTasks.length > 0) && (
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--dl-ink-muted)]">
              {isFa ? 'موارد مستقیم زیر هدف' : 'Direct Goal Items'}
            </h4>
            {acceptedDirectSteps.map((st) => (
              <div key={st.tempId} className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={st.title}
                    onChange={(e) => updateStep(null, st.tempId, { title: e.target.value })}
                    className="flex-1 min-w-[160px] rounded-lg border border-[var(--dl-border-soft)] px-2.5 py-1 text-xs font-semibold"
                  />
                  <input
                    type="date"
                    value={st.startDate}
                    onChange={(e) => updateStep(null, st.tempId, { startDate: e.target.value })}
                    className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                  />
                  <input
                    type="date"
                    value={st.endDate}
                    onChange={(e) => updateStep(null, st.tempId, { endDate: e.target.value })}
                    className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                  />
                </div>
                {st.tasks.filter((t) => t.accepted).map((tk) => (
                  <div key={tk.tempId} className="ps-4 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={tk.title}
                      onChange={(e) => updateTask(null, st.tempId, tk.tempId, { title: e.target.value })}
                      className="flex-1 min-w-[150px] rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs"
                    />
                    <input
                      type="date"
                      value={tk.scheduledDate ?? ''}
                      onChange={(e) =>
                        updateTask(null, st.tempId, tk.tempId, { scheduledDate: e.target.value || null })
                      }
                      className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                    />
                  </div>
                ))}
              </div>
            ))}

            {acceptedDirectTasks.map((tk) => (
              <div key={tk.tempId} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={tk.title}
                  onChange={(e) => updateTask(null, null, tk.tempId, { title: e.target.value })}
                  className="flex-1 min-w-[150px] rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs"
                />
                <input
                  type="date"
                  value={tk.scheduledDate ?? ''}
                  onChange={(e) =>
                    updateTask(null, null, tk.tempId, { scheduledDate: e.target.value || null })
                  }
                  className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm Bar */}
      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 shadow-md">
        <button
          type="button"
          onClick={onBackToEditing}
          className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--dl-ink)] min-h-[42px]"
        >
          {isFa ? 'بازگشت به ویرایش' : 'Back to Editing'}
        </button>
        <button
          type="button"
          data-testid="confirm-master-plan-btn"
          onClick={onConfirmPlan}
          disabled={!draft.title.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--dl-accent)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] disabled:opacity-50 min-h-[42px]"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{isFa ? 'تأیید و ذخیره برنامه' : 'Confirm Plan'}</span>
        </button>
      </div>
    </div>
  );
};
