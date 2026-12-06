import React, { useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatDateLabel,
  formatDigits,
  getMonthGrid,
  getOrderedWeekdays,
  getWeekdayShortName,
  stepMonthIso,
  todayIso,
} from '../../core/calendar';
import { getTranslations } from '../../i18n/translations';
import { useDayline } from '../../state/DaylineContext';

interface DualDatePickerProps {
  id: string;
  label: string;
  value: string | null;
  onChange: (isoDate: string | null) => void;
  allowClear?: boolean;
}

export const DualDatePicker: React.FC<DualDatePickerProps> = ({
  id,
  label,
  value,
  onChange,
  allowClear = true,
}) => {
  const { store } = useDayline();
  const [open, setOpen] = useState(false);
  const [anchorIso, setAnchorIso] = useState(value || todayIso());

  const lang = store?.preferences.language ?? 'en';
  const isRtl = lang === 'fa';
  const t = getTranslations(lang).datePicker;
  const calSys = store?.preferences.primaryCalendar ?? 'gregorian';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';
  const grid = getMonthGrid(anchorIso, calSys, firstWd, lang);
  const weekdays = getOrderedWeekdays(firstWd);
  const today = todayIso();

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <button
          id={id}
          type="button"
          onClick={() => {
            setAnchorIso(value || todayIso());
            setOpen((v) => !v);
          }}
          className="flex-1 flex items-center justify-between gap-2 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-sm text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[42px]"
        >
          <span className="truncate tabular-nums">
            {value ? formatDateLabel(value, calSys, digits, true, lang) : t.noDate}
          </span>
          <CalendarIcon className="w-4 h-4 text-[var(--dl-ink-muted)] shrink-0" />
        </button>
        {allowClear && value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded-lg border border-[var(--dl-border)] px-2.5 py-2 text-xs text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] min-h-[42px]"
          >
            {t.clear}
          </button>
        )}
      </div>

      {open && (
        <div className="absolute start-0 z-50 mt-1.5 w-72 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setAnchorIso((a) => stepMonthIso(a, calSys, -1))}
              aria-label={t.prevMonthAria}
              className="rounded-md p-1.5 hover:bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]"
            >
              {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <span className="text-xs font-semibold text-[var(--dl-ink)] tabular-nums">
              {formatDigits(grid.title, digits)}
            </span>
            <button
              type="button"
              onClick={() => setAnchorIso((a) => stepMonthIso(a, calSys, 1))}
              aria-label={t.nextMonthAria}
              className="rounded-md p-1.5 hover:bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]"
            >
              {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-[var(--dl-ink-muted)] mb-1">
            {weekdays.map((wd) => (
              <div key={wd} className="py-1 font-medium">
                {getWeekdayShortName(wd, lang)}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {grid.cells.map((cell) => {
              const selected = cell.iso === value;
              const isTodayCell = cell.iso === today;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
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

          <div className="mt-2.5 flex items-center justify-between border-t border-[var(--dl-border-soft)] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(today);
                setOpen(false);
              }}
              className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
            >
              {t.selectToday}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
