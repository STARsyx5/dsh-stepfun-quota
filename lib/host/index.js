/**
 * dsh-stepfun-quota — host half.
 *
 * 读取 StepFun Step Plan 官方用量接口（/step_plan/v1/usage，裸 Authorization），
 * 归一化成侧栏卡片用的快照；同时用本机 llm/stream 账本推算 DeepSeek 的 10% 月度额度。
 * 峰谷时段按官方北京时间规则计算（DeepSeek 的节假日除外；Step 5 的新账号 / 老账号选择）。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { Ledger } from "./ledger.js";
import { backfillFromSessions } from "./backfill.js";
import { canonicalModel, creditsOf, isStepfunCall, MODEL_NAMES, rateOf } from "./pricing.js";
import { DEFAULT_HOLIDAYS, SCHEDULE_TEXT, holidaysOf, oneMonthBefore, phaseAt } from "./schedule.js";

export const name = "dsh-stepfun-quota";
export const inject = ["webServer"];

const BASE = "/api/dsh-stepfun-quota";
const USAGE_URL = "https://api.stepfun.com/step_plan/v1/usage";
const MODELS_URL = "https://api.stepfun.com/step_plan/v1/models";
const SETTINGS_FILE = path.join(os.homedir(), ".dsh", "dsh-stepfun-quota.json");
const LEDGER_FILE = path.join(os.homedir(), ".dsh", "dsh-stepfun-quota-ledger.json");
const CACHE_TTL_MS = 60000;
const FORCE_FLOOR_MS = 3000;
const REQUEST_TIMEOUT_MS = 15000;
const LEDGER_RETENTION_DAYS = 60;
const DAY_MS = 86400000;
const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOOPBACK_HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;
const CALIBRATION_CYCLE_TOLERANCE_MS = 60000;
const CALIBRATION_CAP_TOLERANCE = 0.01;

const streamDepth = new AsyncLocalStorage();

/* ------------------------------- network helpers ------------------------------- */

function proxyFor(target) {
  const env = process.env;
  const raw = target.protocol === "https:" ? env.HTTPS_PROXY || env.https_proxy || env.ALL_PROXY || env.all_proxy : env.HTTP_PROXY || env.http_proxy || env.ALL_PROXY || env.all_proxy;
  if (typeof raw !== "string" || raw.trim() === "") return "";
  const noProxy = env.NO_PROXY || env.no_proxy || "";
  const host = target.hostname.toLowerCase();
  const skip = noProxy.split(",").map((item) => item.trim().toLowerCase()).filter((item) => item !== "");
  if (skip.some((item) => item === "*" || host === item || host.endsWith("." + item.replace(/^\./, "")))) return "";
  return raw.trim();
}

let systemProxyCache = { at: 0, value: "" };
async function systemProxy() {
  if (process.platform !== "win32") return "";
  const now = Date.now();
  if (now - systemProxyCache.at < 120000) return systemProxyCache.value;
  let value = "";
  try {
    const { execFile } = await import("node:child_process");
    const run = (args) => new Promise((resolve) => { execFile("reg", args, { timeout: 4000, windowsHide: true }, (error, stdout) => resolve(error === null ? String(stdout) : "")); });
    const key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";
    const enabled = await run(["query", key, "/v", "ProxyEnable"]);
    if (/ProxyEnable\s+REG_DWORD\s+0x1/i.test(enabled)) {
      const server = await run(["query", key, "/v", "ProxyServer"]);
      const hit = /ProxyServer\s+REG_SZ\s+(\S+)/i.exec(server);
      if (hit !== null) {
        const raw = hit[1].trim();
        const parts = raw.includes("=") ? raw.split(";") : [];
        const https = parts.find((part) => part.trim().toLowerCase().startsWith("https="));
        const chosen = https !== undefined ? https.split("=").pop() : parts.length === 1 ? parts[0].split("=").pop() : raw;
        if (typeof chosen === "string" && chosen.trim() !== "") value = "http://" + chosen.trim().replace(/^https?:\/\//i, "");
      }
    }
  } catch (error) { value = ""; }
  systemProxyCache = { at: now, value };
  return value;
}

let undiciModule;
async function loadUndici() {
  if (undiciModule !== undefined) return undiciModule;
  try { undiciModule = await import("undici"); } catch (error) { undiciModule = null; }
  return undiciModule;
}

async function proxyFetch(url, init) {
  let proxy = proxyFor(url);
  if (proxy === "") proxy = await systemProxy();
  if (proxy === "") return await fetch(url, init);
  const undici = await loadUndici();
  if (undici === null || typeof undici.ProxyAgent !== "function") return await fetch(url, init);
  return await undici.fetch(url, Object.assign({}, init, { dispatcher: new undici.ProxyAgent(proxy) }));
}

/* ------------------------------- http helpers ------------------------------- */

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "content-length": Buffer.byteLength(body) });
  res.end(body);
}

