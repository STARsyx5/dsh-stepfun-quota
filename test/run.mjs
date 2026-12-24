import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import {
  DEFAULT_HOLIDAYS, PEAK_WINDOWS, dateKeyOfDay, dayIndexAt, holidaysOf, isPeakAt, oneMonthBefore, phaseAt, weekdayOfDay
} from "../lib/host/schedule.js";
import { canonicalModel, creditsOf, isStepfunCall, rateOf } from "../lib/host/pricing.js";
import { Ledger } from "../lib/host/ledger.js";
import { backfillFromSessions, decodeZstdFrames } from "../lib/host/backfill.js";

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

await test("Step 5 new plan doubles at peak; legacy plan stays flat; flat models ignore peak", () => {
  const buckets = { input: 1, cacheRead: 0, cacheWrite: 0, output: 1 };
  assert.equal(creditsOf(buckets, "step-5", at("2026-12-24T10:00:00+08:00"), { oldPlan: false, holidays: HOLIDAYS }).credits, 54);
  assert.equal(creditsOf(buckets, "step-5", at("2026-12-24T10:00:00+08:00"), { oldPlan: true, holidays: HOLIDAYS }).credits, 27);
  assert.equal(creditsOf(buckets, "step-3.7-flash", at("2026-12-24T10:00:00+08:00"), { holidays: HOLIDAYS }).credits, 9.45);
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-stepfun-quota-test-"));
const ledgerFile = path.join(tmp, "ledger.json");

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

fs.rmSync(tmp, { recursive: true, force: true });
console.log("\n" + passed + " passed, " + failed + " failed");
if (failed > 0) process.exit(1);
