import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { getTranslations } from '../../i18n/translations';
import type { Task } from '../../schema/dayline';
import { TaskRow } from '../shared/TaskRow';
import { UniversalDetailSheet } from './UniversalDetailSheet';

export { UniversalDetailSheet, UniversalDetailSheet as TaskDetailDrawer };
export { QuickAddSheet, QuickAddSheet as QuickAddModal } from '../quickadd/QuickAddSheet';

export const GlobalSearchModal: React.FC = () => {
  const {
    store,
    searchOpen,
    setSearchOpen,
    openDetail,
    openPlannerTagsManager,
  } = useDayline();
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    if (!store || !query.trim()) {
      return {
        tasks: [] as Task[],
        plans: [] as Array<{ id: string; title: string }>,
        projects: [] as Array<{ id: string; title: string }>,
        habits: [] as Array<{ id: string; title: string }>,
        classes: [] as Array<{ id: string; title: string }>,
        medications: [] as Array<{ id: string; name: string }>,
        exercises: [] as Array<{ id: string; activityType: string; date: string }>,
        lists: [] as Array<{ id: string; title: string }>,
        tags: [] as Array<{ id: string; name: string }>,
      };
    }
    const q = query.trim().toLowerCase();
    return {
      tasks: store.tasks.filter((t) => !t.deletedAt && (t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q))).slice(0, 10),
      plans: store.plans.filter((p) => !p.deletedAt && p.title.toLowerCase().includes(q)).slice(0, 4),
      projects: store.projects.filter((p) => !p.deletedAt && p.title.toLowerCase().includes(q)).slice(0, 4),
      habits: store.habits.filter((h) => !h.deletedAt && h.title.toLowerCase().includes(q)).slice(0, 4),
      classes: store.classes.filter((c) => !c.deletedAt && c.title.toLowerCase().includes(q)).slice(0, 4),
      medications: store.medications.filter((m) => !m.deletedAt && m.name.toLowerCase().includes(q)).slice(0, 4),
      exercises: (store.exerciseLogs ?? []).filter((e) => !e.deletedAt && e.activityType.toLowerCase().includes(q)).slice(0, 4),
      lists: store.reusableLists.filter((l) => !l.deletedAt && l.title.toLowerCase().includes(q)).slice(0, 4),
      tags: store.tags.filter((tg) => !tg.deletedAt && tg.name.toLowerCase().includes(q)).slice(0, 5),
    };
  }, [store, query]);

  if (!searchOpen || !store) return null;
  const t = getTranslations(store.preferences.language).modals;
  const totalResults =
    matches.tasks.length +
    matches.plans.length +
    matches.projects.length +
    matches.habits.length +
    matches.classes.length +
    matches.medications.length +
    matches.exercises.length +
    matches.lists.length +
    matches.tags.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-16"
      role="dialog"
      aria-modal="true"
      aria-label={t.searchAria}
      onClick={(e) => {
        if (e.target === e.currentTarget) setSearchOpen(false);
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 shadow-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--dl-border-soft)] pb-3">
          <Search className="w-4 h-4 text-[var(--dl-ink-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="flex-1 bg-transparent text-sm text-[var(--dl-ink)] placeholder:text-[var(--dl-ink-subtle)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label={t.closeSearchAria}
            className="rounded-lg p-1.5 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 max-h-80 overflow-y-auto space-y-2">
          {!query.trim() ? (
            <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{t.searchPrompt}</p>
          ) : totalResults === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--dl-ink-muted)]">{t.searchNoResults}</p>
          ) : (
            <>
              {matches.tasks.map((task: Task) => (
                <div
                  key={task.id}
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'task', id: task.id });
                  }}
                >
                  <TaskRow task={task} compact />
                </div>
              ))}
              {matches.plans.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'plan', id: p.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Plan · {p.title}
                </button>
              ))}
              {matches.projects.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'project', id: pr.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Project · {pr.title}
                </button>
              ))}
              {matches.habits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'habit', id: h.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Habit · {h.title}
                </button>
              ))}
              {matches.classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'class', id: c.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Class · {c.title}
                </button>
              ))}
              {matches.medications.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'medication', id: m.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Medicine · {m.name}
                </button>
              ))}
              {matches.exercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'exercise', id: ex.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Exercise · {ex.activityType} ({ex.date})
                </button>
              ))}
              {matches.lists.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openDetail({ kind: 'list', id: l.id });
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  List · {l.title}
                </button>
              ))}
              {matches.tags.map((tg) => (
                <button
                  key={tg.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    openPlannerTagsManager('all');
                  }}
                  className="w-full text-start rounded-xl border border-[var(--dl-border-soft)] px-3 py-2 text-xs text-[var(--dl-ink)] hover:bg-[var(--dl-primary-soft)]"
                >
                  Tag · #{tg.name}
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const AIPlannerModal: React.FC = () => null;
