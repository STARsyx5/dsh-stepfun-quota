import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import zlib from "node:zlib";
import {
  DEFAULT_HOLIDAYS, PEAK_WINDOWS, dateKeyOfDay, dayIndexAt, holidaysOf, isPeakAt, oneMonthBefore, phaseAt, weekdayOfDay
} from "../lib/host/schedule.js";
import { canonicalModel, creditsOf, isPeakFor, isStepfunCall, rateOf } from "../lib/host/pricing.js";
import { Ledger } from "../lib/host/ledger.js";
import { DASHBOARD_PLAN_PATH, requestDashboard, updatedCookie } from "../lib/host/website.js";
import { backfillFromSessions, decodeZstdFrames } from "../lib/host/backfill.js";
import { applyModelPreferences, calibrationFromPercent, normalizeCalibration, normalizeWebSession, registerHost, sanitizeModelEntry, sanitizeModelPrefs, snapshotOf, subscriptionMonthWindow, summarizeWebDeepseek } from "../lib/host/index.js";

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try { await fn(); passed += 1; console.log("ok  " + name); }
  catch (error) { failed += 1; console.error("FAIL " + name); console.error(error); process.exitCode = 1; }
}
const at = (iso) => Date.parse(iso);
const HOLIDAYS = holidaysOf([]);

await test("default holiday calendar is populated", () => {
  assert.ok(DEFAULT_HOLIDAYS.length > 40);
  assert.ok(DEFAULT_HOLIDAYS.includes("2026-10-01"));
  assert.ok(DEFAULT_HOLIDAYS.includes("2027-02-05"));
});

await test("peak windows are 09-12 and 14-18 Beijing on weekdays", () => {
  assert.equal(isPeakAt(at("2026-12-24T10:00:00+08:00"), "deepseek"), true);
  assert.equal(isPeakAt(at("2026-12-24T12:00:00+08:00"), "deepseek"), false);
  assert.equal(isPeakAt(at("2026-12-24T13:59:59+08:00"), "deepseek"), false);
  assert.equal(isPeakAt(at("2026-12-24T14:00:00+08:00"), "deepseek"), true);
  assert.equal(isPeakAt(at("2026-12-24T18:00:00+08:00"), "deepseek"), false);
  assert.equal(isPeakAt(at("2026-12-26T10:00:00+08:00"), "deepseek"), false);
});

await test("DeepSeek excludes holidays, new Step 5 does not, legacy Step 5 is flat", () => {
  const holidayPeak = at("2026-10-01T10:00:00+08:00");
  assert.equal(isPeakAt(holidayPeak, "deepseek"), false);
  assert.equal(isPeakAt(holidayPeak, "step5"), true);
  assert.equal(isPeakAt(holidayPeak, "step5", { oldPlan: true }), false);
  assert.equal(isPeakAt(at("2026-12-24T10:00:00+08:00"), "step5", { oldPlan: true }), false);
});

await test("phaseAt reports the current phase and next boundary", () => {
  const now = at("2026-12-24T12:52:00+08:00");
  const phase = phaseAt(now, "deepseek", { holidays: HOLIDAYS });
  assert.equal(phase.peak, false);
  assert.equal(phase.toMs, at("2026-12-24T14:00:00+08:00"));
  assert.equal(phase.nextPeak, true);
  assert.equal(phase.weekend, false);
  assert.equal(phaseAt(now, "step5", { oldPlan: true }), null);
});

await test("phaseAt skips a holiday for DeepSeek but not for new Step 5", () => {
  const now = at("2026-10-01T10:00:00+08:00");
  const ds = phaseAt(now, "deepseek", { holidays: HOLIDAYS });
  assert.equal(ds.peak, false);
  assert.equal(ds.holiday, true);
  const s5 = phaseAt(now, "step5", { holidays: HOLIDAYS });
  assert.equal(s5.peak, true);
});

await test("oneMonthBefore stays on the same Beijing wall-clock time", () => {
  const before = oneMonthBefore(at("2026-12-26T18:42:19+08:00"));
  assert.equal(before, at("2026-11-26T18:42:19+08:00"));
});

await test("canonicalModel strips provider prefixes and isStepfunCall recognises Step Plan routes", () => {
  assert.equal(canonicalModel("stepfun-plan/deepseek-v4.1-flash"), "deepseek-v4.1-flash");
  assert.equal(canonicalModel("step-5"), "step-5");
  assert.equal(isStepfunCall("magpie", "stepfun-plan/step-5"), true);
  assert.equal(isStepfunCall("stepfun-plan", "deepseek-v4.1-flash"), true);
  assert.equal(isStepfunCall("deepseek", "deepseek-v4.1-flash"), false);
});

await test("DeepSeek credits are 2x in peak and 1x off-peak", () => {
  const buckets = { input: 5, cacheRead: 0, cacheWrite: 0, output: 1 };
  assert.equal(creditsOf(buckets, "deepseek-v4.1-flash", at("2026-12-24T10:00:00+08:00"), { holidays: HOLIDAYS }).credits, 18);
  assert.equal(creditsOf(buckets, "deepseek-v4.1-flash", at("2026-12-24T12:30:00+08:00"), { holidays: HOLIDAYS }).credits, 9);
  assert.equal(creditsOf(buckets, "deepseek-v4.1-flash", at("2026-10-01T10:00:00+08:00"), { holidays: HOLIDAYS }).credits, 9);
  assert.equal(creditsOf({ input: 0, cacheRead: 100, cacheWrite: 0, output: 0 }, "deepseek-v4.1-flash", at("2026-12-24T12:30:00+08:00"), { holidays: HOLIDAYS }).credits, 2);
});

