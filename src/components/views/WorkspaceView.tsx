import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Flame,
  Grid2x2,
  Inbox,
  LayoutGrid,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Tag as TagIcon,
  Timer,
  Trash2,
  UploadCloud,
  Wallet,
} from 'lucide-react';
import { useDayline, type WorkspaceSection } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits, todayIso } from '../../core/calendar';
import {
  CURRENCY_META,
  DEFAULT_BUDGET_CATEGORIES,
  computeBudgetSummary,
  formatCurrencyAmount,
  getEisenhowerQuadrant,
  resolveBudgetCategoryColor,
} from '../../core/planner';
import type { CurrencyCode, MoneyEntry } from '../../schema/dayline';
import { TaskRow } from '../shared/TaskRow';
import { IntegrationsBackupPanel, SettingsPanel, SyncAndConflictsPanel } from './WorkspaceOps';
import { getTranslations } from '../../i18n/translations';

type ToolSectionId = Exclude<WorkspaceSection, 'launcher'>;

const SECTION_ITEMS: Array<{ id: ToolSectionId; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'inbox', icon: Inbox },
  { id: 'eisenhower', icon: Grid2x2 },
  { id: 'money', icon: Wallet },
  { id: 'focus', icon: Timer },
  { id: 'tags', icon: TagIcon },
  { id: 'habits', icon: Flame },
  { id: 'archive', icon: Archive },
  { id: 'sync', icon: RefreshCw },
  { id: 'integrations', icon: UploadCloud },
  { id: 'settings', icon: Settings },
];

const BUDGET_COLOR_PRESETS = ['#8E7AB5', '#5FA876', '#E28B6D', '#5D8FC2', '#D984A7', '#D6AD4B', '#4AA39A', '#E06D53'];

