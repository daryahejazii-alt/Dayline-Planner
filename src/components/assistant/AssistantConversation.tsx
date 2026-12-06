import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Brain,
  Check,
  Copy,
  FileJson,
  FileText,
  History,
  Image as ImageIcon,
  MoreHorizontal,
  Paperclip,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { getTranslations } from '../../i18n/translations';
import { formatDigits } from '../../core/calendar';
import type {
  AssistantAdjustedBlock,
  AssistantAttachment,
  AssistantConversation,
  AssistantMessage,
  AssistantStructuredCard,
} from '../../schema/dayline';
import { AssistantComposer } from './AssistantComposer';
import type { AssistantDrawerKind } from './AssistantDrawers';

interface AssistantConversationProps {
  conversation: AssistantConversation;
  inputText: string;
  onInputChange: (v: string) => void;
  attachments: AssistantAttachment[];
  onAddAttachment: (att: AssistantAttachment) => void;
  onRemoveAttachment: (id: string) => void;
  streamingText: string;
  isStreaming: boolean;
  busy: boolean;
  errorMsg: string;
  recording: boolean;
  transcribing: boolean;
  onBackToHome: () => void;
  onSubmitPrompt: (prompt?: string) => void;
  onRegenerate: (assistantMsgIndex: number) => void;
  onStopStreaming: () => void;
  onToggleMic: () => void;
  onOpenAdjustedDay: (card: AssistantStructuredCard, msgId: string) => void;
  onApplyAdjustedCard: (blocks: AssistantAdjustedBlock[], card: AssistantStructuredCard, msgId: string) => void;
  onOpenDrawer: (kind: AssistantDrawerKind) => void;
  onRetryFallbackLocal: () => void;
}

const CATEGORY_DOT_COLORS: Record<string, string> = {
  deep_work: '#5D9BE6',
  study: '#8D75DA',
  errand: '#DF8F70',
  rest: '#5EA683',
  flexible: '#94A3B8',
  protected: '#64748B',
};

const PRIORITY_DOT_COLORS: Record<string, string> = {
  urgent: '#E15249',
  high: '#E15249',
  medium: '#E8A93A',
  low: '#5D9BE6',
  none: '#94A3B8',
};

function formatDurationCompact(mins: number, isFa: boolean, digits: 'persian' | 'latin'): string {
  const hours = mins / 60;
  if (hours >= 1) {
    const rounded = Math.round(hours * 10) / 10;
    return isFa
      ? `${formatDigits(rounded, digits)} ساعت`
      : `${rounded} h`;
  }
  return isFa ? `${formatDigits(mins, digits)} دقیقه` : `${mins} m`;
}

