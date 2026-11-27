import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { mergeTaskVersions } from './src/core/syncEngine';
import { OutboxMutationSchema, TaskSchema, type SyncConflict, type Task } from './src/schema/dayline';

const app = express();
app.use(express.json({ limit: '15mb' }));

// Persistent server-side state file for multi-device sync simulation & durability
const DATA_DIR = path.resolve(process.cwd(), '.dayline-server-data');
const STATE_FILE = path.join(DATA_DIR, 'hub-state.json');

interface ServerHubState {
  seq: number;
  processedMutationIds: string[];
  tasks: Record<string, Task>;
  conflicts: SyncConflict[];
  changes: Array<{
    seq: number;
    entity: string;
    entityId: string;
    op: string;
    deviceId: string;
    clientMutationId: string;
    ts: string;
  }>;
}

function loadHubState(): ServerHubState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as ServerHubState;
    }
  } catch {
    // Fallback to clean state
  }
  return {
    seq: 1,
    processedMutationIds: [],
    tasks: {},
    conflicts: [],
    changes: [],
  };
}

function saveHubState(state: ServerHubState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    // Keep processedMutationIds bounded
    if (state.processedMutationIds.length > 2000) {
      state.processedMutationIds = state.processedMutationIds.slice(-1000);
    }
    if (state.changes.length > 1000) {
      state.changes = state.changes.slice(-500);
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch {
    // Ignore fs errors in read-only edge envs
  }
}

let hubState = loadHubState();

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', seq: hubState.seq });
});

const SyncPushRequestSchema = z.object({
  deviceId: z.string().min(1),
  mutations: z.array(OutboxMutationSchema),
});

app.post('/api/sync/push', (req, res) => {
  const parsed = SyncPushRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sync request payload.' });
    return;
  }

  const { deviceId, mutations } = parsed.data;
  const ackedIds: string[] = [];
  const newConflicts: SyncConflict[] = [];
  const processedSet = new Set(hubState.processedMutationIds);
  const nowIso = new Date().toISOString();

  for (const mut of mutations) {
    // Idempotency via clientMutationId
    if (processedSet.has(mut.clientMutationId)) {
      ackedIds.push(mut.clientMutationId);
      continue;
    }

    if (mut.entity === 'tasks') {
      const taskParse = TaskSchema.safeParse(mut.payload);
      if (taskParse.success) {
        const incoming = taskParse.data;
        const existing = hubState.tasks[incoming.id];
        if (existing && existing.version >= incoming.version && mut.baseVersion < existing.version) {
          const { merged, conflicts } = mergeTaskVersions(incoming, existing, nowIso);
          hubState.tasks[incoming.id] = merged;
          if (conflicts.length > 0) {
            newConflicts.push(...conflicts);
            hubState.conflicts.push(...conflicts);
          }
        } else {
          hubState.tasks[incoming.id] = incoming;
        }
      }
    }

    hubState.seq += 1;
    hubState.changes.push({
      seq: hubState.seq,
      entity: mut.entity,
      entityId: mut.entityId,
      op: mut.op,
      deviceId,
      clientMutationId: mut.clientMutationId,
      ts: nowIso,
    });
    processedSet.add(mut.clientMutationId);
    hubState.processedMutationIds.push(mut.clientMutationId);
    ackedIds.push(mut.clientMutationId);
  }

  saveHubState(hubState);
  res.json({
    seq: hubState.seq,
    ackedIds,
    conflicts: newConflicts,
  });
});

app.get('/api/sync/pull', (req, res) => {
  const since = Number(req.query.since ?? 0);
  const changes = hubState.changes.filter((c) => c.seq > since);
  res.json({
    seq: hubState.seq,
    changes,
    conflicts: hubState.conflicts.slice(-20),
  });
});

