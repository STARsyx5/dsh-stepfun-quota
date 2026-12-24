/**
 * dsh-stepfun-quota — 从 DSH 会话日志回填 Step Plan 调用账本。
 *
 * 安装/重启前的调用没有经过 llm/stream 监听器；每条 assistant/message 的
 * data.usage + data.message.source 就是那次调用的用量与模型。日志是多帧 zstd
 * 拼接（zstdDecompressSync 只解第一帧），所以按魔数切分逐帧解压。
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { canonicalModel, creditsOf, isStepfunCall } from "./pricing.js";
import { DAY_MS } from "./schedule.js";

const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
const MAX_FRAMES = 200000;

export function decodeZstdFrames(buffer) {
  const starts = [];
  for (let i = 0; i + 4 <= buffer.length && starts.length < MAX_FRAMES; i += 1) {
    if (buffer[i] === ZSTD_MAGIC[0] && buffer[i + 1] === ZSTD_MAGIC[1] && buffer[i + 2] === ZSTD_MAGIC[2] && buffer[i + 3] === ZSTD_MAGIC[3]) starts.push(i);
  }
  let text = "";
  for (let k = 0; k < starts.length; k += 1) {
    const to = k + 1 < starts.length ? starts[k + 1] : buffer.length;
    try { text += zlib.zstdDecompressSync(buffer.subarray(starts[k], to)).toString("utf8"); } catch (error) { /* truncated tail */ }
  }
  return text;
}

function listSessionFiles(root) {
  const files = [];
  const walk = (dir, depth) => {
    if (depth > 4) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (error) { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, depth + 1);
      else if (entry.name.endsWith(".jsonl.zstd")) files.push(full);
    }
  };
  walk(root, 0);
  return files;
}

/** Usage records of one decoded session log. */
export function usageRecordsOf(text) {
  const records = [];
  for (const line of text.split("\n")) {
    if (line === "" || line.includes("\"usage\"") === false) continue;
    let entry;
    try { entry = JSON.parse(line); } catch (error) { continue; }
    if (entry === null || typeof entry !== "object" || entry.type !== "assistant/message") continue;
    const data = entry.data;
    if (data === null || typeof data !== "object") continue;
    const usage = data.usage;
    if (usage === null || typeof usage !== "object") continue;
    const message = data.message;
    const source = message !== null && typeof message === "object" ? message.source : undefined;
    const model = source !== null && typeof source === "object" && typeof source.model === "string" ? source.model : "";
    const provider = source !== null && typeof source === "object" && typeof source.provider === "string" ? source.provider : "";
    if (model === "" || isStepfunCall(provider, model) === false) continue;
    const atMs = Number(entry.time);
    if (Number.isFinite(atMs) === false) continue;
    records.push({ seq: Number(entry.seq), atMs, model: canonicalModel(model), provider, usage });
  }
  return records;
}

/**
 * Replay session logs into the ledger, skipping calls already covered/seen.
 * @returns { files, scanned, imported, skipped, failures }
 */
export function backfillFromSessions(options) {
  const { ledger, sessionsRoot, nowMs = Date.now(), retentionDays = 60, oldPlan = false, holidays } = options;
  const summary = { files: 0, scanned: 0, imported: 0, skipped: 0, failures: 0 };
  if (typeof sessionsRoot !== "string" || fs.existsSync(sessionsRoot) === false) return summary;
  const cutoff = nowMs - retentionDays * DAY_MS;
  const files = listSessionFiles(sessionsRoot);
  for (const file of files) {
    summary.files += 1;
    const sessionId = path.basename(path.dirname(file));
    let text;
    try { text = decodeZstdFrames(fs.readFileSync(file)); } catch (error) { summary.failures += 1; continue; }
    for (const record of usageRecordsOf(text)) {
      summary.scanned += 1;
      if (record.atMs < cutoff) continue;
      const key = sessionId + "#" + String(record.seq);
      if (ledger.covers(record.atMs) || ledger.hasSeen(key)) { summary.skipped += 1; continue; }
      const priced = creditsOf(record.usage, record.model, record.atMs, { oldPlan, holidays });
      ledger.account({
        atMs: record.atMs,
        model: record.model,
        input: record.usage.inputTokens,
        cacheRead: record.usage.cacheReadTokens,
        cacheWrite: record.usage.cacheWriteTokens,
        output: record.usage.outputTokens,
        reasoning: record.usage.reasoningTokens,
        calls: 1,
        key,
        live: false
      });
      if (priced === null) summary.skipped += 1;
      else summary.imported += 1;
    }
  }
  return summary;
}
