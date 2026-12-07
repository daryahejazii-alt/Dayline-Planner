import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Droplets,
  Flag,
  FolderKanban,
  ListPlus,
  Receipt,
  RefreshCw,
  StickyNote,
  TrendingUp,
} from 'lucide-react';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { parseBatchLines, type ParsedQuickCapture } from '../../core/nlp';
import type { Priority } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';

interface BatchCaptureViewProps {
  defaultDate: string | null;
  defaultProjectId: string;
  defaultPriority: Priority;
  defaultTagIds: string[];
  onBack: () => void;
  onComplete: () => void;
}

function getEntityBadge(
  entityType: ParsedQuickCapture['entityType'],
  isFa: boolean
): { label: string; Icon: React.ComponentType<{ className?: string }> } {
  switch (entityType) {
    case 'appointment':
      return { label: isFa ? 'رویداد' : 'Event', Icon: Calendar };
    case 'note':
      return { label: isFa ? 'یادداشت' : 'Note', Icon: StickyNote };
    case 'expense':
      return { label: isFa ? 'هزینه' : 'Expense', Icon: Receipt };
    case 'income':
      return { label: isFa ? 'درآمد' : 'Income', Icon: TrendingUp };
    case 'water':
      return { label: isFa ? 'آب' : 'Water', Icon: Droplets };
    case 'habit':
      return { label: isFa ? 'عادت' : 'Habit', Icon: RefreshCw };
    default:
      return { label: isFa ? 'تسک' : 'Task', Icon: CheckSquare };
  }
}

