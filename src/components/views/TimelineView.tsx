import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Clock, Plus, Sparkles } from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { addDaysIso, formatDateLabel, formatDigits, formatDualDate, todayIso } from '../../core/calendar';
import { buildHourlyTimeline, formatMinutesToHHMM } from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import type { Task } from '../../schema/dayline';

const PX_PER_HOUR = 72;
const PX_PER_MINUTE = PX_PER_HOUR / 60;

export const TimelineView: React.FC = () => {
  const {
    store,
    setTaskStatus,
    updateTask,
    setSelectedTaskId,
    openQuickAddWithDefaults,
  } = useDayline();

  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const startHour = store?.preferences.workStartHour ?? 6;
  const endHour = Math.max(startHour + 1, store?.preferences.workEndHour ?? 23);

  const timeline = useMemo(() => {
    if (!store) return null;
    return buildHourlyTimeline(store.tasks, selectedDate, startHour, endHour);
  }, [store, selectedDate, startHour, endHour]);

  if (!store || !timeline) return null;
  const prefs = store.preferences;
  const lang = prefs.language;
  const t = getTranslations(lang).timeline;
  const taskTr = getTranslations(lang).taskRow;
  const digits = prefs.digitStyle;
  const today = todayIso();
  const isToday = selectedDate === today;

  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);
  const totalHeight = (endHour - startHour) * PX_PER_HOUR;
  const windowStartMin = startHour * 60;
  const windowEndMin = endHour * 60;
  const dual = formatDualDate(selectedDate, prefs.primaryCalendar, digits, lang);

  const getBlockAccent = (task: Task): string => {
    if (task.status === 'done') return '#3D7A5A';
    const proj = store.projects.find((p) => p.id === task.projectId && !p.deletedAt);
    if (proj?.color) return proj.color;
    if (task.priority === 'urgent') return '#D9534F';
    if (task.priority === 'high') return prefs.accentColor || '#6F4D8C';
    if (task.priority === 'medium') return '#4A6FA5';
    return '#7D7496';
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

  return (
    <div className="space-y-4">
      {/* Header & Date Controls */}
      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[var(--dl-primary-text)]" />
            <h1 className="text-lg font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.title}</h1>
          </div>
          <p className="text-xs text-[#64596E] dark:text-[#B6ACC2] mt-0.5">
            {dual.primary}
            {prefs.showDualDates && <span className="ms-2 opacity-80">({dual.secondary})</span>}
            <span aria-hidden="true" className="mx-2">·</span>
            <span className="tabular-nums font-medium text-[var(--dl-primary-text)]">
              {t.blockedSummary(
                formatDigits(timeline.totalBlockedMinutes, digits),
                formatDigits(timeline.blocks.length, digits)
              )}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysIso(d, -1))}
            aria-label={t.prevDay}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
          >
            <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(today)}
            className={`rounded-lg border px-3 h-9 text-xs font-medium transition-colors ${
              isToday
                ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                : 'border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]'
            }`}
          >
            {t.todayBtn}
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysIso(d, 1))}
            aria-label={t.nextDay}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
          >
            <ChevronRight className="w-4 h-4 rtl:rotate-180" />
          </button>
        </div>
      </div>

      {/* Main Split: Unscheduled Tray + Vertical Structured Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Unscheduled Tasks Sidebar */}
        <aside className="lg:col-span-4 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.unscheduledTitle}</h2>
            <span className="text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
              {formatDigits(timeline.untimedTasks.length, digits)}
            </span>
          </div>

          {timeline.untimedTasks.length === 0 ? (
            <p className="py-4 text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.unscheduledEmpty}</p>
          ) : (
            <div className="space-y-2">
              {timeline.untimedTasks.map((task) => (
                <div
                  key={task.id}
                  className="rounded-xl border border-[#ECEFF5] dark:border-[#2C2538] bg-[#FAFBFD] dark:bg-[#16131C] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTaskId(task.id)}
                      className="text-start text-xs font-semibold text-[#342A3D] dark:text-[#F2EDF7] hover:text-[var(--dl-primary-text)]"
                    >
                      {task.title}
                    </button>
                    <span className="text-[11px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums shrink-0">
                      {formatDigits(task.estimatedMinutes, digits)} {taskTr.minUnit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setTaskStatus(task.id, task.status === 'done' ? 'pending' : 'done')}
                      className="text-[11px] text-[#64596E] dark:text-[#B6ACC2] hover:underline"
                    >
                      {task.status === 'done' ? taskTr.overdueTag : taskTr.completeAria('').replace('""', '')}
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
              })
            }
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--dl-primary)] px-3.5 py-2.5 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t.addAtHourBtn} ({formatDateLabel(selectedDate, prefs.primaryCalendar, digits, false, lang)})
          </button>
        </aside>

        {/* Structured-style Vertical Hourly Grid */}
        <section
          className="lg:col-span-8 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 overflow-hidden"
          data-testid="hourly-timeline-grid"
        >
          {timeline.blocks.length === 0 && (
            <div className="mb-3 rounded-xl border border-dashed border-[#D8E0EB] dark:border-[#3B334B] bg-[#FAFBFD] dark:bg-[#16131C] px-3.5 py-2.5 text-xs text-[#64596E] dark:text-[#B6ACC2]">
              {t.noBlocksMsg}
            </div>
          )}

          <div className="relative flex" style={{ height: `${totalHeight + 24}px` }}>
            {/* Hour labels gutter */}
            <div className="w-14 sm:w-16 shrink-0 relative select-none" aria-hidden="true">
              {hours.map((h) => (
                <div
                  key={h}
                  className="absolute inset-x-0 flex items-start justify-end pe-3 text-[11px] font-mono-num text-[#8D8298] dark:text-[#9489A3] -translate-y-2"
                  style={{ top: `${(h - startHour) * PX_PER_HOUR}px` }}
                >
                  {formatDigits(`${String(h).padStart(2, '0')}:00`, digits)}
                </div>
              ))}
            </div>

            {/* Hourly interactive canvas */}
            <div className="flex-1 relative border-s border-[#ECEFF5] dark:border-[#2C2538]">
              {/* Interactive Hour Rows */}
              {hours.slice(0, -1).map((h) => {
                const startStr = `${String(h).padStart(2, '0')}:00`;
                const endStr = `${String(h + 1).padStart(2, '0')}:00`;
                return (
                  <div
                    key={h}
                    className="group absolute inset-x-0 border-t border-[#ECEFF5] dark:border-[#272133] hover:bg-[#F8FAFD] dark:hover:bg-[#1F1A29]/60 transition-colors"
                    style={{ top: `${(h - startHour) * PX_PER_HOUR}px`, height: `${PX_PER_HOUR}px` }}
                  >
                    <div className="absolute inset-x-0 top-1/2 border-t border-dotted border-[#F2F5FA] dark:border-[#221D2C] pointer-events-none" />
                    <button
                      type="button"
                      onClick={() =>
                        openQuickAddWithDefaults({
                          scheduledDate: selectedDate,
                          startTime: startStr,
                          endTime: endStr,
                        })
                      }
                      aria-label={t.addAtHourAria(startStr)}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-1.5 end-2 rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dl-primary-soft-ink)] transition-opacity z-10"
                    >
                      {t.addAtHourBtn} {formatDigits(startStr, digits)}
                    </button>
                  </div>
                );
              })}

              {/* End boundary line */}
              <div
                className="absolute inset-x-0 border-t border-[#ECEFF5] dark:border-[#272133]"
                style={{ top: `${totalHeight}px` }}
              />

              {/* Free-time gap pills (like Structured's breathable spacing cues) */}
              {timeline.gaps
                .filter((g) => g.durationMinutes >= 45)
                .map((gap, idx) => {
                  const topPx = (gap.startMinutes - windowStartMin) * PX_PER_MINUTE;
                  const heightPx = gap.durationMinutes * PX_PER_MINUTE;
                  return (
                    <button
                      key={`gap-${idx}`}
                      type="button"
                      onClick={() =>
                        openQuickAddWithDefaults({
                          scheduledDate: selectedDate,
                          startTime: formatMinutesToHHMM(gap.startMinutes),
                          endTime: formatMinutesToHHMM(Math.min(gap.endMinutes, gap.startMinutes + 60)),
                        })
                      }
                      style={{ top: `${topPx + heightPx / 2 - 12}px` }}
                      className="absolute start-3 z-[5] rounded-full border border-dashed border-[#D8E0EB] dark:border-[#3B334B] bg-white/80 dark:bg-[#1B1722]/80 px-2.5 py-0.5 text-[10px] text-[#8D8298] dark:text-[#9489A3] hover:border-[var(--dl-primary)] hover:text-[var(--dl-primary-text)] transition-colors"
                    >
                      {t.freeGapLabel(formatDigits(gap.durationMinutes, digits))}
                    </button>
                  );
                })}

              {/* Time-Blocked Task Cards */}
              {timeline.blocks.map((block) => {
                const clampedStart = Math.max(windowStartMin, block.startMinutes);
                const clampedEnd = Math.min(windowEndMin, block.endMinutes);
                if (clampedEnd <= clampedStart) return null;

                const topPx = (clampedStart - windowStartMin) * PX_PER_MINUTE + 2;
                const heightPx = Math.max(38, (clampedEnd - clampedStart) * PX_PER_MINUTE - 4);
                const accent = getBlockAccent(block.task);
                const isDone = block.task.status === 'done';
                const widthPct = 100 / block.laneCount;
                const leftPct = block.lane * widthPct;

                return (
                  <div
                    key={block.task.id}
                    data-testid={`timeline-block-${block.task.id}`}
                    style={{
                      top: `${topPx}px`,
                      height: `${heightPx}px`,
                      insetInlineStart: `calc(${leftPct}% + 6px)`,
                      width: `calc(${widthPct}% - 12px)`,
                      borderInlineStartColor: accent,
                    }}
                    className={`absolute z-10 rounded-xl border border-[#E4EAF2] dark:border-[#352C44] border-s-4 px-3 py-1.5 shadow-sm flex items-start justify-between gap-2 overflow-hidden transition-all ${
                      isDone
                        ? 'bg-[#F4F9F3] dark:bg-[#16231C]/90 opacity-80'
                        : 'bg-[#FBF9FE] dark:bg-[#231D30] hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setTaskStatus(block.task.id, isDone ? 'pending' : 'done')}
                        aria-label={isDone ? taskTr.returnPendingAria(block.task.title) : taskTr.completeAria(block.task.title)}
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isDone
                            ? 'border-[#3D7A5A] bg-[#3D7A5A] text-white'
                            : 'border-[#B9AEC5] dark:border-[#564B68] bg-white dark:bg-[#16131C]'
                        }`}
                      >
                        {isDone && <Check className="w-3 h-3" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(block.task.id)}
                        className="text-start min-w-0 flex-1"
                      >
                        <div
                          className={`text-xs font-bold truncate ${
                            isDone ? 'line-through text-[#7B7085] dark:text-[#8E839D]' : 'text-[#342A3D] dark:text-[#F2EDF7]'
                          }`}
                        >
                          {block.task.title}
                        </div>
                        <div className="text-[10px] text-[#64596E] dark:text-[#B6ACC2] font-mono-num truncate">
                          {formatDigits(
                            `${formatMinutesToHHMM(block.startMinutes)}–${formatMinutesToHHMM(block.endMinutes)}`,
                            digits
                          )}{' '}
                          · {formatDigits(block.durationMinutes, digits)} {taskTr.minUnit}
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Current-time Indicator Line */}
              {isToday && nowMinutes >= windowStartMin && nowMinutes <= windowEndMin && (
                <div
                  className="absolute inset-x-0 z-20 pointer-events-none flex items-center"
                  style={{ top: `${(nowMinutes - windowStartMin) * PX_PER_MINUTE}px` }}
                >
                  <span className="-ms-1.5 h-3 w-3 rounded-full bg-[#E5484D] shadow-sm" />
                  <span className="flex-1 border-t-2 border-[#E5484D]" />
                  <span className="me-2 rounded bg-[#E5484D] px-1.5 py-0.5 text-[9px] font-bold text-white">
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
