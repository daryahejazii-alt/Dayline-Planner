import type { ExecutionContext, MessageBatch, ScheduledController } from '@cloudflare/workers-types';
import { createDaylineApp } from './app';
import { wrapCloudflareD1 } from './db/d1Adapter';
import { findDueReminderTasks, purgeExpiredSoftDeletes } from './db/repository';
import { UserHubDO } from './hub/UserHubDO';
import type { Env, QueueMessagePayload } from './types';

const app = createDaylineApp();

export { UserHubDO };

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) {
      return app.fetch(request, env, ctx);
    }
    if (env.ASSETS) {
      const assetResp = await env.ASSETS.fetch(
        request as unknown as Parameters<NonNullable<Env['ASSETS']>['fetch']>[0]
      );
      return assetResp as unknown as Response;
    }
    return app.fetch(request, env, ctx);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const db = wrapCloudflareD1(env.DB);
    const now = new Date();
    const nowIso = now.toISOString();

    if (controller.cron === '* * * * *') {
      const windowStart = new Date(now.getTime() - 60_000).toISOString();
      const dueTasks = await findDueReminderTasks(db, windowStart, nowIso);
      if (env.DAYLINE_QUEUE && dueTasks.length > 0) {
        ctx.waitUntil(
          Promise.all(
            dueTasks.map((t) =>
              env.DAYLINE_QUEUE!.send({
                kind: 'send_reminder',
                userId: t.user_id,
                taskId: t.id,
                title: t.title,
                scheduledAt: t.next_fire_at,
              } satisfies QueueMessagePayload)
            )
          )
        );
      }
      return;
    }

    // Nightly retention cleanup & backup trigger (e.g., 02:00 UTC)
    const retentionDays = Math.max(7, Number(env.SOFT_DELETE_RETENTION_DAYS ?? 30) || 30);
    const cutoffIso = new Date(now.getTime() - retentionDays * 86_400_000).toISOString();
    ctx.waitUntil(purgeExpiredSoftDeletes(db, cutoffIso));
  },

  async queue(batch: MessageBatch<QueueMessagePayload>, env: Env): Promise<void> {
    const db = wrapCloudflareD1(env.DB);
    for (const msg of batch.messages) {
      const payload = msg.body;
      if (payload.kind === 'send_reminder' && payload.userId && payload.taskId) {
        // Clear next_fire_at after dispatching so reminders do not re-fire repeatedly
        await db
          .prepare('UPDATE tasks SET next_fire_at = NULL WHERE user_id = ? AND id = ?')
          .bind(payload.userId, payload.taskId)
          .run();
      }
      msg.ack();
    }
  },
};
