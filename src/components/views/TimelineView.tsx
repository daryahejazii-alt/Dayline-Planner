import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  Lock,
  PenTool,
  Pill,
  Plus,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { addDaysIso, formatDateLabel, formatDigits, formatDualDate, todayIso } from '../../core/calendar';
import {
  buildHourlyTimeline,
  formatCurrencyAmount,
  formatMinutesToHHMM,
  projectClassesForDateRange,
  projectMedicationDosesForDate,
  timeToMinutes,
} from '../../core/planner';
import { analyzeAndProposeSchedule } from '../../core/scheduler';
import { getTranslations } from '../../i18n/translations';
import type { Task } from '../../schema/dayline';

const PX_PER_HOUR = 72;
const PX_PER_MINUTE = PX_PER_HOUR / 60;
const SNAP_MINUTES = 15;

interface CreateDragState {
  pointerId: number;
  anchorMin: number;
  currentMin: number;
  startY: number;
  hasDragged: boolean;
}

interface MoveDragState {
  pointerId: number;
  task: Task;
  originalStartMin: number;
  duration: number;
  pointerOffsetMin: number;
  previewStartMin: number;
  startY: number;
  hasMoved: boolean;
}

interface ResizeDragState {
  pointerId: number;
  task: Task;
  startMin: number;
  originalEndMin: number;
  previewEndMin: number;
  startY: number;
  hasMoved: boolean;
}

interface TouchHoldState {
  pointerId: number;
  startX: number;
  startY: number;
  anchorMin: number;
  timerId: number;
}

function snapMinutes(rawMin: number, minBound: number, maxBound: number): number {
  const snapped = Math.round(rawMin / SNAP_MINUTES) * SNAP_MINUTES;
  return Math.max(minBound, Math.min(maxBound, snapped));
}

