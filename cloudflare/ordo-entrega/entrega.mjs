import { scriptFor } from "../../scripts/alarma_ordo_lector.mjs";

const ACTIONS = "https://api.github.com/repos/gpersal/diocese-automation/actions";
const WORKFLOW = ACTIONS + "/workflows/diocesis-alarma-entrega.yml";
const once = { retries: { limit: 0, delay: "1 second" }, timeout: "100 seconds" };
const fields = ["heading", "celebration", "edition", "valid_from", "valid_to", "source", "detail",
  "scope", "season", "extracted_at", "citation", "variant", "reading_view", "summary_citation"];

export function week(timestamp) {
  const base = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota",
    year: "numeric", month: "2-digit", day: "2-digit" }).format(timestamp);
  const start = Date.parse(base + "T00:00:00Z");
  return { base, dates: Array.from({ length: 7 }, (_, i) =>
    new Date(start + (i + 1) * 86400000).toISOString().slice(0, 10)) };
}

async function quota(browser) {
  try {
    const result = await browser.limits();
    const used = result.usedBrowserTimeSeconds;
    if (!Number.isFinite(used) || used < 0 || !Array.isArray(result.activeSessions))
      return "browser_run_saldo_desconocido";
    if (600 - used < 160) return "browser_run_saldo_insuficiente";
    if (result.activeSessions.length || result.timeUntilNextAllowedBrowserAcquisition > 0 ||
        result.allowedBrowserAcquisitions === 0) return "browser_run_ocupado";
    return "";
  } catch { return "browser_run_saldo_desconocido"; }
}

function project(rows, date, reason) {
  const found = rows.filter(row => row?.date === date);
  const row = found[0];
  const failure = why => ({ date, status: "sin_verificar", reason: why,
    attempts: Number.isInteger(row?.attempts) ? row.attempts : 0 });
  if (found.length !== 1) return failure(reason || (found.length ? "ordo_fecha_duplicada" : "ordo_fecha_sin_cobertura"));
  if (row.status === "sin_verificar") return failure(/^[a-z0-9_]{1,80}$/.test(row.reason || "") ?
    row.reason : "ordo_no_verificado");
  const clean = { date, attempts: row.attempts === 2 ? 2 : 1 };
  for (const field of fields) {
    if (typeof row[field] === "string" && row[field].length <= 220) clean[field] = row[field];
  }
  if (Array.isArray(row.season_headings) && row.season_headings.length <= 7 &&
      row.season_headings.every(h => typeof h === "string" && h.length <= 220))
    clean.season_headings = row.season_headings;
  return clean;
}

async function read(browser, dates) {
  const metric = { ms: null, close: "sin_referencia" };
  let response;
  try {
    response = await browser.script(scriptFor(dates), { library: "playwright", keepAlive: 10000, timeout: 60000 });
    const ms = response.headers.get("x-browser-ms-used");
    if (/^\d{1,9}$/.test(ms || "")) metric.ms = Number(ms);
    if (!response.ok) return { reason: "browser_run_http_" + response.status, metric };
    const body = await response.json();
    if (body?.success !== true || !Array.isArray(body.result?.items))
      return { reason: "browser_run_formato_invalido", metric };
    return { rows: dates.map(date => project(body.result.items, date)), metric };
  } catch {
    return { reason: "browser_run_no_disponible", metric };
  } finally {
    const id = response?.headers?.get("cf-browser-session-id");
    if (id) {
      metric.close = "sin_confirmar";
      try {
        const { status } = await browser.closeSession(id);
        if (["closed", "closing"].includes(status)) metric.close = status;
      } catch { /* Keep good readings even if the close acknowledgement is lost. */ }
    }
  }
}

function github(token) {
  return { redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + token, "User-Agent": "diocesis-ordo-entrega",
      "X-GitHub-Api-Version": "2026-03-10", Accept: "application/vnd.github+json", "Content-Type": "application/json" } };
}

