import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CalendarClock,
  Check,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { Plan } from '../../schema/dayline';
import {
  getYearBoundsIso,
  proposeAutomaticSchedule,
  type MasterPlanDraftGoal,
  type MasterPlanDraftMilestone,
  type MasterPlanDraftStep,
  type MasterPlanDraftTask,
} from '../../core/masterPlanner';
import { formatDateLabel, formatDigits } from '../../core/calendar';
import { DualDatePicker } from '../shared/DualDatePicker';
import { ReviewPlanScreen } from './ReviewPlanScreen';
import { useDayline } from '../../state/DaylineContext';

interface BuildYourPlanWorkspaceProps {
  selectedYear: number;
  existingGoal?: Plan | null;
  focusMilestone?: Plan | null;
  onCancel: () => void;
  onCommitted: (savedGoal: Plan) => void;
}

function makeTempId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export const BuildYourPlanWorkspace: React.FC<BuildYourPlanWorkspaceProps> = ({
  selectedYear,
  existingGoal = null,
  focusMilestone = null,
  onCancel,
  onCommitted,
}) => {
  const { store, commitMasterPlanBundle } = useDayline();

  const cal = store?.preferences.primaryCalendar ?? 'gregorian';
  const lang = store?.preferences.language ?? 'en';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const isFa = lang === 'fa';
  const yearBounds = getYearBoundsIso(selectedYear, cal);

  const [stepMode, setStepMode] = useState<'edit' | 'review'>('edit');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [titleError, setTitleError] = useState('');

  const [draft, setDraft] = useState<MasterPlanDraftGoal>(() => {
    if (existingGoal && store) {
      const existingPlans = store.plans.filter((p) => !p.deletedAt && p.status !== 'archived');
      const existingTasks = store.tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== 'wont_do');

      const milestones: MasterPlanDraftMilestone[] = existingPlans
        .filter((p) => p.parentId === existingGoal.id && p.level === 'monthly')
        .map((ms) => ({
          tempId: ms.id,
          existingPlanId: ms.id,
          title: ms.title,
          description: ms.description,
          startDate: ms.startDate,
          endDate: ms.endDate,
          dueDate: ms.deadline,
          accepted: true,
          steps: existingPlans
            .filter((s) => s.parentId === ms.id && s.level === 'weekly')
            .map((st) => ({
              tempId: st.id,
              existingPlanId: st.id,
              title: st.title,
              description: st.description,
              startDate: st.startDate,
              endDate: st.endDate,
              dueDate: st.deadline,
              accepted: true,
              tasks: existingTasks
                .filter((tk) => tk.planId === st.id)
                .map((tk) => ({
                  tempId: tk.id,
                  existingTaskId: tk.id,
                  title: tk.title,
                  scheduledDate: tk.scheduledDate,
                  dueDate: tk.deadline,
                  estimatedMinutes: tk.estimatedMinutes,
                  priority: tk.priority,
                  accepted: true,
                })),
            })),
          directTasks: existingTasks
            .filter((tk) => tk.planId === ms.id)
            .map((tk) => ({
              tempId: tk.id,
              existingTaskId: tk.id,
              title: tk.title,
              scheduledDate: tk.scheduledDate,
              dueDate: tk.deadline,
              estimatedMinutes: tk.estimatedMinutes,
              priority: tk.priority,
              accepted: true,
            })),
        }));

      const directSteps: MasterPlanDraftStep[] = existingPlans
        .filter((p) => p.parentId === existingGoal.id && p.level === 'weekly')
        .map((st) => ({
          tempId: st.id,
          existingPlanId: st.id,
          title: st.title,
          description: st.description,
          startDate: st.startDate,
          endDate: st.endDate,
          dueDate: st.deadline,
          accepted: true,
          tasks: existingTasks
            .filter((tk) => tk.planId === st.id)
            .map((tk) => ({
              tempId: tk.id,
              existingTaskId: tk.id,
              title: tk.title,
              scheduledDate: tk.scheduledDate,
              dueDate: tk.deadline,
              estimatedMinutes: tk.estimatedMinutes,
              priority: tk.priority,
              accepted: true,
            })),
        }));

      const directTasks: MasterPlanDraftTask[] = existingTasks
        .filter((tk) => tk.planId === existingGoal.id)
        .map((tk) => ({
          tempId: tk.id,
          existingTaskId: tk.id,
          title: tk.title,
          scheduledDate: tk.scheduledDate,
          dueDate: tk.deadline,
          estimatedMinutes: tk.estimatedMinutes,
          priority: tk.priority,
          accepted: true,
        }));

      return {
        existingGoalId: existingGoal.id,
        title: existingGoal.title,
        description: existingGoal.description,
        startDate: existingGoal.startDate,
        endDate: existingGoal.endDate,
        deadline: existingGoal.deadline,
        scheduleAutomatically: false,
        method: 'manual',
        milestones,
        directSteps,
        directTasks,
      };
    }

    return {
      title: '',
      description: '',
      startDate: yearBounds.start,
      endDate: yearBounds.end,
      deadline: null,
      scheduleAutomatically: true,
      method: 'manual',
      milestones: [],
      directSteps: [],
      directTasks: [],
    };
  });

  if (!store) return null;

  const scheduleCtx = {
    existingTasks: store.tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status === 'pending'),
    classes: store.classes.filter((c) => !c.deletedAt),
    dailyCapacityMinutes: store.preferences.dailyCapacityMinutes,
    dailyCapacityTasks: store.preferences.dailyCapacityTasks,
    restDays: store.preferences.assistantMemory?.restDays ?? [],
  };

  const applyAutoScheduleToggle = (enabled: boolean) => {
    setDraft((prev) => {
      const next = { ...prev, scheduleAutomatically: enabled };
      return enabled ? proposeAutomaticSchedule(next, scheduleCtx) : next;
    });
  };

  const handleRunAutoScheduleNow = () => {
    setDraft((prev) => proposeAutomaticSchedule({ ...prev, scheduleAutomatically: true }, scheduleCtx));
  };

  const handleGenerateWithAI = async () => {
    if (!draft.title.trim()) {
      setTitleError(isFa ? 'ابتدا عنوان هدف را بنویسید.' : 'Enter a goal title first.');
      return;
    }
    setAiError('');
    setAiSummary('');
    setAiLoading(true);
    try {
      const busyCountByDate = new Map<string, number>();
      for (const tk of scheduleCtx.existingTasks) {
        if (tk.scheduledDate && tk.scheduledDate >= draft.startDate && tk.scheduledDate <= draft.endDate) {
          busyCountByDate.set(tk.scheduledDate, (busyCountByDate.get(tk.scheduledDate) ?? 0) + 1);
        }
      }
      const busySummary = Array.from(busyCountByDate.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([d, c]) => `${d}: ${c} tasks`)
        .join(', ');

      const res = await fetch('/api/ai/master-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Dayline',
        },
        body: JSON.stringify({
          goalTitle: draft.title.trim(),
          goalDescription: draft.description.trim() || undefined,
          startDate: focusMilestone?.startDate ?? draft.startDate,
          endDate: focusMilestone?.endDate ?? (draft.endDate >= draft.startDate ? draft.endDate : draft.startDate),
          focusMilestoneTitle: focusMilestone?.title,
          language: lang,
          primaryCalendar: cal,
          scheduleAutomatically: draft.scheduleAutomatically,
          existingMilestones: draft.milestones.map((m) => ({
            title: m.title,
            startDate: m.startDate,
            endDate: m.endDate,
          })),
          busyDatesSummary: busySummary || undefined,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        summary?: string;
        milestones?: Array<{
          title: string;
          description?: string;
          startDate: string;
          endDate: string;
          steps?: Array<{
            title: string;
            description?: string;
            startDate: string;
            endDate: string;
            tasks?: Array<{
              title: string;
              scheduledDate: string;
              dueDate?: string | null;
              estimatedMinutes?: number;
              priority?: 'low' | 'medium' | 'high' | 'urgent';
            }>;
          }>;
        }>;
      };

      if (!res.ok) {
        setAiError(
          data.error ||
            (isFa
              ? 'سرویس هوش مصنوعی در دسترس نیست. می‌توانید برنامه را دستی بسازید.'
              : 'AI service is unavailable right now. You can build manually below.')
        );
        return;
      }

      const incoming: MasterPlanDraftMilestone[] = (data.milestones ?? []).map((m) => ({
        tempId: makeTempId('ms'),
        title: m.title,
        description: m.description ?? '',
        startDate: m.startDate,
        endDate: m.endDate,
        dueDate: m.endDate,
        accepted: true,
        directTasks: [],
        steps: (m.steps ?? []).map((s) => ({
          tempId: makeTempId('st'),
          title: s.title,
          description: s.description ?? '',
          startDate: s.startDate,
          endDate: s.endDate,
          dueDate: s.endDate,
          accepted: true,
          tasks: (s.tasks ?? []).map((tk) => ({
            tempId: makeTempId('tk'),
            title: tk.title,
            scheduledDate: tk.scheduledDate,
            dueDate: tk.dueDate ?? null,
            estimatedMinutes: tk.estimatedMinutes ?? 45,
            priority: tk.priority ?? 'medium',
            accepted: true,
          })),
        })),
      }));

      setAiSummary(data.summary ?? '');
      setDraft((prev) => {
        const next: MasterPlanDraftGoal = {
          ...prev,
          method: 'ai',
          milestones: focusMilestone
            ? prev.milestones.map((existing) =>
                existing.existingPlanId === focusMilestone.id
                  ? {
                      ...existing,
                      steps: [...existing.steps, ...incoming.flatMap((im) => im.steps)],
                    }
                  : existing
              )
            : [...prev.milestones, ...incoming],
        };
        return prev.scheduleAutomatically ? proposeAutomaticSchedule(next, scheduleCtx) : next;
      });
    } catch {
      setAiError(
        isFa
          ? 'خطا در اتصال به سرویس هوش مصنوعی. می‌توانید مراحل را به صورت دستی بسازید.'
          : 'Could not reach the AI planner endpoint. You can continue building manually.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  // Manual CRUD helpers
  const addMilestone = () => {
    setDraft((prev) => ({
      ...prev,
      milestones: [
        ...prev.milestones,
        {
          tempId: makeTempId('ms'),
          title: '',
          description: '',
          startDate: prev.startDate,
          endDate: prev.endDate,
          dueDate: null,
          accepted: true,
          steps: [],
          directTasks: [],
        },
      ],
    }));
  };

  const addStepToMilestone = (msTempId: string) => {
    setDraft((prev) => ({
      ...prev,
      milestones: prev.milestones.map((m) =>
        m.tempId !== msTempId
          ? m
          : {
              ...m,
              steps: [
                ...m.steps,
                {
                  tempId: makeTempId('st'),
                  title: '',
                  description: '',
                  startDate: m.startDate,
                  endDate: m.endDate,
                  dueDate: null,
                  accepted: true,
                  tasks: [],
                },
              ],
            }
      ),
    }));
  };

  const addTaskToStep = (msTempId: string, stTempId: string) => {
    setDraft((prev) => ({
      ...prev,
      milestones: prev.milestones.map((m) =>
        m.tempId !== msTempId
          ? m
          : {
              ...m,
              steps: m.steps.map((s) =>
                s.tempId !== stTempId
                  ? s
                  : {
                      ...s,
                      tasks: [
                        ...s.tasks,
                        {
                          tempId: makeTempId('tk'),
                          title: '',
                          scheduledDate: s.startDate,
                          dueDate: null,
                          estimatedMinutes: 30,
                          priority: 'medium',
                          accepted: true,
                        },
                      ],
                    }
              ),
            }
      ),
    }));
  };

  const addDirectGoalStep = () => {
    setDraft((prev) => ({
      ...prev,
      directSteps: [
        ...prev.directSteps,
        {
          tempId: makeTempId('st'),
          title: '',
          description: '',
          startDate: prev.startDate,
          endDate: prev.endDate,
          dueDate: null,
          accepted: true,
          tasks: [],
        },
      ],
    }));
  };

  const addDirectGoalTask = () => {
    setDraft((prev) => ({
      ...prev,
      directTasks: [
        ...prev.directTasks,
        {
          tempId: makeTempId('tk'),
          title: '',
          scheduledDate: prev.startDate,
          dueDate: null,
          estimatedMinutes: 30,
          priority: 'medium',
          accepted: true,
        },
      ],
    }));
  };

  const reorderMilestone = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    setDraft((prev) => {
      if (target < 0 || target >= prev.milestones.length) return prev;
      const list = [...prev.milestones];
      const [moved] = list.splice(index, 1);
      list.splice(target, 0, moved);
      return { ...prev, milestones: list };
    });
  };

  const handleProceedToReview = () => {
    if (!draft.title.trim()) {
      setTitleError(isFa ? 'عنوان هدف الزامی است.' : 'Goal title is required.');
      return;
    }
    setStepMode('review');
  };

  const handleConfirmPlan = () => {
    const saved = commitMasterPlanBundle(draft);
    onCommitted(saved);
  };

  if (stepMode === 'review') {
    return (
      <ReviewPlanScreen
        draft={draft}
        onChangeDraft={setDraft}
        onBackToEditing={() => setStepMode('edit')}
        onConfirmPlan={handleConfirmPlan}
      />
    );
  }

  return (
    <div className="space-y-4" data-testid="build-your-plan-workspace">
      {/* Top Bar */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[38px]"
          >
            {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{isFa ? 'انصراف' : 'Back'}</span>
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--dl-primary-text)]">
            {isFa ? 'ساخت برنامه' : 'Build Your Plan'}
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="byp-goal-title" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'عنوان هدف' : 'Goal Title'}
            </label>
            <input
              id="byp-goal-title"
              type="text"
              value={draft.title}
              onChange={(e) => {
                setDraft((p) => ({ ...p, title: e.target.value }));
                if (titleError) setTitleError('');
              }}
              placeholder={
                isFa
                  ? 'مثلاً: یادگیری زبان ایتالیایی تا سطح B2 یا راه‌اندازی محصول جدید'
                  : 'e.g., Learn Italian to B2 or Launch side project'
              }
              className="w-full rounded-xl border border-[var(--dl-border)] px-3.5 py-2.5 text-sm sm:text-base font-semibold text-[var(--dl-ink)]"
            />
            {titleError && <p className="text-xs text-[var(--dl-danger)] mt-1">{titleError}</p>}
          </div>

          <div>
            <label htmlFor="byp-goal-desc" className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
              {isFa ? 'توضیح کوتاه یا نتیجه دلخواه (اختیاری)' : 'Description or outcome (optional)'}
            </label>
            <textarea
              id="byp-goal-desc"
              rows={2}
              value={draft.description}
              onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
              placeholder={
                isFa ? 'چه چیزی نشان می‌دهد به این هدف رسیده‌اید؟' : 'What does success look like for this goal?'
              }
              className="w-full rounded-xl border border-[var(--dl-border)] px-3 py-2 text-xs sm:text-sm text-[var(--dl-ink)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DualDatePicker
              id="byp-goal-start"
              label={isFa ? 'تاریخ شروع هدف' : 'Start Date'}
              value={draft.startDate}
              allowClear={false}
              onChange={(d) => d && setDraft((p) => ({ ...p, startDate: d }))}
            />
            <DualDatePicker
              id="byp-goal-end"
              label={isFa ? 'تاریخ پایان / هدف' : 'Target Date'}
              value={draft.endDate}
              allowClear={false}
              onChange={(d) => d && setDraft((p) => ({ ...p, endDate: d }))}
            />
          </div>
          {focusMilestone && (
            <div className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-2 text-xs text-[var(--dl-primary-soft-ink)] font-medium">
              {isFa ? 'تمرکز شکستن مایلستون:' : 'Breaking down milestone:'} {focusMilestone.title} (
              {formatDateLabel(focusMilestone.startDate, cal, digits, false, lang)} –{' '}
              {formatDateLabel(focusMilestone.endDate, cal, digits, false, lang)})
            </div>
          )}
        </div>
      </div>

      {/* Method Selector Cards: Create with AI | Build Manually */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          data-testid="byp-method-ai"
          onClick={() => setDraft((p) => ({ ...p, method: 'ai' }))}
          className={`text-start rounded-2xl border p-4 transition-colors ${
            draft.method === 'ai'
              ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/50'
              : 'border-[var(--dl-border)] bg-[var(--dl-surface)] hover:border-[var(--dl-brand)]'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--dl-ink)]">
            <Sparkles className="w-4 h-4 text-[var(--dl-primary-text)]" />
            <span>{isFa ? 'ساخت با هوش مصنوعی' : 'Create with AI'}</span>
          </div>
          <p className="text-xs text-[var(--dl-ink-muted)] mt-1">
            {isFa
              ? 'تحلیل عنوان، بازه زمانی و ظرفیت تقویم شما و پیشنهاد مایلستون‌ها و قدم‌های قابل ویرایش.'
              : 'Proposes context-aware milestones, steps, and tasks based on your timeframe and schedule.'}
          </p>
        </button>

        <button
          type="button"
          data-testid="byp-method-manual"
          onClick={() => setDraft((p) => ({ ...p, method: 'manual' }))}
          className={`text-start rounded-2xl border p-4 transition-colors ${
            draft.method === 'manual'
              ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/50'
              : 'border-[var(--dl-border)] bg-[var(--dl-surface)] hover:border-[var(--dl-brand)]'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--dl-ink)]">
            <Wand2 className="w-4 h-4 text-[var(--dl-primary-text)]" />
            <span>{isFa ? 'ساخت دستی' : 'Build Manually'}</span>
          </div>
          <p className="text-xs text-[var(--dl-ink-muted)] mt-1">
            {isFa
              ? 'مایلستون‌ها، قدم‌های هفتگی و تسک‌ها را سریع و بدون پرسشنامه اضافه و مرتب کنید.'
              : 'Add your own milestones, weekly steps, or direct tasks at any depth.'}
          </p>
        </button>
      </div>

      {/* Automatic Scheduling Control */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.scheduleAutomatically}
            onChange={(e) => applyAutoScheduleToggle(e.target.checked)}
            className="h-4 w-4 rounded accent-[var(--dl-primary)]"
          />
          <div>
            <div className="text-xs sm:text-sm font-bold text-[var(--dl-ink)] flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[var(--dl-primary-text)]" />
              <span>{isFa ? 'زمان‌بندی خودکار (Schedule Automatically)' : 'Schedule Automatically'}</span>
            </div>
            <div className="text-[11px] text-[var(--dl-ink-muted)]">
              {isFa
                ? 'پیشنهاد تاریخ بر اساس بازه هدف و ظرفیت روزانه — همواره قابل ویرایش.'
                : 'Staggers dates by milestone complexity and avoids busy or rest days. Always editable.'}
            </div>
          </div>
        </label>

        {draft.milestones.length > 0 && (
          <button
            type="button"
            onClick={handleRunAutoScheduleNow}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-text)] hover:border-[var(--dl-primary)] min-h-[36px]"
          >
            {isFa ? 'چیدمان مجدد تاریخ‌ها' : 'Suggest Dates'}
          </button>
        )}
      </div>

      {/* AI Action Panel */}
      {draft.method === 'ai' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--dl-ink-muted)]">
              {isFa
                ? 'پیشنهادهای هوش مصنوعی هرگز بدون تأیید شما ذخیره نمی‌شوند.'
                : 'AI suggestions are drafts only — review, edit, accept, or reject each item before confirming.'}
            </p>
            <button
              type="button"
              data-testid="byp-generate-ai-btn"
              disabled={aiLoading}
              onClick={handleGenerateWithAI}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] disabled:opacity-60 min-h-[40px]"
            >
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {aiLoading
                  ? isFa
                    ? 'در حال طراحی برنامه...'
                    : 'Generating Plan...'
                  : isFa
                    ? 'تولید پیشنهاد با AI'
                    : 'Generate Breakdown'}
              </span>
            </button>
          </div>
          {aiError && (
            <div className="flex items-start gap-2 rounded-xl border border-[var(--dl-danger)]/30 bg-[var(--dl-peach-soft)] p-3 text-xs text-[var(--dl-danger)]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}
          {aiSummary && (
            <div className="rounded-xl bg-[var(--dl-sage-soft)] p-3 text-xs text-[var(--dl-success)] font-medium">
              {aiSummary}
            </div>
          )}
        </div>
      )}

      {/* Milestones / Steps / Tasks Editor */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-[var(--dl-ink)]">
            {isFa
              ? `ساختار پیشنهادی (${formatDigits(draft.milestones.length, digits)} مایلستون)`
              : `Plan Stages (${draft.milestones.length} ${draft.milestones.length === 1 ? 'milestone' : 'milestones'})`}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="byp-add-milestone-btn"
              onClick={addMilestone}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن مایلستون' : 'Add Milestone'}</span>
            </button>
            <button
              type="button"
              onClick={addDirectGoalStep}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'قدم مستقیم' : 'Add Step'}</span>
            </button>
            <button
              type="button"
              onClick={addDirectGoalTask}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'تسک مستقیم' : 'Add Task'}</span>
            </button>
          </div>
        </div>

        {draft.milestones.map((ms, mIdx) => (
          <div
            key={ms.tempId}
            className={`rounded-2xl border p-3.5 sm:p-4 space-y-3 transition-opacity ${
              ms.accepted
                ? 'border-[var(--dl-border)] bg-[var(--dl-surface)]'
                : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] opacity-60'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label={ms.accepted ? 'Exclude milestone' : 'Accept milestone'}
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    milestones: p.milestones.map((x) =>
                      x.tempId === ms.tempId ? { ...x, accepted: !x.accepted } : x
                    ),
                  }))
                }
                className={`h-5 w-5 rounded border flex items-center justify-center shrink-0 ${
                  ms.accepted
                    ? 'bg-[var(--dl-primary)] border-[var(--dl-primary)] text-white'
                    : 'border-[var(--dl-border-input)]'
                }`}
              >
                {ms.accepted && <Check className="w-3.5 h-3.5" />}
              </button>

              <input
                type="text"
                value={ms.title}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    milestones: p.milestones.map((x) =>
                      x.tempId === ms.tempId ? { ...x, title: e.target.value } : x
                    ),
                  }))
                }
                placeholder={isFa ? 'عنوان مایلستون...' : 'Milestone title...'}
                className="flex-1 min-w-[160px] rounded-lg border border-[var(--dl-border)] px-2.5 py-1.5 text-xs sm:text-sm font-bold"
              />

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={mIdx === 0}
                  aria-label="Move milestone up"
                  onClick={() => reorderMilestone(mIdx, -1)}
                  className="rounded-lg p-1.5 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={mIdx === draft.milestones.length - 1}
                  aria-label="Move milestone down"
                  onClick={() => reorderMilestone(mIdx, 1)}
                  className="rounded-lg p-1.5 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Remove milestone"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      milestones: p.milestones.filter((x) => x.tempId !== ms.tempId),
                    }))
                  }
                  className="rounded-lg p-1.5 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 ps-7">
              <div>
                <label className="block text-[10px] text-[var(--dl-ink-muted)] mb-0.5">
                  {isFa ? 'شروع' : 'Start Date'}
                </label>
                <input
                  type="date"
                  value={ms.startDate}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      milestones: p.milestones.map((x) =>
                        x.tempId === ms.tempId ? { ...x, startDate: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--dl-ink-muted)] mb-0.5">
                  {isFa ? 'پایان / هدف' : 'Target Date'}
                </label>
                <input
                  type="date"
                  value={ms.endDate}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      milestones: p.milestones.map((x) =>
                        x.tempId === ms.tempId ? { ...x, endDate: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs"
                />
              </div>
            </div>

            {/* Nested Steps */}
            <div className="ps-5 sm:ps-7 space-y-2 border-s-2 border-[var(--dl-border-soft)]">
              {ms.steps.map((st) => (
                <div key={st.tempId} className="rounded-xl bg-[var(--dl-surface-subtle)] p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-label={st.accepted ? 'Exclude step' : 'Accept step'}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          milestones: p.milestones.map((x) =>
                            x.tempId !== ms.tempId
                              ? x
                              : {
                                  ...x,
                                  steps: x.steps.map((s) =>
                                    s.tempId === st.tempId ? { ...s, accepted: !s.accepted } : s
                                  ),
                                }
                          ),
                        }))
                      }
                      className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                        st.accepted
                          ? 'bg-[var(--dl-primary)] border-[var(--dl-primary)] text-white'
                          : 'border-[var(--dl-border-input)]'
                      }`}
                    >
                      {st.accepted && <Check className="w-3 h-3" />}
                    </button>
                    <input
                      type="text"
                      value={st.title}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          milestones: p.milestones.map((x) =>
                            x.tempId !== ms.tempId
                              ? x
                              : {
                                  ...x,
                                  steps: x.steps.map((s) =>
                                    s.tempId === st.tempId ? { ...s, title: e.target.value } : s
                                  ),
                                }
                          ),
                        }))
                      }
                      placeholder={isFa ? 'عنوان قدم هفتگی...' : 'Weekly step title...'}
                      className="flex-1 min-w-[140px] rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs font-semibold"
                    />
                    <input
                      type="date"
                      value={st.startDate}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          milestones: p.milestones.map((x) =>
                            x.tempId !== ms.tempId
                              ? x
                              : {
                                  ...x,
                                  steps: x.steps.map((s) =>
                                    s.tempId === st.tempId ? { ...s, startDate: e.target.value } : s
                                  ),
                                }
                          ),
                        }))
                      }
                      className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                    />
                    <input
                      type="date"
                      value={st.endDate}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          milestones: p.milestones.map((x) =>
                            x.tempId !== ms.tempId
                              ? x
                              : {
                                  ...x,
                                  steps: x.steps.map((s) =>
                                    s.tempId === st.tempId ? { ...s, endDate: e.target.value } : s
                                  ),
                                }
                          ),
                        }))
                      }
                      className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      aria-label="Remove step"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          milestones: p.milestones.map((x) =>
                            x.tempId !== ms.tempId
                              ? x
                              : { ...x, steps: x.steps.filter((s) => s.tempId !== st.tempId) }
                          ),
                        }))
                      }
                      className="rounded p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Step Tasks */}
                  <div className="ps-5 space-y-1.5">
                    {st.tasks.map((tk) => (
                      <div key={tk.tempId} className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          value={tk.title}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              milestones: p.milestones.map((x) =>
                                x.tempId !== ms.tempId
                                  ? x
                                  : {
                                      ...x,
                                      steps: x.steps.map((s) =>
                                        s.tempId !== st.tempId
                                          ? s
                                          : {
                                              ...s,
                                              tasks: s.tasks.map((t) =>
                                                t.tempId === tk.tempId ? { ...t, title: e.target.value } : t
                                              ),
                                            }
                                      ),
                                    }
                              ),
                            }))
                          }
                          placeholder={isFa ? 'عنوان تسک...' : 'Task title...'}
                          className="flex-1 min-w-[140px] rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-xs"
                        />
                        <input
                          type="date"
                          aria-label="Task execution date"
                          value={tk.scheduledDate ?? ''}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              milestones: p.milestones.map((x) =>
                                x.tempId !== ms.tempId
                                  ? x
                                  : {
                                      ...x,
                                      steps: x.steps.map((s) =>
                                        s.tempId !== st.tempId
                                          ? s
                                          : {
                                              ...s,
                                              tasks: s.tasks.map((t) =>
                                                t.tempId === tk.tempId
                                                  ? { ...t, scheduledDate: e.target.value || null }
                                                  : t
                                              ),
                                            }
                                      ),
                                    }
                              ),
                            }))
                          }
                          className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                        />
                        <button
                          type="button"
                          aria-label="Remove task"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              milestones: p.milestones.map((x) =>
                                x.tempId !== ms.tempId
                                  ? x
                                  : {
                                      ...x,
                                      steps: x.steps.map((s) =>
                                        s.tempId !== st.tempId
                                          ? s
                                          : { ...s, tasks: s.tasks.filter((t) => t.tempId !== tk.tempId) }
                                      ),
                                    }
                              ),
                            }))
                          }
                          className="rounded p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addTaskToStep(ms.tempId, st.tempId)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--dl-primary-text)] hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isFa ? 'افزودن تسک' : 'Add Task'}</span>
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => addStepToMilestone(ms.tempId)}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--dl-border)] px-2.5 py-1 text-xs font-medium text-[var(--dl-ink-muted)] hover:border-[var(--dl-primary)] hover:text-[var(--dl-primary-text)]"
              >
                <Plus className="w-3 h-3" />
                <span>{isFa ? 'افزودن قدم هفتگی' : 'Add Step'}</span>
              </button>
            </div>
          </div>
        ))}

        {/* Direct Goal Steps / Tasks */}
        {(draft.directSteps.length > 0 || draft.directTasks.length > 0) && (
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--dl-ink-muted)]">
              {isFa ? 'قدم‌ها و تسک‌های مستقیم زیر هدف' : 'Direct Steps & Tasks'}
            </h4>
            {draft.directSteps.map((st) => (
              <div key={st.tempId} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={st.title}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      directSteps: p.directSteps.map((x) =>
                        x.tempId === st.tempId ? { ...x, title: e.target.value } : x
                      ),
                    }))
                  }
                  placeholder={isFa ? 'عنوان قدم هفتگی...' : 'Weekly step title...'}
                  className="flex-1 min-w-[160px] rounded-lg border border-[var(--dl-border-soft)] px-2.5 py-1 text-xs font-semibold"
                />
                <input
                  type="date"
                  value={st.startDate}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      directSteps: p.directSteps.map((x) =>
                        x.tempId === st.tempId ? { ...x, startDate: e.target.value } : x
                      ),
                    }))
                  }
                  className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                />
                <button
                  type="button"
                  aria-label="Remove direct step"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      directSteps: p.directSteps.filter((x) => x.tempId !== st.tempId),
                    }))
                  }
                  className="rounded p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {draft.directTasks.map((tk) => (
              <div key={tk.tempId} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={tk.title}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      directTasks: p.directTasks.map((x) =>
                        x.tempId === tk.tempId ? { ...x, title: e.target.value } : x
                      ),
                    }))
                  }
                  placeholder={isFa ? 'عنوان تسک...' : 'Direct task title...'}
                  className="flex-1 min-w-[160px] rounded-lg border border-[var(--dl-border-soft)] px-2.5 py-1 text-xs"
                />
                <input
                  type="date"
                  value={tk.scheduledDate ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      directTasks: p.directTasks.map((x) =>
                        x.tempId === tk.tempId ? { ...x, scheduledDate: e.target.value || null } : x
                      ),
                    }))
                  }
                  className="rounded-lg border border-[var(--dl-border-soft)] px-2 py-1 text-[11px]"
                />
                <button
                  type="button"
                  aria-label="Remove direct task"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      directTasks: p.directTasks.filter((x) => x.tempId !== tk.tempId),
                    }))
                  }
                  className="rounded p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer CTA to Review Plan */}
      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 shadow-md">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--dl-ink-muted)] min-h-[42px]"
        >
          {isFa ? 'انصراف' : 'Cancel'}
        </button>
        <button
          type="button"
          data-testid="byp-review-plan-btn"
          onClick={handleProceedToReview}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--dl-accent)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[42px]"
        >
          <span>{isFa ? 'مرور نهایی برنامه' : 'Review Plan'}</span>
          {isFa ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
