import type {
  AppLanguage,
  CalendarSystem,
  RecurrenceEndCondition,
  RecurrenceException,
  RecurrenceSeries,
  RecurrenceType,
  Task,
} from '../schema/dayline';
import {
  addDaysIso,
  diffDaysIso,
  formatDateLabel,
  formatDigits,
  getGregorianMonthLength,
  getSolarHijriMonthLength,
  getWeekday,
  isoToSolarHijri,
  parseIsoDate,
  solarHijriToIso,
  toIsoDate,
  WEEKDAYS_FA,
  WEEKDAYS_SHORT_EN,
} from './calendar';

export interface RecurrenceDraftConfig {
  type: RecurrenceType;
  interval: number;
  daysOfWeek: number[];
  dayOfMonth?: number | null;
  endCondition: RecurrenceEndCondition;
  endDate?: string | null;
  afterWeeks?: number | null;
  afterCount?: number | null;
  calendarSystem?: CalendarSystem;
}

export function validateRecurrenceConfig(
  config: RecurrenceDraftConfig,
  startDate: string,
  lang: AppLanguage = 'en'
): { valid: boolean; error?: string } {
  const isFa = lang === 'fa';
  if (!Number.isFinite(config.interval) || config.interval < 1) {
    return {
      valid: false,
      error: isFa ? 'فاصله تکرار باید حداقل ۱ باشد.' : 'Repeat interval must be at least 1.',
    };
  }
  if (config.endCondition === 'until_date') {
    if (!config.endDate || !/^\d{4}-\d{2}-\d{2}$/.test(config.endDate)) {
      return {
        valid: false,
        error: isFa ? 'تاریخ پایان معتبر انتخاب کنید.' : 'Please select a valid end date.',
      };
    }
    if (startDate && config.endDate < startDate) {
      return {
        valid: false,
        error: isFa ? 'تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.' : 'End date cannot be earlier than the start date.',
      };
    }
  }
  if (config.endCondition === 'after_weeks' && (!config.afterWeeks || config.afterWeeks < 1)) {
    return {
      valid: false,
      error: isFa ? 'تعداد هفته‌ها باید حداقل ۱ باشد.' : 'Number of weeks must be at least 1.',
    };
  }
  if (config.endCondition === 'after_count' && (!config.afterCount || config.afterCount < 1)) {
    return {
      valid: false,
      error: isFa ? 'تعداد تکرار باید حداقل ۱ باشد.' : 'Occurrence count must be at least 1.',
    };
  }
  return { valid: true };
}

export function formatRecurrenceSummary(
  config: RecurrenceDraftConfig,
  lang: AppLanguage = 'en',
  digitStyle: 'persian' | 'latin' = 'latin',
  _firstDayOfWeek: 'saturday' | 'monday' = 'monday'
): string {
  const isFa = lang === 'fa';
  const interval = Math.max(1, config.interval || 1);
  let base = '';

  if (config.type === 'daily') {
    base =
      interval === 1
        ? isFa
          ? 'هر روز'
          : 'Every day'
        : isFa
          ? `هر ${formatDigits(interval, digitStyle)} روز`
          : `Every ${formatDigits(interval, digitStyle)} days`;
  } else if (config.type === 'weekdays') {
    base = isFa ? 'روزهای کاری هفته' : 'Weekdays (Mon–Fri)';
  } else if (config.type === 'weekly') {
    const days = Array.from(new Set(config.daysOfWeek));
    if (days.length > 0) {
      const dayLabels = days.map((d) => (isFa ? WEEKDAYS_FA[d] : WEEKDAYS_SHORT_EN[d]));
      if (interval === 1) {
        base = isFa ? `هر ${dayLabels.join('، ')}` : `Every ${dayLabels.join(', ')}`;
      } else {
        base = isFa
          ? `هر ${formatDigits(interval, digitStyle)} هفته (${dayLabels.join('، ')})`
          : `Every ${formatDigits(interval, digitStyle)} weeks (${dayLabels.join(', ')})`;
      }
    } else {
      base =
        interval === 1
          ? isFa
            ? 'هر هفته'
            : 'Every week'
          : isFa
            ? `هر ${formatDigits(interval, digitStyle)} هفته`
            : `Every ${formatDigits(interval, digitStyle)} weeks`;
    }
  } else if (config.type === 'monthly') {
    base =
      interval === 1
        ? isFa
          ? 'هر ماه'
          : 'Every month'
        : isFa
          ? `هر ${formatDigits(interval, digitStyle)} ماه`
          : `Every ${formatDigits(interval, digitStyle)} months`;
  } else {
    base =
      interval === 1
        ? isFa
          ? 'هر سال'
          : 'Every year'
        : isFa
          ? `هر ${formatDigits(interval, digitStyle)} سال`
          : `Every ${formatDigits(interval, digitStyle)} years`;
  }

  let endPart = '';
  if (config.endCondition === 'after_weeks' && config.afterWeeks) {
    endPart = isFa
      ? `برای ${formatDigits(config.afterWeeks, digitStyle)} هفته`
      : `for ${formatDigits(config.afterWeeks, digitStyle)} weeks`;
  } else if (config.endCondition === 'after_count' && config.afterCount) {
    endPart = isFa
      ? `${formatDigits(config.afterCount, digitStyle)} بار`
      : `${formatDigits(config.afterCount, digitStyle)} times`;
  } else if (config.endCondition === 'until_date' && config.endDate) {
    const cal = config.calendarSystem ?? (isFa ? 'solar_hijri' : 'gregorian');
    const formattedDate = formatDateLabel(config.endDate, cal, digitStyle, true, lang);
    endPart = isFa ? `تا ${formattedDate}` : `until ${formattedDate}`;
  }

  return endPart ? `${base} · ${endPart}` : base;
}

