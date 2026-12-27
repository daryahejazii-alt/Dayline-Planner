import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar, CalendarRange, GitBranch, List, Plus } from 'lucide-react';
import type { Plan, PlanLevel, Task } from '../../schema/dayline';
import {
  buildGoalHierarchy,
  computeAnnualSummary,
  filterGoalRootsByYear,
  getPlanYearNumber,
  type ParentDateChangeAnalysis,
} from '../../core/masterPlanner';
import { todayIso } from '../../core/calendar';
import { useDayline } from '../../state/DaylineContext';
import { MasterPlannerOverview } from '../master-planner/MasterPlannerOverview';
import { GoalDetailView, type GoalDetailTab } from '../master-planner/GoalDetailView';
import { BuildYourPlanWorkspace } from '../master-planner/BuildYourPlanWorkspace';
import { StructureTreeView } from '../master-planner/StructureTreeView';
import { TimelinePlanView } from '../master-planner/TimelinePlanView';
import { ListPlanView } from '../master-planner/ListPlanView';
import { MonthWeekPlanner } from '../master-planner/MonthWeekPlanner';
import { PlanNodeFormModal } from '../master-planner/PlanNodeFormModal';
import { MasterPlannerTaskModal } from '../master-planner/MasterPlannerTaskModal';
import { RescheduleConfirmModal } from '../master-planner/RescheduleConfirmModal';

type ScreenState =
  | { kind: 'overview' }
  | { kind: 'goal_detail'; goalId: string; initialTab: GoalDetailTab }
  | { kind: 'build_plan'; existingGoal: Plan | null; focusMilestone: Plan | null }
  | { kind: 'workspace_view'; mode: 'structure' | 'timeline' | 'list' | 'months'; monthAnchorIso?: string | null };

interface PlanModalState {
  mode: 'create' | 'edit';
  level: PlanLevel;
  parentPlan?: Plan | null;
  editingPlan?: Plan | null;
  defaultStartDate?: string;
  defaultEndDate?: string;
}

interface TaskModalState {
  goalId?: string | null;
  defaultPlanId?: string | null;
  defaultScheduledDate?: string | null;
  editingTask?: Task | null;
}

