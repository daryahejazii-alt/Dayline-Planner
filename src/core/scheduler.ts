import type {
  AssistantMemory,
  ClassException,
  ClassSchedule,
  Medication,
  MedicationLog,
  Task,
  UserPreferences,
} from '../schema/dayline';
import { addDaysIso } from './calendar';
import {
  formatMinutesToHHMM,
  projectClassesForDateRange,
  projectMedicationDosesForDate,
  timeToMinutes,
} from './planner';

export interface ProtectedTimeSlot {
  id: string;
  label: string;
  domain: 'class' | 'medication' | 'appointment' | 'locked_task' | 'hard_deadline';
  startMinutes: number;
  endMinutes: number;
}

export interface ScheduleProposalItem {
  taskId: string;
  title: string;
  previousStartTime: string | null;
  previousEndTime: string | null;
  proposedStartTime: string;
  proposedEndTime: string;
  durationMinutes: number;
  reason: string;
}

export interface WorkloadAnalysis {
  dateIso: string;
  availableMinutes: number;
  protectedMinutes: number;
  scheduledTaskMinutes: number;
  unscheduledTaskMinutes: number;
  totalRequiredMinutes: number;
  overloadedMinutes: number;
  overloaded: boolean;
  protectedSlots: ProtectedTimeSlot[];
  proposals: ScheduleProposalItem[];
  unfitTaskIds: string[];
}

export type AdaptiveRescheduleMode = 'lighter_day' | 'behind_schedule' | 'overdue_cleanup';

export interface AdaptiveRescheduleChange {
  taskId: string;
  title: string;
  action: 'move_tomorrow' | 'reschedule_today' | 'move_inbox';
  fromDate: string | null;
  toDate: string | null;
  proposedStartTime: string | null;
  proposedEndTime: string | null;
  reason: string;
}

export interface AdaptiveRescheduleProposal {
  mode: AdaptiveRescheduleMode;
  summary: string;
  changes: AdaptiveRescheduleChange[];
}

const PRIORITY_SCORE: Record<string, number> = {
  urgent: 400,
  high: 300,
  medium: 200,
  low: 100,
  none: 50,
};

function isTaskImmutable(t: Task): boolean {
  return Boolean(
    t.protected ||
    t.kind === 'appointment' ||
    t.isHardDeadline ||
    t.status !== 'pending'
  );
}

/**
 * Deterministic Smart Scheduler & Workload Analyzer.
 * Strictly treats Classes, Medication doses, Fixed Appointments, Hard Deadlines,
 * and Protected tasks as immutable. Respects working hours, break buffers, and prerequisite DAG order.
 */