function hostOf(header) {
  if (typeof header !== "string") return "";
  const at = header.indexOf(":");
  return at === -1 ? header : header.slice(0, at);
}

function trusted(req) {
  const remote = req.socket === undefined || req.socket === null ? "" : req.socket.remoteAddress || "";
  if (LOOPBACK_ADDRESSES.has(remote) === false) return false;
  const host = hostOf(req.headers === undefined ? undefined : req.headers.host);
  if (LOOPBACK_HOST.test(host) === false) return false;
  const site = req.headers === undefined ? undefined : req.headers["sec-fetch-site"];
  if (typeof site === "string" && site === "cross-site") return false;
  const origin = req.headers === undefined ? undefined : req.headers.origin;
  if (typeof origin === "string" && origin !== "" && origin !== "null") {
    try { if (hostOf(new URL(origin).host) !== host) return false; } catch (error) { return false; }
  }
  return true;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 128 * 1024) { reject(new Error("body too large")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (raw.trim() === "") { resolve({}); return; }
      try {
        const parsed = JSON.parse(raw);
        resolve(parsed !== null && typeof parsed === "object" ? parsed : {});
      } catch (error) { reject(new Error("invalid json")); }
    });
    req.on("error", (error) => reject(error));
  });
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function clamp(value, lo, hi) { return Math.min(hi, Math.max(lo, value)); }

/* ------------------------------- settings store ------------------------------- */

export function normalizeCalibration(raw) {
  if (raw === null || typeof raw !== "object") return null;
  const atMs = Number(raw.atMs);
  const remainingCredits = Number(raw.remainingCredits);
  const capCredits = Number(raw.capCredits);
  const cycleEndMs = Number(raw.cycleEndMs);
  if (Number.isFinite(atMs) === false || atMs <= 0) return null;
  if (Number.isFinite(remainingCredits) === false || remainingCredits < 0) return null;
  if (Number.isFinite(capCredits) === false || capCredits <= 0) return null;
  if (Number.isFinite(cycleEndMs) === false || cycleEndMs <= 0) return null;
  return {
    atMs: Math.round(atMs),
    remainingCredits: Math.min(remainingCredits, capCredits),
    capCredits,
    cycleEndMs: Math.round(cycleEndMs)
  };
}

export function calibrationFromPercent(capCredits, remainingPercent, atMs, cycleEndMs) {
  const cap = Number(capCredits);
  const percent = Number(remainingPercent);
  if (Number.isFinite(cap) === false || cap <= 0) return null;
  if (Number.isFinite(percent) === false || percent < 0 || percent > 100) return null;
  return normalizeCalibration({ atMs, remainingCredits: cap * percent / 100, capCredits: cap, cycleEndMs });
}

function defaultSettings() {
  return { apiKey: "", oldPlan: false, extraHolidays: [], autoSync: true, routeId: "stepfun-plan", apiKeyEnv: "STEPFUN_STEP_PLAN_API_KEY", lastSync: null, deepseekCalibration: null };
}

