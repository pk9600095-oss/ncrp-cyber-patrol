import { createApiApp } from '../server/api.js';

let appInstance: ReturnType<typeof createApiApp> | null = null;
let initError: string | null = null;

function getApp() {
  if (!appInstance && !initError) {
    try {
      appInstance = createApiApp();
    } catch (err: any) {
      initError = err?.stack || err?.message || String(err);
    }
  }
  return appInstance;
}

export default function handler(req: any, res: any) {
  const app = getApp();
  if (!app) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'API initialization failed', detail: initError }));
    return;
  }
  return app(req, res);
}
