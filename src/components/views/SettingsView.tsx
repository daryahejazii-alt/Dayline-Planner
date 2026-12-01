import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Bell,
  CalendarClock,
  CheckCircle2,
  Cloud,
  DatabaseBackup,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  HeartPulse,
  LayoutGrid,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  Palette,
  PencilLine,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tag as TagIcon,
  Timer,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useDayline, type SettingsSection } from '../../state/DaylineContext';
import { formatDateLabel, formatDigits } from '../../core/calendar';
import { getTranslations } from '../../i18n/translations';
import { PWAInstallButton } from '../pwa/PWABanners';
import { ClassesModuleView, ListsModuleView, TagsManagerView } from './PersonalModules';
import { HealthModuleView } from './HealthModuleView';
import { AnalyticsView } from './AnalyticsView';
import {
  DEFAULT_DASHBOARD_MODULES,
  DEFAULT_PLANNER_MODULES,
  type DensityMode,
  type LegacyV30Backup,
  type PlannerModuleConfig,
  type SwipeAction,
} from '../../schema/dayline';

const NAVY_PRESETS = [
  { hex: '#193B60', label: 'Deep Ocean' },
  { hex: '#27466B', label: 'Slate Blue' },
  { hex: '#142D50', label: 'Classic Navy' },
  { hex: '#1F4E5F', label: 'Deep Teal' },
  { hex: '#2F6F5E', label: 'Forest' },
  { hex: '#4E4172', label: 'Plum' },
  { hex: '#8A4B2A', label: 'Terracotta' },
];

