import type {
  AIDraft,
  DaylineStore,
} from '../schema/dayline';
import { addDaysIso, diffDaysIso } from './calendar';
import {
  computeAnalyticsSummary,
  computeBudgetSummary,
  computeDeadlinesDashboard,
  computeHabitStats,
  generateCoachInsights,
  isTaskOverdue,
  projectClassesForDateRange,
  projectMedicationDosesForDate,
  timeToMinutes,
} from './planner';
import { analyzeAndProposeSchedule, proposeAdaptiveReschedule } from './scheduler';

export interface NotificationCenterItem {
  id: string;
  kind: 'overdue_task' | 'deadline' | 'medication' | 'sync_conflict' | 'upcoming_event';
  severity: 'urgent' | 'warning' | 'info';
  title: string;
  subtitle: string;
  targetTab: 'today' | 'timeline' | 'calendar' | 'plan' | 'assistant' | 'more' | 'settings';
  targetEntity?: 'tasks' | 'projects' | 'plans' | 'habits' | 'classes' | 'medications';
  targetId?: string;
}

/**
 * Aggregates live actionable notifications from user tasks, deadlines, medications,
 * timed appointments, and unresolved sync conflicts. Never uses mock items.
 */
export function buildNotificationCenterItems(
  store: DaylineStore,
  todayIsoStr: string,
  nowHHMM: string
): NotificationCenterItem[] {
  const isFa = store.preferences.language === 'fa';
  const items: NotificationCenterItem[] = [];

  // 1. Unresolved sync conflicts
  const unresolved = store.conflicts.filter((c) => c.resolvedWith === 'unresolved');
  for (const c of unresolved.slice(0, 5)) {
    items.push({
      id: `notif-conflict-${c.id}`,
      kind: 'sync_conflict',
      severity: 'urgent',
      title: isFa ? `تعارض همگام‌سازی: ${c.entityTitle}` : `Sync conflict: ${c.entityTitle}`,
      subtitle: isFa ? `فیلد ${c.field} نیازمند انتخاب نسخه است` : `Field "${c.field}" needs review in Settings`,
      targetTab: 'settings',
    });
  }

  // 2. Due medications today (missed or upcoming within 45 min)
  const nowMin = timeToMinutes(nowHHMM);
  const doses = projectMedicationDosesForDate(
    store.medications,
    store.medicationLogs,
    todayIsoStr,
    todayIsoStr,
    nowHHMM
  );
  for (const dose of doses) {
    if (dose.state === 'taken' || dose.state === 'skipped') continue;
    const doseMin = timeToMinutes(dose.scheduledTime);
    const isDueSoonOrMissed = dose.state === 'missed' || Math.abs(doseMin - nowMin) <= 45;
    if (isDueSoonOrMissed) {
      items.push({
        id: `notif-med-${dose.doseKey}`,
        kind: 'medication',
        severity: dose.state === 'missed' ? 'urgent' : 'warning',
        title: `${dose.medication.name} (${dose.scheduledTime})`,
        subtitle: dose.state === 'missed'
          ? (isFa ? 'نوبت یادآور دارو گذشته و ثبت نشده است' : 'Scheduled medication log is pending')
          : (isFa ? 'نوبت داروی نزدیک به زمان ثبت' : 'Medication window is active soon'),
        targetTab: 'today',
        targetEntity: 'medications',
        targetId: dose.medication.id,
      });
    }
  }

  // 3. Urgent / today deadlines
  const deadlines = computeDeadlinesDashboard(store.tasks, store.plans, store.projects, todayIsoStr);
  for (const dl of deadlines.filter((d) => d.daysRemaining <= 1).slice(0, 6)) {
    items.push({
      id: `notif-dl-${dl.kind}-${dl.id}`,
      kind: 'deadline',
      severity: dl.isOverdue || dl.daysRemaining === 0 ? 'urgent' : 'warning',
      title: dl.title,
      subtitle: dl.isOverdue
        ? (isFa ? `${Math.abs(dl.daysRemaining)} روز از ددلاین گذشته` : `Deadline overdue by ${Math.abs(dl.daysRemaining)}d`)
        : dl.daysRemaining === 0
          ? (isFa ? 'ددلاین امروز' : 'Deadline is today')
          : (isFa ? 'ددلاین فردا' : 'Deadline tomorrow'),
      targetTab: dl.kind === 'plan' || dl.kind === 'project' ? 'plan' : 'today',
      targetEntity: dl.kind === 'plan' ? 'plans' : dl.kind === 'project' ? 'projects' : 'tasks',
      targetId: dl.id,
    });
  }

  // 4. Overdue pending tasks
  const overdueTasks = store.tasks
    .filter((t) => !t.deletedAt && !t.archivedAt && t.kind !== 'note' && isTaskOverdue(t, todayIsoStr))
    .slice(0, 6);
  for (const t of overdueTasks) {
    items.push({
      id: `notif-overdue-${t.id}`,
      kind: 'overdue_task',
      severity: t.priority === 'urgent' || t.priority === 'high' ? 'urgent' : 'warning',
      title: t.title,
      subtitle: t.scheduledDate
        ? (isFa ? `زمان‌بندی‌شده برای ${t.scheduledDate}` : `Scheduled for ${t.scheduledDate}`)
        : (isFa ? 'کار معوق' : 'Overdue item'),
      targetTab: 'today',
      targetEntity: 'tasks',
      targetId: t.id,
    });
  }

  // 5. Upcoming timed events within next 60 mins
  const todayTimed = store.tasks.filter(
    (t) =>
      !t.deletedAt &&
      !t.archivedAt &&
      t.status === 'pending' &&
      t.scheduledDate === todayIsoStr &&
      t.startTime &&
      timeToMinutes(t.startTime) >= nowMin &&
      timeToMinutes(t.startTime) <= nowMin + 60
  );
  for (const ev of todayTimed.slice(0, 4)) {
    items.push({
      id: `notif-upcoming-${ev.id}`,
      kind: 'upcoming_event',
      severity: 'info',
      title: `${ev.title} (${ev.startTime})`,
      subtitle: isFa ? 'رویداد یا کار زمان‌بندی‌شده پیش رو' : 'Starting within the next hour',
      targetTab: 'today',
      targetEntity: 'tasks',
      targetId: ev.id,
    });
  }

  return items;
}

