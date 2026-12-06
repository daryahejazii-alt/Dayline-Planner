import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { z } from 'zod';

export { ThinkingLevel };

export interface GeminiClientLike {
  models: {
    generateContent: (params: Record<string, unknown>) => Promise<{ text?: string }>;
  };
}

export const AIPlanTaskInputSchema = z.object({
  id: z.string(),
  title: z.string(),
  scheduledDate: z.string().nullable(),
  deadline: z.string().nullable(),
  estimatedMinutes: z.number(),
  priority: z.string(),
  status: z.string(),
  protected: z.boolean(),
  kind: z.string().optional(),
  isHardDeadline: z.boolean().optional(),
});

export const AIPlanRequestSchema = z.object({
  todayIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  capacityMinutes: z.number().int().min(30).max(960),
  energyLevel: z.number().int().min(1).max(5).default(3),
  goalPrompt: z.string().max(1500).optional(),
  language: z.enum(['en', 'fa']).default('en'),
  protectedBlocks: z
    .array(
      z.object({
        label: z.string(),
        startTime: z.string(),
        endTime: z.string(),
        domain: z.string().optional(),
      })
    )
    .optional(),
  tasks: z.array(AIPlanTaskInputSchema),
});

export const AITranscribeRequestSchema = z.object({
  audioBase64: z.string().min(10).max(15_000_000),
  mimeType: z.string().min(3).max(80).default('audio/webm'),
  languageHint: z.enum(['en', 'fa', 'auto']).optional(),
  language: z.enum(['en', 'fa', 'auto']).optional(),
});

const ChatHistoryItemSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z.string().max(2500).optional(),
    text: z.string().max(2500).optional(),
  })
  .refine((item) => typeof item.content === 'string' || typeof item.text === 'string', {
    message: 'History item must contain content or text.',
  });

export const AIChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(2500),
  language: z.enum(['en', 'fa']).default('en'),
  contextSummary: z.string().max(12000).optional(),
  permittedContext: z.record(z.string(), z.unknown()).optional(),
  history: z.array(ChatHistoryItemSchema).max(12).optional(),
});

export interface NormalizedChatRequest {
  message: string;
  language: 'en' | 'fa';
  contextSummary: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  protectedTaskIds: Set<string>;
}

export function normalizeChatRequest(raw: unknown):
  | { ok: true; data: NormalizedChatRequest }
  | { ok: false; error: string } {
  const parsed = AIChatRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid chat payload.' };
  }

  let contextSummary = (parsed.data.contextSummary ?? '').trim();
  const protectedTaskIds = new Set<string>();

  if (parsed.data.permittedContext) {
    if (!contextSummary) {
      const serialized = JSON.stringify(parsed.data.permittedContext);
      contextSummary = serialized.length > 10000 ? `${serialized.slice(0, 10000)}...` : serialized;
    }
    const maybeTasks = parsed.data.permittedContext.tasks as
      | { protectedIds?: unknown[]; todayPending?: Array<Record<string, unknown>> }
      | undefined;
    if (maybeTasks && Array.isArray(maybeTasks.protectedIds)) {
      for (const id of maybeTasks.protectedIds) {
        if (typeof id === 'string' && id) protectedTaskIds.add(id);
      }
    }
  }

  const history = (parsed.data.history ?? []).map((h) => ({
    role: h.role,
    content: (h.content ?? h.text ?? '').trim(),
  })).filter((h) => h.content.length > 0);

  return {
    ok: true,
    data: {
      message: parsed.data.message,
      language: parsed.data.language,
      contextSummary,
      history,
      protectedTaskIds,
    },
  };
}

export function createGeminiClient(apiKey: string, gatewayUrl?: string): GeminiClientLike {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(gatewayUrl ? { baseUrl: gatewayUrl } : {}),
      headers: { 'User-Agent': 'aistudio-build' },
    },
  }) as unknown as GeminiClientLike;
}

export function extractErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as Record<string, unknown>;
  if (typeof e.status === 'number') return e.status;
  if (typeof e.code === 'number') return e.code;
  const msg = e.message ? String(e.message) : '';
  if (/API_KEY_INVALID|invalid api key|API key not valid/i.test(msg)) return 400;
  if (/PERMISSION_DENIED|permission denied/i.test(msg)) return 403;
  if (/RESOURCE_EXHAUSTED|quota|rate limit|429/i.test(msg)) return 429;
  if (/NOT_FOUND|not found|is not found/i.test(msg)) return 404;
  if (/503|unavailable/i.test(msg)) return 503;
  return undefined;
}

export function mapGeminiError(err: unknown, isFa: boolean): { status: number; error: string } {
  const code = extractErrorStatus(err);
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');

  if (code === 400 || /API_KEY_INVALID|API key not valid/i.test(rawMessage)) {
    return {
      status: 400,
      error: isFa
        ? 'کلید سرویس هوش مصنوعی معتبر نیست. لطفاً کلید GEMINI_API_KEY را در بخش Settings > Secrets بررسی کنید.'
        : 'The configured Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (code === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      error: isFa
        ? 'دسترسی کلید سرویس هوش مصنوعی رد شد. لطفاً تنظیمات GEMINI_API_KEY را در Settings > Secrets بررسی کنید.'
        : 'Gemini API permission denied. Please check your API key in Settings > Secrets.',
    };
  }
  if (code === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return {
      status: 429,
      error: isFa
        ? 'سهمیه موقت یا محدودیت نرخ درخواست سرویس هوش مصنوعی به پایان رسیده است. کمی بعد دوباره تلاش کنید یا کلید سطح پرداختی را در Settings > Secrets انتخاب کنید.'
        : 'Gemini API rate limit or quota reached. Try again shortly or configure a higher-tier key in Settings > Secrets.',
    };
  }
  if (code === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 404,
      error: isFa
        ? 'مدل انتخاب‌شده در دسترس نبود.'
        : 'Requested Gemini model could not be found.',
    };
  }

  return {
    status: 502,
    error: rawMessage || (isFa ? 'خطا در ارتباط با سرویس هوش مصنوعی.' : 'Failed to communicate with Gemini service.'),
  };
}

