import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Brain,
  Check,
  CheckCircle2,
  Lock,
  MessageSquarePlus,
  Mic,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { formatDigits, todayIso } from '../../core/calendar';
import { generateCoachInsights } from '../../core/planner';
import { proposeAdaptiveReschedule, type AdaptiveRescheduleProposal } from '../../core/scheduler';
import {
  buildPermittedAssistantContext,
  generateLocalAssistantReply,
} from '../../core/assistantEngine';
import type { AssistantDataAccess } from '../../schema/dayline';
import { DaylineCharacter, type DaylineCharacterState } from '../shared/BrandVisuals';

type AssistantSubTab = 'chat' | 'memory' | 'privacy';

export const AssistantView: React.FC = () => {
  const {
    store,
    authUser,
    authToken,
    createAssistantConversation,
    deleteAssistantConversation,
    addAssistantMessage,
    updateAssistantDataAccess,
    updateAssistantMemory,
    upsertAssistantMemoryNote,
    deleteAssistantMemoryNote,
    addAIDraft,
    approveAIDraftItem,
    rejectAIDraftItem,
    applyAdaptiveReschedule,
  } = useDayline();

  const [subTab, setSubTab] = useState<AssistantSubTab>('chat');
  const [selectedConvId, setSelectedConvId] = useState<string>('');
  const [inputText, setInputText] = useState('');
  const [busy, setBusy] = useState(false);
  const [charState, setCharState] = useState<DaylineCharacterState>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingReschedule, setPendingReschedule] = useState<AdaptiveRescheduleProposal | null>(null);

  // Voice recording refs (aligned with AIPlannerModal)
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  // Memory editor local fields
  const [newNoteLabel, setNewNoteLabel] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');

  const conversations = store?.preferences.assistantConversations ?? [];

  useEffect(() => {
    if (!store) return;
    if (conversations.length === 0) {
      const id = createAssistantConversation(store.preferences.language === 'fa' ? 'گفتگوی امروز' : 'Daily Check-in');
      if (id) setSelectedConvId(id);
    } else if (!conversations.some((c) => c.id === selectedConvId)) {
      setSelectedConvId(conversations[0].id);
    }
  }, [store, conversations, selectedConvId, createAssistantConversation]);

  useEffect(() => {
    return () => {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const lang = store?.preferences.language ?? 'en';
  const today = todayIso();

  const coachInsights = useMemo(
    () => (store ? generateCoachInsights(store, today, lang) : []),
    [store, today, lang]
  );

  if (!store) return null;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const activeConv = conversations.find((c) => c.id === selectedConvId) ?? conversations[0];
  const access = store.preferences.assistantDataAccess;
  const memory = store.preferences.assistantMemory;

  const quickActions = [
    {
      id: 'plan_day',
      label: isFa ? 'برنامه‌ریزی امروز' : 'Plan my day',
      prompt: isFa ? 'کارهای امروز را با حفظ کلاس‌ها و استراحت بچین' : 'Plan my day cleanly around protected blocks',
    },
    {
      id: 'plan_week',
      label: isFa ? 'مرور و چیدمان هفته' : 'Plan my week',
      prompt: isFa ? 'پیشنهاد اولویت‌بندی برای این هفته بده' : 'Organize my weekly priorities and upcoming deadlines',
    },
    {
      id: 'lighter_day',
      label: isFa ? 'سبک‌تر کردن امروز' : 'Lighter day',
      mode: 'lighter_day' as const,
      prompt: isFa ? 'امروز فشار کاری زیاد است؛ روزم را سبک‌تر کن' : 'Make today a lighter day without touching protected items',
    },
    {
      id: 'behind',
      label: isFa ? 'عقب‌افتادگی از برنامه' : 'Behind schedule',
      mode: 'behind_schedule' as const,
      prompt: isFa ? 'از برنامه عقب افتاده‌ام؛ باقی روز را بازتنظیم کن' : 'I am behind schedule — rebalance the rest of today',
    },
    {
      id: 'overdue',
      label: isFa ? 'پاک‌سازی معوق‌ها' : 'Overdue cleanup',
      mode: 'overdue_cleanup' as const,
      prompt: isFa ? 'کارهای عقب‌افتاده را بررسی و جابه‌جا کن' : 'Clean up overdue tasks cleanly',
    },
    {
      id: 'prioritize',
      label: isFa ? 'اولویت‌بندی امروز' : 'Prioritize today',
      prompt: isFa ? 'مهم‌ترین اولویت‌های امروز کدام‌ها هستند؟' : 'What should I prioritize first today?',
    },
    {
      id: 'goals',
      label: isFa ? 'شکستن اهداف' : 'Break down goals',
      prompt: isFa ? 'اهداف و پروژه‌های فعالم را به قدم‌های کوچک بشکن' : 'Break down my active projects and goals into actionable steps',
    },
    {
      id: 'review',
      label: isFa ? 'تحلیل عملکرد' : 'Review performance',
      prompt: isFa ? 'عملکرد دو هفته اخیر و پایبندی عادت‌ها را تحلیل کن' : 'Review my recent completion rate, focus and habits',
    },
  ];

  const handleToggleMic = async () => {
    setErrorMsg('');
    if (recording) {
      setRecording(false);
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined' && authUser) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        chunksRef.current = [];
        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((tr) => tr.stop());
          streamRef.current = null;
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          chunksRef.current = [];
          if (blob.size === 0) return;

          setTranscribing(true);
          try {
            const reader = new FileReader();
            const base64: string = await new Promise((resolve, reject) => {
              reader.onerror = () => reject(new Error('read_failed'));
              reader.onload = () => {
                const resStr = String(reader.result || '');
                const commaIdx = resStr.indexOf(',');
                resolve(commaIdx >= 0 ? resStr.slice(commaIdx + 1) : resStr);
              };
              reader.readAsDataURL(blob);
            });
            const resp = await fetch('/api/ai/transcribe', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'Dayline',
                ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
              },
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: blob.type || 'audio/webm',
                languageHint: lang,
              }),
            });
            const data = await resp.json();
            const txt = data.transcript || data.text;
            if (resp.ok && txt) {
              setInputText((prev) => (prev.trim() ? `${prev.trim()} ${txt}` : txt));
            } else {
              setErrorMsg(data.error || (isFa ? 'تبدیل گفتار انجام نشد.' : 'Voice transcription failed.'));
            }
          } catch {
            setErrorMsg(isFa ? 'خطا در تبدیل گفتار.' : 'Voice transcription error.');
          } finally {
            setTranscribing(false);
          }
        };
        recorder.start();
        setRecording(true);
        return;
      } catch {
        // fall through to Web Speech API
      }
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = isFa ? 'fa-IR' : 'en-US';
        rec.interimResults = false;
        rec.onresult = (ev) => {
          const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
          if (transcript) setInputText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
        };
        rec.onerror = () => {
          setErrorMsg(isFa ? 'میکروفون در دسترس نیست.' : 'Microphone unavailable.');
          setRecording(false);
        };
        rec.onend = () => setRecording(false);
        speechRecRef.current = rec;
        rec.start();
        setRecording(true);
        return;
      } catch {
        // ignore
      }
    }
    setErrorMsg(isFa ? 'ورودی صوتی در این مرورگر در دسترس نیست.' : 'Voice input is unavailable in this browser.');
  };

  const runPrompt = async (
    rawPrompt: string,
    explicitAdaptiveMode?: 'lighter_day' | 'behind_schedule' | 'overdue_cleanup'
  ) => {
    const prompt = rawPrompt.trim();
    if (!prompt || busy) return;
    setErrorMsg('');

    let convId = activeConv?.id;
    if (!convId) {
      convId = createAssistantConversation(prompt.slice(0, 32));
    }
    addAssistantMessage(convId, { role: 'user', content: prompt });
    setInputText('');
    setBusy(true);
    setCharState('thinking');

    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    try {
      // Explicit adaptive reschedule modes ALWAYS compute deterministic conflict-safe draft preview
      if (explicitAdaptiveMode) {
        const proposal = proposeAdaptiveReschedule({
          mode: explicitAdaptiveMode,
          dateIso: today,
          nowHHMM,
          tasks: store.tasks,
          classes: store.classes,
          classExceptions: store.classExceptions,
          medications: store.medications,
          medicationLogs: store.medicationLogs,
          preferences: store.preferences,
        });
        setPendingReschedule(proposal);
        addAssistantMessage(convId, {
          role: 'assistant',
          content:
            proposal.changes.length > 0
              ? `${proposal.summary}\n\n${proposal.changes.map((c) => `• ${c.title} — ${c.reason}`).join('\n')}`
              : proposal.summary,
          source: 'local_planner',
        });
        setCharState(proposal.changes.length > 0 ? 'planning' : 'idle');
        setBusy(false);
        return;
      }

      // If authenticated and online, call Gemini /api/ai/chat with strictly permitted context
      if (authUser && navigator.onLine) {
        try {
          const permittedContext = buildPermittedAssistantContext(store, today);
          const history = (activeConv?.messages ?? []).slice(-8).map((m) => ({
            role: m.role,
            text: m.content,
          }));
          const resp = await fetch('/api/ai/chat', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Dayline',
              ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
            },
            body: JSON.stringify({
              message: prompt,
              language: lang,
              history,
              permittedContext,
            }),
          });
          if (resp.ok) {
            const data = (await resp.json()) as {
              reply?: string;
              draft?: Parameters<typeof addAIDraft>[0];
            };
            if (data.draft) {
              addAIDraft(data.draft);
            }
            addAssistantMessage(convId, {
              role: 'assistant',
              content: data.reply || (isFa ? 'پاسخ دریافت شد.' : 'Response ready.'),
              source: 'gemini',
            });
            setCharState('success');
            setBusy(false);
            return;
          }
        } catch {
          // Gracefully fall back to local engine
        }
      }

      // Local deterministic Assistant intelligence (works offline & guest mode)
      const localRes = generateLocalAssistantReply(prompt, store, today, nowHHMM);
      if (localRes.draft) {
        addAIDraft(localRes.draft);
      }
      addAssistantMessage(convId, {
        role: 'assistant',
        content: localRes.reply,
        source: 'local_planner',
      });
      setCharState(localRes.draft ? 'planning' : 'success');
    } finally {
      setBusy(false);
    }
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
    { key: 'goals', labelEn: 'Plans & Seasons', labelFa: 'برنامه‌ها و فصول' },
    { key: 'habits', labelEn: 'Habits & Streaks', labelFa: 'عادت‌ها و پیوستگی' },
    { key: 'focus', labelEn: 'Focus Sessions', labelFa: 'جلسات تمرکز' },
    { key: 'analytics', labelEn: 'Productivity Analytics', labelFa: 'تحلیل عملکرد' },
    { key: 'health', labelEn: 'Health & Medications (Off by default)', labelFa: 'سلامت و داروها (پیش‌فرض خاموش)', sensitive: true },
    { key: 'finance', labelEn: 'Finance & Budgets (Off by default)', labelFa: 'امور مالی و بودجه (پیش‌فرض خاموش)', sensitive: true },
  ];

  const pendingDrafts = store.aiDrafts.filter((d) => d.status === 'pending' || d.status === 'partially_applied');

  return (
    <div className="space-y-5" data-testid="assistant-view">
      {/* Header card with DaylineCharacter & Sub-tab switcher */}
      <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <DaylineCharacter state={charState} size={58} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--dl-ink)]">
                  {isFa ? 'دستیار هوشمند دِی‌لاین' : 'Dayline Assistant'}
                </h1>
                <span className="text-[11px] font-medium text-[var(--dl-primary-text)]">
                  {authUser ? (isFa ? 'ابری + محلی' : 'Gemini + Local') : isFa ? 'حالت محلی' : 'Local Engine'}
                </span>
              </div>
              <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
                {isFa
                  ? 'برنامه‌ریزی تطبیقی، بازتنظیم بدون دست‌زدن به موارد محافظت‌شده، و کنترل دقیق حریم خصوصی'
                  : 'Adaptive scheduling, Coach insights, editable memory, and strict privacy permissions.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[var(--dl-surface-muted)] p-1">
            {(
              [
                { id: 'chat', label: isFa ? 'گفتگو و چیدمان' : 'Chat & Plan', icon: Sparkles },
                { id: 'memory', label: isFa ? 'حافظه' : 'Memory', icon: Brain },
                { id: 'privacy', label: isFa ? 'حریم خصوصی' : 'Privacy', icon: ShieldCheck },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    subTab === tab.id
                      ? 'bg-[var(--dl-surface)] text-[var(--dl-ink)] font-semibold shadow-xs'
                      : 'text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {subTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left column: Conversations + Coach insights */}
          <div className="lg:col-span-4 space-y-4">
            {/* Conversations */}
            <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dl-ink-muted)]">
                  {isFa ? 'گفتگوها' : 'Conversations'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    const id = createAssistantConversation(isFa ? 'گفتگوی جدید' : 'New Conversation');
                    if (id) setSelectedConvId(id);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--dl-primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>{isFa ? 'جدید' : 'New'}</span>
                </button>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {conversations.map((conv) => (
                  <div
                    key={conv.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                      conv.id === activeConv?.id
                        ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)] font-semibold'
                        : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedConvId(conv.id)}
                      className="min-w-0 flex-1 text-start truncate"
                    >
                      {conv.title}
                    </button>
                    {conversations.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteAssistantConversation(conv.id)}
                        aria-label={isFa ? `حذف گفتگوی ${conv.title}` : `Delete conversation ${conv.title}`}
                        className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Consolidated Coach Insights */}
            <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[var(--dl-primary-text)]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dl-ink-muted)]">
                  {isFa ? 'نکات هوشمند دستیار' : 'Assistant Insights'}
                </h2>
              </div>
              {coachInsights.map((ins) => (
                <div
                  key={ins.id}
                  className={`rounded-xl border p-3 text-xs ${
                    ins.severity === 'warning'
                      ? 'border-[#E6BFB8] bg-[#FDF5F2] dark:border-[#5D3338] dark:bg-[#2A1A1E]'
                      : ins.severity === 'positive'
                        ? 'border-[#C6DFD4] bg-[#F2F8F5] dark:border-[#2E4D40] dark:bg-[#15241E]'
                        : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)]'
                  }`}
                >
                  <p className="font-semibold text-[var(--dl-ink)]">{ins.title}</p>
                  <p className="mt-0.5 text-[var(--dl-ink-muted)] leading-relaxed">{ins.message}</p>
                </div>
              ))}
            </section>
          </div>

          {/* Right column: Active chat + quick actions + adaptive preview */}
          <div className="lg:col-span-8 space-y-4">
            {/* Quick Action Chips */}
            <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-3.5">
              <p className="text-[11px] font-semibold text-[var(--dl-ink-muted)] mb-2">
                {isFa ? 'اقدام‌های سریع هوشمند' : 'Quick Assistant Actions'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {quickActions.map((qa) => (
                  <button
                    key={qa.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void runPrompt(qa.prompt, qa.mode)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink)] hover:border-[var(--dl-secondary)] hover:bg-[var(--dl-primary-soft)] hover:text-[var(--dl-primary-soft-ink)] transition-colors disabled:opacity-50"
                  >
                    <Wand2 className="w-3 h-3 text-[var(--dl-secondary)]" />
                    <span>{qa.label}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Adaptive Reschedule Draft Card */}
            {pendingReschedule && pendingReschedule.changes.length > 0 && (
              <section
                data-testid="adaptive-reschedule-card"
                className="rounded-2xl border border-[var(--dl-secondary)] bg-[var(--dl-primary-soft)]/50 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--dl-ink)]">
                      {isFa ? 'پیش‌نویس بازتنظیم تطبیقی' : 'Adaptive Reschedule Draft'}
                    </h3>
                    <p className="text-xs text-[var(--dl-ink-muted)]">{pendingReschedule.summary}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        applyAdaptiveReschedule(pendingReschedule.changes);
                        setPendingReschedule(null);
                        setCharState('success');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--dl-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isFa ? 'اعمال تغییرات' : 'Apply Changes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingReschedule(null)}
                      className="rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-1.5 text-xs font-medium text-[var(--dl-ink-muted)]"
                    >
                      {isFa ? 'رد' : 'Dismiss'}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {pendingReschedule.changes.map((ch) => (
                    <div
                      key={ch.taskId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--dl-ink)] truncate">{ch.title}</p>
                        <p className="text-[var(--dl-ink-muted)]">{ch.reason}</p>
                      </div>
                      <span className="font-mono-num text-[11px] font-medium text-[var(--dl-primary-text)]">
                        {ch.toDate ?? ''} {ch.proposedStartTime ? `${ch.proposedStartTime}–${ch.proposedEndTime ?? ''}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Pending AI Drafts from chat */}
            {pendingDrafts.map((draft) => (
              <section
                key={draft.id}
                className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5"
              >
                <p className="text-xs font-semibold text-[var(--dl-ink)]">{draft.summary}</p>
                {draft.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--dl-ink)]">{item.title}</p>
                      <p className="text-[var(--dl-ink-muted)]">
                        {item.startTime ? `${formatDigits(item.startTime, digits)} · ` : ''}
                        {item.reason}
                      </p>
                    </div>
                    {item.itemStatus === 'pending' ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => approveAIDraftItem(draft.id, item.id)}
                          className="rounded-lg bg-[var(--dl-success)] px-2.5 py-1 text-white font-medium"
                        >
                          {isFa ? 'تأیید' : 'Apply'}
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectAIDraftItem(draft.id, item.id)}
                          className="rounded-lg border border-[var(--dl-border)] px-2.5 py-1 text-[var(--dl-ink-muted)]"
                        >
                          {isFa ? 'رد' : 'Reject'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[var(--dl-ink-muted)]">
                        {item.itemStatus === 'approved' ? (isFa ? 'اعمال شد' : 'Applied') : isFa ? 'رد شد' : 'Rejected'}
                      </span>
                    )}
                  </div>
                ))}
              </section>
            ))}

            {/* Message Thread */}
            <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 flex flex-col gap-3">
              <div className="space-y-3 min-h-[240px] max-h-[420px] overflow-y-auto pe-1">
                {(!activeConv || activeConv.messages.length === 0) && (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-sm font-medium text-[var(--dl-ink)]">
                      {isFa
                        ? 'هر سوالی درباره برنامه‌ریزی امروز، جابه‌جایی کارها یا مرور عملکرد بپرسید.'
                        : 'Ask me to organize today, lighten your workload, or review recent habits & tasks.'}
                    </p>
                    <p className="text-xs text-[var(--dl-ink-muted)]">
                      {isFa
                        ? 'کلاس‌ها، داروها و ددلاین‌های قطعی همیشه محافظت‌شده باقی می‌مانند.'
                        : 'Protected blocks (classes, medications, hard deadlines) are always respected.'}
                    </p>
                  </div>
                )}

                {activeConv?.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                        msg.role === 'user'
                          ? 'bg-[var(--dl-accent)] text-[var(--dl-accent-ink)]'
                          : 'border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                      }`}
                    >
                      <p dir="auto">{msg.content}</p>
                      {msg.role === 'assistant' && msg.source && (
                        <span className="mt-1 block text-[10px] text-[var(--dl-ink-subtle)]">
                          {msg.source === 'gemini' ? 'Gemini AI' : isFa ? 'موتور هوشمند محلی' : 'Local Engine'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {errorMsg && (
                <p className="text-xs text-[var(--dl-danger)]">{errorMsg}</p>
              )}

              {/* Input composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runPrompt(inputText);
                }}
                className="flex items-center gap-2 border-t border-[var(--dl-border-soft)] pt-3"
              >
                <button
                  type="button"
                  onClick={() => void handleToggleMic()}
                  disabled={transcribing}
                  aria-label={isFa ? 'ورودی صوتی' : 'Voice input'}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    recording
                      ? 'border-[var(--dl-danger)] bg-[#FDF5F2] text-[var(--dl-danger)] animate-pulse'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]'
                  }`}
                >
                  {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  type="text"
                  dir="auto"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    transcribing
                      ? isFa ? 'در حال تبدیل گفتار...' : 'Transcribing...'
                      : isFa
                        ? 'پیام یا دستور برنامه‌ریزی بنویسید...'
                        : 'Ask to plan, prioritize, lighten today, or review...'
                  }
                  className="flex-1 min-w-0 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--dl-ink)] focus:border-[var(--dl-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !inputText.trim()}
                  aria-label={isFa ? 'ارسال پیام' : 'Send message'}
                  className="flex h-10 px-4 items-center justify-center gap-1.5 rounded-xl bg-[var(--dl-accent)] text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)] disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5 rtl:rotate-180" />
                  <span className="hidden sm:inline">{isFa ? 'ارسال' : 'Send'}</span>
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {subTab === 'memory' && (
        <section
          data-testid="assistant-memory-panel"
          className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-5"
        >
          <div>
            <h2 className="text-base font-bold text-[var(--dl-ink)]">
              {isFa ? 'حافظه ترجیحات و ریتم روزانه' : 'Assistant Memory & Preferences'}
            </h2>
            <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
              {isFa
                ? 'دستیار برای پیشنهادهای زمان‌بندی از این اطلاعات استفاده می‌کند. هر زمان می‌توانید آن‌ها را ویرایش یا حذف کنید.'
                : 'These preferences guide Assistant scheduling and advice. You can inspect, edit, or delete every item.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'ساعت بیداری' : 'Wake time'}
              </label>
              <input
                type="time"
                value={memory.wakeTime}
                onChange={(e) => updateAssistantMemory({ wakeTime: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'ساعت خواب' : 'Sleep time'}
              </label>
              <input
                type="time"
                value={memory.sleepTime}
                onChange={(e) => updateAssistantMemory({ sleepTime: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'ساعات کاری' : 'Work hours label'}
              </label>
              <input
                type="text"
                value={memory.workHoursLabel}
                onChange={(e) => updateAssistantMemory({ workHoursLabel: e.target.value })}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'اوج تمرکز' : 'Peak focus window'}
              </label>
              <select
                value={memory.peakFocusWindow}
                onChange={(e) =>
                  updateAssistantMemory({
                    peakFocusWindow: e.target.value as typeof memory.peakFocusWindow,
                  })
                }
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs min-h-[38px]"
              >
                <option value="morning">{isFa ? 'صبح' : 'Morning'}</option>
                <option value="midday">{isFa ? 'ظهر' : 'Midday'}</option>
                <option value="afternoon">{isFa ? 'بعدازظهر' : 'Afternoon'}</option>
                <option value="evening">{isFa ? 'شب' : 'Evening'}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'اهداف کوتاه‌مدت' : 'Short-term goals'}
              </label>
              <textarea
                rows={2}
                value={memory.shortTermGoals.join('\n')}
                onChange={(e) => updateAssistantMemory({ shortTermGoals: e.target.value.split('\n') })}
                placeholder={isFa ? 'تمرکزهای اصلی این ماه...' : 'Key targets for this sprint or month...'}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dl-ink-muted)] mb-1">
                {isFa ? 'اهداف بلندمدت' : 'Long-term goals'}
              </label>
              <textarea
                rows={2}
                value={memory.longTermGoals.join('\n')}
                onChange={(e) => updateAssistantMemory({ longTermGoals: e.target.value.split('\n') })}
                placeholder={isFa ? 'چشم‌انداز فصلی یا سالانه...' : 'Quarterly or annual direction...'}
                className="w-full rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Custom Memory Notes */}
          <div className="border-t border-[var(--dl-border-soft)] pt-4 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--dl-ink)]">
              {isFa ? 'یادداشت‌های ترجیحات و قوانین شخصی' : 'Custom Preference Notes'}
            </h3>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newNoteLabel}
                onChange={(e) => setNewNoteLabel(e.target.value)}
                placeholder={isFa ? 'برچسب (مثلاً محدودیت عصر)' : 'Label (e.g. Evening energy)'}
                className="sm:w-48 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                placeholder={isFa ? 'توضیح ترجیح...' : 'Preference detail...'}
                className="flex-1 min-w-[200px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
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
                className="rounded-xl bg-[var(--dl-accent)] px-4 py-2 text-xs font-semibold text-[var(--dl-accent-ink)] hover:bg-[var(--dl-accent-hover)]"
              >
                {isFa ? 'افزودن به حافظه' : 'Save Note'}
              </button>
            </div>

            <div className="space-y-2">
              {memory.notes.map((note) => (
                <div
                  key={note.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] px-3 py-2 text-xs"
                >
                  <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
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
                    aria-label={isFa ? `حذف یادداشت ${note.label}` : `Delete note ${note.label}`}
                    className="p-1.5 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {subTab === 'privacy' && (
        <section
          data-testid="assistant-privacy-panel"
          className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-5 space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary-soft-ink)]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--dl-ink)]">
                {isFa ? 'مجوزهای دسترسی داده دستیار' : 'Assistant Data Access & Privacy'}
              </h2>
              <p className="text-xs text-[var(--dl-ink-muted)] mt-0.5">
                {isFa
                  ? 'دستیار فقط به بخش‌هایی که شما فعال کنید دسترسی دارد. داده‌های سلامت و مالی به‌صورت پیش‌فرض خاموش هستند.'
                  : 'Only enabled modules are included in Assistant context. Sensitive Health and Finance records are OFF by default.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {permissionItems.map((item) => {
              const enabled = Boolean(access[item.key]);
              return (
                <label
                  key={item.key}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-xs cursor-pointer transition-colors ${
                    enabled
                      ? 'border-[var(--dl-primary)] bg-[var(--dl-primary-soft)]/60 text-[var(--dl-ink)]'
                      : 'border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink-muted)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {enabled && <CheckCircle2 className="w-4 h-4 text-[var(--dl-primary)] shrink-0" />}
                    <span className="font-medium">{isFa ? item.labelFa : item.labelEn}</span>
                  </div>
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
        </section>
      )}
    </div>
  );
};
