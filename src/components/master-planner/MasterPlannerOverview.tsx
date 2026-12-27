import React, { useState } from 'react';
import {
  Archive,
  CalendarRange,
  ChevronRight,
  GitBranch,
  List,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Settings,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type { Plan } from '../../schema/dayline';
import type { GoalHierarchy } from '../../core/masterPlanner';
import { formatTimeframeBadge } from '../../core/masterPlanner';
import { formatDigits } from '../../core/calendar';
import { useDayline } from '../../state/DaylineContext';

interface MasterPlannerOverviewProps {
  selectedYear: number;
  availableYears: number[];
  onChangeYear: (year: number) => void;
  activeHierarchies: GoalHierarchy[];
  pausedAndArchivedHierarchies: GoalHierarchy[];
  annualSummary: {
    activeCount: number;
    pausedCount: number;
    overallPercent: number;
    totalTasks: number;
    doneTasks: number;
  };
  onOpenGoal: (goalId: string) => void;
  onCreateGoal: () => void;
  onOpenViewMode: (mode: 'structure' | 'timeline' | 'list') => void;
  onEditGoal: (goal: Plan) => void;
  onBuildPlanForGoal: (goal: Plan) => void;
  onOpenSettings: () => void;
}

export const MasterPlannerOverview: React.FC<MasterPlannerOverviewProps> = ({
  selectedYear,
  availableYears,
  onChangeYear,
  activeHierarchies,
  pausedAndArchivedHierarchies,
  annualSummary,
  onOpenGoal,
  onCreateGoal,
  onOpenViewMode,
  onEditGoal,
  onBuildPlanForGoal,
  onOpenSettings,
}) => {
  const { store, updatePlan, deletePlan } = useDayline();
  const [openMenuGoalId, setOpenMenuGoalId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const cal = store.preferences.primaryCalendar;
  const digits = store.preferences.digitStyle;

  const renderGoalCard = (h: GoalHierarchy, muted = false) => {
    const isMenuOpen = openMenuGoalId === h.goal.id;
    const isPaused = h.effectiveStatus === 'paused';
    const isArchived = h.effectiveStatus === 'archived';
    return (
      <div
        key={h.goal.id}
        data-testid={`goal-card-${h.goal.id}`}
        className={`relative rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5 shadow-xs transition-colors hover:border-[var(--dl-brand)] ${
          muted ? 'opacity-80' : ''
        }`}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => onOpenGoal(h.goal.id)}
            aria-label={isFa ? `باز کردن ${h.goal.title}` : `Open goal ${h.goal.title}`}
            className="mt-0.5 rounded-xl bg-[var(--dl-primary-soft)] p-2.5 text-[var(--dl-primary-text)] shrink-0"
          >
            <Target className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onOpenGoal(h.goal.id)}
                  className="text-start text-base font-bold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)] transition-colors block w-full truncate"
                >
                  {h.goal.title}
                </button>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--dl-ink-muted)] mt-0.5 tabular-nums">
                  <span>
                    {formatDigits(h.rollup.milestonesCount, digits)}{' '}
                    {isFa ? 'مایلستون' : h.rollup.milestonesCount === 1 ? 'milestone' : 'milestones'} ·{' '}
                    {formatDigits(h.rollup.tasksTotal, digits)}{' '}
                    {isFa ? 'تسک' : h.rollup.tasksTotal === 1 ? 'task' : 'tasks'}
                  </span>
                  <span className="opacity-40">|</span>
                  <span>{formatTimeframeBadge(h.goal.startDate, h.goal.endDate, cal, lang, digits)}</span>
                  {isPaused && (
                    <span className="rounded-md bg-[var(--dl-peach-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--dl-warning)]">
                      {isFa ? 'متوقف' : 'Paused'}
                    </span>
                  )}
                  {isArchived && (
                    <span className="rounded-md bg-[var(--dl-surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--dl-ink-muted)]">
                      {isFa ? 'بایگانی‌شده' : 'Archived'}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="rounded-full bg-[var(--dl-sage-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--dl-success)] tabular-nums">
                  {formatDigits(h.rollup.percent, digits)}%
                </span>

                <div className="relative">
                  <button
                    type="button"
                    aria-label={isFa ? `گزینه‌های ${h.goal.title}` : `Options for ${h.goal.title}`}
                    aria-expanded={isMenuOpen}
                    onClick={() => setOpenMenuGoalId(isMenuOpen ? null : h.goal.id)}
                    className="rounded-lg p-1.5 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {isMenuOpen && (
                    <div className="absolute end-0 top-full mt-1 z-30 w-48 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 shadow-lg space-y-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuGoalId(null);
                          onOpenGoal(h.goal.id);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                      >
                        <Target className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
                        <span>{isFa ? 'باز کردن هدف' : 'Open Goal'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuGoalId(null);
                          onBuildPlanForGoal(h.goal);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-primary-text)] font-medium hover:bg-[var(--dl-primary-soft)]"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isFa ? 'ساخت / شکستن برنامه' : 'Build / Break Down'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuGoalId(null);
                          onEditGoal(h.goal);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isFa ? 'ویرایش و تاریخ‌ها' : 'Edit Goal'}</span>
                      </button>
                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuGoalId(null);
                            updatePlan(h.goal.id, { status: isPaused ? 'active' : 'paused' });
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
                        >
                          {isPaused ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
                          <span>{isPaused ? (isFa ? 'فعال‌سازی مجدد' : 'Resume') : isFa ? 'توقف موقت' : 'Pause'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuGoalId(null);
                          updatePlan(h.goal.id, {
                            status: isArchived ? 'active' : 'archived',
                            archivedAt: isArchived ? null : new Date().toISOString(),
                          });
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{isArchived ? (isFa ? 'بازگردانی از بایگانی' : 'Unarchive') : isFa ? 'بایگانی' : 'Archive'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuGoalId(null);
                          deletePlan(h.goal.id);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[var(--dl-danger)] hover:bg-[var(--dl-peach-soft)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isFa ? 'حذف هدف' : 'Delete'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="h-2 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--dl-secondary)] transition-all"
                style={{ width: `${h.rollup.percent}%` }}
              />
            </div>

            {/* Open Goal Action */}
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => onOpenGoal(h.goal.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--dl-primary-text)] hover:underline min-h-[30px]"
              >
                <span>{isFa ? 'باز کردن هدف' : 'Open goal'}</span>
                <ChevronRight className={`w-3.5 h-3.5 ${isFa ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5" data-testid="master-planner-overview">
      {/* Calm Header matching Reference 1 */}
      <div className="flex items-start justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold font-editorial text-[var(--dl-ink)] tracking-tight">
            {isFa ? 'مستر پلنر' : 'Master Planner'}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--dl-ink-muted)] mt-0.5">
            {isFa ? 'اهداف شما، منظم و مرحله‌به‌مرحله' : 'Your goals, organized'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={isFa ? 'تنظیمات مستر پلنر' : 'Master Planner settings'}
          className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-2.5 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[42px] min-w-[42px] flex items-center justify-center"
        >
          <Settings className="w-5 h-5" />
        </button>
      </div>

      {/* Annual Context Card */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <select
              aria-label={isFa ? 'انتخاب سال برنامه‌ریزی' : 'Select planning year'}
              value={selectedYear}
              onChange={(e) => onChangeYear(Number(e.target.value))}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] ps-3.5 pe-4 py-1.5 text-sm font-bold text-[var(--dl-ink)] tabular-nums min-h-[38px]"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {formatDigits(y, digits)}
                </option>
              ))}
            </select>
            <div>
              <div className="text-sm font-bold text-[var(--dl-ink)] tabular-nums">
                {formatDigits(annualSummary.activeCount, digits)}{' '}
                {isFa ? 'هدف فعال' : annualSummary.activeCount === 1 ? 'active goal' : 'active goals'}
              </div>
              <div className="text-xs text-[var(--dl-ink-muted)] tabular-nums">
                {formatDigits(annualSummary.doneTasks, digits)}/{formatDigits(annualSummary.totalTasks, digits)}{' '}
                {isFa ? 'تسک تکمیل‌شده' : 'tasks completed'}
              </div>
            </div>
          </div>

          <span className="rounded-full bg-[var(--dl-sage-soft)] px-3 py-1 text-xs sm:text-sm font-bold text-[var(--dl-success)] tabular-nums">
            {formatDigits(annualSummary.overallPercent, digits)}%
          </span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--dl-secondary)] transition-all"
            style={{ width: `${annualSummary.overallPercent}%` }}
          />
        </div>
      </div>

      {/* Annual Goal Cards */}
      <div className="space-y-3">
        {activeHierarchies.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface)] p-6 text-center space-y-3">
            <div className="mx-auto w-11 h-11 rounded-2xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-text)] flex items-center justify-center">
              <Target className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-[var(--dl-ink)]">
                {isFa
                  ? `هنوز هدفی برای سال ${formatDigits(selectedYear, digits)} ثبت نشده`
                  : `No active goals for ${selectedYear} yet`}
              </p>
              <p className="text-xs text-[var(--dl-ink-muted)] max-w-md mx-auto">
                {isFa
                  ? 'در هر زمانی از سال می‌توانید هدف جدیدی بسازید و آن را به مایلستون، قدم هفتگی و تسک‌های واقعی روزانه تبدیل کنید.'
                  : 'Add a goal anytime during the year and break it down into milestones, weekly steps, and real Today tasks.'}
              </p>
            </div>
          </div>
        ) : (
          activeHierarchies.map((h) => renderGoalCard(h))
        )}

        {pausedAndArchivedHierarchies.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="text-xs font-semibold text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
            >
              {showArchived ? '▾' : '▸'}{' '}
              {isFa
                ? `اهداف متوقف / بایگانی‌شده (${formatDigits(pausedAndArchivedHierarchies.length, digits)})`
                : `Paused / Archived (${pausedAndArchivedHierarchies.length})`}
            </button>
            {showArchived && (
              <div className="space-y-2.5">
                {pausedAndArchivedHierarchies.map((h) => renderGoalCard(h, true))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Your Planning Views (3 alternative presentations of the same data) */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--dl-ink-muted)] px-0.5">
          {isFa ? 'نماهای برنامه‌ریزی شما' : 'Your planning views'}
        </h3>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <button
            type="button"
            data-testid="overview-view-structure"
            onClick={() => onOpenViewMode('structure')}
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 sm:p-4 text-center space-y-2 hover:border-[var(--dl-primary)] transition-colors"
          >
            <div className="mx-auto w-9 h-9 rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-text)] flex items-center justify-center">
              <GitBranch className="w-4 h-4" />
            </div>
            <div className="text-xs sm:text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'ساختار' : 'Structure'}
            </div>
          </button>

          <button
            type="button"
            data-testid="overview-view-timeline"
            onClick={() => onOpenViewMode('timeline')}
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 sm:p-4 text-center space-y-2 hover:border-[var(--dl-primary)] transition-colors"
          >
            <div className="mx-auto w-9 h-9 rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-text)] flex items-center justify-center">
              <CalendarRange className="w-4 h-4" />
            </div>
            <div className="text-xs sm:text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'زمان‌بندی' : 'Timeline'}
            </div>
          </button>

          <button
            type="button"
            data-testid="overview-view-list"
            onClick={() => onOpenViewMode('list')}
            className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 sm:p-4 text-center space-y-2 hover:border-[var(--dl-primary)] transition-colors"
          >
            <div className="mx-auto w-9 h-9 rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-text)] flex items-center justify-center">
              <List className="w-4 h-4" />
            </div>
            <div className="text-xs sm:text-sm font-bold text-[var(--dl-ink)]">
              {isFa ? 'لیست' : 'List'}
            </div>
          </button>
        </div>
      </div>

      {/* Primary Action: Create Goal */}
      <button
        type="button"
        data-testid="create-goal-btn"
        onClick={onCreateGoal}
        className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--dl-accent)] px-5 py-3.5 text-sm sm:text-base font-bold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] shadow-sm transition-colors min-h-[50px]"
      >
        <Plus className="w-5 h-5" />
        <span>{isFa ? 'ایجاد هدف جدید' : 'Create Goal'}</span>
      </button>
    </div>
  );
};