const AIPlanRequestSchema = z.object({
  todayIso: z.string(),
  capacityMinutes: z.number().int().min(30).max(960),
  energyLevel: z.number().int().min(1).max(5).default(3),
  goalPrompt: z.string().max(1500).optional(),
  language: z.enum(['en', 'fa']).default('en'),
  tasks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      scheduledDate: z.string().nullable(),
      deadline: z.string().nullable(),
      estimatedMinutes: z.number(),
      priority: z.string(),
      status: z.string(),
      protected: z.boolean(),
    })
  ),
});

const AITranscribeRequestSchema = z.object({
  audioBase64: z.string().min(10),
  mimeType: z.string().min(3).default('audio/webm'),
  languageHint: z.enum(['en', 'fa', 'auto']).default('auto'),
});

app.post('/api/ai/transcribe', async (req, res) => {
  const parsed = AITranscribeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid audio payload.' });
    return;
  }
  const { audioBase64, mimeType, languageHint } = parsed.data;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        languageHint === 'fa'
          ? 'کلید سرویس هوش مصنوعی (GEMINI_API_KEY) تنظیم نشده است.'
          : 'GEMINI_API_KEY is not configured on the server.',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const prompt =
      languageHint === 'fa'
        ? 'این فایل صوتی را دقیقاً به فارسی (یا اگر انگلیسی است به انگلیسی) بدون اضافه کردن توضیح اضافه رونویسی کن.'
        : languageHint === 'en'
          ? 'Transcribe this spoken planning instruction verbatim in English or Persian as spoken. Return only the transcript.'
          : 'Transcribe this audio accurately in its spoken language (Persian/Farsi or English). Return only the spoken text without commentary.';

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: [
        { text: prompt },
        {
          inlineData: {
            mimeType,
            data: audioBase64,
          },
        },
      ],
    });
    const transcript = (response.text ?? '').trim();
    res.json({ transcript });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Transcription failed';
    res.status(502).json({ error: msg });
  }
});

