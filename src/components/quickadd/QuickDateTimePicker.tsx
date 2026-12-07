import React, { useMemo, useState } from 'react';
import { AlertTriangle, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, Sparkles, X } from 'lucide-react';
import {
  addDaysIso,
  formatDateLabel,
  formatDigits,
  getMonthGrid,
  getOrderedWeekdays,
  getWeekday,
  getWeekdayShortName,
  stepMonthIso,
  todayIso,
} from '../../core/calendar';
import {
  detectTimeOverlapWarning,
  formatMinutesToHHMM,
  suggestFreeTimeSlots,
  timeToMinutes,
} from '../../core/planner';
import type { DaylineStore } from '../../schema/dayline';

interface QuickDateTimePickerProps {
  store: DaylineStore;
  scheduledDate: string | null;
  onChangeDate: (dateIso: string | null) => void;
  startTime: string;
  onChangeStartTime: (val: string) => void;
  endTime: string;
  onChangeEndTime: (val: string) => void;
  estimatedMinutes: number;
  onChangeEstimatedMinutes: (mins: number) => void;
  onClose?: () => void;
}

const DURATION_PRESETS = [15, 30, 45, 60, 120];

export const QuickDateTimePicker: React.FC<QuickDateTimePickerProps> = ({
  store,
  scheduledDate,
  onChangeDate,
  startTime,
  onChangeStartTime,
  endTime,
  onChangeEndTime,
  estimatedMinutes,
  onChangeEstimatedMinutes,
  onClose,
}) => {
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const calSys = store.preferences.primaryCalendar;
  const digits = store.preferences.digitStyle;
  const firstWd = store.preferences.firstDayOfWeek;
  const today = todayIso();

  const [anchorIso, setAnchorIso] = useState(scheduledDate || today);
  const grid = useMemo(() => getMonthGrid(anchorIso, calSys, firstWd, lang), [anchorIso, calSys, firstWd, lang]);
  const weekdays = useMemo(() => getOrderedWeekdays(firstWd), [firstWd]);

  const effectiveDate = scheduledDate || today;
  const freeSlots = useMemo(
    () => suggestFreeTimeSlots(store, effectiveDate, Math.max(15, estimatedMinutes || 30)),
    [store, effectiveDate, estimatedMinutes]
  );

  const overlaps = useMemo(() => {
    if (!startTime || !scheduledDate) return [];
    return detectTimeOverlapWarning(store, scheduledDate, startTime, endTime || null, estimatedMinutes || 30);
  }, [store, scheduledDate, startTime, endTime, estimatedMinutes]);

  const handleSelectDuration = (mins: number) => {
    onChangeEstimatedMinutes(mins);
    if (startTime && /^\d{2}:\d{2}$/.test(startTime)) {
      const sMin = timeToMinutes(startTime);
      onChangeEndTime(formatMinutesToHHMM(Math.min(24 * 60 - 1, sMin + mins)));
    }
  };

  // Compute weekend target (Saturday if Friday-Saturday, or upcoming Saturday)
  const todayDow = getWeekday(today);
  const weekendDelta = firstWd === 'saturday' ? ((5 - todayDow + 7) % 7 || 7) : ((6 - todayDow + 7) % 7 || 7);
  const weekendIso = addDaysIso(today, weekendDelta);
  const nextWeekIso = addDaysIso(today, 7);

  return (
    <div
      className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3"
      data-testid="quick-datetime-picker"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--dl-ink)] flex items-center gap-1.5">
          <CalendarIcon className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
          <span>{isFa ? 'تاریخ و زمان' : 'Date & Time'}</span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Done'}
            className="min-h-[32px] px-2 rounded-lg text-xs font-medium text-[var(--dl-primary-text)] hover:bg-[var(--dl-surface)]"
          >
            {isFa ? 'تأیید' : 'Done'}
          </button>
        )}
      </div>

      {/* Quick Date Chips */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { label: isFa ? 'امروز' : 'Today', val: today },
          { label: isFa ? 'فردا' : 'Tomorrow', val: addDaysIso(today, 1) },
          { label: isFa ? 'آخر هفته' : 'Weekend', val: weekendIso },
          { label: isFa ? 'هفته بعد' : 'Next Week', val: nextWeekIso },
          { label: isFa ? 'بدون تاریخ' : 'No Date', val: null },
        ].map((chip) => {
          const active = scheduledDate === chip.val;
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => {
                onChangeDate(chip.val);
                if (chip.val) setAnchorIso(chip.val);
              }}
              className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-medium transition-colors ${
                active
                  ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                  : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Inline Dual-Calendar Mini Month Grid */}
      <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] p-2.5">
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={() => setAnchorIso((a) => stepMonthIso(a, calSys, -1))}
            aria-label={isFa ? 'ماه قبل' : 'Previous month'}
            className="p-1.5 rounded-lg hover:bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]"
          >
            {isFa ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <span className="text-xs font-semibold text-[var(--dl-ink)] tabular-nums">
            {formatDigits(grid.title, digits)}
          </span>
          <button
            type="button"
            onClick={() => setAnchorIso((a) => stepMonthIso(a, calSys, 1))}
            aria-label={isFa ? 'ماه بعد' : 'Next month'}
            className="p-1.5 rounded-lg hover:bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]"
          >
            {isFa ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[var(--dl-ink-muted)] mb-1">
          {weekdays.map((wd) => (
            <div key={wd} className="py-0.5 font-medium">
              {getWeekdayShortName(wd, lang)}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {grid.cells.map((cell) => {
            const selected = cell.iso === scheduledDate;
            const isTodayCell = cell.iso === today;
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => onChangeDate(cell.iso)}
                className={`h-8 rounded-lg text-xs tabular-nums transition-colors ${
                  selected
                    ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] font-semibold'
                    : isTodayCell
                      ? 'border border-[var(--dl-primary)] text-[var(--dl-primary-text)] font-semibold'
                      : cell.inCurrentMonth
                        ? 'text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]'
                        : 'text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)]'
                }`}
              >
                {formatDigits(cell.dayNumber, digits)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time & Duration Row */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'ساعت شروع' : 'Start'}
          </label>
          <div className="relative flex items-center">
            <input
              type="time"
              value={startTime}
              onChange={(e) => {
                const nextStart = e.target.value;
                onChangeStartTime(nextStart);
                if (nextStart && !endTime && estimatedMinutes > 0) {
                  onChangeEndTime(
                    formatMinutesToHHMM(Math.min(24 * 60 - 1, timeToMinutes(nextStart) + estimatedMinutes))
                  );
                }
              }}
              className="w-full min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 text-xs text-[var(--dl-ink)] tabular-nums"
            />
            {startTime && (
              <button
                type="button"
                onClick={() => {
                  onChangeStartTime('');
                  onChangeEndTime('');
                }}
                aria-label={isFa ? 'حذف ساعت' : 'Clear time'}
                className="ms-1 p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'ساعت پایان' : 'End'}
          </label>
          <input
            type="time"
            value={endTime}
            onChange={(e) => {
              const nextEnd = e.target.value;
              onChangeEndTime(nextEnd);
              if (startTime && nextEnd) {
                const diff = timeToMinutes(nextEnd) - timeToMinutes(startTime);
                if (diff > 0) onChangeEstimatedMinutes(diff);
              }
            }}
            className="w-full min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 text-xs text-[var(--dl-ink)] tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
            {isFa ? 'مدت (دقیقه)' : 'Duration (m)'}
          </label>
          <input
            type="number"
            min={5}
            max={480}
            step={5}
            value={estimatedMinutes}
            onChange={(e) => handleSelectDuration(Math.max(5, Number(e.target.value) || 30))}
            className="w-full min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 text-xs text-[var(--dl-ink)] tabular-nums"
          />
        </div>
      </div>

      {/* Duration Quick Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Clock className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)]" />
        {DURATION_PRESETS.map((mins) => {
          const active = estimatedMinutes === mins;
          return (
            <button
              key={mins}
              type="button"
              onClick={() => handleSelectDuration(mins)}
              className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium tabular-nums ${
                active
                  ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                  : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
              }`}
            >
              {mins >= 60
                ? isFa
                  ? `${formatDigits(mins / 60, digits)} ساعت`
                  : `${mins / 60}h`
                : isFa
                  ? `${formatDigits(mins, digits)} د`
                  : `${mins}m`}
            </button>
          );
        })}
      </div>

      {/* Smart Free Slot Suggestions */}
      {freeSlots.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-[var(--dl-border-soft)]">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--dl-ink-muted)]">
            <Sparkles className="w-3 h-3 text-[var(--dl-brand)]" />
            <span>
              {isFa
                ? `زمان‌های آزاد در ${formatDateLabel(effectiveDate, calSys, digits, false, lang)}:`
                : `Free slots on ${formatDateLabel(effectiveDate, calSys, digits, false, lang)}:`}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {freeSlots.slice(0, 4).map((slot) => (
              <button
                key={slot.startTime}
                type="button"
                onClick={() => {
                  if (!scheduledDate) onChangeDate(effectiveDate);
                  onChangeStartTime(slot.startTime);
                  onChangeEndTime(slot.endTime);
                }}
                className="min-h-[30px] px-2.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] hover:border-[var(--dl-brand)] text-[11px] font-medium text-[var(--dl-ink)] tabular-nums"
              >
                {formatDigits(slot.label, digits)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Time Overlap Warning */}
      {overlaps.length > 0 && (
        <div
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200"
          data-testid="quick-overlap-warning"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">
              {isFa ? 'تداخل زمانی با برنامه فعلی:' : 'Time overlap detected:'}
            </span>{' '}
            {overlaps
              .slice(0, 2)
              .map((o) => `${o.title} (${formatDigits(o.startTime, digits)}–${formatDigits(o.endTime, digits)})`)
              .join(', ')}
          </div>
        </div>
      )}
    </div>
  );
};
