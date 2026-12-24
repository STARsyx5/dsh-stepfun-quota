// Live smoke test against the real StepFun usage API.
// Requires STEPFUN_STEP_PLAN_API_KEY (the key is only written to a temp dir).
// Usage: STEPFUN_STEP_PLAN_API_KEY=... node test/host-smoke.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sfq-host-smoke-'));
process.env.USERPROFILE = tmp; process.env.HOME = tmp;
const key = process.env.STEPFUN_STEP_PLAN_API_KEY || '';
if (key === '') {
  console.error('STEPFUN_STEP_PLAN_API_KEY is required: this smoke test calls the live StepFun API.');
  process.exit(2);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const mod = await import(pathToFileURL(path.join(here, '..', 'lib', 'host', 'index.js')).href);

let registered; let listener;
const ctx = {
  effect(fn) { const d = fn(); if (typeof d === 'function') cleanups.push(d); },
  on(event, fn) { if (event === 'llm/stream') listener = fn; },
  webServer: { register(route) { registered = route; return () => {}; } },
  get() { return undefined; }
};
const cleanups = [];
mod.apply(ctx);
console.log('registered', registered.path, registered.kind, 'listener', typeof listener);

function call(method, url, body) {
  return new Promise((resolve) => {
    const req = new Readable({ read() {} });
    req.method = method; req.url = url; req.headers = { host: '127.0.0.1:1234' }; req.socket = { remoteAddress: '127.0.0.1' };
    if (body !== undefined) req.push(JSON.stringify(body)); req.push(null);
    const res = { headersSent: false, writeHead(status, headers) { this.statusCode = status; this.headers = headers; }, end(data) { let parsed; try { parsed = data ? JSON.parse(data) : undefined; } catch {} resolve({ status: this.statusCode || 200, body: parsed }); }, destroy() {}, write() {} };
    registered.handler(req, res).catch((e) => resolve({ error: String(e) }));
  });
}

let r = await call('GET', '/api/dsh-stepfun-quota/health'); console.log('health', JSON.stringify(r.body));
r = await call('GET', '/api/dsh-stepfun-quota/settings'); console.log('settings.hasKey', r.body.settings.hasKey, 'oldPlan', r.body.settings.oldPlan, 'ledger today calls', r.body.ledger.today.calls);
r = await call('GET', '/api/dsh-stepfun-quota/usage'); console.log('usage no key', r.body.ok, r.body.error);
r = await call('POST', '/api/dsh-stepfun-quota/settings', { apiKey: key }); console.log('set key saved', r.body.saved, r.body.settings.hasKey, r.body.settings.keyHint);
r = await call('GET', '/api/dsh-stepfun-quota/usage?refresh=1'); console.log('usage ok', r.body.ok, 'total', r.body.totalCredits, 'remaining', r.body.remainingCredits, 'remainingPct', r.body.remainingPercent, 'plan', r.body.planName, 'ds pct', r.body.deepseek && r.body.deepseek.remainingPercent); console.log('tiers', JSON.stringify(r.body.tiers));
console.log('ledger before backfill calls', r.body.ledger.today.calls, 'deepseekCredits', r.body.deepseek && r.body.deepseek.ledgerCredits);
await new Promise((res) => setTimeout(res, 2600));
r = await call('GET', '/api/dsh-stepfun-quota/ledger'); console.log('ledger after warm calls', r.body.ledger.today.calls, 'deepseekCredits', r.body.ledger.cycle.deepseekCredits, 'deepseekCalls', r.body.ledger.cycle.deepseekCalls);
r = await call('GET', '/api/dsh-stepfun-quota/usage'); console.log('after warm ds pct', r.body.deepseek && r.body.deepseek.remainingPercent, 'used', r.body.deepseek && r.body.deepseek.usedCredits);
r = await call('POST', '/api/dsh-stepfun-quota/settings', { oldPlan: true }); console.log('oldPlan set', r.body.settings.oldPlan);
r = await call('GET', '/api/dsh-stepfun-quota/usage'); console.log('oldplan tiers step5', r.body.tiers.step5, 'deepseek tier?', !!r.body.tiers.deepseek);
r = await call('POST', '/api/dsh-stepfun-quota/settings', { oldPlan: false });
r = await call('GET', '/api/dsh-stepfun-quota/models'); console.log('models', JSON.stringify(r.body).slice(0,500));
r = await call('POST', '/api/dsh-stepfun-quota/models/sync', {}); console.log('sync', JSON.stringify(r.body.report));
for (const c of cleanups) { try { c(); } catch {} }
fs.rmSync(tmp, { recursive: true, force: true });
console.log('done');
process.exit(0);
