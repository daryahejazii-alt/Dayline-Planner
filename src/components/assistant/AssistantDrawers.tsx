import React, { useMemo, useState } from 'react';
import {
  Brain,
  Check,
  CheckCircle2,
  FileJson,
  Lock,
  MessageSquarePlus,
  Pencil,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { getTranslations } from '../../i18n/translations';
import type {
  AIDraft,
  AssistantBehaviorMode,
  AssistantDataAccess,
  AssistantResponseStyle,
  Priority,
} from '../../schema/dayline';
import { todayIso } from '../../core/calendar';

export type AssistantDrawerKind = 'history' | 'memory' | 'privacy' | 'settings' | 'import_json' | null;

interface AssistantDrawersProps {
  openDrawer: AssistantDrawerKind;
  onClose: () => void;
  activeConvId: string;
  onSelectConversation: (convId: string) => void;
  onNewConversation: () => void;
}

export const AssistantDrawers: React.FC<AssistantDrawersProps> = ({
  openDrawer,
  onClose,
  activeConvId,
  onSelectConversation,
  onNewConversation,
}) => {
  const {
    store,
    createAssistantConversation,
    renameAssistantConversation,
    deleteAssistantConversation,
    updateAssistantMemory,
    upsertAssistantMemoryNote,
    deleteAssistantMemoryNote,
    updateAssistantDataAccess,
    updateAssistantSettings,
    addAIDraft,
  } = useDayline();

  const [historyQuery, setHistoryQuery] = useState('');
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [newNoteLabel, setNewNoteLabel] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');
  const [jsonPaste, setJsonPaste] = useState('');
  const [jsonError, setJsonError] = useState('');

  const conversations = store?.preferences.assistantConversations ?? [];
  const filteredConvs = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, historyQuery]);

  if (!openDrawer || !store) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const tr = getTranslations(lang).assistant;
  const modalTr = getTranslations(lang).modals;
  const memory = store.preferences.assistantMemory;
  const access = store.preferences.assistantDataAccess;
  const settings = store.preferences.assistantSettings ?? {
    behaviorMode: 'on_demand',
    responseStyle: 'balanced',
    streamingEnabled: true,
    proactiveAlertsEnabled: true,
    autoSuggestMemoryUpdates: false,
  };

  const permissionItems: Array<{
    key: keyof AssistantDataAccess;
    labelEn: string;
    labelFa: string;
    sensitive?: boolean;
  }> = [
    { key: 'tasks', labelEn: 'Tasks & Subtasks', labelFa: 'تسک‌ها و زیرکارها' },
    { key: 'calendar', labelEn: 'Calendar & Classes', labelFa: 'تقویم و کلاس‌ها' },
    { key: 'projects', labelEn: 'Projects & Milestones', labelFa: 'پروژه‌ها و نقاط عطف' },
    { key: 'goals', labelEn: 'Plans & Seasons', labelFa: 'برنامه‌ها و فصل‌ها' },
    { key: 'habits', labelEn: 'Habits & Streaks', labelFa: 'عادت‌ها و پیوستگی' },
    { key: 'focus', labelEn: 'Focus Sessions', labelFa: 'جلسات تمرکز' },
    { key: 'analytics', labelEn: 'Productivity Analytics', labelFa: 'تحلیل عملکرد' },
    {
      key: 'health',
      labelEn: 'Health & Medications (Off by default)',
      labelFa: 'سلامت و داروها (پیش‌فرض خاموش)',
      sensitive: true,
    },
    {
      key: 'finance',
      labelEn: 'Finance & Budgets (Off by default)',
      labelFa: 'امور مالی و بودجه (پیش‌فرض خاموش)',
      sensitive: true,
    },
  ];

  const handleImportJson = () => {
    setJsonError('');
    try {
      const parsed = JSON.parse(jsonPaste);
      const rawItems = Array.isArray(parsed) ? parsed : parsed.items || parsed.tasks || [];
      if (!Array.isArray(rawItems) || rawItems.length === 0) {
        setJsonError(modalTr.aiJsonNoItems);
        return;
      }
      const today = todayIso();
      const draft: AIDraft = {
        id: `draft-json-${Date.now()}`,
        createdAt: new Date().toISOString(),
        summary: modalTr.aiJsonSummary,
        status: 'pending',
        items: rawItems.map((item: Record<string, unknown>, idx: number) => ({
          id: `json-item-${Date.now()}-${idx}`,
          action: 'create_task',
          title: String(item.title || modalTr.aiDefaultItemTitle(idx + 1)),
          scheduledDate: typeof item.scheduledDate === 'string' ? item.scheduledDate : today,
          startTime: typeof item.startTime === 'string' ? item.startTime : undefined,
          endTime: typeof item.endTime === 'string' ? item.endTime : undefined,
          estimatedMinutes: typeof item.estimatedMinutes === 'number' ? item.estimatedMinutes : 30,
          priority: (['none', 'low', 'medium', 'high', 'urgent'].includes(String(item.priority))
            ? item.priority
            : 'medium') as Priority,
          reason: String(item.reason || modalTr.aiDefaultJsonReason),
          itemStatus: 'pending',
        })),
      };
      addAIDraft(draft);
      setJsonPaste('');
      onClose();
    } catch {
      setJsonError(modalTr.aiJsonInvalid);
    }
  };

  const drawerMeta: Record<Exclude<AssistantDrawerKind, null>, { title: string; icon: React.ReactNode }> = {
    history: { title: tr.drawers.historyTitle, icon: <MessageSquarePlus className="w-4 h-4 text-[var(--dl-brand)]" /> },
    memory: { title: tr.drawers.memoryTitle, icon: <Brain className="w-4 h-4 text-[var(--dl-brand)]" /> },
    privacy: { title: tr.drawers.privacyTitle, icon: <ShieldCheck className="w-4 h-4 text-[var(--dl-brand)]" /> },
    settings: { title: tr.drawers.settingsTitle, icon: <SlidersHorizontal className="w-4 h-4 text-[var(--dl-brand)]" /> },
    import_json: { title: tr.drawers.importJsonTitle, icon: <FileJson className="w-4 h-4 text-[var(--dl-brand)]" /> },
  };

  const currentMeta = drawerMeta[openDrawer];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={currentMeta.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-t-[20px] sm:rounded-[18px] border border-[var(--dl-border)] bg-[var(--dl-surface)] shadow-2xl max-h-[86vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--dl-border-soft)] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {currentMeta.icon}
            <h2 className="text-sm font-bold text-[var(--dl-ink)] truncate">{currentMeta.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4">
          {openDrawer === 'history' && (
            <div className="space-y-3" data-testid="assistant-history-drawer">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--dl-ink-subtle)] absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder={tr.drawers.searchPlaceholder}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] ps-9 pe-3 py-2 text-xs text-[var(--dl-ink)] min-h-[42px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onNewConversation();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--dl-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] min-h-[42px]"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>{tr.newChatBtn}</span>
                </button>
              </div>

              {filteredConvs.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--dl-ink-muted)]">
                  {isFa ? 'گفتگویی یافت نشد.' : 'No matching conversations yet.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {filteredConvs.map((conv) => {
                    const isActive = conv.id === activeConvId;
                    const isEditing = editingConvId === conv.id;
                    return (
                      <div
                        key={conv.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition-colors ${
                          isActive
                            ? 'border-[var(--dl-brand)] bg-[var(--dl-primary-soft)]/70'
                            : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)]'
                        }`}
                      >
                        {isEditing ? (
                          <form
                            className="flex-1 flex items-center gap-1.5"
                            onSubmit={(e) => {
                              e.preventDefault();
                              renameAssistantConversation(conv.id, editingTitle);
                              setEditingConvId(null);
                            }}
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              className="flex-1 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 text-xs text-[var(--dl-ink)]"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-[var(--dl-accent)] px-2.5 py-1 text-xs font-semibold text-[var(--dl-accent-ink)]"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectConversation(conv.id);
                              onClose();
                            }}
                            className="min-w-0 flex-1 text-start"
                          >
                            <p className="text-xs font-semibold text-[var(--dl-ink)] truncate">{conv.title}</p>
                            <p className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5 tabular-nums">
                              {conv.messages.length} {isFa ? 'پیام' : 'messages'} · {conv.updatedAt.slice(0, 10)}
                            </p>
                          </button>
                        )}

                        <div className="flex items-center gap-1 shrink-0">
                          {!isEditing && (
                            <button
                              type="button"
                              aria-label={tr.drawers.renameAria}
                              onClick={() => {
                                setEditingConvId(conv.id);
                                setEditingTitle(conv.title);
                              }}
                              className="p-2 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={tr.drawers.deleteAria}
                            onClick={() => {
                              deleteAssistantConversation(conv.id);
                              if (conversations.length <= 1) {
                                createAssistantConversation(isFa ? 'گفتگوی جدید' : 'New Conversation');
                              }
                            }}
                            className="p-2 text-[var(--dl-ink-muted)] hover:text-[var(--dl-danger)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {openDrawer === 'memory' && (
            <div className="space-y-4" data-testid="assistant-memory-panel">
              <p className="text-xs text-[var(--dl-ink-muted)]">
                {isFa
                  ? 'دستیار برای پیشنهادهای زمان‌بندی از ریتم و ترجیحات شما استفاده می‌کند. همه موارد قابل ویرایش هستند.'
                  : 'Assistant tailors schedules around your rhythm and goals. Inspect, edit, or delete any item anytime.'}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'بیداری' : 'Wake'}
                  </label>
                  <input
                    type="time"
                    value={memory.wakeTime}
                    onChange={(e) => updateAssistantMemory({ wakeTime: e.target.value })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'خواب' : 'Sleep'}
                  </label>
                  <input
                    type="time"
                    value={memory.sleepTime}
                    onChange={(e) => updateAssistantMemory({ sleepTime: e.target.value })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'ساعات کاری' : 'Work hours'}
                  </label>
                  <input
                    type="text"
                    value={memory.workHoursLabel}
                    onChange={(e) => updateAssistantMemory({ workHoursLabel: e.target.value })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'اوج تمرکز' : 'Peak focus'}
                  </label>
                  <select
                    value={memory.peakFocusWindow}
                    onChange={(e) =>
                      updateAssistantMemory({
                        peakFocusWindow: e.target.value as typeof memory.peakFocusWindow,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 py-2 text-xs min-h-[40px]"
                  >
                    <option value="morning">{isFa ? 'صبح' : 'Morning'}</option>
                    <option value="midday">{isFa ? 'ظهر' : 'Midday'}</option>
                    <option value="afternoon">{isFa ? 'بعدازظهر' : 'Afternoon'}</option>
                    <option value="evening">{isFa ? 'شب' : 'Evening'}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'اهداف کوتاه‌مدت' : 'Short-term goals'}
                  </label>
                  <textarea
                    rows={2}
                    value={memory.shortTermGoals.join('\n')}
                    onChange={(e) => updateAssistantMemory({ shortTermGoals: e.target.value.split('\n').filter(Boolean) })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--dl-ink-muted)] mb-1">
                    {isFa ? 'اهداف بلندمدت' : 'Long-term goals'}
                  </label>
                  <textarea
                    rows={2}
                    value={memory.longTermGoals.join('\n')}
                    onChange={(e) => updateAssistantMemory({ longTermGoals: e.target.value.split('\n').filter(Boolean) })}
                    className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="border-t border-[var(--dl-border-soft)] pt-3 space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--dl-ink)]">
                  {isFa ? 'یادداشت‌های ترجیحات' : 'Custom Preference Notes'}
                </h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newNoteLabel}
                    onChange={(e) => setNewNoteLabel(e.target.value)}
                    placeholder={isFa ? 'برچسب' : 'Label'}
                    className="w-32 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={newNoteContent}
                    onChange={(e) => setNewNoteContent(e.target.value)}
                    placeholder={isFa ? 'توضیح ترجیح...' : 'Rule or preference...'}
                    className="flex-1 min-w-[160px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newNoteLabel.trim() || !newNoteContent.trim()) return;
                      upsertAssistantMemoryNote({
                        label: newNoteLabel.trim(),
                        content: newNoteContent.trim(),
                        enabled: true,
                      });
                      setNewNoteLabel('');
                      setNewNoteContent('');
                    }}
                    className="rounded-xl bg-[var(--dl-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] min-h-[38px]"
                  >
                    {isFa ? 'ذخیره' : 'Add'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  {memory.notes.map((note) => (
                    <div
                      key={note.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                    >
                      <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={note.enabled}
                          onChange={(e) =>
                            upsertAssistantMemoryNote({
                              id: note.id,
                              label: note.label,
                              content: note.content,
                              enabled: e.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-[var(--dl-primary)]"
                        />
                        <span className="font-semibold text-[var(--dl-ink)] shrink-0">{note.label}:</span>
                        <span className="text-[var(--dl-ink-muted)] truncate">{note.content}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => deleteAssistantMemoryNote(note.id)}
                        aria-label={isFa ? `حذف ${note.label}` : `Delete ${note.label}`}
                        className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {openDrawer === 'privacy' && (
            <div className="space-y-3" data-testid="assistant-privacy-panel">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]">
                  <Lock className="w-4 h-4" />
                </div>
                <p className="text-xs text-[var(--dl-ink-muted)] leading-relaxed">
                  {isFa
                    ? 'دستیار فقط به بخش‌های فعال دسترسی دارد. داده‌های سلامت و مالی به‌صورت پیش‌فرض خاموش هستند.'
                    : 'Only enabled modules are shared with the Assistant context. Sensitive Health and Finance records remain OFF by default.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {permissionItems.map((item) => {
                  const enabled = Boolean(access[item.key]);
                  return (
                    <label
                      key={item.key}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs cursor-pointer transition-colors min-h-[44px] ${
                        enabled
                          ? 'border-[var(--dl-brand)] bg-[var(--dl-primary-soft)]/50 text-[var(--dl-ink)]'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        {enabled && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--dl-brand)] shrink-0" />}
                        {isFa ? item.labelFa : item.labelEn}
                      </span>
                      <input
                        type="checkbox"
                        checked={enabled}
                        aria-label={isFa ? item.labelFa : item.labelEn}
                        onChange={(e) => updateAssistantDataAccess({ [item.key]: e.target.checked })}
                        className="h-4 w-4 accent-[var(--dl-primary)] shrink-0"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {openDrawer === 'settings' && (
            <div className="space-y-4" data-testid="assistant-settings-drawer">
              <div>
                <p className="text-xs font-semibold text-[var(--dl-ink)] mb-2">{tr.settings.behaviorModeLabel}</p>
                <div className="space-y-2">
                  {(
                    [
                      { id: 'on_demand', title: tr.settings.modeOnDemand, desc: tr.settings.modeOnDemandDesc },
                      { id: 'proactive', title: tr.settings.modeProactive, desc: tr.settings.modeProactiveDesc },
                      { id: 'adaptive', title: tr.settings.modeAdaptive, desc: tr.settings.modeAdaptiveDesc },
                    ] as Array<{ id: AssistantBehaviorMode; title: string; desc: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAssistantSettings({ behaviorMode: opt.id })}
                      className={`w-full text-start rounded-xl border px-3.5 py-2.5 transition-colors ${
                        settings.behaviorMode === opt.id
                          ? 'border-[var(--dl-brand)] bg-[var(--dl-primary-soft)]/50'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)]'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[var(--dl-ink)]">{opt.title}</p>
                      <p className="text-[11px] text-[var(--dl-ink-muted)] mt-0.5">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[var(--dl-ink)] mb-2">{tr.settings.responseStyleLabel}</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'concise', label: tr.settings.styleConcise },
                      { id: 'balanced', label: tr.settings.styleBalanced },
                      { id: 'detailed', label: tr.settings.styleDetailed },
                    ] as Array<{ id: AssistantResponseStyle; label: string }>
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => updateAssistantSettings({ responseStyle: st.id })}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors min-h-[42px] ${
                        settings.responseStyle === st.id
                          ? 'border-[var(--dl-brand)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
                          : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--dl-border-soft)] pt-3">
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-xs cursor-pointer min-h-[44px]">
                  <span className="font-medium text-[var(--dl-ink)]">{tr.settings.streamingLabel}</span>
                  <input
                    type="checkbox"
                    checked={settings.streamingEnabled}
                    onChange={(e) => updateAssistantSettings({ streamingEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[var(--dl-primary)]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-xs cursor-pointer min-h-[44px]">
                  <span className="font-medium text-[var(--dl-ink)]">{tr.settings.proactiveAlertsLabel}</span>
                  <input
                    type="checkbox"
                    checked={settings.proactiveAlertsEnabled}
                    onChange={(e) => updateAssistantSettings({ proactiveAlertsEnabled: e.target.checked })}
                    className="h-4 w-4 accent-[var(--dl-primary)]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-xs cursor-pointer min-h-[44px]">
                  <span className="font-medium text-[var(--dl-ink)]">{tr.settings.autoMemoryLabel}</span>
                  <input
                    type="checkbox"
                    checked={settings.autoSuggestMemoryUpdates}
                    onChange={(e) => updateAssistantSettings({ autoSuggestMemoryUpdates: e.target.checked })}
                    className="h-4 w-4 accent-[var(--dl-primary)]"
                  />
                </label>
              </div>
            </div>
          )}

          {openDrawer === 'import_json' && (
            <div className="space-y-3" data-testid="assistant-import-json-drawer">
              <p className="text-xs text-[var(--dl-ink-muted)]">{modalTr.aiJsonLabel}</p>
              <textarea
                rows={5}
                dir="ltr"
                value={jsonPaste}
                onChange={(e) => setJsonPaste(e.target.value)}
                placeholder='[{"title": "Prepare slides", "estimatedMinutes": 45, "priority": "high"}]'
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs font-mono text-[var(--dl-ink)]"
              />
              {jsonError && <p className="text-xs text-[var(--dl-danger)]">{jsonError}</p>}
              <button
                type="button"
                onClick={handleImportJson}
                className="rounded-xl bg-[var(--dl-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--dl-accent-ink)] min-h-[42px]"
              >
                {modalTr.aiPreviewJsonBtn}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