async function dispatch(api, token, clave, packet) {
  const lote = JSON.stringify(packet);
  if (new TextEncoder().encode(lote).length > 60000) throw Error("lote_demasiado_grande");
  let response;
  try {
    response = await api(WORKFLOW + "/dispatches", {
      ...github(token), method: "POST", body: JSON.stringify({ ref: "main", inputs: { clave, lote } }),
    });
  } catch { throw Error("entrega_no_confirmada_no_reenviar"); }
  if (!response.ok) throw Error("github_dispatch_http_" + response.status);
  const id = (await response.json().catch(() => null))?.workflow_run_id;
  if (!Number.isSafeInteger(id) || id <= 0) throw Error("entrega_sin_id_no_reenviar");
  return id;
}

export async function runWeek(step, event, env, api = fetch, clock = Date.now) {
  // Derive all durable step names and dates from the original event, not a replay's wall clock.
  const { base, dates } = week(event.timestamp);
  const original = "ordo-" + base;
  const clave = event.instanceId;
  const recheck = clave !== original;
  if (recheck && !new RegExp("^" + original + "-verificar-[1-9][0-9]{0,15}$").test(clave))
    throw Error("identificador_no_valido");
  const reason = await step.do("Comprobar permiso y cuota", once, async () => {
    const allowed = recheck ? env.ORDO_HABILITADO === clave : [base, "diario"].includes(env.ORDO_HABILITADO);
    if (!allowed || !env.GITHUB_DISPATCH_TOKEN ||
        week(clock()).base !== base) throw Error("entrega_no_habilitada");
    const get = async path => {
      const response = await api(WORKFLOW + path, github(env.GITHUB_DISPATCH_TOKEN));
      if (!response.ok) throw Error("github_previo_http_" + response.status);
      return response.json();
    };
    if ((await get("")).state !== "active") throw Error("receptor_inactivo");
    const runs = await get("/runs?branch=main&event=workflow_dispatch&per_page=100&created=%3E%3D" + base);
    if (!Array.isArray(runs.workflow_runs) || runs.total_count !== runs.workflow_runs.length ||
        runs.workflow_runs.some(run => run.display_title.startsWith(original + "-verificar-") || run.status !== "completed"))
      throw Error("revision_previa_o_en_curso");
    const previous = runs.workflow_runs.filter(run => run.display_title === original);
    if (recheck ? previous.length !== 1 || previous[0].conclusion !== "failure" ||
        clave !== original + "-verificar-" + previous[0].id : previous.length > 0)
      throw Error("revision_previa_o_en_curso");
    return quota(env.BROWSER);
  });
  const packet = await step.do("Ordo semanal y cierre", once, async () => {
    const result = reason || week(clock()).base !== base ?
      { reason: reason || "browser_run_fecha_vencida" } : await read(env.BROWSER, dates);
    return { schema: "ordo.entrega.v1", base, generated_at: new Date(clock()).toISOString(),
      attempts: result.metric ? 1 : 0, usage: result.metric ? [result.metric] : [],
      items: result.rows || dates.map(date => project([], date, result.reason)) };
  });
  const id = await step.do("Entregar a Actions una vez", once, async () => {
    if (week(clock()).base !== base || clock() - Date.parse(packet.generated_at) > 3600000)
      throw Error("entrega_vencida");
    return dispatch(api, env.GITHUB_DISPATCH_TOKEN, clave, packet);
  });
  // Only poll the known run. Never repeat the dispatch, login or browser on an uncertain outcome.
  for (let i = 1; i <= 8; i++) {
    await step.sleep("Esperar Actions " + i, i <= 2 ? "2 minutes" : "6 minutes");
    const state = await step.do("Verificar Actions " + i, once, async () => {
      try {
        const response = await api(ACTIONS + "/runs/" + id, github(env.GITHUB_DISPATCH_TOKEN));
        if (!response.ok) return "sin_confirmar";
        const run = await response.json();
        if (run.id !== id || run.status !== "completed") return "en_curso";
        return run.conclusion === "success" ? "correcto" : "fallido";
      } catch { return "sin_confirmar"; }
    });
    if (state === "fallido") throw Error("actions_fallo_" + id);
    if (state === "correcto") return { base, id, state, usage: packet.usage };
  }
  throw Error("actions_sin_confirmar_" + id);
}
