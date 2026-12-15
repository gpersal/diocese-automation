#!/usr/bin/env node

import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SCHEMA_VERSION = "panel.manifest_probe.v1";
const TIMEZONE = "America/Bogota";
export const LOGIN_URL = "https://admin.diocesisdeneiva.org/auth/login?callbackUrl=%2Fdashboard";
const PANEL_ORIGIN = new URL(LOGIN_URL).origin;
const PANEL_PATH = "/espiritualidad/dios-hoy";

export function readonlyRequestAllowed(method, url, phase) {
  const target = new URL(url);
  if (phase === "fixture" || target.origin !== PANEL_ORIGIN) return false;
  if ([...target.searchParams.keys()].some((key) => /^(?:email|username|password)$/i.test(key))) return false;
  if (method === "GET" || method === "HEAD") return true;
  return phase === "login" && method === "POST"
    && ["/api/auth/callback/credentials", "/auth/login"].includes(target.pathname);
}

// Let Chromium handle the session cookies, but stop redirects before it can replay a login.
export async function guardBrowserLogin(page, onLoginEvent) {
  const session = await page.context().newCDPSession(page);
  const paths = ["/auth/login", "/api/auth/callback/credentials"];
  session.on("Fetch.requestPaused", async event => {
    const { requestId, request, responseStatusCode: code, responseHeaders = [] } = event;
    const post = request.method === "POST";
    try {
      if (post) {
        if (code) onLoginEvent("http_" + code);
        const location = responseHeaders.find(h => h.name.toLowerCase() === "location")?.value;
        const redirect = code >= 300 && code < 400;
        const target = location && new URL(location, request.url);
        const safeRedirect = [301,302,303].includes(code) && target && !target.username && !target.password &&
          readonlyRequestAllowed("GET", target, "read");
        if (!code || (redirect && !safeRedirect)) {
          onLoginEvent(!code ? "post_sin_respuesta" : "redireccion_bloqueada");
          await session.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
          return;
        }
      }
      await session.send("Fetch.continueRequest", { requestId });
      if (post) onLoginEvent("respuesta_entregada");
    } catch {
      onLoginEvent("respuesta_no_entregada");
      await session.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
    }
  });
  await session.send("Fetch.enable", { patterns: paths.map(path =>
    ({ urlPattern: PANEL_ORIGIN + path + "*", requestStage: "Response" })) });
}

export async function installReadonlyGuard(context, getPhase, onLoginEvent = () => {}, browserLoginPage = null) {
  if (browserLoginPage) await guardBrowserLogin(browserLoginPage, onLoginEvent);
  let submitted = false;
  await context.route("**/*", async (route) => {
    const request = route.request();
    if (!readonlyRequestAllowed(request.method(), request.url(), getPhase())) {
      if (getPhase() === "login" && new URL(request.url()).origin === PANEL_ORIGIN) {
        if (request.method() === "POST") onLoginEvent("post_no_permitido");
        if (request.method() === "GET" && request.isNavigationRequest()) onLoginEvent("navegacion_no_permitida");
      }
      return route.abort();
    }
    if (request.method() !== "POST") return route.continue();

    if (browserLoginPage && (request.frame() !== browserLoginPage.mainFrame() ||
        !readonlyRequestAllowed("GET", browserLoginPage.url(), "read") ||
        new URL(browserLoginPage.url()).pathname !== "/auth/login")) return route.abort();
    if (submitted) {
      onLoginEvent("post_repetido_bloqueado");
      return route.abort();
    }
    submitted = true;
    onLoginEvent("post_autorizado");
    if (browserLoginPage) return route.continue();
    // Do not let an authentication POST be replayed to a redirect target.
    const response = await route.fetch({ maxRedirects: 0, maxRetries: 0 }).catch(error => {
      if (error?.name === "TimeoutError") onLoginEvent("post_tiempo_agotado");
      else if (/not (?:implemented|supported)|is not a function/i.test(error?.message || "")) onLoginEvent("post_incompatible");
      return null;
    });
    if (!response) {
      onLoginEvent("post_sin_respuesta");
      return route.abort();
    }
    try {
      onLoginEvent(`http_${response.status()}`);
      if ([307, 308].includes(response.status())) return await route.abort();
      await route.fulfill({ response });
      onLoginEvent("respuesta_entregada");
    } catch {
      onLoginEvent("respuesta_no_entregada");
      await route.abort().catch(() => {});
    } finally {
      await response.dispose().catch(() => {});
    }
  });
  await context.routeWebSocket("**/*", (socket) => socket.close());
}