function sanitizeSettings(raw) {
  const base = defaultSettings();
  if (raw === null || typeof raw !== "object") return base;
  return {
    apiKey: typeof raw.apiKey === "string" ? raw.apiKey.trim().slice(0, 4000) : "",
    oldPlan: raw.oldPlan === true,
    extraHolidays: Array.isArray(raw.extraHolidays) ? raw.extraHolidays.filter((x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0, 200) : [],
    autoSync: raw.autoSync !== false,
    routeId: typeof raw.routeId === "string" && /^[a-z0-9][a-z0-9_-]{0,40}$/i.test(raw.routeId) ? raw.routeId : base.routeId,
    apiKeyEnv: typeof raw.apiKeyEnv === "string" && /^[A-Z_][A-Z0-9_]{0,80}$/.test(raw.apiKeyEnv) ? raw.apiKeyEnv : base.apiKeyEnv,
    lastSync: raw.lastSync !== null && typeof raw.lastSync === "object" ? raw.lastSync : null,
    deepseekCalibration: normalizeCalibration(raw.deepseekCalibration)
  };
}

function readStore() {
  try {
    return sanitizeSettings(JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8")));
  } catch (error) {
    return defaultSettings();
  }
}

function writeStore(settings) {
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
  const temp = SETTINGS_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(settings, null, 2), "utf8");
  fs.renameSync(temp, SETTINGS_FILE);
}

function maskKey(key) {
  if (typeof key !== "string" || key === "") return "";
  if (key.length <= 10) return "…";
  return key.slice(0, 3) + "…" + key.slice(-4);
}

function sessionsRoot() { return path.join(os.homedir(), ".dsh", "sessions"); }

/* ------------------------------- usage snapshot ------------------------------- */

export function snapshotOf(payload, at, settings, ledger) {
  const buckets = Array.isArray(payload && payload.quota && payload.quota.credit_buckets) ? payload.quota.credit_buckets : [];
  const main = buckets.find((b) => String(b && b.type || "").toLowerCase() === "subscription") || buckets[0] || null;
  const total = Math.max(0, num(main && main.total));
  const remaining = Math.max(0, Math.min(total > 0 ? total : Number.MAX_SAFE_INTEGER, num(main && main.remaining)));
  const rawUsed = main === null ? NaN : Number(main.used_percent);
  const usedPercent = Number.isFinite(rawUsed) ? clamp(rawUsed, 0, 100) : total > 0 ? clamp((1 - remaining / total) * 100, 0, 100) : null;
  const remainingPercent = usedPercent === null ? null : Math.max(0, 100 - usedPercent);
  const resetsAtMs = num(main && main.resets_at_ms);
  const expiresAtMs = num(main && main.expires_at_ms) || num(payload && payload.plan && payload.plan.subscription && payload.plan.subscription.expires_at_ms);
  const cycleEndMs = resetsAtMs || expiresAtMs || 0;
  const cycleStartMs = cycleEndMs > 0 ? oneMonthBefore(cycleEndMs) : at - 30 * DAY_MS;
  const holidays = holidaysOf(settings.extraHolidays);
  const totalUsed = Math.max(0, total - remaining);
  const deepseekCap = total * 0.10;
  const calibration = settings.deepseekCalibration || null;
  const calibrationCycleOk = calibration !== null && cycleEndMs > 0 && Math.abs(calibration.cycleEndMs - cycleEndMs) <= CALIBRATION_CYCLE_TOLERANCE_MS;
  const calibrationCapOk = calibration !== null && Math.abs(calibration.capCredits - deepseekCap) <= CALIBRATION_CAP_TOLERANCE;
  const calibrationActive = calibrationCycleOk && calibrationCapOk;
  const calibrationStale = calibration === null || calibrationActive ? null : calibrationCycleOk ? "cap" : "cycle";
  const ledgerSnap = ledger.snapshot(at, cycleStartMs, cycleEndMs || at + DAY_MS, {
    oldPlan: settings.oldPlan, holidays, sinceMs: calibrationActive ? calibration.atMs : undefined
  });
  const deepseekLedger = ledgerSnap.cycle.deepseekCredits;
  const deepseekLedgerUsed = Math.max(0, Math.min(deepseekLedger, totalUsed));
  const deepseekAdded = calibrationActive ? Math.max(0, ledgerSnap.cycle.deepseekSinceCredits) : 0;
  const deepseekRemaining = calibrationActive
    ? clamp(calibration.remainingCredits - deepseekAdded, 0, deepseekCap)
    : Math.max(0, deepseekCap - deepseekLedgerUsed);
  const deepseekUsed = Math.max(0, deepseekCap - deepseekRemaining);
  const deepseekUsedPercent = deepseekCap > 0 ? clamp(100 * deepseekUsed / deepseekCap, 0, 100) : null;
  const deepseekRemainingPercent = deepseekUsedPercent === null ? null : Math.max(0, 100 - deepseekUsedPercent);
  return {
    ok: true,
    at,
    fetchedAt: at,
    observedAtMs: num(payload && payload.observed_at_ms) || at,
    planName: payload && payload.plan && typeof payload.plan.name === "string" ? payload.plan.name : "",
    planFamily: payload && payload.plan && typeof payload.plan.family === "string" ? payload.plan.family : "",
    planState: payload && payload.plan && typeof payload.plan.state === "string" ? payload.plan.state : "",
    allowed: payload && payload.quota && payload.quota.allowed === true,
    reason: payload && payload.quota && typeof payload.quota.reason === "string" ? payload.quota.reason : null,
    totalCredits: total,
    remainingCredits: remaining,
    usedPercent,
    remainingPercent,
    resetsAtMs,
    expiresAtMs,
    cycleStartMs,
    cycleEndMs,
    oldPlan: settings.oldPlan,
    deepseek: {
      capCredits: deepseekCap,
      usedCredits: deepseekUsed,
      ledgerCredits: deepseekLedger,
      remainingCredits: deepseekRemaining,
      usedPercent: deepseekUsedPercent,
      remainingPercent: deepseekRemainingPercent,
      calls: ledgerSnap.cycle.deepseekCalls,
      tokens: ledgerSnap.cycle.deepseekTokens,
      cycleStartMs,
      cycleEndMs,
      calibration: calibrationActive ? {
        atMs: calibration.atMs,
        remainingCredits: calibration.remainingCredits,
        addedCredits: deepseekAdded,
        addedCalls: ledgerSnap.cycle.deepseekSinceCalls
      } : null,
      calibrationStale
    },
    tiers: {
      deepseek: phaseAt(at, "deepseek", { holidays }),
      step5: settings.oldPlan ? null : phaseAt(at, "step5", { holidays })
    },
    buckets: buckets.map((b) => ({
      type: String(b && b.type || ""),
      total: num(b && b.total),
      remaining: num(b && b.remaining),
      usedPercent: Number.isFinite(Number(b && b.used_percent)) ? Number(b.used_percent) : null,
      resetsAtMs: num(b && b.resets_at_ms),
      expiresAtMs: num(b && b.expires_at_ms)
    })),
    ledger: ledgerSnap,
    schedule: SCHEDULE_TEXT
  };
}

/* ------------------------------- ledger billing ------------------------------- */

function createStreamBilling(ledger) {
  return (options, next) => {
    const downstream = next();
    if (streamDepth.getStore() !== undefined) return downstream;
    const startedAt = Date.now();
    ledger.markLive(startedAt);
    const sessionId = options === null || options === undefined ? undefined : options.sessionId;
    return (async function* pricedStream() {
      let usage = null;
      const iterator = downstream[Symbol.asyncIterator]();
      let completed = false;
      try {
        for (;;) {
          const step = await streamDepth.run(1, () => iterator.next());
          if (step.done) break;
          const chunk = step.value;
          if (chunk !== null && chunk !== undefined && chunk.type === "usage" && chunk.usage !== null && chunk.usage !== undefined) usage = chunk.usage;
          yield chunk;
        }
        completed = true;
      } finally {
        if (completed === false) {
          try { await iterator.return?.(); } catch (error) { /* upstream gone */ }
        }
        if (usage !== null) {
          try {
            const model = options === null || options === undefined ? "" : options.model;
            const provider = options === null || options === undefined ? "" : options.provider;
            if (isStepfunCall(provider, model)) {
              ledger.account({
                atMs: startedAt,
                model: canonicalModel(model),
                input: Number(usage.inputTokens) || 0,
                cacheRead: Number(usage.cacheReadTokens) || 0,
                cacheWrite: Number(usage.cacheWriteTokens) || 0,
                output: Number(usage.outputTokens) || 0,
                reasoning: Number(usage.reasoningTokens) || 0,
                calls: 1,
                key: typeof sessionId === "string" && sessionId !== "" ? sessionId + "#live-" + String(startedAt) : "",
                live: true
              });
            }
          } catch (error) {
            console.warn("[dsh-stepfun-quota] 计费失败: " + String(error === undefined || error === null ? "" : error.message || error));
          }
        }
      }
    })();
  };
}

/* ------------------------------- main plugin ------------------------------- */

export function apply(ctx) {
  const ledger = new Ledger(LEDGER_FILE);
  ctx.effect(() => () => ledger.close(), "dsh-stepfun-quota: ledger flush");

  let usageCache = { at: 0, payload: undefined, inflight: undefined };
  let lastCycle = null;

  function invalidateUsage() { usageCache = { at: 0, payload: undefined, inflight: undefined }; }

  const streams = new Set();
  let streamTimer;
  const unsubscribe = ledger.observe(() => {
    if (streams.size === 0) return;
    if (streamTimer !== undefined) return;
    streamTimer = setTimeout(() => {
      streamTimer = undefined;
      if (streams.size === 0) return;
      const body = JSON.stringify(ledgerPayload());
      for (const sink of streams) {
        try { sink.write("event: ledger\ndata: " + body + "\n\n"); } catch (error) { streams.delete(sink); }
      }
    }, 400);
    streamTimer.unref?.();
  });
  ctx.effect(() => () => {
    unsubscribe();
    if (streamTimer !== undefined) clearTimeout(streamTimer);
    for (const sink of streams) { try { sink.end(); } catch (error) { /* gone */ } }
    streams.clear();
  }, "dsh-stepfun-quota: ledger stream");

  function ledgerPayload() {
    const settings = readStore();
    const at = Date.now();
    const cycle = lastCycle === null ? { start: at - 30 * DAY_MS, end: at + DAY_MS } : lastCycle;
    return { ok: true, at, ledger: ledger.snapshot(at, cycle.start, cycle.end, { oldPlan: settings.oldPlan, holidays: holidaysOf(settings.extraHolidays) }) };
  }

  function settingsPayload() {
    const settings = readStore();
    return {
      ok: true,
      settings: {
        hasKey: settings.apiKey !== "",
        keyHint: maskKey(settings.apiKey),
        oldPlan: settings.oldPlan,
        extraHolidays: settings.extraHolidays,
        autoSync: settings.autoSync,
        routeId: settings.routeId,
        apiKeyEnv: settings.apiKeyEnv,
        lastSync: settings.lastSync,
        deepseekCalibration: settings.deepseekCalibration
      },
      schedule: SCHEDULE_TEXT,
      holidays: { builtIn: DEFAULT_HOLIDAYS.length, extra: settings.extraHolidays.length },
      ledger: ledgerPayload().ledger
    };
  }

  async function fetchUsagePayload(apiKey) {
    const response = await proxyFetch(new URL(USAGE_URL), { headers: { authorization: apiKey, accept: "application/json" }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const text = await response.text().catch(() => "");
    let payload;
    try { payload = JSON.parse(text); } catch (error) { payload = undefined; }
    if (response.ok === false || payload === null || typeof payload !== "object") {
      const message = payload !== null && typeof payload === "object" && payload.error !== null && typeof payload.error === "object" && typeof payload.error.message === "string"
        ? payload.error.message
        : text.slice(0, 200) || ("HTTP " + String(response.status));
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  async function loadUsage(force) {
    const settings = readStore();
    if (settings.apiKey === "") {
      return { ok: false, error: "missing-key", message: "还没有填写 Step API Key", fetchedAt: Date.now() };
    }
    const now = Date.now();
    const fresh = usageCache.payload !== undefined && now - usageCache.at < CACHE_TTL_MS;
    if (fresh && (force !== true || now - usageCache.at < FORCE_FLOOR_MS)) {
      const snapshot = snapshotOf(usageCache.payload, Date.now(), settings, ledger);
      snapshot.fetchedAt = usageCache.at;
      snapshot.cached = true;
      lastCycle = { start: snapshot.cycleStartMs, end: snapshot.cycleEndMs };
      return snapshot;
    }
    if (usageCache.inflight !== undefined) return await usageCache.inflight;
    const inflight = (async () => {
      try {
        const payload = await fetchUsagePayload(settings.apiKey);
        usageCache.payload = payload;
        usageCache.at = Date.now();
        const snapshot = snapshotOf(payload, Date.now(), settings, ledger);
        snapshot.fetchedAt = usageCache.at;
        snapshot.cached = false;
        lastCycle = { start: snapshot.cycleStartMs, end: snapshot.cycleEndMs };
        return snapshot;
      } catch (error) {
        const status = Number(error && error.status) || 0;
        const failed = {
          ok: false,
          error: status === 401 || status === 403 ? "invalid-key" : status > 0 ? "http-" + String(status) : "network",
          message: String(error && error.message || error),
          fetchedAt: Date.now()
        };
        usageCache.payload = undefined;
        usageCache.at = Date.now();
        return failed;
      }
    })();
    usageCache.inflight = inflight;
    try { return await inflight; } finally { if (usageCache.inflight === inflight) usageCache.inflight = undefined; }
  }

  /* ---------------------------- model connection sync ---------------------------- */

  const serviceOf = (name) => {
    try { return ctx.get(name); } catch (error) { return undefined; }
  };
  const configEditor = serviceOf("configEditor");
  const credentials = serviceOf("credentials");

  function readRoute(settings) {
    try {
      if (configEditor === undefined || configEditor === null || typeof configEditor.entries !== "function") return undefined;
      const entry = configEditor.entries().find((item) => item !== null && item.options !== undefined && item.options.id === "llm-pi-ai");
      if (entry === undefined) return undefined;
      const config = entry.options.config;
      const providers = config !== null && config !== undefined ? config.providers : undefined;
      const route = providers !== null && providers !== undefined ? providers[settings.routeId] : undefined;
      return route !== null && typeof route === "object" ? route : undefined;
    } catch (error) { return undefined; }
  }

  function isChatModel(m) {
    if (m === null || typeof m !== "object" || typeof m.id !== "string") return false;
    if (m.model_type === "大语言模型") return true;
    return Array.isArray(m.supported_protocols) && m.supported_protocols.includes("chat");
  }

  function modelEntryFromApi(m, previous) {
    const id = String(m.id);
    const entry = { id, name: MODEL_NAMES[id] || (previous && typeof previous.name === "string" ? previous.name : id) };
    const context = Number(m.max_input_tokens);
    if (Number.isFinite(context) && context > 0) entry.contextWindow = context;
    const output = Number(m.max_output_tokens);
    if (Number.isFinite(output) && output > 0) entry.maxTokens = output;
    if (m.enable_vision_input === true) entry.input = ["text", "image"];
    const efforts = Array.isArray(m.reasoning_effort_support_list) ? m.reasoning_effort_support_list.filter((e) => typeof e === "string" && e !== "") : [];
    if (efforts.length > 0) entry.reasoningEfforts = Object.fromEntries(efforts.map((e) => [e, e]));
    return entry;
  }

  async function fetchModels(apiKey) {
    const response = await proxyFetch(new URL(MODELS_URL), { headers: { authorization: apiKey, accept: "application/json" }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const text = await response.text().catch(() => "");
    let payload;
    try { payload = JSON.parse(text); } catch (error) { payload = undefined; }
    if (response.ok === false || payload === null || typeof payload !== "object") {
      const error = new Error(text.slice(0, 200) || ("HTTP " + String(response.status)));
      error.status = response.status;
      throw error;
    }
    return Array.isArray(payload.data) ? payload.data : [];
  }

  let syncRunning = false;
  function recordSync(report) {
    const settings = readStore();
    settings.lastSync = report;
    writeStore(settings);
  }

  async function runModelSync() {
    if (syncRunning === true) return { status: "busy", message: "同步正在进行" };
    syncRunning = true;
    try {
      const settings = readStore();
      if (settings.apiKey === "") return { status: "no-key", message: "还没有填写 Step API Key" };
      let models;
      try { models = await fetchModels(settings.apiKey); }
      catch (error) {
        const report = { status: "unreachable", message: String(error && error.message || error), at: Date.now(), count: 0 };
        recordSync(report);
        return report;
      }
      const previous = readRoute(settings);
      const previousModels = new Map();
      if (previous !== undefined && Array.isArray(previous.models)) for (const entry of previous.models) if (entry && typeof entry.id === "string") previousModels.set(entry.id, entry);
      const chat = models.filter(isChatModel).map((m) => modelEntryFromApi(m, previousModels.get(String(m.id))));
      if (chat.length === 0) {
        const report = { status: "empty", message: "StepFun 没有返回可用的大语言模型", at: Date.now(), count: 0 };
        recordSync(report);
        return report;
      }
      if (configEditor === undefined || configEditor === null || typeof configEditor.edit !== "function") {
        const report = { status: "no-editor", message: "配置编辑器不可用，未写入模型连接", at: Date.now(), count: chat.length };
        recordSync(report);
        return report;
      }
      const entry = configEditor.entries().find((item) => item !== null && item.options !== undefined && item.options.id === "llm-pi-ai");
      if (entry === undefined) {
        const report = { status: "no-entry", message: "当前 profile 没有 llm-pi-ai 配置项", at: Date.now(), count: chat.length };
        recordSync(report);
        return report;
      }
      const route = {
        displayName: "StepFun Step Plan",
        apiKeyEnv: settings.apiKeyEnv,
        api: "openai-completions",
        baseURL: "https://api.stepfun.com/step_plan/v1",
        defaultContextWindow: 262144,
        defaultMaxTokens: 32000,
        models: chat
      };
      try {
        if (credentials !== undefined && credentials !== null && typeof credentials.set === "function") await credentials.set(settings.apiKeyEnv, settings.apiKey);
      } catch (error) { /* the route may still resolve the env fallback */ }
      try {
        await configEditor.edit(entry, (current, inherited) => {
          const base = current !== null && typeof current === "object" ? current : inherited !== null && typeof inherited === "object" ? inherited : {};
          const providers = base.providers !== null && typeof base.providers === "object" ? base.providers : {};
          return { ...base, providers: { ...providers, [settings.routeId]: route } };
        });
      } catch (error) {
        const report = { status: "failed", message: String(error && error.message || error), at: Date.now(), count: chat.length };
        recordSync(report);
        return report;
      }
      const report = { status: "configured", message: "已写入 " + String(chat.length) + " 个模型连接", at: Date.now(), count: chat.length };
      recordSync(report);
      return report;
    } finally {
      syncRunning = false;
    }
  }

  function modelsPayload() {
    const settings = readStore();
    const route = readRoute(settings);
    return {
      ok: true,
      services: { configEditor: configEditor !== undefined && configEditor !== null, credentials: credentials !== undefined && credentials !== null },
      settings: { autoSync: settings.autoSync, routeId: settings.routeId, apiKeyEnv: settings.apiKeyEnv, hasKey: settings.apiKey !== "", lastSync: settings.lastSync },
      route: route === undefined ? null : { displayName: route.displayName, baseURL: route.baseURL, models: Array.isArray(route.models) ? route.models.map((m) => m.id) : [] }
    };
  }

  function scheduleAutoSync() {
    const timer = setTimeout(() => {
      const settings = readStore();
      if (settings.autoSync === true && settings.apiKey !== "") runModelSync().catch(() => {});
    }, 1500);
    timer.unref?.();
  }

  /* ---------------------------------- routes ---------------------------------- */

  async function handler(req, res) {
    try { await route(req, res); }
    catch (error) {
      if (res.headersSent === true) { res.destroy(); return; }
      sendJson(res, 500, { ok: false, error: "internal", message: String(error && error.message || error) });
    }
  }

  async function route(req, res) {
    if (trusted(req) === false) { sendJson(res, 403, { ok: false, error: "forbidden" }); return; }
    const method = req.method === undefined ? "GET" : req.method;
    const url = new URL(req.url === undefined ? BASE : req.url, "http://127.0.0.1");
    const tail = url.pathname.indexOf(BASE) === 0 ? url.pathname.slice(BASE.length) : url.pathname;
    const writable = tail === "/settings" || tail === "/ledger/reset" || tail === "/models/sync";
    if (method !== "GET" && method !== "HEAD" && (writable === false || method !== "POST")) {
      sendJson(res, 405, { ok: false, error: "method-not-allowed" });
      return;
    }

    if (tail === "" || tail === "/" || tail === "/usage") {
      if (method === "HEAD") { res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(); return; }
      sendJson(res, 200, await loadUsage(url.searchParams.get("refresh") === "1"));
      return;
    }
    if (tail === "/ledger") { sendJson(res, 200, ledgerPayload()); return; }
    if (tail === "/settings") {
      if (method === "GET" || method === "HEAD") { sendJson(res, 200, settingsPayload()); return; }
      let body;
      try { body = await readJsonBody(req); } catch (error) { sendJson(res, 400, { ok: false, error: "bad-request", message: String(error.message || error) }); return; }
      const current = readStore();
      const next = { ...current };
      let keyChanged = false;
      if (typeof body.apiKey === "string" && body.apiKey.trim() !== "") { next.apiKey = body.apiKey.trim(); keyChanged = true; }
      if (body.clearKey === true) { next.apiKey = ""; keyChanged = true; }
      if (typeof body.oldPlan === "boolean") next.oldPlan = body.oldPlan;
      if (Array.isArray(body.extraHolidays)) next.extraHolidays = body.extraHolidays.filter((x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0, 200);
      if (typeof body.autoSync === "boolean") next.autoSync = body.autoSync;
      if (Object.prototype.hasOwnProperty.call(body, "deepseekCalibration")) {
        const rawCalibration = body.deepseekCalibration;
        if (rawCalibration === null) {
          next.deepseekCalibration = null;
        } else if (rawCalibration !== null && typeof rawCalibration === "object") {
          const hasPercent = Object.prototype.hasOwnProperty.call(rawCalibration, "remainingPercent");
          const usage = await loadUsage(false);
          if (usage === null || usage.ok !== true || usage.cycleEndMs <= 0 || !(usage.deepseek.capCredits > 0)) {
            sendJson(res, 400, { ok: false, error: "calibration-unavailable", message: "需要先成功读取当前套餐额度，才能保存预校对。" });
            return;
          }
          if (hasPercent) {
            const calibrated = calibrationFromPercent(usage.deepseek.capCredits, rawCalibration.remainingPercent, Date.now(), usage.cycleEndMs);
            if (calibrated === null) {
              sendJson(res, 400, { ok: false, error: "invalid-calibration", message: "预校对百分比必须是 0 到 100 之间的数字。" });
              return;
            }
            next.deepseekCalibration = calibrated;
          } else {
            const remainingCredits = Number(rawCalibration.remainingCredits);
            if (Number.isFinite(remainingCredits) === false || remainingCredits < 0) {
              sendJson(res, 400, { ok: false, error: "invalid-calibration", message: "预校对金额必须是不小于 0 的数字。" });
              return;
            }
            if (remainingCredits > usage.deepseek.capCredits + 0.5) {
              sendJson(res, 400, { ok: false, error: "calibration-too-high", message: "预校对剩余不能超过本月 DeepSeek 额度上限。" });
              return;
            }
            next.deepseekCalibration = {
              atMs: Date.now(),
              remainingCredits,
              capCredits: usage.deepseek.capCredits,
              cycleEndMs: usage.cycleEndMs
            };
          }
        } else {
          sendJson(res, 400, { ok: false, error: "invalid-calibration", message: "deepseekCalibration 必须是对象或 null。" });
          return;
        }
      }
      try { writeStore(next); } catch (error) { sendJson(res, 500, { ok: false, error: "write-failed", message: String(error.message || error) }); return; }
      invalidateUsage();
      if (keyChanged === true || body.oldPlan !== undefined) scheduleAutoSync();
      sendJson(res, 200, { ...settingsPayload(), saved: true });
      return;
    }
    if (tail === "/ledger/reset") {
      ledger.reset();
      invalidateUsage();
      sendJson(res, 200, { ok: true, ledger: ledgerPayload().ledger });
      return;
    }
    if (tail === "/models") { sendJson(res, 200, modelsPayload()); return; }
    if (tail === "/models/sync") {
      const report = await runModelSync();
      sendJson(res, 200, { ok: report.status === "configured", report, models: modelsPayload() });
      return;
    }
    if (tail === "/stream") {
      res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" });
      res.write("retry: 3000\n\n");
      res.write("event: ledger\ndata: " + JSON.stringify(ledgerPayload()) + "\n\n");
      streams.add(res);
      req.on("close", () => { streams.delete(res); });
      return;
    }
    if (tail === "/health") { sendJson(res, 200, { ok: true, plugin: name }); return; }
    sendJson(res, 404, { ok: false, error: "not-found" });
  }

  ctx.on("llm/stream", createStreamBilling(ledger), { global: true });
  ctx.effect(() => ctx.webServer.register({ kind: "prefix", path: BASE, handler }), "dsh-stepfun-quota: usage route");

  const warm = setTimeout(() => {
    try {
      const settings = readStore();
      const summary = backfillFromSessions({ ledger, sessionsRoot: sessionsRoot(), nowMs: Date.now(), retentionDays: LEDGER_RETENTION_DAYS, oldPlan: settings.oldPlan, holidays: holidaysOf(settings.extraHolidays) });
      if (summary.imported > 0) console.log("[dsh-stepfun-quota] 已从会话日志补记 " + String(summary.imported) + " 次调用（跳过 " + String(summary.skipped) + " 条）");
      ledger.prune(Date.now(), LEDGER_RETENTION_DAYS);
      if (settings.apiKey !== "") void loadUsage(false);
    } catch (error) {
      console.warn("[dsh-stepfun-quota] 会话日志回填失败: " + String(error && error.message || error));
    }
  }, 1500);
  warm.unref?.();
  ctx.effect(() => () => clearTimeout(warm), "dsh-stepfun-quota: warm-up");

  const warmModels = setTimeout(() => {
    const settings = readStore();
    if (settings.autoSync !== true || settings.apiKey === "") return;
    if (readRoute(settings) !== undefined) return;
    runModelSync().catch(() => {});
  }, 3500);
  warmModels.unref?.();
  ctx.effect(() => () => clearTimeout(warmModels), "dsh-stepfun-quota: model warm-up");
}