export interface TimelineViewProps {
  embedded?: boolean;
  embeddedDate?: string;
  onDateChange?: (iso: string) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  embedded = false,
  embeddedDate,
  onDateChange,
}) => {
  const {
    store,
    setTaskStatus,
    updateTask,
    setSelectedTaskId,
    openDetail,
    openQuickAddWithDefaults,
    applySmartScheduleProposals,
    logMedicationDose,
  } = useDayline();

  const [localDate, setLocalDate] = useState(todayIso());
  const selectedDate = embeddedDate ?? localDate;
  const setSelectedDate = useCallback(
    (next: string | ((prev: string) => string)) => {
      const resolved = typeof next === 'function' ? next(selectedDate) : next;
      setLocalDate(resolved);
      onDateChange?.(resolved);
    },
    [onDateChange, selectedDate]
  );
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const [drawMode, setDrawMode] = useState(false);

  const [createDrag, setCreateDrag] = useState<CreateDragState | null>(null);
  const [moveDrag, setMoveDrag] = useState<MoveDragState | null>(null);
  const [resizeDrag, setResizeDrag] = useState<ResizeDragState | null>(null);
  const [dropPreview, setDropPreview] = useState<{ min: number; duration: number } | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const touchHoldRef = useRef<TouchHoldState | null>(null);
  const suppressClickRef = useRef<number>(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const startHour = store?.preferences.workStartHour ?? 6;
  const endHour = Math.max(startHour + 1, store?.preferences.workEndHour ?? 23);
  const totalHeight = (endHour - startHour) * PX_PER_HOUR;
  const windowStartMin = startHour * 60;
  const windowEndMin = endHour * 60;

  const clientYToMinutes = useCallback(
    (clientY: number): number => {
      const el = canvasRef.current;
      if (!el) return windowStartMin;
      const rect = el.getBoundingClientRect();
      const relY = Math.max(0, Math.min(totalHeight, clientY - rect.top));
      return snapMinutes(windowStartMin + relY / PX_PER_MINUTE, windowStartMin, windowEndMin);
    },
    [totalHeight, windowStartMin, windowEndMin]
  );

  const cancelTouchHold = useCallback(() => {
    if (touchHoldRef.current) {
      window.clearTimeout(touchHoldRef.current.timerId);
      touchHoldRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!createDrag && !moveDrag && !resizeDrag) return;

    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';

    const onPointerMove = (e: PointerEvent) => {
      if (createDrag && e.pointerId === createDrag.pointerId) {
        const nextMin = clientYToMinutes(e.clientY);
        const moved = createDrag.hasDragged || Math.abs(e.clientY - createDrag.startY) > 6;
        setCreateDrag((prev) =>
          prev && prev.pointerId === e.pointerId ? { ...prev, currentMin: nextMin, hasDragged: moved } : prev
        );
      } else if (moveDrag && e.pointerId === moveDrag.pointerId) {
        const pointerMin = clientYToMinutes(e.clientY);
        const maxStart = Math.max(windowStartMin, windowEndMin - moveDrag.duration);
        const rawStart = pointerMin - moveDrag.pointerOffsetMin;
        const nextStart = snapMinutes(rawStart, windowStartMin, maxStart);
        const moved = moveDrag.hasMoved || Math.abs(e.clientY - moveDrag.startY) > 5;
        setMoveDrag((prev) =>
          prev && prev.pointerId === e.pointerId ? { ...prev, previewStartMin: nextStart, hasMoved: moved } : prev
        );
      } else if (resizeDrag && e.pointerId === resizeDrag.pointerId) {
        const pointerMin = clientYToMinutes(e.clientY);
        const minEnd = Math.min(windowEndMin, resizeDrag.startMin + SNAP_MINUTES);
        const nextEnd = snapMinutes(pointerMin, minEnd, windowEndMin);
        const moved = resizeDrag.hasMoved || Math.abs(e.clientY - resizeDrag.startY) > 4;
        setResizeDrag((prev) =>
          prev && prev.pointerId === e.pointerId ? { ...prev, previewEndMin: nextEnd, hasMoved: moved } : prev
        );
      }
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      const isCancel = e.type === 'pointercancel';

      if (createDrag && e.pointerId === createDrag.pointerId) {
        if (!isCancel) {
          let boxStart: number;
          let boxEnd: number;
          if (createDrag.hasDragged && createDrag.currentMin !== createDrag.anchorMin) {
            boxStart = Math.min(createDrag.anchorMin, createDrag.currentMin);
            boxEnd = Math.max(createDrag.anchorMin, createDrag.currentMin);
            if (boxEnd - boxStart < SNAP_MINUTES) {
              boxEnd = Math.min(windowEndMin, boxStart + SNAP_MINUTES);
            }
          } else {
            boxStart = Math.min(createDrag.anchorMin, windowEndMin - 30);
            boxEnd = Math.min(windowEndMin, boxStart + 60);
          }
          openQuickAddWithDefaults({
            scheduledDate: selectedDate,
            startTime: formatMinutesToHHMM(boxStart),
            endTime: formatMinutesToHHMM(boxEnd),
            estimatedMinutes: Math.max(SNAP_MINUTES, boxEnd - boxStart),
          });
        }
        setCreateDrag(null);
      }

      if (moveDrag && e.pointerId === moveDrag.pointerId) {
        if (!isCancel && moveDrag.hasMoved) {
          suppressClickRef.current = Date.now() + 250;
          if (moveDrag.previewStartMin !== moveDrag.originalStartMin) {
            const nextEnd = Math.min(24 * 60, moveDrag.previewStartMin + moveDrag.duration);
            updateTask(moveDrag.task.id, {
              scheduledDate: selectedDate,
              startTime: formatMinutesToHHMM(moveDrag.previewStartMin),
              endTime: formatMinutesToHHMM(nextEnd),
            });
          }
        }
        setMoveDrag(null);
      }

      if (resizeDrag && e.pointerId === resizeDrag.pointerId) {
        if (!isCancel && resizeDrag.hasMoved) {
          suppressClickRef.current = Date.now() + 250;
          if (resizeDrag.previewEndMin !== resizeDrag.originalEndMin) {
            const newDur = Math.max(SNAP_MINUTES, resizeDrag.previewEndMin - resizeDrag.startMin);
            updateTask(resizeDrag.task.id, {
              endTime: formatMinutesToHHMM(resizeDrag.previewEndMin),
              estimatedMinutes: newDur,
            });
          }
        }
        setResizeDrag(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUpOrCancel);
    window.addEventListener('pointercancel', onPointerUpOrCancel);
    return () => {
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
    };
  }, [
    createDrag,
    moveDrag,
    resizeDrag,
    clientYToMinutes,
    windowStartMin,
    windowEndMin,
    selectedDate,
    openQuickAddWithDefaults,
    updateTask,
  ]);

  useEffect(() => () => cancelTouchHold(), [cancelTouchHold]);

  const timeline = useMemo(() => {
    if (!store) return null;
    return buildHourlyTimeline(store.tasks, selectedDate, startHour, endHour);
  }, [store, selectedDate, startHour, endHour]);

  const projectedClasses = useMemo(() => {
    if (!store) return [];
    return projectClassesForDateRange(store.classes, store.classExceptions, selectedDate, selectedDate).filter(
      (c) => !c.cancelled
    );
  }, [store, selectedDate]);

  const effectiveGaps = useMemo(() => {
    if (!timeline) return [];
    let gaps = timeline.gaps.map((g) => ({ ...g }));
    for (const cls of projectedClasses) {
      const cStart = Math.max(windowStartMin, timeToMinutes(cls.startTime));
      const cEnd = Math.min(windowEndMin, timeToMinutes(cls.endTime));
      if (cEnd <= cStart) continue;
      const next: typeof gaps = [];
      for (const g of gaps) {
        if (cEnd <= g.startMinutes || cStart >= g.endMinutes) {
          next.push(g);
        } else {
          if (cStart > g.startMinutes) {
            next.push({
              startMinutes: g.startMinutes,
              endMinutes: cStart,
              durationMinutes: cStart - g.startMinutes,
            });
          }
          if (cEnd < g.endMinutes) {
            next.push({
              startMinutes: cEnd,
              endMinutes: g.endMinutes,
              durationMinutes: g.endMinutes - cEnd,
            });
          }
        }
      }
      gaps = next;
    }
    return gaps.filter((g) => g.durationMinutes >= 45);
  }, [timeline, projectedClasses, windowStartMin, windowEndMin]);

  const projectedMeds = useMemo(() => {
    if (!store) return [];
    return projectMedicationDosesForDate(
      store.medications,
      store.medicationLogs,
      selectedDate,
      todayIso(),
      formatMinutesToHHMM(nowMinutes)
    );
  }, [store, selectedDate, nowMinutes]);

  const dueBills = useMemo(() => {
    if (!store) return [];
    return store.moneyEntries.filter(
      (m) => !m.deletedAt && (m.dueDate === selectedDate || (m.kind === 'scheduled' && m.date === selectedDate))
    );
  }, [store, selectedDate]);

  if (!store || !timeline) return null;
  const prefs = store.preferences;
  const lang = prefs.language;
  const t = getTranslations(lang).timeline;
  const taskTr = getTranslations(lang).taskRow;
  const digits = prefs.digitStyle;
  const today = todayIso();
  const isToday = selectedDate === today;

  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);
  const dual = formatDualDate(selectedDate, prefs.primaryCalendar, digits, lang);

  const getBlockAccent = (task: Task): string => {
    if (task.status === 'done') return 'var(--dl-success)';
    const proj = store.projects.find((p) => p.id === task.projectId && !p.deletedAt);
    if (proj?.color) return proj.color;
    if (task.priority === 'urgent') return 'var(--dl-danger)';
    if (task.priority === 'high') return prefs.accentColor || '#142D50';
    if (task.priority === 'medium') return '#27466B';
    return '#64748B';
  };

  const slotTaskIntoNextGap = (task: Task) => {
    const dur = Math.max(30, task.estimatedMinutes || 30);
    const matchingGap = timeline.gaps.find((g) => g.durationMinutes >= dur) ?? timeline.gaps[0];
    const startMin = matchingGap ? matchingGap.startMinutes : Math.max(windowStartMin, 9 * 60);
    const endMin = Math.min(24 * 60, startMin + dur);
    updateTask(task.id, {
      scheduledDate: selectedDate,
      startTime: formatMinutesToHHMM(startMin),
      endTime: formatMinutesToHHMM(endMin),
    });
  };

  const handleAutoSlotDay = () => {
    const analysis = analyzeAndProposeSchedule({
      dateIso: selectedDate,
      nowHHMM: formatMinutesToHHMM(nowMinutes),
      tasks: store.tasks,
      classes: store.classes,
      classExceptions: store.classExceptions,
      medications: store.medications,
      medicationLogs: store.medicationLogs,
      preferences: {
        workStartHour: prefs.workStartHour,
        workEndHour: prefs.workEndHour,
        dailyCapacityMinutes: prefs.dailyCapacityMinutes,
        breakMinutesBetweenTasks: prefs.breakMinutesBetweenTasks,
      },
    });
    if (analysis.proposals.length > 0) {
      applySmartScheduleProposals(analysis.proposals, selectedDate);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-block-interactive]')) return;

    const anchorMin = clientYToMinutes(e.clientY);

    if (e.pointerType === 'touch' && !drawMode) {
      cancelTouchHold();
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const timerId = window.setTimeout(() => {
        touchHoldRef.current = null;
        if (navigator.vibrate) navigator.vibrate(15);
        setCreateDrag({
          pointerId,
          anchorMin,
          currentMin: Math.min(windowEndMin, anchorMin + 30),
          startY,
          hasDragged: true,
        });
      }, 180);
      touchHoldRef.current = { pointerId, startX, startY, anchorMin, timerId };
      return;
    }

    setCreateDrag({
      pointerId: e.pointerId,
      anchorMin,
      currentMin: anchorMin,
      startY: e.clientY,
      hasDragged: false,
    });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const hold = touchHoldRef.current;
    if (hold && e.pointerId === hold.pointerId) {
      if (Math.hypot(e.clientX - hold.startX, e.clientY - hold.startY) > 8) {
        cancelTouchHold();
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const hold = touchHoldRef.current;
    if (hold && e.pointerId === hold.pointerId) {
      const moved = Math.hypot(e.clientX - hold.startX, e.clientY - hold.startY) > 8;
      cancelTouchHold();
      if (!moved) {
        const boxStart = Math.min(hold.anchorMin, windowEndMin - 30);
        const boxEnd = Math.min(windowEndMin, boxStart + 60);
        openQuickAddWithDefaults({
          scheduledDate: selectedDate,
          startTime: formatMinutesToHHMM(boxStart),
          endTime: formatMinutesToHHMM(boxEnd),
          estimatedMinutes: Math.max(SNAP_MINUTES, boxEnd - boxStart),
        });
      }
    }
  };

  const startBlockMove = (
    e: React.PointerEvent,
    task: Task,
    blockStartMin: number,
    blockDuration: number,
    immediate: boolean
  ) => {
    if (e.button !== 0) return;
    if (task.protected || task.kind === 'appointment' || task.isHardDeadline) return;
    if (!immediate && e.pointerType === 'touch') return;
    e.stopPropagation();
    if (immediate) e.preventDefault();
    const pointerMin = clientYToMinutes(e.clientY);
    const offsetMin = Math.max(0, Math.min(blockDuration, pointerMin - blockStartMin));
    setMoveDrag({
      pointerId: e.pointerId,
      task,
      originalStartMin: blockStartMin,
      duration: Math.max(SNAP_MINUTES, blockDuration),
      pointerOffsetMin: offsetMin,
      previewStartMin: blockStartMin,
      startY: e.clientY,
      hasMoved: immediate,
    });
  };

  const startBlockResize = (
    e: React.PointerEvent,
    task: Task,
    blockStartMin: number,
    blockEndMin: number
  ) => {
    if (e.button !== 0) return;
    if (task.protected || task.kind === 'appointment' || task.isHardDeadline) return;
    e.stopPropagation();
    e.preventDefault();
    setResizeDrag({
      pointerId: e.pointerId,
      task,
      startMin: blockStartMin,
      originalEndMin: blockEndMin,
      previewEndMin: blockEndMin,
      startY: e.clientY,
      hasMoved: true,
    });
  };

  const createPreview = useMemo(() => {
    if (!createDrag) return null;
    if (!createDrag.hasDragged && createDrag.currentMin === createDrag.anchorMin) return null;
    const rawStart = Math.min(createDrag.anchorMin, createDrag.currentMin);
    const rawEnd = Math.max(createDrag.anchorMin, createDrag.currentMin);
    const startMin = rawStart;
    const endMin = Math.max(Math.min(windowEndMin, rawStart + SNAP_MINUTES), rawEnd);
    return { startMin, endMin, duration: endMin - startMin };
  }, [createDrag, windowEndMin]);

  return (
    <div className="space-y-4">
      {/* Header & Date Controls */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          {!embedded ? (
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-[var(--dl-primary-text)]" />
              <h1 className="text-lg font-bold text-[var(--dl-ink)]">{t.title}</h1>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--dl-primary-text)]" />
              <span className="text-sm font-bold text-[var(--dl-ink)]">{t.title}</span>
            </div>
          )}
          <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
            {dual.primary}
            {prefs.showDualDates && <span className="ms-2 opacity-80">({dual.secondary})</span>}
            <span aria-hidden="true" className="mx-2">·</span>
            <span className="tabular-nums font-medium text-[var(--dl-primary-text)]">
              {t.blockedSummary(
                formatDigits(timeline.totalBlockedMinutes, digits),
                formatDigits(timeline.blocks.length + projectedClasses.length, digits)
              )}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
          {timeline.untimedTasks.length > 0 && (
            <button
              type="button"
              onClick={handleAutoSlotDay}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-primary-soft)] px-2.5 h-9 text-xs font-medium text-[var(--dl-primary-soft-ink)] hover:opacity-90"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.smartScheduleBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDrawMode((v) => !v)}
            aria-pressed={drawMode}
            data-testid="timeline-draw-mode-toggle"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 h-9 text-xs font-medium transition-colors ${
              drawMode
                ? 'border-[var(--dl-accent)] bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] shadow-sm'
                : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>{t.drawModeBtn}</span>
          </button>

          {!embedded && (
            <>
              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDaysIso(d, -1))}
                aria-label={t.prevDay}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
              >
                <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className={`rounded-lg border px-3 h-9 text-xs font-medium transition-colors ${
                  isToday
                    ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                    : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]'
                }`}
              >
                {t.todayBtn}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDaysIso(d, 1))}
                aria-label={t.nextDay}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
              >
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Due bills / daily reminder strip if present */}
      {(dueBills.length > 0 || projectedMeds.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-4 py-2.5 text-xs">
          {projectedMeds.map((dose) => (
            <div key={dose.doseKey} className="inline-flex items-center gap-2 text-[var(--dl-ink)]">
              <Pill className="w-3.5 h-3.5 text-[var(--dl-success)]" />
              <button
                type="button"
                onClick={() => openDetail({ kind: 'medication', id: dose.medication.id })}
                className="font-medium hover:text-[var(--dl-primary-text)] hover:underline"
              >
                {dose.medication.name}
              </button>
              <span className="font-mono-num text-[var(--dl-ink-muted)]">{formatDigits(dose.scheduledTime, digits)}</span>
              <button
                type="button"
                onClick={() => logMedicationDose(dose.medication.id, selectedDate, dose.scheduledTime, 'taken')}
                className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                  dose.state === 'taken'
                    ? 'bg-[var(--dl-success)] text-white'
                    : 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                }`}
              >
                {dose.state === 'taken' ? '✓' : t.medLockedLabel}
              </button>
            </div>
          ))}
          {dueBills.map((bill) => (
            <button
              key={bill.id}
              type="button"
              onClick={() => openDetail({ kind: 'money', id: bill.id })}
              className="inline-flex items-center gap-1.5 text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)]"
            >
              <Receipt className="w-3.5 h-3.5 text-[var(--dl-warning)]" />
              <span className="font-medium">{bill.title}</span>
              <span className="font-mono-num text-[var(--dl-ink-muted)]">
                ({t.billDueLabel}: {formatCurrencyAmount(bill.amount, bill.currency ?? store.moneySettings.currency, digits, lang)})
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Main Split: Unscheduled Tray + Vertical Structured Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-4 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.unscheduledTitle}</h2>
            <span className="text-xs font-medium text-[var(--dl-ink-muted)] tabular-nums">
              {formatDigits(timeline.untimedTasks.length, digits)}
            </span>
          </div>

          {timeline.untimedTasks.length === 0 ? (
            <p className="py-4 text-xs text-[var(--dl-ink-muted)]">{t.unscheduledEmpty}</p>
          ) : (
            <div className="space-y-2">
              {timeline.untimedTasks.map((task) => (
                <div
                  key={task.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/dayline-task-id', task.id);
                    e.dataTransfer.setData('text/dayline-task-dur', String(task.estimatedMinutes || 30));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-2 cursor-grab active:cursor-grabbing hover:border-[var(--dl-primary)] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--dl-ink-subtle)]" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="text-start text-xs font-semibold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)]"
                      >
                        {task.title}
                      </button>
                    </div>
                    <span className="text-[11px] text-[var(--dl-ink-muted)] tabular-nums shrink-0">
                      {formatDigits(task.estimatedMinutes, digits)} {taskTr.minUnit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setTaskStatus(task.id, task.status === 'done' ? 'pending' : 'done')}
                      className="text-[11px] text-[var(--dl-ink-muted)] hover:underline"
                    >
                      {task.status === 'done'
                        ? lang === 'fa'
                          ? 'بازگرداندن'
                          : 'Reopen'
                        : lang === 'fa'
                          ? 'تکمیل'
                          : 'Complete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => slotTaskIntoNextGap(task)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--dl-primary-soft-ink)] hover:opacity-90"
                    >
                      <Sparkles className="w-3 h-3" />
                      {t.slotNowBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              openQuickAddWithDefaults({
                scheduledDate: selectedDate,
                startTime: `${String(Math.min(endHour - 1, Math.max(startHour, new Date().getHours()))).padStart(2, '0')}:00`,
                endTime: `${String(Math.min(endHour, Math.max(startHour + 1, new Date().getHours() + 1))).padStart(2, '0')}:00`,
                estimatedMinutes: 60,
              })
            }
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-3.5 py-2.5 text-xs font-medium text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t.addAtHourBtn} ({formatDateLabel(selectedDate, prefs.primaryCalendar, digits, false, lang)})
          </button>
        </aside>

        {/* Vertical Hourly Grid */}
        <section
          className="lg:col-span-8 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 overflow-hidden"
          data-testid="hourly-timeline-grid"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2 text-[11px] text-[var(--dl-ink-muted)]">
            <span>{drawMode ? t.drawModeActiveHint : timeline.blocks.length === 0 ? t.noBlocksMsg : t.gestureHint}</span>
          </div>

          <div className="relative flex" style={{ height: `${totalHeight + 24}px` }}>
            <div className="w-14 sm:w-16 shrink-0 relative select-none" aria-hidden="true">
              {hours.map((h) => (
                <div
                  key={h}
                  className="absolute inset-x-0 flex items-start justify-end pe-3 text-[11px] font-mono-num text-[var(--dl-ink-subtle)] -translate-y-2"
                  style={{ top: `${(h - startHour) * PX_PER_HOUR}px` }}
                >
                  {formatDigits(`${String(h).padStart(2, '0')}:00`, digits)}
                </div>
              ))}
            </div>

            <div
              ref={canvasRef}
              data-testid="hourly-timeline-canvas"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={cancelTouchHold}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('text/dayline-task-id')) {
                  e.preventDefault();
                  const min = clientYToMinutes(e.clientY);
                  const durStr = e.dataTransfer.getData('text/dayline-task-dur');
                  const dur = Math.max(SNAP_MINUTES, Number(durStr) || 30);
                  setDropPreview({ min: Math.min(windowEndMin - SNAP_MINUTES, min), duration: dur });
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDropPreview(null);
                }
              }}
              onDrop={(e) => {
                const taskId = e.dataTransfer.getData('text/dayline-task-id');
                setDropPreview(null);
                if (!taskId) return;
                e.preventDefault();
                const task = store.tasks.find((item) => item.id === taskId && !item.deletedAt);
                if (!task) return;
                const dur = Math.max(SNAP_MINUTES, task.estimatedMinutes || 30);
                const maxStart = Math.max(windowStartMin, windowEndMin - dur);
                const startMin = Math.min(maxStart, clientYToMinutes(e.clientY));
                const endMin = Math.min(24 * 60, startMin + dur);
                updateTask(task.id, {
                  scheduledDate: selectedDate,
                  startTime: formatMinutesToHHMM(startMin),
                  endTime: formatMinutesToHHMM(endMin),
                });
              }}
              style={{ height: `${totalHeight}px` }}
              className={`flex-1 relative border-s border-[var(--dl-border-soft)] select-none ${
                drawMode || createDrag ? 'touch-none cursor-crosshair' : 'cursor-crosshair'
              }`}
            >
              {hours.slice(0, -1).map((h) => {
                const startStr = `${String(h).padStart(2, '0')}:00`;
                const endStr = `${String(h + 1).padStart(2, '0')}:00`;
                return (
                  <div
                    key={h}
                    className="group absolute inset-x-0 border-t border-[var(--dl-border-soft)] hover:bg-[var(--dl-surface-subtle)] transition-colors"
                    style={{ top: `${(h - startHour) * PX_PER_HOUR}px`, height: `${PX_PER_HOUR}px` }}
                  >
                    <div className="absolute inset-x-0 top-1/2 border-t border-dotted border-[var(--dl-border-soft)] opacity-60 pointer-events-none" />
                    <button
                      type="button"
                      data-block-interactive="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        openQuickAddWithDefaults({
                          scheduledDate: selectedDate,
                          startTime: startStr,
                          endTime: endStr,
                          estimatedMinutes: 60,
                        });
                      }}
                      aria-label={t.addAtHourAria(startStr)}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-1.5 end-2 rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dl-primary-soft-ink)] transition-opacity z-10"
                    >
                      {t.addAtHourBtn} {formatDigits(startStr, digits)}
                    </button>
                  </div>
                );
              })}

              <div
                className="absolute inset-x-0 border-t border-[var(--dl-border-soft)] pointer-events-none"
                style={{ top: `${totalHeight}px` }}
              />

              {/* Free-time gap buttons */}
              {effectiveGaps.map((gap, idx) => {
                  const topPx = (gap.startMinutes - windowStartMin) * PX_PER_MINUTE;
                  const heightPx = gap.durationMinutes * PX_PER_MINUTE;
                  return (
                    <button
                      key={`gap-${idx}`}
                      type="button"
                      data-block-interactive="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        const dur = Math.min(gap.durationMinutes, 60);
                        openQuickAddWithDefaults({
                          scheduledDate: selectedDate,
                          startTime: formatMinutesToHHMM(gap.startMinutes),
                          endTime: formatMinutesToHHMM(gap.startMinutes + dur),
                          estimatedMinutes: dur,
                        });
                      }}
                      style={{ top: `${topPx + heightPx / 2 - 12}px` }}
                      className="absolute start-3 z-[5] rounded-lg border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface)]/90 px-2.5 py-0.5 text-[10px] text-[var(--dl-ink-muted)] hover:border-[var(--dl-primary)] hover:text-[var(--dl-primary-text)] transition-colors"
                    >
                      {t.freeGapLabel(formatDigits(gap.durationMinutes, digits))}
                    </button>
                  );
                })}

              {/* Protected Read-Only Class Blocks */}
              {projectedClasses.map((cls) => {
                const cStart = Math.max(windowStartMin, timeToMinutes(cls.startTime));
                const cEnd = Math.min(windowEndMin, timeToMinutes(cls.endTime));
                if (cEnd <= cStart) return null;
                const topPx = (cStart - windowStartMin) * PX_PER_MINUTE + 2;
                const heightPx = Math.max(36, (cEnd - cStart) * PX_PER_MINUTE - 4);
                return (
                  <button
                    key={cls.occurrenceId}
                    type="button"
                    data-block-interactive="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDetail({ kind: 'class', id: cls.classId });
                    }}
                    style={{
                      top: `${topPx}px`,
                      height: `${heightPx}px`,
                      insetInlineStart: '6px',
                      width: 'calc(100% - 12px)',
                      borderColor: `${cls.color}66`,
                    }}
                    className="absolute z-[8] rounded-xl border bg-[var(--dl-surface)] overflow-hidden shadow-xs text-start hover:ring-1 hover:ring-[var(--dl-primary)] transition-shadow"
                  >
                    <div
                      className="h-full w-full px-3 py-1.5 flex items-start justify-between gap-2"
                      style={{ backgroundColor: `${cls.color}18` }}
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <BookOpen className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--dl-primary-text)]" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--dl-ink)] truncate" dir="auto">
                            {cls.title}
                          </div>
                          <div className="text-[10px] text-[var(--dl-ink-muted)] font-mono-num truncate">
                            {t.classLockedLabel} · {formatDigits(`${cls.startTime}–${cls.endTime}`, digits)}
                            {cls.location ? ` · ${cls.location}` : ''}
                          </div>
                        </div>
                      </div>
                      <Lock className="w-3 h-3 text-[var(--dl-ink-muted)] shrink-0 mt-0.5" />
                    </div>
                  </button>
                );
              })}

              {createPreview && (
                <div
                  data-testid="timeline-create-preview"
                  style={{
                    top: `${(createPreview.startMin - windowStartMin) * PX_PER_MINUTE}px`,
                    height: `${Math.max(24, createPreview.duration * PX_PER_MINUTE)}px`,
                    insetInlineStart: '6px',
                    width: 'calc(100% - 12px)',
                  }}
                  className="absolute z-30 pointer-events-none rounded-xl border-2 border-dashed border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/85 px-3 py-1.5 shadow-md flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--dl-primary-soft-ink)]">{t.newBoxPreview}</span>
                    <span className="text-[11px] font-mono-num font-semibold text-[var(--dl-primary-soft-ink)]">
                      {formatDigits(
                        `${formatMinutesToHHMM(createPreview.startMin)}–${formatMinutesToHHMM(createPreview.endMin)}`,
                        digits
                      )}{' '}
                      · {formatDigits(createPreview.duration, digits)} {taskTr.minUnit}
                    </span>
                  </div>
                </div>
              )}

              {dropPreview && (
                <div
                  style={{
                    top: `${(dropPreview.min - windowStartMin) * PX_PER_MINUTE}px`,
                    height: `${Math.max(28, dropPreview.duration * PX_PER_MINUTE)}px`,
                    insetInlineStart: '6px',
                    width: 'calc(100% - 12px)',
                  }}
                  className="absolute z-25 pointer-events-none rounded-xl border-2 border-dashed border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/70 px-3 py-1 flex items-center justify-between"
                >
                  <span className="text-xs font-semibold text-[var(--dl-primary-soft-ink)]">{t.dropToSchedule}</span>
                  <span className="text-[11px] font-mono-num font-semibold text-[var(--dl-primary-soft-ink)]">
                    {formatDigits(formatMinutesToHHMM(dropPreview.min), digits)}
                  </span>
                </div>
              )}

              {/* Task Blocks */}
              {timeline.blocks.map((block) => {
                const isImmutable =
                  block.task.protected || block.task.kind === 'appointment' || block.task.isHardDeadline;
                const isMoving = moveDrag?.task.id === block.task.id && moveDrag.hasMoved;
                const isResizing = resizeDrag?.task.id === block.task.id && resizeDrag.hasMoved;

                const effectiveStart = isMoving ? moveDrag.previewStartMin : block.startMinutes;
                const effectiveEnd = isMoving
                  ? moveDrag.previewStartMin + moveDrag.duration
                  : isResizing
                    ? resizeDrag.previewEndMin
                    : block.endMinutes;
                const effectiveDuration = Math.max(SNAP_MINUTES, effectiveEnd - effectiveStart);

                const clampedStart = Math.max(windowStartMin, effectiveStart);
                const clampedEnd = Math.min(windowEndMin, effectiveEnd);
                if (clampedEnd <= clampedStart) return null;

                const topPx = (clampedStart - windowStartMin) * PX_PER_MINUTE + 2;
                const heightPx = Math.max(38, (clampedEnd - clampedStart) * PX_PER_MINUTE - 4);
                const accent = getBlockAccent(block.task);
                const isDone = block.task.status === 'done';
                const widthPct = isMoving ? 100 : 100 / block.laneCount;
                const leftPct = isMoving ? 0 : block.lane * widthPct;

                return (
                  <div
                    key={block.task.id}
                    data-block-interactive="true"
                    data-testid={`timeline-block-${block.task.id}`}
                    onPointerDown={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('[data-no-body-drag]')) return;
                      startBlockMove(e, block.task, block.startMinutes, block.durationMinutes, false);
                    }}
                    style={{
                      top: `${topPx}px`,
                      height: `${heightPx}px`,
                      insetInlineStart: `calc(${leftPct}% + 6px)`,
                      width: `calc(${widthPct}% - 12px)`,
                    }}
                    className={`group/card absolute rounded-xl border border-[var(--dl-border)] px-2.5 py-1.5 shadow-sm flex flex-col justify-between overflow-hidden ${
                      isMoving || isResizing
                        ? 'z-30 shadow-xl ring-2 ring-[var(--dl-primary)] opacity-95 cursor-grabbing transition-none'
                        : isImmutable
                          ? 'z-10 hover:shadow-md transition-shadow'
                          : 'z-10 hover:shadow-md transition-shadow cursor-grab'
                    } ${
                      isDone
                        ? 'bg-[#F0F7F2] dark:bg-[#14231C]/90 opacity-85'
                        : 'bg-[var(--dl-surface-subtle)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5 min-w-0">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: accent }}
                        />
                        <button
                          type="button"
                          data-no-body-drag="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTaskStatus(block.task.id, isDone ? 'pending' : 'done');
                          }}
                          aria-label={
                            isDone ? taskTr.returnPendingAria(block.task.title) : taskTr.completeAria(block.task.title)
                          }
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            isDone
                              ? 'border-[var(--dl-success)] bg-[var(--dl-success)] text-white'
                              : 'border-[var(--dl-ink-subtle)] bg-[var(--dl-surface)]'
                          }`}
                        >
                          {isDone && <Check className="w-3 h-3" />}
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (Date.now() < suppressClickRef.current) return;
                            setSelectedTaskId(block.task.id);
                          }}
                          className="text-start min-w-0 flex-1"
                        >
                          <div
                            className={`text-xs font-bold truncate ${
                              isDone ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                            }`}
                          >
                            {block.task.title}
                          </div>
                          <div className="text-[10px] text-[var(--dl-ink-muted)] font-mono-num truncate">
                            {formatDigits(
                              `${formatMinutesToHHMM(effectiveStart)}–${formatMinutesToHHMM(effectiveEnd)}`,
                              digits
                            )}{' '}
                            · {formatDigits(effectiveDuration, digits)} {taskTr.minUnit}
                          </div>
                        </button>
                      </div>

                      {isImmutable ? (
                        <Lock className="w-3.5 h-3.5 text-[var(--dl-primary-text)] shrink-0 mt-0.5" />
                      ) : (
                        <button
                          type="button"
                          data-no-body-drag="true"
                          aria-label={t.dragHandleAria(block.task.title)}
                          onPointerDown={(e) =>
                            startBlockMove(e, block.task, block.startMinutes, block.durationMinutes, true)
                          }
                          onClick={(e) => e.stopPropagation()}
                          className="touch-none shrink-0 rounded-md p-1 text-[var(--dl-ink-subtle)] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[var(--dl-primary-text)] cursor-grab active:cursor-grabbing"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {!isImmutable && (
                      <div
                        role="separator"
                        aria-orientation="horizontal"
                        aria-label={t.resizeHandleAria(block.task.title)}
                        data-no-body-drag="true"
                        onPointerDown={(e) =>
                          startBlockResize(e, block.task, block.startMinutes, block.endMinutes)
                        }
                        onClick={(e) => e.stopPropagation()}
                        className="touch-none absolute inset-x-2 bottom-0 h-2.5 cursor-ns-resize flex items-center justify-center opacity-40 hover:opacity-100 group-hover/card:opacity-85 transition-opacity"
                      >
                        <span className="h-0.5 w-8 rounded-full bg-[var(--dl-ink-subtle)]" />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Current-time Line */}
              {isToday && nowMinutes >= windowStartMin && nowMinutes <= windowEndMin && (
                <div
                  className="absolute inset-x-0 z-20 pointer-events-none flex items-center"
                  style={{ top: `${(nowMinutes - windowStartMin) * PX_PER_MINUTE}px` }}
                >
                  <span className="-ms-1.5 h-3 w-3 rounded-full bg-[var(--dl-danger)] shadow-sm" />
                  <span className="flex-1 border-t-2 border-[var(--dl-danger)]" />
                  <span className="me-2 rounded bg-[var(--dl-danger)] px-1.5 py-0.5 text-[9px] font-bold text-white">
                    {t.nowLabel} · {formatDigits(formatMinutesToHHMM(nowMinutes), digits)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