export const AssistantConversationView: React.FC<AssistantConversationProps> = ({
  conversation,
  inputText,
  onInputChange,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  streamingText,
  isStreaming,
  busy,
  errorMsg,
  recording,
  transcribing,
  onBackToHome,
  onSubmitPrompt,
  onRegenerate,
  onStopStreaming,
  onToggleMic,
  onOpenAdjustedDay,
  onApplyAdjustedCard,
  onOpenDrawer,
  onRetryFallbackLocal,
}) => {
  const { store, approveAIDraftItem, rejectAIDraftItem, setActiveTab } = useDayline();
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [conversation.messages.length, streamingText, isStreaming]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const tr = getTranslations(lang).assistant;

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors cleanly
    }
  };

  const renderStructuredCard = (card: AssistantStructuredCard, msg: AssistantMessage) => {
    // 1. Your Adjusted Day Summary Card (Screen 2 focal module)
    if (card.kind === 'adjusted_day' && card.adjustedBlocks && card.adjustedBlocks.length > 0) {
      const visibleBlocks = card.adjustedBlocks.filter((b) => b.included !== false);
      const focusedMin =
        card.focusedMinutes ??
        visibleBlocks
          .filter((b) => b.categoryKind !== 'rest' && b.categoryKind !== 'flexible')
          .reduce((s, b) => s + b.durationMinutes, 0);
      const breakMin =
        card.breakFlexibleMinutes ??
        visibleBlocks
          .filter((b) => b.categoryKind === 'rest' || b.categoryKind === 'flexible')
          .reduce((s, b) => s + b.durationMinutes, 0);
      const isApplied = Boolean(card.appliedAt);

      return (
        <div
          data-testid="assistant-adjusted-day-card"
          className="mt-3 rounded-[16px] border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-3"
        >
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">{card.title || tr.adjustedDayTitle}</h3>
            {card.subtitle && (
              <p className="text-xs text-[var(--dl-ink-muted)] leading-relaxed">{card.subtitle}</p>
            )}
          </div>

          {/* Colored category dot schedule rows */}
          <div className="space-y-2 border-t border-[var(--dl-border-soft)] pt-2.5">
            {visibleBlocks.slice(0, 6).map((blk) => (
              <div key={blk.id} className="flex items-center gap-2.5 text-xs">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: CATEGORY_DOT_COLORS[blk.categoryKind] ?? '#5D9BE6' }}
                />
                <span className="font-mono-num text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0 w-[86px]">
                  {formatDigits(`${blk.startTime}–${blk.endTime}`, digits)}
                </span>
                <span className="font-medium text-[var(--dl-ink)] truncate">{blk.title}</span>
              </div>
            ))}
          </div>

          {/* Summary Totals */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dl-border-soft)] pt-2.5 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
            <span>
              {formatDurationCompact(focusedMin, isFa, digits)} {isFa ? 'برنامه‌ریزی‌شده' : 'Scheduled'}
            </span>
            <span>
              {formatDurationCompact(breakMin, isFa, digits)} {isFa ? 'استراحت و انعطاف' : 'Breaks & flexibility'}
            </span>
          </div>

          {/* Card Footer Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              data-testid="assistant-card-edit-btn"
              onClick={() => onOpenAdjustedDay(card, msg.id)}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[40px]"
            >
              {tr.editBtnLabel}
            </button>
            {isApplied ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E3F2EA] dark:bg-[#23392E] px-3.5 py-2 text-xs font-semibold text-[#2E6B4F] dark:text-[#98D4B4]">
                <Check className="w-3.5 h-3.5" />
                {tr.appliedBadge}
              </span>
            ) : (
              <button
                type="button"
                data-testid="assistant-card-apply-btn"
                onClick={() => onApplyAdjustedCard(card.adjustedBlocks!, card, msg.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] min-h-[40px]"
              >
                <Check className="w-3.5 h-3.5" />
                {tr.applyToPlannerBtn}
              </button>
            )}
          </div>
        </div>
      );
    }

    // 2. Progress Chart / Metrics Card
    if (card.kind === 'progress_chart' || (card.metrics && card.metrics.length > 0)) {
      return (
        <div className="mt-3 rounded-[16px] border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">{card.title}</h3>
            {card.subtitle && <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{card.subtitle}</p>}
          </div>
          {card.metrics && card.metrics.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {card.metrics.map((m, idx) => (
                <div
                  key={`${m.label}-${idx}`}
                  className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] p-2.5"
                >
                  <p className="text-[10px] text-[var(--dl-ink-muted)]">{m.label}</p>
                  <p className="text-sm font-bold text-[var(--dl-ink)] tabular-nums mt-0.5">
                    {formatDigits(m.value, digits)}
                  </p>
                  {typeof m.percent === 'number' && (
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--dl-brand)]"
                        style={{ width: `${Math.min(100, Math.max(4, m.percent))}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {card.items && card.items.length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--dl-border-soft)] pt-2">
              {card.items.map((it) => (
                <div key={it.id} className="text-xs">
                  <p className="font-semibold text-[var(--dl-ink)]">{it.title}</p>
                  {it.subtitle && <p className="text-[11px] text-[var(--dl-ink-muted)]">{it.subtitle}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    // 3. Task Proposals / Goal Breakdown / Weekly Preview / Priority List
    const matchingDraft = card.draftId ? store.aiDrafts.find((d) => d.id === card.draftId) : undefined;
    return (
      <div className="mt-3 rounded-[16px] border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">{card.title}</h3>
            {card.subtitle && <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{card.subtitle}</p>}
          </div>
          {card.kind === 'weekly_preview' && (
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--dl-primary-text)] dark:text-[var(--dl-brand)] hover:underline shrink-0"
            >
              <span>{isFa ? 'تقویم' : 'Calendar'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {matchingDraft ? (
          <div className="space-y-1.5">
            {matchingDraft.items.map((it) => (
              <div
                key={it.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] px-3 py-2 text-xs"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className="mt-1.5 h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: PRIORITY_DOT_COLORS[it.priority ?? 'medium'] }}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--dl-ink)] truncate">{it.title}</p>
                    <p className="text-[11px] text-[var(--dl-ink-muted)] truncate">
                      {it.estimatedMinutes ? `${formatDigits(it.estimatedMinutes, digits)}m · ` : ''}
                      {it.reason}
                    </p>
                  </div>
                </div>
                {it.itemStatus === 'pending' ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => approveAIDraftItem(matchingDraft.id, it.id)}
                      className="rounded-lg bg-[var(--dl-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dl-accent-ink)]"
                    >
                      {isFa ? 'تأیید' : 'Apply'}
                    </button>
                    <button
                      type="button"
                      onClick={() => rejectAIDraftItem(matchingDraft.id, it.id)}
                      className="rounded-lg border border-[var(--dl-border)] px-2 py-1 text-[11px] text-[var(--dl-ink-muted)]"
                    >
                      {isFa ? 'رد' : 'Skip'}
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-medium text-[var(--dl-ink-muted)] shrink-0">
                    {it.itemStatus === 'approved' ? (isFa ? 'اعمال شد' : 'Applied') : isFa ? 'رد شد' : 'Skipped'}
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          card.items &&
          card.items.length > 0 && (
            <div className="space-y-1.5">
              {card.items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--dl-ink)] truncate">{it.title}</p>
                    {it.subtitle && <p className="text-[11px] text-[var(--dl-ink-muted)] truncate">{it.subtitle}</p>}
                  </div>
                  {it.meta && (
                    <span className="text-[11px] font-medium text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                      {formatDigits(it.meta, digits)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-[calc(100vh-9.5rem)] md:h-[calc(100vh-4.5rem)]">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b border-[var(--dl-border-soft)] pb-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackToHome}
            aria-label={tr.backBtn}
            data-testid="assistant-back-home-btn"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
          >
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--dl-primary-text)] dark:text-[var(--dl-brand)]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{tr.badgeTitle}</span>
            </div>
            <h1 className="text-sm font-bold text-[var(--dl-ink)] truncate">{conversation.title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-1 relative shrink-0">
          <button
            type="button"
            onClick={() => onOpenDrawer('history')}
            aria-label={tr.historyBtn}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <History className="w-4.5 h-4.5" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={tr.menuBtn}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute top-12 end-0 z-40 w-56 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-xl">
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

      {/* Message Stream Area */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4 pe-1">
        {conversation.messages.length === 0 && !isStreaming && (
          <div className="py-10 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[var(--dl-ink)]">{tr.heroSubheadline}</p>
            <p className="text-xs text-[var(--dl-ink-muted)]">
              {isFa
                ? 'کلاس‌ها، داروها، ددلاین‌های قطعی و کارهای قفل‌شده همیشه محافظت می‌شوند.'
                : 'Classes, medications, hard deadlines, and protected blocks are always respected.'}
            </p>
          </div>
        )}

        {conversation.messages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          const timeLabel = msg.createdAt ? msg.createdAt.slice(11, 16) : '';
          return (
            <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[90%] sm:max-w-[78%] rounded-[18px] px-4 py-3 text-[13px] leading-relaxed ${
                  isUser
                    ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                    : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)]'
                }`}
              >
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {msg.attachments.map((att) => (
                      <span
                        key={att.id}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-medium ${
                          isUser
                            ? 'bg-white/15 text-current'
                            : 'border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                        }`}
                      >
                        {att.kind === 'image' ? (
                          <ImageIcon className="w-3 h-3" />
                        ) : att.kind === 'file' ? (
                          <FileText className="w-3 h-3" />
                        ) : (
                          <Paperclip className="w-3 h-3" />
                        )}
                        <span className="truncate max-w-[130px]">{att.title}</span>
                      </span>
                    ))}
                  </div>
                )}

                <p dir="auto" className="whitespace-pre-line">
                  {msg.content}
                </p>

                {!isUser && msg.structuredCard && renderStructuredCard(msg.structuredCard, msg)}
              </div>

              {/* Message metadata & subtle actions */}
              <div className="flex items-center gap-2.5 px-1.5 mt-1 text-[10px] text-[var(--dl-ink-subtle)]">
                {timeLabel && <span className="tabular-nums">{formatDigits(timeLabel, digits)}</span>}
                {!isUser && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(msg.id, msg.content)}
                      className="inline-flex items-center gap-1 hover:text-[var(--dl-ink)] transition-colors"
                    >
                      {copiedId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === msg.id ? tr.copiedToast : tr.copyBtnLabel}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || isStreaming}
                      onClick={() => onRegenerate(idx)}
                      className="inline-flex items-center gap-1 hover:text-[var(--dl-ink)] transition-colors disabled:opacity-40"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{tr.regenerateBtnLabel}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {/* Active streaming bubble */}
        {isStreaming && (
          <div className="flex flex-col items-start" data-testid="assistant-streaming-bubble">
            <div className="max-w-[90%] sm:max-w-[78%] rounded-[18px] border border-[var(--dl-border)] bg-[var(--dl-surface)] px-4 py-3 text-[13px] leading-relaxed text-[var(--dl-ink)]">
              <p dir="auto" className="whitespace-pre-line">
                {streamingText || (isFa ? 'در حال تحلیل برنامه و ظرفیت شما...' : 'Thinking through your schedule...')}
                <span className="inline-block w-1.5 h-3.5 ms-1 align-middle bg-[var(--dl-brand)] rounded-xs" />
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFB9B3] dark:border-[#5D3338] bg-[#FDF5F2] dark:bg-[#2A1A1E] px-3.5 py-2.5 text-xs text-[var(--dl-danger)]">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={onRetryFallbackLocal}
              className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dl-ink)]"
            >
              {isFa ? 'تحلیل با موتور محلی' : 'Use Local Planner'}
            </button>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Pinned Bottom Composer */}
      <div className="shrink-0 pt-2 pb-16 md:pb-1">
        <AssistantComposer
          value={inputText}
          onChange={onInputChange}
          attachments={attachments}
          onAddAttachment={onAddAttachment}
          onRemoveAttachment={onRemoveAttachment}
          onSubmit={() => onSubmitPrompt()}
          onStop={onStopStreaming}
          onToggleMic={onToggleMic}
          recording={recording}
          transcribing={transcribing}
          streaming={isStreaming}
          busy={busy}
          placeholder={tr.composerChatPlaceholder}
        />
      </div>
    </div>
  );
};
