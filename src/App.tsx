import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bot,
  Calendar,
  CheckCircle2,
  CloudOff,
  Compass,
  Layers,
  ListPlus,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { DaylineProvider, useDayline, type NavTab } from './state/DaylineContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { formatDigits, todayIso } from './core/calendar';
import { buildDaylineThemeTokens } from './core/planner';
import { buildNotificationCenterItems } from './core/assistantEngine';
import { getTranslations } from './i18n/translations';
import type { AppLanguage } from './schema/dayline';
import { QUICK_ADD_TYPE_META } from './components/quickadd/QuickAddSheet';
import { DaylineMark } from './components/shared/BrandVisuals';
import { TodayView } from './components/views/TodayView';
import { TimelineView } from './components/views/TimelineView';
import { CalendarView } from './components/views/CalendarView';
import { PlanView } from './components/views/PlanView';
import { AssistantView } from './components/views/AssistantView';
import { MoreView } from './components/views/MoreView';
import { SettingsView } from './components/views/SettingsView';
import {
  GlobalSearchModal,
  QuickAddModal,
  TaskDetailDrawer,
} from './components/modals/GlobalModals';
import { OnboardingModal } from './components/modals/OnboardingModal';
import { OfflineAndUpdateBanner, PWAInstallButton } from './components/pwa/PWABanners';

async function hashPinHex(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(pin);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return pin;
}

