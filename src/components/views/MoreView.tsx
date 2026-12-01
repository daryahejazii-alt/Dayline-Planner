import React from 'react';
import {
  Archive,
  BarChart3,
  BookOpenCheck,
  Clock,
  Cloud,
  Compass,
  FolderKanban,
  GraduationCap,
  HeartPulse,
  Inbox,
  ListChecks,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  Wallet,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDigits, todayIso } from '../../core/calendar';

export const MoreView: React.FC = () => {
  const {
    store,
    setActiveTab,
    openPlannerSection,
    openSettingsSection,
    openHealthSection,
    openInsights,
    setOnboardingOpen,
  } = useDayline();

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

  const groups = [
    {
      id: 'productivity',
      title: isFa ? 'بهره‌وری و نماها' : 'Productivity & Views',
      items: [
        {
          id: 'timeline',
          label: isFa ? 'تایم‌لاین ساعتی' : 'Hourly Timeline',
          desc: isFa ? 'جدول زمان‌بندی بلوک‌های امروز' : 'Drag & drop hourly schedule grid',
          icon: Clock,
          onClick: () => setActiveTab('timeline'),
        },
        {
          id: 'inbox',
          label: isFa ? 'صندوق ورودی' : 'Inbox & Notes',
          desc: isFa ? 'ایده‌ها، یادداشت‌ها و کارهای بدون تاریخ' : 'Captured notes, ideas & unscheduled tasks',
          badge: inboxCount > 0 ? formatDigits(inboxCount, digits) : undefined,
          icon: Inbox,
          onClick: () => openPlannerSection('inbox'),
        },
        {
          id: 'focus',
          label: isFa ? 'تایمر تمرکز عمیق' : 'Focus Mode',
          desc: isFa ? 'پومودورو و جلسات کار عمیق' : 'Pomodoro & deep work sessions',
          icon: Timer,
          onClick: () => openPlannerSection('focus'),
        },
        {
          id: 'analytics',
          label: isFa ? 'تحلیل عملکرد' : 'Analytics',
          desc: isFa ? 'آمار بهره‌وری، تمرکز و پیوستگی' : 'Completion rate, heatmap & peak hours',
          icon: BarChart3,
          onClick: () => openInsights(),
        },
        {
          id: 'reviews',
          label: isFa ? 'مرورهای دوره‌ای' : 'Reviews',
          desc: isFa ? 'مرور روزانه، هفتگی و ماهانه' : 'Daily, weekly & monthly reflections',
          icon: BookOpenCheck,
          onClick: () => openPlannerSection('reviews'),
        },
        {
          id: 'wontdo',
          label: isFa ? 'انجام نمی‌شود و آرشیو' : "Won't Do & Archive",
          desc: isFa ? 'موارد کنارگذاشته‌شده و بازیابی' : 'Declined items, archive & 30-day trash',
          icon: Archive,
          onClick: () => openPlannerSection('wontdo'),
        },
      ],
    },
    {
      id: 'personal',
      title: isFa ? 'ماژول‌های زندگی شخصی' : 'Personal Modules',
      items: [
        {
          id: 'projects',
          label: isFa ? 'پروژه‌ها و فصول' : 'Projects & Seasons',
          desc: isFa ? 'مدیریت پروژه‌ها و اهداف ۹۰ روزه' : 'Active projects, milestones & 90-day seasons',
          badge: projectsCount > 0 ? formatDigits(projectsCount, digits) : undefined,
          icon: FolderKanban,
          onClick: () => openPlannerSection('projects'),
        },
        {
          id: 'habits',
          label: isFa ? 'عادت‌ها' : 'Habits',
          desc: isFa ? 'عادت‌های تیکی، عددی و زمانی' : 'Binary, numeric & duration habit streaks',
          icon: Target,
          onClick: () => openPlannerSection('habits'),
        },
        {
          id: 'finance',
          label: isFa ? 'امور مالی و بودجه' : 'Finance & Bills',
          desc: isFa ? 'حساب‌ها، بودجه، قبوض و پس‌انداز' : 'Accounts, budgets, bills & savings goals',
          badge: todayBillsCount > 0 ? formatDigits(todayBillsCount, digits) : undefined,
          icon: Wallet,
          onClick: () => openPlannerSection('finance'),
        },
        {
          id: 'lists',
          label: isFa ? 'لیست‌های قابل استفاده مجدد' : 'Reusable Lists',
          desc: isFa ? 'چک‌لیست‌ها، خرید و سفر' : 'Checklists, packing & shopping lists',
          badge: listsCount > 0 ? formatDigits(listsCount, digits) : undefined,
          icon: ListChecks,
          onClick: () => openPlannerSection('lists'),
        },
        {
          id: 'classes',
          label: isFa ? 'کلاس‌ها و برنامه درسی' : 'Classes',
          desc: isFa ? 'برنامه هفتگی کلاس‌های محافظت‌شده' : 'Protected weekly classes & exceptions',
          badge: classesCount > 0 ? formatDigits(classesCount, digits) : undefined,
          icon: GraduationCap,
          onClick: () => openSettingsSection('classes'),
        },
        {
          id: 'health',
          label: isFa ? 'سلامت و داروها' : 'Health & Medicine',
          desc: isFa ? 'داروها، ورزش، چرخه و ورود داده' : 'Medications, workouts, cycle & CSV/JSON import',
          badge: medsCount > 0 ? formatDigits(medsCount, digits) : undefined,
          icon: HeartPulse,
          onClick: () => openHealthSection('overview', 'settings'),
        },
      ],
    },
    {
      id: 'preferences',
      title: isFa ? 'حساب و تنظیمات' : 'Account & Preferences',
      items: [
        {
          id: 'assistant',
          label: isFa ? 'دستیار و حافظه هوشمند' : 'Assistant & Memory',
          desc: isFa ? 'حافظه ترجیحات و مجوزهای حریم خصوصی' : 'Manage assistant memory & privacy permissions',
          icon: Sparkles,
          onClick: () => setActiveTab('assistant'),
        },
        {
          id: 'planner_overview',
          label: isFa ? 'برنامه‌ریزی کلان و ماتریس' : 'Master Planner & Matrix',
          desc: isFa ? 'برنامه‌های سالانه/ماهانه/هفتگی و آیزنهاور' : 'Yearly/Monthly/Weekly plans & Eisenhower',
          icon: Compass,
          onClick: () => openPlannerSection('master_planner'),
        },
        {
          id: 'sync',
          label: isFa ? 'همگام‌سازی ابری و بکاپ' : 'Sync & Backups',
          desc: isFa ? 'وضعیت صف، رفع تداخل و پشتیبان JSON' : 'Cloud sync, conflict resolver & JSON backups',
          icon: Cloud,
          onClick: () => openSettingsSection('sync'),
        },
        {
          id: 'onboarding',
          label: isFa ? 'شخصی‌سازی اولیه دِی‌لاین' : 'Personalize Dayline',
          desc: isFa ? 'تنظیم ساعت کاری، تمرکز و ماژول‌های خانه' : 'Setup wizard for workday rhythm & home widgets',
          icon: SlidersHorizontal,
          onClick: () => setOnboardingOpen(true),
        },
        {
          id: 'settings',
          label: isFa ? 'تمام تنظیمات' : 'All Settings',
          desc: isFa ? 'ظاهر، زبان، قفل پین، برچسب‌ها و اتصالات' : 'Appearance, language, PIN lock, tags & integrations',
          icon: Settings,
          onClick: () => openSettingsSection('launcher'),
        },
      ],
    },
  ];

  return (
    <div className="space-y-6" data-testid="more-view">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl font-bold text-[var(--dl-ink)]">
            {isFa ? 'مرکز ابزارها و ماژول‌ها' : 'More & Modules'}
          </h1>
          <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
            {isFa
              ? 'دسترسی سریع به تمام بخش‌های بهره‌وری، زندگی شخصی و تنظیمات دِی‌لاین'
              : 'Quick access to every productivity view, personal module, and workspace setting.'}
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.id} className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dl-ink-muted)] px-1">
              {group.title}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className="group flex items-start gap-3 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5 text-start hover:border-[var(--dl-secondary)] hover:bg-[var(--dl-surface-subtle)] transition-colors min-h-[72px]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] group-hover:bg-[var(--dl-primary)] group-hover:text-white transition-colors">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--dl-ink)] truncate">
                          {item.label}
                        </span>
                        {item.badge && (
                          <span className="text-xs font-semibold tabular-nums text-[var(--dl-primary-text)] shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--dl-ink-muted)] line-clamp-2">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
