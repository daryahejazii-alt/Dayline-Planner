import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  Compass,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { getTranslations } from '../../i18n/translations';
import type { AssistantAttachment } from '../../schema/dayline';

interface AssistantComposerProps {
  value: string;
  onChange: (val: string) => void;
  attachments: AssistantAttachment[];
  onAddAttachment: (att: AssistantAttachment) => void;
  onRemoveAttachment: (id: string) => void;
  onSubmit: () => void;
  onStop?: () => void;
  onToggleMic: () => void;
  recording: boolean;
  transcribing: boolean;
  streaming?: boolean;
  busy?: boolean;
  placeholder: string;
  showSparklePrefix?: boolean;
}

type PickerTab = 'task' | 'project' | 'plan' | 'habit' | 'class';

export const AssistantComposer: React.FC<AssistantComposerProps> = ({
  value,
  onChange,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  onSubmit,
  onStop,
  onToggleMic,
  recording,
  transcribing,
  streaming = false,
  busy = false,
  placeholder,
  showSparklePrefix = false,
}) => {
  const { store } = useDayline();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<PickerTab>('task');
  const [attachError, setAttachError] = useState('');
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const attachedIds = useMemo(
    () => new Set(attachments.map((a) => `${a.entityKind ?? a.kind}:${a.entityId ?? a.id}`)),
    [attachments]
  );

  const daylineItems = useMemo(() => {
    if (!store) return [];
    if (pickerTab === 'task') {
      return store.tasks
        .filter((t) => !t.deletedAt && !t.archivedAt && t.status === 'pending')
        .slice(0, 20)
        .map((t) => ({
          id: t.id,
          title: t.title,
          subtitle: t.scheduledDate ? `${t.scheduledDate}${t.startTime ? ` · ${t.startTime}` : ''}` : t.priority,
          textPreview: `Task "${t.title}" (${t.priority}, ${t.estimatedMinutes}m${t.scheduledDate ? `, date ${t.scheduledDate}` : ''})`,
        }));
    }
    if (pickerTab === 'project') {
      return store.projects
        .filter((p) => !p.deletedAt && p.status === 'active')
        .slice(0, 15)
        .map((p) => ({
          id: p.id,
          title: p.title,
          subtitle: p.deadline ? `${p.priority} · ${p.deadline}` : p.priority,
          textPreview: `Project "${p.title}" (${p.priority}${p.deadline ? `, due ${p.deadline}` : ''})`,
        }));
    }
    if (pickerTab === 'plan') {
      return store.plans
        .filter((p) => !p.deletedAt)
        .slice(0, 15)
        .map((p) => ({
          id: p.id,
          title: p.title,
          subtitle: `${p.level} · ${p.startDate}`,
          textPreview: `Plan "${p.title}" (${p.level}, ${p.startDate} to ${p.endDate})`,
        }));
    }
    if (pickerTab === 'habit') {
      return store.habits
        .filter((h) => !h.deletedAt && !h.archivedAt)
        .slice(0, 15)
        .map((h) => ({
          id: h.id,
          title: h.title,
          subtitle: `${h.frequency} · ${h.targetPerWeek}x/wk`,
          textPreview: `Habit "${h.title}" (${h.frequency}, ${h.targetPerWeek}x/week)`,
        }));
    }
    return store.classes
      .filter((c) => !c.deletedAt)
      .slice(0, 15)
      .map((c) => {
        const firstSession = c.sessions[0];
        const summary = firstSession
          ? `${firstSession.startTime}–${firstSession.endTime}${c.sessions.length > 1 ? ` (+${c.sessions.length - 1})` : ''}`
          : c.instructor || 'Class';
        const fullSchedule = c.sessions.map((s) => `${s.startTime}-${s.endTime}`).join(', ');
        return {
          id: c.id,
          title: c.title,
          subtitle: summary,
          textPreview: `Class "${c.title}" (${fullSchedule || summary})`,
        };
      });
  }, [store, pickerTab]);

  if (!store) return null;
  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const tr = getTranslations(lang).assistant;

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    setAttachError('');
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setAttachError(isFa ? 'فقط تصاویر PNG، JPG و WebP پشتیبانی می‌شوند.' : 'Only PNG, JPG, and WebP images are supported.');
      return;
    }
    if (file.size > 2_000_000) {
      setAttachError(isFa ? 'حجم تصویر باید کمتر از ۲ مگابایت باشد.' : 'Image size must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      onAddAttachment({
        id: `att-img-${Date.now()}`,
        kind: 'image',
        title: file.name,
        mimeType: file.type,
        dataUrl,
      });
      setPickerOpen(false);
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentFile = async (file: File | undefined) => {
    if (!file) return;
    setAttachError('');
    if (file.size > 2_000_000) {
      setAttachError(isFa ? 'حجم فایل باید کمتر از ۲ مگابایت باشد.' : 'File size must be under 2 MB.');
      return;
    }
    try {
      let textPreview = '';
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        textPreview = isFa
          ? `فایل PDF پیوست‌شده: ${file.name} (${Math.round(file.size / 1024)} KB)`
          : `Attached PDF document: ${file.name} (${Math.round(file.size / 1024)} KB)`;
      } else {
        const rawText = await file.text();
        textPreview = rawText.replace(/\s+/g, ' ').trim().slice(0, 1200);
      }
      onAddAttachment({
        id: `att-file-${Date.now()}`,
        kind: 'file',
        title: file.name,
        mimeType: file.type || 'text/plain',
        textPreview,
      });
      setPickerOpen(false);
    } catch {
      setAttachError(isFa ? 'خواندن فایل انجام نشد.' : 'Could not read file.');
    }
  };

  const canSend = Boolean(value.trim()) || attachments.length > 0;

  return (
    <div className="relative w-full space-y-2">
      {/* Attachment Picker Popover / Sheet */}
      {pickerOpen && (
        <div
          data-testid="assistant-attachment-picker"
          className="absolute bottom-full inset-x-0 mb-2 z-30 rounded-[18px] border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 shadow-xl space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[var(--dl-ink)]">{tr.attachMenu.title}</p>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="rounded-lg p-1.5 text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* File upload row */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="flex items-center gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[42px]"
            >
              <ImageIcon className="w-4 h-4 text-[var(--dl-brand)] shrink-0" />
              <span className="truncate">{tr.attachMenu.uploadImage}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-brand)] min-h-[42px]"
            >
              <Upload className="w-4 h-4 text-[var(--dl-brand)] shrink-0" />
              <span className="truncate">{tr.attachMenu.uploadFile}</span>
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                void handleImageFile(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.json,.pdf,text/plain,application/pdf"
              className="hidden"
              onChange={(e) => {
                void handleDocumentFile(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
          </div>

          {attachError && <p className="text-[11px] text-[var(--dl-danger)]">{attachError}</p>}

          {/* Dayline entity tabs */}
          <div className="space-y-2 border-t border-[var(--dl-border-soft)] pt-2.5">
            <p className="text-[11px] font-semibold text-[var(--dl-ink-muted)]">{tr.attachMenu.fromDayline}</p>
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {(
                [
                  { id: 'task', label: tr.attachMenu.tasksTab, icon: CheckSquare },
                  { id: 'project', label: tr.attachMenu.projectsTab, icon: FolderKanban },
                  { id: 'plan', label: tr.attachMenu.plansTab, icon: Compass },
                  { id: 'habit', label: tr.attachMenu.habitsTab, icon: BookOpen },
                  { id: 'class', label: tr.attachMenu.classesTab, icon: Calendar },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPickerTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors min-h-[34px] ${
                      pickerTab === tab.id
                        ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] font-semibold'
                        : 'text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1">
              {daylineItems.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--dl-ink-muted)]">{tr.attachMenu.nothingLeft}</p>
              ) : (
                daylineItems.map((it) => {
                  const already = attachedIds.has(`${pickerTab}:${it.id}`);
                  return (
                    <button
                      key={it.id}
                      type="button"
                      disabled={already}
                      onClick={() => {
                        onAddAttachment({
                          id: `att-${pickerTab}-${it.id}`,
                          kind: 'dayline_item',
                          entityKind: pickerTab,
                          entityId: it.id,
                          title: it.title,
                          subtitle: it.subtitle,
                          textPreview: it.textPreview,
                        });
                        setPickerOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-xs hover:bg-[var(--dl-surface-muted)] disabled:opacity-45"
                    >
                      <span className="font-medium text-[var(--dl-ink)] truncate">{it.title}</span>
                      <span className="text-[11px] text-[var(--dl-ink-muted)] shrink-0">{it.subtitle}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Selected attachment preview strip */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-1">
          {attachments.map((att) => (
            <span
              key={att.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 py-1 text-[11px] text-[var(--dl-ink)]"
            >
              {att.kind === 'image' ? (
                <ImageIcon className="w-3 h-3 text-[var(--dl-brand)] shrink-0" />
              ) : att.kind === 'file' ? (
                <FileText className="w-3 h-3 text-[var(--dl-brand)] shrink-0" />
              ) : (
                <Paperclip className="w-3 h-3 text-[var(--dl-brand)] shrink-0" />
              )}
              <span className="max-w-[140px] truncate font-medium">{att.title}</span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                aria-label={isFa ? `حذف پیوست ${att.title}` : `Remove attachment ${att.title}`}
                className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Main Composer Surface */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (streaming && onStop) {
            onStop();
          } else if (canSend && !busy) {
            onSubmit();
          }
        }}
        className="flex items-center gap-1.5 rounded-[22px] border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2 py-1.5 shadow-sm focus-within:border-[var(--dl-brand)] transition-colors"
      >
        <button
          type="button"
          onClick={() => setPickerOpen((o) => !o)}
          aria-label={tr.attachBtnAria}
          data-testid="assistant-attach-btn"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
            pickerOpen
              ? 'bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]'
              : 'text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]'
          }`}
        >
          <Plus className="w-4.5 h-4.5" />
        </button>

        {showSparklePrefix && !value && (
          <Sparkles className="w-4 h-4 text-[var(--dl-brand)] shrink-0 hidden sm:block" />
        )}

        <input
          type="text"
          dir="auto"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={
            transcribing
              ? isFa ? 'در حال تبدیل گفتار...' : 'Transcribing...'
              : placeholder
          }
          className="flex-1 min-w-0 bg-transparent px-1.5 py-2 text-sm text-[var(--dl-ink)] placeholder:text-[var(--dl-ink-subtle)] focus:outline-none"
        />

        <button
          type="button"
          onClick={onToggleMic}
          disabled={transcribing}
          aria-label={tr.micBtnAria}
          data-testid="assistant-mic-btn"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
            recording
              ? 'bg-[#FDF5F2] text-[var(--dl-danger)] dark:bg-[#3A2322]'
              : 'text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]'
          }`}
        >
          {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
        </button>

        {streaming && onStop ? (
          <button
            type="submit"
            aria-label={tr.stopBtnLabel}
            data-testid="assistant-stop-btn"
            className="flex h-10 px-3.5 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--dl-surface-muted)] text-xs font-semibold text-[var(--dl-ink)] hover:opacity-90"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>{tr.stopBtnLabel}</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={busy || !canSend}
            aria-label={tr.sendBtnAria}
            data-testid="assistant-send-btn"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] disabled:opacity-40 transition-opacity"
          >
            <Send className="w-4 h-4 rtl:rotate-180" />
          </button>
        )}
      </form>
    </div>
  );
};
