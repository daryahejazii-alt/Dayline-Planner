import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import type { DashboardModuleConfig } from '../../schema/dayline';
import { DaylineCharacter } from '../shared/BrandVisuals';

export const OnboardingModal: React.FC = () => {
  const {
    store,
    onboardingOpen,
    setOnboardingOpen,
    updatePreferences,
    updateAssistantMemory,
    updateDashboardModules,
  } = useDayline();

  const [step, setStep] = useState(0);
  const [workspaceName, setWorkspaceName] = useState('');
  const [language, setLanguage] = useState<'en' | 'fa'>('en');
  const [primaryCalendar, setPrimaryCalendar] = useState<'gregorian' | 'solar_hijri'>('gregorian');
  const [workStartHour, setWorkStartHour] = useState(8);
  const [workEndHour, setWorkEndHour] = useState(20);
  const [peakFocus, setPeakFocus] = useState<'morning' | 'midday' | 'afternoon' | 'evening'>('morning');
  const [modules, setModules] = useState<DashboardModuleConfig[]>([]);

  useEffect(() => {
    if (!onboardingOpen || !store) return;
    setStep(0);
    setWorkspaceName(store.preferences.displayName);
    setLanguage(store.preferences.language);
    setPrimaryCalendar(store.preferences.primaryCalendar);
    setWorkStartHour(store.preferences.workStartHour);
    setWorkEndHour(store.preferences.workEndHour);
    setPeakFocus(store.preferences.assistantMemory.peakFocusWindow);
    setModules(store.preferences.dashboardModules);
  }, [onboardingOpen, store]);

  if (!onboardingOpen || !store) return null;
  const isFa = language === 'fa';

  const moduleLabels: Record<string, { en: string; fa: string }> = {
    up_next: { en: 'Up Next Focus Card', fa: 'کارت برنامه بعدی' },
    overview: { en: 'Progress & Workload', fa: 'پیشرفت و بار کاری' },
    tasks: { en: 'My Tasks & Pinned Priorities', fa: 'کارهای من و اولویت‌های سنجاق‌شده' },
    deadlines: { en: 'Deadlines', fa: 'ددلاین‌ها' },
    hourly_preview: { en: 'Hourly Schedule Strip', fa: 'نوار برنامه ساعتی' },
    habits: { en: "Today's Habits", fa: 'عادت‌های امروز' },
    classes: { en: 'Classes', fa: 'کلاس‌ها' },
    health_meds: { en: 'Health & Meds', fa: 'سلامت و داروها' },
    money: { en: 'Money Overview', fa: 'نمای مالی' },
  };

  const handleSkip = () => {
    updatePreferences({ onboardingCompleted: true });
    setOnboardingOpen(false);
  };

  const handleFinish = () => {
    updatePreferences({
      displayName: workspaceName.trim() || store.preferences.displayName,
      language,
      primaryCalendar,
      digitStyle: language === 'fa' ? 'persian' : store.preferences.digitStyle,
      workStartHour,
      workEndHour: Math.max(workStartHour + 2, workEndHour),
      onboardingCompleted: true,
    });
    updateAssistantMemory({ peakFocusWindow: peakFocus });
    if (modules.length > 0) {
      updateDashboardModules(modules);
    }
    setOnboardingOpen(false);
  };

  const toggleModule = (id: string) => {
    setModules((prev) => prev.map((m) => (m.id === id ? { ...m, visible: !m.visible } : m)));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'شخصی‌سازی دِی‌لاین' : 'Personalize Dayline'}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleSkip();
      }}
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--dl-border-soft)] pb-3">
          <div className="flex items-center gap-3">
            <DaylineCharacter state={step === 2 ? 'success' : 'planning'} size={44} />
            <div>
              <h2 className="font-editorial text-lg font-bold text-[var(--dl-ink)]">
                {isFa ? 'تنظیم ریتم دِی‌لاین' : 'Personalize Your Dayline'}
              </h2>
              <p className="text-xs text-[var(--dl-ink-muted)]">
                {isFa ? `گام ${step + 1} از ۳` : `Step ${step + 1} of 3`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            aria-label={isFa ? 'بستن' : 'Close setup'}
            className="rounded-lg p-2 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step indicators */}
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-[var(--dl-primary)]' : 'bg-[var(--dl-surface-muted)]'
              }`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'نام فضای کار یا نام شما' : 'Your name or workspace label'}
              </label>
              <input
                type="text"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--dl-ink)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'زبان رابط کاربری' : 'Language'}
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'en' | 'fa')}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)] min-h-[42px]"
                >
                  <option value="en">English (LTR)</option>
                  <option value="fa">فارسی (RTL)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'تقویم اصلی' : 'Primary calendar'}
                </label>
                <select
                  value={primaryCalendar}
                  onChange={(e) => setPrimaryCalendar(e.target.value as 'gregorian' | 'solar_hijri')}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs text-[var(--dl-ink)] min-h-[42px]"
                >
                  <option value="gregorian">{isFa ? 'میلادی' : 'Gregorian'}</option>
                  <option value="solar_hijri">{isFa ? 'شمسی (جلالی)' : 'Solar Hijri'}</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'شروع روز کاری (ساعت)' : 'Workday starts (hour)'}
                </label>
                <input
                  type="number"
                  min={4}
                  max={14}
                  value={workStartHour}
                  onChange={(e) => setWorkStartHour(Number(e.target.value) || 8)}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm tabular-nums text-[var(--dl-ink)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'پایان روز کاری (ساعت)' : 'Workday ends (hour)'}
                </label>
                <input
                  type="number"
                  min={14}
                  max={23}
                  value={workEndHour}
                  onChange={(e) => setWorkEndHour(Number(e.target.value) || 20)}
                  className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-sm tabular-nums text-[var(--dl-ink)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1.5">
                {isFa ? 'بهترین بازه تمرکز عمیق شما' : 'Peak focus window'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['morning', 'midday', 'afternoon', 'evening'] as const).map((w) => {
                  const labels = {
                    morning: isFa ? 'صبح' : 'Morning',
                    midday: isFa ? 'ظهر' : 'Midday',
                    afternoon: isFa ? 'بعدازظهر' : 'Afternoon',
                    evening: isFa ? 'شب' : 'Evening',
                  };
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setPeakFocus(w)}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                        peakFocus === w
                          ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] font-semibold'
                          : 'border-[var(--dl-border)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {labels[w]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2 max-h-64 overflow-y-auto pe-1">
            <p className="text-xs text-[var(--dl-ink-muted)]">
              {isFa
                ? 'انتخاب کنید کدام کارت‌ها در صفحه امروز نمایش داده شوند:'
                : 'Choose which widgets appear on your Today home screen:'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {modules.map((mod) => {
                const lbl = moduleLabels[mod.id] ?? { en: mod.id, fa: mod.id };
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => toggleModule(mod.id)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-medium text-start transition-colors ${
                      mod.visible
                        ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                        : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                    }`}
                  >
                    <span>{isFa ? lbl.fa : lbl.en}</span>
                    {mod.visible && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-[var(--dl-border-soft)]">
          <button
            type="button"
            onClick={handleSkip}
            className="text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
          >
            {isFa ? 'رد کردن' : 'Skip for now'}
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--dl-border)] px-3.5 py-2 text-xs font-medium text-[var(--dl-ink)]"
              >
                <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                {isFa ? 'قبلی' : 'Back'}
              </button>
            )}
            {step < 2 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
              >
                {isFa ? 'بعدی' : 'Next'}
                <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
              >
                <Check className="w-3.5 h-3.5" />
                {isFa ? 'ذخیره و شروع' : 'Save Preferences'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
