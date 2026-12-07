import React from 'react';
import { Repeat } from 'lucide-react';
import { formatDigits, getOrderedWeekdays, getWeekdayShortName, todayIso } from '../../core/calendar';
import {
  formatRecurrenceSummary,
  validateRecurrenceConfig,
  type RecurrenceDraftConfig,
} from '../../core/recurrence';
import type { AppLanguage, CalendarSystem, RecurrenceEndCondition, RecurrenceType } from '../../schema/dayline';
import { DualDatePicker } from '../shared/DualDatePicker';

interface QuickRepeatPickerProps {
  value: RecurrenceDraftConfig | null;
  onChange: (next: RecurrenceDraftConfig | null) => void;
  startDate: string | null;
  lang: AppLanguage;
  digitStyle: 'persian' | 'latin';
  calendarSystem: CalendarSystem;
  firstDayOfWeek: 'saturday' | 'monday';
  onClose?: () => void;
}

export const QuickRepeatPicker: React.FC<QuickRepeatPickerProps> = ({
  value,
  onChange,
  startDate,
  lang,
  digitStyle,
  calendarSystem,
  firstDayOfWeek,
  onClose,
}) => {
  const isFa = lang === 'fa';
  const orderedWeekdays = getOrderedWeekdays(firstDayOfWeek);
  const effectiveStart = startDate || todayIso();

  const currentType: RecurrenceType | 'none' = value ? value.type : 'none';

  const setPattern = (nextType: RecurrenceType | 'none') => {
    if (nextType === 'none') {
      onChange(null);
      return;
    }
    const base: RecurrenceDraftConfig = value ?? {
      type: nextType,
      interval: 1,
      daysOfWeek: [1, 3, 5],
      endCondition: 'never',
      endDate: null,
      afterWeeks: 8,
      afterCount: 10,
      calendarSystem,
    };
    onChange({
      ...base,
      type: nextType,
      daysOfWeek:
        nextType === 'weekly' && base.daysOfWeek.length === 0
          ? [1]
          : nextType === 'weekdays'
            ? [1, 2, 3, 4, 5]
            : base.daysOfWeek,
      calendarSystem: base.calendarSystem ?? calendarSystem,
    });
  };

  const toggleWeekday = (wd: number) => {
    if (!value) return;
    const exists = value.daysOfWeek.includes(wd);
    const nextDays = exists ? value.daysOfWeek.filter((d) => d !== wd) : [...value.daysOfWeek, wd];
    onChange({ ...value, daysOfWeek: nextDays.length > 0 ? nextDays : [wd] });
  };

  const validation = value ? validateRecurrenceConfig(value, effectiveStart, lang) : { valid: true };
  const summary = value
    ? formatRecurrenceSummary(value, lang, digitStyle, firstDayOfWeek)
    : isFa
      ? 'بدون تکرار'
      : 'Does not repeat';

  return (
    <div
      className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3"
      data-testid="quick-repeat-picker"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--dl-ink)] flex items-center gap-1.5">
          <Repeat className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
          <span>{isFa ? 'تکرار برنامه' : 'Repeat Schedule'}</span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[32px] px-2 rounded-lg text-xs font-medium text-[var(--dl-primary-text)] hover:bg-[var(--dl-surface)]"
          >
            {isFa ? 'تأیید' : 'Done'}
          </button>
        )}
      </div>

      {/* Pattern Buttons */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'none', en: 'No repeat', fa: 'بدون تکرار' },
            { id: 'daily', en: 'Daily', fa: 'روزانه' },
            { id: 'weekdays', en: 'Weekdays', fa: 'روزهای کاری' },
            { id: 'weekly', en: 'Weekly', fa: 'هفتگی' },
            { id: 'monthly', en: 'Monthly', fa: 'ماهانه' },
            { id: 'yearly', en: 'Yearly', fa: 'سالانه' },
          ] as const
        ).map((opt) => {
          const active = currentType === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPattern(opt.id)}
              className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-medium ${
                active
                  ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                  : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
              }`}
            >
              {isFa ? opt.fa : opt.en}
            </button>
          );
        })}
      </div>

      {value && (
        <div className="space-y-3 pt-1 border-t border-[var(--dl-border-soft)]">
          {/* Interval */}
          <div className="flex items-center gap-2">
            <label className="text-xs text-[var(--dl-ink-muted)]">
              {isFa ? 'فاصله تکرار:' : 'Every'}
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={value.interval}
              onChange={(e) => onChange({ ...value, interval: Math.max(1, Number(e.target.value) || 1) })}
              className="w-16 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 text-xs text-center tabular-nums text-[var(--dl-ink)]"
            />
            <span className="text-xs text-[var(--dl-ink)]">
              {value.type === 'daily'
                ? isFa
                  ? 'روز'
                  : 'day(s)'
                : value.type === 'monthly'
                  ? isFa
                    ? 'ماه'
                    : 'month(s)'
                  : value.type === 'yearly'
                    ? isFa
                      ? 'سال'
                      : 'year(s)'
                    : isFa
                      ? 'هفته'
                      : 'week(s)'}
            </span>
          </div>

          {/* Weekly Days */}
          {value.type === 'weekly' && (
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-[var(--dl-ink-muted)]">
                {isFa ? 'روزهای هفته' : 'Days of week'}
              </span>
              <div className="grid grid-cols-7 gap-1">
                {orderedWeekdays.map((wd) => {
                  const active = value.daysOfWeek.includes(wd);
                  return (
                    <button
                      key={wd}
                      type="button"
                      onClick={() => toggleWeekday(wd)}
                      className={`h-9 rounded-lg border text-xs font-medium ${
                        active
                          ? 'border-[var(--dl-accent)] bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {getWeekdayShortName(wd, lang)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* End Condition */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
            <div>
              <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'شرط پایان' : 'Ends'}
              </label>
              <select
                value={value.endCondition}
                onChange={(e) =>
                  onChange({ ...value, endCondition: e.target.value as RecurrenceEndCondition })
                }
                className="w-full min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs text-[var(--dl-ink)]"
              >
                <option value="never">{isFa ? 'هرگز (ادامه‌دار)' : 'Never'}</option>
                <option value="after_weeks">{isFa ? 'بعد از چند هفته' : 'After N weeks'}</option>
                <option value="after_count">{isFa ? 'بعد از چند بار' : 'After N occurrences'}</option>
                <option value="until_date">{isFa ? 'تا تاریخ مشخص' : 'Until date'}</option>
              </select>
            </div>

            {value.endCondition === 'after_weeks' && (
              <div>
                <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'تعداد هفته' : 'Weeks'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={520}
                  value={value.afterWeeks ?? 8}
                  onChange={(e) => onChange({ ...value, afterWeeks: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-full min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs tabular-nums text-[var(--dl-ink)]"
                />
              </div>
            )}

            {value.endCondition === 'after_count' && (
              <div>
                <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                  {isFa ? 'تعداد دفعات' : 'Occurrences'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={value.afterCount ?? 10}
                  onChange={(e) => onChange({ ...value, afterCount: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-full min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs tabular-nums text-[var(--dl-ink)]"
                />
              </div>
            )}

            {value.endCondition === 'until_date' && (
              <DualDatePicker
                id="quick-repeat-until"
                label={isFa ? 'تاریخ پایان' : 'End date'}
                value={value.endDate ?? effectiveStart}
                onChange={(d) => onChange({ ...value, endDate: d })}
                allowClear={false}
              />
            )}
          </div>

          {/* Summary & Validation */}
          <div className="rounded-xl bg-[var(--dl-surface)] border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)]">
            <span className="text-[var(--dl-ink-muted)]">{isFa ? 'خلاصه: ' : 'Summary: '}</span>
            <span className="font-semibold">{formatDigits(summary, digitStyle)}</span>
          </div>
          {!validation.valid && validation.error && (
            <p className="text-xs text-[var(--dl-danger)] font-medium">{validation.error}</p>
          )}
        </div>
      )}
    </div>
  );
};
