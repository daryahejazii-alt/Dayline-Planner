import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  GraduationCap,
  Pill,
  Plus,
  Receipt,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import {
  addDaysIso,
  formatDateLabel,
  formatDigits,
  formatDualDate,
  getMonthGrid,
  getOrderedWeekdays,
  getRegionalHolidaysForDate,
  getWeekdayName,
  getWeekdayShortName,
  getWeekStartIso,
  stepMonthIso,
  toIsoDate,
  todayIso,
} from '../../core/calendar';
import { exportDaylineToICS } from '../../core/ics';
import {
  formatCurrencyAmount,
  projectClassesForDateRange,
  projectMedicationDosesForDate,
} from '../../core/planner';
import {
  fetchGoogleCalendarEvents,
  listGoogleCalendars,
  type GoogleCalendarSummary,
} from '../../services/googleCalendar';
import { requestGoogleCalendarScope } from '../../services/firebaseAuth';
import { getTranslations } from '../../i18n/translations';
import type { CalendarSystem } from '../../schema/dayline';
import { TaskRow } from '../shared/TaskRow';

type CalendarDomainFilter = 'all' | 'tasks' | 'deadlines' | 'classes' | 'medicine' | 'finance';
type CalendarViewMode = 'day' | 'threeDay' | 'week' | 'month' | 'year' | 'agenda';