export const WorkspaceView: React.FC = () => {
  const {
    store,
    workspaceSection,
    setWorkspaceSection,
    createTask,
    updateTask,
    restoreTask,
    createTag,
    createHabit,
    addMoneyEntry,
    deleteMoneyEntry,
    updateMoneySettings,
    addBudgetCategory,
    deleteBudgetCategory,
    recordFocusSession,
  } = useDayline();

  const [inboxTitle, setInboxTitle] = useState('');
  const [tagName, setTagName] = useState('');
  const [tagParent, setTagParent] = useState('');
  const [habitTitle, setHabitTitle] = useState('');

  // Budget form state
  const [moneyTitle, setMoneyTitle] = useState('');
  const [moneyAmount, setMoneyAmount] = useState('');
  const [moneyKind, setMoneyKind] = useState<MoneyEntry['kind']>('variable');
  const [moneyCategory, setMoneyCategory] = useState('');
  const [moneyDate, setMoneyDate] = useState(todayIso());
  const [newBudgetTag, setNewBudgetTag] = useState('');
  const [newBudgetTagColor, setNewBudgetTagColor] = useState('#4AA39A');
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  // Focus timer state
  const [focusDuration, setFocusDuration] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [focusTaskId, setFocusTaskId] = useState('');

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          const selected = store?.tasks.find((t) => t.id === focusTaskId);
          recordFocusSession({
            taskId: selected?.id ?? null,
            taskTitle: selected?.title ?? null,
            durationMinutes: focusDuration,
            startedAt: new Date(Date.now() - focusDuration * 60000).toISOString(),
            endedAt: new Date().toISOString(),
            completed: true,
          });
          return focusDuration * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, focusDuration, focusTaskId, recordFocusSession, store?.tasks]);

  if (!store) return null;
  const lang = store.preferences.language;
  const bundle = getTranslations(lang);
  const t = bundle.workspace;
  const tRow = bundle.taskRow;
  const digits = store.preferences.digitStyle;
  const today = todayIso();

  const activeTasks = store.tasks.filter((tItem) => !tItem.deletedAt && !tItem.archivedAt);
  const inboxTasks = activeTasks.filter((tItem) => !tItem.scheduledDate && tItem.status === 'pending');
  const pendingTasks = activeTasks.filter((tItem) => tItem.status === 'pending');

  const budgetCategories =
    store.moneySettings.categories && store.moneySettings.categories.length > 0
      ? store.moneySettings.categories
      : DEFAULT_BUDGET_CATEGORIES;
  const currency = store.moneySettings.currency;
  const budgetSummary = computeBudgetSummary(store.moneySettings, store.moneyEntries, today);
  const effectiveMoneyCategory = moneyCategory || budgetCategories[0]?.name || t.moneyGeneralCat;

  const wontDoTasks = store.tasks.filter((tItem) => !tItem.deletedAt && tItem.status === 'wont_do');
  const archivedTasks = store.tasks.filter((tItem) => !tItem.deletedAt && Boolean(tItem.archivedAt));
  const deletedTasks = store.tasks.filter((tItem) => Boolean(tItem.deletedAt));

  const formatTimer = (secs: number) => {
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    return formatDigits(`${mm}:${ss}`, digits);
  };

  const sectionMetric = (id: ToolSectionId): string => {
    switch (id) {
      case 'inbox':
        return formatDigits(inboxTasks.length, digits);
      case 'eisenhower':
        return formatDigits(pendingTasks.length, digits);
      case 'money':
        return formatCurrencyAmount(budgetSummary.remaining, currency, digits, lang);
      case 'focus':
        return formatDigits(store.focusSessions.filter((f) => !f.deletedAt).length, digits);
      case 'tags':
        return formatDigits(store.tags.filter((tg) => !tg.deletedAt).length, digits);
      case 'habits':
        return formatDigits(store.habits.filter((h) => !h.deletedAt).length, digits);
      case 'archive':
        return formatDigits(wontDoTasks.length + archivedTasks.length + deletedTasks.length, digits);
      case 'sync':
        return formatDigits(store.outbox.filter((o) => o.status !== 'synced').length, digits);
      case 'integrations':
        return 'v30';
      case 'settings':
        return lang === 'fa' ? 'تنظیمات' : 'Prefs';
    }
  };

  // SVG Donut math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;
  const pieSegments = budgetSummary.categoryBreakdown.map((item) => {
    const share = budgetSummary.totalOut > 0 ? item.amount / budgetSummary.totalOut : 0;
    const dash = share * circumference;
    const seg = {
      ...item,
      dash,
      offset: -runningOffset,
    };
    runningOffset += dash;
    return seg;
  });

  const priorityBadge = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return { label: tRow.priorityUrgent, cls: 'bg-[#FDF5F2] dark:bg-[#33201C] text-[#A94429] dark:text-[#F09B85] border-[#E5C6B8] dark:border-[#5D362D]' };
      case 'high':
        return { label: tRow.priorityHigh, cls: 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] border-[#D4C7E3] dark:border-[#3B304D]' };
      case 'medium':
        return { label: tRow.priorityMedium, cls: 'bg-[#F4F7FC] dark:bg-[#192131] text-[#2A3F66] dark:text-[#A9C2EB] border-[#DCE5F4] dark:border-[#303B52]' };
      default:
        return { label: tRow.priorityLow, cls: 'bg-[#F4F9F3] dark:bg-[#16231C] text-[#224A34] dark:text-[#8CD1AC] border-[#B9D1B3] dark:border-[#2E4D3E]' };
    }
  };

  // ---------- ICON GRID LAUNCHER ----------
  if (workspaceSection === 'launcher') {
    return (
      <div className="space-y-5" data-testid="workspace-launcher">
        <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary)] flex items-center justify-center">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.launcherTitle}</h1>
              <p className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.launcherDesc}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {SECTION_ITEMS.map((sec) => {
            const Icon = sec.icon;
            return (
              <button
                key={sec.id}
                type="button"
                data-testid={`workspace-card-${sec.id}`}
                onClick={() => setWorkspaceSection(sec.id)}
                className="group rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 text-start hover:border-[var(--dl-primary)] hover:shadow-sm transition-all flex flex-col justify-between gap-4 min-h-[136px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="h-11 w-11 rounded-2xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary)] flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="rounded-lg bg-[#F2F5FA] dark:bg-[#241F2E] px-2 py-0.5 text-[11px] font-semibold text-[#342A3D] dark:text-[#F2EDF7] font-mono-num">
                    {sectionMetric(sec.id)}
                  </span>
                </div>
                <div>
                  <div className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7] group-hover:text-[var(--dl-primary-text)] transition-colors">
                    {t.sections[sec.id]}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#64596E] dark:text-[#B6ACC2] line-clamp-2">
                    {t.sectionDescs[sec.id]}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- ACTIVE WORKSPACE TOOL ----------
  return (
    <div className="space-y-4">
      {/* Top Back to Launcher + Quick Icon Strip */}
      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="workspace-back-btn"
          onClick={() => setWorkspaceSection('launcher')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8E0EB] dark:border-[#3B334B] bg-[#FAFBFD] dark:bg-[#16131C] px-3 py-2 text-xs font-semibold text-[#342A3D] dark:text-[#F2EDF7] hover:border-[var(--dl-primary)] min-h-[38px]"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--dl-primary)]" />
          <span>{t.allToolsBtn}</span>
        </button>

        <div className="flex flex-wrap items-center gap-1 flex-1 py-0.5">
          {SECTION_ITEMS.map((sec) => {
            const Icon = sec.icon;
            const active = workspaceSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                data-testid={`workspace-nav-${sec.id}`}
                onClick={() => setWorkspaceSection(sec.id)}
                title={t.sections[sec.id]}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors min-h-[36px] ${
                  active
                    ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                    : 'text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--dl-primary)]' : ''}`} />
                <span className="hidden sm:inline">{t.sections[sec.id]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* INBOX */}
      {workspaceSection === 'inbox' && (
        <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.inboxTitle}</h2>
            <span className="text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
              {t.itemsCount(formatDigits(inboxTasks.length, digits))}
            </span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!inboxTitle.trim()) return;
              createTask({ title: inboxTitle.trim(), scheduledDate: null });
              setInboxTitle('');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inboxTitle}
              onChange={(e) => setInboxTitle(e.target.value)}
              placeholder={t.inboxPlaceholder}
              className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)]"
            >
              {t.addBtn}
            </button>
          </form>
          <div className="space-y-2.5">
            {inboxTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.inboxEmpty}</p>
            ) : (
              inboxTasks.map((tItem) => (
                <div key={tItem.id} className="space-y-1">
                  <TaskRow task={tItem} />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => updateTask(tItem.id, { scheduledDate: today })}
                      className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
                    >
                      {t.scheduleTodayBtn}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SYMMETRICAL 2×2 SQUARE EISENHOWER MATRIX */}
      {workspaceSection === 'eisenhower' && (
        <div className="space-y-4" data-testid="eisenhower-matrix">
          <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.eisenhowerTitle}</h2>
              <p className="text-xs text-[#64596E] dark:text-[#B6ACC2] mt-0.5">{t.eisenhowerSubtitle}</p>
            </div>
            <span className="text-xs font-semibold text-[var(--dl-primary-text)] tabular-nums">
              {t.itemsCount(formatDigits(pendingTasks.length, digits))}
            </span>
          </div>

          {/* Axis Header */}
          <div className="hidden md:grid grid-cols-2 gap-4 text-center text-xs font-bold uppercase tracking-wide text-[#64596E] dark:text-[#B6ACC2] px-2">
            <div className="rounded-lg bg-[#FDF5F2] dark:bg-[#2A1B19] py-1.5 text-[#A94429] dark:text-[#F09B85] border border-[#E5C6B8] dark:border-[#5D362D]">
              {t.axisUrgent}
            </div>
            <div className="rounded-lg bg-[#F4F7FC] dark:bg-[#192131] py-1.5 text-[#2A3F66] dark:text-[#A9C2EB] border border-[#DCE5F4] dark:border-[#303B52]">
              {t.axisNotUrgent}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(
              [
                {
                  id: 'Q1',
                  title: t.q1Title,
                  axisY: t.axisImportant,
                  axisX: t.axisUrgent,
                  tint: 'border-[#E5C6B8] dark:border-[#5D362D] bg-[#FFFDFC] dark:bg-[#221818]',
                  badgeCls: 'bg-[#F2E1DA] dark:bg-[#3C2420] text-[#8A341E] dark:text-[#F09B85]',
                },
                {
                  id: 'Q2',
                  title: t.q2Title,
                  axisY: t.axisImportant,
                  axisX: t.axisNotUrgent,
                  tint: 'border-[#D4C7E3] dark:border-[#3B304D] bg-[#FBF9FE] dark:bg-[#1E1928]',
                  badgeCls: 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]',
                },
                {
                  id: 'Q3',
                  title: t.q3Title,
                  axisY: t.axisLessImportant,
                  axisX: t.axisUrgent,
                  tint: 'border-[#DCE5F4] dark:border-[#303B52] bg-[#F8FAFD] dark:bg-[#192131]',
                  badgeCls: 'bg-[#E8EEF8] dark:bg-[#24324A] text-[#2A3F66] dark:text-[#A9C2EB]',
                },
                {
                  id: 'Q4',
                  title: t.q4Title,
                  axisY: t.axisLessImportant,
                  axisX: t.axisNotUrgent,
                  tint: 'border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722]',
                  badgeCls: 'bg-[#F2F5FA] dark:bg-[#241F2E] text-[#64596E] dark:text-[#B6ACC2]',
                },
              ] as const
            ).map((quad) => {
              const items = pendingTasks.filter((tItem) => getEisenhowerQuadrant(tItem, today) === quad.id);
              return (
                <div
                  key={quad.id}
                  data-testid={`eisenhower-${quad.id}`}
                  className={`rounded-2xl border p-4 flex flex-col gap-3 min-h-[250px] md:min-h-[300px] max-h-[420px] ${quad.tint}`}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-black/5 dark:border-white/5 pb-2.5">
                    <div>
                      <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold mb-1 ${quad.badgeCls}`}>
                        {quad.axisY} · {quad.axisX}
                      </span>
                      <h3 className="text-xs font-bold text-[#342A3D] dark:text-[#F2EDF7]">{quad.title}</h3>
                    </div>
                    <span className="rounded-lg bg-white/80 dark:bg-[#16131C] px-2 py-0.5 text-xs font-bold text-[#342A3D] dark:text-[#F2EDF7] tabular-nums border border-black/10 dark:border-white/10">
                      {formatDigits(items.length, digits)}
                    </span>
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-2 pe-0.5">
                    {items.length === 0 ? (
                      <p className="py-10 text-center text-xs text-[#8D8298] dark:text-[#7D728C]">{t.emptyWord}</p>
                    ) : (
                      items.map((tItem) => {
                        const pb = priorityBadge(tItem.priority);
                        return (
                          <div key={tItem.id} className="space-y-1">
                            <div className="flex items-center justify-end">
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold border ${pb.cls}`}>
                                {pb.label}
                              </span>
                            </div>
                            <TaskRow task={tItem} compact />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BUDGET & FINANCE (Multi-Currency + Custom Color Tags + SVG Pie Chart) */}
      {workspaceSection === 'money' && (
        <div className="space-y-5" data-testid="budget-workspace">
          {/* Top Controls: Currency, Base Budget, Period Start/End */}
          <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.moneyTitle}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-[#F2F5FA] dark:bg-[#241F2E] px-2.5 py-1 text-[11px] font-medium text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                  {t.daysLeftBadge(formatDigits(budgetSummary.remainingDays, digits))}
                </span>
                <span
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    budgetSummary.status === 'over'
                      ? 'bg-[#FDF5F2] dark:bg-[#33201C] text-[#A94429] dark:text-[#F09B85]'
                      : budgetSummary.status === 'low'
                        ? 'bg-[#FEF8EC] dark:bg-[#332814] text-[#9A6700] dark:text-[#F2C76E]'
                        : 'bg-[#F4F9F3] dark:bg-[#16231C] text-[#224A34] dark:text-[#8CD1AC]'
                  }`}
                >
                  {budgetSummary.status === 'over'
                    ? t.statusOver
                    : budgetSummary.status === 'low'
                      ? t.statusLow
                      : t.statusHealthy}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="budget-currency" className="block text-[11px] font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                  {t.currencyLabel}
                </label>
                <select
                  id="budget-currency"
                  data-testid="budget-currency-select"
                  value={currency}
                  onChange={(e) => updateMoneySettings({ currency: e.target.value as CurrencyCode })}
                  className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-3 py-2 text-xs font-medium min-h-[38px]"
                >
                  {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                    <option key={code} value={code}>
                      {lang === 'fa' ? CURRENCY_META[code].labelFa : CURRENCY_META[code].labelEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="budget-base" className="block text-[11px] font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                  {t.baseBudgetLabel}
                </label>
                <input
                  id="budget-base"
                  type="number"
                  min={0}
                  step="any"
                  value={store.moneySettings.monthlyBudget}
                  onChange={(e) => updateMoneySettings({ monthlyBudget: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-3 py-2 text-xs font-mono-num min-h-[38px]"
                />
              </div>
              <div>
                <label htmlFor="budget-start" className="block text-[11px] font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                  {t.periodStartLabel}
                </label>
                <input
                  id="budget-start"
                  type="date"
                  value={budgetSummary.periodStart}
                  onChange={(e) => updateMoneySettings({ budgetStart: e.target.value })}
                  className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-3 py-2 text-xs font-mono-num min-h-[38px]"
                />
              </div>
              <div>
                <label htmlFor="budget-end" className="block text-[11px] font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                  {t.periodEndLabel}
                </label>
                <input
                  id="budget-end"
                  type="date"
                  value={budgetSummary.periodEnd}
                  onChange={(e) => updateMoneySettings({ budgetEnd: e.target.value })}
                  className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] text-[#342A3D] dark:text-[#F2EDF7] px-3 py-2 text-xs font-mono-num min-h-[38px]"
                />
              </div>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="rounded-xl border border-[#B9D1B3] dark:border-[#2E4D3E] bg-[#F4F9F3] dark:bg-[#16231C] p-3">
                <div className="text-xs text-[#224A34] dark:text-[#8CD1AC]">{t.availablePool}</div>
                <div className="mt-1 text-base font-bold text-[#224A34] dark:text-[#8CD1AC] font-mono-num">
                  {formatCurrencyAmount(budgetSummary.available, currency, digits, lang)}
                </div>
              </div>
              <div className="rounded-xl border border-[#E5C6B8] dark:border-[#5D362D] bg-[#FDF5F2] dark:bg-[#33201C] p-3">
                <div className="text-xs text-[#8A341E] dark:text-[#F09B85]">{t.totalOutLabel}</div>
                <div className="mt-1 text-base font-bold text-[#8A341E] dark:text-[#F09B85] font-mono-num">
                  {formatCurrencyAmount(budgetSummary.totalOut, currency, digits, lang)}
                </div>
              </div>
              <div className="rounded-xl border border-[#D4C7E3] dark:border-[#3B304D] bg-[#FBF9FE] dark:bg-[#1E1928] p-3">
                <div className="text-xs text-[#4C2F66] dark:text-[#DEC9F2]">{t.netBalance}</div>
                <div className="mt-1 text-base font-bold text-[#4C2F66] dark:text-[#DEC9F2] font-mono-num" data-testid="budget-remaining">
                  {formatCurrencyAmount(budgetSummary.remaining, currency, digits, lang)}
                </div>
              </div>
              <div className="rounded-xl border border-[#DCE5F4] dark:border-[#303B52] bg-[#F4F7FC] dark:bg-[#192131] p-3">
                <div className="text-xs text-[#2A3F66] dark:text-[#A9C2EB]">{t.safeDailyLabel}</div>
                <div className="mt-1 text-base font-bold text-[#2A3F66] dark:text-[#A9C2EB] font-mono-num">
                  {formatCurrencyAmount(budgetSummary.safeDailySpend, currency, digits, lang)}
                </div>
              </div>
            </div>

            {/* Stacked Allocation Bar */}
            <div className="space-y-1.5">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECEFF5] dark:bg-[#272133] flex">
                <div
                  className="bg-[#5D8FC2] transition-all duration-300"
                  style={{ width: `${budgetSummary.fixedPct}%` }}
                  title={`${t.fixedExpenses}: ${budgetSummary.fixedPct}%`}
                />
                <div
                  className="bg-[#E28B6D] transition-all duration-300"
                  style={{ width: `${budgetSummary.variablePct}%` }}
                  title={`${t.variableExpenses}: ${budgetSummary.variablePct}%`}
                />
                <div
                  className="bg-[#5FA876] transition-all duration-300"
                  style={{ width: `${budgetSummary.remainingPct}%` }}
                  title={`${t.netBalance}: ${budgetSummary.remainingPct}%`}
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#64596E] dark:text-[#B6ACC2]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#5D8FC2]" />
                  {t.fixedExpenses}: {formatCurrencyAmount(budgetSummary.totalFixed, currency, digits, lang)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#E28B6D]" />
                  {t.variableExpenses}: {formatCurrencyAmount(budgetSummary.totalVariable, currency, digits, lang)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#5FA876]" />
                  {t.totalIncome}: {formatCurrencyAmount(budgetSummary.totalIncome, currency, digits, lang)}
                </span>
              </div>
            </div>
          </div>

          {/* Color-Coded Pie Chart + Custom Budget Tag Manager */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* SVG Pie / Donut Chart */}
            <div className="lg:col-span-7 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.pieChartTitle}</h3>
                <span className="text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                  {formatDigits(budgetSummary.usedPct, digits)}%
                </span>
              </div>

              {pieSegments.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.pieEmpty}</p>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative h-44 w-44 shrink-0" data-testid="budget-pie-chart">
                    <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
                      <circle
                        cx="80"
                        cy="80"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        className="text-[#ECEFF5] dark:text-[#272133]"
                        strokeWidth="24"
                      />
                      {pieSegments.map((seg) => (
                        <circle
                          key={seg.name}
                          cx="80"
                          cy="80"
                          r={radius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={hoveredSlice === seg.name ? 28 : 24}
                          strokeDasharray={`${seg.dash} ${circumference}`}
                          strokeDashoffset={seg.offset}
                          onMouseEnter={() => setHoveredSlice(seg.name)}
                          onMouseLeave={() => setHoveredSlice(null)}
                          className="transition-all duration-200 cursor-pointer"
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                      <span className="text-[10px] font-medium text-[#64596E] dark:text-[#B6ACC2]">
                        {hoveredSlice ?? t.pieTotalLabel}
                      </span>
                      <span className="text-xs font-bold text-[#342A3D] dark:text-[#F2EDF7] font-mono-num mt-0.5 truncate max-w-[100px]">
                        {hoveredSlice
                          ? formatCurrencyAmount(
                              pieSegments.find((s) => s.name === hoveredSlice)?.amount ?? budgetSummary.totalOut,
                              currency,
                              digits,
                              lang
                            )
                          : formatCurrencyAmount(budgetSummary.totalOut, currency, digits, lang)}
                      </span>
                    </div>
                  </div>

                  {/* Color-coded Legend */}
                  <div className="flex-1 w-full space-y-2 max-h-48 overflow-y-auto">
                    {pieSegments.map((seg) => (
                      <div
                        key={seg.name}
                        onMouseEnter={() => setHoveredSlice(seg.name)}
                        onMouseLeave={() => setHoveredSlice(null)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#ECEFF5] dark:border-[#272133] px-2.5 py-1.5 text-xs hover:bg-[#FAFBFD] dark:hover:bg-[#16131C]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                          <span className="font-medium text-[#342A3D] dark:text-[#F2EDF7] truncate">{seg.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono-num">
                          <span className="text-[#342A3D] dark:text-[#F2EDF7] font-semibold">
                            {formatCurrencyAmount(seg.amount, currency, digits, lang)}
                          </span>
                          <span className="rounded bg-[#F2F5FA] dark:bg-[#241F2E] px-1.5 py-0.5 text-[10px] text-[#64596E] dark:text-[#B6ACC2]">
                            {formatDigits(seg.percent, digits)}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Color-Coded Budget Tags Manager */}
            <div
              className="lg:col-span-5 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4"
              data-testid="budget-tags-panel"
            >
              <h3 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.budgetTagsTitle}</h3>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newBudgetTag.trim()) return;
                  addBudgetCategory(newBudgetTag.trim(), newBudgetTagColor);
                  setMoneyCategory(newBudgetTag.trim());
                  setNewBudgetTag('');
                }}
                className="space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newBudgetTag}
                    onChange={(e) => setNewBudgetTag(e.target.value)}
                    placeholder={t.newTagNamePlaceholder}
                    data-testid="new-budget-tag-input"
                    className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-xs"
                  />
                  <input
                    type="color"
                    value={newBudgetTagColor}
                    onChange={(e) => setNewBudgetTagColor(e.target.value)}
                    aria-label="Tag color"
                    className="h-9 w-10 cursor-pointer rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] p-0.5"
                  />
                  <button
                    type="submit"
                    data-testid="add-budget-tag-btn"
                    className="rounded-lg bg-[var(--dl-primary)] px-3 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] whitespace-nowrap"
                  >
                    {t.addBudgetTagBtn}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {BUDGET_COLOR_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewBudgetTagColor(hex)}
                      aria-label={`Color ${hex}`}
                      className={`h-5 w-5 rounded-full border-2 transition-transform ${
                        newBudgetTagColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 border-[#342A3D] dark:border-white'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </form>

              <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto pt-1">
                {budgetCategories.map((cat) => (
                  <span
                    key={cat.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#ECEFF5] dark:border-[#2C2538] bg-[#FAFBFD] dark:bg-[#16131C] px-2.5 py-1 text-xs text-[#342A3D] dark:text-[#F2EDF7]"
                  >
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                    <span>{cat.name}</span>
                    {budgetCategories.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteBudgetCategory(cat.id)}
                        aria-label={t.deleteAria(cat.name)}
                        className="text-[#8D8298] hover:text-[#A94429] dark:hover:text-[#F09B85] ms-0.5"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Add Expense / Income Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amt = Number(moneyAmount);
              if (!moneyTitle.trim() || !amt || amt <= 0) return;
              addMoneyEntry({
                kind: moneyKind,
                title: moneyTitle.trim(),
                amount: amt,
                category: effectiveMoneyCategory,
                date: moneyDate || today,
                recurringMonthly: moneyKind === 'fixed',
              });
              setMoneyTitle('');
              setMoneyAmount('');
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4"
          >
            <select
              value={moneyKind}
              onChange={(e) => setMoneyKind(e.target.value as MoneyEntry['kind'])}
              aria-label={t.kindAria}
              className="sm:col-span-2 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-2.5 py-2 text-xs font-medium"
            >
              <option value="income">{t.incomeOpt}</option>
              <option value="fixed">{t.fixedOpt}</option>
              <option value="variable">{t.variableOpt}</option>
            </select>
            <input
              type="text"
              value={moneyTitle}
              onChange={(e) => setMoneyTitle(e.target.value)}
              placeholder={t.moneyTitlePlaceholder}
              className="sm:col-span-3 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="any"
              value={moneyAmount}
              onChange={(e) => setMoneyAmount(e.target.value)}
              placeholder={`${t.moneyAmountPlaceholder} (${currency})`}
              className="sm:col-span-2 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-sm tabular-nums"
            />
            <select
              value={effectiveMoneyCategory}
              onChange={(e) => setMoneyCategory(e.target.value)}
              aria-label={t.categoryAria}
              data-testid="budget-entry-category"
              className="sm:col-span-2 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-2.5 py-2 text-xs font-medium"
            >
              {budgetCategories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
              <option value={t.moneyGeneralCat}>{t.moneyGeneralCat}</option>
            </select>
            <input
              type="date"
              value={moneyDate}
              onChange={(e) => setMoneyDate(e.target.value)}
              aria-label={t.moneyDateAria}
              className="sm:col-span-2 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-2.5 py-2 text-xs font-mono-num"
            />
            <button
              type="submit"
              data-testid="budget-submit-btn"
              className="sm:col-span-1 rounded-lg bg-[var(--dl-primary)] px-3 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)]"
            >
              {t.moneySubmit}
            </button>
          </form>

          {/* Filtered Transactions List */}
          <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] divide-y divide-[#F2F5FA] dark:divide-[#272133]">
            {budgetSummary.filteredEntries.map((m) => {
              const catColor = resolveBudgetCategoryColor(m.category, budgetCategories);
              return (
                <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: m.kind === 'income' ? '#3D7A5A' : catColor }}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#342A3D] dark:text-[#F2EDF7] truncate">{m.title}</span>
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-medium border border-black/10 dark:border-white/10"
                          style={{
                            backgroundColor: `${catColor}20`,
                            color: catColor,
                          }}
                        >
                          {m.category}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#64596E] dark:text-[#B6ACC2] mt-0.5">
                        {m.kind === 'income' ? t.incomeOpt : m.kind === 'fixed' ? t.fixedOpt : t.variableOpt} ·{' '}
                        {formatDateLabel(m.date, store.preferences.primaryCalendar, digits, false, lang)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono-num font-bold ${
                        m.kind === 'income' ? 'text-[#3D7A5A] dark:text-[#63B589]' : 'text-[#342A3D] dark:text-[#F2EDF7]'
                      }`}
                    >
                      {m.kind === 'income' ? '+' : '-'}
                      {formatCurrencyAmount(m.amount, currency, digits, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteMoneyEntry(m.id)}
                      aria-label={t.deleteAria(m.title)}
                      className="p-1 text-[#8D8298] hover:text-[#A94429] dark:hover:text-[#F09B85]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FOCUS TIMER */}
      {workspaceSection === 'focus' && (
        <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-6 text-center space-y-5">
          <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.focusTitle}</h2>
          <div className="mx-auto max-w-sm space-y-3">
            <label htmlFor="focus-task-sel" className="block text-xs text-[#64596E] dark:text-[#B6ACC2]">
              {t.focusAttachLabel}
            </label>
            <select
              id="focus-task-sel"
              value={focusTaskId}
              onChange={(e) => setFocusTaskId(e.target.value)}
              className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-xs"
            >
              <option value="">{t.freeFocusOpt}</option>
              {pendingTasks.map((tItem) => (
                <option key={tItem.id} value={tItem.id}>
                  {tItem.title}
                </option>
              ))}
            </select>
          </div>

          <div className="text-5xl font-bold tracking-wider text-[#342A3D] dark:text-[#F2EDF7] font-mono-num py-4">
            {formatTimer(secondsLeft)}
          </div>

          <div className="flex items-center justify-center gap-2">
            {[15, 25, 50].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setFocusDuration(mins);
                  setSecondsLeft(mins * 60);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums ${
                  focusDuration === mins
                    ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                    : 'bg-[#F2F5FA] dark:bg-[#241F2E] text-[#64596E] dark:text-[#B6ACC2]'
                }`}
              >
                {formatDigits(mins, digits)} {t.minutesSuffix}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--dl-primary)] px-6 py-3 text-sm font-medium text-white hover:bg-[var(--dl-primary-hover)]"
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {timerRunning ? t.pauseBtn : t.startBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                const selected = store.tasks.find((tItem) => tItem.id === focusTaskId);
                recordFocusSession({
                  taskId: selected?.id ?? null,
                  taskTitle: selected?.title ?? null,
                  durationMinutes: focusDuration,
                  startedAt: new Date(Date.now() - focusDuration * 60000).toISOString(),
                  endedAt: new Date().toISOString(),
                  completed: true,
                });
                setSecondsLeft(focusDuration * 60);
              }}
              className="rounded-xl border border-[#D8E0EB] dark:border-[#3B334B] px-4 py-3 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
            >
              {t.completeSessionBtn}
            </button>
          </div>
        </div>
      )}

      {/* TAGS */}
      {workspaceSection === 'tags' && (
        <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
          <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.tagsTitle}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tagName.trim()) return;
              createTag(tagName.trim(), tagParent || null);
              setTagName('');
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder={t.tagPlaceholder}
              className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3 py-2 text-sm"
            />
            <select
              value={tagParent}
              onChange={(e) => setTagParent(e.target.value)}
              aria-label={t.tagParentAria}
              className="rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-xs"
            >
              <option value="">{t.noParentRoot}</option>
              {store.tags
                .filter((tItem) => !tItem.deletedAt)
                .map((tItem) => (
                  <option key={tItem.id} value={tItem.id}>
                    {t.subtagPrefix} {tItem.name}
                  </option>
                ))}
            </select>
            <button type="submit" className="rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)]">
              {t.createTagBtn}
            </button>
          </form>
          <div className="space-y-2">
            {store.tags
              .filter((tItem) => !tItem.deletedAt)
              .map((tItem) => {
                const parent = store.tags.find((p) => p.id === tItem.parentId);
                return (
                  <div
                    key={tItem.id}
                    className="flex items-center justify-between rounded-xl border border-[#ECEFF5] dark:border-[#272133] dark:bg-[#16131C] px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium text-[#342A3D] dark:text-[#F2EDF7]">
                      {parent ? `${parent.name} / ` : ''}
                      {tItem.name}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* HABITS */}
      {workspaceSection === 'habits' && (
        <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
          <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.habitsTitle}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!habitTitle.trim()) return;
              createHabit(habitTitle.trim(), 'daily', 7);
              setHabitTitle('');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={habitTitle}
              onChange={(e) => setHabitTitle(e.target.value)}
              placeholder={t.habitPlaceholder}
              className="flex-1 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] placeholder:text-[#8D8298] dark:placeholder:text-[#7D728C] px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)]"
            >
              <Plus className="w-4 h-4" />
              {t.addBtn}
            </button>
          </form>
          <div className="space-y-2">
            {store.habits
              .filter((h) => !h.deletedAt)
              .map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl border border-[#ECEFF5] dark:border-[#272133] dark:bg-[#16131C] px-3.5 py-2.5 text-xs"
                >
                  <span className="font-medium text-[#342A3D] dark:text-[#F2EDF7]">{h.title}</span>
                  <span className="text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
                    {t.habitGoal(formatDigits(h.targetPerWeek, digits))}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ARCHIVE, WON'T DO & TRASH */}
      {workspaceSection === 'archive' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">
              {t.wontDoSectionTitle(formatDigits(wontDoTasks.length, digits))}
            </h2>
            {wontDoTasks.length === 0 ? (
              <p className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.noItems}</p>
            ) : (
              wontDoTasks.map((tItem) => <TaskRow key={tItem.id} task={tItem} />)
            )}
          </div>

          <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.archiveSectionTitle}</h2>
            {[...archivedTasks, ...deletedTasks].length === 0 ? (
              <p className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.archiveEmpty}</p>
            ) : (
              [...archivedTasks, ...deletedTasks].map((tItem) => (
                <div
                  key={tItem.id}
                  className="flex items-center justify-between rounded-xl border border-[#ECEFF5] dark:border-[#272133] dark:bg-[#16131C] px-3.5 py-2.5 text-xs"
                >
                  <span className="text-[#342A3D] dark:text-[#F2EDF7]">
                    {tItem.title} · {tItem.deletedAt ? t.softDeletedTag : t.archivedTag}
                  </span>
                  <button
                    type="button"
                    onClick={() => restoreTask(tItem.id)}
                    className="inline-flex items-center gap-1 text-[var(--dl-primary-text)] font-medium hover:underline"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t.restoreBtn}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {workspaceSection === 'sync' && <SyncAndConflictsPanel />}
      {workspaceSection === 'integrations' && <IntegrationsBackupPanel />}
      {workspaceSection === 'settings' && <SettingsPanel />}
    </div>
  );
};
