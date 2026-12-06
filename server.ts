import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createDaylineApp, type WorkerEnv } from './worker/app';
import { createNodeSqliteD1Adapter, loadMigrationsFromDir } from './worker/db/nodeSqliteAdapter';

const DATA_DIR = path.resolve(process.cwd(), '.dayline-server-data');
const SQLITE_PATH = path.join(DATA_DIR, 'dayline.sqlite');
const LEGACY_STATE_FILE = path.join(DATA_DIR, 'hub-state.json');
const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');

const migrations = loadMigrationsFromDir(MIGRATIONS_DIR);
const { db } = createNodeSqliteD1Adapter(SQLITE_PATH, migrations);

let legacyHubStateJson: string | undefined;
try {
  if (fs.existsSync(LEGACY_STATE_FILE)) {
    legacyHubStateJson = fs.readFileSync(LEGACY_STATE_FILE, 'utf-8');
  }
} catch {
  legacyHubStateJson = undefined;
}

const honoApp = createDaylineApp();

async function handleApiViaHono(req: express.Request, res: express.Response) {
  const protocol = req.protocol || 'http';
  const host = req.get('host') || 'localhost:3000';
  const targetUrl = `${protocol}://${host}${req.originalUrl}`;

  const headers = new Headers();
  for (const [key, val] of Object.entries(req.headers)) {
    if (val === undefined) continue;
    if (Array.isArray(val)) {
      for (const item of val) headers.append(key, item);
    } else {
      headers.set(key, val);
    }
  }

  let body: Buffer | undefined;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    if (chunks.length > 0) {
      body = Buffer.concat(chunks);
    }
  }

  const fetchReq = new Request(targetUrl, {
    method: req.method,
    headers,
    body: body as BodyInit | undefined,
  });

  const workerEnv = {
    DB_LIKE: db,
    LEGACY_HUB_STATE_JSON: legacyHubStateJson,
    APP_ENV: process.env.APP_ENV ?? process.env.NODE_ENV ?? 'development',
    SOFT_DELETE_RETENTION_DAYS: process.env.SOFT_DELETE_RETENTION_DAYS ?? '30',
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    AUTH_SECRET: process.env.AUTH_SECRET,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
    AI_GATEWAY_BASE_URL: process.env.AI_GATEWAY_BASE_URL,
  } as unknown as WorkerEnv;

  const fetchRes = await honoApp.fetch(fetchReq, workerEnv);

  res.status(fetchRes.status);
  const setCookies = (fetchRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  if (setCookies.length > 0) {
    res.setHeader('set-cookie', setCookies);
  }
  fetchRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });

  const contentType = fetchRes.headers.get('content-type') || '';
  if (contentType.includes('text/event-stream') && fetchRes.body) {
    res.flushHeaders?.();
    const reader = fetchRes.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          res.write(Buffer.from(value));
        }
      }
    } finally {
      reader.releaseLock();
      res.end();
    }
    return;
  }

  const buf = Buffer.from(await fetchRes.arrayBuffer());
  res.send(buf);
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  app.all('/api/*', (req, res, next) => {
    handleApiViaHono(req, res).catch(next);
  });
  app.all('/auth/*', (req, res, next) => {
    handleApiViaHono(req, res).catch(next);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Dayline server running on http://0.0.0.0:${PORT} (Hono + SQLite/D1 compatible backend)`);
  });
}

startServer();
