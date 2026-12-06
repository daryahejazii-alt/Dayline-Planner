import React, { useMemo, useState } from 'react';
import {
  Brain,
  FileJson,
  History,
  MessageSquarePlus,
  MoreHorizontal,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { getTranslations } from '../../i18n/translations';
import type { AssistantAttachment } from '../../schema/dayline';
import { formatDigits, todayIso } from '../../core/calendar';
import { isTaskOverdue } from '../../core/planner';
import {
  ActionMiniGraphic,
  AssistantHeroWave,
  AssistantMark,
  type AssistantActionGraphicKind,
} from './AssistantVisuals';
import { AssistantComposer } from './AssistantComposer';
import type { AssistantDrawerKind } from './AssistantDrawers';

export interface QuickActionCardDef {
  id: AssistantActionGraphicKind;
  title: string;
  desc: string;
  prompt: string;
  adaptiveMode?: 'lighter_day' | 'behind_schedule' | 'overdue_cleanup';
}

interface AssistantHomeProps {
  inputText: string;
  onInputChange: (v: string) => void;
  attachments: AssistantAttachment[];
  onAddAttachment: (att: AssistantAttachment) => void;
  onRemoveAttachment: (id: string) => void;
  onSubmitPrompt: (prompt?: string, actionId?: string, adaptiveMode?: 'lighter_day' | 'behind_schedule' | 'overdue_cleanup') => void;
  onToggleMic: () => void;
  recording: boolean;
  transcribing: boolean;
  busy: boolean;
  onOpenDrawer: (kind: AssistantDrawerKind) => void;
  onNewConversation: () => void;
}

export const AssistantHome: React.FC<AssistantHomeProps> = ({
  inputText,
  onInputChange,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  onSubmitPrompt,
  onToggleMic,
  recording,
  transcribing,
  busy,
  onOpenDrawer,
  onNewConversation,
}) => {
  const { store } = useDayline();
  const [menuOpen, setMenuOpen] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);

  const today = todayIso();
  const nowHour = new Date().getHours();

  const todayPendingMetrics = useMemo(() => {
    if (!store) return { pendingCount: 0, overdueCount: 0, scheduledMins: 0 };
    const active = store.tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status === 'pending');
    const todayPending = active.filter((t) => t.scheduledDate === today);
    const overdueCount = active.filter((t) => isTaskOverdue(t, today)).length;
    const scheduledMins = todayPending.reduce((s, t) => s + (t.estimatedMinutes || 30), 0);
    return { pendingCount: todayPending.length, overdueCount, scheduledMins };
  }, [store, today]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const tr = getTranslations(lang).assistant;
  const digits = store.preferences.digitStyle;
  const conversations = store.preferences.assistantConversations ?? [];
  const settings = store.preferences.assistantSettings;

  // Deterministic order of 6 quick actions subtly personalized by live context
  const quickActions = useMemo<QuickActionCardDef[]>(() => {
    const base: QuickActionCardDef[] = [
      {
        id: 'plan_day',
        title: tr.actions.planDayTitle,
        desc: tr.actions.planDayDesc,
        prompt: isFa
          ? 'بر اساس ظرفیت امروز و حفظ کلاس‌ها و کارهای ثابت، برنامه امروز را بچین.'
          : 'Create a realistic, balanced schedule for today around my protected blocks.',
      },
      {
        id: 'plan_week',
        title: tr.actions.planWeekTitle,
        desc: tr.actions.planWeekDesc,
        prompt: isFa
          ? 'اولویت‌ها و ددلاین‌های این هفته را بررسی و توزیع کن.'
          : 'Organize the days ahead based on my upcoming deadlines and capacity.',
      },
      {
        id: 'reorganize',
        title: tr.actions.reorganizeTitle,
        desc: tr.actions.reorganizeDesc,
        adaptiveMode: 'lighter_day',
        prompt: isFa
          ? 'برنامه فعلی را بازچینی و سبک‌تر کن بدون اینکه موارد ثابت تغییر کنند.'
          : 'Reorganize my current schedule for breathing room without touching fixed blocks.',
      },
      {
        id: 'brain_dump',
        title: tr.actions.brainDumpTitle,
        desc: tr.actions.brainDumpDesc,
        prompt: isFa
          ? 'می‌خواهم افکارم را مرتب کنم؛ این موارد را به تسک‌های شفاف تبدیل کن:'
          : 'Help me turn these scattered thoughts into clear, prioritized actions:',
      },
      {
        id: 'break_goal',
        title: tr.actions.breakGoalTitle,
        desc: tr.actions.breakGoalDesc,
        prompt: isFa
          ? 'اهداف و پروژه‌های فعالم را به قدم‌های کوچک و قابل انجام بشکن.'
          : 'Break down my active goal or project into clear achievable steps.',
      },
      {
        id: 'review_progress',
        title: tr.actions.reviewProgressTitle,
        desc: tr.actions.reviewProgressDesc,
        prompt: isFa
          ? 'عملکرد اخیر، نرخ تکمیل کارها و پایبندی عادت‌هایم را تحلیل کن.'
          : 'Review my recent progress, completion rate, focus, and habit consistency.',
      },
    ];

    // Gentle contextual prioritization (never disorienting)
    const isOverloaded =
      todayPendingMetrics.overdueCount >= 2 ||
      todayPendingMetrics.scheduledMins > store.preferences.dailyCapacityMinutes;
    if (isOverloaded) {
      const reorg = base.find((a) => a.id === 'reorganize')!;
      return [reorg, ...base.filter((a) => a.id !== 'reorganize')];
    }
    if (nowHour >= 18) {
      const review = base.find((a) => a.id === 'review_progress')!;
      const planDay = base.find((a) => a.id === 'plan_day')!;
      return [planDay, review, ...base.filter((a) => a.id !== 'plan_day' && a.id !== 'review_progress')];
    }
    return base;
  }, [tr, isFa, todayPendingMetrics, store.preferences.dailyCapacityMinutes, nowHour]);

  const showContextualNudge =
    !nudgeDismissed &&
    settings?.proactiveAlertsEnabled !== false &&
    (todayPendingMetrics.overdueCount >= 2 ||
      todayPendingMetrics.scheduledMins > store.preferences.dailyCapacityMinutes);

  return (
    <div className="flex flex-col justify-between min-h-[calc(100vh-11rem)] md:min-h-[calc(100vh-7rem)] gap-6">
      <div className="space-y-6">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AssistantMark size={26} />
            <span className="font-editorial text-lg font-bold tracking-tight text-[var(--dl-ink)]">
              Dayline
            </span>
          </div>

          <div className="flex items-center gap-1 relative">
            <button
              type="button"
              onClick={() => onOpenDrawer('history')}
              aria-label={tr.historyBtn}
              data-testid="assistant-history-btn"
              className="flex h-11 px-2.5 items-center gap-1.5 rounded-xl text-xs font-medium text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)] transition-colors"
            >
              <History className="w-4 h-4" />
              <span className="hidden sm:inline">{tr.historyBtn}</span>
              {conversations.length > 0 && (
                <span className="text-[11px] tabular-nums text-[var(--dl-ink-subtle)]">
                  ({formatDigits(conversations.length, digits)})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onNewConversation}
              aria-label={tr.newChatBtn}
              data-testid="assistant-new-chat-btn"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)] transition-colors"
            >
              <MessageSquarePlus className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={tr.menuBtn}
              data-testid="assistant-menu-btn"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)] transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>

            {menuOpen && (
              <div
                data-testid="assistant-overflow-menu"
                className="absolute top-12 end-0 z-40 w-56 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDrawer('memory');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Brain className="w-4 h-4 text-[var(--dl-brand)]" />
                  <span>{tr.drawers.memoryTitle}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDrawer('privacy');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--dl-brand)]" />
                  <span>{tr.drawers.privacyTitle}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDrawer('settings');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[var(--dl-brand)]" />
                  <span>{tr.drawers.settingsTitle}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDrawer('import_json');
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)] border-t border-[var(--dl-border-soft)] mt-1 pt-2.5"
                >
                  <FileJson className="w-4 h-4 text-[var(--dl-ink-muted)]" />
                  <span>{tr.drawers.importJsonTitle}</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Editorial Hero Area with subtle abstract ribbon */}
        <section className="relative overflow-hidden rounded-[18px] px-1 py-2 sm:px-2 sm:py-3">
          <AssistantHeroWave className="pointer-events-none absolute -top-2 end-0 w-56 sm:w-72 opacity-80 rtl:scale-x-[-1]" />
          <div className="relative max-w-xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--dl-primary-text)] dark:text-[var(--dl-brand)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{tr.badgeTitle}</span>
            </div>
            <h1 className="font-editorial text-[28px] sm:text-[34px] font-bold leading-[1.18] tracking-tight text-[var(--dl-ink)]">
              {tr.heroHeadline}
            </h1>
            <p className="text-sm text-[var(--dl-ink-muted)] leading-relaxed">
              {tr.heroSubheadline}
            </p>
          </div>
        </section>

        {/* Subtle Contextual Nudge (only when real workload or overdue triggers) */}
        {showContextualNudge && (
          <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[var(--dl-border)] bg-[var(--dl-surface)] px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--dl-ink)]">
                {todayPendingMetrics.overdueCount >= 2
                  ? isFa
                    ? `${formatDigits(todayPendingMetrics.overdueCount, digits)} کار معوق نیاز به تصمیم‌گیری دارد`
                    : `${todayPendingMetrics.overdueCount} overdue tasks need a calm review`
                  : tr.proactive.title}
              </p>
              <p className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5 truncate">
                {tr.proactive.desc}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onSubmitPrompt(
                    quickActions.find((q) => q.id === 'reorganize')?.prompt,
                    'reorganize',
                    'lighter_day'
                  )
                }
                className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90 min-h-[36px]"
              >
                {tr.actions.reorganizeTitle}
              </button>
              <button
                type="button"
                onClick={() => setNudgeDismissed(true)}
                aria-label={tr.proactive.dismissBtn}
                className="p-2 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-ink)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 2x3 Visual Quick Actions Grid */}
        <section
          aria-label={isFa ? 'اقدام‌های سریع دستیار' : 'Assistant quick actions'}
          className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-3.5"
        >
          {quickActions.map((qa) => (
            <button
              key={qa.id}
              type="button"
              disabled={busy}
              data-testid={`assistant-action-${qa.id}`}
              onClick={() => {
                if (qa.id === 'brain_dump') {
                  onInputChange(isFa ? 'تخلیه ذهن: ' : 'Brain dump: ');
                  return;
                }
                onSubmitPrompt(qa.prompt, qa.id, qa.adaptiveMode);
              }}
              className="group text-start flex flex-col justify-between gap-3 rounded-[18px] border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 min-h-[126px] hover:border-[var(--dl-brand)] hover:shadow-sm active:scale-[0.99] transition-all disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <ActionMiniGraphic kind={qa.id} />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[var(--dl-ink)] group-hover:text-[var(--dl-primary-text)] dark:group-hover:text-[var(--dl-brand)] transition-colors">
                  {qa.title}
                </p>
                <p className="text-[11px] leading-snug text-[var(--dl-ink-muted)] line-clamp-2">
                  {qa.desc}
                </p>
              </div>
            </button>
          ))}
        </section>
      </div>

      {/* Bottom Floating Pill Composer */}
      <div className="sticky bottom-18 md:bottom-4 z-20 pt-2">
        <AssistantComposer
          value={inputText}
          onChange={onInputChange}
          attachments={attachments}
          onAddAttachment={onAddAttachment}
          onRemoveAttachment={onRemoveAttachment}
          onSubmit={() => onSubmitPrompt()}
          onToggleMic={onToggleMic}
          recording={recording}
          transcribing={transcribing}
          busy={busy}
          placeholder={tr.composerHomePlaceholder}
          showSparklePrefix
        />
      </div>
    </div>
  );
};
