import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  FolderTree,
  Layers,
  Plus,
  Target,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, formatMinutesLabel, todayIso } from '../../core/calendar';
import { buildPlanTree, computeTaskDurationRollup, type PlanTreeNode } from '../../core/planner';
import { getTranslations } from '../../i18n/translations';
import type { Plan, PlanLevel } from '../../schema/dayline';
import { TaskRow } from '../shared/TaskRow';
import { SwipeableActionRow } from '../shared/SwipeableActionRow';

function collectAllPlanIds(nodes: PlanTreeNode[]): string[] {
  const ids: string[] = [];
  const walk = (n: PlanTreeNode) => {
    ids.push(n.plan.id);
    n.children.forEach(walk);
  };
  nodes.forEach(walk);
  return ids;
}

function findNodeAndTrail(nodes: PlanTreeNode[], targetId: string, trail: Plan[] = []): { node: PlanTreeNode; trail: Plan[] } | null {
  for (const n of nodes) {
    const nextTrail = [...trail, n.plan];
    if (n.plan.id === targetId) return { node: n, trail: nextTrail };
    const found = findNodeAndTrail(n.children, targetId, nextTrail);
    if (found) return found;
  }
  return null;
}

function collectNodeDurations(node: PlanTreeNode, subtasks: NonNullable<ReturnType<typeof useDayline>['store']>['subtasks']) {
  let est = 0;
  let actual = 0;
  let remaining = 0;
  for (const tk of node.directTasks) {
    const r = computeTaskDurationRollup(tk, subtasks);
    est += r.totalEstimatedMinutes;
    actual += r.actualMinutes;
    remaining += r.remainingMinutes;
  }
  for (const child of node.children) {
    const cr = collectNodeDurations(child, subtasks);
    est += cr.est;
    actual += cr.actual;
    remaining += cr.remaining;
  }
  return { est, actual, remaining };
}