export async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const status = extractErrorStatus(err);
      const retryable = status === 429 || status === 503 || status === undefined;
      if (!retryable || attempt >= maxRetries) {
        throw err;
      }
      const delayMs = 350 * Math.pow(2.5, attempt);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export function buildProtectedTaskIds(
  dbProtectedIds: Iterable<string>,
  tasks: Array<{
    id: string;
    protected: boolean;
    status: string;
    kind?: string;
    isHardDeadline?: boolean;
  }>
): Set<string> {
  const protectedIds = new Set<string>(dbProtectedIds);
  for (const t of tasks) {
    if (t.protected || t.status !== 'pending' || t.kind === 'appointment' || t.isHardDeadline) {
      protectedIds.add(t.id);
    }
  }
  return protectedIds;
}

export function sanitizeDraftItems(
  rawItems: Array<Record<string, unknown>> | undefined,
  protectedIds: Set<string>,
  defaultDateIso: string,
  isFa: boolean
) {
  return (rawItems ?? [])
    .filter((item) => {
      const targetId = typeof item.targetTaskId === 'string' ? item.targetTaskId : '';
      return !targetId || !protectedIds.has(targetId);
    })
    .filter((item) => typeof item.title === 'string' && item.title.trim().length > 0)
    .map((item, idx) => {
      const action = (item.action === 'schedule_task' || item.action === 'create_subtask'
        ? item.action
        : 'create_task') as 'create_task' | 'schedule_task' | 'create_subtask';
      const rawTarget = typeof item.targetTaskId === 'string' ? item.targetTaskId.trim() : '';
      const validTarget =
        action !== 'create_task' &&
        rawTarget.length > 0 &&
        rawTarget !== 'null' &&
        rawTarget !== 'undefined' &&
        rawTarget !== 'none'
          ? rawTarget
          : undefined;
      return {
        id: `ai-item-${Date.now()}-${idx}`,
        action,
        targetTaskId: validTarget,
        title: String(item.title).trim(),
        scheduledDate: typeof item.scheduledDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.scheduledDate)
          ? item.scheduledDate
          : defaultDateIso,
      startTime: typeof item.startTime === 'string' && /^\d{2}:\d{2}$/.test(item.startTime)
        ? item.startTime
        : undefined,
      endTime: typeof item.endTime === 'string' && /^\d{2}:\d{2}$/.test(item.endTime)
        ? item.endTime
        : undefined,
      estimatedMinutes:
        typeof item.estimatedMinutes === 'number'
          ? Math.max(5, Math.min(480, Math.round(item.estimatedMinutes)))
          : 30,
      priority: (['none', 'low', 'medium', 'high', 'urgent'].includes(String(item.priority))
        ? String(item.priority)
        : 'medium') as 'none' | 'low' | 'medium' | 'high' | 'urgent',
        reason: String(
          item.reason || (isFa ? 'پیشنهاد بر اساس اولویت و ظرفیت روزانه' : 'Suggested based on priority and daily capacity')
        ),
        itemStatus: 'pending' as const,
      };
    });
}

export const AI_PLAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: '1-2 sentence summary of today recommended strategy',
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: 'One of: create_task, schedule_task, create_subtask' },
          targetTaskId: { type: Type.STRING, description: 'Existing task id when action is schedule_task' },
          title: { type: Type.STRING, description: 'Concise task or subtask title' },
          scheduledDate: { type: Type.STRING, description: 'YYYY-MM-DD date' },
          startTime: { type: Type.STRING, description: 'Optional HH:MM 24h start time' },
          endTime: { type: Type.STRING, description: 'Optional HH:MM 24h end time' },
          estimatedMinutes: { type: Type.INTEGER, description: 'Estimated duration in minutes' },
          priority: { type: Type.STRING, description: 'One of: none, low, medium, high, urgent' },
          reason: { type: Type.STRING, description: 'Brief rationale for this suggestion' },
        },
        required: ['action', 'title', 'reason'],
      },
    },
  },
  required: ['summary', 'items'],
};

export const AI_CHAT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'Clear, calm, actionable assistant response in the user language.',
    },
    draftSummary: {
      type: Type.STRING,
      description: 'Optional short summary if actionable task or schedule suggestions are included.',
    },
    suggestedItems: {
      type: Type.ARRAY,
      description: 'Actionable task or schedule drafts ONLY when the user asks to plan, schedule, prioritize, or break down work; otherwise empty array.',
      items: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, description: 'One of: create_task, schedule_task, create_subtask' },
          targetTaskId: { type: Type.STRING, description: 'Existing task id when action is schedule_task' },
          title: { type: Type.STRING, description: 'Concise task title' },
          scheduledDate: { type: Type.STRING, description: 'YYYY-MM-DD date' },
          startTime: { type: Type.STRING, description: 'Optional HH:MM 24h start time' },
          endTime: { type: Type.STRING, description: 'Optional HH:MM 24h end time' },
          estimatedMinutes: { type: Type.INTEGER, description: 'Estimated duration in minutes' },
          priority: { type: Type.STRING, description: 'One of: none, low, medium, high, urgent' },
          reason: { type: Type.STRING, description: 'Brief rationale' },
        },
        required: ['action', 'title', 'reason'],
      },
    },
  },
  required: ['reply'],
};
