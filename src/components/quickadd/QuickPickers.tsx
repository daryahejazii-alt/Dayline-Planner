import React, { useState } from 'react';
import { Bell, Check, Flag, FolderKanban, Hash, Plus } from 'lucide-react';
import type { AppLanguage, Priority, Project, Tag } from '../../schema/dayline';

interface QuickPriorityPickerProps {
  value: Priority;
  onChange: (p: Priority) => void;
  lang: AppLanguage;
  onClose?: () => void;
}

const PRIORITY_ITEMS: Array<{ id: Priority; en: string; fa: string; dotColor: string }> = [
  { id: 'urgent', en: 'Urgent', fa: 'فوری', dotColor: '#DC2626' },
  { id: 'high', en: 'High', fa: 'بالا', dotColor: '#EF4444' },
  { id: 'medium', en: 'Moderate', fa: 'متوسط', dotColor: '#F59E0B' },
  { id: 'low', en: 'Low', fa: 'کم', dotColor: '#3B82F6' },
  { id: 'none', en: 'None', fa: 'عادی', dotColor: '#94A3B8' },
];

export const QuickPriorityPicker: React.FC<QuickPriorityPickerProps> = ({ value, onChange, lang, onClose }) => {
  const isFa = lang === 'fa';
  return (
    <div
      className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2.5"
      data-testid="quick-priority-picker"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--dl-ink)] flex items-center gap-1.5">
          <Flag className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
          <span>{isFa ? 'انتخاب اولویت' : 'Priority'}</span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[30px] px-2 rounded-lg text-xs font-medium text-[var(--dl-primary-text)] hover:bg-[var(--dl-surface)]"
          >
            {isFa ? 'بستن' : 'Done'}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PRIORITY_ITEMS.map((item) => {
          const active = value === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onChange(item.id);
                onClose?.();
              }}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-2 ${
                active
                  ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                  : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" style={{ color: item.dotColor }} />
              <span>{isFa ? item.fa : item.en}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface QuickReminderPickerProps {
  reminders: string[];
  onChange: (next: string[]) => void;
  lang: AppLanguage;
  onClose?: () => void;
}

const REMINDER_PRESETS: Array<{ code: string; en: string; fa: string }> = [
  { code: '0m', en: 'At start time', fa: 'در زمان شروع' },
  { code: '-10m', en: '10m before', fa: '۱۰ دقیقه قبل' },
  { code: '-15m', en: '15m before', fa: '۱۵ دقیقه قبل' },
  { code: '-30m', en: '30m before', fa: '۳۰ دقیقه قبل' },
  { code: '-60m', en: '1h before', fa: '۱ ساعت قبل' },
];

export const QuickReminderPicker: React.FC<QuickReminderPickerProps> = ({
  reminders,
  onChange,
  lang,
  onClose,
}) => {
  const isFa = lang === 'fa';
  const [customMin, setCustomMin] = useState('45');

  const toggleCode = (code: string) => {
    if (reminders.includes(code)) {
      onChange(reminders.filter((r) => r !== code));
    } else {
      onChange([...reminders, code].slice(0, 5));
    }
  };

  return (
    <div
      className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-2.5"
      data-testid="quick-reminder-picker"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--dl-ink)] flex items-center gap-1.5">
          <Bell className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
          <span>{isFa ? 'یادآورها' : 'Reminders'}</span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[30px] px-2 rounded-lg text-xs font-medium text-[var(--dl-primary-text)] hover:bg-[var(--dl-surface)]"
          >
            {isFa ? 'تأیید' : 'Done'}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {REMINDER_PRESETS.map((opt) => {
          const active = reminders.includes(opt.code);
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => toggleCode(opt.code)}
              className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                active
                  ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                  : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)]'
              }`}
            >
              {active && <Check className="w-3 h-3" />}
              <span>{isFa ? opt.fa : opt.en}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <input
          type="number"
          min={1}
          max={1440}
          value={customMin}
          onChange={(e) => setCustomMin(e.target.value)}
          className="w-20 min-h-[34px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 text-xs tabular-nums text-[var(--dl-ink)]"
        />
        <button
          type="button"
          onClick={() => {
            const m = Math.max(1, Math.min(1440, Number(customMin) || 15));
            const code = `-${m}m`;
            if (!reminders.includes(code)) {
              onChange([...reminders, code].slice(0, 5));
            }
          }}
          className="min-h-[34px] px-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-brand)]"
        >
          {isFa ? 'افزودن دقیقه قبل' : 'Add min before'}
        </button>
      </div>
    </div>
  );
};

interface QuickProjectTagPickerProps {
  projects: Project[];
  tags: Tag[];
  projectId: string;
  onChangeProjectId: (id: string) => void;
  selectedTagIds: string[];
  onChangeTagIds: (ids: string[]) => void;
  onCreateTag: (name: string) => Tag | null;
  lang: AppLanguage;
  onClose?: () => void;
}

export const QuickProjectTagPicker: React.FC<QuickProjectTagPickerProps> = ({
  projects,
  tags,
  projectId,
  onChangeProjectId,
  selectedTagIds,
  onChangeTagIds,
  onCreateTag,
  lang,
  onClose,
}) => {
  const isFa = lang === 'fa';
  const [newTagName, setNewTagName] = useState('');
  const activeProjects = projects.filter((p) => !p.deletedAt && !p.archivedAt);
  const activeTags = tags.filter((t) => !t.deletedAt);

  const toggleTag = (id: string) => {
    if (selectedTagIds.includes(id)) {
      onChangeTagIds(selectedTagIds.filter((x) => x !== id));
    } else {
      onChangeTagIds([...selectedTagIds, id]);
    }
  };

  const handleAddTag = () => {
    const clean = newTagName.trim().replace(/^#+/, '');
    if (!clean) return;
    const existing = activeTags.find((t) => t.name.trim().toLowerCase() === clean.toLowerCase());
    if (existing) {
      if (!selectedTagIds.includes(existing.id)) {
        onChangeTagIds([...selectedTagIds, existing.id]);
      }
      setNewTagName('');
      return;
    }
    const created = onCreateTag(clean);
    if (created) {
      onChangeTagIds([...selectedTagIds, created.id]);
    }
    setNewTagName('');
  };

  return (
    <div
      className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3.5 space-y-3"
      data-testid="quick-project-tag-picker"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--dl-ink)] flex items-center gap-1.5">
          <FolderKanban className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
          <span>{isFa ? 'پروژه و برچسب‌ها' : 'Project & Tags'}</span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[30px] px-2 rounded-lg text-xs font-medium text-[var(--dl-primary-text)] hover:bg-[var(--dl-surface)]"
          >
            {isFa ? 'تأیید' : 'Done'}
          </button>
        )}
      </div>

      {/* Projects */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-[var(--dl-ink-muted)]">
          {isFa ? 'پروژه' : 'Project'}
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onChangeProjectId('')}
            className={`min-h-[32px] px-2.5 rounded-xl border text-xs font-medium ${
              projectId === ''
                ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
            }`}
          >
            {isFa ? 'بدون پروژه' : 'No project'}
          </button>
          {activeProjects.map((proj) => {
            const active = projectId === proj.id;
            return (
              <button
                key={proj.id}
                type="button"
                onClick={() => onChangeProjectId(proj.id)}
                className={`min-h-[32px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                  active
                    ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                    : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink)]'
                }`}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: proj.color }} />
                <span>{proj.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tags */}
      <div className="space-y-1.5 pt-2 border-t border-[var(--dl-border-soft)]">
        <span className="block text-[11px] font-medium text-[var(--dl-ink-muted)] flex items-center gap-1">
          <Hash className="w-3 h-3" />
          <span>{isFa ? 'برچسب‌ها' : 'Tags'}</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {activeTags.map((tg) => {
            const active = selectedTagIds.includes(tg.id);
            return (
              <button
                key={tg.id}
                type="button"
                onClick={() => toggleTag(tg.id)}
                className={`min-h-[30px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                  active
                    ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                    : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                }`}
              >
                {active && <Check className="w-3 h-3" />}
                <span>#{tg.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 pt-1">
          <input
            type="text"
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddTag();
              }
            }}
            placeholder={isFa ? 'نام برچسب جدید...' : 'New tag name...'}
            className="flex-1 min-h-[34px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs text-[var(--dl-ink)]"
          />
          <button
            type="button"
            onClick={handleAddTag}
            className="min-h-[34px] px-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] hover:border-[var(--dl-brand)] text-xs font-medium text-[var(--dl-ink)] inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isFa ? 'افزودن' : 'Add'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
