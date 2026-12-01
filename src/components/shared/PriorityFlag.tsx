import React, { useEffect, useRef, useState } from 'react';
import { Flag } from 'lucide-react';
import type { Priority } from '../../schema/dayline';
import { getPriorityFlagTier, type PriorityFlagTier } from '../../core/planner';

export const PRIORITY_FLAG_STYLES: Record<
  PriorityFlagTier,
  { color: string; bgSoft: string; labelEn: string; labelFa: string; defaultPriority: Priority }
> = {
  red: {
    color: '#DC5252',
    bgSoft: 'bg-[#FCECEB] text-[#B83232] dark:bg-[#3A1F24] dark:text-[#F29A9A]',
    labelEn: 'High priority',
    labelFa: 'اولویت بالا (قرمز)',
    defaultPriority: 'high',
  },
  yellow: {
    color: '#D5A52C',
    bgSoft: 'bg-[#FDF6DF] text-[#9A7210] dark:bg-[#332A14] dark:text-[#ECC766]',
    labelEn: 'Medium priority',
    labelFa: 'اولویت متوسط (زرد)',
    defaultPriority: 'medium',
  },
  blue: {
    color: '#426FA5',
    bgSoft: 'bg-[#E4EDF7] text-[#193B60] dark:bg-[#1C2D43] dark:text-[#91B6DC]',
    labelEn: 'Low priority',
    labelFa: 'اولویت کم (آبی)',
    defaultPriority: 'low',
  },
  none: {
    color: '#94A3B8',
    bgSoft: 'bg-[var(--dl-surface-muted)] text-[var(--dl-ink-muted)]',
    labelEn: 'No priority',
    labelFa: 'بدون پرچم',
    defaultPriority: 'none',
  },
};

export function PriorityFlag({
  priority,
  lang = 'en',
  onChange,
  compact = true,
  className = '',
}: {
  priority: Priority;
  lang?: 'en' | 'fa';
  onChange?: (next: Priority) => void;
  compact?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);
  const tier = getPriorityFlagTier(priority);
  const meta = PRIORITY_FLAG_STYLES[tier];
  const isFa = lang === 'fa';

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (!onChange) {
    return (
      <span
        className={`inline-flex items-center gap-1 ${className}`}
        title={isFa ? meta.labelFa : meta.labelEn}
        aria-label={isFa ? meta.labelFa : meta.labelEn}
      >
        <Flag
          size={compact ? 13 : 15}
          style={{ color: meta.color }}
          fill={tier === 'none' ? 'none' : meta.color}
        />
      </span>
    );
  }

  const options: Array<{ priority: Priority; labelEn: string; labelFa: string; color: string; filled: boolean }> = [
    { priority: 'high', labelEn: 'Red · High', labelFa: 'قرمز · بالا', color: '#DC5252', filled: true },
    { priority: 'urgent', labelEn: 'Red · Urgent', labelFa: 'قرمز · فوری', color: '#DC5252', filled: true },
    { priority: 'medium', labelEn: 'Yellow · Medium', labelFa: 'زرد · متوسط', color: '#D5A52C', filled: true },
    { priority: 'low', labelEn: 'Blue · Low', labelFa: 'آبی · کم', color: '#426FA5', filled: true },
    { priority: 'none', labelEn: 'Unflagged', labelFa: 'بدون اولویت', color: '#94A3B8', filled: false },
  ];

  return (
    <div ref={popRef} className={`relative inline-flex ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        title={isFa ? meta.labelFa : meta.labelEn}
        aria-label={isFa ? `تغییر اولویت: ${meta.labelFa}` : `Priority flag: ${meta.labelEn}`}
        aria-expanded={open}
        className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--dl-surface-muted)] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-secondary)]"
      >
        <Flag
          size={compact ? 14 : 16}
          style={{ color: meta.color }}
          fill={tier === 'none' ? 'none' : meta.color}
        />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute end-0 top-8 z-50 w-44 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] shadow-xl p-1 text-xs"
          role="menu"
        >
          {options.map((opt) => {
            const active = priority === opt.priority;
            return (
              <button
                key={opt.priority}
                type="button"
                role="menuitem"
                onClick={() => {
                  onChange(opt.priority);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-start transition ${
                  active
                    ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] font-semibold'
                    : 'text-[var(--dl-ink)] hover:bg-[var(--dl-surface-muted)]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Flag size={13} style={{ color: opt.color }} fill={opt.filled ? opt.color : 'none'} />
                  <span>{isFa ? opt.labelFa : opt.labelEn}</span>
                </span>
                {active && <span className="text-[10px]">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
