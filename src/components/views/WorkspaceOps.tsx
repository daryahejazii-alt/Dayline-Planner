import React, { useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Cloud,
  Download,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDigits } from '../../core/calendar';
import type { AppLanguage, LegacyV30Backup, ThemeMode } from '../../schema/dayline';
import { PWAInstallButton } from '../pwa/PWABanners';
import { getTranslations } from '../../i18n/translations';
import { InsightsView } from './InsightsView';

export const SyncAndConflictsPanel: React.FC = () => {
  const {
    store,
    authUser,
    legacyClaimAvailable,
    loginAccount,
    registerAccount,
    logoutAccount,
    claimLegacyWorkspace,
    saveCloudBackup,
    syncNow,
    resolveConflict,
    removeDevice,
  } = useDayline();
  const [syncing, setSyncing] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [cloudStatus, setCloudStatus] = useState('');

  if (!store) return null;
  const lang = store.preferences.language;
  const t = getTranslations(lang).ops;
  const digits = store.preferences.digitStyle;

  const statusLabel = (s: string) => {
    if (s === 'local') return t.statusLocal;
    if (s === 'pending') return t.statusPending;
    if (s === 'synced') return t.statusSynced;
    return t.statusFailed;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setCloudStatus('');
    setAuthBusy(true);
    const res =
      authMode === 'login'
        ? await loginAccount(email, password)
        : await registerAccount(email, password, displayName || email.split('@')[0]);
    setAuthBusy(false);
    if (!res.ok) {
      setAuthError(res.error || 'Authentication failed.');
    } else {
      setPassword('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Cloudflare Account & Multi-Device Auth */}
      <div className="rounded-2xl border border-[#D4C7E3] dark:border-[#3B304D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Cloud className="w-5 h-5 text-[var(--dl-primary-text)] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.cloudAccountTitle}</h2>
              <p className="mt-0.5 text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.cloudAccountDesc}</p>
            </div>
          </div>
          {authUser && (
            <button
              type="button"
              onClick={() => void logoutAccount()}
              data-testid="auth-logout-btn"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] px-3 py-1.5 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t.signOutBtn}
            </button>
          )}
        </div>

        {authUser ? (
          <div className="rounded-xl border border-[#B9D1B3] dark:border-[#2E4D3E] bg-[#F4F9F3] dark:bg-[#16231C] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-[#224A34] dark:text-[#8CD1AC] font-semibold">
                {t.signedInAs}: {authUser.displayName} ({authUser.email})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {legacyClaimAvailable && (
                  <button
                    type="button"
                    data-testid="claim-legacy-btn"
                    onClick={async () => {
                      const res = await claimLegacyWorkspace();
                      if (res.ok) setCloudStatus(t.claimLegacyDone(res.importedTasks ?? 0));
                      else if (res.error) setAuthError(res.error);
                    }}
                    className="rounded-lg border border-[#3D7A5A] bg-white dark:bg-[#1B1722] px-3 py-1.5 text-xs font-medium text-[#224A34] dark:text-[#8CD1AC]"
                  >
                    {t.claimLegacyBtn}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="cloud-backup-btn"
                  onClick={async () => {
                    const res = await saveCloudBackup();
                    if (res.ok) setCloudStatus(t.cloudBackupDone);
                    else if (res.error) setAuthError(res.error);
                  }}
                  className="rounded-lg bg-[#3D7A5A] dark:bg-[#4B916D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2F6146]"
                >
                  {t.cloudBackupBtn}
                </button>
              </div>
            </div>
            {cloudStatus && <p className="text-xs font-medium text-[#224A34] dark:text-[#8CD1AC]">{cloudStatus}</p>}
          </div>
        ) : (
          <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="auth-email" className="block text-[11px] font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                  {t.emailLabel}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-3 py-2 text-xs text-[#342A3D] dark:text-[#F2EDF7]"
                />
              </div>
              <div>
                <label htmlFor="auth-password" className="block text-[11px] font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                  {t.passwordLabel}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-3 py-2 text-xs text-[#342A3D] dark:text-[#F2EDF7]"
                />
              </div>
              {authMode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-[11px] font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                    {t.displayNameLabel}
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-3 py-2 text-xs text-[#342A3D] dark:text-[#F2EDF7]"
                  />
                </div>
              )}
            </div>

            {authError && <p className="text-xs text-[#A94429] dark:text-[#F09B85]">{authError}</p>}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={authBusy}
                data-testid="auth-submit-btn"
                className="rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] disabled:opacity-60"
              >
                {authMode === 'login' ? t.signInBtn : t.registerBtn}
              </button>
              <button
                type="button"
                data-testid="auth-switch-mode"
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  setAuthError('');
                }}
                className="text-xs font-medium text-[var(--dl-primary-text)] hover:underline"
              >
                {authMode === 'login' ? t.switchToRegister : t.switchToLogin}
              </button>
            </div>
            <p className="text-[11px] text-[#64596E] dark:text-[#B6ACC2]">{t.signInRequiredForSync}</p>
          </form>
        )}
      </div>

      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.syncTitle}</h2>
            <p className="mt-0.5 text-xs text-[#64596E] dark:text-[#B6ACC2] tabular-nums">
              {t.serverSeq}: {formatDigits(store.seq, digits)}
              {store.lastSyncedAt &&
                ` · ${t.lastSync}: ${new Date(store.lastSyncedAt).toLocaleTimeString(lang === 'fa' ? 'fa-IR' : 'en-US')}`}
            </p>
          </div>
          <button
            type="button"
            disabled={syncing}
            data-testid="sync-now-btn"
            onClick={async () => {
              setSyncing(true);
              await syncNow(true);
              setSyncing(false);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--dl-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--dl-primary-hover)] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {t.syncNowBtn}
          </button>
        </div>

        <div className="mt-4 space-y-2 max-h-64 overflow-y-auto">
          {store.outbox.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.outboxEmpty}</p>
          ) : (
            [...store.outbox].reverse().slice(0, 15).map((m) => (
              <div
                key={m.clientMutationId}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#ECEFF5] dark:border-[#272133] dark:bg-[#16131C] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-[#342A3D] dark:text-[#F2EDF7]">{m.entity}</span>
                  <span aria-hidden="true" className="mx-1.5 text-[#C2B8CC] dark:text-[#574C66]">
                    ·
                  </span>
                  <span className="text-[#64596E] dark:text-[#B6ACC2]">{m.op}</span>
                  {m.errorMessage && <p className="text-[11px] text-[#A94429] dark:text-[#F09B85] mt-0.5">{m.errorMessage}</p>}
                </div>
                <span
                  className={`shrink-0 font-medium ${
                    m.status === 'synced'
                      ? 'text-[#3D7A5A] dark:text-[#63B589]'
                      : m.status === 'failed'
                        ? 'text-[#A94429] dark:text-[#F09B85]'
                        : 'text-[#6F4D8C] dark:text-[#C9B0E3]'
                  }`}
                >
                  {statusLabel(m.status)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Sync Conflicts */}
      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
        <div className="flex items-center gap-2 mb-3">
          <AlertCircle className="w-4 h-4 text-[#6F4D8C] dark:text-[#C9B0E3]" />
          <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.conflictsTitle}</h2>
        </div>
        {store.conflicts.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.noConflicts}</p>
        ) : (
          <div className="space-y-2.5">
            {store.conflicts.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-[#E5C6B8] dark:border-[#5D362D] bg-[#FFFDFC] dark:bg-[#221818] p-3.5 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#342A3D] dark:text-[#F2EDF7]">
                    {c.entityTitle} ({c.field})
                  </span>
                  <span className="text-[#64596E] dark:text-[#B6ACC2]">
                    {c.resolvedWith === 'unresolved'
                      ? t.needsReview
                      : `${t.appliedPrefix}: ${c.resolvedWith === 'local' ? t.localVer : t.remoteVer}`}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[#ECEFF5] dark:border-[#272133] bg-white dark:bg-[#16131C] p-2">
                    <div className="text-[11px] text-[#64596E] dark:text-[#B6ACC2]">{t.localValue}</div>
                    <div className="mt-0.5 font-medium text-[#342A3D] dark:text-[#F2EDF7]">{c.localValue}</div>
                    <button
                      type="button"
                      onClick={() => resolveConflict(c.id, 'local')}
                      className="mt-2 text-[11px] font-medium text-[#6F4D8C] dark:text-[#C9B0E3] hover:underline"
                    >
                      {t.keepLocal}
                    </button>
                  </div>
                  <div className="rounded-lg border border-[#ECEFF5] dark:border-[#272133] bg-white dark:bg-[#16131C] p-2">
                    <div className="text-[11px] text-[#64596E] dark:text-[#B6ACC2]">{t.remoteValue}</div>
                    <div className="mt-0.5 font-medium text-[#342A3D] dark:text-[#F2EDF7]">{c.remoteValue}</div>
                    <button
                      type="button"
                      onClick={() => resolveConflict(c.id, 'remote')}
                      className="mt-2 text-[11px] font-medium text-[#6F4D8C] dark:text-[#C9B0E3] hover:underline"
                    >
                      {t.keepRemote}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Registered Devices */}
      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5">
        <h2 className="text-sm font-bold text-[#342A3D] dark:text-[#F2EDF7] mb-3">{t.devicesTitle}</h2>
        <div className="space-y-2">
          {store.devices.map((dev) => (
            <div
              key={dev.id}
              className="flex items-center justify-between rounded-xl border border-[#ECEFF5] dark:border-[#272133] dark:bg-[#16131C] px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#6F4D8C] dark:text-[#C9B0E3]" />
                <div>
                  <div className="font-medium text-[#342A3D] dark:text-[#F2EDF7]">{dev.name}</div>
                  <div className="text-[11px] text-[#64596E] dark:text-[#B6ACC2] font-mono-num">{dev.id}</div>
                </div>
              </div>
              {dev.id !== store.deviceId && (
                <button
                  type="button"
                  onClick={() => removeDevice(dev.id)}
                  aria-label={t.removeDeviceAria(dev.name)}
                  className="p-1.5 text-[#A94429] dark:text-[#F09B85] hover:bg-[#FDF5F2] dark:hover:bg-[#33201C] rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const IntegrationsBackupPanel: React.FC = () => {
  const {
    store,
    exportBackupJson,
    importBackupJson,
    previewV30Migration,
    applyV30Migration,
    rollbackMigration,
  } = useDayline();

  const [restoreText, setRestoreText] = useState('');
  const [restoreMsg, setRestoreMsg] = useState('');
  const [v30Text, setV30Text] = useState('');
  const [v30Preview, setV30Preview] = useState<{
    counts: { tasks: number; subtasks: number; projects: number; habits: number; money: number; duplicates: number };
    parsed: LegacyV30Backup;
  } | null>(null);
  const [v30Error, setV30Error] = useState('');
  const [lastMigrationId, setLastMigrationId] = useState<string | null>(null);

  if (!store) return null;
  const lang = store.preferences.language;
  const t = getTranslations(lang).ops;
  const digits = store.preferences.digitStyle;

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dayline-v2-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importBackupJson(text);
    setRestoreMsg(res.ok ? `${t.restoreSuccessPrefix}: ${res.summary}` : `${t.errorPrefix}: ${res.error}`);
  };

  const handleV30File = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setV30Text(text);
  };

  const handlePreviewV30 = () => {
    setV30Error('');
    setV30Preview(null);
    const res = previewV30Migration(v30Text);
    if (!res.ok || !res.counts || !res.parsed) {
      setV30Error(res.error || t.previewErrorDefault);
    } else {
      setV30Preview({ counts: res.counts, parsed: res.parsed });
    }
  };

  return (
    <div className="space-y-5">
      {/* Backup & Restore */}
      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#3D7A5A] dark:text-[#63B589]" />
          <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.backupTitle}</h2>
        </div>
        <p className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.backupDesc}</p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6F4D8C] dark:bg-[#7B549E] px-4 py-2 text-xs font-medium text-white hover:bg-[#5D3E78] dark:hover:bg-[#6D488E]"
          >
            <Download className="w-4 h-4" />
            {t.downloadBackupBtn}
          </button>

          <label className="inline-flex items-center gap-2 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-4 py-2 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] cursor-pointer">
            <Upload className="w-4 h-4" />
            {t.uploadBackupLabel}
            <input type="file" accept=".json,application/json" onChange={(e) => void handleRestoreFile(e)} className="hidden" />
          </label>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#ECEFF5] dark:border-[#272133]">
          <label htmlFor="restore-json-box" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2]">
            {t.pasteJsonLabel}
          </label>
          <textarea
            id="restore-json-box"
            rows={2}
            dir="ltr"
            value={restoreText}
            onChange={(e) => setRestoreText(e.target.value)}
            className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-xs font-mono-num"
          />
          <button
            type="button"
            onClick={() => {
              const res = importBackupJson(restoreText);
              setRestoreMsg(res.ok ? `${t.restoreSuccessPrefix}: ${res.summary}` : `${t.errorPrefix}: ${res.error}`);
            }}
            className="rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] px-3 py-1.5 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E]"
          >
            {t.validateRestoreBtn}
          </button>
          {restoreMsg && <p className="text-xs font-medium text-[#5D3E78] dark:text-[#DEC9F2]">{restoreMsg}</p>}
        </div>
      </div>

      {/* Legacy Dayline v30 Migration */}
      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-4">
        <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.v30Title}</h2>
        <p className="text-xs text-[#64596E] dark:text-[#B6ACC2]">{t.v30Desc}</p>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] px-3.5 py-2 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] cursor-pointer">
            <Upload className="w-4 h-4" />
            {t.v30UploadLabel}
            <input type="file" accept=".json,application/json" onChange={(e) => void handleV30File(e)} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() =>
              setV30Text(
                JSON.stringify(
                  lang === 'fa'
                    ? {
                        version: '30',
                        tasks: [
                          { id: 'v30-101', title: 'تسک مهاجرتی نمونه ۱', date: new Date().toISOString().slice(0, 10), done: false, priority: 'high', subtasks: [{ title: 'زیرتسک اول', done: true }] },
                          { id: 'v30-102', title: 'تسک ردشده نمونه', wontDo: true },
                        ],
                        projects: [{ title: 'پروژه قدیمی v30' }],
                        habits: [{ title: 'مدیتیشن ۱۰ دقیقه‌ای' }],
                        money: [{ title: 'هزینه نمونه v30', amount: 450000, kind: 'variable' }],
                      }
                    : {
                        version: '30',
                        tasks: [
                          { id: 'v30-101', title: 'Sample Migrated Task 1', date: new Date().toISOString().slice(0, 10), done: false, priority: 'high', subtasks: [{ title: 'First subtask', done: true }] },
                          { id: 'v30-102', title: "Sample Won't-do Task", wontDo: true },
                        ],
                        projects: [{ title: 'Legacy v30 Project' }],
                        habits: [{ title: '10-Minute Meditation' }],
                        money: [{ title: 'Sample v30 Expense', amount: 45, kind: 'variable' }],
                      },
                  null,
                  2
                )
              )
            }
            className="rounded-lg border border-[#D4C7E3] dark:border-[#3B304D] bg-[#F7F3FB] dark:bg-[#241D30] px-3 py-2 text-xs font-medium text-[#5D3E78] dark:text-[#DEC9F2]"
          >
            {t.v30SampleBtn}
          </button>
        </div>

        <textarea
          rows={4}
          dir="ltr"
          value={v30Text}
          onChange={(e) => setV30Text(e.target.value)}
          placeholder='{"version":"30","tasks":[...]}'
          className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-xs font-mono-num"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePreviewV30}
            className="rounded-lg bg-[#6F4D8C] dark:bg-[#7B549E] px-4 py-2 text-xs font-medium text-white hover:bg-[#5D3E78] dark:hover:bg-[#6D488E]"
          >
            {t.previewMigrationBtn}
          </button>

          {lastMigrationId && (
            <button
              type="button"
              onClick={() => {
                rollbackMigration(lastMigrationId);
                setLastMigrationId(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F0D2CA] dark:border-[#5D362D] bg-[#FDF5F2] dark:bg-[#33201C] px-3 py-2 text-xs font-medium text-[#A94429] dark:text-[#F09B85]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.rollbackBtn}
            </button>
          )}
        </div>

        {v30Error && <p className="text-xs text-[#A94429] dark:text-[#F09B85]">{v30Error}</p>}

        {v30Preview && (
          <div className="rounded-xl border border-[#B9D1B3] dark:border-[#2E4D3E] bg-[#F4F9F3] dark:bg-[#16231C] p-4 space-y-3 text-xs text-[#342A3D] dark:text-[#F2EDF7]">
            <div className="flex items-center gap-2 font-bold text-[#224A34] dark:text-[#8CD1AC]">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t.validationTitle}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 tabular-nums">
              <div>
                {t.cntTasks}: {formatDigits(v30Preview.counts.tasks, digits)}
              </div>
              <div>
                {t.cntSubtasks}: {formatDigits(v30Preview.counts.subtasks, digits)}
              </div>
              <div>
                {t.cntProjects}: {formatDigits(v30Preview.counts.projects, digits)}
              </div>
              <div>
                {t.cntHabits}: {formatDigits(v30Preview.counts.habits, digits)}
              </div>
              <div>
                {t.cntMoney}: {formatDigits(v30Preview.counts.money, digits)}
              </div>
              <div>
                {t.cntDuplicates}: {formatDigits(v30Preview.counts.duplicates, digits)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = applyV30Migration(v30Preview.parsed);
                setLastMigrationId(res.migrationId);
                setV30Preview(null);
              }}
              className="rounded-lg bg-[#3D7A5A] dark:bg-[#4B916D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2F6146] dark:hover:bg-[#3D7A5A]"
            >
              {t.confirmApplyBtn}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const ACCENT_PRESETS = [
  { hex: '#6F4D8C', label: 'Plum' },
  { hex: '#2563EB', label: 'Royal Blue' },
  { hex: '#0F766E', label: 'Teal' },
  { hex: '#3D7A5A', label: 'Sage' },
  { hex: '#D97706', label: 'Amber' },
  { hex: '#BE185D', label: 'Rose' },
  { hex: '#4F46E5', label: 'Indigo' },
];

export const SettingsPanel: React.FC = () => {
  const { store, updatePreferences, settingsTab, setSettingsTab } = useDayline();
  if (!store) return null;
  const prefs = store.preferences;
  const t = getTranslations(prefs.language).ops;

  return (
    <div className="space-y-5">
      {/* Settings Header & Sub-tabs (General vs Insights) */}
      <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl bg-[#F2F5FA] dark:bg-[#241F2E] p-1 w-fit">
          <button
            type="button"
            onClick={() => setSettingsTab('general')}
            data-testid="settings-tab-general"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              settingsTab === 'general'
                ? 'bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] shadow-sm'
                : 'text-[#64596E] dark:text-[#B6ACC2] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
            {t.settingsTabGeneral}
          </button>
          <button
            type="button"
            onClick={() => setSettingsTab('insights')}
            data-testid="settings-tab-insights"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              settingsTab === 'insights'
                ? 'bg-white dark:bg-[#1B1722] text-[#342A3D] dark:text-[#F2EDF7] shadow-sm'
                : 'text-[#64596E] dark:text-[#B6ACC2] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-[var(--dl-primary-text)]" />
            {t.settingsTabInsights}
          </button>
        </div>
        <PWAInstallButton />
      </div>

      {settingsTab === 'insights' ? (
        <InsightsView embedded />
      ) : (
        <div className="rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-5 space-y-6">
          <div className="border-b border-[#ECEFF5] dark:border-[#272133] pb-4">
            <h2 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.settingsTitle}</h2>
            <p className="text-xs text-[#64596E] dark:text-[#B6ACC2] mt-0.5">{t.settingsDesc}</p>
          </div>

          {/* Theme Mode & Icon Accent Color */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pb-5 border-b border-[#ECEFF5] dark:border-[#272133]">
            <div>
              <span className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-2">
                {t.themeModeLabel}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'system', label: t.themeSystem, icon: Monitor },
                    { id: 'light', label: t.themeLight, icon: Sun },
                    { id: 'dark', label: t.themeDark, icon: Moon },
                  ] as Array<{ id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }>
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = (prefs.themeMode ?? 'system') === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => updatePreferences({ themeMode: mode.id })}
                      data-testid={`theme-mode-${mode.id}`}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                          : 'border-[#D8E0EB] dark:border-[#3B334B] bg-[#FAFBFD] dark:bg-[#16131C] text-[#64596E] dark:text-[#B6ACC2] hover:border-[var(--dl-primary)]/50'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[var(--dl-primary-text)]" />
                      <span className="text-center leading-tight">{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-2">
                {t.accentColorLabel}
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                {ACCENT_PRESETS.map((preset) => {
                  const isCurrent = (prefs.accentColor ?? '#6F4D8C').toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => updatePreferences({ accentColor: preset.hex })}
                      aria-label={preset.label}
                      data-testid={`accent-swatch-${preset.hex}`}
                      style={{ backgroundColor: preset.hex }}
                      className={`h-8 w-8 rounded-full transition-transform ${
                        isCurrent ? 'ring-2 ring-offset-2 ring-[var(--dl-primary)] scale-110 dark:ring-offset-[#1B1722]' : 'hover:scale-105'
                      }`}
                    />
                  );
                })}
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-[#FAFBFD] dark:bg-[#16131C] px-2.5 py-1.5 text-xs text-[#342A3D] dark:text-[#F2EDF7] cursor-pointer">
                  <input
                    type="color"
                    value={prefs.accentColor ?? '#6F4D8C'}
                    onChange={(e) => updatePreferences({ accentColor: e.target.value })}
                    aria-label={t.customColorLabel}
                    className="h-5 w-5 rounded border-0 bg-transparent p-0 cursor-pointer"
                  />
                  <span>{t.customColorLabel}</span>
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pref-lang" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.languageLabel}
              </label>
              <select
                id="pref-lang"
                value={prefs.language}
                onChange={(e) => {
                  const nextLang = e.target.value as AppLanguage;
                  updatePreferences({
                    language: nextLang,
                    digitStyle: nextLang === 'fa' ? 'persian' : 'latin',
                  });
                }}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-sm"
              >
                <option value="en">{t.languageEn}</option>
                <option value="fa">{t.languageFa}</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-name" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.workspaceNameLabel}
              </label>
              <input
                id="pref-name"
                type="text"
                value={prefs.displayName}
                onChange={(e) => updatePreferences({ displayName: e.target.value })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="pref-cal" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.primaryCalLabel}
              </label>
              <select
                id="pref-cal"
                value={prefs.primaryCalendar}
                onChange={(e) => updatePreferences({ primaryCalendar: e.target.value as 'solar_hijri' | 'gregorian' })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-sm"
              >
                <option value="gregorian">{t.calGregorian}</option>
                <option value="solar_hijri">{t.calSolarHijri}</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-digits" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.digitStyleLabel}
              </label>
              <select
                id="pref-digits"
                value={prefs.digitStyle}
                onChange={(e) => updatePreferences({ digitStyle: e.target.value as 'persian' | 'latin' })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-sm"
              >
                <option value="latin">{t.digitsLatin}</option>
                <option value="persian">{t.digitsPersian}</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-week" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.firstDayLabel}
              </label>
              <select
                id="pref-week"
                value={prefs.firstDayOfWeek}
                onChange={(e) => updatePreferences({ firstDayOfWeek: e.target.value as 'saturday' | 'monday' })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] bg-white dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-sm"
              >
                <option value="monday">{t.weekMonday}</option>
                <option value="saturday">{t.weekSaturday}</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-cap-min" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.dailyCapLabel}
              </label>
              <input
                id="pref-cap-min"
                type="number"
                min={60}
                max={960}
                step={30}
                value={prefs.dailyCapacityMinutes}
                onChange={(e) => updatePreferences({ dailyCapacityMinutes: Number(e.target.value) || 360 })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="pref-work-start" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.workStartLabel}
              </label>
              <input
                id="pref-work-start"
                type="number"
                min={0}
                max={20}
                value={prefs.workStartHour ?? 6}
                onChange={(e) => updatePreferences({ workStartHour: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="pref-work-end" className="block text-xs font-medium text-[#64596E] dark:text-[#B6ACC2] mb-1">
                {t.workEndLabel}
              </label>
              <input
                id="pref-work-end"
                type="number"
                min={8}
                max={24}
                value={prefs.workEndHour ?? 23}
                onChange={(e) => updatePreferences({ workEndHour: Math.max(8, Math.min(24, Number(e.target.value) || 23)) })}
                className="w-full rounded-lg border border-[#D8E0EB] dark:border-[#3B334B] dark:bg-[#16131C] dark:text-[#F2EDF7] px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div className="flex items-center pt-2 sm:col-span-2">
              <label className="flex items-center gap-2 text-xs font-medium text-[#342A3D] dark:text-[#F2EDF7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.showDualDates}
                  onChange={(e) => updatePreferences({ showDualDates: e.target.checked })}
                  className="h-4 w-4 accent-[var(--dl-primary)]"
                />
                {t.showDualDatesLabel}
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
