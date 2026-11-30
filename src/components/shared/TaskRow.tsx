import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Link2,
  Lock,
  Star,
} from 'lucide-react';
import type { Task } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { computeSubtaskProgress, isTaskBlockedByDependencies, isTaskOverdue } from '../../core/planner';
import { getTranslations } from '../../i18n/translations';

interface TaskRowProps {
  task: Task;
  showOrderControls?: boolean;
  compact?: boolean;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (taskId: string) => void;
}

export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  showOrderControls = false,
  compact = false,
  selectionMode = false,
  selected = false,
  onToggleSelect,
}) => {
  const {
    store,
    setTaskStatus,
    updateTask,
    moveTaskOrder,
    setSelectedTaskId,
    toggleSubtask,
  } = useDayline();

  const [subExpanded, setSubExpanded] = useState(false);

  if (!store) return null;
  const { preferences, subtasks, projects, tasks } = store;
  const lang = preferences.language;
  const t = getTranslations(lang).taskRow;

  const taskSubtasks = subtasks
    .filter((s) => s.taskId === task.id && !s.deletedAt)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const subProgress = computeSubtaskProgress(task, subtasks);
  const depState = isTaskBlockedByDependencies(task, tasks);
  const project = projects.find((p) => p.id === task.projectId && !p.deletedAt);
  const overdue = isTaskOverdue(task, todayIso());
  const isDone = task.status === 'done';
  const isWontDo = task.status === 'wont_do';

  const priorityLabels: Record<Task['priority'], string> = {
    urgent: t.priorityUrgent,
    high: t.priorityHigh,
    medium: t.priorityMedium,
    low: t.priorityLow,
  };

  const metaParts: Array<{ text: string; danger?: boolean; primary?: boolean }> = [];
  if (task.kind === 'appointment') {
    metaParts.push({ text: t.appointmentTag, primary: true });
  }
  if (task.startTime) {
    const timeText = task.endTime ? `${task.startTime}–${task.endTime}` : task.startTime;
    metaParts.push({ text: formatDigits(timeText, preferences.digitStyle) });
  }
  if (task.estimatedMinutes > 0) {
    metaParts.push({ text: `${formatDigits(task.estimatedMinutes, preferences.digitStyle)} ${t.minUnit}` });
  }
  if (project) {
    metaParts.push({ text: project.title });
  }
  if (task.deadline) {
    metaParts.push({
      text: `${task.isHardDeadline ? `${t.hardDeadlineTag} · ` : `${t.deadlinePrefix}: `}${formatDateLabel(
        task.deadline,
        preferences.primaryCalendar,
        preferences.digitStyle,
        false,
        lang
      )}`,
      danger: task.isHardDeadline && overdue,
    });
  }
  if (task.priority === 'urgent' || task.priority === 'high') {
    metaParts.push({ text: `${t.priorityPrefix}: ${priorityLabels[task.priority]}` });
  }
  if (depState.blocked) {
    metaParts.push({ text: `${t.blockedTag}: ${depState.blockerTitles[0]}`, danger: true });
  }
  if (overdue) {
    if (task.scheduledDate && task.scheduledDate < todayIso()) {
      metaParts.push({
        text: `${t.scheduledPrefix}: ${formatDateLabel(
          task.scheduledDate,
          preferences.primaryCalendar,
          preferences.digitStyle,
          false,
          lang
        )}`,
      });
    }
    metaParts.push({ text: t.overdueTag, danger: true });
  }
  if (isWontDo) {
    metaParts.push({ text: t.wontDoTag });
  }

  return (
    <div
      data-testid={`task-row-${task.id}`}
      className={`group rounded-xl border px-3.5 py-2.5 transition-colors ${
        isDone
          ? 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] opacity-80'
          : isWontDo
            ? 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-muted)] opacity-75'
            : overdue
              ? 'border-[#E6BFB8] dark:border-[#63322B] bg-[#FFFDFC] dark:bg-[#1E151B]'
              : 'border-[var(--dl-border)] bg-[var(--dl-surface)] hover:border-[var(--dl-primary)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {selectionMode && onToggleSelect && (
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleSelect(task.id)}
              aria-label={`Select ${task.title}`}
              className="mt-1 h-4 w-4 accent-[var(--dl-primary)] rounded cursor-pointer"
            />
          )}

          <button
            type="button"
            onClick={() => setTaskStatus(task.id, isDone ? 'pending' : 'done')}
            aria-label={isDone ? t.returnPendingAria(task.title) : t.completeAria(task.title)}
            className={`mt-0.5 flex h-6 w-6 min-w-[24px] shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-primary)] ${
              isDone
                ? 'border-[var(--dl-success)] bg-[var(--dl-success)] text-white'
                : isWontDo
                  ? 'border-[var(--dl-border)] bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)]'
                  : 'border-[var(--dl-ink-subtle)] bg-[var(--dl-surface)] hover:border-[var(--dl-primary)]'
            }`}
          >
            {isDone ? <Check className="w-3.5 h-3.5" /> : isWontDo ? <Ban className="w-3.5 h-3.5" /> : null}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedTaskId(task.id)}
                className={`text-start text-sm font-medium leading-snug hover:text-[var(--dl-primary-text)] transition-colors focus-visible:outline-none focus-visible:underline truncate ${
                  isDone || isWontDo ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                }`}
              >
                {task.title}
              </button>
              {task.kind === 'appointment' && (
                <CalendarClock className="w-3.5 h-3.5 text-[var(--dl-primary-text)] shrink-0" />
              )}
              {depState.blocked && (
                <Link2 className="w-3.5 h-3.5 text-[var(--dl-warning)] shrink-0" />
              )}
            </div>

            {!compact && metaParts.length > 0 && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {metaParts.map((part, idx) => (
                  <React.Fragment key={`${part.text}-${idx}`}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-[var(--dl-border)]">
                        ·
                      </span>
                    )}
                    <span
                      className={
                        part.danger
                          ? 'font-medium text-[var(--dl-danger)]'
                          : part.primary
                            ? 'font-medium text-[var(--dl-primary-text)]'
                            : ''
                      }
                    >
                      {part.text}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* Subtask progress bar: ONLY visible when subtasks > 0 */}
            {subProgress.total > 0 && (
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubExpanded((v) => !v)}
                  aria-label={t.expandSubtasksAria}
                  aria-expanded={subExpanded}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-primary-text)] tabular-nums"
                >
                  {subExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  <span>
                    {t.subtaskPrefix} {formatDigits(`${subProgress.done}/${subProgress.total}`, preferences.digitStyle)}
                  </span>
                </button>
                <div className="flex-1 max-w-[140px] h-1.5 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--dl-primary)] transition-all duration-200"
                    style={{ width: `${Math.round((subProgress.done / subProgress.total) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {(task.protected || task.isHardDeadline || task.kind === 'appointment') && (
            <span
              title={t.protectedTitle}
              className="inline-flex h-8 w-7 items-center justify-center text-[var(--dl-primary-text)]"
            >
              <Lock className="w-3.5 h-3.5" />
            </span>
          )}

          <button
            type="button"
            onClick={() => updateTask(task.id, { isMainThree: !task.isMainThree })}
            aria-label={task.isMainThree ? t.removeMainThreeAria(task.title) : t.addMainThreeAria(task.title)}
            aria-pressed={task.isMainThree}
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-primary)] ${
              task.isMainThree
                ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                : 'text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]'
            }`}
          >
            <Star className={`w-4 h-4 ${task.isMainThree ? 'fill-current' : ''}`} />
          </button>

          {!compact && (
            <button
              type="button"
              onClick={() => setTaskStatus(task.id, isWontDo ? 'pending' : 'wont_do')}
              aria-label={isWontDo ? t.restoreFromWontDoAria(task.title) : t.markWontDoAria(task.title)}
              aria-pressed={isWontDo}
              className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-primary)] ${
                isWontDo
                  ? 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]'
                  : 'text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
            </button>
          )}

          {showOrderControls && (
            <div className="hidden sm:flex items-center">
              <button
                type="button"
                onClick={() => moveTaskOrder(task.id, 'up')}
                aria-label={t.moveUpAria(task.title)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveTaskOrder(task.id, 'down')}
                aria-label={t.moveDownAria(task.title)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline expandable TickTick-style subtask checklist */}
      {subExpanded && taskSubtasks.length > 0 && (
        <div className="mt-2 ps-8 space-y-1 border-t border-[var(--dl-border-soft)] pt-2">
          {taskSubtasks.map((sub) => (
            <label key={sub.id} className="flex items-center gap-2 text-xs text-[var(--dl-ink)] cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={sub.done}
                onChange={() => toggleSubtask(sub.id)}
                className="h-3.5 w-3.5 rounded accent-[var(--dl-primary)]"
              />
              <span className={sub.done ? 'line-through text-[var(--dl-ink-subtle)]' : ''}>{sub.title}</span>
              {sub.estimatedMinutes > 0 && (
                <span className="text-[10px] text-[var(--dl-ink-subtle)] tabular-nums ms-auto">
                  {formatDigits(sub.estimatedMinutes, preferences.digitStyle)}m
                </span>
              )}
            </label>
          ))}
        </div>
      )}
    </div>
  );
};
