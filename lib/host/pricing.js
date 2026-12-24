/**
 * StepFun Step Plan 的 Credit 价目与峰谷倍率。
 *
 * 官方口径：1 元 = 1,000,000 Credit；API 价目表按「元 / 百万 tokens」给出，
 * 所以「元/百万 tokens」这个数字恰好就是每 token 的 Credit 数。
 *
 * 来源：https://platform.stepfun.com/docs/zh/guides/pricing/details
 * 以及《套餐与计费》https://platform.stepfun.com/docs/zh/step-plan/pricing
 */
import { isPeakAt } from "./schedule.js";

export const MODEL_RATES = {
  "deepseek-v4.1-flash": { input: 1, cacheRead: 0.02, output: 4, tier: "deepseek" },
  "step-5": { input: 7, cacheRead: 0.7, output: 20, tier: "step5" },
  "step-5-preview": { input: 7, cacheRead: 0.7, output: 20, tier: "step5" },
  "step-3.7-flash": { input: 1.35, cacheRead: 0.27, output: 8.1, tier: "flat" },
  "step-3.5-flash": { input: 0.7, cacheRead: 0.14, output: 2.1, tier: "flat" },
  "step-3.5-flash-2603": { input: 0.7, cacheRead: 0.14, output: 2.1, tier: "flat" },
  "stepaudio-2.5-chat": { input: 13, cacheRead: 3, output: 32, tier: "flat" },
  "stepaudio-2.5-realtime": { input: 13, cacheRead: 3, output: 90, tier: "flat" },
  "stepaudio-3-chat": { input: 2.7, cacheRead: 0.7, output: 22, tier: "flat" }
};

/** Strip a provider prefix (e.g. "stepfun-plan/deepseek-v4.1-flash") and lowercase. */
export function canonicalModel(model) {
  if (typeof model !== "string") return "";
  let id = model.trim().toLowerCase();
  const slash = id.lastIndexOf("/");
  if (slash >= 0) id = id.slice(slash + 1);
  return id;
}

/**
 * Whether a provider/model pair is billed by StepFun Step Plan.
 * The desktop profile reaches Step Plan through Magpie, where the model id is
 * "stepfun-plan/<model>"; direct StepFun routes use provider "stepfun-plan".
 */
export function isStepfunCall(provider, model) {
  const p = String(provider ?? "").toLowerCase();
  const m = String(model ?? "").toLowerCase();
  if (m.includes("stepfun-plan/") || m.includes("stepfun_plan/")) return true;
  if (p.includes("stepfun") || p.includes("step_plan")) return true;
  if (p === "magpie" && m.includes("stepfun")) return true;
  return false;
}

/** Rate record for a model id, or null when this plugin cannot price it. */
export function rateOf(model) {
  const id = canonicalModel(model);
  const rate = MODEL_RATES[id];
  return rate === undefined ? null : { id, ...rate };
}

/** Whether the given model is billed at the peak multiplier at this instant. */
export function isPeakFor(model, atMs, options = {}) {
  const rate = rateOf(model);
  if (rate === null) return false;
  if (rate.tier === "deepseek") return isPeakAt(atMs, "deepseek", options);
  // Old accounts keep the pre-2026-10-15 rules: every Step official model is flat.
  // DeepSeek V4.1 Flash is billed at peak/off-peak for all accounts.
  if (options.oldPlan === true) return false;
  if (rate.tier === "step5") return isPeakAt(atMs, "step5", options);
  return false;
}

/**
 * Credit cost for one call from DSH's TokenUsage buckets.
 * DSH counts are disjoint: inputTokens is uncached input; cacheRead and
 * cacheWrite are separate. Cache writes bill at the uncached input rate
 * (StepFun/DeepSeek does not expose a separate cache-write price).
 * @returns { credits, peak } or null for an unpriceable model.
 */
export function creditsOf(buckets, model, atMs, options = {}) {
  const rate = rateOf(model);
  if (rate === null) return null;
  const count = (a, b) => {
    const v = buckets === null || buckets === undefined ? undefined : buckets[a] !== undefined ? buckets[a] : buckets[b];
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  };
  const input = count("input", "inputTokens");
  const cacheRead = count("cacheRead", "cacheReadTokens");
  const cacheWrite = count("cacheWrite", "cacheWriteTokens");
  const output = count("output", "outputTokens");
  const peak = isPeakFor(model, atMs, options);
  const multiplier = peak ? 2 : 1;
  const credits = ((input + cacheWrite) * rate.input + cacheRead * rate.cacheRead + output * rate.output) * multiplier;
  if (Number.isFinite(credits) === false) return null;
  return { credits, peak };
}

/** Friendly display names for the model picker. */
export const MODEL_NAMES = {
  "step-5": "Step 5",
  "step-5-preview": "Step 5 Preview",
  "step-3.7-flash": "Step 3.7 Flash",
  "step-3.5-flash": "Step 3.5 Flash",
  "step-3.5-flash-2603": "Step 3.5 Flash 2603",
  "deepseek-v4.1-flash": "DeepSeek V4.1 Flash",
  "stepaudio-2.5-chat": "StepAudio 2.5 Chat",
  "stepaudio-2.5-realtime": "StepAudio 2.5 Realtime"
};