export const MasterPlannerView: React.FC = () => {
  const {
    store,
    createPlan,
    duplicatePlan,
    deletePlan,
    createTask,
    openDetail,
    openQuickAddWithDefaults,
    updateViewPreferences,
  } = useDayline();

  const [newPlanLevel, setNewPlanLevel] = useState<PlanLevel>('yearly');
  const [newPlanParentId, setNewPlanParentId] = useState<string>('');
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanDeadline, setNewPlanDeadline] = useState('');
  const [inlineChildOpenFor, setInlineChildOpenFor] = useState<string | null>(null);
  const [inlineChildTitle, setInlineChildTitle] = useState('');
  const [siblingWeights, setSiblingWeights] = useState<Record<string, number>>({});

  const today = todayIso();

  const treeData = useMemo(() => {
    if (!store) return { roots: [] as PlanTreeNode[], unlinkedPlanTasks: [] };
    return buildPlanTree(store.plans, store.tasks, store.subtasks);
  }, [store]);

  const allPlanIds = useMemo(() => collectAllPlanIds(treeData.roots), [treeData.roots]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const t = getTranslations(lang).plan;

  const vp = store.preferences.viewPreferences;
  const mode = vp.masterPlannerMode;
  const periodLevel = vp.masterPlannerPeriodLevel;
  const focusedPlanId = vp.focusedPlanId;
  const expandedSet = new Set(vp.expandedPlanIds);

  const activePlans = store.plans.filter((p) => !p.deletedAt);

  const focusedMatch = focusedPlanId ? findNodeAndTrail(treeData.roots, focusedPlanId) : null;
  const visibleRoots = focusedMatch ? [focusedMatch.node] : treeData.roots;
  const breadcrumbTrail = focusedMatch ? focusedMatch.trail : [];

  const sortSiblings = (nodes: PlanTreeNode[]) => {
    return [...nodes].sort((a, b) => {
      const wa = siblingWeights[a.plan.id] ?? 0;
      const wb = siblingWeights[b.plan.id] ?? 0;
      if (wa !== wb) return wa - wb;
      return a.plan.startDate.localeCompare(b.plan.startDate);
    });
  };

  const swapSiblings = (siblings: PlanTreeNode[], idx: number, dir: 'up' | 'down') => {
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= siblings.length) return;
    const ordered = siblings.map((n, i) => ({ id: n.plan.id, weight: siblingWeights[n.plan.id] ?? i * 10 }));
    const nextWeights: Record<string, number> = { ...siblingWeights };
    ordered.forEach((item, i) => {
      nextWeights[item.id] = i * 10;
    });
    const aId = ordered[idx].id;
    const bId = ordered[targetIdx].id;
    const tmp = nextWeights[aId];
    nextWeights[aId] = nextWeights[bId];
    nextWeights[bId] = tmp;
    setSiblingWeights(nextWeights);
  };

  const toggleExpand = (id: string) => {
    const next = expandedSet.has(id)
      ? vp.expandedPlanIds.filter((x) => x !== id)
      : [...vp.expandedPlanIds, id];
    updateViewPreferences({ expandedPlanIds: next });
  };

  const expandAll = () => updateViewPreferences({ expandedPlanIds: allPlanIds });
  const collapseAll = () => updateViewPreferences({ expandedPlanIds: [] });

  const parentCandidates = activePlans.filter((p) =>
    newPlanLevel === 'monthly' ? p.level === 'yearly' : newPlanLevel === 'weekly' ? p.level === 'monthly' || p.level === 'yearly' : false
  );

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlanTitle.trim()) return;
    const yr = today.slice(0, 4);
    const created = createPlan({
      level: newPlanLevel,
      parentId: newPlanLevel === 'yearly' ? null : newPlanParentId || focusedPlanId || null,
      title: newPlanTitle.trim(),
      description: '',
      goalIds: [],
      startDate: newPlanLevel === 'yearly' ? `${yr}-01-01` : today,
      endDate: newPlanDeadline || (newPlanLevel === 'yearly' ? `${yr}-12-31` : today),
      deadline: newPlanDeadline || null,
      calendarSystem: calSys,
    });
    if (created.parentId && !expandedSet.has(created.parentId)) {
      updateViewPreferences({ expandedPlanIds: [...vp.expandedPlanIds, created.parentId] });
    }
    setNewPlanTitle('');
    setNewPlanDeadline('');
  };

  const levelLabel = (lvl: PlanLevel) =>
    lvl === 'yearly' ? (isFa ? 'سالانه' : 'Yearly') : lvl === 'monthly' ? (isFa ? 'ماهانه' : 'Monthly') : isFa ? 'هفتگی' : 'Weekly';

  const renderTreeNode = (node: PlanTreeNode, siblings: PlanTreeNode[], idx: number, depth: number) => {
    const hasChildren = node.children.length > 0 || node.directTasks.length > 0;
    const isExpanded = expandedSet.has(node.plan.id) || depth === 0 || focusedPlanId === node.plan.id;
    const dur = collectNodeDurations(node, store.subtasks);
    const childLevel: PlanLevel = node.plan.level === 'yearly' ? 'monthly' : 'weekly';
    const sortedChildren = sortSiblings(node.children);

    return (
      <div key={node.plan.id} className={depth > 0 ? 'ms-4 sm:ms-6 border-s-2 border-[var(--dl-border)] ps-3 sm:ps-4 space-y-2' : 'space-y-2'}>
        <SwipeableActionRow
          testId={`mp-plan-${node.plan.id}`}
          itemLabel={node.plan.title}
          onEdit={() => openDetail({ kind: 'plan', id: node.plan.id })}
          onDelete={() => deletePlan(node.plan.id)}
          moreActions={[
            {
              id: 'duplicate',
              label: isFa ? 'کپی برنامه' : 'Duplicate',
              icon: <Copy className="w-3.5 h-3.5" />,
              onSelect: () => duplicatePlan(node.plan.id),
            },
            {
              id: 'focus',
              label: focusedPlanId === node.plan.id ? (isFa ? 'خروج از تمرکز شاخه' : 'Clear Branch Focus') : isFa ? 'تمرکز روی شاخه' : 'Focus Branch',
              icon: <Crosshair className="w-3.5 h-3.5" />,
              onSelect: () =>
                updateViewPreferences({ focusedPlanId: focusedPlanId === node.plan.id ? null : node.plan.id }),
            },
            {
              id: 'add_task',
              label: isFa ? 'افزودن تسک' : 'Add Task',
              icon: <Plus className="w-3.5 h-3.5" />,
              onSelect: () => openQuickAddWithDefaults({ scheduledDate: today, planId: node.plan.id }),
            },
          ]}
          surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3 space-y-2 hover:border-[var(--dl-primary)] transition-colors"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => toggleExpand(node.plan.id)}
                aria-label={isExpanded ? (isFa ? 'بستن شاخه' : 'Collapse branch') : isFa ? 'باز کردن شاخه' : 'Expand branch'}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] shrink-0"
              >
                {hasChildren ? (
                  isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--dl-border)]" />
                )}
              </button>

              <span className="rounded-md bg-[var(--dl-primary-soft)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--dl-primary-soft-ink)] shrink-0">
                {levelLabel(node.plan.level)}
              </span>

              <button
                type="button"
                onClick={() => openDetail({ kind: 'plan', id: node.plan.id })}
                className="text-start text-sm font-bold text-[var(--dl-ink)] hover:text-[var(--dl-primary-text)] truncate"
              >
                {node.plan.title}
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="text-xs font-bold text-[var(--dl-primary-text)] tabular-nums me-1">
                {formatDigits(node.rollup.percent, digits)}%
              </span>

              <button
                type="button"
                onClick={() =>
                  updateViewPreferences({ focusedPlanId: focusedPlanId === node.plan.id ? null : node.plan.id })
                }
                title={isFa ? 'تمرکز روی این شاخه' : 'Focus branch'}
                aria-label={isFa ? `تمرکز روی ${node.plan.title}` : `Focus ${node.plan.title}`}
                className={`rounded-lg p-1.5 text-xs ${
                  focusedPlanId === node.plan.id
                    ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                    : 'text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>

              {siblings.length > 1 && (
                <>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => swapSiblings(siblings, idx, 'up')}
                    aria-label={isFa ? 'انتقال به بالا' : 'Move up'}
                    className="rounded-lg p-1 text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === siblings.length - 1}
                    onClick={() => swapSiblings(siblings, idx, 'down')}
                    aria-label={isFa ? 'انتقال به پایین' : 'Move down'}
                    className="rounded-lg p-1 text-[var(--dl-ink-subtle)] hover:bg-[var(--dl-surface-muted)] disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              {node.plan.level !== 'weekly' && (
                <button
                  type="button"
                  onClick={() => setInlineChildOpenFor(inlineChildOpenFor === node.plan.id ? null : node.plan.id)}
                  className="rounded-lg border border-[var(--dl-border)] px-2 py-1 text-[11px] font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
                >
                  + {levelLabel(childLevel)}
                </button>
              )}

              <button
                type="button"
                onClick={() => openQuickAddWithDefaults({ scheduledDate: today, planId: node.plan.id })}
                className="rounded-lg bg-[var(--dl-primary-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--dl-primary-soft-ink)]"
              >
                + {isFa ? 'تسک' : 'Task'}
              </button>
            </div>
          </div>

          {/* Progress & Duration Rollups */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
            <span>
              {formatDateLabel(node.plan.startDate, calSys, digits, node.plan.level === 'yearly', lang)} →{' '}
              {formatDateLabel(node.plan.endDate, calSys, digits, node.plan.level === 'yearly', lang)}
              {node.plan.deadline && ` · ${isFa ? 'ددلاین:' : 'Due:'} ${formatDateLabel(node.plan.deadline, calSys, digits, node.plan.level === 'yearly', lang)}`}
            </span>
            <div className="flex items-center gap-3">
              <span>
                {formatDigits(node.rollup.doneCount, digits)}/{formatDigits(node.rollup.totalActive, digits)} {isFa ? 'مورد' : 'items'}
              </span>
              {dur.est > 0 && (
                <span>
                  {isFa ? 'برآورد:' : 'Est:'} {formatMinutesLabel(dur.est, digits, lang)} · {isFa ? 'باقی‌مانده:' : 'Rem:'}{' '}
                  {formatMinutesLabel(dur.remaining, digits, lang)}
                </span>
              )}
            </div>
          </div>

          <div className="h-1.5 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
            <div className="h-full bg-[var(--dl-primary)] transition-all" style={{ width: `${node.rollup.percent}%` }} />
          </div>

          {inlineChildOpenFor === node.plan.id && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inlineChildTitle.trim()) return;
                createPlan({
                  level: childLevel,
                  parentId: node.plan.id,
                  title: inlineChildTitle.trim(),
                  description: '',
                  goalIds: [],
                  startDate: node.plan.startDate,
                  endDate: node.plan.endDate,
                  deadline: node.plan.deadline,
                  calendarSystem: calSys,
                });
                if (!expandedSet.has(node.plan.id)) {
                  updateViewPreferences({ expandedPlanIds: [...vp.expandedPlanIds, node.plan.id] });
                }
                setInlineChildTitle('');
                setInlineChildOpenFor(null);
              }}
              className="flex items-center gap-2 pt-2 border-t border-[var(--dl-border-soft)]"
            >
              <input
                type="text"
                autoFocus
                value={inlineChildTitle}
                onChange={(e) => setInlineChildTitle(e.target.value)}
                placeholder={isFa ? `عنوان برنامه ${levelLabel(childLevel)} جدید...` : `New ${childLevel} plan title...`}
                className="flex-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] px-3 py-1.5 text-xs font-semibold"
              >
                {isFa ? 'ثبت' : 'Add'}
              </button>
            </form>
          )}
        </SwipeableActionRow>

        {isExpanded && (
          <div className="space-y-2">
            {sortedChildren.map((child, cIdx) => renderTreeNode(child, sortedChildren, cIdx, depth + 1))}
            {node.directTasks.length > 0 && (
              <div className="ms-4 sm:ms-6 space-y-1.5">
                {node.directTasks.map((tk) => (
                  <TaskRow key={tk.id} task={tk} compact showOrderControls />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const currentPeriodPlans = activePlans.filter((p) => {
    if (p.level !== periodLevel) return false;
    return p.startDate <= today && p.endDate >= today;
  });
  const fallbackPeriodPlans =
    currentPeriodPlans.length > 0
      ? currentPeriodPlans
      : activePlans.filter((p) => p.level === periodLevel);

  const yearlyCount = activePlans.filter((p) => p.level === 'yearly').length;
  const monthlyCount = activePlans.filter((p) => p.level === 'monthly').length;
  const weeklyCount = activePlans.filter((p) => p.level === 'weekly').length;

  return (
    <div className="space-y-4" data-testid="master-planner-view">
      {/* Header & Display Mode Switcher */}
      <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-[var(--dl-primary)]" />
              <span>{isFa ? 'برنامه‌ریز جامع (Master Planner)' : 'Master Planner'}</span>
            </h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
              {isFa
                ? 'ساختار یکپارچه سالانه، ماهانه، هفتگی و تسک‌ها با جمع پیشرفت و زمان خودکار.'
                : 'Unified hierarchy of Yearly, Monthly, Weekly plans and tasks with automatic progress & duration rollups.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-xl bg-[var(--dl-surface-muted)] p-1">
              {(
                [
                  { id: 'tree', en: 'Tree View', fa: 'نمای درختی' },
                  { id: 'period', en: 'Current Period', fa: 'بازه فعلی' },
                  { id: 'overview', en: 'Overview', fa: 'نمای کلی' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateViewPreferences({ masterPlannerMode: m.id })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === m.id ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-xs font-semibold' : 'text-[var(--dl-ink-muted)]'
                  }`}
                >
                  {isFa ? m.fa : m.en}
                </button>
              ))}
            </div>

            {mode === 'tree' && allPlanIds.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={expandAll}
                  className="rounded-lg border border-[var(--dl-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                >
                  {isFa ? 'باز کردن همه' : 'Expand All'}
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="rounded-lg border border-[var(--dl-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                >
                  {isFa ? 'بستن همه' : 'Collapse All'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Clickable Hierarchical Breadcrumbs */}
        {breadcrumbTrail.length > 0 && (
          <nav
            aria-label={isFa ? 'مسیر شاخه' : 'Master Planner breadcrumbs'}
            data-testid="master-planner-breadcrumbs"
            className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[var(--dl-primary-soft)] px-3 py-2 text-xs"
          >
            <button
              type="button"
              onClick={() => updateViewPreferences({ focusedPlanId: null })}
              className="font-semibold text-[var(--dl-primary-soft-ink)] hover:underline"
            >
              {isFa ? 'همه سال‌ها' : 'All Years'}
            </button>
            {breadcrumbTrail.map((item) => (
              <React.Fragment key={item.id}>
                <span className="text-[var(--dl-ink-subtle)]">/</span>
                <button
                  type="button"
                  onClick={() => updateViewPreferences({ focusedPlanId: item.id })}
                  className={`font-semibold hover:underline ${
                    item.id === focusedPlanId ? 'text-[var(--dl-ink)] underline' : 'text-[var(--dl-primary-soft-ink)]'
                  }`}
                >
                  {item.title}
                </button>
              </React.Fragment>
            ))}
          </nav>
        )}

        {/* Quick Create Plan Bar */}
        <form onSubmit={handleCreatePlan} className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 pt-2 border-t border-[var(--dl-border-soft)]">
          <select
            value={newPlanLevel}
            onChange={(e) => {
              const lvl = e.target.value as PlanLevel;
              setNewPlanLevel(lvl);
              if (lvl === 'yearly') setNewPlanParentId('');
            }}
            aria-label={t.planLevelAria}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs font-medium min-h-[40px]"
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
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs font-medium max-w-xs min-h-[40px]"
            >
              <option value="">{t.noParentOpt}</option>
              {parentCandidates.map((par) => (
                <option key={par.id} value={par.id}>
                  ({levelLabel(par.level)}) {par.title}
                </option>
              ))}
            </select>
          )}

          <input
            type="text"
            value={newPlanTitle}
            onChange={(e) => setNewPlanTitle(e.target.value)}
            placeholder={t.newPlanPlaceholder}
            className="flex-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[40px]"
          />

          <input
            type="date"
            value={newPlanDeadline}
            onChange={(e) => setNewPlanDeadline(e.target.value)}
            aria-label={t.deadlineLabel}
            className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
          />

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] whitespace-nowrap min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addGoalBtn}</span>
          </button>
        </form>
      </div>

      {/* Mode: Tree View */}
      {mode === 'tree' && (
        <div className="space-y-3">
          {visibleRoots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface)] p-8 text-center space-y-3">
              <Target className="w-8 h-8 mx-auto text-[var(--dl-primary)]" />
              <div className="text-sm font-bold text-[var(--dl-ink)]">
                {isFa ? 'هنوز برنامه‌ای در Master Planner ثبت نشده است' : 'No plans in Master Planner yet'}
              </div>
              <p className="text-xs text-[var(--dl-ink-muted)] max-w-md mx-auto">
                {isFa
                  ? 'با ایجاد اولین برنامه سالانه یا ماهانه، تمام تسک‌ها و زیربرنامه‌ها به‌صورت درختی مدیریت می‌شوند.'
                  : 'Create a yearly, monthly, or weekly plan above to organize goals, child plans, and linked tasks in one tree.'}
              </p>
              <button
                type="button"
                onClick={() => openQuickAddWithDefaults({ defaultType: 'goal', scheduledDate: today })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)]"
              >
                <Plus className="w-4 h-4" />
                <span>{isFa ? 'ساخت اولین برنامه' : 'Create First Plan'}</span>
              </button>
            </div>
          ) : (
            sortSiblings(visibleRoots).map((root, idx, arr) => renderTreeNode(root, arr, idx, 0))
          )}
        </div>
      )}

      {/* Mode: Current Period */}
      {mode === 'period' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1 w-fit">
            {(['yearly', 'monthly', 'weekly'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => updateViewPreferences({ masterPlannerPeriodLevel: lvl })}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  periodLevel === lvl ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs' : 'text-[var(--dl-ink-muted)]'
                }`}
              >
                {levelLabel(lvl)}
              </button>
            ))}
          </div>

          {fallbackPeriodPlans.length === 0 ? (
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-8 text-center text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'برای این سطح و بازه فعلی برنامه‌ای یافت نشد.' : `No ${periodLevel} plans found for the current period.`}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {fallbackPeriodPlans.map((p) => {
                const match = findNodeAndTrail(treeData.roots, p.id);
                if (!match) return null;
                const { node } = match;
                return (
                  <SwipeableActionRow
                    key={p.id}
                    testId={`mp-period-plan-${p.id}`}
                    itemLabel={p.title}
                    onEdit={() => openDetail({ kind: 'plan', id: p.id })}
                    onDelete={() => deletePlan(p.id)}
                    moreActions={[
                      {
                        id: 'duplicate',
                        label: isFa ? 'کپی برنامه' : 'Duplicate',
                        icon: <Copy className="w-3.5 h-3.5" />,
                        onSelect: () => duplicatePlan(p.id),
                      },
                      {
                        id: 'add_task',
                        label: isFa ? 'افزودن تسک' : 'Add Task',
                        icon: <Plus className="w-3.5 h-3.5" />,
                        onSelect: () => openQuickAddWithDefaults({ scheduledDate: today, planId: p.id }),
                      },
                    ]}
                    surfaceClassName="border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[var(--dl-primary-text)]">{levelLabel(p.level)}</span>
                        <button
                          type="button"
                          onClick={() => openDetail({ kind: 'plan', id: p.id })}
                          className="block text-start text-sm font-bold text-[var(--dl-ink)] hover:underline"
                        >
                          {p.title}
                        </button>
                      </div>
                      <span className="text-xs font-bold text-[var(--dl-primary-text)] tabular-nums">
                        {formatDigits(node.rollup.percent, digits)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--dl-surface-muted)] overflow-hidden">
                      <div className="h-full bg-[var(--dl-primary)]" style={{ width: `${node.rollup.percent}%` }} />
                    </div>
                    {node.directTasks.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {node.directTasks.slice(0, 5).map((tk) => (
                          <TaskRow key={tk.id} task={tk} compact />
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => openQuickAddWithDefaults({ scheduledDate: today, planId: p.id })}
                      className="text-xs font-semibold text-[var(--dl-primary-text)] hover:underline"
                    >
                      + {isFa ? 'افزودن تسک به این بازه' : 'Add task to period'}
                    </button>
                  </SwipeableActionRow>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mode: Overview */}
      {mode === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: isFa ? 'برنامه‌های سالانه' : 'Yearly Plans', count: yearlyCount, level: 'yearly' as PlanLevel },
            { label: isFa ? 'برنامه‌های ماهانه' : 'Monthly Plans', count: monthlyCount, level: 'monthly' as PlanLevel },
            { label: isFa ? 'برنامه‌های هفتگی' : 'Weekly Plans', count: weeklyCount, level: 'weekly' as PlanLevel },
          ].map((stat) => {
            const list = activePlans.filter((p) => p.level === stat.level);
            return (
              <div key={stat.level} className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--dl-ink-muted)]">
                    <Layers className="w-4 h-4 text-[var(--dl-primary)]" />
                    <span>{stat.label}</span>
                  </div>
                  <span className="text-base font-bold text-[var(--dl-ink)] tabular-nums">{formatDigits(stat.count, digits)}</span>
                </div>
                <div className="space-y-1.5">
                  {list.slice(0, 6).map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => openDetail({ kind: 'plan', id: pl.id })}
                      className="w-full text-start rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-primary)] truncate"
                    >
                      {pl.title}
                    </button>
                  ))}
                  {list.length === 0 && (
                    <p className="text-xs text-[var(--dl-ink-subtle)]">{isFa ? 'موردی نیست' : 'None yet'}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