export interface GeneratedOccurrence {
  deterministicId: string;
  seriesId: string;
  occurrenceDate: string; // Original scheduled occurrence date
  effectiveDate: string; // After 'moved' exception if any
  title: string;
  startTime: string | null;
  endTime: string | null;
}

export function deterministicOccurrenceId(seriesId: string, occurrenceDate: string): string {
  return `${seriesId}::${occurrenceDate}`;
}

export function generateOccurrencesForSeries(
  series: RecurrenceSeries,
  exceptions: RecurrenceException[],
  windowStartIso: string,
  windowEndIso: string
): GeneratedOccurrence[] {
  if (series.deletedAt) return [];
  if (windowEndIso < series.startDate) return [];

  const exceptionMap = new Map<string, RecurrenceException>();
  for (const ex of exceptions) {
    if (ex.seriesId === series.id && !ex.deletedAt) {
      exceptionMap.set(ex.occurrenceDate, ex);
    }
  }

  let effectiveEndIso = windowEndIso;
  if (series.endCondition === 'until_date' && series.endDate) {
    if (series.endDate < effectiveEndIso) {
      effectiveEndIso = series.endDate;
    }
  } else if (series.endCondition === 'after_weeks' && series.afterWeeks) {
    const clampedWeeks = Math.max(1, Math.min(520, series.afterWeeks));
    const maxWeekEnd = addDaysIso(series.startDate, clampedWeeks * 7 - 1);
    if (maxWeekEnd < effectiveEndIso) {
      effectiveEndIso = maxWeekEnd;
    }
  }

  const maxCount = series.endCondition === 'after_count' && series.afterCount ? series.afterCount : Infinity;

  const candidateDates: string[] = [];
  const interval = Math.max(1, series.interval || 1);

  if (series.type === 'daily') {
    let cursor = series.startDate;
    while (cursor <= effectiveEndIso && candidateDates.length < maxCount) {
      candidateDates.push(cursor);
      cursor = addDaysIso(cursor, interval);
    }
  } else if (series.type === 'weekdays') {
    let cursor = series.startDate;
    while (cursor <= effectiveEndIso && candidateDates.length < maxCount) {
      const dow = getWeekday(cursor);
      // Weekdays Mon (1) .. Fri (5), or custom non-weekend if user selected
      if (dow >= 1 && dow <= 5) {
        candidateDates.push(cursor);
      }
      cursor = addDaysIso(cursor, 1);
    }
  } else if (series.type === 'weekly') {
    const targetDays =
      series.daysOfWeek.length > 0 ? new Set(series.daysOfWeek) : new Set([getWeekday(series.startDate)]);
    let cursor = series.startDate;
    while (cursor <= effectiveEndIso && candidateDates.length < maxCount) {
      const daysSinceStart = diffDaysIso(series.startDate, cursor);
      const weekIndex = Math.floor(daysSinceStart / 7);
      if (weekIndex % interval === 0 && targetDays.has(getWeekday(cursor))) {
        candidateDates.push(cursor);
      }
      cursor = addDaysIso(cursor, 1);
    }
  } else if (series.type === 'monthly') {
    if (series.calendarSystem === 'solar_hijri') {
      const startSh = isoToSolarHijri(series.startDate);
      const desiredDay = series.dayOfMonth ?? startSh.jd;
      let step = 0;
      while (candidateDates.length < maxCount) {
        const totalMonths = startSh.jy * 12 + (startSh.jm - 1) + step * interval;
        const jy = Math.floor(totalMonths / 12);
        const jm = (totalMonths % 12) + 1;
        // Per spec 22.3 & 24.6: Solar Hijri days 30/31 clamp to last day of shorter month
        const clampedDay = Math.min(desiredDay, getSolarHijriMonthLength(jy, jm));
        const iso = solarHijriToIso(jy, jm, clampedDay);
        if (iso > effectiveEndIso) break;
        if (iso >= series.startDate) {
          candidateDates.push(iso);
        }
        step += 1;
        if (step > 2000) break;
      }
    } else {
      const startG = parseIsoDate(series.startDate);
      const desiredDay = series.dayOfMonth ?? startG.gd;
      let step = 0;
      while (candidateDates.length < maxCount) {
        const totalMonths = startG.gy * 12 + (startG.gm - 1) + step * interval;
        const gy = Math.floor(totalMonths / 12);
        const gm = (totalMonths % 12) + 1;
        const clampedDay = Math.min(desiredDay, getGregorianMonthLength(gy, gm));
        const iso = toIsoDate(gy, gm, clampedDay);
        if (iso > effectiveEndIso) break;
        if (iso >= series.startDate) {
          candidateDates.push(iso);
        }
        step += 1;
        if (step > 2000) break;
      }
    }
  } else if (series.type === 'yearly') {
    if (series.calendarSystem === 'solar_hijri') {
      const startSh = isoToSolarHijri(series.startDate);
      let step = 0;
      while (candidateDates.length < maxCount) {
        const jy = startSh.jy + step * interval;
        const clampedDay = Math.min(startSh.jd, getSolarHijriMonthLength(jy, startSh.jm));
        const iso = solarHijriToIso(jy, startSh.jm, clampedDay);
        if (iso > effectiveEndIso) break;
        if (iso >= series.startDate) {
          candidateDates.push(iso);
        }
        step += 1;
        if (step > 2000) break;
      }
    } else {
      const startG = parseIsoDate(series.startDate);
      let step = 0;
      while (candidateDates.length < maxCount) {
        const gy = startG.gy + step * interval;
        const clampedDay = Math.min(startG.gd, getGregorianMonthLength(gy, startG.gm));
        const iso = toIsoDate(gy, startG.gm, clampedDay);
        if (iso > effectiveEndIso) break;
        if (iso >= series.startDate) {
          candidateDates.push(iso);
        }
        step += 1;
        if (step > 2000) break;
      }
    }
  }

  const results: GeneratedOccurrence[] = [];
  for (const occDate of candidateDates) {
    const ex = exceptionMap.get(occDate);
    if (ex?.action === 'skipped') continue;

    const effectiveDate = ex?.action === 'moved' && ex.movedToDate ? ex.movedToDate : occDate;
    if (effectiveDate < windowStartIso || effectiveDate > windowEndIso) continue;

    results.push({
      deterministicId: deterministicOccurrenceId(series.id, occDate),
      seriesId: series.id,
      occurrenceDate: occDate,
      effectiveDate,
      title: ex?.overrideTitle ?? series.title,
      startTime: ex?.overrideStartTime !== undefined ? ex.overrideStartTime : series.startTime,
      endTime: ex?.overrideEndTime !== undefined ? ex.overrideEndTime : series.endTime,
    });
  }

  return results;
}