export const SettingsView: React.FC = () => {
  const {
    store,
    authUser,
    legacyClaimAvailable,
    googlePendingCreate,
    settingsSection,
    setSettingsSection,
    setActiveTab,
    openPlannerSection,
    openInsights,
    updatePreferences,
    updatePlannerModules,
    resetPlannerModulesDefault,
    resetDashboardModulesDefault,
    setOnboardingOpen,
    setAppLockPin,
    requestEmailOtp,
    verifyEmailOtpCode,
    signInWithGoogle,
    confirmGoogleCreateAccount,
    cancelGoogleCreateAccount,
    loginAccount,
    registerAccount,
    logoutAccount,
    claimLegacyWorkspace,
    saveCloudBackup,
    syncNow,
    resolveConflict,
    removeDevice,
    exportBackupJson,
    importBackupJson,
    previewV30Migration,
    applyV30Migration,
    rollbackMigration,
  } = useDayline();

  // Auth states (Email OTP default, Google, optional password fallback)
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpName, setOtpName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [showPasswordFallback, setShowPasswordFallback] = useState(false);
  const [pwMode, setPwMode] = useState<'login' | 'register'>('login');
  const [pwEmail, setPwEmail] = useState('');
  const [pwPass, setPwPass] = useState('');
  const [pwName, setPwName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [authError, setAuthError] = useState('');

  // Backup & Migration states
  const [backupPaste, setBackupPaste] = useState('');
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [v30Json, setV30Json] = useState('');
  const [v30Preview, setV30Preview] = useState<{
    ok: boolean;
    error?: string;
    counts?: { tasks: number; subtasks: number; projects: number; habits: number; money: number; duplicates: number };
    parsed?: LegacyV30Backup;
  } | null>(null);
  const [appliedMigrationId, setAppliedMigrationId] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState('');
  const [pinStatus, setPinStatus] = useState('');

  const backupFileRef = useRef<HTMLInputElement | null>(null);
  const v30FileRef = useRef<HTMLInputElement | null>(null);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const isRtl = lang === 'fa';
  const t = getTranslations(lang).ops;
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;

  const groupedSections: Array<{
    groupTitle: string;
    items: Array<{ id: SettingsSection; title: string; subtitle: string; icon: React.ReactNode }>;
  }> = [
    {
      groupTitle: isFa ? 'حساب کاربری و تنظیمات پایه' : 'Account & Preferences',
      items: [
        {
          id: 'account',
          title: isFa ? 'حساب کاربری و ورود ابری' : 'Account & Sign-In',
          subtitle: authUser ? authUser.email : isFa ? 'ورود با کد ایمیل یا گوگل' : 'Email verification code or Google',
          icon: <UserCheck className="w-5 h-5" />,
        },
        {
          id: 'appearance',
          title: isFa ? 'ظاهر، تراکم و ژست‌ها' : 'Appearance, Density & Gestures',
          subtitle: isFa ? 'تم، تراکم نمایش، ژست‌های لمسی، زبان و تقویم' : 'Theme, Navy accent, compact density, swipes & dual calendar',
          icon: <Palette className="w-5 h-5" />,
        },
        {
          id: 'notifications',
          title: isFa ? 'اعلان‌ها و یادآورها' : 'Notifications & Reminders',
          subtitle: isFa ? 'بازه ددلاین، یادآور مرور و همگام‌سازی خودکار' : 'Deadline lookahead, review reminders & auto-sync',
          icon: <Bell className="w-5 h-5" />,
        },
        {
          id: 'sync',
          title: isFa ? 'همگام‌سازی و رفع تداخل' : 'Cloud Sync & Devices',
          subtitle: isFa ? 'وضعیت صف تغییرات و مدیریت دستگاه‌ها' : 'Outbox queue, HLC conflicts & devices',
          icon: <Cloud className="w-5 h-5" />,
        },
      ],
    },
    {
      groupTitle: isFa ? 'مدیریت شخصی' : 'Personal Management',
      items: [
        {
          id: 'tags',
          title: isFa ? 'مدیریت برچسب‌ها' : 'Centralized Tags',
          subtitle: isFa ? 'ایجاد و ویرایش برچسب‌های تمام بخش‌ها' : 'Tags across tasks, finance, health, habits & lists',
          icon: <TagIcon className="w-5 h-5" />,
        },
        {
          id: 'classes',
          title: isFa ? 'برنامه کلاس‌ها و دانشگاه' : 'Classes & Weekly Schedule',
          subtitle: isFa ? 'زمان‌بندی هفتگی درس‌ها و لغو جلسات' : 'Course timetables, rooms & holiday exceptions',
          icon: <GraduationCap className="w-5 h-5" />,
        },
        {
          id: 'health',
          title: isFa ? 'سلامت، دارو و چرخه' : 'Health & Medicine',
          subtitle: isFa ? 'یادآور دارو، تمرین ورزشی، چرخه و ورود داده' : 'Medicine, exercise, menstrual cycle & data import',
          icon: <HeartPulse className="w-5 h-5" />,
        },
        {
          id: 'lists',
          title: isFa ? 'لیست‌های تکرارپذیر' : 'Reusable Lists',
          subtitle: isFa ? 'چک‌لیست سفر، خرید، قالب‌ها و روتین‌ها' : 'Packing, shopping, templates & routine checklists',
          icon: <ListChecks className="w-5 h-5" />,
        },
      ],
    },
    {
      groupTitle: isFa ? 'بهره‌وری و برنامه‌ریزی' : 'Productivity',
      items: [
        {
          id: 'analytics',
          title: isFa ? 'تحلیل عملکرد و گزارش‌ها' : 'Analytics & Insights',
          subtitle: isFa ? 'نمای یکپارچه عملکرد، پروژه‌ها، سلامت و مالی' : 'Overview, productivity, health & finance analytics',
          icon: <BarChart3 className="w-5 h-5" />,
        },
        {
          id: 'dashboard',
          title: isFa ? 'چیدمان داشبورد امروز' : 'Dashboard Layout',
          subtitle: isFa ? 'نمایش یا ترتیب ماژول‌های صفحه امروز' : 'Reorder and toggle Today screen modules',
          icon: <LayoutGrid className="w-5 h-5" />,
        },
        {
          id: 'planner_layout',
          title: isFa ? 'شخصی‌سازی مرکز برنامه‌ریزی' : 'Planner Hub Layout',
          subtitle: isFa ? 'چیدمان و نمایش/مخفی کردن بخش‌های مرکز برنامه‌ریزی' : 'Reorder, hide/show & reset Planner modules',
          icon: <SlidersHorizontal className="w-5 h-5" />,
        },
        {
          id: 'scheduling',
          title: isFa ? 'ساعات کاری و قوانین زمان‌بندی' : 'Scheduling & Capacity',
          subtitle: isFa ? 'ظرفیت روزانه، ساعات کاری و تعطیلات تقویم' : 'Work hours, daily capacity & regional holidays',
          icon: <SlidersHorizontal className="w-5 h-5" />,
        },
        {
          id: 'focus_prefs',
          title: isFa ? 'تنظیمات تایمر تمرکز' : 'Focus Preferences',
          subtitle: isFa ? 'مدت پیش‌فرض کار، استراحت و فاصله بین بلوک‌ها' : 'Default Pomodoro duration, breaks & buffers',
          icon: <Timer className="w-5 h-5" />,
        },
        {
          id: 'review_prefs',
          title: isFa ? 'تنظیمات مرورهای شخصی' : 'Review Preferences',
          subtitle: isFa ? 'یادآور مرور ساختاریافته و دسترسی سریع به گزارش‌ها' : 'Structured daily/weekly/monthly review defaults',
          icon: <PencilLine className="w-5 h-5" />,
        },
      ],
    },
    {
      groupTitle: isFa ? 'اتصالات و پشتیبان‌گیری' : 'Integrations',
      items: [
        {
          id: 'integrations',
          title: isFa ? 'تقویم گوگل، بکاپ و مهاجرت' : 'Integrations, Backups & Migration',
          subtitle: isFa ? 'اتصال تقویم گوگل، ICS، بکاپ JSON و انتقال v30' : 'Google Calendar, .ics, checksum JSON & v30 migration',
          icon: <DatabaseBackup className="w-5 h-5" />,
        },
      ],
    },
  ];

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpEmail.trim()) return;
    setAuthBusy(true);
    setAuthError('');
    setAuthMessage('');
    const res = await requestEmailOtp(otpEmail.trim());
    setAuthBusy(false);
    if (!res.ok) {
      setAuthError(res.error ?? 'Failed to send code');
    } else {
      setOtpSent(true);
      setDevCodeHint(res.devCode ?? null);
      setAuthMessage(
        isFa ? 'کد تأیید ۶ رقمی ارسال شد.' : '6-digit verification code sent to your email.'
      );
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpEmail.trim() || !otpCode.trim()) return;
    setAuthBusy(true);
    setAuthError('');
    const res = await verifyEmailOtpCode(otpEmail.trim(), otpCode.trim(), otpName.trim() || undefined);
    setAuthBusy(false);
    if (!res.ok) {
      setAuthError(res.error ?? 'Verification failed');
    } else {
      setOtpSent(false);
      setOtpCode('');
      setDevCodeHint(null);
      setAuthMessage('');
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthError('');
    const res = await signInWithGoogle();
    setAuthBusy(false);
    if (!res.ok) {
      setAuthError(res.error ?? 'Google sign-in failed');
    }
  };

  const handlePasswordAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    const res =
      pwMode === 'login'
        ? await loginAccount(pwEmail, pwPass)
        : await registerAccount(pwEmail, pwPass, pwName);
    setAuthBusy(false);
    if (!res.ok) setAuthError(res.error ?? 'Authentication failed');
  };

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dayline-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const normalizedPlannerModules: PlannerModuleConfig[] = (() => {
    const existing = store.preferences.plannerModules?.length
      ? store.preferences.plannerModules
      : DEFAULT_PLANNER_MODULES;
    const map = new Map<string, PlannerModuleConfig>();
    existing.forEach((m) => {
      const id = m.id === 'budget' ? 'finance' : m.id;
      if (id === 'goals' || id === 'coach') return;
      if (!map.has(id)) map.set(id, { ...m, id });
    });
    DEFAULT_PLANNER_MODULES.forEach((def, idx) => {
      if (!map.has(def.id)) map.set(def.id, { ...def, order: existing.length + idx });
    });
    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  })();

  const movePlannerModulePref = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= normalizedPlannerModules.length) return;
    const swapped = [...normalizedPlannerModules];
    const tmp = swapped[idx];
    swapped[idx] = swapped[targetIdx];
    swapped[targetIdx] = tmp;
    updatePlannerModules(swapped.map((m, i) => ({ ...m, order: i })));
  };

  const PLANNER_MODULE_NAMES: Record<string, { en: string; fa: string }> = {
    master_planner: { en: 'Master Planner', fa: 'برنامه‌ریز جامع' },
    projects: { en: 'Projects', fa: 'پروژه‌ها' },
    finance: { en: 'Finance', fa: 'امور مالی' },
    focus: { en: 'Focus', fa: 'تمرکز' },
    health: { en: 'Health & Medicine', fa: 'سلامت و دارو' },
    habits: { en: 'Habits', fa: 'عادت‌ها' },
    reviews: { en: 'Reviews', fa: 'مرورها' },
    seasons: { en: 'Seasons', fa: 'فصل‌ها' },
    wontdo: { en: "Won't do", fa: 'آرشیو' },
    deadlines: { en: 'Deadlines', fa: 'ددلاین‌ها' },
    inbox: { en: 'Inbox', fa: 'صندوق ورودی' },
    lists: { en: 'Lists', fa: 'لیست‌ها' },
    templates: { en: 'Templates', fa: 'قالب‌ها' },
  };

  const normalizedDashboardModules = (() => {
    const existing = store.preferences.dashboardModules?.length
      ? store.preferences.dashboardModules
      : DEFAULT_DASHBOARD_MODULES;
    const map = new Map(
      existing
        .filter((m) => m.id !== 'schedule_health')
        .map((m) => [m.id, m])
    );
    DEFAULT_DASHBOARD_MODULES.forEach((def, idx) => {
      if (!map.has(def.id)) {
        map.set(def.id, { ...def, order: existing.length + idx });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  })();

  const moveDashboardModule = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= normalizedDashboardModules.length) return;
    const swapped = [...normalizedDashboardModules];
    const tmp = swapped[idx];
    swapped[idx] = swapped[targetIdx];
    swapped[targetIdx] = tmp;
    updatePreferences({
      dashboardModules: swapped.map((m, i) => ({ ...m, order: i })),
    });
  };

  const MODULE_NAMES: Record<string, { en: string; fa: string }> = {
    overview: { en: 'Progress & Capacity Overview', fa: 'نمای کلی پیشرفت و ظرفیت' },
    priorities: { en: 'Top 3 Priorities', fa: '۳ اولویت اصلی' },
    deadlines: { en: 'Upcoming Deadlines', fa: 'ددلاین‌های پیش‌رو' },
    hourly_preview: { en: 'Hourly Schedule Preview', fa: 'پیش‌نمایش برنامه ساعتی' },
    tasks: { en: 'Today Tasks & Rollover', fa: 'کارهای امروز و مرور معوق‌ها' },
    habits: { en: "Today's Habits", fa: 'عادت‌های امروز' },
    classes: { en: "Today's Classes", fa: 'کلاس‌های امروز' },
    health_meds: { en: 'Health & Medicine', fa: 'سلامت و دارو' },
  };

  return (
    <div className="space-y-5">
      {/* Top Bar when inside a sub-section */}
      {settingsSection !== 'launcher' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSettingsSection('launcher')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[40px]"
          >
            {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{t.backToSettings}</span>
          </button>

          <div className="text-xs font-medium text-[var(--dl-ink-muted)] truncate">
            {groupedSections.flatMap((g) => g.items).find((it) => it.id === settingsSection)?.title}
          </div>
        </div>
      )}

      {/* LAUNCHER HOME */}
      {settingsSection === 'launcher' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-[var(--dl-ink)]">{t.settingsLauncherTitle}</h1>
              <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.settingsLauncherDesc}</p>
            </div>
            <PWAInstallButton />
          </div>

          {groupedSections.map((group) => (
            <section key={group.groupTitle} className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--dl-ink-subtle)] px-1">
                {group.groupTitle}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`settings-card-${item.id}`}
                    onClick={() => setSettingsSection(item.id)}
                    className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 text-start flex items-start gap-3.5 hover:border-[var(--dl-primary)] transition-colors min-h-[84px]"
                  >
                    <div className="rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] p-2.5 shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[var(--dl-ink)]">{item.title}</div>
                      <div className="text-xs text-[var(--dl-ink-muted)] mt-0.5 line-clamp-2">{item.subtitle}</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* 1. ACCOUNT & AUTH */}
      {settingsSection === 'account' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--dl-ink)] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--dl-primary)]" />
                <span>{t.cloudAccountTitle}</span>
              </h2>
              <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.cloudAccountDesc}</p>
            </div>
            {authUser && (
              <button
                type="button"
                onClick={() => void logoutAccount()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] px-3 py-2 text-xs text-[var(--dl-danger)] hover:bg-[var(--dl-surface-subtle)] min-h-[40px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.signOutBtn}</span>
              </button>
            )}
          </div>

          {googlePendingCreate && (
            <div className="rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] p-4 space-y-3">
              <div className="text-xs font-bold text-[var(--dl-primary-soft-ink)]">
                {isFa ? 'تأیید ساخت حساب کاربری جدید با گوگل' : 'Confirm New Account Creation'}
              </div>
              <p className="text-xs text-[var(--dl-ink)]">
                {isFa
                  ? `حسابی برای ${googlePendingCreate.email} (${googlePendingCreate.displayName}) پیدا نشد. آیا مایل به ایجاد حساب ابری جدید هستید؟`
                  : `No existing Dayline account was found for ${googlePendingCreate.email} (${googlePendingCreate.displayName}). Create a new cloud workspace with this Google account?`}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void confirmGoogleCreateAccount()}
                  className="rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold"
                >
                  {isFa ? 'بله، حساب ساخته شود' : 'Confirm & Create Account'}
                </button>
                <button
                  type="button"
                  onClick={cancelGoogleCreateAccount}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-4 py-2 text-xs text-[var(--dl-ink-muted)]"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
              </div>
            </div>
          )}

          {authUser ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[var(--dl-ink-muted)]">{t.signedInAs}</div>
                  <div className="text-sm font-bold text-[var(--dl-ink)] mt-0.5">
                    {authUser.displayName} ({authUser.email})
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {legacyClaimAvailable && (
                    <button
                      type="button"
                      onClick={() => void claimLegacyWorkspace()}
                      className="rounded-xl border border-[var(--dl-primary)] bg-[var(--dl-surface)] px-3 py-2 text-xs font-medium text-[var(--dl-primary-text)]"
                    >
                      {t.claimLegacyBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await saveCloudBackup();
                      if (res.ok) setAuthMessage(t.cloudBackupDone);
                      else setAuthError(res.error ?? 'Backup error');
                    }}
                    className="rounded-xl bg-[var(--dl-primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
                  >
                    {t.cloudBackupBtn}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Primary: Email OTP */}
              <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-3">
                {!otpSent ? (
                  <form onSubmit={handleSendOtp} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                        {t.emailLabel}
                      </label>
                      <input
                        type="email"
                        required
                        value={otpEmail}
                        onChange={(e) => setOtpEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold hover:bg-[var(--dl-primary-hover)] disabled:opacity-60 min-h-[42px]"
                      >
                        <Mail className="w-4 h-4" />
                        <span>{t.sendCodeBtn}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    {devCodeHint && (
                      <div className="rounded-lg border border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] px-3 py-2 text-xs text-[var(--dl-primary-soft-ink)]">
                        {isFa ? `کد تأیید موقت (محیط توسعه): ${devCodeHint}` : `Local dev verification code: ${devCodeHint}`}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                          {t.otpCodeLabel}
                        </label>
                        <input
                          type="text"
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="123456"
                          className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                          {t.displayNameLabel}
                        </label>
                        <input
                          type="text"
                          value={otpName}
                          onChange={(e) => setOtpName(e.target.value)}
                          placeholder="Optional for existing user"
                          className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="flex-1 rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold min-h-[42px]"
                        >
                          {t.verifyCodeBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => setOtpSent(false)}
                          className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink-muted)] min-h-[42px]"
                        >
                          {isFa ? 'تغییر' : 'Back'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                <div className="pt-3 border-t border-[var(--dl-border-soft)] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleSignIn()}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-4 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)] min-h-[42px]"
                  >
                    <span>G</span>
                    <span>{t.googleSignInBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPasswordFallback((v) => !v)}
                    className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
                  >
                    {t.passwordFallbackToggle}
                  </button>
                </div>
              </div>

              {/* Collapsible Optional Password Fallback */}
              {showPasswordFallback && (
                <form onSubmit={handlePasswordAuth} className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="email"
                      required
                      value={pwEmail}
                      onChange={(e) => setPwEmail(e.target.value)}
                      placeholder={t.emailLabel}
                      className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[40px]"
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={pwPass}
                      onChange={(e) => setPwPass(e.target.value)}
                      placeholder={t.passwordLabel}
                      className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[40px]"
                    />
                    {pwMode === 'register' && (
                      <input
                        type="text"
                        required
                        value={pwName}
                        onChange={(e) => setPwName(e.target.value)}
                        placeholder={t.displayNameLabel}
                        className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[40px]"
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold"
                    >
                      {pwMode === 'login' ? t.signInBtn : t.registerBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPwMode((m) => (m === 'login' ? 'register' : 'login'))}
                      className="text-xs text-[var(--dl-primary-text)] hover:underline"
                    >
                      {pwMode === 'login' ? t.switchToRegister : t.switchToLogin}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {authError && <p className="text-xs font-medium text-[var(--dl-danger)]">{authError}</p>}
          {authMessage && <p className="text-xs font-medium text-[var(--dl-success)]">{authMessage}</p>}
        </div>
      )}

      {/* 2. APPEARANCE & LOCALIZATION */}
      {settingsSection === 'appearance' && (
        <div
          data-testid="settings-card-appearance"
          className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-5"
        >
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.settingsTitle}</h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.settingsDesc}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.themeModeLabel}</label>
              <select
                value={store.preferences.themeMode}
                onChange={(e) => updatePreferences({ themeMode: e.target.value as 'system' | 'light' | 'dark' })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="system">{t.themeSystem}</option>
                <option value="light">{t.themeLight}</option>
                <option value="dark">{t.themeDark}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.languageLabel}</label>
              <select
                data-testid="pref-language-select"
                value={store.preferences.language}
                onChange={(e) => {
                  const nextLang = e.target.value as 'en' | 'fa';
                  updatePreferences({
                    language: nextLang,
                    digitStyle: nextLang === 'fa' ? 'persian' : 'latin',
                  });
                }}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="en">{t.languageEn}</option>
                <option value="fa">{t.languageFa}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.primaryCalLabel}</label>
              <select
                value={store.preferences.primaryCalendar}
                onChange={(e) => updatePreferences({ primaryCalendar: e.target.value as 'gregorian' | 'solar_hijri' })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="gregorian">{t.calGregorian}</option>
                <option value="solar_hijri">{t.calSolarHijri}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.digitStyleLabel}</label>
              <select
                value={store.preferences.digitStyle}
                onChange={(e) => updatePreferences({ digitStyle: e.target.value as 'latin' | 'persian' })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="latin">{t.digitsLatin}</option>
                <option value="persian">{t.digitsPersian}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.firstDayLabel}</label>
              <select
                value={store.preferences.firstDayOfWeek}
                onChange={(e) => updatePreferences({ firstDayOfWeek: e.target.value as 'monday' | 'saturday' })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="monday">{t.weekMonday}</option>
                <option value="saturday">{t.weekSaturday}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.workspaceNameLabel}</label>
              <input
                type="text"
                value={store.preferences.displayName}
                onChange={(e) => updatePreferences({ displayName: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
              />
            </div>
          </div>

          {/* Navy / Custom Accent Color Swatches */}
          <div className="space-y-2 pt-2 border-t border-[var(--dl-border-soft)]">
            <label className="block text-xs font-medium text-[var(--dl-ink-muted)]">{t.accentColorLabel}</label>
            <div className="flex flex-wrap items-center gap-2.5">
              {NAVY_PRESETS.map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  onClick={() => updatePreferences({ accentColor: preset.hex })}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    store.preferences.accentColor.toLowerCase() === preset.hex.toLowerCase()
                      ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: preset.hex }} />
                  <span>{preset.label}</span>
                </button>
              ))}
              <label className="inline-flex items-center gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--dl-ink-muted)]">
                <span>{t.customColorLabel}</span>
                <input
                  type="color"
                  value={store.preferences.accentColor}
                  onChange={(e) => updatePreferences({ accentColor: e.target.value })}
                  className="h-6 w-7 cursor-pointer bg-transparent border-0"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={store.preferences.showDualDates}
                onChange={(e) => updatePreferences({ showDualDates: e.target.checked })}
                className="h-4 w-4 accent-[var(--dl-primary)]"
              />
              <span>{t.showDualDatesLabel}</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
              <input
                type="checkbox"
                data-testid="pref-reduce-motion"
                checked={store.preferences.reduceDecorativeMotion ?? false}
                onChange={(e) => updatePreferences({ reduceDecorativeMotion: e.target.checked })}
                className="h-4 w-4 accent-[var(--dl-primary)]"
              />
              <span>{isFa ? 'کاهش انیمیشن‌های تزئینی' : 'Reduce decorative motion'}</span>
            </label>
          </div>

          {/* Density Mode & Mobile Swipe Gestures */}
          <div className="pt-4 border-t border-[var(--dl-border-soft)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'تراکم نمایش (Density)' : 'UI Density'}
              </label>
              <select
                data-testid="pref-density-select"
                value={store.preferences.densityMode ?? 'compact'}
                onChange={(e) => updatePreferences({ densityMode: e.target.value as DensityMode })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="compact">{isFa ? 'فشرده (پیش‌فرض)' : 'Compact (Default)'}</option>
                <option value="comfortable">{isFa ? 'راحت / بازتر' : 'Comfortable'}</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--dl-ink)] cursor-pointer min-h-[42px]">
              <input
                type="checkbox"
                checked={store.preferences.swipeActionsEnabled ?? true}
                onChange={(e) => updatePreferences({ swipeActionsEnabled: e.target.checked })}
                className="h-4 w-4 accent-[var(--dl-primary)]"
              />
              <span>{isFa ? 'فعال‌سازی کشیدن (Swipe) در موبایل' : 'Enable mobile swipe gestures'}</span>
            </label>

            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'عملکرد کشیدن به راست' : 'Swipe right action'}
              </label>
              <select
                value={store.preferences.swipeRightAction ?? 'complete'}
                disabled={store.preferences.swipeActionsEnabled === false}
                onChange={(e) => updatePreferences({ swipeRightAction: e.target.value as SwipeAction })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[42px] disabled:opacity-50"
              >
                <option value="complete">{isFa ? 'تکمیل کار' : 'Complete'}</option>
                <option value="tomorrow">{isFa ? 'انتقال به فردا' : 'Move to Tomorrow'}</option>
                <option value="archive">{isFa ? 'بایگانی' : 'Archive'}</option>
                <option value="none">{isFa ? 'غیرفعال' : 'None'}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'عملکرد کشیدن به چپ' : 'Swipe left action'}
              </label>
              <select
                value={store.preferences.swipeLeftAction ?? 'actions'}
                disabled={store.preferences.swipeActionsEnabled === false}
                onChange={(e) => updatePreferences({ swipeLeftAction: e.target.value as SwipeAction })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs min-h-[42px] disabled:opacity-50"
              >
                <option value="actions">{isFa ? 'نمایش دکمه‌های ویرایش، حذف و بیشتر (پیش‌فرض)' : 'Reveal Edit, Delete & More (Default)'}</option>
                <option value="tomorrow">{isFa ? 'نمایش دکمه‌ها (+ انتقال به فردا)' : 'Reveal Actions (+ Move to Tomorrow)'}</option>
                <option value="complete">{isFa ? 'تکمیل سریع' : 'Quick Complete'}</option>
                <option value="archive">{isFa ? 'بایگانی سریع' : 'Quick Archive'}</option>
                <option value="none">{isFa ? 'غیرفعال' : 'None'}</option>
              </select>
            </div>
          </div>

          {/* Personalize Dayline & PIN App Lock */}
          <div className="pt-4 border-t border-[var(--dl-border-soft)] grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--dl-ink)]">
                  {isFa ? 'شخصی‌سازی و راهنمای شروع' : 'Personalize Dayline'}
                </div>
                <p className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5">
                  {isFa
                    ? 'ویزارد اختیاری برای تنظیم ساعت کار، تم و تمرکز اولیه.'
                    : 'Re-open the optional setup wizard for focus goals, hours & theme.'}
                </p>
              </div>
              <button
                type="button"
                data-testid="launch-onboarding-btn"
                onClick={() => setOnboardingOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isFa ? 'شروع راهنما' : 'Launch Wizard'}</span>
              </button>
            </div>

            <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-[var(--dl-ink)] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[var(--dl-primary)]" />
                  <span>{isFa ? 'قفل برنامه با پین (PIN)' : 'Session App Lock (PIN)'}</span>
                </div>
                <span className="text-[11px] font-medium text-[var(--dl-ink-muted)]">
                  {store.preferences.appLockEnabled
                    ? isFa
                      ? 'فعال'
                      : 'Enabled'
                    : isFa
                      ? 'غیرفعال'
                      : 'Off'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--dl-ink-muted)] leading-relaxed">
                {isFa
                  ? 'قفل پین در مرورگر، دسترسی محلی این نشست را محافظت می‌کند (برای Face ID بومی به اپلیکیشن سیستم‌عامل نیاز است).'
                  : 'Browser PIN locks your local web session in this browser. Native OS biometrics (Face ID / Touch ID) are not directly available in a standard web PWA.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={12}
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value)}
                  placeholder={isFa ? 'حداقل ۴ رقم پین' : '4+ digit PIN'}
                  className="flex-1 min-w-[140px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs text-[var(--dl-ink)] tabular-nums min-h-[38px]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (pinDraft.trim().length < 4) {
                      setPinStatus(isFa ? 'پین باید حداقل ۴ رقم باشد.' : 'PIN must be at least 4 digits.');
                      return;
                    }
                    await setAppLockPin(pinDraft.trim());
                    setPinDraft('');
                    setPinStatus(isFa ? 'پین قفل برنامه ذخیره شد.' : 'App lock PIN saved.');
                  }}
                  className="rounded-xl bg-[var(--dl-primary)] px-3.5 py-1.5 text-xs font-semibold text-white min-h-[38px]"
                >
                  {store.preferences.appLockEnabled ? (isFa ? 'تغییر پین' : 'Update PIN') : isFa ? 'فعال‌سازی قفل' : 'Enable PIN'}
                </button>
                {store.preferences.appLockEnabled && (
                  <button
                    type="button"
                    onClick={async () => {
                      await setAppLockPin(null);
                      setPinStatus(isFa ? 'قفل پین غیرفعال شد.' : 'App lock disabled.');
                    }}
                    className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-medium text-[var(--dl-danger)] min-h-[38px]"
                  >
                    {isFa ? 'حذف قفل' : 'Disable'}
                  </button>
                )}
              </div>
              {pinStatus && <p className="text-[11px] font-medium text-[var(--dl-primary-text)]">{pinStatus}</p>}
            </div>
          </div>
        </div>
      )}

      {/* 3. DASHBOARD LAYOUT */}
      {settingsSection === 'dashboard' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--dl-ink)]">
                {isFa ? 'شخصی‌سازی ماژول‌های صفحه امروز' : 'Customize Today Dashboard Modules'}
              </h2>
              <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
                {isFa ? 'ترتیب نمایش و مخفی یا فعال‌بودن هر بخش را تعیین کنید.' : 'Reorder sections or hide modules you rarely use.'}
              </p>
            </div>
            <button
              type="button"
              onClick={resetDashboardModulesDefault}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isFa ? 'بازنشانی پیش‌فرض' : 'Restore Default'}</span>
            </button>
          </div>
          <div className="space-y-2">
            {normalizedDashboardModules.map((mod, idx, arr) => {
              const labelObj = MODULE_NAMES[mod.id];
              return (
                <div
                  key={mod.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5"
                >
                  <span className="text-xs font-semibold text-[var(--dl-ink)]">
                    {labelObj ? (isFa ? labelObj.fa : labelObj.en) : mod.id}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveDashboardModule(idx, -1)}
                      aria-label="Move module up"
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 text-[var(--dl-ink-muted)] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === arr.length - 1}
                      onClick={() => moveDashboardModule(idx, 1)}
                      aria-label="Move module down"
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 text-[var(--dl-ink-muted)] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updatePreferences({
                          dashboardModules: normalizedDashboardModules.map((m) =>
                            m.id === mod.id ? { ...m, visible: !m.visible } : m
                          ),
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        mod.visible
                          ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                          : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {mod.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{mod.visible ? (isFa ? 'فعال' : 'Visible') : isFa ? 'مخفی' : 'Hidden'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. SCHEDULING & FOCUS DEFAULTS */}
      {settingsSection === 'scheduling' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <h2 className="text-base font-bold text-[var(--dl-ink)]">
            {isFa ? 'تنظیمات ساعات کاری، ظرفیت و پومودورو' : 'Work Hours, Capacity & Focus Defaults'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.workStartLabel}</label>
              <input
                type="number"
                min={0}
                max={22}
                value={store.preferences.workStartHour}
                onChange={(e) => updatePreferences({ workStartHour: Math.min(22, Math.max(0, Number(e.target.value) || 6)) })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.workEndLabel}</label>
              <input
                type="number"
                min={1}
                max={24}
                value={store.preferences.workEndHour}
                onChange={(e) => updatePreferences({ workEndHour: Math.min(24, Math.max(1, Number(e.target.value) || 23)) })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.dailyCapLabel}</label>
              <input
                type="number"
                min={60}
                max={960}
                step={30}
                value={store.preferences.dailyCapacityMinutes}
                onChange={(e) => updatePreferences({ dailyCapacityMinutes: Number(e.target.value) || 360 })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'حداکثر تسک روزانه' : 'Daily task capacity'}
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={store.preferences.dailyCapacityTasks}
                onChange={(e) => updatePreferences({ dailyCapacityTasks: Number(e.target.value) || 7 })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'استراحت بین بلوک‌ها (دقیقه)' : 'Buffer between tasks (min)'}
              </label>
              <input
                type="number"
                min={0}
                max={60}
                step={5}
                value={store.preferences.breakMinutesBetweenTasks}
                onChange={(e) => updatePreferences({ breakMinutesBetweenTasks: Number(e.target.value) || 0 })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'بازه ددلاین پیش‌رو (روز)' : 'Deadline lookahead (days)'}
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={store.preferences.deadlineHorizonDays}
                onChange={(e) => updatePreferences({ deadlineHorizonDays: Number(e.target.value) || 7 })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'تعطیلات تقویم' : 'Regional holiday markers'}
              </label>
              <select
                value={store.preferences.holidayRegion}
                onChange={(e) => updatePreferences({ holidayRegion: e.target.value as 'none' | 'iran' | 'us' | 'global' })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="global">{isFa ? 'ایران + بین‌المللی' : 'Global (Nowruz + International)'}</option>
                <option value="iran">{isFa ? 'مناسبت‌های ایران' : 'Iran (Solar Hijri)'}</option>
                <option value="us">{isFa ? 'آمریکا / بین‌المللی' : 'US / International'}</option>
                <option value="none">{isFa ? 'غیرفعال' : 'Off'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'مدت پیش‌فرض تمرکز (دقیقه)' : 'Default Focus work (min)'}
              </label>
              <input
                type="number"
                min={5}
                max={180}
                value={store.preferences.defaultFocusWorkMinutes}
                onChange={(e) => updatePreferences({ defaultFocusWorkMinutes: Number(e.target.value) || 25 })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS & REMINDERS */}
      {settingsSection === 'notifications' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)]">
              {isFa ? 'تنظیمات اعلان‌ها و یادآورها' : 'Notifications & Reminders'}
            </h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
              {isFa
                ? 'تنظیم بازه هشدار ددلاین‌ها، یادآور مرور و همگام‌سازی خودکار تقویم.'
                : 'Configure deadline lookahead alerts, structured review prompts, and background calendar sync.'}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'بازه ددلاین پیش‌رو (روز)' : 'Deadline alert lookahead (days)'}
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={store.preferences.deadlineHorizonDays}
                onChange={(e) => updatePreferences({ deadlineHorizonDays: Math.min(30, Math.max(1, Number(e.target.value) || 7)) })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div className="space-y-2.5 pt-2">
              <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={store.preferences.reviewPromptEnabled}
                  onChange={(e) => updatePreferences({ reviewPromptEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[var(--dl-primary)]"
                />
                <span>{isFa ? 'نمایش یادآور مرور روزانه/هفتگی' : 'Enable structured review reminders'}</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={store.preferences.googleCalendarAutoSync}
                  onChange={(e) => updatePreferences({ googleCalendarAutoSync: e.target.checked })}
                  className="h-4 w-4 accent-[var(--dl-primary)]"
                />
                <span>{isFa ? 'همگام‌سازی خودکار با تقویم گوگل در هنگام اتصال' : 'Auto-sync connected Google Calendar'}</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* PLANNER HUB LAYOUT */}
      {settingsSection === 'planner_layout' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--dl-ink)]">
                {isFa ? 'شخصی‌سازی ماژول‌های مرکز برنامه‌ریزی' : 'Customize Planner Hub Layout'}
              </h2>
              <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
                {isFa
                  ? 'بخش‌های مرکز برنامه‌ریزی را مرتب یا مخفی کنید؛ مخفی‌کردن هیچ داده‌ای را حذف نمی‌کند.'
                  : 'Reorder or hide Planner Hub modules. Hiding a module never deletes its records.'}
              </p>
            </div>
            <button
              type="button"
              onClick={resetPlannerModulesDefault}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isFa ? 'بازنشانی پیش‌فرض' : 'Restore Default'}</span>
            </button>
          </div>
          <div className="space-y-2">
            {normalizedPlannerModules.map((mod, idx, arr) => {
              const labelObj = PLANNER_MODULE_NAMES[mod.id];
              return (
                <div
                  key={mod.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5"
                >
                  <span className="text-xs font-semibold text-[var(--dl-ink)]">
                    {labelObj ? (isFa ? labelObj.fa : labelObj.en) : mod.id}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePlannerModulePref(idx, -1)}
                      aria-label="Move module up"
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 text-[var(--dl-ink-muted)] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === arr.length - 1}
                      onClick={() => movePlannerModulePref(idx, 1)}
                      aria-label="Move module down"
                      className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] p-1.5 text-[var(--dl-ink-muted)] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updatePlannerModules(
                          normalizedPlannerModules.map((m, i) =>
                            m.id === mod.id ? { ...m, visible: !m.visible, order: i } : { ...m, order: i }
                          )
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        mod.visible
                          ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                          : 'border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {mod.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{mod.visible ? (isFa ? 'فعال' : 'Visible') : isFa ? 'مخفی' : 'Hidden'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FOCUS PREFERENCES */}
      {settingsSection === 'focus_prefs' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <h2 className="text-base font-bold text-[var(--dl-ink)]">
            {isFa ? 'تنظیمات پیش‌فرض تایمر تمرکز' : 'Focus Timer Preferences'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'مدت پیش‌فرض کار (دقیقه)' : 'Default Focus work (min)'}
              </label>
              <input
                type="number"
                min={5}
                max={180}
                value={store.preferences.defaultFocusWorkMinutes}
                onChange={(e) => updatePreferences({ defaultFocusWorkMinutes: Math.min(180, Math.max(5, Number(e.target.value) || 25)) })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'مدت استراحت پیش‌فرض (دقیقه)' : 'Default Break (min)'}
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={store.preferences.defaultFocusBreakMinutes}
                onChange={(e) => updatePreferences({ defaultFocusBreakMinutes: Math.min(60, Math.max(1, Number(e.target.value) || 5)) })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'استراحت بین بلوک‌ها (دقیقه)' : 'Buffer between blocks (min)'}
              </label>
              <input
                type="number"
                min={0}
                max={60}
                step={5}
                value={store.preferences.breakMinutesBetweenTasks}
                onChange={(e) => updatePreferences({ breakMinutesBetweenTasks: Math.min(60, Math.max(0, Number(e.target.value) || 0)) })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => openPlannerSection('focus')}
            className="rounded-xl bg-[var(--dl-primary-soft)] px-4 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
          >
            {isFa ? 'باز کردن تایمر تمرکز' : 'Open Focus Timer'}
          </button>
        </div>
      )}

      {/* REVIEW PREFERENCES */}
      {settingsSection === 'review_prefs' && (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
          <h2 className="text-base font-bold text-[var(--dl-ink)]">
            {isFa ? 'تنظیمات مرورهای ساختاریافته' : 'Review Preferences'}
          </h2>
          <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--dl-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={store.preferences.reviewPromptEnabled}
              onChange={(e) => updatePreferences({ reviewPromptEnabled: e.target.checked })}
              className="h-4 w-4 accent-[var(--dl-primary)]"
            />
            <span>{isFa ? 'نمایش پیشنهادهای مرور روزانه، هفتگی و ماهانه' : 'Enable daily, weekly & monthly review prompts'}</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openPlannerSection('reviews')}
              className="rounded-xl bg-[var(--dl-primary)] px-4 py-2 text-xs font-semibold text-white"
            >
              {isFa ? 'باز کردن بخش مرورها' : 'Open Reviews'}
            </button>
            <button
              type="button"
              onClick={openInsights}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--dl-ink)]"
            >
              {isFa ? 'باز کردن تحلیل‌ها' : 'Open Analytics'}
            </button>
          </div>
        </div>
      )}

      {/* 5–9: PERSONAL MODULES & ANALYTICS */}
      {settingsSection === 'tags' && <TagsManagerView />}
      {settingsSection === 'classes' && <ClassesModuleView />}
      {(settingsSection === 'health' || settingsSection === 'medicine') && <HealthModuleView embeddedFromSettings />}
      {settingsSection === 'lists' && <ListsModuleView />}
      {settingsSection === 'analytics' && <AnalyticsView embedded />}

      {/* 10. CLOUD SYNC & CONFLICTS */}
      {settingsSection === 'sync' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.syncTitle}</h2>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5 tabular-nums">
                  {t.serverSeq}: {formatDigits(store.seq, digits)} · {t.lastSync}:{' '}
                  {store.lastSyncedAt
                    ? formatDateLabel(store.lastSyncedAt.slice(0, 10), calSys, digits, true, lang)
                    : isFa
                      ? 'هنوز همگام‌سازی نشده'
                      : 'Not yet synced'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void syncNow(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold hover:bg-[var(--dl-primary-hover)] min-h-[40px]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t.syncNowBtn}</span>
              </button>
            </div>

            {store.outbox.length === 0 ? (
              <p className="text-xs text-[var(--dl-success)] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.outboxEmpty}</span>
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-[var(--dl-border-soft)]">
                {store.outbox.slice(-15).reverse().map((mut) => (
                  <div key={mut.clientMutationId} className="flex items-center justify-between py-2 text-xs">
                    <span className="font-medium text-[var(--dl-ink)]">
                      {mut.entity} ({mut.op})
                    </span>
                    <span className="text-[var(--dl-ink-muted)]">
                      {mut.status === 'synced'
                        ? t.statusSynced
                        : mut.status === 'failed'
                          ? t.statusFailed
                          : mut.status === 'pending'
                            ? t.statusPending
                            : t.statusLocal}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.conflictsTitle}</h3>
            {store.conflicts.length === 0 ? (
              <p className="text-xs text-[var(--dl-ink-muted)]">{t.noConflicts}</p>
            ) : (
              <div className="space-y-3">
                {store.conflicts.map((c) => (
                  <div key={c.id} className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--dl-ink)]">
                        {c.entityTitle} ({c.field})
                      </span>
                      <span className="text-[var(--dl-ink-muted)]">
                        {c.resolvedWith === 'unresolved' ? t.needsReview : `${t.appliedPrefix}: ${c.resolvedWith}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] p-2">
                        <div className="text-[11px] text-[var(--dl-ink-muted)]">{t.localValue}</div>
                        <div className="font-medium text-[var(--dl-ink)] mt-0.5">{c.localValue}</div>
                      </div>
                      <div className="rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface)] p-2">
                        <div className="text-[11px] text-[var(--dl-ink-muted)]">{t.remoteValue}</div>
                        <div className="font-medium text-[var(--dl-ink)] mt-0.5">{c.remoteValue}</div>
                      </div>
                    </div>
                    {c.resolvedWith === 'unresolved' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => resolveConflict(c.id, 'local')}
                          className="rounded-lg bg-[var(--dl-primary)] text-white px-3 py-1.5 text-xs font-medium"
                        >
                          {t.keepLocal}
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveConflict(c.id, 'remote')}
                          className="rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)] px-3 py-1.5 text-xs font-medium"
                        >
                          {t.keepRemote}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--dl-ink)]">{t.devicesTitle}</h3>
            <div className="space-y-2">
              {store.devices.map((dev) => (
                <div key={dev.id} className="flex items-center justify-between rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[var(--dl-primary)]" />
                    <span className="font-semibold text-[var(--dl-ink)]">{dev.name}</span>
                  </div>
                  {dev.id !== store.deviceId && (
                    <button
                      type="button"
                      onClick={() => removeDevice(dev.id)}
                      aria-label={t.removeDeviceAria(dev.name)}
                      className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 11. INTEGRATIONS, CHECKSUM BACKUP & DAYLINE V30 MIGRATION */}
      {settingsSection === 'integrations' && (
        <div className="space-y-5">
          {/* Calendar & Google Sync shortcut */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[var(--dl-primary)]" />
                <span>{isFa ? 'همگام‌سازی تقویم گوگل و فایل ICS' : 'Google Calendar & ICS Import / Export'}</span>
              </h2>
              <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
                {isFa
                  ? 'خروجی و ورود رویدادهای .ics و اتصال دوطرفه تقویم گوگل مستقیماً در صفحه تقویم قرار دارد.'
                  : 'Access .ics import/export and interactive two-way Google Calendar sync directly inside the Calendar view.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold hover:bg-[var(--dl-primary-hover)]"
            >
              {isFa ? 'باز کردن تقویم' : 'Open Calendar'}
            </button>
          </div>

          {/* Apple Health & Assistant Data Access note */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
                  <HeartPulse className="w-4 h-4 text-[var(--dl-health)]" />
                  <span>{isFa ? 'ورود داده سلامت (CSV / JSON)' : 'Health Data Import (Apple HealthKit Export)'}</span>
                </h3>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5 leading-relaxed">
                  {isFa
                    ? 'در وب/PWA دسترسی مستقیم به Apple HealthKit وجود ندارد؛ می‌توانید فایل CSV/JSON خروجی سلامت را به‌صورت دستی وارد کنید.'
                    : 'Direct Apple HealthKit SDK sync is unavailable in web/PWA browsers. Import exported health CSV/JSON files manually in Health.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsSection('health')}
                className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-ink)] hover:border-[var(--dl-primary)]"
              >
                {isFa ? 'بخش سلامت' : 'Open Health Import'}
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--dl-ink)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--dl-primary)]" />
                  <span>{isFa ? 'حریم خصوصی و حافظه دستیار هوشمند' : 'Assistant Privacy & Memory'}</span>
                </h3>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5 leading-relaxed">
                  {isFa
                    ? 'دسترسی دستیار به سلامت و امور مالی به‌طور پیش‌فرض خاموش است و در هر زمان قابل کنترل است.'
                    : 'Granular data permissions (Health & Finance OFF by default) and editable assistant memory live in Assistant.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('assistant')}
                className="rounded-xl bg-[var(--dl-primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-primary-soft-ink)]"
              >
                {isFa ? 'باز کردن دستیار' : 'Open Assistant'}
              </button>
            </div>
          </div>

          {/* Checksum-verified Backup & Restore */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.backupTitle}</h2>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.backupDesc}</p>
              </div>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold"
              >
                <Download className="w-4 h-4" />
                <span>{t.downloadBackupBtn}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={backupFileRef}
                type="file"
                accept="application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  file.text().then((txt) => setBackupPaste(txt));
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => backupFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)]"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.uploadBackupLabel}</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">{t.pasteJsonLabel}</label>
              <textarea
                rows={3}
                dir="ltr"
                value={backupPaste}
                onChange={(e) => setBackupPaste(e.target.value)}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs font-mono"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                const res = importBackupJson(backupPaste);
                setBackupStatus({ ok: res.ok, text: res.ok ? res.summary ?? 'Restored' : res.error ?? 'Error' });
              }}
              className="rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] px-4 py-2 text-xs font-semibold"
            >
              {t.validateRestoreBtn}
            </button>

            {backupStatus && (
              <p className={`text-xs font-medium ${backupStatus.ok ? 'text-[var(--dl-success)]' : 'text-[var(--dl-danger)]'}`}>
                {backupStatus.text}
              </p>
            )}
          </div>

          {/* Dayline v30 Migration */}
          <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--dl-ink)]">{t.v30Title}</h2>
                <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">{t.v30Desc}</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={v30FileRef}
                  type="file"
                  accept="application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    file.text().then((txt) => setV30Json(txt));
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => v30FileRef.current?.click()}
                  className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--dl-ink)]"
                >
                  {t.v30UploadLabel}
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              dir="ltr"
              value={v30Json}
              onChange={(e) => setV30Json(e.target.value)}
              placeholder='{"version": 30, "tasks": [...]}'
              className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)] px-3 py-2 text-xs font-mono"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setV30Preview(previewV30Migration(v30Json))}
                className="rounded-xl bg-[var(--dl-primary)] text-white px-4 py-2 text-xs font-semibold"
              >
                {t.previewMigrationBtn}
              </button>
              {appliedMigrationId && (
                <button
                  type="button"
                  onClick={() => {
                    rollbackMigration(appliedMigrationId);
                    setAppliedMigrationId(null);
                    setV30Preview(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-danger)] px-3 py-2 text-xs font-medium text-[var(--dl-danger)]"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{t.rollbackBtn}</span>
                </button>
              )}
            </div>

            {v30Preview && (
              <div className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-4 text-xs space-y-2">
                {!v30Preview.ok ? (
                  <p className="text-[var(--dl-danger)]">{v30Preview.error ?? t.previewErrorDefault}</p>
                ) : (
                  <>
                    <div className="font-bold text-[var(--dl-ink)]">{t.validationTitle}</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 tabular-nums text-[var(--dl-ink-muted)]">
                      <div>
                        {t.cntTasks}: {formatDigits(v30Preview.counts?.tasks ?? 0, digits)}
                      </div>
                      <div>
                        {t.cntSubtasks}: {formatDigits(v30Preview.counts?.subtasks ?? 0, digits)}
                      </div>
                      <div>
                        {t.cntProjects}: {formatDigits(v30Preview.counts?.projects ?? 0, digits)}
                      </div>
                      <div>
                        {t.cntHabits}: {formatDigits(v30Preview.counts?.habits ?? 0, digits)}
                      </div>
                      <div>
                        {t.cntMoney}: {formatDigits(v30Preview.counts?.money ?? 0, digits)}
                      </div>
                      <div>
                        {t.cntDuplicates}: {formatDigits(v30Preview.counts?.duplicates ?? 0, digits)}
                      </div>
                    </div>
                    {v30Preview.parsed && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = applyV30Migration(v30Preview.parsed!);
                          setAppliedMigrationId(res.migrationId);
                        }}
                        className="mt-2 rounded-xl bg-[var(--dl-success)] text-white px-4 py-2 text-xs font-semibold"
                      >
                        {t.confirmApplyBtn}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
