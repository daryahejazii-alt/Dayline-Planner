import React, { useMemo, useState } from 'react';
import { Copy, Layers, Pin, Plus, Search, Trash2, ArrowLeft } from 'lucide-react';
import { formatDigits } from '../../core/calendar';
import type { Template, TemplateCategory } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';

interface QuickTemplatesDrawerProps {
  targetDateIso: string;
  onBack: () => void;
  onApplied?: () => void;
}

const CATEGORIES: Array<{ id: 'all' | TemplateCategory; en: string; fa: string }> = [
  { id: 'all', en: 'All', fa: 'همه' },
  { id: 'my', en: 'My', fa: 'شخصی' },
  { id: 'study', en: 'Study', fa: 'مطالعه' },
  { id: 'work', en: 'Work', fa: 'کار' },
  { id: 'personal', en: 'Personal', fa: 'زندگی' },
];

export const QuickTemplatesDrawer: React.FC<QuickTemplatesDrawerProps> = ({
  targetDateIso,
  onBack,
  onApplied,
}) => {
  const {
    store,
    applyTemplateToDay,
    createTemplate,
    updateTemplate,
    duplicateTemplate,
    deleteTemplate,
  } = useDayline();

  const [categoryFilter, setCategoryFilter] = useState<'all' | TemplateCategory>('all');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TemplateCategory>('my');
  const [newItemsText, setNewItemsText] = useState('');

  const templates = store?.templates ?? [];
  const lang = store?.preferences.language ?? 'en';
  const isFa = lang === 'fa';
  const digits = store?.preferences.digitStyle ?? 'latin';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates
      .filter((t) => !t.deletedAt)
      .filter((t) => (categoryFilter === 'all' ? true : (t.category ?? 'my') === categoryFilter))
      .filter((t) => (!q ? true : t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)))
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [templates, categoryFilter, search]);

  if (!store) return null;

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const lines = newItemsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    createTemplate({
      title: newTitle.trim(),
      description: isFa ? 'قالب سفارشی' : 'Custom quick-add template',
      category: newCategory,
      pinned: false,
      defaultTime: null,
      defaultProjectId: null,
      items:
        lines.length > 0
          ? lines.map((line) => ({
              title: line,
              kind: 'task',
              estimatedMinutes: 30,
              priority: 'medium',
              isImportant: false,
              isUrgent: false,
              subtasks: [],
            }))
          : [
              {
                title: newTitle.trim(),
                kind: 'task',
                estimatedMinutes: 30,
                priority: 'medium',
                isImportant: false,
                isUrgent: false,
                subtasks: [],
              },
            ],
    });
    setNewTitle('');
    setNewItemsText('');
    setCreating(false);
  };

  return (
    <div className="space-y-3" data-testid="quick-templates-drawer">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-xs font-medium text-[var(--dl-ink)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isFa ? 'بازگشت' : 'Back'}</span>
        </button>
        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--dl-ink)]">
          <Layers className="w-4 h-4 text-[var(--dl-brand)]" />
          <span>{isFa ? 'قالب‌های آماده' : 'Routine & Task Templates'}</span>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl bg-[var(--dl-brand-tint)] text-xs font-semibold text-[var(--dl-primary-text)]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isFa ? 'ساخت قالب' : 'New'}</span>
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleSaveTemplate}
          className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={isFa ? 'عنوان قالب...' : 'Template title...'}
              className="sm:col-span-2 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 text-xs text-[var(--dl-ink)]"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as TemplateCategory)}
              className="min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs text-[var(--dl-ink)]"
            >
              <option value="my">{isFa ? 'شخصی' : 'My'}</option>
              <option value="study">{isFa ? 'مطالعه' : 'Study'}</option>
              <option value="work">{isFa ? 'کار' : 'Work'}</option>
              <option value="personal">{isFa ? 'زندگی' : 'Personal'}</option>
            </select>
          </div>
          <textarea
            rows={3}
            value={newItemsText}
            onChange={(e) => setNewItemsText(e.target.value)}
            placeholder={isFa ? 'هر خط یک تسک از قالب...' : 'One task per line...'}
            className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs text-[var(--dl-ink)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="min-h-[34px] px-3 rounded-xl text-xs text-[var(--dl-ink-muted)]"
            >
              {isFa ? 'لغو' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="min-h-[34px] px-4 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
            >
              {isFa ? 'ذخیره قالب' : 'Save Template'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Tabs */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[var(--dl-ink-subtle)] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isFa ? 'جستجو در قالب‌ها...' : 'Search templates...'}
            className="w-full min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] ps-8 pe-3 text-xs text-[var(--dl-ink)]"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-medium ${
                  active
                    ? 'border-[var(--dl-brand)] bg-[var(--dl-brand-tint)] text-[var(--dl-primary-text)] font-semibold'
                    : 'border-[var(--dl-border)] bg-[var(--dl-surface)] text-[var(--dl-ink-muted)]'
                }`}
              >
                {isFa ? cat.fa : cat.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Template List */}
      <div className="space-y-2 max-h-[320px] overflow-y-auto pe-1">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--dl-border)] p-4 text-center text-xs text-[var(--dl-ink-muted)]">
            {isFa ? 'قالبی یافت نشد.' : 'No templates match your filter.'}
          </div>
        ) : (
          filtered.map((tpl: Template) => (
            <div
              key={tpl.id}
              className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[var(--dl-ink)] truncate">{tpl.title}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--dl-surface)] border border-[var(--dl-border-soft)] text-[var(--dl-ink-muted)]">
                    {formatDigits(tpl.items.length, digits)} {isFa ? 'مورد' : 'items'}
                  </span>
                </div>
                {tpl.description && (
                  <p className="text-[11px] text-[var(--dl-ink-muted)] truncate mt-0.5">{tpl.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => updateTemplate(tpl.id, { pinned: !tpl.pinned })}
                  aria-label={isFa ? 'سنجاق' : 'Pin template'}
                  className={`p-1.5 rounded-lg border border-transparent hover:bg-[var(--dl-surface)] ${
                    tpl.pinned ? 'text-[var(--dl-brand)]' : 'text-[var(--dl-ink-subtle)]'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => duplicateTemplate(tpl.id)}
                  aria-label={isFa ? 'کپی قالب' : 'Duplicate template'}
                  className="p-1.5 rounded-lg text-[var(--dl-ink-subtle)] hover:text-[var(--dl-ink)] hover:bg-[var(--dl-surface)]"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteTemplate(tpl.id)}
                  aria-label={isFa ? 'حذف قالب' : 'Delete template'}
                  className="p-1.5 rounded-lg text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)] hover:bg-[var(--dl-surface)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    applyTemplateToDay(tpl.id, targetDateIso);
                    onApplied?.();
                  }}
                  className="min-h-[34px] px-3 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold hover:bg-[var(--dl-accent-hover)]"
                >
                  {isFa ? 'افزودن به امروز' : 'Apply'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