/**
 * Strictly scopes the context payload sent to the Assistant or Gemini API
 * according to user privacy permissions (`assistantDataAccess`).
 * Health and Finance domains are omitted completely unless explicitly enabled.
 */
export function buildPermittedAssistantContext(
  store: DaylineStore,
  todayIsoStr: string
): Record<string, unknown> {
  const access = store.preferences.assistantDataAccess;
  const activeTasks = store.tasks.filter((t) => !t.deletedAt && !t.archivedAt);
  const ctx: Record<string, unknown> = {
    todayIso: todayIsoStr,
    language: store.preferences.language,
    capacity: {
      dailyMinutes: store.preferences.dailyCapacityMinutes,
      workStartHour: store.preferences.workStartHour,
      workEndHour: store.preferences.workEndHour,
    },
    memory: {
      sleepTime: store.preferences.assistantMemory.sleepTime,
      wakeTime: store.preferences.assistantMemory.wakeTime,
      workHoursLabel: store.preferences.assistantMemory.workHoursLabel,
      peakFocusWindow: store.preferences.assistantMemory.peakFocusWindow,
      restDays: store.preferences.assistantMemory.restDays,
      shortTermGoals: store.preferences.assistantMemory.shortTermGoals,
      longTermGoals: store.preferences.assistantMemory.longTermGoals,
      recurringConcerns: store.preferences.assistantMemory.recurringConcerns,
      customNotes: store.preferences.assistantMemory.notes
        .filter((n) => n.enabled)
        .map((n) => `${n.label}: ${n.content}`),
    },
    permittedDomains: access,
  };

  if (access.tasks) {
    const todayTasks = activeTasks.filter((t) => t.scheduledDate === todayIsoStr);
    const overdue = activeTasks.filter((t) => isTaskOverdue(t, todayIsoStr));
    ctx.tasks = {
      todayCount: todayTasks.length,
      protectedIds: activeTasks
        .filter((t) => t.protected || t.status !== 'pending' || t.kind === 'appointment' || t.isHardDeadline)
        .slice(0, 60)
        .map((t) => t.id),
      todayPending: todayTasks
        .filter((t) => t.status === 'pending')
        .slice(0, 18)
        .map((t) => ({
          id: t.id,
          title: t.title,
          priority: t.priority,
          isMainThree: t.isMainThree,
          startTime: t.startTime,
          estimatedMinutes: t.estimatedMinutes,
          deadline: t.deadline,
          protected: Boolean(t.protected || t.kind === 'appointment' || t.isHardDeadline),
        })),
      overdueCount: overdue.length,
      inboxCount: activeTasks.filter((t) => t.bucket === 'inbox' && t.status === 'pending').length,
    };
  }

  if (access.calendar) {
    const classesToday = projectClassesForDateRange(
      store.classes,
      store.classExceptions,
      todayIsoStr,
      todayIsoStr
    ).filter((c) => !c.cancelled);
    ctx.calendar = {
      classesToday: classesToday.map((c) => ({
        title: c.title,
        startTime: c.startTime,
        endTime: c.endTime,
      })),
      upcomingDeadlines: computeDeadlinesDashboard(
        store.tasks,
        store.plans,
        store.projects,
        todayIsoStr
      )
        .slice(0, 8)
        .map((d) => ({ title: d.title, deadline: d.deadline, daysRemaining: d.daysRemaining })),
    };
  }

  if (access.projects) {
    ctx.projects = store.projects
      .filter((p) => !p.deletedAt && p.status === 'active')
      .slice(0, 10)
      .map((p) => ({ id: p.id, title: p.title, priority: p.priority, deadline: p.deadline }));
  }

  if (access.goals) {
    ctx.goalsAndPlans = {
      activePlans: store.plans
        .filter((p) => !p.deletedAt)
        .slice(0, 12)
        .map((p) => ({ level: p.level, title: p.title, startDate: p.startDate, endDate: p.endDate })),
      seasons: store.seasons
        .filter((s) => !s.deletedAt && s.active)
        .map((s) => ({ title: s.title, theme: s.theme })),
      seasonGoals: store.seasonGoals
        .filter((g) => !g.deletedAt)
        .map((g) => ({ title: g.title, current: g.currentCount, target: g.targetCount, unit: g.unit })),
    };
  }

  if (access.habits) {
    ctx.habits = store.habits
      .filter((h) => !h.deletedAt && !h.archivedAt)
      .slice(0, 12)
      .map((h) => {
        const stats = computeHabitStats(h, store.habitLogs, todayIsoStr);
        return {
          title: h.title,
          todayCompleted: stats.todayCompleted,
          currentStreak: stats.currentStreak,
        };
      });
  }

  if (access.focus) {
    const weekAgo = addDaysIso(todayIsoStr, -6);
    const sessions = store.focusSessions.filter(
      (f) => !f.deletedAt && f.startedAt.slice(0, 10) >= weekAgo
    );
    ctx.focus = {
      sessionsLast7Days: sessions.length,
      minutesLast7Days: sessions.reduce((s, x) => s + x.durationMinutes, 0),
    };
  }

  if (access.analytics) {
    const summary = computeAnalyticsSummary(store, addDaysIso(todayIsoStr, -30), todayIsoStr);
    ctx.analytics = {
      completionRate30d: summary.completionRate,
      doneCount30d: summary.completedTasks,
      focusMinutes30d: summary.focusMinutes,
    };
  }

  // Explicitly gated sensitive domains: OFF by default unless user switches them on
  if (access.health) {
    const meds = projectMedicationDosesForDate(
      store.medications,
      store.medicationLogs,
      todayIsoStr,
      todayIsoStr,
      '12:00'
    );
    ctx.health = {
      medicationsTodayCount: meds.length,
      medicationsTaken: meds.filter((m) => m.state === 'taken').length,
      recentWorkouts: store.exerciseLogs.filter((e) => !e.deletedAt && diffDaysIso(e.date, todayIsoStr) <= 7).length,
    };
  }

  if (access.finance) {
    const budget = computeBudgetSummary(store.moneySettings, store.moneyEntries, todayIsoStr);
    ctx.finance = {
      reportingCurrency: budget.reportingCurrency,
      remaining: budget.remaining,
      status: budget.status,
      safeDailySpend: Math.round(budget.safeDailySpend),
    };
  }

  return ctx;
}

