import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  FolderKanban,
  GitBranch,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import {
  buildPlanTree,
  computeDeadlinesDashboard,
  computePlanRollup,
  computeTaskGroupProgress,
  type PlanTreeNode,
} from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import type { Plan, PlanLevel } from '../../schema/dayline';

export const PlanView: React.FC = () => {
  const {
    store,
    createPlan,
    deletePlan,
    createProject,
    incrementSeasonGoal,
    applyTemplateToDay,
    setActiveTab,
    setTaskStatus,
    setSelectedTaskId,
    openQuickAddWithDefaults,
  } = useDayline();

  const [subTab, setSubTab] = useState<'hierarchy' | 'projects' | 'seasons' | 'templates' | 'deadlines'>('hierarchy');
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanLevel, setNewPlanLevel] = useState<PlanLevel>('yearly');
  const [newPlanParentId, setNewPlanParentId] = useState<string>('');
  const [newPlanDeadline, setNewPlanDeadline] = useState<string>('');
  const [selectedYearId, setSelectedYearId] = useState<string | null>(null);
  const [selectedMonthId, setSelectedMonthId] = useState<string | null>(null);
  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);
  const [treeModalOpen, setTreeModalOpen] = useState(false);

  // Inline child creation modal/drawer state inside cards or tree
  const [inlineChildParent, setInlineChildParent] = useState<{ parentId: string; level: PlanLevel } | null>(null);
  const [inlineChildTitle, setInlineChildTitle] = useState('');

  const [newProjTitle, setNewProjTitle] = useState('');
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const activePlans = useMemo(
    () => (store?.plans ?? []).filter((p) => !p.deletedAt),
    [store?.plans]
  );

  const planTree = useMemo(() => {
    if (!store) return { roots: [], unlinkedPlanTasks: [] };
    return buildPlanTree(store.plans, store.tasks, store.subtasks);
  }, [store]);

  if (!store) return null;
  const lang = store.preferences.language;
  const t = getTranslations(lang).plan;
  const taskTr = getTranslations(lang).taskRow;
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const today = todayIso();
  const pctSign = lang === 'fa' ? '٪' : '%';

  const deadlines = computeDeadlinesDashboard(store.tasks, store.plans, store.projects, today);

  const yearlyPlans = activePlans.filter((p) => p.level === 'yearly');
  const monthlyPlansAll = activePlans.filter((p) => p.level === 'monthly');
  const weeklyPlansAll = activePlans.filter((p) => p.level === 'weekly');

  const visibleMonthly = selectedYearId
    ? monthlyPlansAll.filter((p) => p.parentId === selectedYearId)
    : monthlyPlansAll;

  const visibleWeekly = selectedMonthId
    ? weeklyPlansAll.filter((p) => p.parentId === selectedMonthId)
    : selectedYearId
      ? weeklyPlansAll.filter((p) => {
          if (p.parentId === selectedYearId) return true;
          return visibleMonthly.some((m) => m.id === p.parentId);
        })
      : weeklyPlansAll;

  const activeFilterPlanId = selectedWeekId ?? selectedMonthId ?? selectedYearId;
  const visibleDailyTasks = store.tasks.filter((tk) => {
    if (tk.deletedAt || tk.archivedAt) return false;
    if (activeFilterPlanId) {
      if (tk.planId === activeFilterPlanId) return true;
      if (!selectedWeekId && selectedMonthId) {
        return weeklyPlansAll.some((w) => w.parentId === selectedMonthId && tk.planId === w.id);
      }
      if (!selectedWeekId && !selectedMonthId && selectedYearId) {
        return (
          visibleMonthly.some((m) => tk.planId === m.id) ||
          visibleWeekly.some((w) => tk.planId === w.id)
        );
      }
      return false;
    }
    return Boolean(tk.planId) || tk.scheduledDate === today;
  });

  const parentCandidates: Plan[] =
    newPlanLevel === 'yearly'
      ? []
      : newPlanLevel === 'monthly'
        ? yearlyPlans
        : [...monthlyPlansAll, ...yearlyPlans];

  const handleCreateMainPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanTitle.trim()) return;
    const created = createPlan({
      title: newPlanTitle.trim(),
      level: newPlanLevel,
      parentId: newPlanLevel === 'yearly' ? null : newPlanParentId || null,
      startDate: today,
      endDate: newPlanDeadline || today,
      deadline: newPlanDeadline || null,
      calendarSystem: calSys,
    });
    setNewPlanTitle('');
    setNewPlanDeadline('');
    if (created.level === 'yearly') {
      setSelectedYearId(created.id);
      setSelectedMonthId(null);
      setSelectedWeekId(null);
    } else if (created.level === 'monthly') {
      setSelectedMonthId(created.id);
      setSelectedWeekId(null);
    } else {
      setSelectedWeekId(created.id);
    }
  };

  const handleAddInlineChild = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineChildParent || !inlineChildTitle.trim()) return;
    const created = createPlan({
      title: inlineChildTitle.trim(),
      level: inlineChildParent.level,
      parentId: inlineChildParent.parentId,
      startDate: today,
      endDate: today,
      deadline: null,
      calendarSystem: calSys,
    });
    setInlineChildTitle('');
    setInlineChildParent(null);
    if (created.level === 'monthly') {
      setSelectedYearId(inlineChildParent.parentId);
      setSelectedMonthId(created.id);
    } else if (created.level === 'weekly') {
      setSelectedWeekId(created.id);
    }
  };

  const renderPlanCard = (plan: Plan, isSelected: boolean, onSelect: () => void) => {
    const rollup = computePlanRollup(plan, store.plans, store.tasks, store.subtasks);
    const childPlanLevel: PlanLevel | null =
      plan.level === 'yearly' ? 'monthly' : plan.level === 'monthly' ? 'weekly' : null;
    const childBtnLabel =
      plan.level === 'yearly' ? t.addChildMonthly : plan.level === 'monthly' ? t.addChildWeekly : t.addChildTask;

    const isInlineHere = inlineChildParent?.parentId === plan.id;

    return (
      <div
        key={plan.id}
        data-testid={`plan-card-${plan.id}`}
        className={`rounded-xl border p-3.5 transition-colors ${
          isSelected
            ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/50 dark:bg-[#271F36]'
            : 'border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] hover:border-[#D4C7E3] dark:hover:border-[#4D3D66]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onSelect}
            className="text-start flex-1 min-w-0"
          >
            <h3 className="text-xs font-bold text-[#342A3D] dark:text-[#F2EDF7] leading-snug">{plan.title}</h3>
            {plan.deadline && (
              <div className="mt-1 text-[11px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                {t.deadlineLabel}: {formatDateLabel(plan.deadline, calSys, digits, false, lang)}
              </div>
            )}
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[11px] font-semibold text-[var(--dl-primary-text)] tabular-nums">
              {formatDigits(rollup.percent, digits)}{pctSign}
            </span>
            <button
              type="button"
              onClick={() => deletePlan(plan.id)}
              aria-label={t.deletePlanAria(plan.title)}
              className="p-1 rounded-md text-[#8D8298] hover:text-[#A94429] dark:hover:text-[#F09B85]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F2F5FA] dark:bg-[#241F2E]">
          <div className="h-full rounded-full bg-[var(--dl-primary)] transition-all" style={{ width: `${rollup.percent}%` }} />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[10px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
            {formatDigits(rollup.doneCount, digits)} {t.ofWord} {formatDigits(rollup.totalActive, digits)}
          </span>
          <div className="flex items-center gap-1">
            {childPlanLevel && (
              <button
                type="button"
                onClick={() => {
                  setInlineChildParent({ parentId: plan.id, level: childPlanLevel });
                  setInlineChildTitle('');
                }}
                className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90"
              >
                {childBtnLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                openQuickAddWithDefaults({
                  scheduledDate: today,
                  planId: plan.id,
                })
              }
              className="rounded-md border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-2 py-1 text-[10px] font-medium text-[#342A3D] dark:text-[#F2EDF7] hover:border-[var(--dl-primary)]"
            >
              {t.addChildTask}
            </button>
          </div>
        </div>

        {isInlineHere && (
          <form onSubmit={handleAddInlineChild} className="mt-2.5 flex items-center gap-1.5 pt-2 border-t border-[#ECEFF5] dark:border-[#2C2538]">
            <input
              type="text"
              autoFocus
              value={inlineChildTitle}
              onChange={(e) => setInlineChildTitle(e.target.value)}
              placeholder={t.newPlanPlaceholder}
              className="flex-1 min-w-0 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--dl-primary)] px-2.5 py-1.5 text-[11px] font-medium text-white"
            >
              {t.addGoalBtn}
            </button>
            <button
              type="button"
              onClick={() => setInlineChildParent(null)}
              className="p-1 text-[#8D8298] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]"
              aria-label={t.closeTree}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>
    );
  };

  const renderTreeNode = (node: PlanTreeNode, depth = 0): React.ReactNode => {
    const levelLabel =
      node.plan.level === 'yearly' ? t.yearly : node.plan.level === 'monthly' ? t.monthly : t.weekly;
    const childPlanLevel: PlanLevel | null =
      node.plan.level === 'yearly' ? 'monthly' : node.plan.level === 'monthly' ? 'weekly' : null;
    const isInlineHere = inlineChildParent?.parentId === node.plan.id;

    return (
      <div
        key={node.plan.id}
        className={depth > 0 ? 'relative ps-5 ms-3 border-s-2 border-[var(--dl-primary)]/35 pt-2' : 'pt-2'}
      >
        {depth > 0 && (
          <span
            aria-hidden="true"
            className="absolute start-0 top-6 w-4 border-t-2 border-[var(--dl-primary)]/35"
          />
        )}
        <div className="rounded-xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 font-semibold text-[var(--dl-primary-soft-ink)]">
                  {levelLabel}
                </span>
                {node.plan.deadline && (
                  <span className="text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                    {t.deadlineLabel}: {formatDateLabel(node.plan.deadline, calSys, digits, false, lang)}
                  </span>
                )}
              </div>
              <h4 className="mt-1 text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{node.plan.title}</h4>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[var(--dl-primary-text)] tabular-nums">
                {formatDigits(node.rollup.doneCount, digits)}/{formatDigits(node.rollup.totalActive, digits)} ({formatDigits(node.rollup.percent, digits)}{pctSign})
              </span>
              {childPlanLevel && (
                <button
                  type="button"
                  onClick={() => {
                    setInlineChildParent({ parentId: node.plan.id, level: childPlanLevel });
                    setInlineChildTitle('');
                  }}
                  className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-1 text-[11px] font-medium text-[var(--dl-primary-soft-ink)]"
                >
                  {node.plan.level === 'yearly' ? t.addChildMonthly : t.addChildWeekly}
                </button>
              )}
              <button
                type="button"
                onClick={() => openQuickAddWithDefaults({ scheduledDate: today, planId: node.plan.id })}
                className="rounded-md border border-[#D8E0EB] dark:border-[#3B334B] px-2 py-1 text-[11px] font-medium text-[#342A3D] dark:text-[#F2EDF7]"
              >
                {t.addChildTask}
              </button>
            </div>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F2F5FA] dark:bg-[#241F2E]">
            <div className="h-full rounded-full bg-[var(--dl-primary)]" style={{ width: `${node.rollup.percent}%` }} />
          </div>

          {isInlineHere && (
            <form onSubmit={handleAddInlineChild} className="mt-2.5 flex items-center gap-1.5 pt-2 border-t border-[#ECEFF5] dark:border-[#2C2538]">
              <input
                type="text"
                autoFocus
                value={inlineChildTitle}
                onChange={(e) => setInlineChildTitle(e.target.value)}
                placeholder={t.newPlanPlaceholder}
                className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-1.5 text-xs"
              />
              <button type="submit" className="rounded-lg bg-[var(--dl-primary)] px-3 py-1.5 text-xs font-medium text-white">
                {t.addGoalBtn}
              </button>
              <button type="button" onClick={() => setInlineChildParent(null)} className="p-1 text-[#8D8298]">
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>

        {/* Linked Daily Tasks inside the Tree */}
        {node.directTasks.length > 0 && (
          <div className="relative ps-5 ms-3 border-s-2 border-[#D8E0EB] dark:border-[#3B334B] pt-2 space-y-1.5">
            {node.directTasks.map((tk) => (
              <div
                key={tk.id}
                className="relative flex items-center justify-between gap-2 rounded-lg border border-[#ECEFF5] dark:border-[#2C2538] bg-[#FAFBFD] dark:bg-[#16131C] px-3 py-2 text-xs"
              >
                <span aria-hidden="true" className="absolute -start-5 top-1/2 w-4 border-t-2 border-[#D8E0EB] dark:border-[#3B334B]" />
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setTaskStatus(tk.id, tk.status === 'done' ? 'pending' : 'done')}
                    aria-label={tk.status === 'done' ? taskTr.returnPendingAria(tk.title) : taskTr.completeAria(tk.title)}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      tk.status === 'done'
                        ? 'border-[#3D7A5A] bg-[#3D7A5A] text-white'
                        : 'border-[#B9AEC5] dark:border-[#564B68]'
                    }`}
                  >
                    {tk.status === 'done' && <Check className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(tk.id)}
                    className={`truncate text-start font-medium ${
                      tk.status === 'done' ? 'line-through text-[#8D8298]' : 'text-[#342A3D] dark:text-[#F2EDF7]'
                    }`}
                  >
                    {tk.title}
                  </button>
                </div>
                <span className="text-[11px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums shrink-0">
                  {formatDigits(tk.estimatedMinutes, digits)} {taskTr.minUnit}
                </span>
              </div>
            ))}
          </div>
        )}

        {node.children.map((child) => renderTreeNode(child, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4">
        <h1 className="text-lg font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.title}</h1>
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F2F5FA] dark:bg-[#241F2E] p-1">
          {[
            { id: 'hierarchy', label: t.tabHierarchy },
            { id: 'projects', label: t.tabProjects },
            { id: 'seasons', label: t.tabSeasons },
            { id: 'templates', label: t.tabTemplates },
            { id: 'deadlines', label: t.tabDeadlines(formatDigits(deadlines.length, digits)) },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                subTab === tab.id ? 'bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] shadow-sm' : 'text-[#64596E] dark:text-[#B6ACC2] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hierarchy Tab: 4-Lane Year -> Month -> Week -> Day + Tree Chart Button */}
      {subTab === 'hierarchy' && (
        <div className="space-y-4">
          {/* Creation Form with Explicit Parent Selector & Tree Chart Trigger */}
          <form
            onSubmit={handleCreateMainPlan}
            className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 space-y-3"
          >
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
              <select
                value={newPlanLevel}
                onChange={(e) => {
                  const lvl = e.target.value as PlanLevel;
                  setNewPlanLevel(lvl);
                  if (lvl === 'yearly') setNewPlanParentId('');
                  else if (lvl === 'monthly') setNewPlanParentId(selectedYearId ?? yearlyPlans[0]?.id ?? '');
                  else setNewPlanParentId(selectedMonthId ?? monthlyPlansAll[0]?.id ?? yearlyPlans[0]?.id ?? '');
                }}
                aria-label={t.planLevelAria}
                className="rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-3 py-2 text-xs font-medium"
              >
                <option value="yearly">{t.yearlyOpt}</option>
                <option value="monthly">{t.monthlyOpt}</option>
                <option value="weekly">{t.weeklyOpt}</option>
              </select>

              {newPlanLevel !== 'yearly' && (
                <select
                  value={newPlanParentId}
                  onChange={(e) => setNewPlanParentId(e.target.value)}
                  aria-label={t.parentLabel}
                  className="rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-3 py-2 text-xs font-medium max-w-xs"
                >
                  <option value="">{t.noParentOpt}</option>
                  {parentCandidates.map((par) => (
                    <option key={par.id} value={par.id}>
                      ({par.level === 'yearly' ? t.yearly : t.monthly}) {par.title}
                    </option>
                  ))}
                </select>
              )}

              <input
                ref={titleInputRef}
                type="text"
                value={newPlanTitle}
                onChange={(e) => setNewPlanTitle(e.target.value)}
                placeholder={t.newPlanPlaceholder}
                className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-sm"
              />

              <input
                type="date"
                value={newPlanDeadline}
                onChange={(e) => setNewPlanDeadline(e.target.value)}
                aria-label={t.deadlineLabel}
                className="rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-2 text-xs tabular-nums"
              />

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {t.addGoalBtn}
              </button>

              <button
                type="button"
                onClick={() => setTreeModalOpen(true)}
                data-testid="open-tree-chart-btn"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90 whitespace-nowrap"
              >
                <GitBranch className="w-4 h-4" />
                {t.treeChartBtn}
              </button>
            </div>

            {activeFilterPlanId && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--dl-primary-soft)]/60 px-3 py-1.5 text-xs">
                <span className="text-[var(--dl-primary-soft-ink)] font-medium">{t.filteredByParent}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedYearId(null);
                    setSelectedMonthId(null);
                    setSelectedWeekId(null);
                  }}
                  className="font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {t.showAllFilter}
                </button>
              </div>
            )}
          </form>

          {/* 4-Column Cascading Planner (Year -> Month -> Week -> Daily Tasks) */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {/* Lane 1: Yearly */}
            <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#64596E] dark:text-[#B6ACC2]">{t.yearly}</h2>
                <span className="text-[11px] font-semibold text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                  {formatDigits(yearlyPlans.length, digits)}
                </span>
              </div>
              {yearlyPlans.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8D8298]">{t.noItemsLane}</p>
              ) : (
                <div className="space-y-2.5">
                  {yearlyPlans.map((p) =>
                    renderPlanCard(p, selectedYearId === p.id, () => {
                      const next = selectedYearId === p.id ? null : p.id;
                      setSelectedYearId(next);
                      setSelectedMonthId(null);
                      setSelectedWeekId(null);
                    })
                  )}
                </div>
              )}
            </div>

            {/* Lane 2: Monthly */}
            <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#64596E] dark:text-[#B6ACC2]">{t.monthly}</h2>
                <span className="text-[11px] font-semibold text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                  {formatDigits(visibleMonthly.length, digits)}
                </span>
              </div>
              {visibleMonthly.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8D8298]">{t.noItemsLane}</p>
              ) : (
                <div className="space-y-2.5">
                  {visibleMonthly.map((p) =>
                    renderPlanCard(p, selectedMonthId === p.id, () => {
                      const next = selectedMonthId === p.id ? null : p.id;
                      setSelectedMonthId(next);
                      setSelectedWeekId(null);
                    })
                  )}
                </div>
              )}
            </div>

            {/* Lane 3: Weekly */}
            <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#64596E] dark:text-[#B6ACC2]">{t.weekly}</h2>
                <span className="text-[11px] font-semibold text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                  {formatDigits(visibleWeekly.length, digits)}
                </span>
              </div>
              {visibleWeekly.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8D8298]">{t.noItemsLane}</p>
              ) : (
                <div className="space-y-2.5">
                  {visibleWeekly.map((p) =>
                    renderPlanCard(p, selectedWeekId === p.id, () => {
                      setSelectedWeekId(selectedWeekId === p.id ? null : p.id);
                    })
                  )}
                </div>
              )}
            </div>

            {/* Lane 4: Linked Daily Tasks */}
            <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[#64596E] dark:text-[#B6ACC2]">{t.dailyCol}</h2>
                <button
                  type="button"
                  onClick={() =>
                    openQuickAddWithDefaults({
                      scheduledDate: today,
                      planId: activeFilterPlanId,
                    })
                  }
                  className="text-[11px] font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {t.addChildTask}
                </button>
              </div>
              {visibleDailyTasks.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8D8298]">{t.noTasksLane}</p>
              ) : (
                <div className="space-y-2">
                  {visibleDailyTasks.map((tk) => (
                    <div
                      key={tk.id}
                      className="rounded-xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-3 flex items-start gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => setTaskStatus(tk.id, tk.status === 'done' ? 'pending' : 'done')}
                        aria-label={tk.status === 'done' ? taskTr.returnPendingAria(tk.title) : taskTr.completeAria(tk.title)}
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          tk.status === 'done'
                            ? 'border-[#3D7A5A] bg-[#3D7A5A] text-white'
                            : 'border-[#B9AEC5] dark:border-[#564B68]'
                        }`}
                      >
                        {tk.status === 'done' && <Check className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(tk.id)}
                        className="text-start flex-1 min-w-0"
                      >
                        <div
                          className={`text-xs font-semibold leading-snug ${
                            tk.status === 'done' ? 'line-through text-[#8D8298]' : 'text-[#342A3D] dark:text-[#F2EDF7]'
                          }`}
                        >
                          {tk.title}
                        </div>
                        <div className="mt-1 text-[10px] text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                          {tk.scheduledDate ? formatDateLabel(tk.scheduledDate, calSys, digits, false, lang) : ''} · {formatDigits(tk.estimatedMinutes, digits)} {taskTr.minUnit}
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full Tree Chart Modal */}
      {treeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={t.treeChartTitle}
        >
          <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-[#F8FAFD] dark:bg-[#121016] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <GitBranch className="w-5 h-5 text-[var(--dl-primary-text)]" />
                  <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.treeChartTitle}</h2>
                </div>
                <p className="text-xs text-[#64596E] dark:text-[#B6ACC2] mt-0.5">{t.treeChartDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => setTreeModalOpen(false)}
                aria-label={t.closeTree}
                className="rounded-lg p-2 text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {planTree.roots.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.noItemsLane}</p>
              ) : (
                planTree.roots.map((root) => renderTreeNode(root, 0))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Projects & Life Areas Tab */}
      {subTab === 'projects' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newProjTitle.trim()) return;
              createProject(newProjTitle.trim(), store.lifeAreas[0]?.id ?? null, null);
              setNewProjTitle('');
            }}
            className="flex items-center gap-2 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4"
          >
            <input
              type="text"
              value={newProjTitle}
              onChange={(e) => setNewProjTitle(e.target.value)}
              placeholder={t.newProjectPlaceholder}
              className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {t.createProjectBtn}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {store.projects
              .filter((p) => !p.deletedAt)
              .map((proj) => {
                const area = store.lifeAreas.find((a) => a.id === proj.lifeAreaId);
                const projTasks = store.tasks.filter((tk) => tk.projectId === proj.id && !tk.deletedAt && !tk.archivedAt);
                const stats = computeTaskGroupProgress(projTasks, store.subtasks);
                return (
                  <div key={proj.id} className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FolderKanban className="w-4 h-4 text-[var(--dl-primary-text)]" />
                        <h3 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{proj.title}</h3>
                      </div>
                      <span className="text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">{formatDigits(stats.percent, digits)}{pctSign}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#64596E] dark:text-[#B6ACC2]">
                      {area ? `${t.areaPrefix}: ${area.title}` : t.areaGeneral}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="tabular-nums">{formatDigits(stats.totalActive, digits)} {t.activeTasksSuffix}</span>
                    </p>
                    <div className="mt-3 h-1.5 w-full rounded-full bg-[#F2F5FA] dark:bg-[#241F2E] overflow-hidden">
                      <div className="h-full rounded-full bg-[#3D7A5A]" style={{ width: `${stats.percent}%` }} />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Seasons Tab */}
      {subTab === 'seasons' && (
        <div className="space-y-4">
          {store.seasons
            .filter((s) => !s.deletedAt)
            .map((season) => {
              const goals = store.seasonGoals.filter((g) => g.seasonId === season.id && !g.deletedAt);
              return (
                <div key={season.id} className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[var(--dl-primary-text)] font-medium">
                      <Sparkles className="w-4 h-4" />
                      <span>{t.activeSeason}</span>
                    </div>
                    <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7] mt-1">{season.title}</h2>
                    <p className="text-xs text-[#64596E] dark:text-[#B6ACC2] mt-0.5">{season.theme}</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {goals.map((g) => {
                      const pct = Math.min(100, Math.round((g.currentCount / g.targetCount) * 100));
                      return (
                        <div key={g.id} className="rounded-xl border border-[#ECEFF5] dark:border-[#2C2538] bg-[#FAFBFD] dark:bg-[#16131C] p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#342A3D] dark:text-[#F2EDF7]">{g.title}</span>
                            <span className="text-xs text-[var(--dl-primary-text)] tabular-nums">
                              {formatDigits(g.currentCount, digits)} / {formatDigits(g.targetCount, digits)} {g.unit}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full rounded-full bg-[#E8EEF8] dark:bg-[#241F2E] overflow-hidden">
                            <div className="h-full rounded-full bg-[var(--dl-primary)]" style={{ width: `${pct}%` }} />
                          </div>
                          <div className="mt-2.5 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => incrementSeasonGoal(g.id, -1)}
                              className="rounded-md border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] px-2.5 py-1 text-xs"
                            >
                              {formatDigits('-1', digits)}
                            </button>
                            <button
                              type="button"
                              onClick={() => incrementSeasonGoal(g.id, 1)}
                              className="rounded-md bg-[var(--dl-primary-soft)] px-2.5 py-1 text-xs font-medium text-[var(--dl-primary-soft-ink)]"
                            >
                              {t.progressPlusOne}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* Templates Tab */}
      {subTab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {store.templates
            .filter((tpl) => !tpl.deletedAt)
            .map((tpl) => (
              <div key={tpl.id} className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[var(--dl-primary-text)]" />
                    <h3 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{tpl.title}</h3>
                  </div>
                  <p className="mt-1 text-xs text-[#64596E] dark:text-[#B6ACC2]">{tpl.description}</p>
                  <ul className="mt-3 space-y-1 text-xs text-[#342A3D] dark:text-[#F2EDF7]">
                    {tpl.items.map((it, idx) => (
                      <li key={idx} className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#3D7A5A] dark:text-[#74BA94]" />
                        <span>{it.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    applyTemplateToDay(tpl.id, today);
                    setActiveTab('today');
                  }}
                  className="w-full rounded-lg bg-[var(--dl-primary-soft)] py-2 text-xs font-medium text-[var(--dl-primary-soft-ink)] hover:opacity-90"
                >
                  {t.applyTemplateBtn}
                </button>
              </div>
            ))}
        </div>
      )}

      {/* Deadlines Dashboard Tab */}
      {subTab === 'deadlines' && (
        <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
          <div className="flex items-center gap-2 mb-4">
            <CalendarClock className="w-4 h-4 text-[var(--dl-primary-text)]" />
            <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.deadlinesBoardTitle}</h2>
          </div>
          {deadlines.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.noDeadlines}</p>
          ) : (
            <div className="divide-y divide-[#F2F5FA] dark:divide-[#272133]">
              {deadlines.map((d) => (
                <div key={`${d.kind}-${d.id}`} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <span className="font-semibold text-[#342A3D] dark:text-[#F2EDF7]">{d.title}</span>
                    <span className="ms-2 text-[#64596E] dark:text-[#B6ACC2]">
                      ({d.kind === 'task' ? t.kindTask : d.kind === 'plan' ? t.kindPlan : t.kindProject})
                    </span>
                  </div>
                  <div className="text-end tabular-nums">
                    <div className={d.isOverdue ? 'font-bold text-[#A94429] dark:text-[#F09B85]' : 'text-[#342A3D] dark:text-[#F2EDF7]'}>
                      {formatDateLabel(d.deadline, calSys, digits, true, lang)}
                    </div>
                    <div className="text-[11px] text-[#64596E] dark:text-[#B6ACC2]">
                      {d.daysRemaining < 0
                        ? t.daysOverdue(formatDigits(Math.abs(d.daysRemaining), digits))
                        : d.daysRemaining === 0
                          ? t.today
                          : t.daysLeft(formatDigits(d.daysRemaining, digits))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