const DaylineShell: React.FC = () => {
  const {
    store,
    loading,
    quarantinedRecovery,
    resetCorruptWorkspace,
    activeTab,
    setActiveTab,
    openDetail,
    detailTarget,
    openSettingsSection,
    quickAddOpen,
    openQuickAddContextual,
    openQuickAddWithDefaults,
    searchOpen,
    setSearchOpen,
    aiModalOpen,
    onboardingOpen,
    notificationsOpen,
    setNotificationsOpen,
    markNotificationsRead,
    toast,
    dismissToast,
    undoLast,
  } = useDayline();

  const isOnline = useOnlineStatus();
  const lang: AppLanguage = store?.preferences.language ?? 'en';
  const isFa = lang === 'fa';
  const t = getTranslations(lang);

  const themeMode = store?.preferences.themeMode ?? 'system';
  const lightPrimary = store?.preferences.primaryColor ?? '#80B5EF';
  const lightAccent = store?.preferences.lightAccentColor ?? store?.preferences.accentColor ?? '#193B60';
  const darkPrimary = store?.preferences.darkPrimaryColor ?? '#80B5EF';
  const darkAccent = store?.preferences.darkAccentColor ?? '#FFFFFF';
  const interfaceAnimations = store?.preferences.interfaceAnimations ?? true;

  const [textInputFocused, setTextInputFocused] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const notifPopRef = useRef<HTMLDivElement | null>(null);
  const fabMenuRef = useRef<HTMLDivElement | null>(null);
  const fabHoldTimerRef = useRef<number | null>(null);
  const fabLongPressedRef = useRef(false);
  const fabPointerStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    document.title = t.docTitle;
  }, [lang, t.docTitle]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const applyThemeAndAccent = () => {
      const isDark = themeMode === 'dark' || (themeMode === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';

      const tokens = buildDaylineThemeTokens(
        {
          lightPrimary,
          lightAccent,
          darkPrimary,
          darkAccent,
        },
        isDark
      );
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--dl-bg', tokens.bg);
      rootStyle.setProperty('--dl-surface', tokens.surface);
      rootStyle.setProperty('--dl-surface-elevated', tokens.surfaceElevated);
      rootStyle.setProperty('--dl-surface-muted', tokens.surfaceMuted);
      rootStyle.setProperty('--dl-surface-subtle', tokens.surfaceSubtle);
      rootStyle.setProperty('--dl-border', tokens.border);
      rootStyle.setProperty('--dl-border-soft', tokens.borderSoft);
      rootStyle.setProperty('--dl-border-input', tokens.borderInput);
      rootStyle.setProperty('--dl-ink', tokens.ink);
      rootStyle.setProperty('--dl-ink-muted', tokens.inkMuted);
      rootStyle.setProperty('--dl-ink-subtle', tokens.inkSubtle);
      rootStyle.setProperty('--dl-brand', tokens.brandPrimary);
      rootStyle.setProperty('--dl-brand-tint', tokens.brandPrimaryTint);
      rootStyle.setProperty('--dl-accent', tokens.accent);
      rootStyle.setProperty('--dl-accent-hover', tokens.accentHover);
      rootStyle.setProperty('--dl-accent-ink', tokens.accentInk);
      rootStyle.setProperty('--dl-primary', tokens.primary);
      rootStyle.setProperty('--dl-primary-hover', tokens.primaryHover);
      rootStyle.setProperty('--dl-primary-soft', tokens.primarySoft);
      rootStyle.setProperty('--dl-primary-soft-ink', tokens.primarySoftInk);
      rootStyle.setProperty('--dl-primary-text', tokens.primaryText);
      rootStyle.setProperty('--dl-secondary', tokens.secondary);
      rootStyle.setProperty('--dl-soft-blue', tokens.softBlue);
      rootStyle.setProperty('--dl-upnext-top', tokens.upNextTop);
      rootStyle.setProperty('--dl-upnext-bottom', tokens.upNextBottom);
      rootStyle.setProperty('--dl-upnext-wave', tokens.upNextWave);
    };
    applyThemeAndAccent();
    mq.addEventListener('change', applyThemeAndAccent);
    return () => mq.removeEventListener('change', applyThemeAndAccent);
  }, [themeMode, lightPrimary, lightAccent, darkPrimary, darkAccent]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSearchOpen]);

  useEffect(() => {
    const onFocusIn = (ev: FocusEvent) => {
      const el = ev.target as HTMLElement | null;
      if (!el) return;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) {
        const inputType = (el as HTMLInputElement).type;
        if (inputType !== 'checkbox' && inputType !== 'radio' && inputType !== 'range') {
          setTextInputFocused(true);
        }
      }
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (!active) {
          setTextInputFocused(false);
          return;
        }
        const tag = active.tagName;
        const isField =
          (tag === 'INPUT' &&
            (active as HTMLInputElement).type !== 'checkbox' &&
            (active as HTMLInputElement).type !== 'radio') ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          active.isContentEditable;
        setTextInputFocused(isField);
      }, 60);
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  useEffect(() => {
    if (!notificationsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (notifPopRef.current && !notifPopRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [notificationsOpen, setNotificationsOpen]);

  useEffect(() => {
    if (!fabMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (fabMenuRef.current && !fabMenuRef.current.contains(e.target as Node)) {
        setFabMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFabMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [fabMenuOpen]);

  const notificationItems = useMemo(() => {
    if (!store) return [];
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return buildNotificationCenterItems(store, todayIso(), nowHHMM);
  }, [store]);

  const readIds = useMemo(
    () => new Set(store?.preferences.notificationsReadIds ?? []),
    [store?.preferences.notificationsReadIds]
  );
  const unreadCount = notificationItems.filter((n) => !readIds.has(n.id)).length;

  if (quarantinedRecovery && !store) {
    const opsT = t.ops;
    const handleDownloadQuarantine = () => {
      const blob = new Blob([quarantinedRecovery.rawBackupJson], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dayline-recovery-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--dl-bg)] text-[var(--dl-ink)] p-4">
        <div className="w-full max-w-lg rounded-2xl border border-[#DFB9B3] dark:border-[#63322B] bg-[var(--dl-surface)] p-6 space-y-4 shadow-xl">
          <h1 className="text-lg font-bold text-[var(--dl-danger)]">{opsT.recoveryTitle}</h1>
          <p className="text-sm text-[var(--dl-ink-muted)]">{opsT.recoveryDesc}</p>
          <p className="text-xs font-mono-num rounded-lg bg-[var(--dl-surface-subtle)] p-2.5 text-[var(--dl-ink)]">
            {quarantinedRecovery.error}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleDownloadQuarantine}
              className="rounded-lg bg-[var(--dl-accent)] px-4 py-2 text-xs font-medium text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
            >
              {opsT.recoveryExportBtn}
            </button>
            <button
              type="button"
              onClick={() => void resetCorruptWorkspace()}
              className="rounded-lg border border-[var(--dl-border)] px-4 py-2 text-xs font-medium text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
            >
              {opsT.recoveryResetBtn}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !store) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--dl-bg)] text-[var(--dl-ink)]">
        <div className="text-center space-y-2.5">
          <DaylineMark size={44} className="mx-auto" />
          <p className="text-sm text-[var(--dl-ink-muted)]">{t.loadingText}</p>
        </div>
      </div>
    );
  }

  // Optional App PIN Lock Overlay (never active by default unless user enables PIN)
  if (store.preferences.appLockEnabled && store.preferences.appLockPinHash && !pinUnlocked) {
    const handleUnlock = async (e: React.FormEvent) => {
      e.preventDefault();
      const hashed = await hashPinHex(pinInput.trim());
      if (hashed === store.preferences.appLockPinHash) {
        setPinUnlocked(true);
        setPinInput('');
        setPinError('');
      } else {
        setPinError(isFa ? 'کد پین نادرست است.' : 'Incorrect PIN.');
      }
    };
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--dl-bg)] text-[var(--dl-ink)] p-4">
        <form
          onSubmit={(e) => void handleUnlock(e)}
          className="w-full max-w-sm rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-6 shadow-xl space-y-4 text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-editorial text-lg font-bold text-[var(--dl-ink)]">
              {isFa ? 'قفل برنامه دِی‌لاین' : 'Dayline App Lock'}
            </h1>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-1">
              {isFa ? 'برای دسترسی به فضای کاری پین خود را وارد کنید.' : 'Enter your workspace PIN to continue.'}
            </p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value);
              if (pinError) setPinError('');
            }}
            placeholder="••••"
            className="w-full text-center tracking-[0.4em] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-4 py-3 text-base font-mono-num text-[var(--dl-ink)]"
          />
          {pinError && <p className="text-xs text-[var(--dl-danger)]">{pinError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-[var(--dl-accent)] py-2.5 text-sm font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
          >
            {isFa ? 'باز کردن قفل' : 'Unlock'}
          </button>
        </form>
      </div>
    );
  }

  // Unified 5 primary navigation items (Desktop Sidebar + Mobile Bottom Bar)
  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'today', label: t.nav.today, icon: Sun },
    { id: 'calendar', label: t.nav.calendar, icon: Calendar },
    { id: 'plan', label: t.nav.plan, icon: Compass },
    { id: 'assistant', label: t.nav.assistant, icon: Bot },
    { id: 'more', label: t.nav.more, icon: MoreHorizontal },
  ];

  const isNavActive = (id: NavTab): boolean => {
    if (id === 'more') return activeTab === 'more' || activeTab === 'settings' || activeTab === 'timeline';
    return activeTab === id;
  };

  const digits = store.preferences.digitStyle;
  const pendingOutboxCount = store.outbox.filter((m) => m.status === 'local' || m.status === 'pending').length;
  const failedOutboxCount = store.outbox.filter((m) => m.status === 'failed').length;
  const unresolvedConflicts = store.conflicts.filter((c) => c.resolvedWith === 'unresolved').length;

  const syncLabel = !isOnline
    ? t.shell.offline
    : failedOutboxCount > 0
      ? `${formatDigits(failedOutboxCount, digits)} ${t.shell.syncError}`
      : pendingOutboxCount > 0
        ? `${t.shell.inQueue} (${formatDigits(pendingOutboxCount, digits)})`
        : t.shell.synced;

  const anyModalOpen = quickAddOpen || searchOpen || aiModalOpen || onboardingOpen || notificationsOpen || Boolean(detailTarget);
  const showFab = !anyModalOpen && !textInputFocused;

  const handleOpenNotificationItem = (item: (typeof notificationItems)[number]) => {
    markNotificationsRead([item.id]);
    setNotificationsOpen(false);
    if (item.targetTab === 'settings') {
      openSettingsSection('sync');
      return;
    }
    if (item.targetEntity === 'tasks' && item.targetId) {
      openDetail({ kind: 'task', id: item.targetId });
      return;
    }
    if (item.targetEntity === 'plans' && item.targetId) {
      openDetail({ kind: 'plan', id: item.targetId });
      return;
    }
    if (item.targetEntity === 'projects' && item.targetId) {
      openDetail({ kind: 'project', id: item.targetId });
      return;
    }
    if (item.targetEntity === 'medications' && item.targetId) {
      openDetail({ kind: 'medication', id: item.targetId });
      return;
    }
    setActiveTab(item.targetTab);
  };

  const mobileHeaderTitle =
    activeTab === 'today'
      ? t.nav.today
      : activeTab === 'calendar'
        ? t.nav.calendar
        : activeTab === 'plan'
          ? t.nav.plan
          : activeTab === 'assistant'
            ? t.nav.assistant
            : activeTab === 'timeline'
              ? t.nav.timeline
              : activeTab === 'settings'
                ? t.nav.settings
                : t.nav.more;

  return (
    <div
      data-density={store.preferences.densityMode ?? 'compact'}
      data-reduce-motion={String(Boolean(store.preferences.reduceDecorativeMotion))}
      data-interface-animations={String(Boolean(interfaceAnimations))}
      className="min-h-screen bg-[var(--dl-bg)] text-[var(--dl-ink)] dark:tracking-[0.005em] flex flex-col md:flex-row transition-colors duration-150"
    >
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:justify-between border-e border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sticky top-0 h-screen print:hidden">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <DaylineMark size={32} className="shrink-0" />
              <span className="font-editorial text-lg font-bold tracking-tight text-[var(--dl-ink)] whitespace-nowrap">
                {t.brandName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setNotificationsOpen(!notificationsOpen)}
              aria-label={t.shell.notificationsAria}
              data-testid="desktop-notifications-btn"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 end-1.5 flex h-2 w-2 rounded-full bg-[var(--dl-brand)] ring-2 ring-[var(--dl-surface)]" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => openQuickAddContextual()}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[var(--dl-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] transition-colors min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.shell.quickAdd}</span>
          </button>

          <nav aria-label={t.nav.mainAria} className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[42px] whitespace-nowrap ${
                    active
                      ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] font-semibold'
                      : 'text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-[var(--dl-border-soft)] pt-4 space-y-1">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="w-full flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
            >
              <span className="flex items-center gap-2.5">
                <Search className="w-4 h-4" />
                {t.shell.globalSearch}
              </span>
              <kbd dir="ltr" className="font-mono-num text-[10px] text-[var(--dl-ink-subtle)]">⌘K</kbd>
            </button>
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--dl-border-soft)] pt-4">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => openSettingsSection('sync')}
            className="w-full flex items-center justify-between rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs hover:border-[var(--dl-secondary)] transition-colors"
          >
            <span className="flex items-center gap-2 text-[var(--dl-ink)] font-medium">
              {!isOnline ? (
                <CloudOff className="w-3.5 h-3.5 text-[var(--dl-danger)]" />
              ) : pendingOutboxCount > 0 ? (
                <RefreshCw className="w-3.5 h-3.5 text-[var(--dl-primary-text)] animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--dl-success)]" />
              )}
              {syncLabel}
            </span>
            {unresolvedConflicts > 0 && (
              <span className="text-[11px] font-semibold text-[var(--dl-danger)] tabular-nums">
                {formatDigits(unresolvedConflicts, digits)} {t.shell.conflictWord}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Header: Editorial title (Today.) + Search & Bell */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between bg-[var(--dl-bg)]/95 backdrop-blur-sm px-4 h-12 pt-safe print:hidden">
        <div className="flex items-center gap-1.5 min-w-0">
          {activeTab === 'today' ? (
            <span className="font-editorial text-[26px] leading-none font-bold tracking-tight text-[var(--dl-ink)]">
              {t.nav.today}
              <span style={{ color: 'var(--dl-brand)' }}>.</span>
            </span>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <DaylineMark size={24} className="shrink-0" />
              <span className="font-editorial text-lg font-bold text-[var(--dl-ink)] whitespace-nowrap truncate">
                {mobileHeaderTitle}
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t.shell.searchAria}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            aria-label={t.shell.notificationsAria}
            data-testid="mobile-notifications-btn"
            className="relative flex h-11 w-11 items-center justify-center rounded-xl text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span
                aria-label={`${formatDigits(unreadCount, digits)} ${t.shell.notifications}`}
                className="absolute top-2.5 end-2.5 h-2.5 w-2.5 rounded-full bg-[var(--dl-brand)] ring-2 ring-[var(--dl-bg)]"
              />
            )}
          </button>
        </div>
      </header>

      {/* Centralized Notification Center Popover / Sheet */}
      {notificationsOpen && (
        <div
          ref={notifPopRef}
          role="dialog"
          aria-label={t.shell.notifications}
          data-testid="notification-center"
          className="fixed inset-x-3 top-14 md:inset-x-auto md:start-68 md:top-4 z-50 w-auto md:w-96 rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-2.5">
            <h2 className="text-sm font-bold text-[var(--dl-ink)]">{t.shell.notifications}</h2>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markNotificationsRead(notificationItems.map((n) => n.id))}
                  className="text-[11px] font-semibold text-[var(--dl-primary-text)] hover:underline"
                >
                  {t.shell.markAllRead}
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="Close notifications"
                className="rounded-lg p-1 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto space-y-2">
            {notificationItems.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{t.shell.noNotifications}</p>
            ) : (
              notificationItems.map((item) => {
                const isRead = readIds.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenNotificationItem(item)}
                    className={`w-full text-start rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                      isRead
                        ? 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] opacity-75'
                        : item.severity === 'urgent'
                          ? 'border-[#E6BFB8] bg-[#FDF5F2] dark:border-[#5D3338] dark:bg-[#2A1A1E]'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface)] hover:border-[var(--dl-secondary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--dl-ink)] truncate">{item.title}</span>
                      {!isRead && <span className="h-2 w-2 rounded-full bg-[var(--dl-primary)] shrink-0" />}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--dl-ink-muted)]">{item.subtitle}</p>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 px-4 py-2 md:ps-8 md:pe-20 md:py-6 pb-32 md:pb-12">
        <div className="mx-auto max-w-6xl">
          {activeTab === 'today' && <TodayView />}
          {activeTab === 'timeline' && <TimelineView />}
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'plan' && <PlanView />}
          {activeTab === 'assistant' && <AssistantView />}
          {activeTab === 'more' && <MoreView />}
          {activeTab === 'settings' && <SettingsView />}
        </div>
      </main>

      {/* Standalone Floating Action Button (+) outside bottom nav — single tap Quick Add, long-press / right-click Quick Actions */}
      {showFab && (
        <>
          {fabMenuOpen && (
            <div
              ref={fabMenuRef}
              role="menu"
              data-testid="fab-quick-actions-menu"
              aria-label={isFa ? 'دسترسی سریع ثبت' : 'Quick Actions'}
              className="fixed bottom-[8.5rem] end-4 md:bottom-20 md:end-6 z-40 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-2 shadow-2xl space-y-1 print:hidden"
            >
              <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-[var(--dl-border-soft)]">
                <span className="text-[11px] font-semibold text-[var(--dl-ink-muted)]">
                  {isFa ? 'ثبت سریع بر اساس نوع' : 'Quick Actions'}
                </span>
                <button
                  type="button"
                  onClick={() => setFabMenuOpen(false)}
                  aria-label={isFa ? 'بستن' : 'Close'}
                  className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-ink)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1 pt-1">
                {(store.preferences.quickAddPreferences?.pinnedShortcuts ?? ['task', 'appointment', 'expense', 'water', 'note'])
                  .slice(0, 6)
                  .map((typeId) => {
                    const meta = QUICK_ADD_TYPE_META[typeId];
                    const Icon = meta.icon;
                    return (
                      <button
                        key={typeId}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setFabMenuOpen(false);
                          openQuickAddWithDefaults({ defaultType: typeId });
                        }}
                        className="min-h-[38px] px-2.5 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] hover:border-[var(--dl-brand)] text-xs font-medium text-[var(--dl-ink)] flex items-center gap-2 text-start"
                      >
                        <Icon className="w-3.5 h-3.5 text-[var(--dl-brand)] shrink-0" />
                        <span className="truncate">{isFa ? meta.fa : meta.en}</span>
                      </button>
                    );
                  })}
              </div>
              <div className="pt-1 border-t border-[var(--dl-border-soft)] space-y-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFabMenuOpen(false);
                    openQuickAddWithDefaults({ subpanel: 'templates' });
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-[var(--dl-surface-subtle)] text-xs font-medium text-[var(--dl-ink)] flex items-center gap-2 text-start"
                >
                  <Layers className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
                  <span>{isFa ? 'استفاده از قالب‌ها' : 'From Templates'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFabMenuOpen(false);
                    openQuickAddWithDefaults({ subpanel: 'batch', batchMode: true });
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-[var(--dl-surface-subtle)] text-xs font-medium text-[var(--dl-ink)] flex items-center gap-2 text-start"
                >
                  <ListPlus className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
                  <span>{isFa ? 'ثبت گروهی' : 'Batch Capture'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFabMenuOpen(false);
                    openQuickAddWithDefaults({ defaultType: 'task' });
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-xl hover:bg-[var(--dl-surface-subtle)] text-xs font-medium text-[var(--dl-ink)] flex items-center gap-2 text-start"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
                  <span>{isFa ? 'ثبت هوشمند' : 'Smart Capture'}</span>
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            onPointerDown={(e) => {
              fabLongPressedRef.current = false;
              fabPointerStartRef.current = { x: e.clientX, y: e.clientY };
              if (fabHoldTimerRef.current) window.clearTimeout(fabHoldTimerRef.current);
              fabHoldTimerRef.current = window.setTimeout(() => {
                fabLongPressedRef.current = true;
                setFabMenuOpen(true);
              }, 420);
            }}
            onPointerMove={(e) => {
              if (!fabPointerStartRef.current || !fabHoldTimerRef.current) return;
              const dx = Math.abs(e.clientX - fabPointerStartRef.current.x);
              const dy = Math.abs(e.clientY - fabPointerStartRef.current.y);
              if (dx > 8 || dy > 8) {
                window.clearTimeout(fabHoldTimerRef.current);
                fabHoldTimerRef.current = null;
              }
            }}
            onPointerUp={() => {
              if (fabHoldTimerRef.current) {
                window.clearTimeout(fabHoldTimerRef.current);
                fabHoldTimerRef.current = null;
              }
              fabPointerStartRef.current = null;
            }}
            onPointerCancel={() => {
              if (fabHoldTimerRef.current) {
                window.clearTimeout(fabHoldTimerRef.current);
                fabHoldTimerRef.current = null;
              }
              fabPointerStartRef.current = null;
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setFabMenuOpen((v) => !v);
            }}
            onClick={() => {
              if (fabLongPressedRef.current) {
                fabLongPressedRef.current = false;
                return;
              }
              setFabMenuOpen(false);
              openQuickAddContextual();
            }}
            aria-label={t.nav.quickAddFabAria}
            aria-expanded={fabMenuOpen}
            data-testid="standalone-fab-add"
            className="fixed bottom-[4.75rem] end-4 md:bottom-6 md:end-6 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] shadow-lg ring-4 ring-[var(--dl-bg)]/85 hover:bg-[var(--dl-accent-hover)] active:scale-95 transition-transform print:hidden"
          >
            <Plus className="w-6 h-6 stroke-[2.25]" />
          </button>
        </>
      )}

      {/* Mobile Bottom Navigation Bar: Clean 5-slot navigation (Today, Calendar, Planner, Assistant, More) */}
      <nav
        aria-label={t.nav.mobileAria}
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 items-center border-t border-[var(--dl-border)] bg-[var(--dl-surface)]/95 backdrop-blur-md h-16 pb-safe px-1.5 print:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium h-full transition-colors"
            >
              <span
                className={`flex flex-col items-center justify-center rounded-2xl px-3.5 py-1 ${
                  active
                    ? 'bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] dark:text-[var(--dl-brand)] font-semibold'
                    : 'text-[var(--dl-ink-muted)]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="mt-0.5 whitespace-nowrap leading-none">{item.label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Undo / Action Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-[4.85rem] md:bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] flex items-center gap-3 rounded-xl bg-[var(--dl-ink)] dark:bg-[#2F3136] border border-white/15 px-3.5 py-2 text-xs text-white shadow-xl print:hidden"
        >
          <span>{toast.text}</span>
          {toast.canUndo && (
            <button
              type="button"
              onClick={undoLast}
              className="font-semibold text-[var(--dl-brand)] hover:underline"
            >
              {t.shell.undo}
            </button>
          )}
          <button
            type="button"
            onClick={dismissToast}
            aria-label={t.shell.dismissToastAria}
            className="text-white/75 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      <QuickAddModal />
      <TaskDetailDrawer />
      <GlobalSearchModal />
      <OnboardingModal />
      <OfflineAndUpdateBanner />
    </div>
  );
};

export default function App() {
  return (
    <DaylineProvider>
      <DaylineShell />
    </DaylineProvider>
  );
}

