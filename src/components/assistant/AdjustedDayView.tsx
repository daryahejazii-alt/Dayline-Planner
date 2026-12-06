import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { getTranslations } from '../../i18n/translations';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { formatMinutesToHHMM, timeToMinutes } from '../../core/planner';
import { validateAdjustedDayPlan } from '../../core/assistantEngine';
import type {
  AssistantAdjustedBlock,
  AssistantPlanBlockCategory,
  AssistantStructuredCard,
} from '../../schema/dayline';
import { AdjustedDayHeroIllustration } from './AssistantVisuals';

interface AdjustedDayViewProps {
  card: AssistantStructuredCard;
  initialBlocks: AssistantAdjustedBlock[];
  onBack: () => void;
  onApply: (blocks: AssistantAdjustedBlock[]) => void;
}

const NODE_COLORS: Record<AssistantPlanBlockCategory, string> = {
  deep_work: '#5D9BE6',
  study: '#8D75DA',
  errand: '#DF8F70',
  rest: '#5EA683',
  flexible: '#94A3B8',
  protected: '#64748B',
};

function formatHoursMinutes(mins: number, isFa: boolean, digits: 'persian' | 'latin'): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return isFa ? `${formatDigits(m, digits)} دقیقه` : `${m}m`;
  if (m === 0) return isFa ? `${formatDigits(h, digits)} ساعت` : `${h}h`;
  return isFa
    ? `${formatDigits(h, digits)}س ${formatDigits(m, digits)}د`
    : `${h}h ${m}m`;
}

