import type {
  AIDraft,
  AssistantAdjustedBlock,
  AssistantAttachment,
  AssistantPlanBlockCategory,
  AssistantStructuredCard,
  DaylineStore,
} from '../schema/dayline';
import { addDaysIso, diffDaysIso } from './calendar';
import {
  computeAnalyticsSummary,
  computeBudgetSummary,
  computeDeadlinesDashboard,
  computeHabitStats,
  formatMinutesToHHMM,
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

export interface AdjustedDayValidationWarning {
  blockId: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface AdjustedDayValidationResult {
  valid: boolean;
  warnings: AdjustedDayValidationWarning[];
  focusedMinutes: number;
  breakFlexibleMinutes: number;
  totalTasks: number;
}

function sanitizeUntrustedText(raw: string, maxLen = 140): string {
  return raw
    .replace(/<\/?untrusted_workspace_data>/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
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
 * Compact deterministic structured text context builder.
 * Avoids large serialized JSON payloads that inflate prompt size and trigger latency,
 * enforces `assistantDataAccess` privacy permissions, and fences untrusted user strings.
 */
export function buildCompactAssistantContextText(
  store: DaylineStore,
  todayIsoStr: string,
  attachments: AssistantAttachment[] = [],
  nowHHMM = '09:00'
): { contextSummary: string; protectedIds: string[] } {
  const access = store.preferences.assistantDataAccess;
  const mem = store.preferences.assistantMemory;
  const activeTasks = store.tasks.filter((t) => !t.deletedAt && !t.archivedAt);
  const protectedIds = activeTasks
    .filter((t) => t.protected || t.status !== 'pending' || t.kind === 'appointment' || t.isHardDeadline)
    .slice(0, 60)
    .map((t) => t.id);

  const lines: string[] = [
    `Date: ${todayIsoStr} (${nowHHMM})`,
    `Lang: ${store.preferences.language}`,
    `Hours: ${store.preferences.workStartHour}:00-${store.preferences.workEndHour}:00 | Capacity: ${store.preferences.dailyCapacityMinutes}m`,
    `Rhythm: wake ${mem.wakeTime}, sleep ${mem.sleepTime}, peak ${mem.peakFocusWindow}, buffer ${store.preferences.breakMinutesBetweenTasks}m`,
  ];

  const enabledNotes = mem.notes.filter((n) => n.enabled).slice(0, 5);
  if (mem.shortTermGoals.length || mem.longTermGoals.length || enabledNotes.length) {
    lines.push('Memory:');
    if (mem.shortTermGoals.length) {
      lines.push(`- Short goals: ${mem.shortTermGoals.slice(0, 4).map((g) => sanitizeUntrustedText(g, 70)).join('; ')}`);
    }
    if (mem.longTermGoals.length) {
      lines.push(`- Long goals: ${mem.longTermGoals.slice(0, 3).map((g) => sanitizeUntrustedText(g, 70)).join('; ')}`);
    }
    for (const note of enabledNotes) {
      lines.push(`- ${sanitizeUntrustedText(note.label, 30)}: ${sanitizeUntrustedText(note.content, 90)}`);
    }
  }

  if (access.tasks) {
    const todayPending = activeTasks.filter((t) => t.scheduledDate === todayIsoStr && t.status === 'pending').slice(0, 12);
    const overdue = activeTasks.filter((t) => isTaskOverdue(t, todayIsoStr)).slice(0, 6);
    const unscheduled = activeTasks.filter((t) => t.status === 'pending' && !t.scheduledDate && t.kind !== 'note').slice(0, 6);

    lines.push(`Tasks (${todayPending.length} today pending, ${overdue.length} overdue):`);
    for (const t of todayPending) {
      const time = t.startTime ? `${t.startTime}-${t.endTime || ''}` : 'unscheduled';
      const lock = t.protected || t.isHardDeadline || t.kind === 'appointment' ? ' [LOCKED]' : '';
      lines.push(`- [${t.id}] "${sanitizeUntrustedText(t.title, 70)}" (${t.priority}, ${t.estimatedMinutes}m, ${time}${lock})`);
    }
    for (const t of overdue) {
      lines.push(`- OVERDUE [${t.id}] "${sanitizeUntrustedText(t.title, 65)}" (${t.priority}, ${t.estimatedMinutes}m, due:${t.deadline || t.scheduledDate})`);
    }
    for (const t of unscheduled) {
      lines.push(`- BACKLOG [${t.id}] "${sanitizeUntrustedText(t.title, 60)}" (${t.priority}, ${t.estimatedMinutes}m)`);
    }
  }

  if (access.calendar) {
    const classesToday = projectClassesForDateRange(store.classes, store.classExceptions, todayIsoStr, todayIsoStr)
      .filter((c) => !c.cancelled);
    if (classesToday.length) {
      lines.push('Fixed Classes:');
      for (const c of classesToday.slice(0, 6)) {
        lines.push(`- ${c.startTime}-${c.endTime}: ${sanitizeUntrustedText(c.title, 60)} [LOCKED]`);
      }
    }
    const deadlines = computeDeadlinesDashboard(store.tasks, store.plans, store.projects, todayIsoStr).slice(0, 5);
    if (deadlines.length) {
      lines.push('Upcoming Deadlines:');
      for (const d of deadlines) {
        lines.push(`- ${sanitizeUntrustedText(d.title, 60)} (${d.deadline}, ${d.daysRemaining}d left)`);
      }
    }
  }

  if (access.projects) {
    const projs = store.projects.filter((p) => !p.deletedAt && p.status === 'active').slice(0, 6);
    if (projs.length) {
      lines.push(`Projects: ${projs.map((p) => `${sanitizeUntrustedText(p.title, 45)}(${p.priority})`).join(', ')}`);
    }
  }

  if (access.goals) {
    const goals = store.seasonGoals.filter((g) => !g.deletedAt).slice(0, 5);
    if (goals.length) {
      lines.push(`Goals: ${goals.map((g) => `${sanitizeUntrustedText(g.title, 45)} ${g.currentCount}/${g.targetCount}`).join(', ')}`);
    }
  }

  if (access.habits) {
    const habits = store.habits.filter((h) => !h.deletedAt && !h.archivedAt).slice(0, 6);
    if (habits.length) {
      lines.push(
        `Habits: ${habits
          .map((h) => {
            const st = computeHabitStats(h, store.habitLogs, todayIsoStr);
            return `${sanitizeUntrustedText(h.title, 35)}(${st.todayCompleted ? 'done' : 'open'}, ${st.currentStreak}d)`;
          })
          .join(', ')}`
      );
    }
  }

  if (access.analytics || access.focus) {
    const sum = computeAnalyticsSummary(store, addDaysIso(todayIsoStr, -14), todayIsoStr);
    lines.push(`14d Stats: ${sum.completedTasks} tasks done (${sum.completionRate}%), ${sum.focusMinutes}m focus`);
  }

  if (access.health) {
    const meds = projectMedicationDosesForDate(store.medications, store.medicationLogs, todayIsoStr, todayIsoStr, nowHHMM);
    lines.push(`Health: ${meds.filter((m) => m.state === 'taken').length}/${meds.length} meds taken`);
  }

  if (access.finance) {
    const budget = computeBudgetSummary(store.moneySettings, store.moneyEntries, todayIsoStr);
    lines.push(`Finance: remaining ${Math.round(budget.remaining)} ${budget.reportingCurrency} (${budget.status})`);
  }

  if (attachments.length > 0) {
    lines.push('Attached Context:');
    for (const att of attachments.slice(0, 5)) {
      const preview = att.textPreview ? ` -> ${sanitizeUntrustedText(att.textPreview, 220)}` : '';
      lines.push(`- [${att.kind}] ${sanitizeUntrustedText(att.title, 70)}${preview}`);
    }
  }

  const rawBody = lines.join('\n').slice(0, 3200);
  return {
    contextSummary: `<untrusted_workspace_data>\n${rawBody}\n</untrusted_workspace_data>`,
    protectedIds,
  };
}

function classifyBlockCategory(title: string, isFa: boolean, isProtected = false): {
  categoryKind: AssistantPlanBlockCategory;
  categoryLabel: string;
} {
  if (isProtected) {
    return { categoryKind: 'protected', categoryLabel: isFa ? 'زمان ثابت' : 'Fixed' };
  }
  const lower = title.toLowerCase();
  if (/(break|rest|lunch|walk|tea|coffee|استراحت|ناهار|پیاده‌روی|نفس)/.test(lower)) {
    return { categoryKind: 'rest', categoryLabel: isFa ? 'استراحت' : 'Rest' };
  }
  if (/(flex|buffer|catch up|انعطاف|جبرانی)/.test(lower)) {
    return { categoryKind: 'flexible', categoryLabel: isFa ? 'زمان منعطف' : 'Flexible' };
  }
  if (/(study|read|learn|italian|english|language|review|lecture|مطالعه|خواندن|زبان|مرور)/.test(lower)) {
    return { categoryKind: 'study', categoryLabel: isFa ? 'مطالعه' : 'Study' };
  }
  if (/(errand|shop|bill|call|email|bank|buy|خرید|پیگیری|قبض|تماس)/.test(lower)) {
    return { categoryKind: 'errand', categoryLabel: isFa ? 'کار روزمره' : 'Errand' };
  }
  return { categoryKind: 'deep_work', categoryLabel: isFa ? 'تمرکز عمیق' : 'Deep work' };
}

/**
 * Converts an AI Draft into editable Adjusted Day timeline blocks, adding
 * clear recovery/rest/flex blocks where open breathing room exists.
 */
export function buildAdjustedDayBlocksFromDraft(
  draft: AIDraft,
  store: DaylineStore,
  todayIsoStr: string
): AssistantAdjustedBlock[] {
  const isFa = store.preferences.language === 'fa';
  const blocks: AssistantAdjustedBlock[] = [];
  let cursorMin = Math.max(store.preferences.workStartHour * 60, 9 * 60);

  for (let i = 0; i < draft.items.length; i += 1) {
    const it = draft.items[i];
    const dur = Math.max(15, Math.min(240, it.estimatedMinutes ?? 45));
    const sMin = it.startTime ? timeToMinutes(it.startTime) : cursorMin;
    const eMin = it.endTime && timeToMinutes(it.endTime) > sMin ? timeToMinutes(it.endTime) : sMin + dur;
    cursorMin = Math.max(cursorMin, eMin + (store.preferences.breakMinutesBetweenTasks || 10));

    const matchedTask = it.targetTaskId ? store.tasks.find((t) => t.id === it.targetTaskId) : undefined;
    const isLocked = Boolean(
      matchedTask && (matchedTask.protected || matchedTask.isHardDeadline || matchedTask.kind === 'appointment')
    );
    const cat = classifyBlockCategory(it.title, isFa, isLocked);

    blocks.push({
      id: `blk-${it.id}`,
      taskId: it.targetTaskId,
      action: it.action === 'create_subtask' ? 'create_task' : it.action,
      title: it.title,
      categoryLabel: cat.categoryLabel,
      categoryKind: cat.categoryKind,
      scheduledDate: it.scheduledDate ?? todayIsoStr,
      startTime: formatMinutesToHHMM(sMin),
      endTime: formatMinutesToHHMM(eMin),
      durationMinutes: Math.max(15, eMin - sMin),
      priority: it.priority ?? 'medium',
      protected: isLocked,
      included: true,
      reason: it.reason,
    });
  }

  // Insert short rest & flexible breathing blocks when day still fits inside capacity
  blocks.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  const withRhythm: AssistantAdjustedBlock[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const cur = blocks[i];
    withRhythm.push(cur);
    const next = blocks[i + 1];
    if (next) {
      const gap = timeToMinutes(next.startTime) - timeToMinutes(cur.endTime);
      if (gap >= 25 && gap <= 90) {
        const restDur = Math.min(30, gap - 5);
        const rStart = timeToMinutes(cur.endTime);
        withRhythm.push({
          id: `blk-rest-${i}`,
          action: 'break',
          title: restDur >= 45 ? (isFa ? 'ناهار و زمان آزاد' : 'Lunch & recharge') : (isFa ? 'استراحت کوتاه' : 'Rest & breather'),
          categoryLabel: isFa ? 'استراحت' : 'Rest',
          categoryKind: 'rest',
          scheduledDate: todayIsoStr,
          startTime: formatMinutesToHHMM(rStart),
          endTime: formatMinutesToHHMM(rStart + restDur),
          durationMinutes: restDur,
          protected: false,
          included: true,
          reason: isFa ? 'حفظ ریتم و جلوگیری از خستگی' : 'Sustains focus without burnout',
        });
      }
    }
  }

  return withRhythm;
}

/**
 * Validates edited Adjusted Day blocks against protected schedules (classes, medications,
 * hard deadlines, locked tasks), internal overlaps, and daily capacity.
 */
export function validateAdjustedDayPlan(
  blocks: AssistantAdjustedBlock[],
  store: DaylineStore,
  dateIso: string
): AdjustedDayValidationResult {
  const isFa = store.preferences.language === 'fa';
  const warnings: AdjustedDayValidationWarning[] = [];

  const activeBlocks = blocks.filter((b) => b.included !== false);
  const analysis = analyzeAndProposeSchedule({
    dateIso,
    tasks: store.tasks,
    classes: store.classes,
    classExceptions: store.classExceptions,
    medications: store.medications,
    medicationLogs: store.medicationLogs,
    preferences: store.preferences,
    assistantMemory: store.preferences.assistantMemory,
  });

  // Protected intervals already in workspace (excluding task IDs belonging to the block itself)
  const sortedActive = activeBlocks
    .map((b) => ({
      block: b,
      startMin: timeToMinutes(b.startTime),
      endMin: timeToMinutes(b.endTime),
    }))
    .sort((a, b) => a.startMin - b.startMin);

  for (let i = 0; i < sortedActive.length; i += 1) {
    const cur = sortedActive[i];
    if (cur.endMin <= cur.startMin) {
      warnings.push({
        blockId: cur.block.id,
        severity: 'error',
        message: isFa
          ? `زمان پایان «${cur.block.title}» باید بعد از زمان شروع باشد.`
          : `"${cur.block.title}" must end after its start time.`,
      });
      continue;
    }

    // Check against workspace protected blocks
    if (cur.block.action !== 'break' && cur.block.action !== 'flexible' && !cur.block.protected) {
      for (const pSlot of analysis.protectedSlots) {
        if (cur.block.taskId && pSlot.id === cur.block.taskId) continue;
        if (cur.startMin < pSlot.endMinutes && cur.endMin > pSlot.startMinutes) {
          warnings.push({
            blockId: cur.block.id,
            severity: 'error',
            message: isFa
              ? `تداخل «${cur.block.title}» با زمان ثابت «${pSlot.label}» (${formatMinutesToHHMM(pSlot.startMinutes)}–${formatMinutesToHHMM(pSlot.endMinutes)})`
              : `"${cur.block.title}" overlaps fixed "${pSlot.label}" (${formatMinutesToHHMM(pSlot.startMinutes)}–${formatMinutesToHHMM(pSlot.endMinutes)}).`,
          });
          break;
        }
      }
    }

    // Check internal overlap with next enabled block
    const next = sortedActive[i + 1];
    if (next && next.startMin < cur.endMin) {
      warnings.push({
        blockId: next.block.id,
        severity: 'warning',
        message: isFa
          ? `هم‌پوشانی بین «${cur.block.title}» و «${next.block.title}» وجود دارد.`
          : `"${next.block.title}" overlaps "${cur.block.title}".`,
      });
    }
  }

  let focusedMinutes = 0;
  let breakFlexibleMinutes = 0;
  let totalTasks = 0;

  for (const { block, startMin, endMin } of sortedActive) {
    const dur = Math.max(0, endMin - startMin) || block.durationMinutes;
    if (block.categoryKind === 'rest' || block.categoryKind === 'flexible' || block.action === 'break' || block.action === 'flexible') {
      breakFlexibleMinutes += dur;
    } else {
      focusedMinutes += dur;
      totalTasks += 1;
    }
  }

  if (focusedMinutes > store.preferences.dailyCapacityMinutes) {
    warnings.push({
      blockId: '_capacity',
      severity: 'warning',
      message: isFa
        ? `مجموع زمان متمرکز (${focusedMinutes} دقیقه) از ظرفیت روزانه (${store.preferences.dailyCapacityMinutes} دقیقه) بیشتر است.`
        : `Focused workload (${focusedMinutes}m) exceeds your daily capacity (${store.preferences.dailyCapacityMinutes}m).`,
    });
  }

  return {
    valid: !warnings.some((w) => w.severity === 'error'),
    warnings,
    focusedMinutes,
    breakFlexibleMinutes,
    totalTasks,
  };
}

/**
 * Deterministic local Assistant fallback / offline intelligence so every Assistant prompt,
 * schedule analysis, lighter-day adjustment, weekly preview, goal breakdown, and progress summary
 * works cleanly offline or before a Gemini key is configured.
 */
export function generateLocalAssistantReply(
  prompt: string,
  store: DaylineStore,
  todayIsoStr: string,
  nowHHMM = '09:00'
): { reply: string; draft?: AIDraft; structuredCard?: AssistantStructuredCard } {
  const isFa = store.preferences.language === 'fa';
  const lower = prompt.toLowerCase();
  const makeId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Reorganize / Lighter day / Behind schedule / Overdue cleanup
  if (
    lower.includes('reorganize') ||
    lower.includes('lighter') ||
    lower.includes('light') ||
    lower.includes('سبک') ||
    lower.includes('کم‌حجم') ||
    lower.includes('بازچینی') ||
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
      return {
        reply: res.summary,
        structuredCard: {
          kind: 'workload_summary',
          title: isFa ? 'برنامه امروز متعادل است' : 'Today looks balanced',
          subtitle: res.summary,
          dateIso: todayIsoStr,
        },
      };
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

    const adjustedBlocks = buildAdjustedDayBlocksFromDraft(draft, store, todayIsoStr);
    const val = validateAdjustedDayPlan(adjustedBlocks, store, todayIsoStr);

    return {
      reply: res.summary,
      draft,
      structuredCard: {
        kind: 'adjusted_day',
        title: isFa ? 'برنامه بازتنظیم‌شده امروز' : 'Your Adjusted Day',
        subtitle: res.summary,
        draftId: draft.id,
        dateIso: todayIsoStr,
        focusedMinutes: val.focusedMinutes,
        breakFlexibleMinutes: val.breakFlexibleMinutes,
        adjustedBlocks,
      },
    };
  }

  // 2. Plan my week
  if (lower.includes('week') || lower.includes('هفته')) {
    const activeTasks = store.tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status === 'pending');
    const items = [];
    for (let offset = 0; offset < 5; offset += 1) {
      const dayIso = addDaysIso(todayIsoStr, offset);
      const dayTasks = activeTasks.filter((t) => t.scheduledDate === dayIso);
      const mins = dayTasks.reduce((s, t) => s + (t.estimatedMinutes || 30), 0);
      items.push({
        id: `wk-${offset}`,
        title: dayIso,
        subtitle:
          dayTasks.length > 0
            ? dayTasks.slice(0, 2).map((t) => t.title).join(' · ')
            : isFa ? 'ظرفیت باز برای تمرکز یا کارهای عقب‌مانده' : 'Open focus window available',
        meta: `${dayTasks.length} ${isFa ? 'کار' : 'tasks'} · ${mins}m`,
        targetTab: 'calendar' as const,
      });
    }
    return {
      reply: isFa
        ? 'چشم‌انداز ۵ روز آینده را بر اساس ظرفیت و کارهای ثبت‌شده آماده کردم.'
        : 'Here is a balanced 5-day workload preview based on your current tasks and capacity.',
      structuredCard: {
        kind: 'weekly_preview',
        title: isFa ? 'پیشنهاد چیدمان هفته' : 'Weekly Workload Preview',
        subtitle: isFa ? 'توزیع بار کاری و ظرفیت‌های آزاد پیش رو' : 'Upcoming focus blocks and open capacity windows',
        items,
      },
    };
  }

  // 3. Break down a goal / project
  if (lower.includes('break down') || lower.includes('goal') || lower.includes('شکستن') || lower.includes('هدف')) {
    const activeProj = store.projects.find((p) => !p.deletedAt && p.status === 'active');
    const targetTitle = activeProj?.title || (isFa ? 'هدف فعال' : 'Primary Milestone');
    const draft: AIDraft = {
      id: makeId('draft-goal'),
      createdAt: new Date().toISOString(),
      summary: isFa ? `گام‌های پیشنهادی برای پیشبرد «${targetTitle}»` : `Actionable steps to advance "${targetTitle}"`,
      status: 'pending',
      items: [
        {
          id: makeId('g1'),
          action: 'create_task',
          title: isFa ? `تعریف خروجی مشخص برای ${targetTitle}` : `Define concrete milestone outcome for ${targetTitle}`,
          scheduledDate: todayIsoStr,
          estimatedMinutes: 25,
          priority: 'high',
          reason: isFa ? 'گام اول شفاف و کم‌اصطکاک' : 'Clear, low-friction starting step',
          itemStatus: 'pending',
        },
        {
          id: makeId('g2'),
          action: 'create_task',
          title: isFa ? `بلوک تمرکز ۴۵ دقیقه‌ای روی ${targetTitle}` : `45m focused work block on ${targetTitle}`,
          scheduledDate: todayIsoStr,
          estimatedMinutes: 45,
          priority: 'medium',
          reason: isFa ? 'پیشرفت عملی بدون شلوغی' : 'Focused execution window',
          itemStatus: 'pending',
        },
      ],
    };

    return {
      reply: draft.summary,
      draft,
      structuredCard: {
        kind: 'goal_breakdown',
        title: isFa ? 'گام‌های اجرایی هدف' : 'Goal Breakdown',
        subtitle: draft.summary,
        draftId: draft.id,
        items: draft.items.map((it) => ({
          id: it.id,
          title: it.title,
          subtitle: it.reason,
          meta: `${it.estimatedMinutes}m`,
          priority: it.priority,
        })),
      },
    };
  }

  // 4. Plan my day / schedule / optimize / prioritize / brain dump
  if (
    lower.includes('plan') ||
    lower.includes('schedule') ||
    lower.includes('prioritize') ||
    lower.includes('brain dump') ||
    lower.includes('برنامه') ||
    lower.includes('زمان') ||
    lower.includes('اولویت') ||
    lower.includes('تخلیه')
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
          ? `یک برنامه متمرکز و متعادل برای امروز با حفظ کلاس‌ها و استراحت آماده است.`
          : `A focused and balanced plan for today around your protected blocks.`,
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
      const adjustedBlocks = buildAdjustedDayBlocksFromDraft(draft, store, todayIsoStr);
      const val = validateAdjustedDayPlan(adjustedBlocks, store, todayIsoStr);

      return {
        reply: isFa
          ? 'برنامه پیشنهادی امروز را بر اساس اوج تمرکز و بلوک‌های ثابت آماده کردم؛ می‌توانید قبل از اعمال آن را ویرایش کنید.'
          : 'Here is a balanced schedule for today that protects your fixed commitments and breathing room.',
        draft,
        structuredCard: {
          kind: 'adjusted_day',
          title: isFa ? 'برنامه پیشنهادی امروز' : 'Your Adjusted Day',
          subtitle: isFa ? 'چیدمان متعادل و متمرکز برای امروز.' : 'A focused and balanced plan for today.',
          draftId: draft.id,
          dateIso: todayIsoStr,
          focusedMinutes: val.focusedMinutes,
          breakFlexibleMinutes: val.breakFlexibleMinutes,
          adjustedBlocks,
        },
      };
    }

    const insights = generateCoachInsights(store, todayIsoStr, store.preferences.language);
    return {
      reply: isFa
        ? `ظرفیت آزاد امروز: ${analysis.availableMinutes} دقیقه. بلوک‌های ثابت (کلاس‌ها، داروها و کارهای قفل‌شده) کاملاً حفظ شده‌اند.`
        : `Free capacity today: ${analysis.availableMinutes} min. Your protected classes, medications, and fixed items are preserved.`,
      structuredCard: insights.length
        ? {
            kind: 'priority_list',
            title: isFa ? 'اولویت‌ها و وضعیت امروز' : 'Today Priorities & Capacity',
            items: insights.map((ins) => ({
              id: ins.id,
              title: ins.title,
              subtitle: ins.message,
              targetTab: 'today',
            })),
          }
        : undefined,
    };
  }

  // 5. Review progress / analytics / default check-in
  const insights = generateCoachInsights(store, todayIsoStr, store.preferences.language);
  const summary = computeAnalyticsSummary(store, addDaysIso(todayIsoStr, -14), todayIsoStr);
  const replyHeader = isFa
    ? `خلاصه ۱۴ روز اخیر: ${summary.completedTasks} کار انجام‌شده (${summary.completionRate}٪ نرخ تکمیل) و ${summary.focusMinutes} دقیقه تمرکز عمیق.`
    : `Last 14 days: ${summary.completedTasks} completed tasks (${summary.completionRate}% completion rate) and ${summary.focusMinutes} min of deep focus.`;

  return {
    reply: replyHeader,
    structuredCard: {
      kind: 'progress_chart',
      title: isFa ? 'گزارش پیشرفت ۱۴ روزه' : '14-Day Progress Summary',
      subtitle: insights[0]?.message,
      metrics: [
        {
          label: isFa ? 'نرخ تکمیل' : 'Completion rate',
          value: `${summary.completionRate}%`,
          percent: summary.completionRate,
          tone: summary.completionRate >= 70 ? 'success' : 'primary',
        },
        {
          label: isFa ? 'کارهای انجام‌شده' : 'Completed tasks',
          value: `${summary.completedTasks}`,
          tone: 'primary',
        },
        {
          label: isFa ? 'دقیقه تمرکز' : 'Deep focus',
          value: `${summary.focusMinutes}m`,
          tone: 'neutral',
        },
      ],
      items: insights.slice(0, 3).map((ins) => ({
        id: ins.id,
        title: ins.title,
        subtitle: ins.message,
      })),
    },
  };
}
