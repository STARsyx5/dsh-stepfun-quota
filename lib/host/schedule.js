/**
 * StepFun Step Plan 的峰谷时段表。
 *
 * 规则来自官方《套餐与计费》（2026-12 抓取）：
 *   - 高峰：北京时间周一至周五 09:00–12:00、14:00–18:00；
 *   - 低谷：其余全部时间；
 *   - 高峰时 Credit 扣减是低谷的 2 倍；
 *   - DeepSeek V4.1 Flash 的高峰不含中国法定节假日（节假日全天低谷）；
 *   - Step 5 的高峰时段没有节假日例外（官方只对 DeepSeek 写了例外）；
 *   - 老账号（2026-10-15 前已付费且订阅仍有效）：Step 官方模型不受分时扣减影响。
 */

export const BEIJING_OFFSET_MS = 8 * 3600000;
export const DAY_MS = 86400000;

/** 高峰窗口（北京时间，距当天 00:00 的分钟数，左闭右开）。 */
export const PEAK_WINDOWS = [
  [9 * 60, 12 * 60],
  [14 * 60, 18 * 60]
];

/** 国务院办公厅公布的放假日期（不含调休上班的周末）。 */
const HOLIDAY_RANGES = [
  // 2026
  ["2026-01-01", "2026-01-03"],
  ["2026-02-15", "2026-02-23"],
  ["2026-04-04", "2026-04-06"],
  ["2026-05-01", "2026-05-05"],
  ["2026-06-19", "2026-06-21"],
  ["2026-09-25", "2026-09-27"],
  ["2026-10-01", "2026-10-07"],
  // 2027
  ["2027-01-01", "2027-01-03"],
  ["2027-02-05", "2027-02-13"],
  ["2027-04-03", "2027-04-05"],
  ["2027-05-01", "2027-05-05"],
  ["2027-06-09", "2027-06-09"],
  ["2027-09-15", "2027-09-15"],
  ["2027-10-01", "2027-10-07"]
];

function expandRange(start, end) {
  const out = [];
  const first = Date.parse(start + "T00:00:00Z");
  const last = Date.parse(end + "T00:00:00Z");
  for (let t = first; t <= last; t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

export const DEFAULT_HOLIDAYS = Object.freeze(HOLIDAY_RANGES.flatMap(([a, b]) => expandRange(a, b)));

/** Beijing calendar day index for an instant. */
export function dayIndexAt(atMs) {
  return Math.floor((atMs + BEIJING_OFFSET_MS) / DAY_MS);
}

/** YYYY-MM-DD for a Beijing day index. */
export function dateKeyOfDay(day) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Zero-based weekday (0 = Sunday) of a Beijing day index. */
export function weekdayOfDay(day) {
  return (((day + 4) % 7) + 7) % 7;
}

/** Minutes since Beijing midnight. */
export function minuteOfDay(atMs) {
  return Math.floor((((atMs + BEIJING_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS / 60000);
}

/** Epoch ms of Beijing midnight for a day index. */
export function dayStartMs(day) {
  return day * DAY_MS - BEIJING_OFFSET_MS;
}

/** Merge the built-in calendar with the user's extra YYYY-MM-DD entries. */
export function holidaysOf(extra) {
  const set = new Set(DEFAULT_HOLIDAYS);
  if (Array.isArray(extra)) {
    for (const item of extra) {
      if (typeof item === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item)) set.add(item);
    }
  }
  return set;
}

/**
 * Whether an instant falls in the peak window for a billing kind.
 * @param atMs - instant (epoch ms).
 * @param kind - "deepseek" or "step5".
 * @param options - { oldPlan, holidays } where holidays is a Set or an array.
 */
export function isPeakAt(atMs, kind, options = {}) {
  if (Number.isFinite(atMs) === false) return false;
  if (kind === "step5" && options.oldPlan === true) return false;
  const day = dayIndexAt(atMs);
  const weekday = weekdayOfDay(day);
  if (weekday === 0 || weekday === 6) return false;
  const minute = minuteOfDay(atMs);
  let inWindow = false;
  for (const window of PEAK_WINDOWS) {
    if (minute >= window[0] && minute < window[1]) { inWindow = true; break; }
  }
  if (inWindow === false) return false;
  if (kind === "deepseek") {
    const holidays = options.holidays instanceof Set ? options.holidays : holidaysOf(options.holidays);
    if (holidays.has(dateKeyOfDay(day))) return false;
  }
  return true;
}

/**
 * Current peak phase plus the boundaries of the phase we are in.
 * Returns null for an old-plan Step 5 (no time tier at all).
 * @returns { peak, fromMs, toMs, nextPeak, weekend, holiday } | null
 */
export function phaseAt(atMs, kind, options = {}) {
  if (Number.isFinite(atMs) === false) return null;
  if (kind === "step5" && options.oldPlan === true) return null;
  const day = dayIndexAt(atMs);
  const holidays = options.holidays instanceof Set ? options.holidays : holidaysOf(options.holidays);
  const peak = isPeakAt(atMs, kind, { holidays });
  // 低谷可能跨越多个周末及连续假期，向两侧找到真实边界。
  const boundary = (direction) => {
    for (let d = day; ; d += direction) {
      const weekday = weekdayOfDay(d);
      if (weekday === 0 || weekday === 6) continue;
      if (kind === "deepseek" && holidays.has(dateKeyOfDay(d))) continue;
      const midnight = dayStartMs(d);
      for (let i = 0; i < PEAK_WINDOWS.length; i++) {
        const window = PEAK_WINDOWS[direction > 0 ? i : PEAK_WINDOWS.length - 1 - i];
        const start = midnight + window[0] * 60000;
        const end = midnight + window[1] * 60000;
        if (direction > 0 && start > atMs) return start;
        if (direction > 0 && end > atMs) return end;
        if (direction < 0 && end <= atMs) return end;
        if (direction < 0 && start <= atMs) return start;
      }
    }
  };
  const weekday = weekdayOfDay(day);
  return {
    peak,
    fromMs: boundary(-1),
    toMs: boundary(1),
    nextPeak: !peak,
    weekend: weekday === 0 || weekday === 6,
    holiday: kind === "deepseek" && holidays.has(dateKeyOfDay(day))
  };
}

/** Human-readable schedule notes shown in the settings page. */
export const SCHEDULE_TEXT = {
  deepseek: "周一至周五 09:00–12:00、14:00–18:00（北京时间）；法定节假日全天低谷",
  step5New: "周一至周五 09:00–12:00、14:00–18:00（北京时间）；高峰 2 倍扣减",
  step5Old: "老账号：Step 官方模型全天平价（不受分时扣减影响）；DeepSeek 仍按峰谷计费"
};

/** Subtract one calendar month from an instant in Beijing time. */
export function oneMonthBefore(atMs) {
  const d = new Date(atMs + BEIJING_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  const hh = d.getUTCHours();
  const mm = d.getUTCMinutes();
  const ss = d.getUTCSeconds();
  const ms = d.getUTCMilliseconds();
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const prev = new Date(Date.UTC(y, m - 1, Math.min(day, lastDay), hh, mm, ss, ms));
  return prev.getTime() - BEIJING_OFFSET_MS;
}
