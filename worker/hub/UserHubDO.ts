import type { DurableObjectState, WebSocket as CfWebSocket } from '@cloudflare/workers-types';
import { z } from 'zod';
import { OutboxMutationSchema } from '../../src/schema/dayline';
import { wrapCloudflareD1 } from '../db/d1Adapter';
import { processSyncPush, resolveConflictInDb } from '../db/repository';
import type { Env } from '../types';

const InternalPushSchema = z.object({
  userId: z.string().min(1),
  deviceId: z.string().min(1),
  mutations: z.array(OutboxMutationSchema),
});

const InternalResolveSchema = z.object({
  userId: z.string().min(1),
  conflictId: z.string().min(1),
  choice: z.enum(['local', 'remote']),
});

export class UserHubDO {
  private writeChain: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly state: DurableObjectState,
    private readonly env: Env
  ) {}

  private enqueueWrite<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.writeChain.then(fn, fn);
    this.writeChain = run.catch(() => undefined);
    return run;
  }

  private broadcast(payload: Record<string, unknown>) {
    const msg = JSON.stringify(payload);
    for (const ws of this.state.getWebSockets()) {
      try {
        ws.send(msg);
      } catch {
        // Ignore closed socket
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.headers.get('Upgrade') === 'websocket' || url.pathname === '/ws') {
      const PairCtor = (
        globalThis as unknown as {
          WebSocketPair?: new () => { 0: CfWebSocket; 1: CfWebSocket };
        }
      ).WebSocketPair;
      if (!PairCtor) {
        return new Response('WebSocketPair unavailable in this runtime.', { status: 501 });
      }
      const pair = new PairCtor();
      const client = pair[0];
      const server = pair[1];
      this.state.acceptWebSocket(server);
      return new Response(null, {
        status: 101,
        webSocket: client,
      } as unknown as ResponseInit);
    }

    if (request.method === 'POST' && url.pathname === '/internal/push') {
      const body = await request.json();
      const parsed = InternalPushSchema.safeParse(body);
      if (!parsed.success) {
        return Response.json({ error: 'Invalid internal push payload.' }, { status: 400 });
      }
      const { userId, deviceId, mutations } = parsed.data;
      const result = await this.enqueueWrite(async () => {
        const db = wrapCloudflareD1(this.env.DB);
        return processSyncPush(db, userId, deviceId, mutations, new Date().toISOString());
      });

      if (result.ackedIds.length > 0) {
        this.broadcast({
          type: 'sync_available',
          seq: result.seq,
          sourceDeviceId: deviceId,
        });
      }
      return Response.json(result);
    }

    if (request.method === 'POST' && url.pathname === '/internal/resolve') {
      const body = await request.json();
      const parsed = InternalResolveSchema.safeParse(body);
      if (!parsed.success) {
        return Response.json({ error: 'Invalid conflict resolution payload.' }, { status: 400 });
      }
      const { userId, conflictId, choice } = parsed.data;
      const result = await this.enqueueWrite(async () => {
        const db = wrapCloudflareD1(this.env.DB);
        return resolveConflictInDb(db, userId, conflictId, choice, new Date().toISOString());
      });
      if (!result.ok) {
        return Response.json({ error: result.error }, { status: 404 });
      }
      this.broadcast({ type: 'sync_available', seq: result.seq });
      return Response.json(result);
    }

    return new Response('Not found', { status: 404 });
  }

  webSocketMessage(ws: CfWebSocket, message: string | ArrayBuffer) {
    if (typeof message === 'string' && message === 'ping') {
      try {
        ws.send('pong');
      } catch {
        // Ignore
      }
    }
  }

  webSocketClose(ws: CfWebSocket, code: number, reason: string) {
    try {
      ws.close(code, reason);
    } catch {
      // Ignore
    }
  }
}