export function analyzeAndProposeSchedule(params: {
  dateIso: string;
  nowHHMM?: string;
  tasks: Task[];
  classes: ClassSchedule[];
  classExceptions: ClassException[];
  medications: Medication[];
  medicationLogs: MedicationLog[];
  preferences: Pick<
    UserPreferences,
    'workStartHour' | 'workEndHour' | 'dailyCapacityMinutes' | 'breakMinutesBetweenTasks'
  >;
  assistantMemory?: Pick<AssistantMemory, 'peakFocusWindow'>;
}): WorkloadAnalysis {
  const {
    dateIso,
    nowHHMM = '00:00',
    tasks,
    classes,
    classExceptions,
    medications,
    medicationLogs,
    preferences,
    assistantMemory,
  } = params;

  const workStart = Math.max(0, Math.min(22, preferences.workStartHour)) * 60;
  const workEnd = Math.max(workStart + 60, Math.min(24 * 60, preferences.workEndHour * 60));
  const buffer = Math.max(0, Math.min(60, preferences.breakMinutesBetweenTasks ?? 10));

  const activeTasks = tasks.filter((t) => !t.deletedAt && !t.archivedAt);
  const dayTasks = activeTasks.filter((t) => t.scheduledDate === dateIso);

  const protectedSlots: ProtectedTimeSlot[] = [];

  // 1. Classes on this date (immutable unless cancelled/holiday)
  const projectedClasses = projectClassesForDateRange(classes, classExceptions, dateIso, dateIso);
  for (const cls of projectedClasses) {
    if (cls.cancelled) continue;
    const s = timeToMinutes(cls.startTime);
    const e = timeToMinutes(cls.endTime);
    if (e > s) {
      protectedSlots.push({
        id: cls.occurrenceId,
        label: cls.title,
        domain: 'class',
        startMinutes: s,
        endMinutes: e,
      });
    }
  }

  // 2. Active Medication windows (15-min protected adherence window)
  const doses = projectMedicationDosesForDate(medications, medicationLogs, dateIso, dateIso, nowHHMM);
  for (const dose of doses) {
    const s = timeToMinutes(dose.scheduledTime);
    protectedSlots.push({
      id: dose.doseKey,
      label: dose.medication.name,
      domain: 'medication',
      startMinutes: s,
      endMinutes: Math.min(24 * 60, s + 15),
    });
  }

  // 3. Immutable tasks (locked, fixed appointments, hard deadlines with fixed time, completed tasks with time)
  for (const t of dayTasks) {
    if (!t.startTime) continue;
    if (isTaskImmutable(t)) {
      const s = timeToMinutes(t.startTime);
      const dur = Math.max(15, t.estimatedMinutes || 30);
      const e = t.endTime ? Math.max(s + 15, timeToMinutes(t.endTime)) : Math.min(24 * 60, s + dur);
      protectedSlots.push({
        id: t.id,
        label: t.title,
        domain: t.kind === 'appointment' ? 'appointment' : t.isHardDeadline ? 'hard_deadline' : 'locked_task',
        startMinutes: s,
        endMinutes: e,
      });
    }
  }

  protectedSlots.sort((a, b) => a.startMinutes - b.startMinutes);

  // Merge protected busy intervals
  const busy: Array<{ start: number; end: number }> = protectedSlots.map((p) => ({
    start: Math.max(workStart, p.startMinutes),
    end: Math.min(workEnd, p.endMinutes),
  }));

  const protectedMinutes = protectedSlots.reduce(
    (sum, s) => sum + Math.max(0, Math.min(workEnd, s.endMinutes) - Math.max(workStart, s.startMinutes)),
    0
  );

  // Flexible pending tasks for today (exclude pure quick notes)
  const flexibleTasks = dayTasks
    .filter((t) => t.status === 'pending' && t.kind !== 'note' && !isTaskImmutable(t))
    .slice();

  // Respect dependency DAG depth + priority + Main Three + deadline proximity
  const taskById = new Map(activeTasks.map((t) => [t.id, t]));
  const depthMemo = new Map<string, number>();
  const getDepth = (id: string, seen = new Set<string>()): number => {
    if (depthMemo.has(id)) return depthMemo.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const tk = taskById.get(id);
    if (!tk || !tk.blockedByIds?.length) {
      depthMemo.set(id, 0);
      return 0;
    }
    let maxD = 0;
    for (const bid of tk.blockedByIds) {
      const bTask = taskById.get(bid);
      if (bTask && bTask.status === 'pending') {
        maxD = Math.max(maxD, 1 + getDepth(bid, seen));
      }
    }
    depthMemo.set(id, maxD);
    return maxD;
  };

  flexibleTasks.sort((a, b) => {
    const da = getDepth(a.id);
    const db = getDepth(b.id);
    if (da !== db) return da - db; // Prerequisites come first
    if (a.isMainThree !== b.isMainThree) return a.isMainThree ? -1 : 1;
    const pa = PRIORITY_SCORE[a.priority] ?? 200;
    const pb = PRIORITY_SCORE[b.priority] ?? 200;
    if (pa !== pb) return pb - pa;
    if (a.deadline && b.deadline && a.deadline !== b.deadline) return a.deadline.localeCompare(b.deadline);
    if (a.deadline && !b.deadline) return -1;
    if (!a.deadline && b.deadline) return 1;
    return a.sortOrder - b.sortOrder;
  });

  const proposals: ScheduleProposalItem[] = [];
  const unfitTaskIds: string[] = [];

  const fitsSlot = (start: number, end: number): boolean => {
    for (const b of busy) {
      if (start < b.end && end > b.start) return false;
    }
    return true;
  };

  // First keep existing non-overlapping flexible timed tasks if user already placed them cleanly
  const unplaced: Task[] = [];
  for (const t of flexibleTasks) {
    if (t.startTime) {
      const s = timeToMinutes(t.startTime);
      const dur = Math.max(15, t.estimatedMinutes || 30);
      const e = t.endTime ? Math.max(s + 15, timeToMinutes(t.endTime)) : s + dur;
      if (s >= workStart && e <= workEnd && fitsSlot(s, e)) {
        busy.push({ start: s, end: Math.min(workEnd, e + buffer) });
        continue;
      }
    }
    unplaced.push(t);
  }

  // Peak focus preference window start
  const peakStartMap: Record<NonNullable<AssistantMemory['peakFocusWindow']>, number> = {
    morning: Math.max(workStart, 8 * 60),
    midday: Math.max(workStart, 11 * 60),
    afternoon: Math.max(workStart, 13 * 60 + 30),
    evening: Math.max(workStart, 17 * 60),
  };
  const preferredFocusStart = assistantMemory?.peakFocusWindow
    ? peakStartMap[assistantMemory.peakFocusWindow]
    : workStart;

  const availableMinutes = Math.max(0, Math.min(preferences.dailyCapacityMinutes, workEnd - workStart) - protectedMinutes);
  // Leave ~10% breathing room for unexpected friction when auto-packing unplaced tasks
  const breathingCapMinutes = Math.max(60, Math.round(availableMinutes * 0.92));
  let allocatedFlexMinutes = dayTasks
    .filter((t) => t.startTime && t.status === 'pending' && !isTaskImmutable(t))
    .reduce((s, t) => s + (t.estimatedMinutes || 30), 0);

  for (const t of unplaced) {
    const dur = Math.max(15, Math.min(240, t.estimatedMinutes || 30));
    const isHighFocus = t.isMainThree || t.priority === 'urgent' || t.priority === 'high';
    if (!isHighFocus && allocatedFlexMinutes + dur > breathingCapMinutes && unplaced.length > 2) {
      unfitTaskIds.push(t.id);
      continue;
    }

    let placedStart: number | null = null;
    if (isHighFocus && preferredFocusStart + dur <= workEnd) {
      for (let cursor = preferredFocusStart; cursor + dur <= workEnd; cursor += 15) {
        if (fitsSlot(cursor, cursor + dur)) {
          placedStart = cursor;
          break;
        }
      }
    }
    if (placedStart === null) {
      for (let cursor = workStart; cursor + dur <= workEnd; cursor += 15) {
        if (fitsSlot(cursor, cursor + dur)) {
          placedStart = cursor;
          break;
        }
      }
    }

    if (placedStart === null) {
      unfitTaskIds.push(t.id);
    } else {
      const placedEnd = placedStart + dur;
      allocatedFlexMinutes += dur;
      busy.push({ start: placedStart, end: Math.min(workEnd, placedEnd + buffer) });
      proposals.push({
        taskId: t.id,
        title: t.title,
        previousStartTime: t.startTime,
        previousEndTime: t.endTime,
        proposedStartTime: formatMinutesToHHMM(placedStart),
        proposedEndTime: formatMinutesToHHMM(placedEnd),
        durationMinutes: dur,
        reason: t.isMainThree
          ? 'Main Three priority placed in open focus window'
          : (t.blockedByIds?.length ?? 0) > 0
            ? 'Ordered after prerequisite tasks'
            : 'Placed in conflict-free window with breathing-room buffer',
      });
    }
  }

  const scheduledTaskMinutes = dayTasks
    .filter((t) => t.startTime && t.status === 'pending' && !isTaskImmutable(t))
    .reduce((s, t) => s + (t.estimatedMinutes || 30), 0);
  const unscheduledTaskMinutes = dayTasks
    .filter((t) => !t.startTime && t.kind !== 'note' && t.status === 'pending')
    .reduce((s, t) => s + (t.estimatedMinutes || 30), 0);
  const totalRequiredMinutes = scheduledTaskMinutes + unscheduledTaskMinutes;
  const overloadedMinutes = Math.max(0, totalRequiredMinutes - availableMinutes);

  return {
    dateIso,
    availableMinutes,
    protectedMinutes,
    scheduledTaskMinutes,
    unscheduledTaskMinutes,
    totalRequiredMinutes,
    overloadedMinutes,
    overloaded: overloadedMinutes > 0 || unfitTaskIds.length > 0,
    protectedSlots,
    proposals,
    unfitTaskIds,
  };
}

