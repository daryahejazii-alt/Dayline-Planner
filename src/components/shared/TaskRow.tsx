import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Ban,
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  GripVertical,
  Link2,
  Lock,
  MoreHorizontal,
  Plus,
  Star,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type { Priority, Task } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';
import { addDaysIso, formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import { computeSubtaskProgress, isTaskBlockedByDependencies, isTaskOverdue } from '../../core/planner';
import { formatPlanBreadcrumbLabel, getPlanEffectiveStatus } from '../../core/masterPlanner';
import { getTranslations } from '../../i18n/translations';
import { PriorityFlag } from './PriorityFlag';
import { SwipeableActionRow, type SwipeMoreAction } from './SwipeableActionRow';

interface TaskRowProps {
  task: Task;
  variant?: 'card' | 'flat';
  showOrderControls?: boolean;
  compact?: boolean;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (taskId: string) => void;
  onLongPress?: (taskId: string) => void;
  draggableRow?: boolean;
  isDragTarget?: boolean;
  onDragStartRow?: (taskId: string) => void;
  onDragOverRow?: (e: React.DragEvent, taskId: string) => void;
  onDropRow?: (taskId: string) => void;
}

export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  variant = 'card',
  showOrderControls = false,
  compact = false,
  selectionMode = false,
  selected = false,
  onToggleSelect,
  onLongPress,
  draggableRow = false,
  isDragTarget = false,
  onDragStartRow,
  onDragOverRow,
  onDropRow,
}) => {
  const {
    store,
    setTaskStatus,
    updateTask,
    moveTaskOrder,
    openDetail,
    toggleSubtask,
    updateSubtask,
    addSubtask,
    duplicateTask,
    archiveTask,
    softDeleteTask,
  } = useDayline();

  const [subExpanded, setSubExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [inlineEditing, setInlineEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editDate, setEditDate] = useState(task.scheduledDate ?? '');
  const [editMinutes, setEditMinutes] = useState(task.estimatedMinutes);
  const [editPriority, setEditPriority] = useState<Priority>(task.priority);
  const [quickSubTitle, setQuickSubTitle] = useState('');

  const menuRef = useRef<HTMLDivElement | null>(null);
  const longPressFiredRef = useRef(false);

  useEffect(() => {
    setEditTitle(task.title);
    setEditDate(task.scheduledDate ?? '');
    setEditMinutes(task.estimatedMinutes);
    setEditPriority(task.priority);
  }, [task.title, task.scheduledDate, task.estimatedMinutes, task.priority]);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  if (!store) return null;
  const { preferences, subtasks, projects, tasks } = store;
  const lang = preferences.language;
  const isFa = lang === 'fa';
  const t = getTranslations(lang).taskRow;
  const isCompactDensity = compact || preferences.densityMode === 'compact';

  const taskSubtasks = subtasks
    .filter((s) => s.taskId === task.id && !s.deletedAt)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const subProgress = computeSubtaskProgress(task, subtasks);
  const depState = isTaskBlockedByDependencies(task, tasks);
  const project = projects.find((p) => p.id === task.projectId && !p.deletedAt);
  const today = todayIso();
  const overdue = isTaskOverdue(task, today);
  const isDone = task.status === 'done';
  const isWontDo = task.status === 'wont_do';

  const priorityLabels: Record<Task['priority'], string> = {
    urgent: t.priorityUrgent,
    high: t.priorityHigh,
    medium: t.priorityMedium,
    low: t.priorityLow,
    none: t.priorityNone,
  };

  const metaParts: Array<{ text: string; danger?: boolean; primary?: boolean }> = [];
  if (task.kind === 'appointment') {
    metaParts.push({ text: t.appointmentTag, primary: true });
  } else if (task.kind === 'note') {
    metaParts.push({ text: t.noteTag, primary: true });
  }
  if (task.startTime) {
    const timeText = task.endTime ? `${task.startTime}–${task.endTime}` : task.startTime;
    metaParts.push({ text: formatDigits(timeText, preferences.digitStyle) });
  }
  if (task.estimatedMinutes > 0 && task.kind !== 'note') {
    metaParts.push({ text: `${formatDigits(task.estimatedMinutes, preferences.digitStyle)} ${t.minUnit}` });
  }
  if (project) {
    metaParts.push({ text: project.title });
  }
  if (task.planId) {
    const linkedPlan = store.plans.find((p) => p.id === task.planId && !p.deletedAt);
    if (linkedPlan && getPlanEffectiveStatus(linkedPlan) !== 'archived') {
      const crumb = formatPlanBreadcrumbLabel(linkedPlan.id, store.plans);
      if (crumb) metaParts.push({ text: crumb, primary: true });
    }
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
  if (depState.blocked) {
    metaParts.push({ text: `${t.blockedTag}: ${depState.blockerTitles[0]}`, danger: true });
  }
  if (overdue) {
    if (task.scheduledDate && task.scheduledDate < today) {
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

  const executeSwipeAction = (action: typeof preferences.swipeRightAction) => {
    if (action === 'complete') {
      setTaskStatus(task.id, isDone ? 'pending' : 'done');
    } else if (action === 'tomorrow') {
      updateTask(task.id, { scheduledDate: addDaysIso(today, 1), bucket: 'active' });
    } else if (action === 'archive') {
      archiveTask(task.id);
    }
  };

  const saveInlineEdit = () => {
    if (editTitle.trim()) {
      updateTask(task.id, {
        title: editTitle.trim(),
        scheduledDate: editDate || null,
        bucket: editDate ? 'active' : 'inbox',
        estimatedMinutes: Math.max(0, Number(editMinutes) || 0),
        priority: editPriority,
      });
    }
    setInlineEditing(false);
  };

  const swipeMoreActions: SwipeMoreAction[] = [
    {
      id: 'pin_main_three',
      label: task.isMainThree
        ? (isFa ? 'حذف از اولویت‌های سنجاق‌شده' : 'Unpin Priority')
        : (isFa ? 'سنجاق به اولویت‌های امروز' : 'Pin to Priorities'),
      icon: <Star className="w-3.5 h-3.5" />,
      onSelect: () => updateTask(task.id, { isMainThree: !task.isMainThree }),
    },
    {
      id: 'duplicate',
      label: isFa ? 'کپی (Duplicate)' : 'Duplicate',
      icon: <Copy className="w-3.5 h-3.5" />,
      onSelect: () => duplicateTask(task.id),
    },
    {
      id: 'inline_edit',
      label: isFa ? 'ویرایش سریع درجا' : 'Edit Inline',
      icon: <Edit3 className="w-3.5 h-3.5" />,
      onSelect: () => setInlineEditing(true),
    },
    {
      id: 'today',
      label: isFa ? 'زمان‌بندی برای امروز' : 'Move to Today',
      icon: <CalendarPlus className="w-3.5 h-3.5" />,
      onSelect: () => updateTask(task.id, { scheduledDate: today, bucket: 'active' }),
    },
    {
      id: 'tomorrow',
      label: isFa ? 'انتقال به فردا' : 'Move to Tomorrow',
      icon: <CalendarClock className="w-3.5 h-3.5" />,
      onSelect: () => updateTask(task.id, { scheduledDate: addDaysIso(today, 1), bucket: 'active' }),
    },
    {
      id: 'wont_do',
      label: isWontDo
        ? isFa
          ? 'بازگردانی از انجام نمی‌شود'
          : "Restore from Won't Do"
        : isFa
          ? 'انجام نمی‌شود'
          : "Won't Do",
      icon: <Ban className="w-3.5 h-3.5" />,
      onSelect: () => setTaskStatus(task.id, isWontDo ? 'pending' : 'wont_do'),
    },
    {
      id: 'archive',
      label: isFa ? 'بایگانی' : 'Archive',
      icon: <Archive className="w-3.5 h-3.5" />,
      onSelect: () => archiveTask(task.id),
    },
  ];

  const isFlat = variant === 'flat';
  const surfaceStateClass = isFlat
    ? isDone || isWontDo
      ? 'border-b border-[var(--dl-border-soft)] bg-transparent opacity-65'
      : 'border-b border-[var(--dl-border-soft)] bg-transparent hover:bg-[var(--dl-surface-subtle)]/75'
    : isDone
      ? 'border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] opacity-80'
      : isWontDo
        ? 'border border-[var(--dl-border-soft)] bg-[var(--dl-surface-muted)] opacity-75'
        : overdue
          ? 'border border-[#E6BFB8] dark:border-[#63322B] bg-[#FFFDFC] dark:bg-[#2E2225]'
          : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] hover:border-[var(--dl-brand)]';

  const leftSwipeEnabled = preferences.swipeActionsEnabled && !inlineEditing && preferences.swipeLeftAction !== 'none';

  return (
    <SwipeableActionRow
      testId={`task-row-${task.id}`}
      itemLabel={task.title}
      enabled={preferences.swipeActionsEnabled && !inlineEditing}
      onEdit={leftSwipeEnabled ? () => openDetail({ kind: 'task', id: task.id }) : undefined}
      onDelete={leftSwipeEnabled ? () => softDeleteTask(task.id) : undefined}
      moreActions={leftSwipeEnabled ? swipeMoreActions : []}
      onSwipeRight={
        preferences.swipeActionsEnabled && preferences.swipeRightAction !== 'none'
          ? () => executeSwipeAction(preferences.swipeRightAction)
          : undefined
      }
      swipeRightLabel={
        preferences.swipeRightAction === 'complete'
          ? isDone
            ? isFa ? 'بازگشت' : 'Undo'
            : isFa ? 'انجام شد' : 'Done'
          : preferences.swipeRightAction === 'tomorrow'
            ? isFa ? 'فردا' : 'Tomorrow'
            : isFa ? 'بایگانی' : 'Archive'
      }
      onLongPress={
        onLongPress || onToggleSelect
          ? () => {
              longPressFiredRef.current = true;
              if (onLongPress) onLongPress(task.id);
              else if (onToggleSelect) onToggleSelect(task.id);
              window.setTimeout(() => {
                longPressFiredRef.current = false;
              }, 250);
            }
          : undefined
      }
      className={isFlat ? 'group rounded-none' : 'group'}
      surfaceClassName={
        isFlat
          ? `rounded-none transition-colors ${isCompactDensity ? 'px-1 py-2' : 'px-1 py-2.5'} ${surfaceStateClass} ${
              isDragTarget ? 'ring-1 ring-[var(--dl-brand)] bg-[var(--dl-brand-tint)]/30' : ''
            }`
          : `transition-colors ${isCompactDensity ? 'px-3 py-1.5' : 'px-3.5 py-2.5'} ${surfaceStateClass} ${
              isDragTarget ? 'ring-2 ring-[var(--dl-secondary)] border-[var(--dl-secondary)]' : ''
            }`
      }
    >
      <div
        className="flex items-start justify-between gap-2"
        draggable={draggableRow && !inlineEditing}
        onDragStart={(e) => {
          if (!draggableRow || inlineEditing) return;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', task.id);
          onDragStartRow?.(task.id);
        }}
        onDragOver={(e) => {
          if (!draggableRow) return;
          e.preventDefault();
          onDragOverRow?.(e, task.id);
        }}
        onDrop={(e) => {
          if (!draggableRow) return;
          e.preventDefault();
          onDropRow?.(task.id);
        }}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {draggableRow && (
            <span
              title={t.dragReorderAria(task.title)}
              aria-label={t.dragReorderAria(task.title)}
              className={`mt-1 text-[var(--dl-ink-subtle)]/75 hover:text-[var(--dl-ink)] cursor-grab active:cursor-grabbing shrink-0 ${
                isFlat ? 'inline-flex' : 'hidden sm:inline-flex'
              }`}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </span>
          )}
          {selectionMode && onToggleSelect && (
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleSelect(task.id)}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Select ${task.title}`}
              className="mt-1 h-4 w-4 accent-[var(--dl-primary)] rounded cursor-pointer shrink-0"
            />
          )}

          {/* Checkbox tap -> completion toggle ONLY */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setTaskStatus(task.id, isDone ? 'pending' : 'done');
            }}
            aria-label={isDone ? t.returnPendingAria(task.title) : t.completeAria(task.title)}
            className={`mt-0.5 flex shrink-0 items-center justify-center rounded-md border-[1.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-brand)] ${
              isFlat ? 'h-5 w-5 min-w-[20px]' : 'h-6 w-6 min-w-[24px]'
            } ${
              isDone
                ? 'border-[var(--dl-brand)] bg-[var(--dl-brand)] text-white'
                : isWontDo
                  ? 'border-[var(--dl-border)] bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)]'
                  : 'border-[var(--dl-ink-subtle)]/80 bg-[var(--dl-surface)] hover:border-[var(--dl-brand)]'
            }`}
          >
            {isDone ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : isWontDo ? <Ban className="w-3.5 h-3.5" /> : null}
          </button>

          {/* Item body tap -> Universal Detail Sheet (or inline editor when active) */}
          <div
            className="min-w-0 flex-1 cursor-pointer"
            onClick={() => {
              if (inlineEditing || longPressFiredRef.current) return;
              openDetail({ kind: 'task', id: task.id });
            }}
          >
            {inlineEditing ? (
              <div
                className="space-y-2 py-0.5"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="text"
                  autoFocus
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      saveInlineEdit();
                    } else if (e.key === 'Escape') {
                      setInlineEditing(false);
                    }
                  }}
                  className="w-full rounded-lg border border-[var(--dl-primary)] bg-[var(--dl-surface-subtle)] px-2.5 py-1 text-sm font-medium text-[var(--dl-ink)]"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={editMinutes}
                    onChange={(e) => setEditMinutes(Number(e.target.value) || 0)}
                    className="w-16 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs tabular-nums"
                  />
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as Priority)}
                    className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs"
                  >
                    <option value="none">{priorityLabels.none}</option>
                    <option value="low">{t.priorityLow}</option>
                    <option value="medium">{t.priorityMedium}</option>
                    <option value="high">{t.priorityHigh}</option>
                    <option value="urgent">{t.priorityUrgent}</option>
                  </select>
                  <button
                    type="button"
                    onClick={saveInlineEdit}
                    aria-label={isFa ? 'ذخیره' : 'Save'}
                    className="rounded-lg bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] px-2.5 py-1 text-xs font-semibold"
                  >
                    {isFa ? 'ذخیره' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineEditing(false)}
                    aria-label={isFa ? 'لغو' : 'Cancel'}
                    className="rounded-lg border border-[var(--dl-border)] px-2 py-1 text-xs text-[var(--dl-ink-muted)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!longPressFiredRef.current) openDetail({ kind: 'task', id: task.id });
                    }}
                    className={`text-start text-sm font-medium leading-snug hover:text-[var(--dl-primary-text)] transition-colors focus-visible:outline-none focus-visible:underline line-clamp-2 sm:truncate ${
                      isDone || isWontDo ? 'line-through text-[var(--dl-ink-subtle)]' : 'text-[var(--dl-ink)]'
                    }`}
                  >
                    {task.title}
                  </button>
                  {task.kind === 'appointment' && (
                    <CalendarClock className="w-3.5 h-3.5 text-[var(--dl-primary-text)] shrink-0" />
                  )}
                  {task.kind === 'note' && (
                    <StickyNote className="w-3.5 h-3.5 text-[var(--dl-secondary)] shrink-0" />
                  )}
                  {depState.blocked && (
                    <Link2 className="w-3.5 h-3.5 text-[var(--dl-warning)] shrink-0" />
                  )}
                </div>

                {!compact && metaParts.length > 0 && (
                  <div
                    className={`mt-0.5 flex items-center gap-x-1.5 text-[11px] text-[var(--dl-ink-muted)] tabular-nums ${
                      isFlat ? 'truncate overflow-hidden whitespace-nowrap' : 'flex-wrap gap-y-0.5'
                    }`}
                  >
                    {(isFlat ? metaParts.slice(0, 3) : metaParts).map((part, idx) => (
                      <React.Fragment key={`${part.text}-${idx}`}>
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-[var(--dl-border)] shrink-0">
                            ·
                          </span>
                        )}
                        <span
                          className={`truncate ${
                            part.danger
                              ? 'font-medium text-[var(--dl-danger)]'
                              : part.primary
                                ? 'font-medium text-[var(--dl-primary-text)]'
                                : ''
                          }`}
                        >
                          {part.text}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                )}

                {subProgress.total > 0 && (
                  <div className={`${isFlat ? 'mt-0.5' : 'mt-1'} flex items-center gap-2`}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSubExpanded((v) => !v);
                      }}
                      aria-label={t.expandSubtasksAria}
                      aria-expanded={subExpanded}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-primary-text)] tabular-nums"
                    >
                      {subExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                      <span>
                        {t.subtaskPrefix} {formatDigits(`${subProgress.done}/${subProgress.total}`, preferences.digitStyle)}
                      </span>
                    </button>
                    <div className="flex-1 max-w-[100px] h-1 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--dl-brand)] transition-all duration-200"
                        style={{ width: `${Math.round((subProgress.done / subProgress.total) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Action controls (non-conflicting) */}
        <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          {(task.protected || task.isHardDeadline || task.kind === 'appointment') && (
            <span
              title={t.protectedTitle}
              className="inline-flex h-8 w-5 items-center justify-center text-[var(--dl-primary-text)]"
            >
              <Lock className="w-3.5 h-3.5" />
            </span>
          )}

          <PriorityFlag
            priority={task.priority}
            lang={lang}
            onChange={(nextPrio) =>
              updateTask(task.id, {
                priority: nextPrio,
                isImportant: nextPrio === 'high' || nextPrio === 'urgent',
                isUrgent: nextPrio === 'urgent',
              })
            }
          />

          <button
            type="button"
            onClick={() => updateTask(task.id, { isMainThree: !task.isMainThree })}
            aria-label={task.isMainThree ? t.removeMainThreeAria(task.title) : t.addMainThreeAria(task.title)}
            aria-pressed={task.isMainThree}
            className={`${
              isFlat
                ? 'hidden group-hover:sm:flex group-focus-within:sm:flex'
                : 'flex'
            } h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-primary)] ${
              task.isMainThree
                ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                : 'text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]'
            }`}
          >
            <Star className={`w-4 h-4 ${task.isMainThree ? 'fill-current' : ''}`} />
          </button>

          {showOrderControls && !isFlat && (
            <div className="hidden sm:flex items-center">
              <button
                type="button"
                onClick={() => moveTaskOrder(task.id, 'up')}
                aria-label={t.moveUpAria(task.title)}
                className="flex h-8 w-7 items-center justify-center rounded-md text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveTaskOrder(task.id, 'down')}
                aria-label={t.moveDownAria(task.title)}
                className="flex h-8 w-7 items-center justify-center rounded-md text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Three-dot contextual menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={isFa ? `اقدامات بیشتر برای ${task.title}` : `More actions for ${task.title}`}
              aria-expanded={menuOpen}
              className={`flex items-center justify-center rounded-lg text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)] ${
                isFlat ? 'h-7 w-7 opacity-70 group-hover:opacity-100' : 'h-8 w-8 sm:h-9 sm:w-9'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                className="absolute end-0 top-9 z-30 w-52 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-xl space-y-0.5 text-xs"
                role="menu"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    updateTask(task.id, { isMainThree: !task.isMainThree });
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Star className={`w-3.5 h-3.5 ${task.isMainThree ? 'fill-current text-[var(--dl-brand)]' : ''}`} />
                  <span>
                    {task.isMainThree
                      ? (isFa ? 'حذف از اولویت‌های سنجاق‌شده' : 'Unpin Priority')
                      : (isFa ? 'سنجاق به اولویت‌های امروز' : 'Pin to Priorities')}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setInlineEditing(true);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isFa ? 'ویرایش سریع درجا' : 'Edit Inline'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    duplicateTask(task.id);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{isFa ? 'کپی (Duplicate)' : 'Duplicate'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    updateTask(task.id, { scheduledDate: today, bucket: 'active' });
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>{isFa ? 'زمان‌بندی برای امروز' : 'Move to Today'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    updateTask(task.id, { scheduledDate: addDaysIso(today, 1), bucket: 'active' });
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>{isFa ? 'انتقال به فردا' : 'Move to Tomorrow'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setTaskStatus(task.id, isWontDo ? 'pending' : 'wont_do');
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{isWontDo ? (isFa ? 'بازگردانی از انجام نمی‌شود' : "Restore from Won't Do") : isFa ? 'انجام نمی‌شود' : "Won't Do"}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    archiveTask(task.id);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>{isFa ? 'بایگانی' : 'Archive'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    softDeleteTask(task.id);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-danger)] hover:bg-[#FDF5F2] dark:hover:bg-[#33201C]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isFa ? 'حذف' : 'Delete'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline expandable subtask checklist with direct edit & quick add */}
      {subExpanded && (
        <div
          className="mt-2 ps-8 space-y-1 border-t border-[var(--dl-border-soft)] pt-2"
          onClick={(e) => e.stopPropagation()}
        >
          {taskSubtasks.map((sub) => (
            <div key={sub.id} className="flex items-center gap-2 text-xs text-[var(--dl-ink)] py-0.5">
              <input
                type="checkbox"
                checked={sub.done}
                onChange={() => toggleSubtask(sub.id)}
                className="h-3.5 w-3.5 rounded accent-[var(--dl-primary)] cursor-pointer"
              />
              <input
                type="text"
                value={sub.title}
                onChange={(e) => updateSubtask(sub.id, { title: e.target.value })}
                className={`flex-1 min-w-0 bg-transparent text-xs focus:outline-none ${
                  sub.done ? 'line-through text-[var(--dl-ink-subtle)]' : ''
                }`}
              />
              {sub.estimatedMinutes > 0 && (
                <span className="text-[10px] text-[var(--dl-ink-subtle)] tabular-nums">
                  {formatDigits(sub.estimatedMinutes, preferences.digitStyle)}m
                </span>
              )}
            </div>
          ))}
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={quickSubTitle}
              onChange={(e) => setQuickSubTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickSubTitle.trim()) {
                  e.preventDefault();
                  addSubtask(task.id, quickSubTitle.trim(), 15);
                  setQuickSubTitle('');
                }
              }}
              placeholder={isFa ? '+ زیرتسک جدید...' : '+ Quick subtask...'}
              className="flex-1 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!quickSubTitle.trim()) return;
                addSubtask(task.id, quickSubTitle.trim(), 15);
                setQuickSubTitle('');
              }}
              aria-label="Add subtask inline"
              className="rounded-lg bg-[var(--dl-primary-soft)] p-1 text-[var(--dl-primary-soft-ink)]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </SwipeableActionRow>
  );
};