/**
 * Deterministic local Assistant fallback / offline intelligence so every Assistant prompt,
 * schedule analysis, lighter-day adjustment, and progress summary works even offline or unsigned.
 */
export function generateLocalAssistantReply(
  prompt: string,
  store: DaylineStore,
  todayIsoStr: string,
  nowHHMM = '09:00'
): { reply: string; draft?: AIDraft } {
  const isFa = store.preferences.language === 'fa';
  const lower = prompt.toLowerCase();
  const makeId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Lighter day / behind schedule / overdue cleanup
  if (
    lower.includes('lighter') ||
    lower.includes('light') ||
    lower.includes('سبک') ||
    lower.includes('کم‌حجم') ||
    lower.includes('behind') ||
    lower.includes('عقب') ||
    lower.includes('overdue') ||
    lower.includes('معوق')
  ) {
    const mode =
      lower.includes('overdue') || lower.includes('معوق')
        ? 'overdue_cleanup'
        : lower.includes('behind') || lower.includes('عقب')
          ? 'behind_schedule'
          : 'lighter_day';

    const res = proposeAdaptiveReschedule({
      mode,
      dateIso: todayIsoStr,
      nowHHMM,
      tasks: store.tasks,
      classes: store.classes,
      classExceptions: store.classExceptions,
      medications: store.medications,
      medicationLogs: store.medicationLogs,
      preferences: store.preferences,
    });

    if (res.changes.length === 0) {
      return { reply: res.summary };
    }

    const draft: AIDraft = {
      id: makeId('draft'),
      createdAt: new Date().toISOString(),
      summary: res.summary,
      status: 'pending',
      items: res.changes.map((c, idx) => ({
        id: makeId(`di${idx}`),
        action: 'schedule_task',
        targetTaskId: c.taskId,
        title: c.title,
        scheduledDate: c.toDate ?? undefined,
        startTime: c.proposedStartTime ?? undefined,
        endTime: c.proposedEndTime ?? undefined,
        reason: c.reason,
        itemStatus: 'pending',
      })),
    };

    const bulletLines = res.changes
      .map((c) => `• ${c.title} — ${c.reason}`)
      .join('\n');
    return {
      reply: `${res.summary}\n\n${bulletLines}\n\n${
        isFa ? 'می‌توانید این پیش‌نویس را با یک کلیک اعمال یا رد کنید.' : 'Review and apply or reject this draft below.'
      }`,
      draft,
    };
  }

  // 2. Plan my day / schedule / optimize / prioritize
  if (
    lower.includes('plan') ||
    lower.includes('schedule') ||
    lower.includes('prioritize') ||
    lower.includes('برنامه') ||
    lower.includes('زمان') ||
    lower.includes('اولویت')
  ) {
    const analysis = analyzeAndProposeSchedule({
      dateIso: todayIsoStr,
      nowHHMM,
      tasks: store.tasks,
      classes: store.classes,
      classExceptions: store.classExceptions,
      medications: store.medications,
      medicationLogs: store.medicationLogs,
      preferences: store.preferences,
      assistantMemory: store.preferences.assistantMemory,
    });

    if (analysis.proposals.length > 0) {
      const draft: AIDraft = {
        id: makeId('draft'),
        createdAt: new Date().toISOString(),
        summary: isFa
          ? `پیشنهاد زمان‌بندی ${analysis.proposals.length} کار در بازه‌های آزاد با حفظ کلاس‌ها و زمان استراحت`
          : `Proposed ${analysis.proposals.length} conflict-free time blocks respecting classes and breathing room`,
        status: 'pending',
        items: analysis.proposals.map((p, idx) => ({
          id: makeId(`dp${idx}`),
          action: 'schedule_task',
          targetTaskId: p.taskId,
          title: p.title,
          scheduledDate: todayIsoStr,
          startTime: p.proposedStartTime,
          endTime: p.proposedEndTime,
          estimatedMinutes: p.durationMinutes,
          reason: p.reason,
          itemStatus: 'pending',
        })),
      };
      const lines = analysis.proposals
        .map((p) => `• ${p.proposedStartTime}–${p.proposedEndTime}: ${p.title}`)
        .join('\n');
      return {
        reply: `${draft.summary}\n\n${lines}`,
        draft,
      };
    }

    const insights = generateCoachInsights(store, todayIsoStr, store.preferences.language);
    const insightText = insights.map((i) => `• ${i.title}: ${i.message}`).join('\n');
    return {
      reply: isFa
        ? `ظرفیت آزاد امروز: ${analysis.availableMinutes} دقیقه. بلوک‌های ثابت (کلاس‌ها، داروها و کارهای قفل‌شده) ایمن نگه داشته شده‌اند.\n\n${insightText}`
        : `Free capacity today: ${analysis.availableMinutes} min. Protected blocks (classes, meds, locked tasks) remain untouched.\n\n${insightText}`,
    };
  }

  // 3. Review progress / analytics / coach insights
  const insights = generateCoachInsights(store, todayIsoStr, store.preferences.language);
  const summary = computeAnalyticsSummary(store, addDaysIso(todayIsoStr, -14), todayIsoStr);
  const replyHeader = isFa
    ? `خلاصه ۱۴ روز اخیر: ${summary.completedTasks} کار انجام‌شده (${summary.completionRate}٪ نرخ تکمیل) و ${summary.focusMinutes} دقیقه تمرکز عمیق.`
    : `Last 14 days: ${summary.completedTasks} completed tasks (${summary.completionRate}% completion rate) and ${summary.focusMinutes} min of deep focus.`;
  const lines = insights.map((i) => `• ${i.title}: ${i.message}`).join('\n');
  return {
    reply: `${replyHeader}${lines ? `\n\n${lines}` : ''}`,
  };
}