/**
 * Generates adaptive recovery & workload balancing proposals without altering protected blocks
 * (Classes, Medications, Appointments, Hard Deadlines, Locked tasks stay untouched).
 */
export function proposeAdaptiveReschedule(params: {
  mode: AdaptiveRescheduleMode;
  dateIso: string;
  nowHHMM?: string;
  tasks: Task[];
  classes: ClassSchedule[];
  classExceptions: ClassException[];
  medications: Medication[];
  medicationLogs: MedicationLog[];
  preferences: Pick<
    UserPreferences,
    'workStartHour' | 'workEndHour' | 'dailyCapacityMinutes' | 'breakMinutesBetweenTasks' | 'language'
  >;
}): AdaptiveRescheduleProposal {
  const {
    mode,
    dateIso,
    nowHHMM = '09:00',
    tasks,
    classes,
    classExceptions,
    medications,
    medicationLogs,
    preferences,
  } = params;
  const isFa = preferences.language === 'fa';
  const tomorrow = addDaysIso(dateIso, 1);
  const active = tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status === 'pending' && t.kind !== 'note');

  if (mode === 'overdue_cleanup') {
    const overdue = active
      .filter((t) => t.scheduledDate && t.scheduledDate < dateIso && !isTaskImmutable(t))
      .sort((a, b) => (PRIORITY_SCORE[b.priority] ?? 200) - (PRIORITY_SCORE[a.priority] ?? 200));

    const changes: AdaptiveRescheduleChange[] = overdue.slice(0, 6).map((t, idx) => {
      const keepUrgent = idx < 3 && (t.priority === 'urgent' || t.priority === 'high' || t.isMainThree);
      return {
        taskId: t.id,
        title: t.title,
        action: keepUrgent ? 'reschedule_today' : 'move_tomorrow',
        fromDate: t.scheduledDate,
        toDate: keepUrgent ? dateIso : tomorrow,
        proposedStartTime: null,
        proposedEndTime: null,
        reason: keepUrgent
          ? isFa ? 'اولویت بالا: انتقال به برنامه امروز' : 'High-priority overdue item moved to today'
          : isFa ? 'پاک‌سازی بار معوق: انتقال بدون فشار به فردا' : 'Deferred cleanly to tomorrow to keep today sustainable',
      };
    });

    return {
      mode,
      summary: changes.length === 0
        ? (isFa ? 'هیچ کار معوق انعطاف‌پذیری پیدا نشد.' : 'No flexible overdue items need triage.')
        : (isFa ? `${changes.length} کار معوق برای بازتنظیم بدون فشار آماده شد.` : `Prepared clean recovery plan for ${changes.length} overdue tasks.`),
      changes,
    };
  }

  if (mode === 'lighter_day') {
    const todayFlex = active
      .filter((t) => t.scheduledDate === dateIso && !isTaskImmutable(t) && !t.isMainThree)
      .sort((a, b) => (PRIORITY_SCORE[a.priority] ?? 200) - (PRIORITY_SCORE[b.priority] ?? 200));
    // Move lower-priority half (at least 1, up to 4) to tomorrow
    const moveCount = Math.min(4, Math.max(todayFlex.length > 1 ? 1 : 0, Math.ceil(todayFlex.length * 0.45)));
    const targets = todayFlex.slice(0, moveCount);
    const changes: AdaptiveRescheduleChange[] = targets.map((t) => ({
      taskId: t.id,
      title: t.title,
      action: 'move_tomorrow',
      fromDate: t.scheduledDate,
      toDate: tomorrow,
      proposedStartTime: null,
      proposedEndTime: null,
      reason: isFa
        ? 'انتقال به فردا برای ایجاد فضای تنفس در برنامه امروز'
        : 'Shifted to tomorrow to create breathing room today',
    }));

    return {
      mode,
      summary: changes.length === 0
        ? (isFa ? 'فقط کارهای ضروری یا قفل‌شده در برنامه امروز باقی مانده‌اند.' : 'Only core Main Three or protected items remain today.')
        : (isFa ? `پیشنهاد انتقال ${changes.length} کار سبک‌تر به فردا.` : `Suggested deferring ${changes.length} flexible items to tomorrow for a lighter day.`),
      changes,
    };
  }

  // 'behind_schedule': re-slot remaining today tasks starting after current time
  const nowMin = Math.max(preferences.workStartHour * 60, timeToMinutes(nowHHMM) + 15);
  const effectiveStartHour = Math.min(22, Math.floor(nowMin / 60));
  const analysis = analyzeAndProposeSchedule({
    dateIso,
    nowHHMM,
    tasks: active.map((t) =>
      t.scheduledDate === dateIso && !isTaskImmutable(t) && t.startTime && timeToMinutes(t.startTime) < nowMin
        ? { ...t, startTime: null, endTime: null }
        : t
    ),
    classes,
    classExceptions,
    medications,
    medicationLogs,
    preferences: {
      ...preferences,
      workStartHour: effectiveStartHour,
    },
  });

  const changes: AdaptiveRescheduleChange[] = [
    ...analysis.proposals.map((p) => ({
      taskId: p.taskId,
      title: p.title,
      action: 'reschedule_today' as const,
      fromDate: dateIso,
      toDate: dateIso,
      proposedStartTime: p.proposedStartTime,
      proposedEndTime: p.proposedEndTime,
      reason: isFa ? `زمان‌بندی مجدد برای باقی‌مانده روز (${p.proposedStartTime})` : `Re-slotted cleanly into remaining day (${p.proposedStartTime})`,
    })),
    ...analysis.unfitTaskIds.slice(0, 4).map((id) => {
      const t = active.find((x) => x.id === id);
      return {
        taskId: id,
        title: t?.title ?? 'Task',
        action: 'move_tomorrow' as const,
        fromDate: dateIso,
        toDate: tomorrow,
        proposedStartTime: null,
        proposedEndTime: null,
        reason: isFa ? 'زمان باقی‌مانده امروز پر است؛ انتقال به فردا' : 'Remaining hours today are full; shifted to tomorrow',
      };
    }),
  ];

  return {
    mode,
    summary: changes.length === 0
      ? (isFa ? 'برنامه باقی‌مانده امروز تداخلی ندارد.' : 'Remaining schedule today has no slipping blocks.')
      : (isFa ? `بازچینی ${changes.length} کار برای بازیابی آرام باقی‌مانده روز.` : `Rebalanced ${changes.length} tasks around your remaining hours today.`),
    changes,
  };
}