app.post('/api/ai/plan', async (req, res) => {
  const parsed = AIPlanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid AI plan request payload.' });
    return;
  }

  const { todayIso, capacityMinutes, energyLevel, goalPrompt, language, tasks } = parsed.data;
  const promptHasPersian = Boolean(goalPrompt && /[\u0600-\u06FF]/.test(goalPrompt));
  const isFa = language === 'fa' || promptHasPersian;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: isFa
        ? 'کلید سرویس هوش مصنوعی (GEMINI_API_KEY) روی سرور پیکربندی نشده است. می‌توانید از ورود JSON دستی ChatGPT استفاده کنید.'
        : 'AI service key (GEMINI_API_KEY) is not configured on the server. You can use manual ChatGPT JSON import instead.',
    });
    return;
  }

  // Server-side enforcement per Spec 11: protected and done/wont_do tasks are NEVER modified!
  const editablePendingTasks = tasks.filter((t) => t.status === 'pending' && !t.protected);
  const protectedIds = new Set(tasks.filter((t) => t.protected || t.status !== 'pending').map((t) => t.id));

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const prompt = isFa
      ? `
شما دستیار برنامه‌ریزی شخصی Dayline هستید. تمام متن‌ها را به فارسی طبیعی، حرفه‌ای و دقیق بنویسید.
تاریخ امروز (میلادی ISO): ${todayIso}
ظرفیت زمانی امروز: ${capacityMinutes} دقیقه
سطح انرژی کاربر (۱ تا ۵): ${energyLevel}
درخواست کاربر: ${goalPrompt || 'چیدمان بهینه کارهای امروز و پیشنهاد کارهای کمکی برای پیشبرد اهداف'}

فهرست کارهای در انتظار قابل زمان‌بندی (فقط همین موارد را زمان‌بندی کنید؛ کارهای قفل‌شده در فهرست نیستند):
${JSON.stringify(editablePendingTasks.slice(0, 25), null, 2)}

لطفاً بین ۲ تا ۵ پیشنهاد مشخص ارائه دهید:
- یا یک کار موجود از فهرست را برای امروز زمان‌بندی کنید (action: "schedule_task", با targetTaskId دقیق از فهرست بالا و startTime/endTime بدون هم‌پوشانی)
- یا یک کار یا زیرکار جدید مفید پیشنهاد دهید (action: "create_task").
همه پیشنهادها فقط به صورت پیش‌نویس هستند و برای تأیید کاربر نمایش داده می‌شوند.
    `.trim()
      : `
You are the Dayline personal planning assistant. Write all responses in clear, concise, professional English.
Today's date (ISO): ${todayIso}
Daily time capacity: ${capacityMinutes} minutes
User energy level (1-5): ${energyLevel}
User goal / constraint: ${goalPrompt || 'Organize today optimally and suggest helpful next tasks to move goals forward'}

Editable pending tasks (only schedule items from this list; protected and finished tasks are excluded):
${JSON.stringify(editablePendingTasks.slice(0, 25), null, 2)}

Provide 2 to 5 concrete suggestions:
- Either schedule an existing task for today (action: "schedule_task", using the exact targetTaskId from the list above and non-overlapping startTime/endTime)
- Or suggest a useful new task or subtask (action: "create_task").
All suggestions are drafts only and require explicit user approval.
    `.trim();

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: isFa
                ? 'خلاصه ۱ تا ۲ جمله‌ای از استراتژی پیشنهادی امروز به فارسی'
                : '1-2 sentence summary of today recommended strategy in English',
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  action: { type: Type.STRING, enum: ['create_task', 'schedule_task', 'create_subtask'] },
                  targetTaskId: { type: Type.STRING },
                  title: { type: Type.STRING },
                  scheduledDate: { type: Type.STRING },
                  startTime: { type: Type.STRING },
                  endTime: { type: Type.STRING },
                  estimatedMinutes: { type: Type.INTEGER },
                  priority: { type: Type.STRING, enum: ['low', 'medium', 'high', 'urgent'] },
                  reason: { type: Type.STRING },
                },
                required: ['action', 'title', 'reason'],
              },
            },
          },
          required: ['summary', 'items'],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const json = JSON.parse(rawText) as { summary?: string; items?: Array<Record<string, unknown>> };

    // Server-side guard: strip any targetTaskId that belongs to a protected or completed task
    const safeItems = (json.items ?? [])
      .filter((item) => !item.targetTaskId || !protectedIds.has(String(item.targetTaskId)))
      .map((item, idx) => ({
        id: `ai-item-${Date.now()}-${idx}`,
        action: item.action === 'schedule_task' || item.action === 'create_subtask' ? item.action : 'create_task',
        targetTaskId: typeof item.targetTaskId === 'string' && item.targetTaskId ? item.targetTaskId : undefined,
        title: String(item.title || (isFa ? 'پیشنهاد برنامه‌ریزی' : 'Planning suggestion')),
        scheduledDate: typeof item.scheduledDate === 'string' ? item.scheduledDate : todayIso,
        startTime: typeof item.startTime === 'string' ? item.startTime : undefined,
        endTime: typeof item.endTime === 'string' ? item.endTime : undefined,
        estimatedMinutes: typeof item.estimatedMinutes === 'number' ? Math.max(5, Math.min(480, Math.round(item.estimatedMinutes))) : 30,
        priority: ['low', 'medium', 'high', 'urgent'].includes(String(item.priority)) ? item.priority : 'medium',
        reason: String(item.reason || (isFa ? 'پیشنهاد بر اساس اولویت و ظرفیت روزانه' : 'Suggested based on priority and daily capacity')),
        itemStatus: 'pending' as const,
      }));

    res.json({
      id: `draft-${Date.now()}`,
      createdAt: new Date().toISOString(),
      summary: json.summary || (isFa ? 'پیش‌نویس برنامه پیشنهادی آماده بررسی شماست.' : 'Draft plan ready for your review.'),
      status: 'pending',
      items: safeItems,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : (isFa ? 'خطا در ارتباط با مدل هوش مصنوعی' : 'AI model request failed');
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const PORT = 3000;

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dayline server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
