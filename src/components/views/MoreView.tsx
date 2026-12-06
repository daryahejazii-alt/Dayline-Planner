import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpenCheck,
  ChevronRight,
  Clock,
  Cloud,
  CopyCheck,
  Eye,
  EyeOff,
  FolderKanban,
  GraduationCap,
  HeartPulse,
  Inbox,
  ListChecks,
  Palette,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  StickyNote,
  Target,
  Timer,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDigits, todayIso } from '../../core/calendar';
import { DEFAULT_MORE_MODULES, type MoreModuleConfig } from '../../schema/dayline';

interface ModuleDescriptor {
  id: string;
  labelEn: string;
  labelFa: string;
  descEn: string;
  descFa: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  onOpen: () => void;
}

export const MoreView: React.FC = () => {
  const {
    store,
    setActiveTab,
    openPlannerSection,
    openSettingsSection,
    openHealthSection,
    openInsights,
    setOnboardingOpen,
    toggleFavoriteModule,
    updateMoreModules,
  } = useDayline();

  const [customizeOpen, setCustomizeOpen] = useState(false);

  const normalizedMoreModules: MoreModuleConfig[] = useMemo(() => {
    const existing = store?.preferences.moreModules?.length
      ? store.preferences.moreModules
      : DEFAULT_MORE_MODULES;
    const map = new Map<string, MoreModuleConfig>();
    existing.forEach((m) => {
      if (!map.has(m.id)) map.set(m.id, m);
    });
    DEFAULT_MORE_MODULES.forEach((def, idx) => {
      if (!map.has(def.id)) {
        map.set(def.id, { ...def, order: existing.length + idx });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  }, [store?.preferences.moreModules]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const today = todayIso();

  const inboxCount = store.tasks.filter(
    (t) => !t.deletedAt && !t.archivedAt && t.status === 'pending' && t.bucket === 'inbox'
  ).length;
  const projectsCount = store.projects.filter((p) => !p.deletedAt && p.status === 'active').length;
  const classesCount = store.classes.filter((c) => !c.deletedAt).length;
  const medsCount = store.medications.filter((m) => !m.deletedAt && m.active).length;
  const listsCount = store.reusableLists.filter((l) => !l.deletedAt).length;
  const todayBillsCount = store.moneyEntries.filter(
    (m) => !m.deletedAt && m.kind === 'scheduled' && !m.confirmed && (m.dueDate ?? m.date) <= today
  ).length;

  const catalog: Record<string, ModuleDescriptor> = {
    inbox: {
      id: 'inbox',
      labelEn: 'Inbox',
      labelFa: 'صندوق ورودی',
      descEn: 'Unscheduled captures & quick triage',
      descFa: 'کارهای بدون تاریخ و جمع‌آوری سریع',
      icon: Inbox,
      badge: inboxCount > 0 ? formatDigits(inboxCount, digits) : undefined,
      onOpen: () => openPlannerSection('inbox'),
    },
    focus: {
      id: 'focus',
      labelEn: 'Focus',
      labelFa: 'تمرکز',
      descEn: 'Pomodoro & deep work sessions',
      descFa: 'تایمر پومودورو و کار عمیق',
      icon: Timer,
      onOpen: () => openPlannerSection('focus'),
    },
    finance: {
      id: 'finance',
      labelEn: 'Money',
      labelFa: 'امور مالی',
      descEn: 'Accounts, budgets, bills & savings',
      descFa: 'حساب‌ها، بودجه، قبوض و پس‌انداز',
      icon: Wallet,
      badge: todayBillsCount > 0 ? formatDigits(todayBillsCount, digits) : undefined,
      onOpen: () => openPlannerSection('finance'),
    },
    health: {
      id: 'health',
      labelEn: 'Health',
      labelFa: 'سلامت',
      descEn: 'Meds, workouts, cycle & health logs',
      descFa: 'دارو، ورزش، چرخه و ورود داده',
      icon: HeartPulse,
      badge: medsCount > 0 ? formatDigits(medsCount, digits) : undefined,
      onOpen: () => openHealthSection('overview', 'settings'),
    },
    classes: {
      id: 'classes',
      labelEn: 'Classes',
      labelFa: 'کلاس‌ها',
      descEn: 'Weekly timetable & course sessions',
      descFa: 'برنامه هفتگی کلاس‌ها و جلسات',
      icon: GraduationCap,
      badge: classesCount > 0 ? formatDigits(classesCount, digits) : undefined,
      onOpen: () => openSettingsSection('classes'),
    },
    analytics: {
      id: 'analytics',
      labelEn: 'Analytics',
      labelFa: 'تحلیل‌ها',
      descEn: 'Completion rate, heatmap & focus stats',
      descFa: 'آمار پیشرفت، تمرکز و پیوستگی',
      icon: BarChart3,
      onOpen: () => openInsights(),
    },
    seasons: {
      id: 'seasons',
      labelEn: 'Seasons',
      labelFa: 'فصل‌ها',
      descEn: '90-day personal seasons & goals',
      descFa: 'اهداف ۹۰ روزه و مسیر فصلی',
      icon: Sparkles,
      onOpen: () => openPlannerSection('seasons'),
    },
    notes: {
      id: 'notes',
      labelEn: 'Notes',
      labelFa: 'یادداشت‌ها',
      descEn: 'Ideas, someday notes & captures',
      descFa: 'یادداشت‌ها، ایده‌ها و لیست روزی‌روزگار',
      icon: StickyNote,
      onOpen: () => openPlannerSection('inbox'),
    },
    templates: {
      id: 'templates',
      labelEn: 'Templates',
      labelFa: 'قالب‌ها',
      descEn: 'Reusable day & workflow templates',
      descFa: 'قالب‌های آماده برای برنامه‌ریزی سریع',
      icon: CopyCheck,
      onOpen: () => openPlannerSection('templates'),
    },
    projects: {
      id: 'projects',
      labelEn: 'Projects',
      labelFa: 'پروژه‌ها',
      descEn: 'Active projects, milestones & plans',
      descFa: 'مدیریت پروژه‌ها و نقاط عطف',
      icon: FolderKanban,
      badge: projectsCount > 0 ? formatDigits(projectsCount, digits) : undefined,
      onOpen: () => openPlannerSection('projects'),
    },
    habits: {
      id: 'habits',
      labelEn: 'Habits',
      labelFa: 'عادت‌ها',
      descEn: 'Streaks, numeric & timed habits',
      descFa: 'عادت‌های تیکی، عددی و زمانی',
      icon: Target,
      onOpen: () => openPlannerSection('habits'),
    },
    lists: {
      id: 'lists',
      labelEn: 'Lists',
      labelFa: 'لیست‌ها',
      descEn: 'Packing, shopping & routine checklists',
      descFa: 'چک‌لیست سفر، خرید و روتین',
      icon: ListChecks,
      badge: listsCount > 0 ? formatDigits(listsCount, digits) : undefined,
      onOpen: () => openPlannerSection('lists'),
    },
    reviews: {
      id: 'reviews',
      labelEn: 'Reviews',
      labelFa: 'مرورها',
      descEn: 'Daily, weekly & monthly reflections',
      descFa: 'مرور ساختاریافته روزانه تا ماهانه',
      icon: BookOpenCheck,
      onOpen: () => openPlannerSection('reviews'),
    },
    timeline: {
      id: 'timeline',
      labelEn: 'Hourly',
      labelFa: 'ساعتی',
      descEn: 'Time-block hourly schedule view',
      descFa: 'جدول ساعتی بلوک‌های زمان',
      icon: Clock,
      onOpen: () => setActiveTab('timeline'),
    },
    wontdo: {
      id: 'wontdo',
      labelEn: "Won't Do",
      labelFa: 'آرشیو',
      descEn: 'Declined items, archive & 30d trash',
      descFa: 'موارد کنارگذاشته‌شده و سطل بازیابی',
      icon: Archive,
      onOpen: () => openPlannerSection('wontdo'),
    },
    sync: {
      id: 'sync',
      labelEn: 'Cloud Sync',
      labelFa: 'همگام‌سازی',
      descEn: 'Devices, outbox queue & conflict log',
      descFa: 'دستگاه‌ها، صف سینک و رفع تداخل',
      icon: Cloud,
      onOpen: () => openSettingsSection('sync'),
    },
  };

  const favoriteIds = store.preferences.favoriteModules ?? ['inbox', 'focus', 'finance'];
  const visibleModules = normalizedMoreModules
    .filter((m) => m.visible && m.id !== 'sync' && catalog[m.id])
    .map((m) => catalog[m.id]);

  const moveMoreModule = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= normalizedMoreModules.length) return;
    const next = [...normalizedMoreModules];
    const tmp = next[idx];
    next[idx] = next[targetIdx];
    next[targetIdx] = tmp;
    updateMoreModules(next);
  };

  const favoriteItems = favoriteIds
    .map((id) => catalog[id])
    .filter((item): item is ModuleDescriptor => Boolean(item));

  return (
    <div className="space-y-6" data-testid="more-view">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-bold text-[var(--dl-ink)]">
            {isFa ? 'ماژول‌ها و ابزارها' : 'Modules'}
          </h1>
          <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
            {isFa
              ? 'دسترسی سریع به ماژول‌های شخصی، علاقه‌مندی‌ها و تنظیمات.'
              : 'Quick access to every Dayline module, your favorites, and workspace settings.'}
          </p>
        </div>

        <button
          type="button"
          data-testid="more-customize-btn"
          onClick={() => setCustomizeOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
            customizeOpen
              ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-ink)]'
              : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] hover:border-[var(--dl-brand)]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{isFa ? 'شخصی‌سازی چیدمان' : 'Customize Grid'}</span>
        </button>
      </div>

      {/* Inline Grid Customizer Drawer */}
      {customizeOpen && (
        <div
          data-testid="more-customize-drawer"
          className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-[var(--dl-ink)]">
                {isFa ? 'چیدمان، نمایش و علاقه‌مندی‌ها' : 'Reorder, Hide & Star Modules'}
              </h2>
              <p className="text-[11px] text-[var(--dl-ink-muted)]">
                {isFa
                  ? 'مخفی‌کردن هیچ داده‌ای را حذف نمی‌کند.'
                  : 'Hiding a module never deletes its data.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateMoreModules(DEFAULT_MORE_MODULES)}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--dl-ink)]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isFa ? 'پیش‌فرض' : 'Reset'}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {normalizedMoreModules.map((mod, idx, arr) => {
              const info = catalog[mod.id];
              if (!info) return null;
              const isFav = favoriteIds.includes(mod.id);
              return (
                <div
                  key={mod.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2"
                >
                  <span className="text-xs font-semibold text-[var(--dl-ink)] truncate">
                    {isFa ? info.labelFa : info.labelEn}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavoriteModule(mod.id)}
                      aria-label={`Favorite ${info.labelEn}`}
                      className={`rounded-lg p-1.5 ${
                        isFav ? 'text-amber-500' : 'text-[var(--dl-ink-subtle)] hover:text-[var(--dl-ink)]'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveMoreModule(idx, -1)}
                      aria-label={`Move ${info.labelEn} up`}
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1 text-[var(--dl-ink-muted)] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === arr.length - 1}
                      onClick={() => moveMoreModule(idx, 1)}
                      aria-label={`Move ${info.labelEn} down`}
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1 text-[var(--dl-ink-muted)] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMoreModules(
                          normalizedMoreModules.map((m) =>
                            m.id === mod.id ? { ...m, visible: !m.visible } : m
                          )
                        )
                      }
                      aria-label={mod.visible ? `Hide ${info.labelEn}` : `Show ${info.labelEn}`}
                      className={`rounded-lg p-1.5 ${
                        mod.visible
                          ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                          : 'bg-[var(--dl-surface)] text-[var(--dl-ink-subtle)]'
                      }`}
                    >
                      {mod.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Primary 3-Column Module Grid */}
      <section className="space-y-2.5">
        <div
          data-testid="more-3col-grid"
          className="grid grid-cols-3 gap-2.5 sm:gap-3"
        >
          {visibleModules.map((item) => {
            const Icon = item.icon;
            const isFav = favoriteIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`more-grid-item-${item.id}`}
                onClick={item.onOpen}
                className="group relative flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-3.5 sm:p-4 text-center hover:border-[var(--dl-brand)] hover:bg-[var(--dl-surface-subtle)] transition-colors min-h-[92px]"
              >
                {item.badge && (
                  <span className="absolute top-2 end-2.5 text-[10px] font-bold tabular-nums text-[var(--dl-primary-text)]">
                    {item.badge}
                  </span>
                )}
                {!item.badge && isFav && (
                  <Star className="absolute top-2.5 end-2.5 w-3 h-3 text-amber-400 fill-amber-400" />
                )}
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] group-hover:scale-[1.03] transition-transform">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-[var(--dl-ink)] truncate w-full px-1">
                  {isFa ? item.labelFa : item.labelEn}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Favorites Section (Cleanly below the 3-column grid) */}
      <section className="space-y-2.5" data-testid="more-favorites-section">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--dl-ink-muted)] flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span>{isFa ? 'موارد دلخواه' : 'Favorites'}</span>
          </h2>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="text-[11px] font-semibold text-[var(--dl-primary-text)] hover:underline"
          >
            {isFa ? 'ویرایش' : 'Edit'}
          </button>
        </div>

        {favoriteItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--dl-border)] bg-[var(--dl-surface)] px-4 py-3 text-xs text-[var(--dl-ink-muted)]">
            {isFa
              ? 'از دکمه شخصی‌سازی چیدمان برای ستاره‌دار کردن ماژول‌های پرکاربرد استفاده کنید.'
              : 'Star your most-used modules via Customize Grid for quick access here.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {favoriteItems.map((fav) => {
              const Icon = fav.icon;
              return (
                <div
                  key={`fav-${fav.id}`}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3.5 py-2.5 hover:border-[var(--dl-brand)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={fav.onOpen}
                    className="flex items-center gap-3 min-w-0 flex-1 text-start min-h-[44px]"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)]">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[var(--dl-ink)] truncate">
                        {isFa ? fav.labelFa : fav.labelEn}
                      </div>
                      <div className="text-[11px] text-[var(--dl-ink-muted)] truncate">
                        {isFa ? fav.descFa : fav.descEn}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid={`unfavorite-${fav.id}`}
                    onClick={() => toggleFavoriteModule(fav.id)}
                    aria-label={`Toggle favorite ${fav.labelEn}`}
                    className="p-2 text-amber-400 hover:text-[var(--dl-ink-muted)] shrink-0"
                  >
                    <Star className="w-4 h-4 fill-amber-400" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Settings Section (Cleanly below Favorites) */}
      <section className="space-y-2.5" data-testid="more-settings-section">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--dl-ink-muted)] px-0.5">
          {isFa ? 'تنظیمات و حساب کاربری' : 'Settings & Workspace'}
        </h2>
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] divide-y divide-[var(--dl-border-soft)] overflow-hidden">
          <button
            type="button"
            data-testid="more-open-appearance"
            onClick={() => openSettingsSection('appearance')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-start hover:bg-[var(--dl-surface-subtle)] transition-colors min-h-[54px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)]">
                <Palette className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--dl-ink)]">
                  {isFa ? 'استودیو ظاهر و تم‌ها' : 'Appearance Studio'}
                </div>
                <div className="text-xs text-[var(--dl-ink-muted)] truncate">
                  {isFa ? 'تم روشن و تیره، رنگ‌ها، تراکم، زبان و تقویم' : 'Themes, Soft Charcoal dark, custom colors, density & language'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--dl-ink-subtle)] rtl:rotate-180 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => openSettingsSection('account')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-start hover:bg-[var(--dl-surface-subtle)] transition-colors min-h-[54px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--dl-ink)]">
                  {isFa ? 'حساب کاربری و همگام‌سازی' : 'Account & Cloud Sync'}
                </div>
                <div className="text-xs text-[var(--dl-ink-muted)] truncate">
                  {isFa ? 'ورود ابری، دستگاه‌ها و پشتیبان‌گیری' : 'Email OTP, Google sign-in, devices & checksum backups'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--dl-ink-subtle)] rtl:rotate-180 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setOnboardingOpen(true)}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-start hover:bg-[var(--dl-surface-subtle)] transition-colors min-h-[54px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--dl-ink)]">
                  {isFa ? 'راهنمای شخصی‌سازی دِی‌لاین' : 'Personalize Dayline'}
                </div>
                <div className="text-xs text-[var(--dl-ink-muted)] truncate">
                  {isFa ? 'ساعات کاری، تم و ماژول‌های صفحه امروز' : 'Workday hours, theme & Today module setup'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--dl-ink-subtle)] rtl:rotate-180 shrink-0" />
          </button>

          <button
            type="button"
            data-testid="more-open-all-settings"
            onClick={() => openSettingsSection('launcher')}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-start hover:bg-[var(--dl-surface-subtle)] transition-colors min-h-[54px]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-surface-muted)] text-[var(--dl-ink)]">
                <Settings className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--dl-ink)]">
                  {isFa ? 'تمام تنظیمات' : 'All Settings'}
                </div>
                <div className="text-xs text-[var(--dl-ink-muted)] truncate">
                  {isFa ? 'اعلان‌ها، برچسب‌ها، قوانین زمان‌بندی و اتصالات' : 'Notifications, tags, capacity rules, Google Calendar & backups'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--dl-ink-subtle)] rtl:rotate-180 shrink-0" />
          </button>
        </div>
      </section>
    </div>
  );
};
