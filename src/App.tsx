import React, { useEffect } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  CloudOff,
  Compass,
  Globe,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import { DaylineProvider, useDayline, type NavTab } from './state/DaylineContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { formatDigits } from './core/calendar';
import { buildAccentPalette } from './core/planner';
import { getTranslations } from './i18n/translations';
import type { AppLanguage } from './schema/dayline';
import { TodayView } from './components/views/TodayView';
import { TimelineView } from './components/views/TimelineView';
import { CalendarView } from './components/views/CalendarView';
import { PlanView } from './components/views/PlanView';
import { WorkspaceView } from './components/views/WorkspaceView';
import {
  AIPlannerModal,
  GlobalSearchModal,
  QuickAddModal,
  TaskDetailDrawer,
} from './components/modals/GlobalModals';
import { OfflineAndUpdateBanner, PWAInstallButton } from './components/pwa/PWABanners';

const DaylineShell: React.FC = () => {
  const {
    store,
    loading,
    quarantinedRecovery,
    resetCorruptWorkspace,
    activeTab,
    setActiveTab,
    setWorkspaceSection,
    setQuickAddOpen,
    setSearchOpen,
    setAiModalOpen,
    updatePreferences,
    toast,
    dismissToast,
    undoLast,
  } = useDayline();

  const isOnline = useOnlineStatus();
  const lang: AppLanguage = store?.preferences.language ?? 'en';
  const t = getTranslations(lang);

  const themeMode = store?.preferences.themeMode ?? 'system';
  const accentColor = store?.preferences.accentColor ?? '#6F4D8C';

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
        <div className="w-full max-w-lg rounded-2xl border border-[#E5C6B8] dark:border-[#5D362D] bg-[var(--dl-surface)] p-6 space-y-4 shadow-xl">
          <h1 className="text-lg font-bold text-[#A94429] dark:text-[#F09B85]">{opsT.recoveryTitle}</h1>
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
        <div className="text-center space-y-2">
          <div className="mx-auto h-9 w-9 rounded-xl bg-[var(--dl-primary)] flex items-center justify-center text-white font-bold">
            D
          </div>
          <p className="text-sm text-[var(--dl-ink-muted)]">{t.loadingText}</p>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'today', label: t.nav.today, icon: Sun },
    { id: 'timeline', label: t.nav.timeline, icon: Clock },
    { id: 'calendar', label: t.nav.calendar, icon: Calendar },
    { id: 'plan', label: t.nav.plan, icon: Compass },
    { id: 'workspace', label: t.nav.workspace, icon: Briefcase },
  ];

  const handleToggleLanguage = () => {
    const nextLang: AppLanguage = lang === 'en' ? 'fa' : 'en';
    updatePreferences({
      language: nextLang,
      digitStyle: nextLang === 'fa' ? 'persian' : 'latin',
    });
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

  return (
    <div className="min-h-screen bg-[var(--dl-bg)] text-[var(--dl-ink)] dark:tracking-[0.005em] flex flex-col md:flex-row transition-colors duration-150">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:justify-between border-e border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sticky top-0 h-screen">
        <div className="space-y-6">
          {/* Brand & Language Switch */}
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-[var(--dl-primary)] flex items-center justify-center text-white text-sm font-bold">
                D
              </div>
              <span className="text-base font-bold tracking-tight text-[var(--dl-ink)] whitespace-nowrap">
                {t.brandName}
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleLanguage}
              data-testid="lang-toggle-desktop"
              aria-label={lang === 'en' ? 'Switch language to Persian' : 'تغییر زبان به انگلیسی'}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--dl-ink-muted)] hover:border-[#D4C7E3] dark:hover:border-[#53426B] hover:text-[var(--dl-ink)] transition-colors"
            >
              <Globe className="w-3 h-3" />
              <span>{lang === 'en' ? t.shell.langSwitchToFa : 'EN'}</span>
            </button>
          </div>

          {/* Primary Quick Add CTA */}
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[var(--dl-primary)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--dl-primary-hover)] transition-colors min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>{t.shell.quickAdd}</span>
          </button>

          {/* 5 Primary Destinations */}
          <nav aria-label={t.nav.mainAria} className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[42px] whitespace-nowrap ${
                    isActive
                      ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                      : 'text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Global Tools */}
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
            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--dl-primary-text)] hover:bg-[#F7F3FB] dark:hover:bg-[#261D33]"
            >
              <Sparkles className="w-4 h-4" />
              <span>{t.shell.aiAssistant}</span>
            </button>
          </div>
        </div>

        {/* Bottom Sync Status & PWA Install */}
        <div className="space-y-3 border-t border-[var(--dl-border-soft)] pt-4">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => {
              setWorkspaceSection('sync');
              setActiveTab('workspace');
            }}
            className="w-full flex items-center justify-between rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs hover:border-[#D4C7E3] dark:hover:border-[#53426B]"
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

      {/* Mobile Compact Header (<= 52px) */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-[var(--dl-border)] bg-white/95 dark:bg-[#1B1722]/95 backdrop-blur-sm px-4 h-12 pt-safe">
        <span className="text-sm font-bold text-[var(--dl-ink)] whitespace-nowrap">{t.brandName}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleLanguage}
            data-testid="lang-toggle-mobile"
            aria-label={lang === 'en' ? 'Switch language to Persian' : 'تغییر زبان به انگلیسی'}
            className="flex h-8 items-center justify-center rounded-lg border border-[var(--dl-border-soft)] px-2 text-[11px] font-medium text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            {lang === 'en' ? 'فا' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t.shell.searchAria}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAiModalOpen(true)}
            aria-label={t.shell.aiAria}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--dl-primary-text)] hover:bg-[#F7F3FB] dark:hover:bg-[#261D33]"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            aria-label={t.shell.quickAdd}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary)] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.shell.newBtn}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 px-4 py-5 md:px-8 md:py-6 pb-24 md:pb-8">
        <div className="mx-auto max-w-6xl">
          {activeTab === 'today' && <TodayView />}
          {activeTab === 'timeline' && <TimelineView />}
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'plan' && <PlanView />}
          {activeTab === 'workspace' && <WorkspaceView />}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (56px height, keeping total sticky <= 15% of 844px) */}
      <nav
        aria-label={t.nav.mobileAria}
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-[var(--dl-border)] bg-white/95 dark:bg-[#1B1722]/95 backdrop-blur-md h-14 pb-safe"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive ? 'text-[var(--dl-primary-text)]' : 'text-[var(--dl-ink-muted)]'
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
          className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-xl bg-[#342A3D] dark:bg-[#2E233D] dark:border dark:border-[#4A3B5E] px-4 py-2.5 text-xs text-white shadow-lg"
        >
          <span>{toast.text}</span>
          {toast.canUndo && (
            <button
              type="button"
              onClick={undoLast}
              className="font-semibold text-[#E9DFF3] hover:underline"
            >
              {t.shell.undo}
            </button>
          )}
          <button
            type="button"
            onClick={dismissToast}
            aria-label={t.shell.dismissToastAria}
            className="text-white/70 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      <QuickAddModal />
      <TaskDetailDrawer />
      <GlobalSearchModal />
      <AIPlannerModal />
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
