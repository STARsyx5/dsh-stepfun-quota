/**
 * dsh-stepfun-quota — 本机 Step Plan 调用账本。
 *
 * 官方 /step_plan/v1/usage 只给总额度快照，不提供按模型的明细；
 * DeepSeek V4.1 Flash 的「月度上限为总额度 10%」只能从本机观察到
 * 的调用里推算。这里记录每次 llm/stream 调用的 token 桶（请求开始时刻），
 * 读取时按官方 Credit 价目现算（所以切换账号类型后历史也立即跟着变）。
 */
import fs from "node:fs";
import path from "node:path";
import { dateKeyOfDay, dayIndexAt, DAY_MS } from "./schedule.js";
import { canonicalModel, creditsOf } from "./pricing.js";

const LEDGER_VERSION = 1;
const MAX_ENTRIES = 40000;

function emptyDoc() {
  return { version: LEDGER_VERSION, entries: [], seen: {}, coverage: [], resetAt: 0, updatedAt: 0 };
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function emptyAgg() {
  return { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, reasoning: 0, calls: 0, credits: 0 };
}

function addEntry(agg, entry, credits) {
  agg.input += num(entry.input);
  agg.cacheRead += num(entry.cacheRead);
  agg.cacheWrite += num(entry.cacheWrite);
  agg.output += num(entry.output);
  agg.reasoning += num(entry.reasoning);
  agg.calls += Math.max(1, num(entry.calls) || 1);
  agg.credits += credits === null ? 0 : credits;
}

function finishAgg(agg) {
  const prompt = agg.input + agg.cacheRead + agg.cacheWrite;
  return {
    ...agg,
    tokens: prompt + agg.output,
    cacheHit: prompt > 0 ? agg.cacheRead / prompt : null
  };
}

export class Ledger {
  constructor(file) {
    this.file = file;
    this.doc = emptyDoc();
    this.observers = [];
    this.timer = undefined;
    this.dirty = false;
    this.liveSpan = null;
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, "utf8"));
      if (raw === null || typeof raw !== "object" || raw.version !== LEDGER_VERSION) return;
      const entries = Array.isArray(raw.entries) ? raw.entries.filter((e) => e !== null && typeof e === "object" && Number.isFinite(Number(e.at))) : [];
      const seen = raw.seen !== null && typeof raw.seen === "object" && Array.isArray(raw.seen) === false ? raw.seen : {};
      const coverage = Array.isArray(raw.coverage) ? raw.coverage.filter((s) => Array.isArray(s) && s.length === 2) : [];
      this.doc = { version: LEDGER_VERSION, entries, seen, coverage, resetAt: num(raw.resetAt), updatedAt: Number(raw.updatedAt) || 0 };
    } catch (error) {
      this.doc = emptyDoc();
    }
  }

  flush() {
    this.timer = undefined;
    if (this.dirty === false) return;
    this.dirty = false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const temp = this.file + ".tmp";
      fs.writeFileSync(temp, JSON.stringify(this.doc), "utf8");
      fs.renameSync(temp, this.file);
    } catch (error) {
      this.dirty = true;
    }
  }

  touch() {
    this.dirty = true;
    this.doc.updatedAt = Date.now();
    if (this.timer !== undefined) return;
    this.timer = setTimeout(() => this.flush(), 2000);
    this.timer.unref?.();
  }

  close() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.flush();
  }

  observe(fn) {
    if (typeof fn !== "function") return () => {};
    this.observers.push(fn);
    return () => {
      const at = this.observers.indexOf(fn);
      if (at !== -1) this.observers.splice(at, 1);
    };
  }

  notify() {
    for (const fn of this.observers.slice()) {
      try { fn(); } catch (error) { /* observers must not break accounting */ }
    }
  }

  hasSeen(key) {
    return Object.prototype.hasOwnProperty.call(this.doc.seen, String(key));
  }

  markSeen(key) {
    this.doc.seen[String(key)] = 1;
    this.touch();
  }

  covers(atMs) {
    const at = Number(atMs);
    if (Number.isFinite(at) === false) return false;
    if (this.doc.resetAt && at <= this.doc.resetAt) return true;
    for (const span of this.doc.coverage) {
      if (at >= span[0] && at <= span[1]) return true;
    }
    return false;
  }

  markLive(atMs) {
    const at = Number(atMs);
    if (Number.isFinite(at) === false) return;
    const spans = this.doc.coverage;
    // 每次启动单独计时，避免将进程离线期间的日志标记为已覆盖。
    if (!this.liveSpan) {
      this.liveSpan = [at, at];
      spans.push(this.liveSpan);
    }
    this.liveSpan[0] = Math.min(this.liveSpan[0], at);
    this.liveSpan[1] = Math.max(this.liveSpan[1], at);
    if (spans.length > 200) spans.splice(0, spans.length - 200);
  }

  /** Record one call. Tokens are stored raw; credits are derived on read. */
  account(record) {
    const at = Number(record.atMs);
    if (Number.isFinite(at) === false) return;
    if (this.doc.resetAt && at <= this.doc.resetAt) return;
    if (typeof record.key === "string" && record.key !== "") this.doc.seen[record.key] = 1;
    if (record.live === true) this.markLive(at);
    this.doc.entries.push({
      at,
      model: canonicalModel(record.model),
      input: num(record.input),
      cacheRead: num(record.cacheRead),
      cacheWrite: num(record.cacheWrite),
      output: num(record.output),
      reasoning: num(record.reasoning),
      calls: Math.max(1, num(record.calls) || 1),
      key: typeof record.key === "string" ? record.key : ""
    });
    if (this.doc.entries.length > MAX_ENTRIES) this.doc.entries.splice(0, this.doc.entries.length - MAX_ENTRIES);
    this.touch();
    this.notify();
  }

  reset(atMs = Date.now()) {
    const previous = this.doc;
    const pending = this.dirty;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.doc = emptyDoc();
    this.doc.resetAt = atMs;
    this.dirty = true;
    this.flush();
    if (this.dirty) {
      this.doc = previous;
      this.dirty = pending;
      if (pending) this.touch();
      throw new Error("无法保存清空结果，请检查本机账本的写入权限。");
    }
    this.liveSpan = null;
    this.notify();
  }

  prune(nowMs, retentionDays) {
    const days = Number(retentionDays);
    if (Number.isFinite(days) === false || days <= 0) return;
    const cutoff = nowMs - days * DAY_MS;
    const before = this.doc.entries.length;
    this.doc.entries = this.doc.entries.filter((entry) => Number(entry.at) >= cutoff);
    if (this.doc.entries.length !== before) this.touch();
  }

  /**
   * Aggregates for today (Beijing date) and for the Step Plan billing cycle.
   * @param options - { oldPlan, holidays, sinceMs } used to re-derive credits;
   *   sinceMs additionally reports DeepSeek credits recorded at or after that time.
   */
  snapshot(nowMs, cycleStartMs, cycleEndMs, options = {}) {
    const todayKey = dateKeyOfDay(dayIndexAt(nowMs));
    const today = emptyAgg();
    const cycle = emptyAgg();
    const deepseek = emptyAgg();
    const sinceMs = options.sinceMs === undefined || options.sinceMs === null ? null : Number(options.sinceMs);
    const since = Number.isFinite(sinceMs) ? sinceMs : null;
    const deepseekSince = emptyAgg();
    const start = Number.isFinite(cycleStartMs) ? cycleStartMs : nowMs - 30 * DAY_MS;
    const end = Number.isFinite(cycleEndMs) ? cycleEndMs : nowMs + DAY_MS;
    for (const entry of this.doc.entries) {
      const at = Number(entry.at);
      if (!Number.isFinite(at) || at > nowMs) continue;
      const priced = creditsOf(entry, entry.model, at, options);
      const credits = priced === null ? null : priced.credits;
      if (dateKeyOfDay(dayIndexAt(at)) === todayKey) addEntry(today, entry, credits);
      if (at >= start && at < end) {
        addEntry(cycle, entry, credits);
        if (canonicalModel(entry.model) === "deepseek-v4.1-flash") {
          addEntry(deepseek, entry, credits);
          if (since !== null && at >= since) addEntry(deepseekSince, entry, credits);
        }
      }
    }
    const todayOut = finishAgg(today);
    const cycleOut = finishAgg(cycle);
    return {
      at: nowMs,
      today: todayOut,
      cycle: {
        ...cycleOut,
        deepseekCredits: deepseek.credits,
        deepseekCalls: deepseek.calls,
        deepseekTokens: finishAgg(deepseek).tokens,
        deepseekSinceCredits: deepseekSince.credits,
        deepseekSinceCalls: deepseekSince.calls,
        deepseekSinceTokens: finishAgg(deepseekSince).tokens
      },
      entries: this.doc.entries.length
    };
  }
}
