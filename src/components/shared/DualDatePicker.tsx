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
      <label htmlFor={id} className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1.5">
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
          className="flex-1 flex items-center justify-between gap-2 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#1B1722] px-3 py-2 text-sm text-[#342A3D] dark:text-[#F2EDF7] hover:border-[#6F4D8C] dark:hover:border-[#9B74BE] min-h-[42px]"
        >
          <span className="truncate tabular-nums">
            {value ? formatDateLabel(value, calSys, digits, true, lang) : t.noDate}
          </span>
          <CalendarIcon className="w-4 h-4 text-[#64596E] dark:text-[#B6ACC2] shrink-0" />
        </button>
        {allowClear && value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] px-2.5 py-2 text-xs text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] min-h-[42px]"
          >
            {t.clear}
          </button>
        )}
      </div>

      {open && (
        <div className="absolute start-0 z-50 mt-1.5 w-72 rounded-xl border border-[#DCE3EE] dark:border-[#3B334B] bg-white dark:bg-[#1B1722] p-3 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setAnchorIso((a) => stepMonthIso(a, calSys, -1))}
              aria-label={t.prevMonthAria}
              className="rounded-md p-1.5 hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] text-[#342A3D] dark:text-[#F2EDF7]"
            >
              {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <span className="text-xs font-semibold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">
              {formatDigits(grid.title, digits)}
            </span>
            <button
              type="button"
              onClick={() => setAnchorIso((a) => stepMonthIso(a, calSys, 1))}
              aria-label={t.nextMonthAria}
              className="rounded-md p-1.5 hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] text-[#342A3D] dark:text-[#F2EDF7]"
            >
              {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-[#64596E] dark:text-[#B6ACC2] mb-1">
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
                      ? 'bg-[#6F4D8C] dark:bg-[#7B549E] text-white font-semibold'
                      : isTodayCell
                        ? 'border border-[#6F4D8C] dark:border-[#B898DB] text-[#5D3E78] dark:text-[#DEC9F2] font-semibold'
                        : cell.inCurrentMonth
                          ? 'text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#E9DFF3] dark:hover:bg-[#2E233D]'
                          : 'text-[#A89EB2] dark:text-[#6B617A] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]'
                  }`}
                >
                  {formatDigits(cell.dayNumber, digits)}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#ECEFF5] dark:border-[#272133] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(today);
                setOpen(false);
              }}
              className="text-xs font-medium text-[#6F4D8C] dark:text-[#C9B0E3] hover:underline"
            >
              {t.selectToday}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-[#64596E] dark:text-[#B6ACC2] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
