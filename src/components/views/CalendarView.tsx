import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import {
  addDaysIso,
  formatDateLabel,
  formatDigits,
  formatDualDate,
  getMonthGrid,
  getOrderedWeekdays,
  getWeekdayName,
  getWeekdayShortName,
  getWeekStartIso,
  stepMonthIso,
  todayIso,
} from '../../core/calendar';
import { getTranslations } from '../../i18n/translations';
import type { CalendarSystem } from '../../schema/dayline';
import { TaskRow } from '../shared/TaskRow';

export const CalendarView: React.FC = () => {
  const { store, createTask, setSelectedTaskId } = useDayline();
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('month');
  const [anchorIso, setAnchorIso] = useState(todayIso());
  const [calOverride, setCalOverride] = useState<CalendarSystem | null>(null);
  const [quickDateTitle, setQuickDateTitle] = useState('');

  const lang = store?.preferences.language ?? 'en';
  const isRtl = lang === 'fa';
  const t = getTranslations(lang).calendar;
  const activeCal: CalendarSystem = calOverride ?? store?.preferences.primaryCalendar ?? 'gregorian';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';
  const today = todayIso();

  const monthGrid = useMemo(
    () => getMonthGrid(anchorIso, activeCal, firstWd, lang),
    [anchorIso, activeCal, firstWd, lang]
  );
  const weekStart = useMemo(() => getWeekStartIso(anchorIso, firstWd), [anchorIso, firstWd]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i)), [weekStart]);
  const weekdaysOrdered = getOrderedWeekdays(firstWd);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, NonNullable<typeof store>['tasks']>();
    if (!store) return map;
    for (const tk of store.tasks) {
      if (tk.deletedAt || tk.archivedAt || !tk.scheduledDate) continue;
      const list = map.get(tk.scheduledDate) ?? [];
      list.push(tk);
      map.set(tk.scheduledDate, list);
    }
    return map;
  }, [store]);

  if (!store) return null;

  const selectedDayTasks = tasksByDate.get(anchorIso) ?? [];
  const dualSelected = formatDualDate(anchorIso, activeCal, digits, lang);

  const handleNavigate = (dir: -1 | 1) => {
    if (viewMode === 'day') setAnchorIso((d) => addDaysIso(d, dir));
    else if (viewMode === 'week') setAnchorIso((d) => addDaysIso(d, dir * 7));
    else setAnchorIso((d) => stepMonthIso(d, activeCal, dir));
  };

  const handleExportICS = () => {
    const scheduled = store.tasks.filter((tk) => !tk.deletedAt && !tk.archivedAt && tk.scheduledDate);
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Dayline//Calendar Export//EN',
    ];
    for (const tk of scheduled) {
      const ymd = (tk.scheduledDate ?? today).replace(/-/g, '');
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${tk.id}@dayline.app`);
      lines.push(`DTSTART;VALUE=DATE:${ymd}`);
      lines.push(`SUMMARY:${tk.title.replace(/\n/g, ' ')}`);
      lines.push(`STATUS:${tk.status === 'done' ? 'COMPLETED' : 'CONFIRMED'}`);
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dayline-${today}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Calendar Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleNavigate(-1)}
            aria-label={t.prevAria}
            className="rounded-lg border border-[#E4EAF2] dark:border-[#3B334B] text-[#342A3D] dark:text-[#F2EDF7] p-2 hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setAnchorIso(today)}
            className="rounded-lg border border-[#E4EAF2] dark:border-[#3B334B] px-3 py-2 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] min-h-[40px]"
          >
            {t.todayBtn}
          </button>
          <button
            type="button"
            onClick={() => handleNavigate(1)}
            aria-label={t.nextAria}
            className="rounded-lg border border-[#E4EAF2] dark:border-[#3B334B] text-[#342A3D] dark:text-[#F2EDF7] p-2 hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>

          <h1 className="ms-2 text-base sm:text-lg font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">
            {viewMode === 'month'
              ? formatDigits(monthGrid.title, digits)
              : `${dualSelected.weekdayName} · ${dualSelected.primary}`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Calendar System Toggle */}
          <div className="flex items-center rounded-lg bg-[#F2F5FA] dark:bg-[#241F2E] p-1" role="group" aria-label={t.calSystemAria}>
            <button
              type="button"
              onClick={() => setCalOverride('solar_hijri')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                activeCal === 'solar_hijri' ? 'bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] shadow-sm' : 'text-[#64596E] dark:text-[#B6ACC2]'
              }`}
            >
              {t.solarHijri}
            </button>
            <button
              type="button"
              onClick={() => setCalOverride('gregorian')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                activeCal === 'gregorian' ? 'bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] shadow-sm' : 'text-[#64596E] dark:text-[#B6ACC2]'
              }`}
            >
              {t.gregorian}
            </button>
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center rounded-lg bg-[#F2F5FA] dark:bg-[#241F2E] p-1" role="group" aria-label={t.viewModeAria}>
            {(['day', 'week', 'month'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  viewMode === m ? 'bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] shadow-sm' : 'text-[#64596E] dark:text-[#B6ACC2]'
                }`}
              >
                {m === 'day' ? t.day : m === 'week' ? t.week : t.month}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportICS}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4EAF2] dark:border-[#3B334B] px-3 py-2 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] whitespace-nowrap min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.exportIcs}</span>
          </button>
        </div>
      </div>

      {/* Month View */}
      {viewMode === 'month' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4">
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] pb-2 border-b border-[#ECEFF5] dark:border-[#272133]">
              {weekdaysOrdered.map((wd) => (
                <div key={wd} className="py-1">
                  {getWeekdayShortName(wd, lang)}
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {monthGrid.cells.map((cell) => {
                const dayTasks = tasksByDate.get(cell.iso) ?? [];
                const isSelected = cell.iso === anchorIso;
                const isTodayCell = cell.iso === today;
                const altCal: CalendarSystem = activeCal === 'solar_hijri' ? 'gregorian' : 'solar_hijri';
                const altShort = formatDateLabel(cell.iso, altCal, digits, false, lang).split(' ').slice(0, 2).join(' ');

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setAnchorIso(cell.iso)}
                    className={`min-h-[68px] sm:min-h-[82px] flex flex-col justify-between rounded-xl border p-2 text-start transition-colors ${
                      isSelected
                        ? 'border-[#6F4D8C] dark:border-[#B898DB] bg-[#F7F3FB] dark:bg-[#271F34]'
                        : isTodayCell
                          ? 'border-[#B9A4CE] dark:border-[#7B549E] bg-white dark:bg-[#1B1722]'
                          : cell.inCurrentMonth
                            ? 'border-[#ECEFF5] dark:border-[#2C2538] bg-white dark:bg-[#1B1722] hover:border-[#D0C5DC] dark:hover:border-[#53426B]'
                            : 'border-transparent bg-[#FAFBFD] dark:bg-[#15121B] text-[#A89EB2] dark:text-[#6B617A]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          isTodayCell ? 'text-[#5D3E78] dark:text-[#DEC9F2]' : cell.inCurrentMonth ? 'text-[#342A3D] dark:text-[#F2EDF7]' : 'text-[#A89EB2] dark:text-[#6B617A]'
                        }`}
                      >
                        {formatDigits(cell.dayNumber, digits)}
                      </span>
                      {store.preferences.showDualDates && (
                        <span className="text-[10px] text-[#9B90A6] dark:text-[#8E839D] tabular-nums truncate">{altShort}</span>
                      )}
                    </div>

                    {dayTasks.length > 0 && (
                      <div className="mt-1 space-y-0.5 w-full">
                        {dayTasks.slice(0, 2).map((tk) => (
                          <div
                            key={tk.id}
                            className={`truncate rounded px-1 py-0.5 text-[10px] ${
                              tk.status === 'done'
                                ? 'bg-[#E2EBE0] dark:bg-[#1B2C24] text-[#224A34] dark:text-[#8CD1AC] line-through'
                                : 'bg-[#E8EEF8] dark:bg-[#1E293B] text-[#2A3F66] dark:text-[#A9C2EB]'
                            }`}
                          >
                            {tk.title}
                          </div>
                        ))}
                        {dayTasks.length > 2 && (
                          <div className="text-[10px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                            {t.moreCount(formatDigits(dayTasks.length - 2, digits))}
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Panel */}
          <div className="lg:col-span-4 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 space-y-3">
            <div>
              <p className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{dualSelected.weekdayName} · {dualSelected.secondary}</p>
              <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">{dualSelected.primary}</h2>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickDateTitle.trim()) return;
                createTask({ title: quickDateTitle.trim(), scheduledDate: anchorIso });
                setQuickDateTitle('');
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={quickDateTitle}
                onChange={(e) => setQuickDateTitle(e.target.value)}
                placeholder={t.addForDatePlaceholder}
                className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                aria-label={t.addForDateAria}
                className="rounded-lg bg-[var(--dl-primary)] p-2 text-white hover:bg-[var(--dl-primary-hover)]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="space-y-2">
              {selectedDayTasks.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.noTasksForDay}</p>
              ) : (
                selectedDayTasks.map((task) => <TaskRow key={task.id} task={task} compact />)
              )}
            </div>
          </div>
        </div>
      )}

      {/* Week View */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDays.map((iso) => {
            const list = tasksByDate.get(iso) ?? [];
            const dInfo = formatDualDate(iso, activeCal, digits, lang);
            const isTodayCell = iso === today;
            return (
              <div
                key={iso}
                className={`rounded-2xl border p-3 flex flex-col gap-2 min-h-[220px] ${
                  isTodayCell
                    ? 'border-[#6F4D8C] dark:border-[#9B74BE] bg-[#FBF9FE] dark:bg-[#1E1928]'
                    : 'border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAnchorIso(iso);
                    setViewMode('day');
                  }}
                  className="text-start border-b border-[#ECEFF5] dark:border-[#272133] pb-2"
                >
                  <div className="text-xs font-bold text-[#342A3D] dark:text-[#F2EDF7]">
                    {getWeekdayName(new Date(`${iso}T12:00:00Z`).getUTCDay(), lang)}
                  </div>
                  <div className="text-[11px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums">{dInfo.primary}</div>
                </button>
                <div className="space-y-1.5 flex-1">
                  {list.map((tk) => (
                    <button
                      key={tk.id}
                      type="button"
                      onClick={() => setSelectedTaskId(tk.id)}
                      className={`w-full text-start rounded-lg border px-2 py-1.5 text-xs ${
                        tk.status === 'done'
                          ? 'border-[#E4EAF2] dark:border-[#2C2538] bg-[#FAFBFD] dark:bg-[#16131C] line-through text-[#7B7085] dark:text-[#8E839D]'
                          : 'border-[#DCE5F4] dark:border-[#303B52] bg-[#F4F7FC] dark:bg-[#192131] text-[#342A3D] dark:text-[#E7EEFA] hover:border-[#6F4D8C] dark:hover:border-[#9B74BE]'
                      }`}
                    >
                      <div className="font-medium truncate">{tk.title}</div>
                      {tk.startTime && (
                        <div className="text-[10px] text-[#4A6FA5] dark:text-[#9BB8E8] font-mono-num">{formatDigits(tk.startTime, digits)}</div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Day Time-Blocking View */}
      {viewMode === 'day' && (
        <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#ECEFF5] dark:border-[#272133] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums">
                {dualSelected.weekdayName} · {dualSelected.primary}
              </h2>
              <p className="text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">{dualSelected.secondary}</p>
            </div>
            <span className="text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
              {t.tasksCount(formatDigits(selectedDayTasks.length, digits))}
            </span>
          </div>
          {selectedDayTasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.noTasksInDayView}</p>
          ) : (
            <div className="space-y-2.5">
              {selectedDayTasks.map((tk) => (
                <TaskRow key={tk.id} task={tk} showOrderControls />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
