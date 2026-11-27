import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, WifiOff, X } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useDayline } from '../../state/DaylineContext';
import { getTranslations } from '../../i18n/translations';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { store } = useDayline();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const t = getTranslations(store?.preferences.language ?? 'en').pwa;

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-2 rounded-lg bg-[#6F4D8C] dark:bg-[#7B549E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#5D3E78] dark:hover:bg-[#6D488E] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Download className="w-4 h-4" />
        <span>{compact ? t.installCompact : t.installFull}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#D4C7E3] dark:border-[#4A3B5E] bg-[#F7F3FB] dark:bg-[#2E233D] px-3 py-2 text-xs font-medium text-[#5D3E78] dark:text-[#DEC9F2] hover:bg-[#E9DFF3] dark:hover:bg-[#3A2B4D] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Download className="w-4 h-4" />
          <span>{t.installIosBtn}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label={t.iosTitle}>
            <div className="w-full max-w-sm rounded-2xl border border-[#E4EAF2] dark:border-[#30293D] bg-white dark:bg-[#1B1722] p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#342A3D] dark:text-[#F2EDF7]">{t.iosTitle}</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t.iosCloseAria}
                  className="rounded-lg p-2 text-[#64596E] dark:text-[#B6ACC2] hover:bg-[#F2F5FA] dark:hover:bg-[#241F2E] min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-[#342A3D] dark:text-[#F2EDF7] leading-relaxed list-decimal list-inside">
                <li>{t.iosStep1}</li>
                <li>{t.iosStep2}</li>
                <li>{t.iosStep3}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#6F4D8C] dark:bg-[#7B549E] py-2.5 text-sm font-medium text-white hover:bg-[#5D3E78] dark:hover:bg-[#6D488E] min-h-[44px]"
              >
                {t.iosConfirm}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineAndUpdateBanner: React.FC = () => {
  const { store } = useDayline();
  const isOnline = useOnlineStatus();
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateFn, setUpdateFn] = useState<((reloadPage?: boolean) => Promise<void>) | null>(null);

  const t = getTranslations(store?.preferences.language ?? 'en').pwa;

  useEffect(() => {
    try {
      const updateSW = registerSW({
        onNeedRefresh() {
          setNeedRefresh(true);
        },
        onOfflineReady() {
          // Cached and ready for offline use
        },
      });
      setUpdateFn(() => updateSW);
    } catch {
      // Ignore SW errors in unsupported environments
    }
  }, []);

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 start-4 z-40 flex items-center gap-2 rounded-lg border border-[#E5C6B8] dark:border-[#5D362D] bg-[#F2E1DA] dark:bg-[#33201C] px-3.5 py-2 text-xs font-medium text-[#5C3121] dark:text-[#F6C8BC] shadow-sm"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t.offlineBanner}</span>
        </div>
      )}

      {needRefresh && updateFn && (
        <div
          role="alert"
          className="fixed bottom-20 md:bottom-5 end-4 z-40 flex items-center gap-3 rounded-xl border border-[#D4C7E3] dark:border-[#4A3B5E] bg-white dark:bg-[#1B1722] px-4 py-3 text-xs text-[#342A3D] dark:text-[#F2EDF7] shadow-lg"
        >
          <RefreshCw className="w-4 h-4 text-[#6F4D8C] dark:text-[#C9B0E3] shrink-0" />
          <span className="font-medium">{t.updateReady}</span>
          <button
            type="button"
            onClick={() => void updateFn(true)}
            className="rounded-lg bg-[#6F4D8C] dark:bg-[#7B549E] px-3 py-1.5 font-medium text-white hover:bg-[#5D3E78] dark:hover:bg-[#6D488E] whitespace-nowrap"
          >
            {t.updateBtn}
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label={t.dismissUpdateAria}
            className="p-1 text-[#64596E] dark:text-[#B6ACC2] hover:text-[#342A3D] dark:hover:text-[#F2EDF7]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
