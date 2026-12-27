import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import {
  DEFAULT_PLANNER_MODULES,
  type AppLanguage,
  type PlannerModuleConfig,
} from '../../schema/dayline';
import type { PlannerSection } from '../../state/DaylineContext';
import { PlannerIllustration, type PlannerCategoryId } from './PlannerIllustrations';

export interface PlannerCategoryDefinition {
  id: PlannerCategoryId;
  moduleKey: string;
  targetSection: PlannerSection;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
}

export const PLANNER_CATEGORIES: PlannerCategoryDefinition[] = [
  {
    id: 'planning',
    moduleKey: 'master_planner',
    targetSection: 'master_planner',
    titleEn: 'Planning',
    titleFa: 'برنامه‌ریزی',
    subtitleEn: 'Master Planner · Seasons',
    subtitleFa: 'برنامه‌ریز جامع · فصل‌ها',
  },
  {
    id: 'tasks',
    moduleKey: 'inbox',
    targetSection: 'inbox',
    titleEn: 'Tasks',
    titleFa: 'کارها',
    subtitleEn: 'Inbox · Deadlines · Eisenhower · Lists',
    subtitleFa: 'صندوق ورودی · ددلاین‌ها · آیزنهاور · لیست‌ها',
  },
  {
    id: 'projects',
    moduleKey: 'projects',
    targetSection: 'projects',
    titleEn: 'Projects',
    titleFa: 'پروژه‌ها',
    subtitleEn: 'Projects · Milestones',
    subtitleFa: 'پروژه‌ها · نقاط عطف',
  },
  {
    id: 'focus',
    moduleKey: 'focus',
    targetSection: 'focus',
    titleEn: 'Focus',
    titleFa: 'تمرکز',
    subtitleEn: 'Timer · Sessions · History',
    subtitleFa: 'تایمر · جلسات · تاریخچه',
  },
  {
    id: 'habits',
    moduleKey: 'habits',
    targetSection: 'habits',
    titleEn: 'Habits',
    titleFa: 'عادت‌ها',
    subtitleEn: 'Routines · Streaks',
    subtitleFa: 'روتین‌ها · زنجیره‌ها',
  },
  {
    id: 'health',
    moduleKey: 'health',
    targetSection: 'health',
    titleEn: 'Health',
    titleFa: 'سلامت',
    subtitleEn: 'Health workspace',
    subtitleFa: 'فضای سلامت و دارو',
  },
  {
    id: 'reviews',
    moduleKey: 'reviews',
    targetSection: 'reviews',
    titleEn: 'Reviews',
    titleFa: 'مرورها',
    subtitleEn: 'Daily · Weekly · Monthly',
    subtitleFa: 'روزانه · هفتگی · ماهانه',
  },
  {
    id: 'resources',
    moduleKey: 'templates',
    targetSection: 'templates',
    titleEn: 'Resources',
    titleFa: 'منابع',
    subtitleEn: 'Templates · Resources',
    subtitleFa: 'قالب‌ها · منابع',
  },
  {
    id: 'archive',
    moduleKey: 'wontdo',
    targetSection: 'wontdo',
    titleEn: 'Archive',
    titleFa: 'بایگانی',
    subtitleEn: 'Won’t Do · Archived · Trash',
    subtitleFa: 'انجام‌نشده · بایگانی · سطل زباله',
  },
];

interface PlannerDashboardOverviewProps {
  lang: AppLanguage;
  plannerModules: PlannerModuleConfig[];
  customizeMode: boolean;
  onToggleCustomize: () => void;
  onOpenSearch: () => void;
  onSelectSection: (sec: PlannerSection) => void;
  onUpdatePlannerModules: (modules: PlannerModuleConfig[]) => void;
  onResetPlannerModulesDefault: () => void;
  onOpenCustomizeSettings: () => void;
}

