import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { getSetCookies } from "undici";

export const DASHBOARD_ORIGIN = "https://platform.stepfun.com";
export const DASHBOARD_PLAN_PATH = "/api/step.openapi.devcenter.Dashboard/GetStepPlanStatus";
const REFRESH_PATH = "/passport/proto.api.passport.v1.PassportService/RefreshToken";
const SESSION_PAIR = /(?:^|;\s*)Oasis-Token=([^\s;]+?)\.\.\.([^\s;]+)(?=;|$)/;

function authRejected(status, data) {
  if (status === 401) return true;
  if (status !== 403 && status !== 200 && status !== 400) return false;
  const code = data?.error?.code ?? data?.code;
  const message = [code, data?.message, data?.error?.message, data?.desc].join(" ");
  return Number(code) === 120000 || /TOKEN_EXPIRED|TOKEN_ILLEGAL|unauthenticated|unauthorized|not.?logged.?in|session.?expired|未登录|登录.*(失效|过期)/i.test(message);
}

async function postWebsite(request, path, headers, body, timeout) {
  const response = await request(new URL(path, DASHBOARD_ORIGIN), {
    method: "POST", redirect: "error", headers,
    body: JSON.stringify(body), signal: AbortSignal.timeout(timeout)
  });
  const data = await response.json().catch(() => null);
  const invalidSession = authRejected(response.status, data);
  if (invalidSession || !response.ok || !data || typeof data !== "object") {
    const error = new Error("官网请求失败（" + response.status + "）");
    error.invalidSession = invalidSession;
    throw error;
  }
  return { data, cookie: updatedCookie(headers.cookie, response.headers) };
}

// 短期凭据失效时先向官网续期，仅重试一次原请求。验证成功后由宿主保存新会话。
export async function requestDashboard(request, path, headers, body, timeout) {
  const pair = SESSION_PAIR.exec(headers.cookie);
  try {
    return await postWebsite(request, path, headers, body, timeout);
  } catch (error) {
    if (!error.invalidSession || !pair) throw error;
  }
  const refreshHeaders = {
    ...headers,
    cookie: "Oasis-Token=" + pair[1] + "..." + pair[2] + "; Oasis-Webid=" + headers["oasis-webid"]
  };
  const { data } = await postWebsite(request, REFRESH_PATH, refreshHeaders, {}, timeout);
  const access = data.accessToken?.raw;
  const refresh = data.refreshToken?.raw || pair[2];
  const valid = (value) => typeof value === "string" && /^[A-Za-z0-9._~-]+$/.test(value) && !value.includes("...");
  if (!valid(access) || !valid(refresh)) throw new Error("官网续期响应无效");
  const cookie = headers.cookie.replace("Oasis-Token=" + pair[1] + "..." + pair[2], "Oasis-Token=" + access + "..." + refresh);
  return postWebsite(request, path, { ...headers, cookie }, body, timeout);
}

// 只使用插件新建的独立窗口，不接入用户平时使用的浏览器配置。
function findBrowser() {
  if (process.platform !== "win32") return;
  const roots = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA];
  for (const root of roots.filter(Boolean)) {
    for (const file of ["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"]) {
      const executable = path.join(root, file);
      if (fs.existsSync(executable)) return executable;
    }
  }
}

const executablePath = findBrowser();
export const browserAvailable = Boolean(executablePath);

export async function websiteLogin(signal, verify) {
  const { chromium } = await import("playwright-core");
  signal.throwIfAborted();
  const browser = await chromium.launch({
    executablePath, headless: false, chromiumSandbox: true, timeout: 20000,
    args: ["--window-size=960,840"]
  });
  const close = () => browser.close().catch(() => {});
  signal.addEventListener("abort", close, { once: true });
  try {
    signal.throwIfAborted();
    const context = await browser.newContext({ viewport: null, acceptDownloads: false });
    const page = await context.newPage();
    await page.goto(DASHBOARD_ORIGIN + "/account-overview", { waitUntil: "commit", timeout: 25000 });
    while (!page.isClosed()) {
      signal.throwIfAborted();
      // 登录跳转期间可能短暂进入控制台，只有官网验证成功才结束登录。
      const webId = await page.evaluate((origin) => {
        return location.origin === origin ? localStorage.getItem("web_id") : null;
      }, DASHBOARD_ORIGIN).catch(() => null);
      if (webId) {
        const cookies = await context.cookies(DASHBOARD_ORIGIN + DASHBOARD_PLAN_PATH);
        const cookie = cookies.map(({ name, value }) => name + "=" + value).join("; ");
        if (cookie && await verify({ webId, cookie })) return true;
      }
      await delay(2000, undefined, { signal });
    }
    return false;
  } finally {
    signal.removeEventListener("abort", close);
    await close();
  }
}

// 只合并官网发给控制台接口的更新，保留同一会话的其他字段。
export function updatedCookie(header, headers) {
  if (!headers?.getSetCookie?.().length) return header;
  const values = new Map();
  for (const pair of header.split(";")) {
    const i = pair.indexOf("=");
    if (i > 0) values.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
  for (const item of getSetCookies(headers)) {
    if (!item?.name) continue;
    const domain = item.domain?.toLowerCase().replace(/^\./, "");
    if (domain && domain !== "stepfun.com" && domain !== "platform.stepfun.com") continue;
    if (item.path && !DASHBOARD_PLAN_PATH.startsWith(item.path)) continue;
    const expired = item.maxAge != null ? item.maxAge <= 0 : item.expires <= Date.now();
    if (expired || !item.value) values.delete(item.name);
    else values.set(item.name, item.value);
  }
  return [...values].map(([key, value]) => key + "=" + value).join("; ");
}
