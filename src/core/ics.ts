import type { ClassException, ClassSchedule, Task } from '../schema/dayline';
import { formatMinutesToHHMM, projectClassesForDateRange, timeToMinutes } from './planner';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/g, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function toIcsDateCompact(dateIso: string): string {
  return dateIso.replace(/-/g, '');
}

function toIcsDateTimeLocal(dateIso: string, hhmm: string): string {
  const [hh, mm] = hhmm.split(':');
  return `${toIcsDateCompact(dateIso)}T${(hh ?? '09').padStart(2, '0')}${(mm ?? '00').padStart(2, '0')}00`;
}

export function exportDaylineToICS(params: {
  tasks: Task[];
  classes: ClassSchedule[];
  classExceptions: ClassException[];
  rangeStartIso: string;
  rangeEndIso: string;
}): string {
  const { tasks, classes, classExceptions, rangeStartIso, rangeEndIso } = params;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dayline//Personal Planner 2.0//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const t of tasks) {
    if (t.deletedAt || t.archivedAt || !t.scheduledDate) continue;
    if (t.scheduledDate < rangeStartIso || t.scheduledDate > rangeEndIso) continue;
    const uid = t.calendarEventId || `dayline-task-${t.id}@dayline.app`;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    if (t.startTime) {
      const startMin = timeToMinutes(t.startTime);
      const endHHMM = t.endTime || formatMinutesToHHMM(startMin + Math.max(15, t.estimatedMinutes || 30));
      lines.push(`DTSTART:${toIcsDateTimeLocal(t.scheduledDate, t.startTime)}`);
      lines.push(`DTEND:${toIcsDateTimeLocal(t.scheduledDate, endHHMM)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${toIcsDateCompact(t.scheduledDate)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(t.title)}`);
    if (t.notes) {
      lines.push(`DESCRIPTION:${escapeIcsText(t.notes)}`);
    }
    lines.push(`STATUS:${t.status === 'wont_do' ? 'CANCELLED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  }

  const projectedClasses = projectClassesForDateRange(classes, classExceptions, rangeStartIso, rangeEndIso);
  for (const cls of projectedClasses) {
    if (cls.cancelled) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:dayline-class-${cls.occurrenceId}@dayline.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${toIcsDateTimeLocal(cls.date, cls.startTime)}`);
    lines.push(`DTEND:${toIcsDateTimeLocal(cls.date, cls.endTime)}`);
    lines.push(`SUMMARY:${escapeIcsText(cls.title)}`);
    if (cls.location) {
      lines.push(`LOCATION:${escapeIcsText(cls.location)}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export interface ParsedIcsEvent {
  uid: string;
  title: string;
  scheduledDate: string;
  startTime: string | null;
  endTime: string | null;
  notes: string;
}

function parseIcsDateOrDateTime(raw: string): { dateIso: string; hhmm: string | null } | null {
  const clean = raw.trim().replace(/Z$/i, '');
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(clean);
  if (!m) return null;
  const dateIso = `${m[1]}-${m[2]}-${m[3]}`;
  const hhmm = m[4] && m[5] ? `${m[4]}:${m[5]}` : null;
  return { dateIso, hhmm };
}

export function parseICSFileToEvents(icsText: string): ParsedIcsEvent[] {
  // Unfold RFC 5545 folded lines
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedIcsEvent[] = [];
  let inEvent = false;
  let current: Record<string, string> = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }
    if (trimmed === 'END:VEVENT') {
      if (inEvent && current.SUMMARY && current.DTSTART) {
        const start = parseIcsDateOrDateTime(current.DTSTART);
        if (start) {
          const end = current.DTEND ? parseIcsDateOrDateTime(current.DTEND) : null;
          events.push({
            uid: current.UID || `ics-${events.length}-${start.dateIso}`,
            title: unescapeIcsText(current.SUMMARY).trim(),
            scheduledDate: start.dateIso,
            startTime: start.hhmm,
            endTime: end?.hhmm ?? null,
            notes: current.DESCRIPTION ? unescapeIcsText(current.DESCRIPTION) : '',
          });
        }
      }
      inEvent = false;
      current = {};
      continue;
    }
    if (!inEvent) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const rawKey = line.slice(0, colonIdx).toUpperCase();
    const key = rawKey.split(';')[0];
    const val = line.slice(colonIdx + 1);
    current[key] = val;
  }

  return events;
}