export const PlannerDashboardOverview: React.FC<PlannerDashboardOverviewProps> = ({
  lang,
  plannerModules,
  customizeMode,
  onToggleCustomize,
  onOpenSearch,
  onSelectSection,
  onUpdatePlannerModules,
  onResetPlannerModulesDefault,
  onOpenCustomizeSettings,
}) => {
  const [dragCategoryId, setDragCategoryId] = useState<PlannerCategoryId | null>(null);
  const isFa = lang === 'fa';
  const NavChevron = isFa ? ChevronLeft : ChevronRight;

  // Map stored module visibility & ordering cleanly while preserving reference 9-card default order
  const { visibleCategories, hiddenCategories } = useMemo(() => {
    const raw = plannerModules?.length ? plannerModules : DEFAULT_PLANNER_MODULES;
    const byId = new Map<string, PlannerModuleConfig>();
    raw.forEach((m) => {
      const normId = m.id === 'budget' ? 'finance' : m.id;
      if (!byId.has(normId)) byId.set(normId, { ...m, id: normId });
    });

    const isDefaultOrder = DEFAULT_PLANNER_MODULES.every((def, idx) => {
      const cur = raw[idx];
      return cur && (cur.id === def.id || (def.id === 'finance' && cur.id === 'budget'));
    });

    const ordered = [...PLANNER_CATEGORIES].sort((a, b) => {
      if (isDefaultOrder) {
        return (
          PLANNER_CATEGORIES.findIndex((c) => c.id === a.id) -
          PLANNER_CATEGORIES.findIndex((c) => c.id === b.id)
        );
      }
      const orderA = byId.get(a.moduleKey)?.order ?? 999;
      const orderB = byId.get(b.moduleKey)?.order ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      return (
        PLANNER_CATEGORIES.findIndex((c) => c.id === a.id) -
        PLANNER_CATEGORIES.findIndex((c) => c.id === b.id)
      );
    });

    const vis = ordered.filter((cat) => byId.get(cat.moduleKey)?.visible !== false);
    const hid = ordered.filter((cat) => byId.get(cat.moduleKey)?.visible === false);
    return { visibleCategories: vis, hiddenCategories: hid };
  }, [plannerModules]);

  const persistCategoryOrder = (nextVisible: PlannerCategoryDefinition[], nextHidden: PlannerCategoryDefinition[]) => {
    const raw = plannerModules?.length ? plannerModules : DEFAULT_PLANNER_MODULES;
    const byId = new Map<string, PlannerModuleConfig>();
    raw.forEach((m) => {
      const normId = m.id === 'budget' ? 'finance' : m.id;
      if (!byId.has(normId)) byId.set(normId, { ...m, id: normId });
    });

    const mappedKeys = new Set(PLANNER_CATEGORIES.map((c) => c.moduleKey));
    const secondaryMods = raw
      .filter((m) => !mappedKeys.has(m.id === 'budget' ? 'finance' : m.id))
      .map((m) => ({ ...m, id: m.id === 'budget' ? 'finance' : m.id }));

    const nextList: PlannerModuleConfig[] = [
      ...nextVisible.map((c, idx) => ({ id: c.moduleKey, visible: true, order: idx })),
      ...secondaryMods.map((m, idx) => ({ ...m, order: nextVisible.length + idx })),
      ...nextHidden.map((c, idx) => ({
        id: c.moduleKey,
        visible: false,
        order: nextVisible.length + secondaryMods.length + idx,
      })),
    ];
    onUpdatePlannerModules(nextList);
  };

  const handleMoveCategory = (id: PlannerCategoryId, dir: -1 | 1) => {
    const idx = visibleCategories.findIndex((c) => c.id === id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= visibleCategories.length) return;
    const copy = [...visibleCategories];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    persistCategoryOrder(copy, hiddenCategories);
  };

  const handleDropCategory = (targetId: PlannerCategoryId) => {
    if (!dragCategoryId || dragCategoryId === targetId) {
      setDragCategoryId(null);
      return;
    }
    const fromIdx = visibleCategories.findIndex((c) => c.id === dragCategoryId);
    const toIdx = visibleCategories.findIndex((c) => c.id === targetId);
    setDragCategoryId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const copy = [...visibleCategories];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    persistCategoryOrder(copy, hiddenCategories);
  };

  const handleToggleVisibility = (id: PlannerCategoryId) => {
    const isHidden = hiddenCategories.some((c) => c.id === id);
    if (isHidden) {
      const cat = hiddenCategories.find((c) => c.id === id)!;
      persistCategoryOrder([...visibleCategories, cat], hiddenCategories.filter((c) => c.id !== id));
    } else {
      const cat = visibleCategories.find((c) => c.id === id);
      if (!cat) return;
      persistCategoryOrder(
        visibleCategories.filter((c) => c.id !== id),
        [...hiddenCategories, cat]
      );
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5" data-testid="planner-dashboard-overview">
      {/* Header */}
      <header className="flex items-start justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold font-editorial tracking-tight text-[#172435] dark:text-[#F4F4F5]">
            {isFa ? 'برنامه‌ریز' : 'Planner'}
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A1A1AA]">
            {isFa ? 'فضای کاری شخصی شما' : 'Your personal workspace'}
          </p>
        </div>

        {/* Search + Customize (No duplicate + Quick Add button) */}
        <div className="flex items-center gap-2 shrink-0 pt-0.5">
          <button
            type="button"
            onClick={onOpenSearch}
            data-testid="planner-search-btn"
            aria-label={isFa ? 'جستجو در فضای کاری' : 'Search workspace'}
            title={isFa ? 'جستجو' : 'Search'}
            className="inline-flex items-center justify-center w-11 h-11 rounded-full border border-[var(--dl-border)] bg-[var(--dl-surface)] dark:bg-[#2C2D31] text-[#172435] dark:text-[#F4F4F5] hover:border-[#80B5EF] transition-colors shadow-[0_1px_2px_rgba(23,36,53,0.04)] dark:shadow-none"
          >
            <Search className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onToggleCustomize}
            data-testid="customize-planner-btn"
            aria-label={isFa ? 'شخصی‌سازی برنامه‌ریز' : 'Customize Planner'}
            aria-pressed={customizeMode}
            title={isFa ? 'شخصی‌سازی' : 'Customize'}
            className={`inline-flex items-center justify-center gap-1.5 h-11 rounded-full border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              customizeMode
                ? 'px-3.5 border-[#80B5EF] bg-[#E5EFFB] dark:bg-[#383A40] text-[#193B60] dark:text-[#80B5EF]'
                : 'w-11 sm:w-auto sm:px-3.5 border-[var(--dl-border)] bg-[var(--dl-surface)] dark:bg-[#2C2D31] text-[#172435] dark:text-[#F4F4F5] hover:border-[#80B5EF] shadow-[0_1px_2px_rgba(23,36,53,0.04)] dark:shadow-none'
            }`}
          >
            <SlidersHorizontal className="w-[17px] h-[17px]" />
            <span className={customizeMode ? 'inline' : 'hidden sm:inline'}>
              {customizeMode ? (isFa ? 'اتمام' : 'Done') : isFa ? 'شخصی‌سازی' : 'Customize'}
            </span>
          </button>
        </div>
      </header>

      {/* Inline Customization Toolbar (only shown when Customize is active) */}
      {customizeMode && (
        <div className="rounded-2xl border border-[#80B5EF]/60 bg-[#E5EFFB]/70 dark:bg-[#2C2D31] p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <span className="font-medium text-[#193B60] dark:text-[#F4F4F5]">
            {isFa
              ? 'کارت‌ها را بکشید یا جابجا کنید و یا موقتاً مخفی نمایید (هیچ داده‌ای حذف نمی‌شود).'
              : 'Drag or move cards to reorder, or hide categories without deleting any data.'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCustomizeSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] dark:bg-[#383A40] px-3 py-1.5 font-semibold text-[#172435] dark:text-[#F4F4F5] hover:border-[#80B5EF] min-h-[36px]"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{isFa ? 'تنظیمات کامل ماژول‌ها' : 'Layout Settings'}</span>
            </button>
            <button
              type="button"
              data-testid="restore-planner-default-btn"
              onClick={onResetPlannerModulesDefault}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#193B60] dark:bg-[#80B5EF] px-3 py-1.5 font-semibold text-white dark:text-[#172435] min-h-[36px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isFa ? 'بازنشانی پیش‌فرض' : 'Restore Default'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Section */}
      <section aria-labelledby="planner-explore-heading" className="space-y-3.5">
        <h2
          id="planner-explore-heading"
          className="text-xs sm:text-sm font-semibold text-[#64748B] dark:text-[#A1A1AA] tracking-tight"
        >
          {isFa ? 'فضای کاری خود را کاوش کنید' : 'Explore your workspace'}
        </h2>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          {visibleCategories.map((cat, idx) => {
            const isArchiveSpan = cat.id === 'archive';
            const title = isFa ? cat.titleFa : cat.titleEn;
            const subtitle = isFa ? cat.subtitleFa : cat.subtitleEn;

            return (
              <div
                key={cat.id}
                draggable={customizeMode}
                onDragStart={() => setDragCategoryId(cat.id)}
                onDragOver={(e) => {
                  if (customizeMode) e.preventDefault();
                }}
                onDrop={() => {
                  if (customizeMode) handleDropCategory(cat.id);
                }}
                className={`${
                  isArchiveSpan ? 'col-span-2 md:col-span-1' : ''
                } rounded-2xl border transition-colors bg-[#FFFFFF] dark:bg-[#2C2D31] shadow-[0_1px_3px_rgba(23,36,53,0.04)] dark:shadow-none ${
                  customizeMode
                    ? 'border-dashed border-[#80B5EF]'
                    : 'border-[#E5EAF1] dark:border-[#3E4047] hover:border-[#80B5EF]'
                }`}
              >
                {customizeMode && (
                  <div className="flex items-center justify-between gap-1 px-3 pt-2.5 pb-1.5 border-b border-[var(--dl-border-soft)]">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#A1A1AA] cursor-grab">
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveCategory(cat.id, -1)}
                        aria-label={`Move ${title} up`}
                        className="p-1.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] dark:bg-[#383A40] text-[#64748B] dark:text-[#A1A1AA] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === visibleCategories.length - 1}
                        onClick={() => handleMoveCategory(cat.id, 1)}
                        aria-label={`Move ${title} down`}
                        className="p-1.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] dark:bg-[#383A40] text-[#64748B] dark:text-[#A1A1AA] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(cat.id)}
                        aria-label={`Hide ${title}`}
                        className="p-1.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] dark:bg-[#383A40] text-[#64748B] dark:text-[#A1A1AA] hover:text-[var(--dl-danger)]"
                      >
                        <EyeOff className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  data-testid={`planner-card-${cat.id}`}
                  onClick={() => onSelectSection(cat.targetSection)}
                  className={`w-full text-start p-3.5 sm:p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80B5EF] rounded-2xl transition-transform active:scale-[0.99] ${
                    isArchiveSpan
                      ? 'flex flex-row items-center gap-3.5 md:flex-col md:items-stretch md:gap-2 min-h-[88px] md:min-h-[164px]'
                      : 'flex flex-col justify-between gap-2 min-h-[152px] sm:min-h-[164px]'
                  }`}
                >
                  {/* Illustration area */}
                  <div
                    className={
                      isArchiveSpan
                        ? 'w-24 sm:w-28 md:w-full h-16 md:h-24 flex items-center justify-center shrink-0'
                        : 'w-full h-22 sm:h-24 flex items-center justify-center pt-0.5'
                    }
                  >
                    <PlannerIllustration
                      category={cat.id}
                      className={
                        isArchiveSpan
                          ? 'w-24 h-16 md:w-[120px] md:h-[84px]'
                          : 'w-[116px] h-[82px] sm:w-[124px] sm:h-[86px]'
                      }
                    />
                  </div>

                  {/* Title, Subtitle & Chevron */}
                  <div className="flex items-end justify-between gap-2 min-w-0 flex-1">
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] sm:text-base font-bold text-[#172435] dark:text-[#F4F4F5] leading-snug truncate">
                        {title}
                      </div>
                      <div className="text-[11px] sm:text-xs text-[#64748B] dark:text-[#A1A1AA] leading-snug line-clamp-1 mt-0.5">
                        {subtitle}
                      </div>
                    </div>
                    <NavChevron
                      className="w-4 h-4 text-[#64748B] dark:text-[#A1A1AA] shrink-0 mb-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* Hidden categories restore shelf when customizing */}
        {customizeMode && hiddenCategories.length > 0 && (
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] dark:bg-[#2C2D31] p-4 space-y-2.5">
            <div className="text-xs font-semibold text-[#64748B] dark:text-[#A1A1AA]">
              {isFa
                ? 'دسته‌های مخفی‌شده (بازیابی بدون حذف داده):'
                : 'Hidden Categories (restore anytime without data loss):'}
            </div>
            <div className="flex flex-wrap gap-2">
              {hiddenCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleToggleVisibility(cat.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] dark:bg-[#383A40] px-3 py-2 text-xs font-medium text-[#172435] dark:text-[#F4F4F5] hover:border-[#80B5EF] min-h-[40px]"
                >
                  <Eye className="w-3.5 h-3.5 text-[#80B5EF]" />
                  <span>{isFa ? cat.titleFa : cat.titleEn}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
