import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Bot,
  MessageSquarePlus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useDayline } from '../../state/DaylineContext';
import { todayIso } from '../../core/calendar';
import { generateCoachInsights } from '../../core/planner';
import { proposeAdaptiveReschedule } from '../../core/scheduler';
import {
  buildAdjustedDayBlocksFromDraft,
  buildCompactAssistantContextText,
  generateLocalAssistantReply,
  validateAdjustedDayPlan,
} from '../../core/assistantEngine';
import type {
  AIDraft,
  AssistantAdjustedBlock,
  AssistantAttachment,
  AssistantStructuredCard,
} from '../../schema/dayline';
import { getTranslations } from '../../i18n/translations';
import { AssistantHome } from '../assistant/AssistantHome';
import { AssistantConversationView } from '../assistant/AssistantConversation';
import { AdjustedDayView } from '../assistant/AdjustedDayView';
import { AssistantDrawers, type AssistantDrawerKind } from '../assistant/AssistantDrawers';

export const AssistantView: React.FC = () => {
  const {
    store,
    authUser,
    authToken,
    assistantScreenMode,
    setAssistantScreenMode,
    assistantActiveConvId,
    setAssistantActiveConvId,
    assistantLaunchContext,
    clearAssistantLaunchContext,
    createAssistantConversation,
    deleteAssistantConversation,
    addAssistantMessage,
    addAIDraft,
    applyAdjustedDayPlan,
  } = useDayline();

  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<AssistantAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [openDrawer, setOpenDrawer] = useState<AssistantDrawerKind>(null);

  // Expanded Adjusted Day editor target
  const [editorState, setEditorState] = useState<{
    card: AssistantStructuredCard;
    msgId: string;
    blocks: AssistantAdjustedBlock[];
  } | null>(null);

  // Voice recording refs
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const conversations = store?.preferences.assistantConversations ?? [];

  useEffect(() => {
    if (!store) return;
    if (conversations.length === 0) {
      const id = createAssistantConversation(store.preferences.language === 'fa' ? 'گفتگوی امروز' : 'Daily Planning');
      if (id) setAssistantActiveConvId(id);
    } else if (!conversations.some((c) => c.id === assistantActiveConvId)) {
      setAssistantActiveConvId(conversations[0].id);
    }
  }, [store, conversations, assistantActiveConvId, createAssistantConversation, setAssistantActiveConvId]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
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
  const tr = getTranslations(lang).assistant;

  const coachInsights = useMemo(
    () => (store ? generateCoachInsights(store, today, lang) : []),
    [store, today, lang]
  );

  // Consume external handoff context triggered from Today / Plan / Calendar
  useEffect(() => {
    if (!store || !assistantLaunchContext) return;
    const ctx = assistantLaunchContext;
    clearAssistantLaunchContext();
    if (ctx.attachments && ctx.attachments.length > 0) {
      setAttachments((prev) => [...prev, ...ctx.attachments!].slice(0, 5));
    }
    if (ctx.autoRun && ctx.prompt) {
      void runPrompt(ctx.prompt, ctx.quickActionId, ctx.mode, ctx.attachments);
    } else if (ctx.prompt) {
      setInputText(ctx.prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assistantLaunchContext, store]);

  if (!store) return null;
  const isFa = lang === 'fa';
  const activeConv = conversations.find((c) => c.id === assistantActiveConvId) ?? conversations[0];
  const assistantSettings = store.preferences.assistantSettings ?? {
    behaviorMode: 'on_demand',
    responseStyle: 'balanced',
    streamingEnabled: true,
    proactiveAlertsEnabled: true,
    autoSuggestMemoryUpdates: false,
  };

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

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined' && navigator.onLine) {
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
          stream.getTracks().forEach((trItem) => trItem.stop());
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
        // Fall through to Web Speech API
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

  const runLocalFallback = (convId: string, prompt: string, nowHHMM: string) => {
    const localRes = generateLocalAssistantReply(prompt, store, today, nowHHMM);
    if (localRes.draft) {
      addAIDraft(localRes.draft);
    }
    addAssistantMessage(convId, {
      role: 'assistant',
      content: localRes.reply,
      draftId: localRes.draft?.id,
      structuredCard: localRes.structuredCard,
      source: 'local_planner',
      status: 'done',
    });
  };

  const runPrompt = async (
    overridePrompt?: string,
    actionMode?: string,
    explicitAdaptiveMode?: 'lighter_day' | 'behind_schedule' | 'overdue_cleanup',
    overrideAttachments?: AssistantAttachment[]
  ) => {
    const prompt = (overridePrompt ?? inputText).trim() ||
      (overrideAttachments?.length || attachments.length
        ? isFa
          ? 'لطفاً این موارد پیوست‌شده را در برنامه‌ریزی تحلیل کن.'
          : 'Please analyze and help plan around these attached items.'
        : '');
    if (!prompt || busy || isStreaming) return;

    const currentAtts = overrideAttachments ?? attachments;
    setErrorMsg('');

    let convId = activeConv?.id;
    if (!convId) {
      convId = createAssistantConversation(prompt.slice(0, 36));
    }
    setAssistantActiveConvId(convId);
    setAssistantScreenMode('conversation');

    addAssistantMessage(convId, {
      role: 'user',
      content: prompt,
      attachments: currentAtts.length > 0 ? currentAtts : undefined,
      status: 'done',
    });
    if (!overridePrompt) setInputText('');
    if (!overrideAttachments) setAttachments([]);

    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    // Deterministic adaptive reschedule actions build a rich Your Adjusted Day card immediately
    if (explicitAdaptiveMode) {
      setBusy(true);
      try {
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

        if (proposal.changes.length === 0) {
          addAssistantMessage(convId, {
            role: 'assistant',
            content: proposal.summary,
            structuredCard: {
              kind: 'workload_summary',
              title: isFa ? 'برنامه امروز متعادل است' : 'Today looks balanced',
              subtitle: proposal.summary,
              dateIso: today,
            },
            source: 'local_planner',
            status: 'done',
          });
        } else {
          const draft: AIDraft = {
            id: `draft-reorg-${Date.now()}`,
            createdAt: new Date().toISOString(),
            summary: proposal.summary,
            status: 'pending',
            items: proposal.changes.map((c, idx) => ({
              id: `reorg-it-${Date.now()}-${idx}`,
              action: 'schedule_task',
              targetTaskId: c.taskId,
              title: c.title,
              scheduledDate: c.toDate ?? today,
              startTime: c.proposedStartTime ?? undefined,
              endTime: c.proposedEndTime ?? undefined,
              reason: c.reason,
              itemStatus: 'pending',
            })),
          };
          addAIDraft(draft);
          const adjustedBlocks = buildAdjustedDayBlocksFromDraft(draft, store, today);
          const val = validateAdjustedDayPlan(adjustedBlocks, store, today);
          addAssistantMessage(convId, {
            role: 'assistant',
            content: proposal.summary,
            draftId: draft.id,
            structuredCard: {
              kind: 'adjusted_day',
              title: tr.adjustedDayTitle,
              subtitle: proposal.summary,
              draftId: draft.id,
              dateIso: today,
              focusedMinutes: val.focusedMinutes,
              breakFlexibleMinutes: val.breakFlexibleMinutes,
              adjustedBlocks,
            },
            source: 'local_planner',
            status: 'done',
          });
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Online -> Call Gemini Streaming (or non-streaming /api/ai/chat if streaming disabled)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      const { contextSummary, protectedIds } = buildCompactAssistantContextText(
        store,
        today,
        currentAtts,
        nowHHMM
      );
      const history = (activeConv?.messages ?? []).slice(-8).map((m) => ({
        role: m.role,
        text: m.content,
      }));
      const payload = {
        message: prompt,
        language: lang,
        contextSummary,
        permittedContext: { tasks: { protectedIds } },
        history,
        attachments: currentAtts.slice(0, 5),
        behaviorMode: assistantSettings.behaviorMode,
        responseStyle: assistantSettings.responseStyle,
        actionMode,
      };

      if (assistantSettings.streamingEnabled) {
        const controller = new AbortController();
        abortControllerRef.current = controller;
        setIsStreaming(true);
        setStreamingText('');
        let accText = '';

        try {
          const resp = await fetch('/api/ai/chat/stream', {
            method: 'POST',
            credentials: 'include',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Dayline',
              ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
            },
            body: JSON.stringify(payload),
          });

          if (resp.ok && resp.body) {
            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let sseBuf = '';
            let finalDone = false;

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              sseBuf += decoder.decode(value, { stream: true });
              const frames = sseBuf.split('\n\n');
              sseBuf = frames.pop() ?? '';

              for (const frame of frames) {
                const line = frame
                  .split('\n')
                  .find((l) => l.startsWith('data:'));
                if (!line) continue;
                const rawJson = line.slice(5).trim();
                if (!rawJson) continue;
                try {
                  const ev = JSON.parse(rawJson) as {
                    type?: string;
                    text?: string;
                    reply?: string;
                    error?: string;
                    draft?: AIDraft;
                    structuredCard?: AssistantStructuredCard;
                  };
                  if (ev.type === 'delta' && ev.text) {
                    accText += ev.text;
                    setStreamingText(accText);
                  } else if (ev.type === 'final') {
                    finalDone = true;
                    if (ev.draft) addAIDraft(ev.draft);
                    addAssistantMessage(convId, {
                      role: 'assistant',
                      content: ev.reply || accText || (isFa ? 'پاسخ آماده شد.' : 'Ready.'),
                      draftId: ev.draft?.id,
                      structuredCard: ev.structuredCard,
                      source: 'gemini',
                      status: 'done',
                    });
                  } else if (ev.type === 'error') {
                    throw new Error(ev.error || 'stream_error');
                  }
                } catch (parseErr) {
                  if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
                    throw parseErr;
                  }
                }
              }
            }

            if (!finalDone && accText.trim()) {
              addAssistantMessage(convId, {
                role: 'assistant',
                content: accText.trim(),
                source: 'gemini',
                status: 'done',
              });
            }
            setIsStreaming(false);
            setStreamingText('');
            abortControllerRef.current = null;
            return;
          }
        } catch (err) {
          setIsStreaming(false);
          abortControllerRef.current = null;
          if ((err as Error)?.name === 'AbortError') {
            if (accText.trim()) {
              addAssistantMessage(convId, {
                role: 'assistant',
                content: accText.trim(),
                source: 'gemini',
                status: 'done',
              });
            }
            setStreamingText('');
            return;
          }
          setStreamingText('');
        }
      } else {
        setBusy(true);
        try {
          const resp = await fetch('/api/ai/chat', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Dayline',
              ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
            },
            body: JSON.stringify(payload),
          });
          if (resp.ok) {
            const data = (await resp.json()) as {
              reply?: string;
              draft?: AIDraft;
              structuredCard?: AssistantStructuredCard;
            };
            if (data.draft) addAIDraft(data.draft);
            addAssistantMessage(convId, {
              role: 'assistant',
              content: data.reply || (isFa ? 'پاسخ دریافت شد.' : 'Response ready.'),
              draftId: data.draft?.id,
              structuredCard: data.structuredCard,
              source: 'gemini',
              status: 'done',
            });
            setBusy(false);
            return;
          }
        } catch {
          // fall back seamlessly to local deterministic engine
        } finally {
          setBusy(false);
        }
      }
    }

    // Offline / guest / fallback deterministic engine (100% functional locally)
    setBusy(true);
    try {
      runLocalFallback(convId, prompt, nowHHMM);
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = (assistantMsgIndex: number) => {
    if (!activeConv) return;
    const prevUserMsg = [...activeConv.messages.slice(0, assistantMsgIndex)]
      .reverse()
      .find((m) => m.role === 'user');
    if (prevUserMsg) {
      void runPrompt(prevUserMsg.content, undefined, undefined, prevUserMsg.attachments);
    }
  };

  const handleOpenAdjustedDay = (card: AssistantStructuredCard, msgId: string) => {
    const blocks = card.adjustedBlocks ?? [];
    setEditorState({ card, msgId, blocks });
    setAssistantScreenMode('adjusted_day');
  };

  const handleApplyFromCardOrEditor = (
    blocks: AssistantAdjustedBlock[],
    card: AssistantStructuredCard,
    msgId: string
  ) => {
    applyAdjustedDayPlan(blocks, card.dateIso || today, {
      draftId: card.draftId,
      conversationId: activeConv?.id,
      messageId: msgId,
    });
    if (assistantScreenMode === 'adjusted_day') {
      setEditorState(null);
      setAssistantScreenMode('conversation');
    }
  };

  const handleNewChat = () => {
    const id = createAssistantConversation(isFa ? 'گفتگوی جدید' : 'New Conversation');
    if (id) setAssistantActiveConvId(id);
    setErrorMsg('');
    setInputText('');
    setAttachments([]);
    setAssistantScreenMode('home');
  };

  return (
    <div data-testid="assistant-view" className="lg:grid lg:grid-cols-12 lg:gap-6 items-start">
      {/* Desktop Workspace Rail (visible on lg+, keeps desktop airy and balanced) */}
      <aside className="hidden lg:flex lg:col-span-4 flex-col gap-4 sticky top-6">
        <section className="rounded-[18px] border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dl-ink-muted)]">
              {tr.drawers.historyTitle}
            </h2>
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--dl-primary-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--dl-primary-soft-ink)] hover:opacity-90"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>{tr.newChatBtn}</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {conversations.map((conv) => {
              const active = conv.id === activeConv?.id && assistantScreenMode !== 'home';
              return (
                <div
                  key={conv.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                    active
                      ? 'border-[var(--dl-brand)] bg-[var(--dl-primary-soft)]/70 text-[var(--dl-ink)] font-semibold'
                      : 'border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] text-[var(--dl-ink)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAssistantActiveConvId(conv.id);
                      setAssistantScreenMode(conv.messages.length > 0 ? 'conversation' : 'home');
                    }}
                    className="min-w-0 flex-1 text-start truncate py-0.5"
                  >
                    {conv.title}
                  </button>
                  {conversations.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteAssistantConversation(conv.id)}
                      aria-label={tr.drawers.deleteAria}
                      className="p-1 text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Insights summary card */}
        <section className="rounded-[18px] border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[var(--dl-brand)]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dl-ink-muted)]">
              {isFa ? 'نمای سریع ظرفیت' : 'Workspace Signals'}
            </h2>
          </div>
          {coachInsights.slice(0, 3).map((ins) => (
            <div
              key={ins.id}
              className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 text-xs space-y-0.5"
            >
              <p className="font-semibold text-[var(--dl-ink)]">{ins.title}</p>
              <p className="text-[var(--dl-ink-muted)] leading-relaxed">{ins.message}</p>
            </div>
          ))}
        </section>

        {/* Quick Memory / Privacy / Settings links */}
        <section className="rounded-[18px] border border-[var(--dl-border)] bg-[var(--dl-surface)] p-2 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setOpenDrawer('memory')}
            className="flex flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-medium text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
          >
            <Brain className="w-4 h-4 text-[var(--dl-brand)]" />
            <span>{isFa ? 'حافظه' : 'Memory'}</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenDrawer('privacy')}
            className="flex flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-medium text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
          >
            <ShieldCheck className="w-4 h-4 text-[var(--dl-brand)]" />
            <span>{isFa ? 'حریم' : 'Privacy'}</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenDrawer('settings')}
            className="flex flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-medium text-[var(--dl-ink-muted)] hover:bg-[var(--dl-surface-muted)] hover:text-[var(--dl-ink)]"
          >
            <SlidersHorizontal className="w-4 h-4 text-[var(--dl-brand)]" />
            <span>{isFa ? 'تنظیمات' : 'Controls'}</span>
          </button>
        </section>
      </aside>

      {/* Main Active Assistant Stage (Home <-> Conversation <-> Adjusted Day) */}
      <div className="lg:col-span-8 min-w-0">
        {assistantScreenMode === 'adjusted_day' && editorState ? (
          <AdjustedDayView
            card={editorState.card}
            initialBlocks={editorState.blocks}
            onBack={() => {
              setEditorState(null);
              setAssistantScreenMode('conversation');
            }}
            onApply={(editedBlocks) =>
              handleApplyFromCardOrEditor(editedBlocks, editorState.card, editorState.msgId)
            }
          />
        ) : assistantScreenMode === 'conversation' && activeConv ? (
          <AssistantConversationView
            conversation={activeConv}
            inputText={inputText}
            onInputChange={setInputText}
            attachments={attachments}
            onAddAttachment={(att) => setAttachments((prev) => [...prev, att].slice(0, 5))}
            onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
            streamingText={streamingText}
            isStreaming={isStreaming}
            busy={busy}
            errorMsg={errorMsg}
            recording={recording}
            transcribing={transcribing}
            onBackToHome={() => setAssistantScreenMode('home')}
            onSubmitPrompt={(p) => void runPrompt(p)}
            onRegenerate={handleRegenerate}
            onStopStreaming={() => abortControllerRef.current?.abort()}
            onToggleMic={() => void handleToggleMic()}
            onOpenAdjustedDay={handleOpenAdjustedDay}
            onApplyAdjustedCard={handleApplyFromCardOrEditor}
            onOpenDrawer={setOpenDrawer}
            onRetryFallbackLocal={() => {
              const lastUser = [...activeConv.messages].reverse().find((m) => m.role === 'user');
              if (lastUser) {
                const now = new Date();
                const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                setErrorMsg('');
                runLocalFallback(activeConv.id, lastUser.content, nowHHMM);
              }
            }}
          />
        ) : (
          <AssistantHome
            inputText={inputText}
            onInputChange={setInputText}
            attachments={attachments}
            onAddAttachment={(att) => setAttachments((prev) => [...prev, att].slice(0, 5))}
            onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
            onSubmitPrompt={(p, actionId, mode) => void runPrompt(p, actionId, mode)}
            onToggleMic={() => void handleToggleMic()}
            recording={recording}
            transcribing={transcribing}
            busy={busy || isStreaming}
            onOpenDrawer={setOpenDrawer}
            onNewConversation={handleNewChat}
          />
        )}

        {/* Engine indicator footer note only if user has subtle screen-reader context */}
        <span className="sr-only">
          <Sparkles className="w-3 h-3" />
          {authUser ? 'Cloud + Local Assistant' : 'Local Assistant'}
        </span>
      </div>

      {/* Drawers (History / Memory / Privacy / Settings / JSON Import) */}
      <AssistantDrawers
        openDrawer={openDrawer}
        onClose={() => setOpenDrawer(null)}
        activeConvId={activeConv?.id ?? ''}
        onSelectConversation={(convId) => {
          setAssistantActiveConvId(convId);
          const selected = conversations.find((c) => c.id === convId);
          setAssistantScreenMode(selected && selected.messages.length > 0 ? 'conversation' : 'home');
        }}
        onNewConversation={handleNewChat}
      />
    </div>
  );
};
