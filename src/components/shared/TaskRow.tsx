import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  Lock,
  Star,
} from 'lucide-react';
import type { Task } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { computeSubtaskProgress, isTaskOverdue } from '../../core/planner';
import { getTranslations } from '../../i18n/translations';

interface TaskRowProps {
  task: Task;
  showOrderControls?: boolean;
  compact?: boolean;
}

export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  showOrderControls = false,
  compact = false,
}) => {
  const {
    store,
    setTaskStatus,
    updateTask,
    moveTaskOrder,
    setSelectedTaskId,
  } = useDayline();

  if (!store) return null;
  const { preferences, subtasks, projects } = store;
  const lang = preferences.language;
  const t = getTranslations(lang).taskRow;
  const subProgress = computeSubtaskProgress(task, subtasks);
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

  const metaParts: string[] = [];
  if (task.startTime) {
    const timeText = task.endTime
      ? `${task.startTime}–${task.endTime}`
      : task.startTime;
    metaParts.push(formatDigits(timeText, preferences.digitStyle));
  }
  if (task.estimatedMinutes > 0) {
    metaParts.push(`${formatDigits(task.estimatedMinutes, preferences.digitStyle)} ${t.minUnit}`);
  }
  if (project) {
    metaParts.push(project.title);
  }
  if (task.deadline) {
    metaParts.push(`${t.deadlinePrefix}: ${formatDateLabel(task.deadline, preferences.primaryCalendar, preferences.digitStyle, false, lang)}`);
  }
  if (subProgress.total > 0) {
    metaParts.push(`${t.subtaskPrefix} ${formatDigits(`${subProgress.done}/${subProgress.total}`, preferences.digitStyle)}`);
  }
  if (task.priority === 'urgent' || task.priority === 'high') {
    metaParts.push(`${t.priorityPrefix}: ${priorityLabels[task.priority]}`);
  }
  if (overdue) {
    if (task.scheduledDate) {
      metaParts.push(`${t.scheduledPrefix}: ${formatDateLabel(task.scheduledDate, preferences.primaryCalendar, preferences.digitStyle, false, lang)}`);
    }
    metaParts.push(t.overdueTag);
  }
  if (isWontDo) {
    metaParts.push(t.wontDoTag);
  }

  return (
    <div
      data-testid={`task-row-${task.id}`}
      className={`group flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
        isDone
          ? 'border-[#E4EAF2] dark:border-[#2C2538] bg-[#FAFBFD] dark:bg-[#16131C] opacity-80'
          : isWontDo
            ? 'border-[#E4EAF2] dark:border-[#2C2538] bg-[#F6F4F7] dark:bg-[#1A1622] opacity-75'
            : overdue
              ? 'border-[#E5C6B8] dark:border-[#5D362D] bg-[#FFFDFC] dark:bg-[#231919]'
              : 'border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] hover:border-[#D0C5DC] dark:hover:border-[#53426B]'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setTaskStatus(task.id, isDone ? 'pending' : 'done')}
          aria-label={isDone ? t.returnPendingAria(task.title) : t.completeAria(task.title)}
          className={`mt-0.5 flex h-6 w-6 min-w-[24px] shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6F4D8C] dark:focus-visible:ring-[#B898DB] ${
            isDone
              ? 'border-[#3D7A5A] bg-[#3D7A5A] text-white'
              : isWontDo
                ? 'border-[#8D8298] dark:border-[#5B506B] bg-[#ECE8F0] dark:bg-[#2A2334] text-[#64596E] dark:text-[#B6ACC2]'
                : 'border-[#B9AEC5] dark:border-[#564B68] bg-white dark:bg-[#1B1722] hover:border-[#6F4D8C] dark:hover:border-[#C9B0E3]'
          }`}
        >
          {isDone ? <Check className="w-3.5 h-3.5" /> : isWontDo ? <Ban className="w-3.5 h-3.5" /> : null}
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setSelectedTaskId(task.id)}
            className={`text-start text-sm font-medium leading-snug hover:text-[#6F4D8C] dark:hover:text-[#C9B0E3] transition-colors focus-visible:outline-none focus-visible:underline ${
              isDone || isWontDo ? 'line-through text-[#7B7085] dark:text-[#8E839D]' : 'text-[#342A3D] dark:text-[#F2EDF7]'
            }`}
          >
            {task.title}
          </button>

          {!compact && metaParts.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
              {metaParts.map((part, idx) => (
                <React.Fragment key={`${part}-${idx}`}>
                  {idx > 0 && <span aria-hidden="true" className="text-[#C2B8CC] dark:text-[#4F4561]">·</span>}
                  <span className={part === t.overdueTag ? 'font-medium text-[#A94429] dark:text-[#F09B85]' : ''}>{part}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {task.protected && (
          <span
            title={t.protectedTitle}
            className="inline-flex h-8 w-8 items-center justify-center text-[#6F4D8C] dark:text-[#C9B0E3]"
          >
            <Lock className="w-3.5 h-3.5" />
          </span>
        )}

        <button
          type="button"
          onClick={() => updateTask(task.id, { isMainThree: !task.isMainThree })}
          aria-label={task.isMainThree ? t.removeMainThreeAria(task.title) : t.addMainThreeAria(task.title)}
          aria-pressed={task.isMainThree}
          className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6F4D8C] dark:focus-visible:ring-[#B898DB] ${
            task.isMainThree
              ? 'bg-[#E9DFF3] dark:bg-[#2E233D] text-[#5D3E78] dark:text-[#DEC9F2]'
              : 'text-[#9B90A6] dark:text-[#8E839D] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]'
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
            className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6F4D8C] dark:focus-visible:ring-[#B898DB] ${
              isWontDo
                ? 'bg-[#ECE8F0] dark:bg-[#2E263B] text-[#342A3D] dark:text-[#F2EDF7]'
                : 'text-[#9B90A6] dark:text-[#8E839D] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]'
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
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#8D8298] dark:text-[#9489A3] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => moveTaskOrder(task.id, 'down')}
              aria-label={t.moveDownAria(task.title)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#8D8298] dark:text-[#9489A3] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