function printHelp() {
  console.log(`Uso:
  node scripts/panel_manifest_probe.mjs --manifest docs/panel/WRITE_MANIFEST.json --fixture-html docs/examples/panel_dios_hoy_form.fixture.html --sample-date 2026-06-15 --out output/panel/manifest_probe.json

Opciones:
  --manifest FILE       Manifiesto panel.write_manifest.v1. Default: docs/panel/WRITE_MANIFEST.json.
  --fixture-html FILE   HTML de formulario/listado capturado para validar selectores sin credenciales.
  --sample-date DATE    Fecha YYYY-MM-DD esperada para validar celdas de calendario.
  --save-redacted-html FILE  Guarda HTML redacted observado para auditoria.
  --screenshot FILE     Guarda screenshot observado para auditoria visual.
  --out FILE            Ruta JSON de salida. Default: stdout.
  --strict              Retorna codigo 1 si hay checks failed o manual.
  --headed              Muestra navegador en modo panel real.
`);
}

function parseArgs(argv) {
  const out = {
    manifest: "docs/panel/WRITE_MANIFEST.json",
    fixtureHtml: null,
    sampleDate: "",
    saveRedactedHtml: null,
    screenshot: null,
    out: null,
    strict: false,
    headed: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--manifest") out.manifest = argv[++i];
    else if (arg === "--fixture-html") out.fixtureHtml = argv[++i];
    else if (arg === "--sample-date") out.sampleDate = argv[++i] || "";
    else if (arg === "--save-redacted-html") out.saveRedactedHtml = argv[++i];
    else if (arg === "--screenshot") out.screenshot = argv[++i];
    else if (arg === "--out") out.out = argv[++i];
    else if (arg === "--strict") out.strict = true;
    else if (arg === "--headed") out.headed = true;
    else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Argumento no reconocido: ${arg}`);
    }
  }
  return out;
}

function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

async function loadJson(filePath) {
  const data = JSON.parse(await readFile(filePath, "utf8"));
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(`El JSON debe ser un objeto: ${filePath}`);
  }
  return data;
}

function listValue(value) {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : [];
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("es-CO");
}

function redactHtml(html) {
  return redactCredentials(html)
    .replace(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g, "***JWT_REDACTED***")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "***@***")
    .replace(/(["']?(?:password|token|secret|authorization|cookie|session)["']?\s*[:=]\s*["'])[^"']+(["'])/gi, "$1***REDACTED***$2")
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1***REDACTED***")
    .replace(/(Set-Cookie:\s*)[^<\n\r]+/gi, "$1***REDACTED***");
}

function redactCredentials(value) {
  let redacted = String(value || "");
  for (const secret of [process.env.DIOCESIS_USERNAME, process.env.DIOCESIS_PASSWORD]) {
    if (secret) redacted = redacted.replaceAll(secret, "***REDACTED***");
  }
  return redacted;
}

function selectorAlternatives(selector) {
  return String(selector || "")
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
}

function containsAlternative(haystack, selector) {
  const normalizedHaystack = normalize(haystack);
  const alternatives = selectorAlternatives(selector);
  for (const alternative of alternatives) {
    if (normalizedHaystack.includes(normalize(alternative))) return true;
  }
  return false;
}

function flowByName(manifest, name) {
  for (const flow of listValue(manifest.flows)) {
    if (flow.name === name) return flow;
  }
  return null;
}

function validateManifestShape(manifest) {
  const errors = [];
  if (manifest.schema_version !== "panel.write_manifest.v1") errors.push("schema_version");
  if (manifest.target_module !== "dios_hoy") errors.push("target_module");
  if (!flowByName(manifest, "upsert_day")) errors.push("flow.upsert_day");
  return errors;
}

function selectorCheck({ scope, item, text, sampleDate }) {
  const name = String(item.name || "");
  const kind = String(item.kind || "");
  const selectorStrategy = String(item.selector_strategy || "");
  const selector = String(item.selector || "");
  const required = Boolean(item.required);

  if (!selector.trim()) {
    return {
      name,
      scope,
      selector_strategy: selectorStrategy,
      selector,
      required,
      status: required ? "failed" : "manual",
      reason: "selector_empty",
      matches: 0,
    };
  }

  if (selectorStrategy === "url") {
    const passed = /^https:\/\/admin\.diocesisdeneiva\.org\//.test(selector);
    return {
      name,
      scope,
      selector_strategy: selectorStrategy,
      selector,
      required,
      status: passed ? "passed" : "failed",
      reason: passed ? "configured_admin_url" : "url_not_allowed",
      matches: passed ? 1 : 0,
    };
  }

  if (selectorStrategy === "calendar" || kind === "calendar" || selector.includes("form_payload.date")) {
    if (!sampleDate) {
      return {
        name,
        scope,
        selector_strategy: selectorStrategy,
        selector,
        required,
        status: "manual",
        reason: "sample_date_required",
        matches: 0,
      };
    }
    const passed = normalize(text).includes(normalize(sampleDate));
    return {
      name,
      scope,
      selector_strategy: selectorStrategy,
      selector,
      required,
      status: passed ? "passed" : "failed",
      reason: passed ? "sample_date_visible" : "sample_date_not_visible",
      matches: passed ? 1 : 0,
    };
  }

  const passed = containsAlternative(text, selector);
  return {
    name,
    scope,
    selector_strategy: selectorStrategy,
    selector,
    required,
    status: passed ? "passed" : "failed",
    reason: passed ? "selector_text_visible" : "selector_text_not_visible",
    matches: passed ? 1 : 0,
  };
}

function buildChecks({ manifest, pageText, sampleDate }) {
  const flow = flowByName(manifest, "upsert_day");
  if (!flow) return [];

  const stepChecks = listValue(flow.steps).map((step) => selectorCheck({
    scope: "flow_step",
    item: step,
    text: pageText,
    sampleDate,
  }));
  const fieldChecks = listValue(flow.fields).map((field) => selectorCheck({
    scope: "field",
    item: field,
    text: pageText,
    sampleDate,
  }));
  return [...stepChecks, ...fieldChecks];
}

async function pageText(page) {
  return page.evaluate(() => document.body?.innerText || "");
}

async function saveObservedArtifacts(page, args) {
  const artifacts = {};
  if (args.saveRedactedHtml) {
    await mkdir(path.dirname(args.saveRedactedHtml), { recursive: true });
    const html = await page.content();
    await writeFile(args.saveRedactedHtml, redactHtml(html), "utf8");
    artifacts.redacted_html = args.saveRedactedHtml;
  }
  if (args.screenshot) {
    await mkdir(path.dirname(args.screenshot), { recursive: true });
    const credentials = [process.env.DIOCESIS_USERNAME, process.env.DIOCESIS_PASSWORD].filter(Boolean);
    await page.screenshot({
      path: args.screenshot,
      fullPage: true,
      mask: [
        page.locator("input, textarea, [contenteditable='true']"),
        ...credentials.map((secret) => page.getByText(secret, { exact: false })),
      ],
    });
    artifacts.screenshot = args.screenshot;
  }
  return artifacts;
}

export async function loginPanelReadonly(page, onProgress = () => {}, firstAttempt = 1, secrets = process.env,
  { fill = false } = {}) {
  const username = secrets.DIOCESIS_USERNAME;
  const password = secrets.DIOCESIS_PASSWORD;
  onProgress("abrir_formulario");
  const response = await loadLoginForm(page, onProgress, undefined, firstAttempt);
  if (response) onProgress("formulario_http_" + response.status());
  if (response && response.status() >= 400) throw new Error(`Formulario HTTP ${response.status()}`);
  const loginPage = new URL(page.url());
  if (loginPage.origin !== PANEL_ORIGIN || loginPage.pathname !== "/auth/login") {
    throw new Error("No se llego a la pagina de inicio de sesion esperada.");
  }
  const email = page.locator("#email");
  const secret = page.locator("#password");
  onProgress("esperar_formulario");
  await email.waitFor({ state: "visible", timeout: 30_000 });
  await secret.waitFor({ state: "visible", timeout: 10_000 });
  onProgress("cargar_pagina");
  await page.waitForLoadState("load", { timeout: 15_000 }).catch((error) => {
    if (error?.name !== "TimeoutError") throw error;
    onProgress("carga_tardia");
  });
  onProgress("llenar_usuario");
  await email.fill(fill ? username : "", { timeout: 10_000 });
  if (!fill) await email.pressSequentially(username);
  onProgress("llenar_clave");
  await secret.fill(fill ? password : "", { timeout: 10_000 });
  if (!fill) await secret.pressSequentially(password);
  onProgress("validar_formulario");
  const valid = await page.evaluate(() => ["email", "password"].every(id => {
    const field = document.getElementById(id);
    return field instanceof HTMLInputElement && !field.disabled && field.validity.valid && Boolean(field.value);
  }));
  if (!valid) {
    onProgress("formulario_invalido");
    throw new Error("Formulario no apto para envio");
  }
  onProgress("enviar_formulario");
  await page.locator("button[type='submit']").click({ timeout: 15_000 });
  onProgress("esperar_sesion");
  await page.waitForURL((url) => url.origin === PANEL_ORIGIN &&
    /^\/(?:dashboard|espiritualidad)(?:\/|$)/.test(url.pathname), { timeout: 45_000, waitUntil: "domcontentloaded" });
  onProgress("sesion_confirmada");
}

export async function loadLoginForm(page, onProgress = () => {}, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), firstAttempt = 1) {
  for (let attempt = firstAttempt; attempt <= 3; attempt++) {
    try {
      // A slow DOM is not a failed GET. Wait for the controls separately before login.
      const response = await page.goto(LOGIN_URL, { waitUntil: "commit", timeout: 35_000 });
      if (response?.headers?.()["cf-mitigated"] === "challenge") {
        onProgress("desafio");
        throw new Error("Desafio de acceso");
      }
      if (!response || ![408, 500, 502, 503, 504].includes(response.status()) || attempt === 3) return response;
    } catch (error) {
      if (attempt === 3 || (error.name !== "TimeoutError" &&
          !/\bERR_(?:CONNECTION_RESET|CONNECTION_CLOSED|TIMED_OUT)\b/.test(error.message))) throw error;
    }
    onProgress("reintento_formulario_" + attempt);
    await wait(attempt * 1500);
    onProgress("abrir_formulario");
  }
}

async function collectPageText(args, manifest) {
  let phase = args.fixtureHtml ? "fixture" : "login";
  if (!args.fixtureHtml) {
    if (!process.env.DIOCESIS_USERNAME || !process.env.DIOCESIS_PASSWORD) {
      throw new Error("Faltan variables de entorno: DIOCESIS_USERNAME, DIOCESIS_PASSWORD.");
    }
    if (manifest.base_url !== `${PANEL_ORIGIN}${PANEL_PATH}`) {
      throw new Error("La URL del manifiesto no corresponde al modulo Dios Hoy.");
    }
  }
  const browser = await chromium.launch({ headless: !args.headed });
  try {
    const context = await browser.newContext({
      locale: "es-CO",
      timezoneId: TIMEZONE,
      viewport: { width: 1400, height: 900 },
      serviceWorkers: "block",
    });
    await installReadonlyGuard(context, () => phase);
    const page = await context.newPage();
    if (args.fixtureHtml) {
      await page.setContent(await readFile(args.fixtureHtml, "utf8"), { waitUntil: "domcontentloaded" });
      return {
        text: await pageText(page),
        source: "fixture",
        artifacts: await saveObservedArtifacts(page, args),
      };
    }

    await loginPanelReadonly(page);
    phase = "read";
    const result = await page.goto(manifest.base_url, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
    const observed = new URL(page.url());
    if (!result?.ok() || observed.origin !== PANEL_ORIGIN || observed.pathname.replace(/\/$/, "") !== PANEL_PATH) {
      throw new Error("No se pudo abrir el modulo Dios Hoy con la sesion autenticada.");
    }
    return {
      text: await pageText(page),
      source: "panel-readonly-playwright",
      artifacts: await saveObservedArtifacts(page, args),
    };
  } finally {
    await browser.close();
  }
}

function buildPayload({ args, manifest, source, checks, shapeErrors, observedArtifacts }) {
  const total = checks.length;
  const passed = checks.filter((item) => item.status === "passed").length;
  const failed = checks.filter((item) => item.status === "failed").length;
  const manual = checks.filter((item) => item.status === "manual").length;
  return {
    schema_version: SCHEMA_VERSION,
    generated_at: nowIso(),
    timezone: TIMEZONE,
    source,
    target_module: String(manifest.target_module || ""),
    sample_date: args.sampleDate,
    source_artifacts: {
      manifest: args.manifest,
      ...(args.fixtureHtml ? { fixture_html: args.fixtureHtml } : {}),
      ...observedArtifacts,
    },
    checks,
    summary: {
      total,
      passed,
      failed,
      manual,
      selector_checks_passed: shapeErrors.length === 0 && total > 0 && failed === 0 && manual === 0,
      errors: shapeErrors,
    },
  };
}

async function writePayload(payload, outPath) {
  const encoded = `${JSON.stringify(payload, null, 2)}\n`;
  if (!outPath) {
    process.stdout.write(encoded);
    return;
  }
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, encoded, "utf8");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = await loadJson(args.manifest);
  const shapeErrors = validateManifestShape(manifest);
  const collected = await collectPageText(args, manifest);
  const checks = shapeErrors.length ? [] : buildChecks({
    manifest,
    pageText: collected.text,
    sampleDate: args.sampleDate,
  });
  const payload = buildPayload({
    args,
    manifest,
    source: collected.source,
    checks,
    shapeErrors,
    observedArtifacts: collected.artifacts || {},
  });
  await writePayload(payload, args.out);
  if (args.strict && !payload.summary.selector_checks_passed) return 1;
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(redactHtml(error instanceof Error ? error.message : String(error)));
      process.exitCode = 1;
    });
}
export async function waitForManualLogin(page, { timeout = 180_000 } = {}) {
  await page.goto(LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 90_000 });
  console.error("Inicia sesion en la ventana de Chromium. El diagnostico continuara al abrir el panel.");
  try {
    await page.waitForURL((url) => url.origin === PANEL_ORIGIN &&
      /^\/(?:dashboard|espiritualidad)(?:\/|$)/.test(url.pathname), { timeout, waitUntil: "domcontentloaded" });
  } catch {
    throw new Error("No se confirmo el inicio de sesion manual. Vuelve a iniciar el diagnostico.");
  }
}
