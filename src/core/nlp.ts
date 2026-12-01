import type { Priority } from '../schema/dayline';
import { addDaysIso, getWeekday } from './calendar';
import { formatMinutesToHHMM, timeToMinutes } from './planner';

export interface ParsedQuickCapture {
  raw: string;
  title: string;
  kind: 'task' | 'appointment' | 'note';
  scheduledDate: string | null;
  startTime: string | null;
  endTime: string | null;
  estimatedMinutes: number | null;
  priority: Priority | null;
}

function normalizePersianDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
  یکشنبه: 0,
  دوشنبه: 1,
  سهشنبه: 2,
  'سه‌شنبه': 2,
  چهارشنبه: 3,
  پنجشنبه: 4,
  'پنج‌شنبه': 4,
  جمعه: 5,
  شنبه: 6,
};

/**
 * Deterministic Quick Capture parser for natural task/event/note strings.
 * Extracts dates (today/tomorrow/weekdays/ISO), times (HH:MM or 10am), durations (30m, 1.5h, ۴۵ دقیقه),
 * priority tokens (!urgent, !high, !red, !yellow, !blue, p1..p3, فوری), and note/event prefixes.
 */
export function parseQuickCapture(
  rawInput: string,
  todayIsoStr: string,
  _lang: 'en' | 'fa' = 'en'
): ParsedQuickCapture {
  let working = normalizePersianDigits(rawInput).trim();
  let kind: 'task' | 'appointment' | 'note' = 'task';
  let scheduledDate: string | null = null;
  let startTime: string | null = null;
  let endTime: string | null = null;
  let estimatedMinutes: number | null = null;
  let priority: Priority | null = null;

  // 1. Explicit kind prefixes: note:, event:, یادداشت:, رویداد:
  if (/^(note|یادداشت)\s*[:\-]\s*/i.test(working)) {
    kind = 'note';
    working = working.replace(/^(note|یادداشت)\s*[:\-]\s*/i, '');
  } else if (/^(event|meeting|appt|رویداد|جلسه)\s*[:\-]\s*/i.test(working)) {
    kind = 'appointment';
    working = working.replace(/^(event|meeting|appt|رویداد|جلسه)\s*[:\-]\s*/i, '');
  }

  // 2. Priority markers
  const prioRules: Array<[RegExp, Priority]> = [
    [/(?:^|\s)(!urgent|!critical|p0|فوری)(?=\s|$)/i, 'urgent'],
    [/(?:^|\s)(!high|!red|p1|مهم)(?=\s|$)/i, 'high'],
    [/(?:^|\s)(!medium|!yellow|!med|p2|متوسط)(?=\s|$)/i, 'medium'],
    [/(?:^|\s)(!low|!blue|p3|کم)(?=\s|$)/i, 'low'],
    [/(?:^|\s)(!none|!clear|p00)(?=\s|$)/i, 'none'],
  ];
  for (const [rx, p] of prioRules) {
    if (rx.test(working)) {
      priority = p;
      working = working.replace(rx, ' ');
      break;
    }
  }

  // 3. Duration markers: e.g. 45m, 30min, 1.5h, 2h, ۴۵ دقیقه
  const minMatch = working.match(/(?:^|\s)(\d{1,3})\s*(m|min|mins|minute|minutes|دقیقه)(?=\s|$)/i);
  if (minMatch) {
    estimatedMinutes = Math.max(5, Math.min(480, Number(minMatch[1])));
    working = working.replace(minMatch[0], ' ');
  } else {
    const hrMatch = working.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|ساعت)(?=\s|$)/i);
    if (hrMatch) {
      estimatedMinutes = Math.max(15, Math.min(480, Math.round(Number(hrMatch[1]) * 60)));
      working = working.replace(hrMatch[0], ' ');
    }
  }

  // 4. Time markers: HH:MM-HH:MM or @10:30 or 10:30 or 2pm / 10am
  const rangeMatch = working.match(/(?:^|\s)(?:at|@|ساعت)?\s*(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})(?=\s|$)/i);
  if (rangeMatch) {
    const h1 = Number(rangeMatch[1]);
    const m1 = Number(rangeMatch[2]);
    const h2 = Number(rangeMatch[3]);
    const m2 = Number(rangeMatch[4]);
    if (h1 <= 23 && m1 <= 59 && h2 <= 23 && m2 <= 59) {
      startTime = `${String(h1).padStart(2, '0')}:${String(m1).padStart(2, '0')}`;
      endTime = `${String(h2).padStart(2, '0')}:${String(m2).padStart(2, '0')}`;
      if (!estimatedMinutes) {
        const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
        if (diff > 0) estimatedMinutes = diff;
      }
      working = working.replace(rangeMatch[0], ' ');
    }
  } else {
    const time24Match = working.match(/(?:^|\s)(?:at|@|ساعت)?\s*(\d{1,2}):(\d{2})(?=\s|$)/i);
    if (time24Match) {
      const h = Number(time24Match[1]);
      const m = Number(time24Match[2]);
      if (h <= 23 && m <= 59) {
        startTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        working = working.replace(time24Match[0], ' ');
      }
    } else {
      const ampmMatch = working.match(/(?:^|\s)(?:at|@)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s|$)/i);
      if (ampmMatch) {
        let h = Number(ampmMatch[1]);
        const m = Number(ampmMatch[2] ?? 0);
        const meridiem = ampmMatch[3].toLowerCase();
        if (meridiem === 'pm' && h < 12) h += 12;
        if (meridiem === 'am' && h === 12) h = 0;
        if (h <= 23 && m <= 59) {
          startTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
          working = working.replace(ampmMatch[0], ' ');
        }
      }
    }
  }

  if (startTime && !endTime && estimatedMinutes) {
    const endMin = Math.min(24 * 60 - 1, timeToMinutes(startTime) + estimatedMinutes);
    endTime = formatMinutesToHHMM(endMin);
  }

  // 5. Date tokens: ISO date, today/tomorrow/امروز/فردا/پس‌فردا, or weekday names
  const isoMatch = working.match(/(?:^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/);
  if (isoMatch) {
    scheduledDate = isoMatch[1];
    working = working.replace(isoMatch[0], ' ');
  } else if (/(?:^|\s)(today|امروز)(?=\s|$)/i.test(working)) {
    scheduledDate = todayIsoStr;
    working = working.replace(/(?:^|\s)(today|امروز)(?=\s|$)/i, ' ');
  } else if (/(?:^|\s)(tomorrow|tmr|فردا)(?=\s|$)/i.test(working)) {
    scheduledDate = addDaysIso(todayIsoStr, 1);
    working = working.replace(/(?:^|\s)(tomorrow|tmr|فردا)(?=\s|$)/i, ' ');
  } else if (/(?:^|\s)(پس‌فردا|پس فردا)(?=\s|$)/i.test(working)) {
    scheduledDate = addDaysIso(todayIsoStr, 2);
    working = working.replace(/(?:^|\s)(پس‌فردا|پس فردا)(?=\s|$)/i, ' ');
  } else {
    const tokens = working.split(/\s+/);
    const todayDow = getWeekday(todayIsoStr);
    for (const tok of tokens) {
      const cleanTok = tok.toLowerCase().replace(/^on\s*/i, '');
      if (cleanTok in WEEKDAY_MAP) {
        const targetDow = WEEKDAY_MAP[cleanTok];
        let delta = (targetDow - todayDow + 7) % 7;
        if (delta === 0) delta = 7;
        scheduledDate = addDaysIso(todayIsoStr, delta);
        working = working.replace(new RegExp(`(?:^|\\s)${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`), ' ');
        break;
      }
    }
  }

  if (startTime && !scheduledDate) {
    scheduledDate = todayIsoStr;
  }

  const title = working.replace(/\s+/g, ' ').trim();
  return {
    raw: rawInput,
    title: title || rawInput.trim(),
    kind,
    scheduledDate,
    startTime,
    endTime,
    estimatedMinutes,
    priority,
  };
}