await test("Step 5 new account doubles at peak; old account stays flat; flat models ignore peak", () => {
  const buckets = { input: 1, cacheRead: 0, cacheWrite: 0, output: 1 };
  assert.equal(creditsOf(buckets, "step-5", at("2026-12-24T10:00:00+08:00"), { oldPlan: false, holidays: HOLIDAYS }).credits, 54);
  assert.equal(creditsOf(buckets, "step-5", at("2026-12-24T10:00:00+08:00"), { oldPlan: true, holidays: HOLIDAYS }).credits, 27);
  assert.equal(creditsOf(buckets, "step-3.7-flash", at("2026-12-24T10:00:00+08:00"), { holidays: HOLIDAYS }).credits, 9.45);
});

await test("old account is flat for every Step model but DeepSeek still peaks", () => {
  const peak = at("2026-12-24T10:00:00+08:00");
  const off = at("2026-12-24T12:30:00+08:00");
  for (const model of ["step-5", "step-5-preview", "step-3.7-flash", "step-3.5-flash", "stepaudio-2.5-chat"]) {
    assert.equal(isPeakFor(model, peak, { oldPlan: true, holidays: HOLIDAYS }), false, model);
    assert.equal(creditsOf({ input: 1, output: 0 }, model, peak, { oldPlan: true, holidays: HOLIDAYS }).peak, false, model);
  }
  assert.equal(isPeakFor("deepseek-v4.1-flash", peak, { oldPlan: true, holidays: HOLIDAYS }), true);
  assert.equal(isPeakFor("deepseek-v4.1-flash", off, { oldPlan: true, holidays: HOLIDAYS }), false);
  assert.equal(isPeakFor("step-5", peak, { oldPlan: false, holidays: HOLIDAYS }), true);
  assert.equal(isPeakFor("step-5", peak, { holidays: HOLIDAYS }), true);
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-stepfun-quota-test-"));
const ledgerFile = path.join(tmp, "ledger.json");

await test("snapshot tiers reflect the selected account type", () => {
  const ledger = new Ledger(path.join(tmp, "account-type.json"));
  const now = at("2026-12-24T10:00:00+08:00");
  const cycleEndMs = at("2026-12-26T18:42:19+08:00");
  const payload = { quota: { credit_buckets: [{ type: "subscription", total: 100000, remaining: 100000, resets_at_ms: cycleEndMs }] } };
  const oldSnap = snapshotOf(payload, now, { oldPlan: true, extraHolidays: [], deepseekCalibration: null }, ledger);
  assert.equal(oldSnap.tiers.step5, null);
  assert.equal(oldSnap.tiers.deepseek.peak, true);
  assert.equal(oldSnap.oldPlan, true);
  const newSnap = snapshotOf(payload, now, { oldPlan: false, extraHolidays: [], deepseekCalibration: null }, ledger);
  assert.equal(newSnap.tiers.step5.peak, true);
  assert.equal(newSnap.tiers.deepseek.peak, true);
  ledger.close();
});

await test("ledger aggregates today and cycle, including DeepSeek credits", () => {
  const ledger = new Ledger(ledgerFile);
  ledger.account({ atMs: at("2026-12-24T10:00:00+08:00"), model: "stepfun-plan/deepseek-v4.1-flash", input: 1000, cacheRead: 0, cacheWrite: 0, output: 100, calls: 1, key: "s#1" });
  ledger.account({ atMs: at("2026-12-24T12:30:00+08:00"), model: "stepfun-plan/deepseek-v4.1-flash", input: 2000, cacheRead: 0, cacheWrite: 0, output: 100, calls: 1, key: "s#2" });
  ledger.account({ atMs: at("2026-12-24T12:30:00+08:00"), model: "stepfun-plan/step-5", input: 10, cacheRead: 0, cacheWrite: 0, output: 10, calls: 1, key: "s#3" });
  const now = at("2026-12-24T13:00:00+08:00");
  const snap = ledger.snapshot(now, at("2026-11-26T18:42:19+08:00"), at("2026-12-26T18:42:19+08:00"), { oldPlan: false, holidays: HOLIDAYS });
  assert.equal(snap.today.calls, 3);
  assert.equal(snap.cycle.deepseekCalls, 2);
  assert.equal(snap.cycle.deepseekCredits, 2800 + 2400);
  assert.equal(snap.today.cacheHit, 0);
  ledger.close();
});

await test("ledger persists to disk and loads back", () => {
  const ledger = new Ledger(ledgerFile);
  assert.equal(ledger.doc.entries.length, 3);
  assert.equal(ledger.hasSeen("s#1"), true);
  ledger.close();
});

await test("coverage prevents double billing after a live call", () => {
  const file = path.join(tmp, "coverage.json");
  const ledger = new Ledger(file);
  ledger.markLive(1000);
  ledger.markLive(2000);
  assert.equal(ledger.covers(1500), true);
  assert.equal(ledger.covers(500), false);
  ledger.close();
});

await test("backfill decodes multi-frame zstd logs and imports only Step Plan calls", () => {
  const sessions = path.join(tmp, "sessions");
  const dir = path.join(sessions, "workspace", "session-x");
  fs.mkdirSync(dir, { recursive: true });
  const line1 = JSON.stringify({ type: "assistant/message", seq: 1, time: at("2026-12-24T10:00:00+08:00"), data: { usage: { inputTokens: 1000, outputTokens: 100, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0 }, message: { source: { provider: "magpie", model: "stepfun-plan/deepseek-v4.1-flash" } } } });
  const line2 = JSON.stringify({ type: "assistant/message", seq: 2, time: at("2026-12-24T10:01:00+08:00"), data: { usage: { inputTokens: 10, outputTokens: 10 }, message: { source: { provider: "deepseek", model: "deepseek-v4.1-flash" } } } });
  const line3 = JSON.stringify({ type: "assistant/message", seq: 3, time: at("2026-12-24T12:30:00+08:00"), data: { usage: { inputTokens: 2000, outputTokens: 100 }, message: { source: { provider: "magpie", model: "stepfun-plan/deepseek-v4.1-flash" } } } });
  const body = Buffer.concat([zlib.zstdCompressSync(Buffer.from(line1 + "\n")), zlib.zstdCompressSync(Buffer.from(line2 + "\n")), zlib.zstdCompressSync(Buffer.from(line3 + "\n"))]);
  fs.writeFileSync(path.join(dir, "session.v4.jsonl.zstd"), body);
  assert.equal(decodeZstdFrames(body).split("\n").filter(Boolean).length, 3);
  const ledger = new Ledger(path.join(tmp, "backfill.json"));
  const first = backfillFromSessions({ ledger, sessionsRoot: sessions, nowMs: at("2026-12-24T13:00:00+08:00"), retentionDays: 60, oldPlan: false, holidays: HOLIDAYS });
  assert.equal(first.imported, 2);
  const second = backfillFromSessions({ ledger, sessionsRoot: sessions, nowMs: at("2026-12-24T13:00:00+08:00"), retentionDays: 60, oldPlan: false, holidays: HOLIDAYS });
  assert.equal(second.imported, 0);
  assert.equal(ledger.doc.entries.length, 2);
  ledger.close();
});

await test("backfill respects a live coverage span", () => {
  const ledger = new Ledger(path.join(tmp, "coverage2.json"));
  ledger.markLive(at("2026-12-24T09:00:00+08:00"));
  ledger.markLive(at("2026-12-24T11:00:00+08:00"));
  const result = backfillFromSessions({ ledger, sessionsRoot: path.join(tmp, "sessions"), nowMs: at("2026-12-24T13:00:00+08:00"), retentionDays: 60, oldPlan: false, holidays: HOLIDAYS });
  assert.equal(result.imported, 1);
  ledger.close();
});

await test("peak windows count is 2", () => {
  assert.equal(PEAK_WINDOWS.length, 2);
  assert.equal(dateKeyOfDay(dayIndexAt(at("2026-12-24T12:52:00+08:00"))), "2026-12-24");
  assert.equal(weekdayOfDay(dayIndexAt(at("2026-12-24T12:52:00+08:00"))), 4);
});

await test("calibration subtracts only DeepSeek credits recorded after it", () => {
  const ledger = new Ledger(path.join(tmp, "calibration.json"));
  ledger.account({ atMs: at("2026-12-24T10:00:00+08:00"), model: "stepfun-plan/deepseek-v4.1-flash", input: 1000, cacheRead: 0, cacheWrite: 0, output: 100, calls: 1, key: "cal#1" });
  ledger.account({ atMs: at("2026-12-24T12:30:00+08:00"), model: "stepfun-plan/deepseek-v4.1-flash", input: 2000, cacheRead: 0, cacheWrite: 0, output: 100, calls: 1, key: "cal#2" });
  const cycleEndMs = at("2026-12-26T18:42:19+08:00");
  const cycleStartMs = oneMonthBefore(cycleEndMs);
  const since = ledger.snapshot(at("2026-12-24T13:00:00+08:00"), cycleStartMs, cycleEndMs, { oldPlan: false, holidays: HOLIDAYS, sinceMs: at("2026-12-24T11:00:00+08:00") });
  assert.equal(since.cycle.deepseekSinceCredits, 2400);
  assert.equal(since.cycle.deepseekSinceCalls, 1);
  const payload = { quota: { credit_buckets: [{ type: "subscription", total: 100000, remaining: 100000, used_percent: 0, resets_at_ms: cycleEndMs, expires_at_ms: cycleEndMs }] } };
  const calibration = normalizeCalibration({ atMs: at("2026-12-24T11:00:00+08:00"), remainingCredits: 5000, capCredits: 10000, cycleEndMs });
  assert.ok(calibration);
  const snap = snapshotOf(payload, at("2026-12-24T13:00:00+08:00"), { oldPlan: false, extraHolidays: [], deepseekCalibration: calibration }, ledger);
  assert.equal(snap.deepseek.capCredits, 10000);
  assert.equal(snap.deepseek.ledgerCredits, 5200);
  assert.equal(snap.deepseek.remainingCredits, 2600);
  assert.equal(snap.deepseek.usedCredits, 7400);
  assert.equal(snap.deepseek.calibration.addedCredits, 2400);
  assert.equal(snap.deepseek.calibration.addedCalls, 1);
  assert.equal(snap.deepseek.calibrationStale, null);
  ledger.close();
});

await test("calibration expires when the cycle or DeepSeek cap changes", () => {
  const ledger = new Ledger(path.join(tmp, "calibration.json"));
  const cycleEndMs = at("2026-12-26T18:42:19+08:00");
  const calibration = normalizeCalibration({ atMs: at("2026-12-24T11:00:00+08:00"), remainingCredits: 5000, capCredits: 10000, cycleEndMs });
  const settings = { oldPlan: false, extraHolidays: [], deepseekCalibration: calibration };
  const now = at("2026-12-24T13:00:00+08:00");
  const nextCycle = { quota: { credit_buckets: [{ type: "subscription", total: 100000, remaining: 95000, resets_at_ms: at("2027-01-26T18:42:19+08:00") }] } };
  const cycleSnap = snapshotOf(nextCycle, now, settings, ledger);
  assert.equal(cycleSnap.deepseek.calibration, null);
  assert.equal(cycleSnap.deepseek.calibrationStale, "cycle");
  assert.equal(cycleSnap.deepseek.remainingCredits, 10000);
  assert.equal(cycleSnap.deepseek.ledgerCredits, 0);
  const nextCap = { quota: { credit_buckets: [{ type: "subscription", total: 200000, remaining: 190000, resets_at_ms: cycleEndMs }] } };
  const capSnap = snapshotOf(nextCap, now, settings, ledger);
  assert.equal(capSnap.deepseek.calibration, null);
  assert.equal(capSnap.deepseek.calibrationStale, "cap");
  assert.equal(capSnap.deepseek.remainingCredits, 14800);
  ledger.close();
});

await test("calibration clamps at zero and normalizeCalibration rejects invalid values", () => {
  assert.equal(normalizeCalibration(null), null);
  assert.equal(normalizeCalibration({ atMs: 0, remainingCredits: 1, capCredits: 1, cycleEndMs: 1 }), null);
  const clamped = normalizeCalibration({ atMs: 10, remainingCredits: 20, capCredits: 10, cycleEndMs: 30 });
  assert.equal(clamped.remainingCredits, 10);
  const ledger = new Ledger(path.join(tmp, "calibration-zero.json"));
  ledger.account({ atMs: at("2026-12-24T12:30:00+08:00"), model: "stepfun-plan/deepseek-v4.1-flash", input: 2000, cacheRead: 0, cacheWrite: 0, output: 100, calls: 1, key: "cal#3" });
  const cycleEndMs = at("2026-12-26T18:42:19+08:00");
  const calibration = normalizeCalibration({ atMs: at("2026-12-24T11:00:00+08:00"), remainingCredits: 1000, capCredits: 10000, cycleEndMs });
  const payload = { quota: { credit_buckets: [{ type: "subscription", total: 100000, remaining: 100000, resets_at_ms: cycleEndMs }] } };
  const snap = snapshotOf(payload, at("2026-12-24T13:00:00+08:00"), { oldPlan: false, extraHolidays: [], deepseekCalibration: calibration }, ledger);
  assert.equal(snap.deepseek.remainingCredits, 0);
  assert.equal(snap.deepseek.usedCredits, 10000);
  ledger.close();
});


await test("calibration accepts the official remaining percentage", () => {
  const cycleEndMs = at("2026-12-26T18:42:19+08:00");
  const atMs = at("2026-12-24T11:00:00+08:00");
  const cal = calibrationFromPercent(10000, 96, atMs, cycleEndMs);
  assert.equal(cal.remainingCredits, 9600);
  assert.equal(cal.capCredits, 10000);
  assert.equal(calibrationFromPercent(10000, 0, atMs, cycleEndMs).remainingCredits, 0);
  assert.equal(calibrationFromPercent(10000, 100, atMs, cycleEndMs).remainingCredits, 10000);
  assert.equal(calibrationFromPercent(10000, 101, atMs, cycleEndMs), null);
  assert.equal(calibrationFromPercent(10000, -1, atMs, cycleEndMs), null);
  assert.equal(calibrationFromPercent(10000, "abc", atMs, cycleEndMs), null);
});

await test("web subscription month is anchored to activation time", () => {
  const planStart = at("2026-11-26T18:42:19+08:00");
  const planExpiry = at("2027-02-24T18:42:19+08:00");
  const now = at("2026-12-27T12:00:00+08:00");
  const win = subscriptionMonthWindow(planStart, now, planExpiry);
  assert.equal(win.startMs, at("2026-12-26T18:42:19+08:00"));
  assert.equal(win.nextBoundaryMs, at("2027-01-26T18:42:19+08:00"));
  assert.equal(win.endMs, win.nextBoundaryMs - 1);
  assert.equal(subscriptionMonthWindow(planStart, planExpiry, planExpiry), null);
  const justBeforeBoundary = at("2026-12-26T18:42:18+08:00");
  const prior = subscriptionMonthWindow(planStart, justBeforeBoundary, planExpiry);
  assert.equal(prior.startMs, at("2026-11-26T18:42:19+08:00"));
  assert.equal(prior.nextBoundaryMs, at("2026-12-26T18:42:19+08:00"));
});

await test("web DeepSeek usage aggregates only current-month DeepSeek records", () => {
  const planStart = at("2026-11-26T18:42:19+08:00");
  const planExpiry = at("2027-02-24T18:42:19+08:00");
  const now = at("2026-12-27T12:00:00+08:00");
  const plan = { subscription: { activated_at: planStart / 1000, expired_at: planExpiry / 1000 } };
  const usage = { records: [
    { from_time: at("2026-12-20T10:00:00+08:00"), model: "deepseek-v4.1-flash", credit_consumed: 999999, calls: 1, in_amount: 1, out_amount: 1 },
    { from_time: at("2026-12-27T10:00:00+08:00"), model: "deepseek-v4.1-flash", credit_consumed: 11030000, calls: 67, in_amount: 33460000, out_amount: 60000 },
    { from_time: at("2026-12-27T10:00:00+08:00"), model: "step-5", credit_consumed: 50000000, calls: 12, in_amount: 100, out_amount: 10 }
  ] };
  const rate = { plan_credit_rate_limit: { credit_buckets: [{ credit_total: "8000000000", credit_residual: "7000000000" }] } };
  const out = summarizeWebDeepseek(plan, usage, rate, now);
  assert.equal(out.capCredits, 800000000);
  assert.equal(out.usedCredits, 11030000);
  assert.equal(out.calls, 67);
  assert.equal(out.tokens, 33520000);
  assert.equal(out.cycleStartMs, at("2026-12-26T18:42:19+08:00"));
  assert.equal(out.cycleEndMs, at("2027-01-26T18:42:19+08:00"));
  assert.equal(out.models.length, 1);
});

await test("web source overrides local estimate and falls back on web failure", () => {
  const ledger = new Ledger(path.join(tmp, "web-source.json"));
  const now = at("2026-12-27T12:00:00+08:00");
  const payload = { quota: { credit_buckets: [{ type: "subscription", total: 100000, remaining: 100000, resets_at_ms: at("2027-01-26T18:42:19+08:00") }] } };
  const settings = { oldPlan: false, extraHolidays: [], deepseekCalibration: null, deepseekSource: "web" };
  const web = { ok: true, at: now, capCredits: 10000, usedCredits: 1234, calls: 5, tokens: 1000, cycleStartMs: now - 86400000, cycleEndMs: now + 86400000, source: "browser", models: [] };
  const snap = snapshotOf(payload, now, settings, ledger, web);
  assert.equal(snap.deepseek.source, "web");
  assert.equal(snap.deepseek.web.source, "browser");
  assert.equal(snap.deepseek.usedCredits, 1234);
  assert.equal(snap.deepseek.remainingCredits, 8766);
  assert.equal(snap.deepseek.calibration, null);
  const failed = snapshotOf(payload, now, settings, ledger, { ok: false, message: "cookie expired" });
  assert.equal(failed.deepseek.source, "local");
  assert.equal(failed.deepseek.webError, "cookie expired");
  assert.equal(failed.deepseek.remainingCredits, 10000);
  ledger.close();
});

await test("web session input normalization strips cookie prefix and web_id quotes", () => {
  const s = normalizeWebSession({ cookie: "Cookie: a=1; b=2\n", webId: "\"abc123\"" });
  assert.equal(s.cookie, "a=1; b=2");
  assert.equal(s.webId, "abc123");
});

await test("周末和连续假期的进度从上次高峰结束时开始", () => {
  const now = at("2026-12-27T12:00:00+08:00");
  const weekend = phaseAt(now, "deepseek");
  assert.equal(weekend.fromMs, at("2026-12-25T18:00:00+08:00"));
  assert.equal(weekend.toMs, at("2026-12-28T09:00:00+08:00"));
  const holidays = holidaysOf(Array.from({ length: 22 }, (_, i) => dateKeyOfDay(dayIndexAt(now) + i)));
  const phase = phaseAt(now, "deepseek", { holidays });
  assert.equal(phase.fromMs, weekend.fromMs);
  assert.equal(phase.toMs, at("2027-01-18T09:00:00+08:00"));
});

await test("官网没有调用时按零用量处理，缺少明细或金额时拒绝错误快照", () => {
  const now = at("2026-12-27T12:00:00+08:00");
  const plan = { subscription: { activated_at: now / 1000 - 3600, expired_at: now / 1000 + 3600 } };
  const rate = { plan_credit_rate_limit: { credit_buckets: [
    { type: "gift", credit_total: 2000 }, { type: "subscription", credit_total: 90000 }
  ] } };
  const summary = summarizeWebDeepseek(plan, { records: [] }, rate, now);
  assert.equal(summary.usedCredits, 0);
  assert.equal(summary.capCredits, 9000);
  assert.throws(() => summarizeWebDeepseek(plan, {}, rate, now));
  assert.throws(() => summarizeWebDeepseek(plan, { records: [{ model: "deepseek-v4.1-flash", from_time: now }] }, rate, now));
});

await test("缺少已用比例时从余额推算，拒绝已过期的官网快照", () => {
  const ledger = new Ledger(path.join(tmp, "fallback.json"));
  const now = at("2026-12-27T12:00:00+08:00");
  const bucket = { type: "subscription", total: 10000, remaining: 7540, used_percent: null, resets_at_ms: now + 86400000 };
  const payload = { quota: { credit_buckets: [bucket] } };
  const web = { ok: true, cycleEndMs: now, usedCredits: 99, capCredits: 1000 };
  const result = snapshotOf(payload, now, { deepseekSource: "web" }, ledger, web);
  assert.equal(result.remainingPercent, 75.4);
  assert.equal(result.deepseek.source, "local");
  assert.ok(result.deepseek.webError);
  assert.equal(snapshotOf({ quota: { credit_buckets: [] } }, now, {}, ledger).ok, false);
  ledger.close();
});

await test("空白百分比不能校对成零余额", () => {
  for (const percent of [null, "", "  ", false, []]) {
    assert.equal(calibrationFromPercent(10000, percent, 100, 500), null);
  }
});

await test("清空账本后重启不再导入旧日志，仍可导入新记录", () => {
  const file = path.join(tmp, "reset.json");
  const ledger = new Ledger(file);
  const now = at("2026-12-24T13:00:00+08:00");
  ledger.reset(at("2026-12-24T11:00:00+08:00"));
  ledger.close();
  const restored = new Ledger(file);
  const result = backfillFromSessions({ ledger: restored, sessionsRoot: path.join(tmp, "sessions"), nowMs: now });
  assert.equal(result.imported, 1);
  assert.equal(restored.doc.entries[0].at, at("2026-12-24T12:30:00+08:00"));
  restored.close();
});

await test("账本清空写入失败时保留原来的记录", () => {
  const blocked = path.join(tmp, "blocked");
  fs.writeFileSync(blocked, "");
  const ledger = new Ledger(path.join(blocked, "ledger.json"));
  ledger.account({ atMs: Date.now() - 1000, model: "step-5", input: 12, live: true });
  assert.throws(() => ledger.reset(), /无法保存清空结果/);
  assert.equal(ledger.doc.entries.length, 1);
  assert.equal(ledger.doc.resetAt, 0);
  ledger.close();
});

await test("兼容声明覆盖桌面端 0.4.0-rc.1 并保留原支持范围", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(pkg.engines.dsh, "^0.3.0-rc.5 || ^0.4.0-rc.1");
  assert.equal(pkg.dsh.compatibility.dsh, pkg.engines.dsh);
  assert.equal(pkg.dshhub.compatibility.dsh, pkg.engines.dsh);
});

await test("官网更新登录凭据时合并多条响应，处理删除和作用域", () => {
  const headers = new Headers();
  headers.append("set-cookie", "session=next==; HttpOnly; Secure; Path=/; Domain=.stepfun.com");
  headers.append("set-cookie", "old=unused; Max-Age=0");
  headers.append("set-cookie", "other=ignored; Domain=example.com");
  headers.append("set-cookie", "extra=ignored; Path=/account");
  assert.equal(updatedCookie("session=first; old=value; keep=1", headers), "session=next==; keep=1");
});

await test("短期凭据过期后续期一次，沿用未轮换的续期凭据并重发原查询", async () => {
  const headers = { cookie: "keep=1; Oasis-Token=old...renew; other=2", "oasis-webid": "device" };
  const calls = [];
  const request = async (url, init) => {
    calls.push([url.pathname, init.headers.cookie, init.body]);
    if (calls.length === 1) return Response.json({ code: 120000 });
    if (calls.length === 2) return Response.json({ accessToken: { raw: "new" } });
    return Response.json({ records: [] });
  };
  const result = await requestDashboard(request, "/api/usage", headers, { page: 2 }, 5000);
  assert.deepEqual(calls, [
    ["/api/usage", headers.cookie, '{"page":2}'],
    ["/passport/proto.api.passport.v1.PassportService/RefreshToken", "Oasis-Token=old...renew; Oasis-Webid=device", "{}"],
    ["/api/usage", "keep=1; Oasis-Token=new...renew; other=2", '{"page":2}']
  ]);
  assert.equal(result.cookie, calls[2][1]);
});

await test("续期异常保留原会话，官网明确拒绝时才提示登录，重试有上限", async () => {
  const headers = { cookie: "Oasis-Token=old...renew", "oasis-webid": "device" };
  for (const [status, body, expired, count] of [
    [503, {}, false, 2],
    [429, {}, false, 2],
    [403, {}, false, 2],
    [200, { accessToken: { raw: "invalid; value" } }, false, 2],
    [401, {}, true, 2],
    [403, { code: "TOKEN_ILLEGAL" }, true, 2],
    [200, { accessToken: { raw: "new" } }, true, 3]
  ]) {
    let calls = 0;
    const request = async () => {
      calls += 1;
      if (calls === 2) return Response.json(body, { status });
      return Response.json({}, { status: 401 });
    };
    await assert.rejects(requestDashboard(request, DASHBOARD_PLAN_PATH, headers, {}, 5000),
      (error) => Boolean(error.invalidSession) === expired);
    assert.equal(calls, count);
    assert.equal(headers.cookie, "Oasis-Token=old...renew");
  }
});

await test("登录后先保存会话，重启可恢复，失效、临时错误、快照与清除互相隔离", async () => {
  const dataDir = path.join(tmp, "login");
  const now = Math.floor(Date.now() / 1000);
  const planStatus = { subscription: { activated_at: now - 3600, expired_at: now + 86400 } };
  const login = { webId: "demo-device", cookie: "session=demo-only", planStatus };
  const usage = { records: [{ model: "deepseek-v4.1-flash", from_time: (now - 120) * 1000, credit_consumed: 150 }] };
  const rateLimit = { plan_credit_rate_limit: { credit_buckets: [{ credit_total: 10000 }] } };
  let status = 200;
  let rotate = false;
  let validCookie = login.cookie;
  let renewals = 0;
  let denied = false;
  const request = async (url, options) => {
    if (url.hostname === "api.stepfun.com") {
      assert.equal(options.headers.cookie, undefined);
      return Response.json({ quota: { credit_buckets: [{ type: "subscription", total: 10000, remaining: 7500 }] } });
    }
    assert.equal(url.origin, "https://platform.stepfun.com");
    assert.equal(options.redirect, "error");
    if (url.pathname.endsWith("/RefreshToken")) {
      renewals += 1;
      return Response.json({ accessToken: { raw: "fresh" }, refreshToken: { raw: "rotated" } });
    }
    if (status !== 200) return Response.json(denied ? { code: "unauthenticated" } : {}, { status });
    if (options.headers.cookie !== validCookie || options.headers["oasis-webid"] !== login.webId) {
      return Response.json({}, { status: 401 });
    }
    if (url.pathname.endsWith("GetStepPlanStatus")) {
      if (!rotate) return Response.json(planStatus);
      rotate = false;
      validCookie = "session=renewed";
      return Response.json(planStatus, { headers: { "set-cookie": validCookie + "; HttpOnly; Path=/" } });
    }
    if (url.pathname.endsWith("QueryStepPlanUsages")) return Response.json(usage);
    if (url.pathname.endsWith("QueryStepPlanRateLimit")) return Response.json(rateLimit);
    throw new Error("未预期的请求");
  };
  const cleanups = [];
  let handler;
  const stop = () => { for (const dispose of cleanups.splice(0)) dispose(); };
  const start = () => {
    stop();
    registerHost({
      effect(fn) {
        const dispose = fn();
        if (typeof dispose === "function") cleanups.push(dispose);
      },
      on() {},
      get() {},
      webServer: { register(route) { handler = route.handler; } }
    }, dataDir, request, async (signal, verify) => verify(login));
  };
  const call = async (route, body, expected = 200) => {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    req.url = "/api/dsh-stepfun-quota/" + route;
    req.method = body ? "POST" : "GET";
    req.socket = { remoteAddress: "127.0.0.1" };
    req.headers = { host: "localhost" };
    let code, result;
    await handler(req, { writeHead(value) { code = value; }, end(value) { result = value; } });
    assert.equal(code, expected);
    assert.ok(!result.includes(login.cookie));
    assert.ok(!result.includes(validCookie));
    assert.ok(!result.includes("Oasis-Token="));
    return JSON.parse(result);
  };
  try {
    start();
    await call("settings", { apiKey: "demo-key", autoSync: false, deepseekSource: "web" });
    assert.equal((await call("web-login/capture", login)).sessionSaved, true);
    status = 503;
    assert.equal((await call("usage")).deepseek.webErrorCode, "web-source-error");
    assert.equal((await call("settings")).settings.webSession.hasCookie, true);
    await call("web-login/capture", login, 503);
    assert.equal((await call("settings")).settings.webSession.hasCookie, true);
    status = 200;
    start();
    const restored = (await call("usage")).deepseek;
    assert.equal(restored.web.sessionSaved, true);
    assert.equal(restored.remainingPercent, 85);
    await call("settings", { webSession: { webId: "other-device" } }, 400);
    status = 403;
    start();
    assert.equal((await call("usage")).deepseek.webErrorCode, "web-source-error");
    denied = true;
    start();
    assert.equal((await call("usage")).deepseek.webErrorCode, "web-login-invalid");
    status = 401;
    start();
    assert.equal((await call("usage")).deepseek.webErrorCode, "web-login-invalid");
    status = 200;
    await call("settings", { webSession: { webId: login.webId, cookie: login.cookie } });
    assert.equal((await call("usage")).deepseek.source, "web");
    const probe = await call("web-login/capture", { planStatus, webId: login.webId, cookie: "" });
    assert.equal(probe.snapshotStartMs, planStatus.subscription.activated_at * 1000);
    const snapshot = { planStatus, usage, rateLimit, snapshotStartMs: probe.snapshotStartMs };
    assert.equal((await call("web-login/capture", snapshot)).sessionSaved, false);
    assert.equal((await call("usage")).deepseek.web.source, "browser");
    assert.equal((await call("settings")).settings.webSession.hasCookie, true);
    await call("web-login/capture", { ...snapshot, webId: "other-device" }, 409);
    start();
    assert.equal((await call("usage")).deepseek.web.source, "cookie");
    await call("settings", { clearWebSession: true });
    await call("settings", { deepseekSource: "web" });
    start();
    assert.equal((await call("usage")).deepseek.webErrorCode, "web-login-missing");
    status = 503;
    const fallback = await call("web-login/capture", login);
    assert.equal(fallback.sessionSaved, false);
    assert.equal(fallback.snapshotStartMs, planStatus.subscription.activated_at * 1000);
    assert.equal((await call("web-login/capture", snapshot)).sessionSaved, false);
    assert.equal((await call("usage")).deepseek.web.source, "browser");
    const clock = Date.now;
    try {
      Date.now = () => clock() + 2 * 3600000;
      start();
      assert.equal((await call("usage")).deepseek.web.source, "browser");
      Date.now = () => clock() + 2 * 86400000;
      assert.equal((await call("usage")).deepseek.webErrorCode, "web-login-missing");
    } finally {
      Date.now = clock;
    }
    status = 200;
    assert.equal((await call("web-login/start", {})).sessionSaved, true);
    rotate = true;
    assert.equal((await call("usage")).deepseek.web.source, "cookie");
    start();
    assert.equal((await call("usage")).deepseek.web.source, "cookie");
    validCookie = "Oasis-Token=old...renew";
    await call("settings", { webSession: { webId: login.webId, cookie: validCookie } });
    validCookie = "Oasis-Token=fresh...rotated";
    const concurrent = await Promise.all([call("usage"), call("usage?refresh=1")]);
    assert.ok(concurrent.every((r) => r.deepseek.web.source === "cookie"));
    assert.equal(renewals, 1);
    start();
    assert.equal((await call("usage")).deepseek.web.source, "cookie");
    assert.equal(renewals, 1);
    await call("settings", { clearWebSession: true });
    start();
    assert.equal((await call("settings")).settings.webSession.hasCookie, false);
    assert.equal((await call("usage")).deepseek.source, "local");
    await call("settings", { deepseekSource: "web" });
    assert.equal((await call("usage")).deepseek.webErrorCode, "web-login-missing");
  } finally {
    stop();
  }
});

await test("模型显示偏好会过滤隐藏项并覆盖名称、上下文、输出和输入类型", () => {
  const catalog = [
    { id: "step-3.7-flash", name: "Step 3.7 Flash", contextWindow: 262144, input: ["text", "image"], reasoningEfforts: { low: "low", high: "high" } },
    { id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", contextWindow: 1024000, maxTokens: 64000, input: ["text", "image"] },
    { id: "step-5", name: "Step 5", contextWindow: 1024000, maxTokens: 128000 }
  ];
  const prefs = sanitizeModelPrefs({
    catalog,
    hidden: ["step-5", 42, "missing"],
    overrides: {
      "step-3.7-flash": { name: "  我的模型  ", contextWindow: "131072", maxTokens: 32000, input: ["image"], reasoningEfforts: { low: "low", high: "high" } },
      "deepseek-v4.1-flash": { contextWindow: -1, maxTokens: "not-a-number", input: ["audio"] },
      "unknown-model": { name: "忽略" }
    }
  });
  assert.deepEqual(prefs.catalog.map((m) => m.id), ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"]);
  assert.deepEqual(prefs.hidden, ["step-5", "missing"]);
  assert.deepEqual(prefs.overrides["step-3.7-flash"], {
    name: "我的模型", contextWindow: 131072, maxTokens: 32000, input: ["text", "image"], reasoningEfforts: { low: "low", high: "high" }
  });
  assert.equal(prefs.overrides["deepseek-v4.1-flash"], undefined);
  const visible = applyModelPreferences(catalog, prefs);
  assert.deepEqual(visible.map((m) => m.id), ["step-3.7-flash", "deepseek-v4.1-flash"]);
  assert.equal(visible[0].name, "我的模型");
  assert.equal(visible[0].contextWindow, 131072);
  assert.equal(visible[0].maxTokens, 32000);
  assert.deepEqual(visible[0].input, ["text", "image"]);
  assert.deepEqual(visible[0].reasoningEfforts, { low: "low", high: "high" });
  assert.equal(visible[1].contextWindow, 1024000);
  assert.equal(visible[1].maxTokens, 64000);
  assert.equal(sanitizeModelEntry({ id: "   " }), null);
  assert.equal(sanitizeModelEntry({ id: "x", contextWindow: "0", maxTokens: "bad" }).contextWindow, undefined);
  assert.deepEqual(applyModelPreferences(catalog, { hidden: [], overrides: {} }).map((m) => m.id), ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"]);
});

await test("模型偏好接口会保存显示与参数，并在同步时过滤隐藏模型", async () => {
  const dataDir = path.join(tmp, "model-prefs");
  const routeState = {
    displayName: "StepFun Step Plan",
    apiKeyEnv: "STEPFUN_STEP_PLAN_API_KEY",
    api: "openai-completions",
    baseURL: "https://api.stepfun.com/step_plan/v1",
    defaultContextWindow: 262144,
    defaultMaxTokens: 32000,
    models: []
  };
  const entry = { options: { id: "llm-pi-ai", config: { providers: { "stepfun-plan": routeState } } } };
  let edits = 0;
  const configEditor = {
    entries: () => [entry],
    edit: async (target, update) => {
      const current = target.options.config;
      const next = update(current, undefined);
      target.options.config = next;
      routeState.models = next.providers["stepfun-plan"].models;
      edits += 1;
    }
  };
  const credentialWrites = [];
  const cleanups = [];
  let handler;
  registerHost({
    effect(fn) { const dispose = fn(); if (typeof dispose === "function") cleanups.push(dispose); },
    on() {},
    get(name) {
      if (name === "configEditor") return configEditor;
      if (name === "credentials") return { set: async (key, value) => { credentialWrites.push([key, value]); } };
      return undefined;
    },
    webServer: { register(route) { handler = route.handler; } }
  }, dataDir, async (url, options) => {
    assert.equal(url.pathname, "/step_plan/v1/models");
    assert.equal(options.headers.authorization, "demo-key");
    return Response.json({ data: [
      { id: "step-3.7-flash", model_type: "大语言模型", max_input_tokens: 262144, max_output_tokens: 32000, enable_vision_input: true, reasoning_effort_support_list: ["low", "medium", "high"] },
      { id: "deepseek-v4.1-flash", model_type: "大语言模型", max_input_tokens: 1024000, max_output_tokens: 64000, enable_vision_input: true, reasoning_effort_support_list: ["low", "high"] },
      { id: "step-5", model_type: "大语言模型", max_input_tokens: 1024000, max_output_tokens: 128000, reasoning_effort_support_list: ["low", "medium", "high"] },
      { id: "stepaudio-3", model_type: "语音", supported_protocols: ["audio"] }
    ] });
  }, async (signal, verify) => verify({}));
  const call = async (route, body, expected = 200) => {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    req.url = "/api/dsh-stepfun-quota/" + route;
    req.method = body ? "POST" : "GET";
    req.socket = { remoteAddress: "127.0.0.1" };
    req.headers = { host: "localhost" };
    let code, result;
    await handler(req, { writeHead(value) { code = value; }, end(value) { result = value; } });
    assert.equal(code, expected);
    return JSON.parse(result);
  };
  try {
    await call("settings", { apiKey: "demo-key", autoSync: false });
    const synced = await call("models/sync", {});
    assert.equal(synced.ok, true);
    assert.equal(synced.report.status, "configured");
    assert.equal(synced.report.count, 3);
    assert.deepEqual(synced.models.catalog.map((m) => m.id), ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"]);
    assert.deepEqual(synced.models.route.models, ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"]);
    assert.equal(credentialWrites.length, 1);
    assert.deepEqual(credentialWrites[0], ["STEPFUN_STEP_PLAN_API_KEY", "demo-key"]);

    const saved = await call("models/preferences", {
      hidden: ["step-5", "unknown"],
      overrides: {
        "step-3.7-flash": { name: "我的 Step", contextWindow: 131072, maxTokens: 16000, input: ["text"] },
        "unknown": { name: "忽略" }
      }
    });
    assert.equal(saved.ok, true);
    assert.deepEqual(saved.models.modelPrefs.hidden, ["step-5"]);
    assert.deepEqual(saved.models.modelPrefs.overrides, {
      "step-3.7-flash": { name: "我的 Step", contextWindow: 131072, maxTokens: 16000, input: ["text"] }
    });
    assert.deepEqual(saved.models.catalog.map((m) => m.id), ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"]);
    assert.deepEqual(saved.models.route.models, ["step-3.7-flash", "deepseek-v4.1-flash"]);
    assert.equal(routeState.displayName, "StepFun Step Plan");
    assert.equal(routeState.baseURL, "https://api.stepfun.com/step_plan/v1");
    assert.equal(routeState.models.length, 2);
    assert.equal(routeState.models[0].name, "我的 Step");
    assert.equal(routeState.models[0].contextWindow, 131072);
    assert.equal(routeState.models[0].maxTokens, 16000);
    assert.deepEqual(routeState.models[0].input, ["text"]);

    const editsBefore = edits;
    const syncedAgain = await call("models/sync", {});
    assert.equal(syncedAgain.ok, true);
    assert.equal(syncedAgain.report.count, 2);
    assert.ok(syncedAgain.report.message.includes("隐藏 1 个"));
    assert.deepEqual(routeState.models.map((m) => m.id), ["step-3.7-flash", "deepseek-v4.1-flash"]);
    assert.equal(routeState.models[0].name, "我的 Step");
    assert.equal(routeState.models[0].contextWindow, 131072);
    assert.equal(routeState.models[0].maxTokens, 16000);
    assert.equal(edits, editsBefore + 1);

    const beforeInvalid = JSON.stringify(routeState.models);
    const invalidEmpty = await call("models/preferences", { hidden: ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"] }, 400);
    assert.ok(invalidEmpty.message.includes("至少保留一个模型"));
    assert.equal(JSON.stringify(routeState.models), beforeInvalid);
    const invalidMax = await call("models/preferences", {
      hidden: ["step-5"],
      overrides: { "step-3.7-flash": { contextWindow: 1000, maxTokens: 2000 } }
    }, 400);
    assert.ok(invalidMax.message.includes("最大输出不能超过上下文窗口"));
    assert.equal(JSON.stringify(routeState.models), beforeInvalid);
    const editsAfterInvalid = edits;

    const reset = await call("models/preferences", { reset: true });
    assert.equal(reset.ok, true);
    assert.deepEqual(reset.models.modelPrefs.hidden, []);
    assert.deepEqual(reset.models.modelPrefs.overrides, {});
    assert.deepEqual(reset.models.route.models, ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"]);
    assert.deepEqual(routeState.models.map((m) => m.id), ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"]);
    assert.equal(edits, editsAfterInvalid + 1);
    const settingsFile = path.join(dataDir, "dsh-stepfun-quota.json");
    const stored = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    assert.deepEqual(stored.modelPrefs.catalog.map((m) => m.id), ["step-3.7-flash", "deepseek-v4.1-flash", "step-5"]);
    assert.deepEqual(stored.modelPrefs.hidden, []);
    assert.deepEqual(stored.modelPrefs.overrides, {});
  } finally {
    for (const dispose of cleanups.splice(0)) dispose();
  }
});


fs.rmSync(tmp, { recursive: true, force: true });
console.log("\n" + passed + " passed, " + failed + " failed");
if (failed > 0) process.exit(1);