export const CalendarView: React.FC = () => {
  const {
    store,
    createTask,
    setSelectedTaskId,
    importIcsEvents,
    importGoogleCalendarEvents,
    exportTasksToGoogleCalendar,
    logMedicationDose,
    updatePreferences,
  } = useDayline();

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [domainFilter, setDomainFilter] = useState<CalendarDomainFilter>('all');
  const [anchorIso, setAnchorIso] = useState(todayIso());
  const [calOverride, setCalOverride] = useState<CalendarSystem | null>(null);
  const [quickDateTitle, setQuickDateTitle] = useState('');

  // Google Calendar modal states
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarSummary[]>([]);
  const [selectedCalId, setSelectedCalId] = useState(store?.preferences.googleCalendarSelectedId ?? 'primary');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMsg, setGoogleMsg] = useState('');
  const [googleErr, setGoogleErr] = useState('');
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);

  const icsInputRef = useRef<HTMLInputElement | null>(null);

  const lang = store?.preferences.language ?? 'en';
  const isRtl = lang === 'fa';
  const isFa = lang === 'fa';
  const t = getTranslations(lang).calendar;
  const activeCal: CalendarSystem = calOverride ?? store?.preferences.primaryCalendar ?? 'gregorian';
  const digits = store?.preferences.digitStyle ?? 'latin';
  const firstWd = store?.preferences.firstDayOfWeek ?? 'monday';
  const holidayRegion = store?.preferences.holidayRegion ?? 'global';
  const today = todayIso();

  const monthGrid = useMemo(
    () => getMonthGrid(anchorIso, activeCal, firstWd, lang),
    [anchorIso, activeCal, firstWd, lang]
  );
  const weekStart = useMemo(() => getWeekStartIso(anchorIso, firstWd), [anchorIso, firstWd]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i)), [weekStart]);
  const threeDays = useMemo(() => [anchorIso, addDaysIso(anchorIso, 1), addDaysIso(anchorIso, 2)], [anchorIso]);
  const weekdaysOrdered = getOrderedWeekdays(firstWd);

  // Visible date range for classes / bills projection
  const visibleRange = useMemo(() => {
    if (viewMode === 'day') return { start: anchorIso, end: anchorIso };
    if (viewMode === 'threeDay') return { start: anchorIso, end: addDaysIso(anchorIso, 2) };
    if (viewMode === 'week') return { start: weekDays[0], end: weekDays[6] };
    if (viewMode === 'month') {
      return {
        start: monthGrid.cells[0]?.iso ?? monthGrid.firstDayIso,
        end: monthGrid.cells[monthGrid.cells.length - 1]?.iso ?? monthGrid.lastDayIso,
      };
    }
    return { start: anchorIso, end: addDaysIso(anchorIso, 45) };
  }, [viewMode, anchorIso, weekDays, monthGrid]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, NonNullable<typeof store>['tasks']>();
    if (!store) return map;
    for (const tk of store.tasks) {
      if (tk.deletedAt || tk.archivedAt) continue;
      const dateKey = tk.scheduledDate;
      if (dateKey) {
        const list = map.get(dateKey) ?? [];
        list.push(tk);
        map.set(dateKey, list);
      }
    }
    return map;
  }, [store]);

  const deadlinesByDate = useMemo(() => {
    const map = new Map<string, NonNullable<typeof store>['tasks']>();
    if (!store) return map;
    for (const tk of store.tasks) {
      if (tk.deletedAt || tk.archivedAt || !tk.deadline) continue;
      const list = map.get(tk.deadline) ?? [];
      list.push(tk);
      map.set(tk.deadline, list);
    }
    return map;
  }, [store]);

  const classesByDate = useMemo(() => {
    const map = new Map<string, ReturnType<typeof projectClassesForDateRange>>();
    if (!store) return map;
    const projected = projectClassesForDateRange(store.classes, store.classExceptions, visibleRange.start, visibleRange.end);
    for (const cls of projected) {
      if (cls.cancelled) continue;
      const list = map.get(cls.date) ?? [];
      list.push(cls);
      map.set(cls.date, list);
    }
    return map;
  }, [store, visibleRange.start, visibleRange.end]);

  const billsByDate = useMemo(() => {
    const map = new Map<string, NonNullable<typeof store>['moneyEntries']>();
    if (!store) return map;
    for (const m of store.moneyEntries) {
      if (m.deletedAt) continue;
      if (m.kind === 'scheduled' || m.confirmed === false) {
        const d = m.dueDate ?? m.date;
        const list = map.get(d) ?? [];
        list.push(m);
        map.set(d, list);
      }
    }
    return map;
  }, [store]);

  if (!store) return null;

  const selectedDayTasks = tasksByDate.get(anchorIso) ?? [];
  const selectedDayDeadlines = deadlinesByDate.get(anchorIso) ?? [];
  const selectedDayClasses = classesByDate.get(anchorIso) ?? [];
  const selectedDayBills = billsByDate.get(anchorIso) ?? [];
  const nowHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const selectedDayMeds = projectMedicationDosesForDate(store.medications, store.medicationLogs, anchorIso, today, nowHHMM);
  const selectedHolidays = getRegionalHolidaysForDate(anchorIso, holidayRegion, lang);
  const dualSelected = formatDualDate(anchorIso, activeCal, digits, lang);
  const reportingCurrency = store.moneySettings.reportingCurrency ?? store.moneySettings.currency;

  const handleNavigate = (dir: -1 | 1) => {
    if (viewMode === 'day') setAnchorIso((d) => addDaysIso(d, dir));
    else if (viewMode === 'threeDay') setAnchorIso((d) => addDaysIso(d, dir * 3));
    else if (viewMode === 'week') setAnchorIso((d) => addDaysIso(d, dir * 7));
    else if (viewMode === 'year') {
      const y = parseInt(anchorIso.slice(0, 4), 10) + dir;
      setAnchorIso(`${y}${anchorIso.slice(4)}`);
    } else setAnchorIso((d) => stepMonthIso(d, activeCal, dir));
  };

  const handleExportICS = () => {
    const start = addDaysIso(anchorIso, -30);
    const end = addDaysIso(anchorIso, 180);
    const ics = exportDaylineToICS({
      tasks: store.tasks,
      classes: store.classes,
      classExceptions: store.classExceptions,
      rangeStartIso: start,
      rangeEndIso: end,
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dayline-${today}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConnectGoogle = async () => {
    setGoogleBusy(true);
    setGoogleErr('');
    setGoogleMsg('');
    try {
      await requestGoogleCalendarScope();
      const cals = await listGoogleCalendars(false);
      setGoogleCalendars(cals);
      const primary = cals.find((c) => c.primary)?.id ?? cals[0]?.id ?? 'primary';
      setSelectedCalId(primary);
      updatePreferences({ googleCalendarSelectedId: primary });
      setGoogleMsg(isFa ? 'اتصال به تقویم گوگل برقرار شد.' : 'Connected to Google Calendar.');
    } catch (err) {
      setGoogleErr(err instanceof Error ? err.message : 'Google Calendar connection failed');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleImportGoogle = async () => {
    setGoogleBusy(true);
    setGoogleErr('');
    try {
      const events = await fetchGoogleCalendarEvents(selectedCalId, addDaysIso(today, -7), addDaysIso(today, 60));
      const res = importGoogleCalendarEvents(events);
      setGoogleMsg(
        isFa
          ? `${res.imported} رویداد وارد و ${res.updated} مورد به‌روزرسانی شد.`
          : `Imported ${res.imported} new and updated ${res.updated} events.`
      );
    } catch (err) {
      setGoogleErr(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setGoogleBusy(false);
    }
  };

  const tasksReadyToExport = store.tasks.filter(
    (tk) => !tk.deletedAt && !tk.archivedAt && tk.scheduledDate && tk.scheduledDate >= today && tk.status === 'pending'
  );

  const handleConfirmPushGoogle = async () => {
    setConfirmPushOpen(false);
    setGoogleBusy(true);
    setGoogleErr('');
    const res = await exportTasksToGoogleCalendar(selectedCalId, tasksReadyToExport.slice(0, 25));
    setGoogleBusy(false);
    if (res.error) setGoogleErr(res.error);
    else {
      setGoogleMsg(
        isFa ? `${res.exported} تسک به تقویم گوگل ارسال شد.` : `Exported ${res.exported} scheduled tasks to Google Calendar.`
      );
    }
  };

  const getCellIndicators = (iso: string) => {
    const items: Array<{ key: string; label: string; tone: 'task' | 'done' | 'deadline' | 'class' | 'bill' }> = [];
    if (domainFilter === 'all' || domainFilter === 'tasks') {
      for (const tk of tasksByDate.get(iso) ?? []) {
        items.push({ key: `t-${tk.id}`, label: tk.title, tone: tk.status === 'done' ? 'done' : 'task' });
      }
    }
    if (domainFilter === 'all' || domainFilter === 'deadlines') {
      for (const dl of deadlinesByDate.get(iso) ?? []) {
        items.push({ key: `d-${dl.id}`, label: `⚑ ${dl.title}`, tone: 'deadline' });
      }
    }
    if (domainFilter === 'all' || domainFilter === 'classes') {
      for (const cls of classesByDate.get(iso) ?? []) {
        items.push({ key: `c-${cls.occurrenceId}`, label: cls.title, tone: 'class' });
      }
    }
    if (domainFilter === 'all' || domainFilter === 'finance') {
      for (const bl of billsByDate.get(iso) ?? []) {
        items.push({ key: `b-${bl.id}`, label: bl.title, tone: 'bill' });
      }
    }
    return items;
  };

  const yearNumber = parseInt(anchorIso.slice(0, 4), 10) || 2026;
  const agendaDays = Array.from({ length: 21 }, (_, idx) => addDaysIso(anchorIso, idx));

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavigate(-1)}
              aria-label={t.prevAria}
              className="rounded-xl border border-[var(--dl-border)] text-[var(--dl-ink)] p-2 hover:bg-[var(--dl-surface-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setAnchorIso(today)}
              className="rounded-xl border border-[var(--dl-border)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)] min-h-[40px]"
            >
              {t.todayBtn}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate(1)}
              aria-label={t.nextAria}
              className="rounded-xl border border-[var(--dl-border)] text-[var(--dl-ink)] p-2 hover:bg-[var(--dl-surface-muted)] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>

            <h1 className="ms-2 text-base sm:text-lg font-bold text-[var(--dl-ink)] tabular-nums">
              {viewMode === 'month'
                ? formatDigits(monthGrid.title, digits)
                : viewMode === 'year'
                  ? formatDigits(yearNumber, digits)
                  : `${dualSelected.weekdayName} · ${dualSelected.primary}`}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Calendar System Toggle */}
            <div className="flex items-center rounded-xl bg-[var(--dl-surface-muted)] p-1" role="group" aria-label={t.calSystemAria}>
              <button
                type="button"
                onClick={() => setCalOverride('solar_hijri')}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  activeCal === 'solar_hijri' ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                }`}
              >
                {t.solarHijri}
              </button>
              <button
                type="button"
                onClick={() => setCalOverride('gregorian')}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  activeCal === 'gregorian' ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                }`}
              >
                {t.gregorian}
              </button>
            </div>

            {/* 6 View Modes */}
            <div className="flex flex-wrap items-center rounded-xl bg-[var(--dl-surface-muted)] p-1" role="group" aria-label={t.viewModeAria}>
              {(
                [
                  { id: 'day', label: t.day },
                  { id: 'threeDay', label: t.threeDay },
                  { id: 'week', label: t.week },
                  { id: 'month', label: t.month },
                  { id: 'year', label: t.year },
                  { id: 'agenda', label: t.agenda },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                    viewMode === m.id ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs' : 'text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Second Row: Domain Filter Pills + ICS / Google Calendar Sync */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--dl-border-soft)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: t.filterAll },
                { id: 'tasks', label: t.filterTasks },
                { id: 'deadlines', label: t.filterDeadlines },
                { id: 'classes', label: t.filterClasses },
                { id: 'medicine', label: t.filterMeds },
                { id: 'finance', label: t.filterFinance },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDomainFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  domainFilter === f.id
                    ? 'bg-[var(--dl-primary)] text-white'
                    : 'border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={icsInputRef}
              type="file"
              accept=".ics,text/calendar"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                file.text().then((txt) => importIcsEvents(txt));
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => icsInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)] whitespace-nowrap min-h-[36px]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t.importIcs}</span>
            </button>
            <button
              type="button"
              onClick={handleExportICS}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)] whitespace-nowrap min-h-[36px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.exportIcs}</span>
            </button>
            <button
              type="button"
              onClick={() => setGoogleModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90 whitespace-nowrap min-h-[36px]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t.googleSyncBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[var(--dl-ink-muted)] pb-2 border-b border-[var(--dl-border-soft)]">
              {weekdaysOrdered.map((wd) => (
                <div key={wd} className="py-1">
                  {getWeekdayShortName(wd, lang)}
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {monthGrid.cells.map((cell) => {
                const items = getCellIndicators(cell.iso);
                const holidays = getRegionalHolidaysForDate(cell.iso, holidayRegion, lang);
                const isSelected = cell.iso === anchorIso;
                const isTodayCell = cell.iso === today;
                const altCal: CalendarSystem = activeCal === 'solar_hijri' ? 'gregorian' : 'solar_hijri';
                const altShort = formatDateLabel(cell.iso, altCal, digits, false, lang).split(' ').slice(0, 2).join(' ');

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setAnchorIso(cell.iso)}
                    className={`min-h-[72px] sm:min-h-[86px] flex flex-col justify-between rounded-xl border p-2 text-start transition-colors ${
                      isSelected
                        ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]'
                        : isTodayCell
                          ? 'border-[var(--dl-secondary)] bg-[var(--dl-surface)]'
                          : cell.inCurrentMonth
                            ? 'border-[var(--dl-border-soft)] bg-[var(--dl-surface)] hover:border-[var(--dl-border)]'
                            : 'border-transparent bg-[var(--dl-surface-subtle)] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          isTodayCell ? 'text-[var(--dl-primary-text)] underline' : 'text-[var(--dl-ink)]'
                        }`}
                      >
                        {formatDigits(cell.dayNumber, digits)}
                      </span>
                      {store.preferences.showDualDates && (
                        <span className="text-[10px] text-[var(--dl-ink-subtle)] tabular-nums truncate">{altShort}</span>
                      )}
                    </div>

                    {holidays.length > 0 && (
                      <div className="truncate text-[9px] font-semibold text-[var(--dl-warning)] mt-0.5">
                        {holidays[0].label}
                      </div>
                    )}

                    {items.length > 0 && (
                      <div className="mt-1 space-y-0.5 w-full">
                        {items.slice(0, 2).map((it) => (
                          <div
                            key={it.key}
                            className={`truncate rounded px-1 py-0.5 text-[10px] ${
                              it.tone === 'done'
                                ? 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink-subtle)] line-through'
                                : it.tone === 'class'
                                  ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                                  : it.tone === 'deadline'
                                    ? 'bg-[#FDF5F2] dark:bg-[#33201C] text-[var(--dl-danger)]'
                                    : it.tone === 'bill'
                                      ? 'bg-[#FFF8EB] dark:bg-[#2F2617] text-[var(--dl-warning)]'
                                      : 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]'
                            }`}
                          >
                            {it.label}
                          </div>
                        ))}
                        {items.length > 2 && (
                          <div className="text-[10px] text-[var(--dl-ink-muted)] tabular-nums">
                            {t.moreCount(formatDigits(items.length - 2, digits))}
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Drawer Panel */}
          <div className="lg:col-span-4 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3.5">
            <div>
              <p className="text-xs text-[var(--dl-ink-muted)]">
                {dualSelected.weekdayName} · {dualSelected.secondary}
              </p>
              <h2 className="text-base font-bold text-[var(--dl-ink)] tabular-nums">{dualSelected.primary}</h2>
              {selectedHolidays.map((h) => (
                <div key={h.id} className="mt-1 text-xs font-medium text-[var(--dl-warning)]">
                  ★ {h.label}
                </div>
              ))}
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
                className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[38px]"
              />
              <button
                type="submit"
                aria-label={t.addForDateAria}
                className="rounded-xl bg-[var(--dl-primary)] p-2 text-white hover:bg-[var(--dl-primary-hover)] min-h-[38px] min-w-[38px] flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {/* Classes for selected day */}
            {(domainFilter === 'all' || domainFilter === 'classes') && selectedDayClasses.length > 0 && (
              <div className="space-y-1.5">
                {selectedDayClasses.map((cls) => (
                  <div
                    key={cls.occurrenceId}
                    className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-primary-soft)] px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GraduationCap className="w-3.5 h-3.5 text-[var(--dl-primary-soft-ink)] shrink-0" />
                      <span className="font-semibold text-[var(--dl-primary-soft-ink)] truncate">{cls.title}</span>
                    </div>
                    <span className="text-[11px] text-[var(--dl-primary-soft-ink)] tabular-nums shrink-0">
                      {formatDigits(cls.startTime, digits)}–{formatDigits(cls.endTime, digits)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Medications for selected day */}
            {(domainFilter === 'all' || domainFilter === 'medicine') && selectedDayMeds.length > 0 && (
              <div className="space-y-1.5">
                {selectedDayMeds.map((dose) => (
                  <div
                    key={dose.doseKey}
                    className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Pill className="w-3.5 h-3.5 text-[var(--dl-success)] shrink-0" />
                      <span className="font-medium text-[var(--dl-ink)] truncate">
                        {dose.medication.name} ({formatDigits(dose.scheduledTime, digits)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        logMedicationDose(dose.medication.id, dose.date, dose.scheduledTime, dose.state === 'taken' ? 'not_taken' : 'taken')
                      }
                      className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                        dose.state === 'taken' ? 'bg-[var(--dl-success)] text-white' : 'border border-[var(--dl-border)] text-[var(--dl-ink)]'
                      }`}
                    >
                      {dose.state === 'taken' ? '✓' : isFa ? 'مصرف' : 'Take'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Due Bills */}
            {(domainFilter === 'all' || domainFilter === 'finance') && selectedDayBills.length > 0 && (
              <div className="space-y-1.5">
                {selectedDayBills.map((bill) => (
                  <div
                    key={bill.id}
                    className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Receipt className="w-3.5 h-3.5 text-[var(--dl-warning)] shrink-0" />
                      <span className="font-medium text-[var(--dl-ink)] truncate">{bill.title}</span>
                    </div>
                    <span className="font-semibold text-[var(--dl-warning)] tabular-nums shrink-0">
                      {formatCurrencyAmount(bill.amount, bill.currency ?? reportingCurrency, digits, lang)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Deadlines */}
            {(domainFilter === 'all' || domainFilter === 'deadlines') && selectedDayDeadlines.length > 0 && (
              <div className="space-y-1.5">
                {selectedDayDeadlines.map((dl) => (
                  <button
                    key={`dl-${dl.id}`}
                    type="button"
                    onClick={() => setSelectedTaskId(dl.id)}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 flex items-center justify-between text-xs text-start"
                  >
                    <span className="font-medium text-[var(--dl-danger)] truncate">⚑ {dl.title}</span>
                    <span className="text-[10px] text-[var(--dl-ink-muted)]">{t.filterDeadlines}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Tasks */}
            {(domainFilter === 'all' || domainFilter === 'tasks') && (
              <div className="space-y-2">
                {selectedDayTasks.length === 0 &&
                selectedDayClasses.length === 0 &&
                selectedDayMeds.length === 0 &&
                selectedDayBills.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{t.noTasksForDay}</p>
                ) : (
                  selectedDayTasks.map((task) => <TaskRow key={task.id} task={task} compact />)
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3-DAY & WEEK GRID VIEWS */}
      {(viewMode === 'threeDay' || viewMode === 'week') && (
        <div
          className={`grid grid-cols-1 gap-3 ${
            viewMode === 'threeDay' ? 'md:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-7'
          }`}
        >
          {(viewMode === 'threeDay' ? threeDays : weekDays).map((iso) => {
            const list = tasksByDate.get(iso) ?? [];
            const clsList = classesByDate.get(iso) ?? [];
            const dInfo = formatDualDate(iso, activeCal, digits, lang);
            const isTodayCell = iso === today;
            return (
              <div
                key={iso}
                className={`rounded-2xl border p-3.5 flex flex-col gap-2 min-h-[240px] ${
                  isTodayCell
                    ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/45'
                    : 'border-[var(--dl-border)] bg-[var(--dl-surface)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAnchorIso(iso);
                    setViewMode('day');
                  }}
                  className="text-start border-b border-[var(--dl-border-soft)] pb-2"
                >
                  <div className="text-xs font-bold text-[var(--dl-ink)]">
                    {getWeekdayName(new Date(`${iso}T12:00:00Z`).getUTCDay(), lang)}
                  </div>
                  <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">{dInfo.primary}</div>
                </button>
                <div className="space-y-1.5 flex-1">
                  {(domainFilter === 'all' || domainFilter === 'classes') &&
                    clsList.map((cls) => (
                      <div
                        key={cls.occurrenceId}
                        className="rounded-lg bg-[var(--dl-primary-soft)] px-2 py-1.5 text-xs text-[var(--dl-primary-soft-ink)]"
                      >
                        <div className="font-semibold truncate">{cls.title}</div>
                        <div className="text-[10px] tabular-nums">
                          {formatDigits(cls.startTime, digits)}–{formatDigits(cls.endTime, digits)}
                        </div>
                      </div>
                    ))}
                  {(domainFilter === 'all' || domainFilter === 'tasks') &&
                    list.map((tk) => (
                      <button
                        key={tk.id}
                        type="button"
                        onClick={() => setSelectedTaskId(tk.id)}
                        className={`w-full text-start rounded-lg border px-2 py-1.5 text-xs ${
                          tk.status === 'done'
                            ? 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] line-through text-[var(--dl-ink-subtle)]'
                            : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] hover:border-[var(--dl-primary)]'
                        }`}
                      >
                        <div className="font-medium truncate">{tk.title}</div>
                        {tk.startTime && (
                          <div className="text-[10px] text-[var(--dl-primary-text)] tabular-nums">
                            {formatDigits(tk.startTime, digits)}
                          </div>
                        )}
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DAY VIEW */}
      {viewMode === 'day' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
            <div>
              <h2 className="text-base font-bold text-[var(--dl-ink)] tabular-nums">
                {dualSelected.weekdayName} · {dualSelected.primary}
              </h2>
              <p className="text-xs text-[var(--dl-ink-muted)] tabular-nums">{dualSelected.secondary}</p>
            </div>
            <span className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
              {t.tasksCount(formatDigits(selectedDayTasks.length, digits))}
            </span>
          </div>

          {selectedDayClasses.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selectedDayClasses.map((cls) => (
                <div key={cls.occurrenceId} className="rounded-xl bg-[var(--dl-primary-soft)] p-3 text-xs text-[var(--dl-primary-soft-ink)] flex items-center justify-between">
                  <span className="font-bold">{cls.title}</span>
                  <span className="tabular-nums">{formatDigits(cls.startTime, digits)}–{formatDigits(cls.endTime, digits)}</span>
                </div>
              ))}
            </div>
          )}

          {selectedDayTasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--dl-ink-muted)]">{t.noTasksInDayView}</p>
          ) : (
            <div className="space-y-2.5">
              {selectedDayTasks.map((tk) => (
                <TaskRow key={tk.id} task={tk} showOrderControls />
              ))}
            </div>
          )}
        </div>
      )}

      {/* YEAR OVERVIEW (12-MONTH MINI GRID) */}
      {viewMode === 'year' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 12 }, (_, mIdx) => {
            const monthAnchor = toIsoDate(yearNumber, mIdx + 1, 1);
            const mg = getMonthGrid(monthAnchor, 'gregorian', firstWd, lang);
            return (
              <div key={mIdx} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setAnchorIso(monthAnchor);
                    setCalOverride('gregorian');
                    setViewMode('month');
                  }}
                  className="text-xs font-bold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)]"
                >
                  {formatDigits(mg.title, digits)}
                </button>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {mg.cells.map((c) => {
                    const count = (tasksByDate.get(c.iso) ?? []).length;
                    return (
                      <button
                        key={c.iso}
                        type="button"
                        onClick={() => {
                          setAnchorIso(c.iso);
                          setViewMode('month');
                        }}
                        className={`rounded py-1 text-[10px] tabular-nums ${
                          !c.inCurrentMonth
                            ? 'opacity-25 text-[var(--dl-ink-subtle)]'
                            : c.iso === today
                              ? 'bg-[var(--dl-primary)] text-white font-bold'
                              : count > 0
                                ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] font-semibold'
                                : 'text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]'
                        }`}
                      >
                        {formatDigits(c.dayNumber, digits)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* AGENDA LIST VIEW */}
      {viewMode === 'agenda' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[var(--dl-primary)]" />
            <span>{t.agenda}</span>
          </h2>
          <div className="divide-y divide-[var(--dl-border-soft)]">
            {agendaDays.map((iso) => {
              const items = getCellIndicators(iso);
              if (items.length === 0) return null;
              const dual = formatDualDate(iso, activeCal, digits, lang);
              return (
                <div key={iso} className="py-3 grid grid-cols-1 md:grid-cols-12 gap-2 items-start">
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorIso(iso);
                      setViewMode('day');
                    }}
                    className="md:col-span-3 text-start"
                  >
                    <div className="text-xs font-bold text-[var(--dl-ink)]">{dual.weekdayName}</div>
                    <div className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums">{dual.primary}</div>
                  </button>
                  <div className="md:col-span-9 space-y-1.5">
                    {(tasksByDate.get(iso) ?? []).map((tk) => (
                      <TaskRow key={tk.id} task={tk} compact />
                    ))}
                    {(classesByDate.get(iso) ?? []).map((cls) => (
                      <div key={cls.occurrenceId} className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-2 text-xs text-[var(--dl-primary-soft-ink)] flex justify-between">
                        <span className="font-semibold">{cls.title}</span>
                        <span className="tabular-nums">{formatDigits(cls.startTime, digits)}–{formatDigits(cls.endTime, digits)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* GOOGLE CALENDAR TWO-WAY SYNC MODAL */}
      {googleModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.googleModalTitle}
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
              <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.googleModalTitle}</h2>
              <button
                type="button"
                onClick={() => setGoogleModalOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={googleBusy}
                onClick={() => void handleConnectGoogle()}
                className="w-full rounded-xl bg-[var(--dl-primary)] text-white py-2.5 text-xs font-semibold hover:bg-[var(--dl-primary-hover)] disabled:opacity-60"
              >
                {t.googleConnectBtn}
              </button>

              {googleCalendars.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'تقویم انتخاب‌شده' : 'Target Google Calendar'}
                  </label>
                  <select
                    value={selectedCalId}
                    onChange={(e) => {
                      setSelectedCalId(e.target.value);
                      updatePreferences({ googleCalendarSelectedId: e.target.value });
                    }}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs"
                  >
                    {googleCalendars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.summary} {c.primary ? '(Primary)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={() => void handleImportGoogle()}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] disabled:opacity-50"
                >
                  {t.googleImportBtn}
                </button>
                <button
                  type="button"
                  disabled={googleBusy || tasksReadyToExport.length === 0}
                  onClick={() => setConfirmPushOpen(true)}
                  className="rounded-xl bg-[var(--dl-primary-soft)] px-3 py-2.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90 disabled:opacity-50"
                >
                  {t.googleExportBtn}
                </button>
              </div>

              {confirmPushOpen && (
                <div className="rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] p-3.5 space-y-2.5 text-xs">
                  <p className="font-semibold text-[var(--dl-primary-soft-ink)]">{t.googleConfirmExportDesc}</p>
                  <p className="text-[var(--dl-ink)] tabular-nums">
                    {formatDigits(Math.min(25, tasksReadyToExport.length), digits)} {t.filterTasks} → {selectedCalId}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConfirmPushGoogle()}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary)] text-white px-3 py-1.5 font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.confirmWriteBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmPushOpen(false)}
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-[var(--dl-ink-muted)]"
                    >
                      {isFa ? 'انصراف' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}

              {googleMsg && <p className="text-xs font-medium text-[var(--dl-success)]">{googleMsg}</p>}
              {googleErr && <p className="text-xs font-medium text-[var(--dl-danger)]">{googleErr}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
