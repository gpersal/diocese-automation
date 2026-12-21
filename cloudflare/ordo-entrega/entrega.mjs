import { scriptFor } from "../../scripts/alarma_ordo_lector.mjs";

const ACTIONS = "https://api.github.com/repos/gpersal/diocese-automation/actions";
const WORKFLOW = ACTIONS + "/workflows/diocesis-alarma-entrega.yml";
const once = { retries: { limit: 0, delay: "1 second" }, timeout: "100 seconds" };
const fields = ["heading", "celebration", "edition", "valid_from", "valid_to", "source", "detail",
  "scope", "season", "extracted_at", "citation", "variant", "reading_view", "summary_citation",
  "mass", "reading_form"];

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
    if (result.activeSessions.length) return "browser_run_sesion_activa";
    if (result.timeUntilNextAllowedBrowserAcquisition > 0) return "browser_run_espera_apertura";
    if (result.allowedBrowserAcquisitions === 0) return "browser_run_sin_aperturas";
    return "";
  } catch { return "browser_run_saldo_desconocido"; }
}

// Wait for transient contention, never retry a browser session or charge another reading.
async function awaitAvailability(step, browser, reason) {
  for (const seconds of [5, 15]) {
    if (!["browser_run_sesion_activa", "browser_run_espera_apertura", "browser_run_sin_aperturas"]
        .includes(reason)) break;
    await step.sleep("Esperar disponibilidad " + seconds, seconds + " seconds");
    reason = await step.do("Revisar disponibilidad " + seconds, once, () => quota(browser));
  }
  return reason;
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
    response = await browser.script(scriptFor(dates, true), { library: "playwright", keepAlive: 10000, timeout: 60000 });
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

export function github(token) {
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

export const slots = ["0630", "0730", "0830"];

export function scheduledId(timestamp) {
  const t = new Date(timestamp);
  const slot = slots[t.getUTCHours() - 11];
  if (!slot || t.getUTCMinutes() !== 30) throw Error("horario_no_autorizado");
  return "ordo-" + week(timestamp).base + "-" + slot;
}

// A successful email step is the receipt. A failed POST is not proof of rejection.
export function mailState(jobs) {
  if (!Array.isArray(jobs.jobs) || jobs.jobs.length !== jobs.total_count) return "incierto";
  const matches = jobs.jobs.filter(job => job.name === "correo");
  if (matches.length !== 1) return "incierto";
  const job = matches[0];
  if (job.conclusion === "skipped") return "pendiente";
  const steps = job.steps || [];
  const send = steps.find(s => s.name === "Enviar un único resumen o diagnóstico con Gmail");
  if (send?.conclusion === "success") return "aceptado";
  if (send?.conclusion === "skipped" ||
      steps.some(s => s.name === "Gmail no aceptó el envío" && s.conclusion === "success"))
    return "pendiente";
  return "incierto";
}

async function dailyPlan(get, env, original, clave, base, dates, now) {
  const history = await get("/runs?branch=main&event=workflow_dispatch&per_page=100&created=%3E%3D" + base);
  const runs = history.workflow_runs;
  if (!Array.isArray(runs) || runs.length !== history.total_count) throw Error("historial_incompleto");
  const today = runs.filter(r => r.display_title.startsWith(original));
  if (today.some(r => r.status !== "completed")) return { stop: "en_curso" };
  const cache = env.LECTURAS.getByName(base);
  if (!await cache.claim(clave.slice(-4), base)) return { stop: "turno_repetido_o_en_curso" };
  const saved = await cache.load();
  if (saved.base && saved.base !== base) throw Error("fecha_incorrecta");
  if (saved.dispatch && !today.some(r => r.display_title === saved.dispatch &&
      (!saved.id || r.id === saved.id))) throw Error("entrega_no_conciliada");
  if (today.some(r => r.display_title === clave)) return { stop: "turno_repetido" };
  for (const run of today) {
    if (!slots.some(slot => run.display_title === original + "-" + slot) ||
        run.display_title >= clave || run.run_attempt !== 1) throw Error("turno_previo_incompatible");
    const receipt = mailState(await get("/runs/" + run.id + "/jobs", ACTIONS));
    if (receipt === "aceptado") return { stop: "gmail_aceptado", id: run.id };
    if (receipt !== "pendiente") throw Error("gmail_sin_confirmar_no_reenviar");
  }
  const reused = (saved.items ?? []).filter(row => dates.includes(row.date) &&
    row.citation && row.variant && row.variant !== "sin_verificar" && row.heading &&
    row.source && row.detail && row.edition && row.celebration &&
    Date.parse(row.extracted_at) >= now - 3 * 3600000 && Date.parse(row.extracted_at) <= now &&
    week(Date.parse(row.extracted_at)).base === base);
  const pending = dates.filter(date => !reused.some(row => row.date === date));
  return { reused, pending, reason: pending.length ? await quota(env.BROWSER) : "" };
}

export async function runWeek(step, event, env, api = fetch, clock = Date.now) {
  // Derive all durable step names and dates from the original event, not a replay's wall clock.
  const { base, dates } = week(event.timestamp);
  const original = "ordo-" + base;
  const clave = event.instanceId;
  const daily = slots.some(slot => clave === original + "-" + slot);
  const recheck = !daily && clave !== original;
  const pilot = clave.startsWith(original + "-ensayo-");
  if (recheck && !new RegExp("^" + original + "-(?:verificar|ensayo)-[1-9][0-9]{0,15}$").test(clave))
    throw Error("identificador_no_valido");
  const plan = await step.do("Comprobar permiso y cuota", once, async () => {
    const allowed = daily ? env.ORDO_HABILITADO === "diario" &&
      scheduledId(event.payload?.scheduledTime ?? event.timestamp) === clave
      : env.ORDO_HABILITADO === (recheck ? clave : base);
    if (!allowed || !env.GITHUB_DISPATCH_TOKEN ||
        week(clock()).base !== base) throw Error("entrega_no_habilitada");
    const get = async (path, root = WORKFLOW) => {
      const response = await api(root + path, github(env.GITHUB_DISPATCH_TOKEN));
      if (!response.ok) throw Error("github_previo_http_" + response.status);
      return response.json();
    };
    if ((await get("")).state !== "active") throw Error("receptor_inactivo");
    if (daily) return dailyPlan(get, env, original, clave, base, dates, clock());
    const runs = await get("/runs?branch=main&event=workflow_dispatch&per_page=100&created=%3E%3D" + base);
    if (!Array.isArray(runs.workflow_runs) || runs.total_count !== runs.workflow_runs.length ||
        runs.workflow_runs.some(run => run.status !== "completed"))
      throw Error("revision_previa_o_en_curso");
    const previous = runs.workflow_runs.filter(run => run.display_title === original);
    const repeats = runs.workflow_runs.filter(run => run.display_title.startsWith(original + "-"));
    if (repeats.length) {
      // A single replacement format test is tied to the skipped attempt, not to the morning mail.
      const failed = repeats[0];
      if (!pilot || previous.length !== 1 || previous[0].conclusion !== "success" ||
          previous[0].run_attempt !== 1 || repeats.length !== 1 || failed.run_attempt !== 1 ||
          failed.display_title !== original + "-ensayo-" + previous[0].id ||
          failed.conclusion !== "failure" || clave !== original + "-ensayo-" + failed.id)
        throw Error("revision_previa_o_en_curso");
      const jobs = await get("/runs/" + failed.id + "/jobs", ACTIONS);
      if (mailState(jobs) !== "pendiente" ||
          !jobs.jobs.some(job => job.name === "correo" && job.conclusion === "skipped"))
        throw Error("correo_previo_no_omitido");
    } else if (recheck ? previous.length !== 1 || previous[0].conclusion !== (pilot ? "success" : "failure") ||
        clave !== original + (pilot ? "-ensayo-" : "-verificar-") + previous[0].id : previous.length > 0)
      throw Error("revision_previa_o_en_curso");
    return { reason: await quota(env.BROWSER), pending: dates, reused: [] };
  });
  if (plan.stop) return { base, state: plan.stop, id: plan.id || null, usage: [] };
  const { pending, reused } = plan;
  const reason = await awaitAvailability(step, env.BROWSER, plan.reason);
  const packet = await step.do("Ordo semanal y cierre", once, async () => {
    const result = !pending.length || reason || week(clock()).base !== base ?
      { reason: reason || "browser_run_fecha_vencida" } : await read(env.BROWSER, pending);
    const items = dates.map(date => reused.find(r => r.date === date) ||
      result.rows?.find(r => r.date === date) || project([], date, result.reason));
    return { schema: "ordo.entrega.v1", base, generated_at: new Date(clock()).toISOString(), items,
      attempts: result.metric ? 1 : 0, usage: result.metric ? [result.metric] : [],
      ...(daily ? { reused: reused.map(row => row.date) } : {}) };
  });
  if (daily) await step.do("Guardar citas antes de la entrega", once, async () => {
    await env.LECTURAS.getByName(base).save({ base, slot: clave.slice(-4), items: packet.items, dispatch: clave });
  });
  const id = await step.do("Entregar a Actions una vez", once, async () => {
    if (week(clock()).base !== base || clock() - Date.parse(packet.generated_at) > 3600000)
      throw Error("entrega_vencida");
    try {
      return await dispatch(api, env.GITHUB_DISPATCH_TOKEN, clave, packet);
    } catch (error) {
      if (daily && /^github_dispatch_http_4(?!08)\d\d$/.test(error.message))
        await env.LECTURAS.getByName(base).save({ base, slot: clave.slice(-4), items: packet.items });
      throw error;
    }
  });
  if (daily) await step.do("Guardar ID de Actions", once, async () => {
    await env.LECTURAS.getByName(base).save({ base, slot: clave.slice(-4), items: packet.items, dispatch: clave, id });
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
        if (daily && run.conclusion === "success") {
          const response = await api(ACTIONS + "/runs/" + id + "/jobs", github(env.GITHUB_DISPATCH_TOKEN));
          if (!response.ok) return "sin_confirmar";
          if (mailState(await response.json()) !== "aceptado") return "fallido";
        }
        return run.conclusion === "success" ? "correcto" : "fallido";
      } catch { return "sin_confirmar"; }
    });
    if (state === "fallido") throw Error("actions_fallo_" + id);
    if (state === "correcto") return { base, id, state, usage: packet.usage };
  }
  throw Error("actions_sin_confirmar_" + id);
}