export const MasterPlannerView: React.FC = () => {
  const {
    store,
    updatePlan,
    applyParentDateChangeWithReschedule,
    openSettingsSection,
  } = useDayline();

  const today = todayIso();
  const cal = store?.preferences.primaryCalendar ?? 'gregorian';
  const lang = store?.preferences.language ?? 'en';
  const isFa = lang === 'fa';

  const currentYear = getPlanYearNumber(today, cal);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [screen, setScreen] = useState<ScreenState>({ kind: 'overview' });
  const [returnStack, setReturnStack] = useState<ScreenState[]>([]);
  const [planModal, setPlanModal] = useState<PlanModalState | null>(null);
  const [taskModal, setTaskModal] = useState<TaskModalState | null>(null);
  const [rescheduleAnalysis, setRescheduleAnalysis] = useState<ParentDateChangeAnalysis | null>(null);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([currentYear - 1, currentYear, currentYear + 1, currentYear + 2]);
    if (store) {
      for (const p of store.plans) {
        if (!p.deletedAt && p.level === 'yearly') {
          yrs.add(getPlanYearNumber(p.startDate, cal));
          yrs.add(getPlanYearNumber(p.endDate, cal));
        }
      }
    }
    return Array.from(yrs).sort((a, b) => a - b);
  }, [store, currentYear, cal]);

  const allGoalHierarchies = useMemo(() => {
    if (!store) return [];
    const roots = filterGoalRootsByYear(store.plans, selectedYear, cal, {
      includeArchived: true,
      includePaused: true,
    });
    return roots.map((g) => buildGoalHierarchy(g, store.plans, store.tasks, store.subtasks, today));
  }, [store, selectedYear, cal, today]);

  if (!store) return null;

  const activeHierarchies = allGoalHierarchies.filter(
    (h) => h.effectiveStatus === 'active' || h.effectiveStatus === 'completed'
  );
  const pausedAndArchivedHierarchies = allGoalHierarchies.filter(
    (h) => h.effectiveStatus === 'paused' || h.effectiveStatus === 'archived'
  );
  const annualSummary = computeAnnualSummary(allGoalHierarchies);

  const pushScreen = (next: ScreenState) => {
    setReturnStack((prev) => [...prev, screen]);
    setScreen(next);
  };

  const popScreen = () => {
    setReturnStack((prev) => {
      if (prev.length === 0) {
        setScreen({ kind: 'overview' });
        return prev;
      }
      const next = prev[prev.length - 1];
      setScreen(next);
      return prev.slice(0, -1);
    });
  };

  const openGoal = (goalId: string, initialTab: GoalDetailTab = 'summary') => {
    pushScreen({ kind: 'goal_detail', goalId, initialTab });
  };

  const openBuildPlan = (existingGoal: Plan | null, focusMilestone: Plan | null = null) => {
    pushScreen({ kind: 'build_plan', existingGoal, focusMilestone });
  };

  const openEditPlan = (plan: Plan) => {
    const parent = plan.parentId ? store.plans.find((p) => p.id === plan.parentId && !p.deletedAt) ?? null : null;
    setPlanModal({
      mode: 'edit',
      level: plan.level,
      parentPlan: parent,
      editingPlan: plan,
    });
  };

  const openAddPlanNode = (parentPlan: Plan | null, level: PlanLevel, startIso?: string, endIso?: string) => {
    setPlanModal({
      mode: 'create',
      level,
      parentPlan,
      defaultStartDate: startIso,
      defaultEndDate: endIso,
    });
  };

  const openAddTask = (goalId?: string | null, planId?: string | null, dateIso?: string | null) => {
    setTaskModal({
      goalId: goalId ?? null,
      defaultPlanId: planId ?? goalId ?? null,
      defaultScheduledDate: dateIso ?? today,
    });
  };

  const openEditTask = (task: Task) => {
    setTaskModal({
      editingTask: task,
    });
  };

  // Resolve current goal hierarchy for Goal Detail screen (look in all non-deleted plans if year switched)
  const activeGoalHierarchy =
    screen.kind === 'goal_detail'
      ? allGoalHierarchies.find((h) => h.goal.id === screen.goalId) ??
        (() => {
          const g = store.plans.find((p) => p.id === screen.goalId && !p.deletedAt);
          return g ? buildGoalHierarchy(g, store.plans, store.tasks, store.subtasks, today) : null;
        })()
      : null;

  return (
    <div className="space-y-4">
      {screen.kind === 'overview' && (
        <MasterPlannerOverview
          selectedYear={selectedYear}
          availableYears={availableYears}
          onChangeYear={setSelectedYear}
          activeHierarchies={activeHierarchies}
          pausedAndArchivedHierarchies={pausedAndArchivedHierarchies}
          annualSummary={annualSummary}
          onOpenGoal={(goalId) => openGoal(goalId, 'summary')}
          onCreateGoal={() => openBuildPlan(null, null)}
          onOpenViewMode={(mode) => pushScreen({ kind: 'workspace_view', mode })}
          onEditGoal={openEditPlan}
          onBuildPlanForGoal={(goal) => openBuildPlan(goal, null)}
          onOpenSettings={() => openSettingsSection('scheduling')}
        />
      )}

      {screen.kind === 'goal_detail' && activeGoalHierarchy && (
        <GoalDetailView
          hierarchy={activeGoalHierarchy}
          selectedYear={selectedYear}
          initialTab={screen.initialTab}
          onBack={popScreen}
          onOpenBuildPlan={(g, ms) => openBuildPlan(g, ms ?? null)}
          onEditPlan={openEditPlan}
          onAddPlanNode={openAddPlanNode}
          onAddTask={(planId, d) => openAddTask(activeGoalHierarchy.goal.id, planId, d)}
          onEditTask={openEditTask}
        />
      )}

      {screen.kind === 'goal_detail' && !activeGoalHierarchy && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-6 text-center space-y-3">
          <p className="text-sm text-[var(--dl-ink-muted)]">
            {isFa ? 'این هدف دیگر در دسترس نیست.' : 'This goal is no longer available.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setReturnStack([]);
              setScreen({ kind: 'overview' });
            }}
            className="rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)]"
          >
            {isFa ? 'بازگشت به مستر پلنر' : 'Back to Overview'}
          </button>
        </div>
      )}

      {screen.kind === 'build_plan' && (
        <BuildYourPlanWorkspace
          selectedYear={selectedYear}
          existingGoal={screen.existingGoal}
          focusMilestone={screen.focusMilestone}
          onCancel={popScreen}
          onCommitted={(savedGoal) => {
            setSelectedYear(getPlanYearNumber(savedGoal.startDate, cal));
            setReturnStack([{ kind: 'overview' }]);
            setScreen({ kind: 'goal_detail', goalId: savedGoal.id, initialTab: 'summary' });
          }}
        />
      )}

      {screen.kind === 'workspace_view' && (
        <div className="space-y-4">
          {/* Clean Back & View Mode Bar */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={popScreen}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[38px]"
              >
                {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span>{isFa ? 'مستر پلنر' : 'Overview'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {[
                { id: 'structure' as const, label: isFa ? 'ساختار' : 'Structure', icon: <GitBranch className="w-3.5 h-3.5" /> },
                { id: 'timeline' as const, label: isFa ? 'زمان‌بندی' : 'Timeline', icon: <CalendarRange className="w-3.5 h-3.5" /> },
                { id: 'list' as const, label: isFa ? 'لیست' : 'List', icon: <List className="w-3.5 h-3.5" /> },
                { id: 'months' as const, label: isFa ? 'ماه‌ها' : 'Months', icon: <Calendar className="w-3.5 h-3.5" /> },
              ].map((v) => {
                const active = screen.mode === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setScreen({ kind: 'workspace_view', mode: v.id })}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[36px] ${
                      active
                        ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                        : 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                    }`}
                  >
                    {v.icon}
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => openBuildPlan(null, null)}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--dl-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isFa ? 'هدف جدید' : 'Create Goal'}</span>
            </button>
          </div>

          {screen.mode === 'structure' && (
            <StructureTreeView
              hierarchies={activeHierarchies}
              onOpenGoal={(goalId) => openGoal(goalId, 'summary')}
              onAddChildPlan={(parent, lvl) => openAddPlanNode(parent, lvl)}
              onEditPlan={openEditPlan}
              onBreakDownPlan={(plan) => {
                if (plan.level === 'yearly') openBuildPlan(plan, null);
                else {
                  const root = plan.parentId
                    ? store.plans.find((p) => p.id === plan.parentId && !p.deletedAt) ?? null
                    : null;
                  if (root && root.level === 'yearly') openBuildPlan(root, plan);
                  else openBuildPlan(plan, null);
                }
              }}
              onAddTaskToPlan={(plan) => openAddTask(null, plan.id, today)}
              onEditTask={openEditTask}
            />
          )}

          {screen.mode === 'timeline' && (
            <TimelinePlanView
              hierarchies={activeHierarchies}
              selectedYear={selectedYear}
              onOpenMonthView={(anchor) =>
                setScreen({ kind: 'workspace_view', mode: 'months', monthAnchorIso: anchor })
              }
              onAddStepToRange={(parent, s, e) => openAddPlanNode(parent, 'monthly', s, e)}
              onAddTaskToDate={(planId, d) => openAddTask(null, planId, d)}
            />
          )}

          {screen.mode === 'list' && (
            <ListPlanView
              hierarchies={activeHierarchies}
              onEditPlan={openEditPlan}
              onEditTask={openEditTask}
            />
          )}

          {screen.mode === 'months' && (
            <MonthWeekPlanner
              selectedYear={selectedYear}
              initialAnchorIso={screen.monthAnchorIso ?? null}
              onAddPlanNode={(parent, lvl, s, e) => openAddPlanNode(parent, lvl, s, e)}
              onAddTask={(planId, d) => openAddTask(null, planId, d)}
              onEditTask={openEditTask}
            />
          )}
        </div>
      )}

      {/* Modals */}
      {planModal && (
        <PlanNodeFormModal
          mode={planModal.mode}
          level={planModal.level}
          parentPlan={planModal.parentPlan}
          editingPlan={planModal.editingPlan}
          defaultStartDate={planModal.defaultStartDate}
          defaultEndDate={planModal.defaultEndDate}
          onClose={() => setPlanModal(null)}
          onRequireRescheduleConfirm={(analysis) => setRescheduleAnalysis(analysis)}
        />
      )}

      {taskModal && (
        <MasterPlannerTaskModal
          goalId={taskModal.goalId}
          defaultPlanId={taskModal.defaultPlanId}
          defaultScheduledDate={taskModal.defaultScheduledDate}
          editingTask={taskModal.editingTask}
          onClose={() => setTaskModal(null)}
        />
      )}

      {rescheduleAnalysis && (
        <RescheduleConfirmModal
          analysis={rescheduleAnalysis}
          onClose={() => setRescheduleAnalysis(null)}
          onApplyWithReschedule={(updated) => {
            applyParentDateChangeWithReschedule(updated);
            setRescheduleAnalysis(null);
          }}
          onUpdateParentOnly={(orig) => {
            updatePlan(orig.parentPlan.id, {
              startDate: orig.newStartDate,
              endDate: orig.newEndDate,
              deadline: orig.newDeadline,
            });
            setRescheduleAnalysis(null);
          }}
        />
      )}
    </div>
  );
};