/**
 * Materializes missing recurrence occurrences inside the rolling window without ever
 * overwriting completed, wont_do, locked (protected), or manually edited tasks.
 */
export function materializeRollingOccurrences(
  seriesList: RecurrenceSeries[],
  exceptions: RecurrenceException[],
  existingTasks: Task[],
  todayIsoStr: string,
  nowIso: string
): Task[] {
  const windowStart = addDaysIso(todayIsoStr, -30);
  const windowEnd = addDaysIso(todayIsoStr, 90);

  const existingById = new Map<string, Task>();
  const existingByKey = new Set<string>();
  for (const t of existingTasks) {
    existingById.set(t.id, t);
    if (t.seriesId && t.occurrenceDate) {
      existingByKey.add(`${t.seriesId}::${t.occurrenceDate}`);
    }
  }

  const additions: Task[] = [];
  for (const series of seriesList) {
    const occurrences = generateOccurrencesForSeries(series, exceptions, windowStart, windowEnd);
    for (const occ of occurrences) {
      if (existingById.has(occ.deterministicId) || existingByKey.has(occ.deterministicId)) {
        continue;
      }
      additions.push({
        id: occ.deterministicId,
        title: occ.title,
        scheduledDate: occ.effectiveDate,
        deadline: null,
        planId: null,
        startTime: occ.startTime,
        endTime: occ.endTime,
        estimatedMinutes: series.estimatedMinutes,
        actualMinutes: 0,
        priority: series.priority,
        isImportant: series.isImportant,
        isUrgent: series.isUrgent,
        isMainThree: false,
        projectId: series.projectId,
        notes: '',
        status: 'pending',
        kind: series.kind ?? 'task',
        bucket: 'active',
        isHardDeadline: false,
        blockedByIds: [],
        links: [],
        attachments: [],
        postponeCount: 0,
        scheduleHistory: [],
        calendarEventId: null,
        seriesId: series.id,
        occurrenceDate: occ.occurrenceDate,
        reminderTime: series.reminderTime,
        reminders: series.reminders,
        protected: false,
        sortOrder: 1000,
        tagIds: series.tagIds ?? [],
        archivedAt: null,
        version: 1,
        updatedAt: nowIso,
        deletedAt: null,
      });
    }
  }
  return additions;
}