export const BatchCaptureView: React.FC<BatchCaptureViewProps> = ({
  defaultDate,
  defaultProjectId,
  defaultPriority,
  defaultTagIds,
  onBack,
  onComplete,
}) => {
  const { store, captureBatchItems } = useDayline();
  const [rawText, setRawText] = useState('');
  const [excludedIndices, setExcludedIndices] = useState<Set<number>>(new Set());

  const lang = store?.preferences.language ?? 'en';
  const isFa = lang === 'fa';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const calSys = store?.preferences.primaryCalendar ?? 'gregorian';
  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';
  const today = todayIso();

  const parsedItems = useMemo(() => {
    if (!store || !rawText.trim()) return [];
    return parseBatchLines(rawText, today, lang, {
      projects: store.projects,
      tags: store.tags,
      calendarSystem: calSys,
      firstDayOfWeek: firstWd,
    });
  }, [store, rawText, today, lang, calSys, firstWd]);

  const selectedItems = useMemo(
    () => parsedItems.filter((_, idx) => !excludedIndices.has(idx)),
    [parsedItems, excludedIndices]
  );

  if (!store) return null;

  const toggleIndex = (idx: number) => {
    setExcludedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleSaveAll = () => {
    if (selectedItems.length === 0) return;
    captureBatchItems(selectedItems, {
      scheduledDate: defaultDate,
      projectId: defaultProjectId || null,
      priority: defaultPriority,
      tagIds: defaultTagIds,
    });
    if (store.preferences.quickAddPreferences?.hapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(14);
    }
    setRawText('');
    setExcludedIndices(new Set());
    onComplete();
  };

  return (
    <div className="space-y-3.5" data-testid="batch-capture-view">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-xs font-medium text-[var(--dl-ink)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isFa ? 'تک‌موردی' : 'Single Mode'}</span>
        </button>
        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--dl-ink)]">
          <ListPlus className="w-4 h-4 text-[var(--dl-brand)]" />
          <span>{isFa ? 'ثبت گروهی (چند خطی)' : 'Batch Capture'}</span>
        </div>
        {rawText.trim() ? (
          <button
            type="button"
            onClick={() => {
              setRawText('');
              setExcludedIndices(new Set());
            }}
            className="min-h-[32px] px-2.5 rounded-lg text-xs text-[var(--dl-ink-muted)] hover:text-[var(--dl-danger)]"
          >
            {isFa ? 'پاک کردن' : 'Clear'}
          </button>
        ) : (
          <span className="w-10" />
        )}
      </div>

      <div>
        <textarea
          rows={5}
          dir="auto"
          autoFocus
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setExcludedIndices(new Set());
          }}
          placeholder={
            isFa
              ? 'هر خط یک مورد بنویسید:\n- ارسال گزارش پروژه فردا ساعت ۱۰ !بالا\n- قهوه ۹۵ هزار تومان\n- نوشیدن ۲ لیوان آب'
              : 'Enter one item per line:\n- Submit design draft tomorrow 10am !high 45m\n- Coffee $6.50\n- Drink 250ml water'
          }
          className="w-full rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-3 text-sm text-[var(--dl-ink)] placeholder:text-[var(--dl-ink-subtle)] focus:border-[var(--dl-brand)] focus:outline-none leading-relaxed"
          data-testid="batch-capture-textarea"
        />
        <p className="mt-1.5 text-[11px] text-[var(--dl-ink-muted)]">
          {isFa
            ? 'زمان، اولویت، برچسب (#)، پروژه (+)، هزینه و آب در هر خط به‌صورت خودکار تشخیص داده می‌شوند.'
            : 'Dates, times, priorities (!high), tags (#), projects (+), expenses, and hydration are auto-detected per line.'}
        </p>
      </div>

      {parsedItems.length > 0 && (
        <div className="space-y-2 max-h-[260px] overflow-y-auto pe-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--dl-ink-muted)]">
            <span>
              {isFa
                ? `پیش‌نمایش (${formatDigits(selectedItems.length, digits)} از ${formatDigits(parsedItems.length, digits)})`
                : `Preview (${selectedItems.length} of ${parsedItems.length} selected)`}
            </span>
          </div>
          {parsedItems.map((item, idx) => {
            const included = !excludedIndices.has(idx);
            const badge = getEntityBadge(item.entityType, isFa);
            const Icon = badge.Icon;
            return (
              <button
                key={`${idx}-${item.raw}`}
                type="button"
                onClick={() => toggleIndex(idx)}
                className={`w-full text-start rounded-xl border p-2.5 flex items-start gap-2.5 transition-colors ${
                  included
                    ? 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)]'
                    : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface)] opacity-55'
                }`}
              >
                <span
                  className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                    included
                      ? 'border-[var(--dl-accent)] bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                      : 'border-[var(--dl-border)]'
                  }`}
                >
                  {included && <Check className="w-3 h-3" />}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--dl-brand-tint)] text-[10px] font-semibold text-[var(--dl-primary-text)] shrink-0">
                      <Icon className="w-3 h-3" />
                      <span>{badge.label}</span>
                    </span>
                    <span className="text-xs font-semibold text-[var(--dl-ink)] truncate">{item.title}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--dl-ink-muted)] tabular-nums">
                    {item.scheduledDate && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--dl-surface)] border border-[var(--dl-border-soft)]">
                        {formatDateLabel(item.scheduledDate, calSys, digits, false, lang)}
                      </span>
                    )}
                    {item.startTime && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--dl-surface)] border border-[var(--dl-border-soft)]">
                        <Clock className="w-2.5 h-2.5" />
                        {formatDigits(item.startTime, digits)}
                      </span>
                    )}
                    {item.priority && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--dl-surface)] border border-[var(--dl-border-soft)]">
                        <Flag className="w-2.5 h-2.5" />
                        {item.priority}
                      </span>
                    )}
                    {item.amount !== null && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--dl-surface)] border border-[var(--dl-border-soft)]">
                        {formatDigits(item.amount, digits)} {item.currency ?? store.moneySettings.currency}
                      </span>
                    )}
                    {item.waterMl !== null && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--dl-surface)] border border-[var(--dl-border-soft)]">
                        {formatDigits(item.waterMl, digits)} ml
                      </span>
                    )}
                    {item.projectName && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--dl-surface)] border border-[var(--dl-border-soft)]">
                        <FolderKanban className="w-2.5 h-2.5" />
                        {item.projectName}
                      </span>
                    )}
                    {item.tagNames.map((tn) => (
                      <span
                        key={tn}
                        className="px-1.5 py-0.5 rounded-md bg-[var(--dl-surface)] border border-[var(--dl-border-soft)]"
                      >
                        #{tn}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--dl-border-soft)]">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-4 rounded-xl text-sm text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
        >
          {isFa ? 'بازگشت' : 'Back'}
        </button>
        <button
          type="button"
          disabled={selectedItems.length === 0}
          onClick={handleSaveAll}
          data-testid="batch-capture-save"
          className="min-h-[42px] px-5 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-sm font-semibold hover:bg-[var(--dl-accent-hover)] disabled:opacity-45"
        >
          {isFa
            ? `ثبت همه (${formatDigits(selectedItems.length, digits)})`
            : `Save All (${selectedItems.length})`}
        </button>
      </div>
    </div>
  );
};
