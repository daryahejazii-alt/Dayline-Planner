import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bot,
  Calendar,
  CheckCircle2,
  CloudOff,
  Compass,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { DaylineProvider, useDayline, type NavTab } from './state/DaylineContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { formatDigits, todayIso } from './core/calendar';
import { buildAccentPalette } from './core/planner';
import { buildNotificationCenterItems } from './core/assistantEngine';
import { getTranslations } from './i18n/translations';
import type { AppLanguage } from './schema/dayline';
import { DaylineMark } from './components/shared/BrandVisuals';
import { TodayView } from './components/views/TodayView';
import { TimelineView } from './components/views/TimelineView';
import { CalendarView } from './components/views/CalendarView';
import { PlanView } from './components/views/PlanView';
import { AssistantView } from './components/views/AssistantView';
import { MoreView } from './components/views/MoreView';
import { SettingsView } from './components/views/SettingsView';
import {
  AIPlannerModal,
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
    setQuickAddOpen,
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
  const accentColor = store?.preferences.accentColor ?? '#193B60';

  const [textInputFocused, setTextInputFocused] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const notifPopRef = useRef<HTMLDivElement | null>(null);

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

      const palette = buildAccentPalette(accentColor, isDark);
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--dl-primary', palette.primary);
      rootStyle.setProperty('--dl-primary-hover', palette.primaryHover);
      rootStyle.setProperty('--dl-primary-soft', palette.primarySoft);
      rootStyle.setProperty('--dl-primary-soft-ink', palette.primarySoftInk);
      rootStyle.setProperty('--dl-primary-text', palette.primaryText);
      rootStyle.setProperty('--dl-secondary', palette.secondary);
      rootStyle.setProperty('--dl-soft-blue', palette.softBlue);
    };
    applyThemeAndAccent();
    mq.addEventListener('change', applyThemeAndAccent);
    return () => mq.removeEventListener('change', applyThemeAndAccent);
  }, [themeMode, accentColor]);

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
              className="rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)]"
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
            className="w-full rounded-xl bg-[var(--dl-primary)] py-2.5 text-sm font-semibold text-white hover:bg-[var(--dl-primary-hover)]"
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

  return (
    <div
      data-density={store.preferences.densityMode ?? 'compact'}
      data-reduce-motion={String(Boolean(store.preferences.reduceDecorativeMotion))}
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
                <span className="absolute top-1 end-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--dl-danger)] px-1 text-[10px] font-bold text-white tabular-nums">
                  {formatDigits(unreadCount, digits)}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[var(--dl-primary)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--dl-primary-hover)] transition-colors min-h-[44px]"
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

      {/* Mobile Compact Header (<= 48px, DaylineMark + Notification Bell + Search) */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-[var(--dl-border)] bg-[var(--dl-surface)]/95 backdrop-blur-sm px-4 h-12 pt-safe print:hidden">
        <div className="flex items-center gap-2 min-w-0">
          <DaylineMark size={26} className="shrink-0" />
          <span className="font-editorial text-sm font-bold text-[var(--dl-ink)] whitespace-nowrap truncate">
            {t.brandName}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            aria-label={t.shell.notificationsAria}
            data-testid="mobile-notifications-btn"
            className="relative flex h-10 w-10 items-center justify-center rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 end-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--dl-danger)] px-1 text-[9px] font-bold text-white tabular-nums">
                {formatDigits(unreadCount, digits)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t.shell.searchAria}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <Search className="w-4 h-4" />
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
      <main className="flex-1 min-w-0 px-3.5 py-4 md:ps-8 md:pe-22 md:py-6 pb-28 md:pb-12">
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

      {/* Standalone Floating Action Button (+) outside bottom nav — hides on modals & text input focus */}
      {showFab && (
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label={t.nav.quickAddFabAria}
          data-testid="standalone-fab-add"
          className="fixed bottom-[4.25rem] end-3 md:bottom-5 md:end-5 z-30 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--dl-primary)] text-white shadow-xl ring-4 ring-[var(--dl-surface)]/80 hover:bg-[var(--dl-primary-hover)] active:scale-95 transition-transform print:hidden"
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      {/* Mobile Bottom Navigation Bar: Clean 5-slot navigation (Today, Calendar, Planner, Assistant, More) */}
      <nav
        aria-label={t.nav.mobileAria}
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 items-center border-t border-[var(--dl-border)] bg-[var(--dl-surface)]/95 backdrop-blur-md h-14 pb-safe print:hidden"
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
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium h-full transition-colors ${
                active ? 'text-[var(--dl-primary-text)] font-semibold' : 'text-[var(--dl-ink-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Undo / Action Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-xl bg-[#193B60] dark:bg-[#1C2D43] border border-white/10 px-4 py-2.5 text-xs text-white shadow-lg print:hidden"
        >
          <span>{toast.text}</span>
          {toast.canUndo && (
            <button
              type="button"
              onClick={undoLast}
              className="font-semibold text-[#91B6DC] hover:underline"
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
      <AIPlannerModal />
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

