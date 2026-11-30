import { getGoogleAccessToken, requestGoogleCalendarScope } from './firebaseAuth';
import type { Task } from '../schema/dayline';
import { formatMinutesToHHMM, timeToMinutes } from '../core/planner';

export interface GoogleCalendarSummary {
  id: string;
  summary: string;
  primary?: boolean;
  timeZone?: string;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  status?: string;
  scheduledDate: string;
  startTime: string | null;
  endTime: string | null;
  isAllDay: boolean;
}

async function ensureToken(interactiveIfMissing = false): Promise<string> {
  const existing = getGoogleAccessToken();
  if (existing) return existing;
  if (!interactiveIfMissing) {
    throw new Error('Google Calendar access is not active yet. Click Connect Google Calendar first.');
  }
  return requestGoogleCalendarScope();
}

export async function listGoogleCalendars(interactiveIfMissing = false): Promise<GoogleCalendarSummary[]> {
  const token = await ensureToken(interactiveIfMissing);
  const res = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Google Calendar list failed (HTTP ${res.status}). Re-authorize Calendar access.`);
  }
  const data = (await res.json()) as { items?: GoogleCalendarSummary[] };
  return (data.items ?? []).map((item) => ({
    id: item.id,
    summary: item.summary || item.id,
    primary: Boolean(item.primary),
    timeZone: item.timeZone,
  }));
}

function parseGoogleDate(
  startObj?: { date?: string; dateTime?: string },
  endObj?: { date?: string; dateTime?: string }
): { scheduledDate: string; startTime: string | null; endTime: string | null; isAllDay: boolean } | null {
  if (!startObj) return null;
  if (startObj.date) {
    return { scheduledDate: startObj.date, startTime: null, endTime: null, isAllDay: true };
  }
  if (startObj.dateTime) {
    const dt = new Date(startObj.dateTime);
    if (Number.isNaN(dt.getTime())) return null;
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const sh = String(dt.getHours()).padStart(2, '0');
    const sm = String(dt.getMinutes()).padStart(2, '0');
    let endTime: string | null = null;
    if (endObj?.dateTime) {
      const edt = new Date(endObj.dateTime);
      if (!Number.isNaN(edt.getTime())) {
        endTime = `${String(edt.getHours()).padStart(2, '0')}:${String(edt.getMinutes()).padStart(2, '0')}`;
      }
    }
    return {
      scheduledDate: `${yyyy}-${mm}-${dd}`,
      startTime: `${sh}:${sm}`,
      endTime,
      isAllDay: false,
    };
  }
  return null;
}

export async function fetchGoogleCalendarEvents(
  calendarId: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<GoogleCalendarEventItem[]> {
  const token = await ensureToken(false);
  const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`);
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('maxResults', '250');
  url.searchParams.set('timeMin', `${timeMinIso}T00:00:00Z`);
  url.searchParams.set('timeMax', `${timeMaxIso}T23:59:59Z`);

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Could not fetch Google Calendar events (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      status?: string;
      start?: { date?: string; dateTime?: string };
      end?: { date?: string; dateTime?: string };
    }>;
  };

  const out: GoogleCalendarEventItem[] = [];
  for (const item of data.items ?? []) {
    if (item.status === 'cancelled') continue;
    const parsed = parseGoogleDate(item.start, item.end);
    if (!parsed) continue;
    out.push({
      id: item.id,
      summary: item.summary || 'Calendar Event',
      description: item.description,
      status: item.status,
      ...parsed,
    });
  }
  return out;
}

function buildGoogleEventPayload(task: Task) {
  const dateStr = task.scheduledDate!;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  if (task.startTime) {
    const startMin = timeToMinutes(task.startTime);
    const endHHMM = task.endTime || formatMinutesToHHMM(startMin + Math.max(15, task.estimatedMinutes || 30));
    return {
      summary: task.title,
      description: task.notes || undefined,
      start: { dateTime: `${dateStr}T${task.startTime}:00`, timeZone: tz },
      end: { dateTime: `${dateStr}T${endHHMM}:00`, timeZone: tz },
    };
  }
  return {
    summary: task.title,
    description: task.notes || undefined,
    start: { date: dateStr },
    end: { date: dateStr },
  };
}

export async function pushTaskToGoogleCalendar(
  calendarId: string,
  task: Task
): Promise<{ eventId: string }> {
  if (!task.scheduledDate) {
    throw new Error('Task needs a scheduled date before pushing to Google Calendar.');
  }
  const token = await ensureToken(false);
  const payload = buildGoogleEventPayload(task);

  if (task.calendarEventId) {
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(task.calendarEventId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
    if (res.ok) {
      const updated = (await res.json()) as { id: string };
      return { eventId: updated.id };
    }
  }

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(`Google Calendar export failed (HTTP ${res.status}).`);
  }
  const created = (await res.json()) as { id: string };
  return { eventId: created.id };
}