export const AdjustedDayView: React.FC<AdjustedDayViewProps> = ({
  card,
  initialBlocks,
  onBack,
  onApply,
}) => {
  const { store } = useDayline();
  const [blocks, setBlocks] = useState<AssistantAdjustedBlock[]>(() =>
    initialBlocks.map((b) => ({ ...b }))
  );
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editAll, setEditAll] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState(false);

  const dateIso = card.dateIso || todayIso();

  const sortedBlocks = useMemo(
    () => [...blocks].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)),
    [blocks]
  );

  const validation = useMemo(() => {
    if (!store) {
      return { valid: true, warnings: [], focusedMinutes: 0, breakFlexibleMinutes: 0, totalTasks: 0 };
    }
    return validateAdjustedDayPlan(sortedBlocks, store, dateIso);
  }, [sortedBlocks, store, dateIso]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const tr = getTranslations(lang).assistant;

  const updateBlock = (id: string, patch: Partial<AssistantAdjustedBlock>) => {
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.id !== id) return blk;
        const next = { ...blk, ...patch };
        if (patch.startTime !== undefined || patch.durationMinutes !== undefined) {
          const sMin = timeToMinutes(next.startTime);
          const dur = Math.max(15, Math.min(360, next.durationMinutes));
          next.durationMinutes = dur;
          next.endTime = formatMinutesToHHMM(sMin + dur);
        }
        return next;
      })
    );
  };

  const handleAddBlock = () => {
    const last = sortedBlocks[sortedBlocks.length - 1];
    const startMin = last ? Math.min(21 * 60, timeToMinutes(last.endTime) + 10) : 10 * 60;
    const dur = 45;
    const newId = `blk-custom-${Date.now()}`;
    const newBlk: AssistantAdjustedBlock = {
      id: newId,
      action: 'create_task',
      title: isFa ? 'بلوک تمرکز جدید' : 'New focus block',
      categoryLabel: isFa ? 'تمرکز عمیق' : 'Deep work',
      categoryKind: 'deep_work',
      scheduledDate: dateIso,
      startTime: formatMinutesToHHMM(startMin),
      endTime: formatMinutesToHHMM(startMin + dur),
      durationMinutes: dur,
      priority: 'medium',
      protected: false,
      included: true,
      reason: isFa ? 'اضافه‌شده توسط شما' : 'Added manually',
    };
    setBlocks((prev) => [...prev, newBlk]);
    setEditingBlockId(newId);
    setMenuOpen(false);
  };

  const handleShareCopy = async () => {
    const lines = [
      `${card.title || tr.adjustedDayTitle} (${dateIso})`,
      ...sortedBlocks
        .filter((b) => b.included !== false)
        .map((b) => `• ${b.startTime}–${b.endTime} · ${b.title} (${b.categoryLabel})`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedBanner(true);
      window.setTimeout(() => setCopiedBanner(false), 1800);
    } catch {
      // ignore
    }
  };

  const categoryOptions: Array<{ value: AssistantPlanBlockCategory; label: string }> = [
    { value: 'deep_work', label: isFa ? 'تمرکز عمیق' : 'Deep work' },
    { value: 'study', label: isFa ? 'مطالعه' : 'Study' },
    { value: 'errand', label: isFa ? 'کار روزمره' : 'Errand' },
    { value: 'rest', label: isFa ? 'استراحت' : 'Rest' },
    { value: 'flexible', label: isFa ? 'زمان منعطف' : 'Flexible' },
  ];

  const warningByBlock = new Map<string, string[]>();
  for (const w of validation.warnings) {
    if (!warningByBlock.has(w.blockId)) warningByBlock.set(w.blockId, []);
    warningByBlock.get(w.blockId)!.push(w.message);
  }

  return (
    <div data-testid="adjusted-day-view" className="flex flex-col min-h-[calc(100vh-10rem)] md:min-h-[calc(100vh-5rem)] justify-between gap-5">
      <div className="space-y-5">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label={tr.backBtn}
              data-testid="adjusted-day-back-btn"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
            <h1 className="font-editorial text-lg sm:text-xl font-bold text-[var(--dl-ink)] truncate">
              {card.title || tr.adjustedDayTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1 relative shrink-0">
            <button
              type="button"
              onClick={() => void handleShareCopy()}
              aria-label={tr.shareBtnAria}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
            >
              {copiedBanner ? <Check className="w-4.5 h-4.5 text-[var(--dl-success)]" /> : <Share2 className="w-4.5 h-4.5" />}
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
              <div className="absolute top-12 end-0 z-40 w-48 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={handleAddBlock}
                  className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Plus className="w-4 h-4 text-[var(--dl-brand)]" />
                  <span>{tr.addBlockBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBlocks(initialBlocks.map((b) => ({ ...b })));
                    setEditingBlockId(null);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <RotateCcw className="w-4 h-4 text-[var(--dl-ink-muted)]" />
                  <span>{tr.resetPlanBtn}</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Gradient Hero Card */}
        <section
          className="relative overflow-hidden rounded-[18px] border border-[var(--dl-border)] p-5"
          style={{
            background: 'linear-gradient(135deg, var(--dl-upnext-top), var(--dl-upnext-bottom))',
          }}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--dl-primary-text)] dark:text-[var(--dl-brand)]">
                {formatDateLabel(dateIso, store.preferences.primaryCalendar, digits, false, lang)}
              </p>
              <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--dl-ink)]">
                {card.title || tr.adjustedDayTitle}
              </h2>
              <p className="text-xs text-[var(--dl-ink-muted)] max-w-md leading-relaxed">
                {card.subtitle || tr.adjustedDaySubtitle}
              </p>
            </div>
            <AdjustedDayHeroIllustration className="shrink-0 hidden sm:block" />
          </div>
        </section>

        {/* 3 Compact KPI Stat Tiles */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5">
            <p className="text-[11px] text-[var(--dl-ink-muted)]">{tr.focusedWorkLabel}</p>
            <p className="mt-1 text-base sm:text-lg font-bold text-[var(--dl-ink)] tabular-nums">
              {formatHoursMinutes(validation.focusedMinutes, isFa, digits)}
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5">
            <p className="text-[11px] text-[var(--dl-ink-muted)]">{tr.breaksRestLabel}</p>
            <p className="mt-1 text-base sm:text-lg font-bold text-[var(--dl-ink)] tabular-nums">
              {formatHoursMinutes(validation.breakFlexibleMinutes, isFa, digits)}
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5">
            <p className="text-[11px] text-[var(--dl-ink-muted)]">{tr.totalTasksLabel}</p>
            <p className="mt-1 text-base sm:text-lg font-bold text-[var(--dl-ink)] tabular-nums">
              {formatDigits(validation.totalTasks, digits)}
            </p>
          </div>
        </section>

        {/* Live Validation Warnings */}
        {validation.warnings.length > 0 && (
          <div
            data-testid="adjusted-day-warnings"
            className={`rounded-[14px] border p-3.5 space-y-1 text-xs ${
              validation.valid
                ? 'border-[#DFC69E] bg-[#FDF9F0] text-[#7A5416] dark:border-[#5D4B28] dark:bg-[#2C2518] dark:text-[#F0CF8E]'
                : 'border-[#DFB9B3] bg-[#FDF5F2] text-[var(--dl-danger)] dark:border-[#5D3338] dark:bg-[#2A1A1E]'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{tr.conflictsBannerTitle}</span>
            </div>
            {validation.warnings.map((w, idx) => (
              <p key={`${w.blockId}-${idx}`} className="ps-6 leading-relaxed">
                {w.message}
              </p>
            ))}
          </div>
        )}

        {/* Chronological Vertical Timeline Spine */}
        <section className="space-y-0">
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-xs font-semibold text-[var(--dl-ink-muted)]">
              {isFa ? 'جدول زمانی پیشنهادی' : 'Proposed Timeline'}
            </span>
            <button
              type="button"
              onClick={handleAddBlock}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--dl-primary-text)] dark:text-[var(--dl-brand)] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{tr.addBlockBtn}</span>
            </button>
          </div>

          <div className="relative space-y-3">
            {sortedBlocks.map((blk, idx) => {
              const isEditing = editAll || editingBlockId === blk.id;
              const isLast = idx === sortedBlocks.length - 1;
              const nodeColor = NODE_COLORS[blk.categoryKind] ?? '#5D9BE6';
              const blockWarnings = warningByBlock.get(blk.id);
              const excluded = blk.included === false;

              return (
                <div key={blk.id} className="relative flex items-stretch gap-3">
                  {/* Spine column */}
                  <div className="flex flex-col items-center w-5 pt-4 shrink-0">
                    <span
                      className="h-3 w-3 rounded-full ring-4 ring-[var(--dl-bg)] shrink-0 z-10"
                      style={{ backgroundColor: excluded ? '#94A3B8' : nodeColor }}
                    />
                    {!isLast && <span className="w-0.5 flex-1 bg-[var(--dl-border)] mt-1" />}
                  </div>

                  {/* Block card */}
                  <div
                    className={`flex-1 rounded-[16px] border p-3.5 transition-all ${
                      excluded
                        ? 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] opacity-55'
                        : blockWarnings
                          ? 'border-[#DFB9B3] dark:border-[#6B373B] bg-[var(--dl-surface)]'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                          <span className="font-semibold text-[var(--dl-ink)]">
                            {formatDigits(`${blk.startTime}–${blk.endTime}`, digits)}
                          </span>
                          <span>·</span>
                          <span>{formatDigits(blk.durationMinutes, digits)} {isFa ? 'دقیقه' : 'min'}</span>
                          <span>·</span>
                          <span style={{ color: nodeColor }} className="font-semibold">
                            {blk.categoryLabel}
                          </span>
                        </div>
                        <p className={`text-sm font-semibold text-[var(--dl-ink)] ${excluded ? 'line-through' : ''}`}>
                          {blk.title}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {blk.protected ? (
                          <span
                            title={isFa ? 'محافظت‌شده' : 'Protected'}
                            className="p-2 text-[var(--dl-ink-subtle)]"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <>
                            <input
                              type="checkbox"
                              checked={!excluded}
                              aria-label={isFa ? `شامل ${blk.title}` : `Include ${blk.title}`}
                              onChange={(e) => updateBlock(blk.id, { included: e.target.checked })}
                              className="h-4 w-4 accent-[var(--dl-primary)] me-1 cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingBlockId(isEditing && !editAll ? null : blk.id)}
                              aria-label={isFa ? `ویرایش ${blk.title}` : `Edit ${blk.title}`}
                              className="p-2 rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isEditing && !blk.protected && (
                      <div className="mt-3 pt-3 border-t border-[var(--dl-border-soft)] grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={blk.title}
                          onChange={(e) => updateBlock(blk.id, { title: e.target.value })}
                          className="sm:col-span-5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--dl-ink)] min-h-[38px]"
                        />
                        <input
                          type="time"
                          value={blk.startTime}
                          onChange={(e) => updateBlock(blk.id, { startTime: e.target.value })}
                          className="sm:col-span-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1.5 text-xs tabular-nums min-h-[38px]"
                        />
                        <input
                          type="number"
                          min={15}
                          max={360}
                          step={5}
                          value={blk.durationMinutes}
                          onChange={(e) => updateBlock(blk.id, { durationMinutes: Number(e.target.value) || 30 })}
                          aria-label={isFa ? 'مدت به دقیقه' : 'Duration minutes'}
                          className="sm:col-span-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1.5 text-xs tabular-nums min-h-[38px]"
                        />
                        <select
                          value={blk.categoryKind}
                          onChange={(e) => {
                            const kind = e.target.value as AssistantPlanBlockCategory;
                            const label = categoryOptions.find((o) => o.value === kind)?.label ?? blk.categoryLabel;
                            updateBlock(blk.id, {
                              categoryKind: kind,
                              categoryLabel: label,
                              action: kind === 'rest' ? 'break' : kind === 'flexible' ? 'flexible' : blk.action === 'break' ? 'create_task' : blk.action,
                            });
                          }}
                          className="sm:col-span-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1.5 text-xs min-h-[38px]"
                        >
                          {categoryOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setBlocks((prev) => prev.filter((b) => b.id !== blk.id))}
                          aria-label={isFa ? 'حذف بلوک' : 'Delete block'}
                          className="sm:col-span-1 flex items-center justify-center rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-2 text-[var(--dl-ink-muted)] hover:text-[var(--dl-danger)] min-h-[38px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Pinned Bottom Action Bar */}
      <footer className="sticky bottom-18 md:bottom-4 z-20 rounded-[18px] border border-[var(--dl-border)] bg-[var(--dl-surface)]/95 backdrop-blur-md p-3 shadow-lg flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setEditAll((v) => !v)}
          data-testid="adjusted-day-edit-toggle"
          className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[44px]"
        >
          {editAll ? (isFa ? 'بستن ویرایش' : 'Done editing') : tr.editPlanBtn}
        </button>

        <button
          type="button"
          disabled={!validation.valid}
          data-testid="adjusted-day-apply-btn"
          onClick={() => onApply(sortedBlocks)}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--dl-accent)] px-6 py-2.5 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] disabled:opacity-45 min-h-[44px]"
        >
          <Check className="w-4 h-4" />
          <span>{tr.applyToPlannerBtn}</span>
        </button>
      </footer>
    </div>
  );
};
