import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { installReadonlyGuard, loginPanelReadonly, LOGIN_URL } from "./panel_manifest_probe.mjs";
import { readDay } from "./alarma_asignaciones.mjs";
import { probeLogin, transferAllowed } from "./alarma_panel.mjs";
import { appendFile } from "node:fs/promises";
import { readPanelIndex, readPreviewDetails } from "./panel_index_playwright.mjs";
import { control } from "./armado_api.mjs";

const root = new URL(LOGIN_URL).origin + "/espiritualidad/dios-hoy";
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone:"America/Bogota" }).format(new Date());
const id = item => item.detail.split("/").at(-1);
const createUrl = date => root + "/agregar?date=" + date;
const check = condition => { if (!condition) throw Error("evidencia_insuficiente"); };

export async function preflight(probe = probeLogin, backup = false) {
  const access = await probe();
  console.log("Sondeo del panel", access.stage, access.status, access.ms);
  if (transferAllowed(access)) return backup ? "conexion" : "relevo";
  if (access.stage === "desafio") return "desafio";
  return access.ok || (access.retry && access.stage !== "desafio");
}

export function refreshCards(day, inventory) {
  const update = {};
  for (const kind of ["evangelios","santos"]) {
    const gospel = kind === "evangelios";
    const card = gospel ? day.gospel : day.saint;
    const rows = inventory[kind].filter(r => r.detail_path === card.detail);
    const row = rows[0];
    if (!inventory.coverage[kind].complete || rows.length !== 1 ||
        card.detail !== "/espiritualidad/" + kind + "/" + row.admin_id ||
        !row.content_hash || !row.preview || !(gospel ? row.reference_literal && row.reference && row.title : row.name) ||
        inventory[kind].filter(r => gospel ? r.reference === row.reference : r.name === row.name).length !== 1)
      return null;
    update[gospel ? "gospel" : "saint"] = {
      name:gospel ? row.title : row.name, reference:gospel ? row.reference : "",
      image:row.preview, contentHash:row.content_hash
    };
  }
  return update;
}

export function unchanged(day, inventory) {
  const update = refreshCards(day, inventory);
  return !!update && ["gospel","saint"].every(kind =>
    Object.entries(update[kind]).every(([k,v]) => (day[kind][k] ?? "") === v));
}

async function open(page, url) {
  const response = await page.goto(url, { waitUntil:"domcontentloaded", timeout:20000 });
  check(response?.ok() && page.url() === url);
  await page.waitForLoadState("networkidle");
}

async function choose(form, index, label, desired) {
  const box = form.getByRole("combobox").nth(index);
  const group = box.locator("../../../../../..");
  check((await group.locator("label").textContent()).trim() === label);
  await box.click();
  const opts = form.getByRole("option");
  await opts.first().waitFor();
  const values = await opts.evaluateAll(nodes => nodes.map(n => n.textContent.trim()));
  check(values.filter(value => value === desired).length === 1);
  await opts.nth(values.indexOf(desired)).click();
  check((await group.locator('[class*="-singleValue"]').textContent()).trim() === desired);
}

export async function fill(page, day) {
  const url = createUrl(day.date);
  await open(page, url);
  const form = page.locator("main form");
  check(await form.count() === 1 && await form.getByRole("combobox").count() === 3);
  check(await form.locator("#dailyItemDate").inputValue() === day.date);
  await choose(form, 0, "Evangelio del día*", day.gospel.reference);
  await choose(form, 1, "Santo del día", day.saint.name);
  await choose(form, 2, "Color del día", day.color);
  await form.locator("#dailyItemTitle").fill(day.title);
  await form.locator("#dailyItemReflectionAuthor").fill(day.author);
  const editor = form.locator('.ql-editor[contenteditable="true"]');
  check(!(await editor.textContent()).trim() && day.reflection === "Reflexión del día:");
  await editor.click();
  await page.keyboard.insertText(day.reflection);
  await page.waitForFunction(text => document.querySelector('main form input[name="editorContent"]')
    ?.value.includes(text), day.reflection);
  check((await editor.textContent()).trim() === day.reflection && page.url() === url);
  return form.getByRole("button", { name:"Agregar día", exact:true });
}

export async function validatePost(req, day) {
  const headers = req.headers();
  check(req.method() === "POST" && req.url() === createUrl(day.date) && headers["next-action"] &&
    headers["content-type"]?.startsWith("multipart/form-data;") && req.postDataBuffer()?.length < 16384);
  const data = await new Response(req.postDataBuffer(), { headers: {
    "Content-Type": headers["content-type"],
  }}).formData();
  const keys = ["0","1_dailyItemTitle","1_dailyItemReflectionAuthor","1_dailyItemDate","1_gospelId",
    "1_saintId","1_dailyLiturgicalColorId","1_dailyItemReflectionText"];
  check([...data.keys()].length === keys.length && keys.every(k => data.has(k)));
  const field = name => data.get("1_" + name);
  check(field("dailyItemTitle") === day.title && field("dailyItemDate") === day.date &&
    field("dailyItemReflectionAuthor") === day.author && field("gospelId") === id(day.gospel) &&
    field("saintId") === id(day.saint) && /^[1-9]\d*$/.test(field("dailyLiturgicalColorId")) &&
    JSON.stringify(JSON.parse(field("dailyItemReflectionText"))) ===
      JSON.stringify({ ops: [{ insert: day.reflection + "\n" }] }));
}

// The context always denies mutations. This page may forward exactly one validated create.
async function submit(page, button, day, base, state) {
  const url = createUrl(day.date);
  let handled = false;
  const gate = async route => {
    const req = route.request();
    if (req.method() !== "POST") return route.fallback();
    if (handled) return route.abort();
    handled = true;
    try {
      await validatePost(req, day);
      check(page.url() === url && today() === base && req.frame() === page.mainFrame());
    } catch { return route.abort(); }
    state.sent = true;
    const response = await route.fetch({ maxRedirects:0, maxRetries:0, timeout:20000 }).catch(() => null);
    if (!response) return route.abort();
    try {
      if ([307,308].includes(response.status())) return await route.abort();
      return await route.fulfill({ response });
    } finally { await response.dispose(); }
  };
  await page.route("**/*", gate);
  try {
    const completed = page.waitForResponse(r => r.url() === url && r.request().method() === "POST",
      { timeout:25000 }).catch(() => null);
    await button.click({ timeout:5000, noWaitAfter:true });
    const response = await completed;
    state.ack = response && (response.ok() || response.status() === 303);
  } finally { await page.unroute("**/*", gate); }
}

export async function observedDay(page, day) {
  const actual = {};
  const evidence = {};
  const after = await readDay(page, day.date, [day.saint.name], { evidence })
    .catch(error => error.evidence);
  if (!after || !(after.status === "presente" || after.day_observed)) return actual;
  if (after.status === "presente" || after.gospel.length) actual.gospel = after.gospel.join(" · ");
  if (after.status === "presente") actual.saint = after.saint.join(" · ");
  if (!evidence.edit) return actual;
  try {
    await open(page, evidence.edit);
    const form = page.locator("main form");
    check(await form.locator("#dailyItemDate").inputValue() === day.date);
    actual.title = await form.locator("#dailyItemTitle").inputValue();
    actual.color = (await form.locator('[class*="-singleValue"]').textContent()).trim();
    if (after.gospel.length !== 1) return actual;
    await open(page, evidence.edit.replace(/\/editar$/, "/evangelios-y-santo/evangelium"));
    const section = page.getByText("Evangelios actuales", { exact:true }).locator("..");
    const entry = section.getByRole("button", { name:actual.gospel, exact:true });
    check((await entry.textContent()).trim() === actual.gospel);
    await entry.click();
    await page.getByText("Editar reflexión", { exact:true }).click();
    actual.author = await page.locator("main form #dailyItemReflectionAuthor").inputValue();
    actual.reflection = (await page.locator("main form .ql-editor:visible").innerText()).trim();
  } catch { /* Missing fields are not evidence of empty fields. */ }
  return actual;
}

export async function verify(page, day) {
  const actual = await observedDay(page, day);
  check(actual.gospel === day.gospel.reference && actual.saint === day.saint.name &&
    ["title","color","author","reflection"].every(k => actual[k] === day[k]));
}

export async function filterFreeDates(page, days, report, read = readDay) {
  const free = [];
  for (const day of days) {
    const status = await read(page, day.date, [], { calendarOnly:true })
      .then(result => result.status).catch(() => "sin_verificar");
    if (status === "faltante") free.push(day);
    else await report(day, status === "presente" ? "existente" : "no_verificado");
  }
  return free;
}

export async function createDay(page, day, base, inventory, ops = { readDay, fill, submit, verify }, onFailure = () => {}) {
  const state = { sent:false, ack:false };
  let stage = "fecha";
  try {
    check(base === today());
    const before = await ops.readDay(page, day.date, [], { calendarOnly:true });
    if (before.status === "presente") return "existente";
    check(before.status === "faltante" && !before.gospel.length && !before.saint.length);
    stage = "catalogo";
    if (!unchanged(day, inventory)) return "ficha_no_coincide";
    if (day.verifyOnly) return "sin_cambios";
    stage = "formulario";
    const button = await ops.fill(page, day);
    stage = "validacion_envio";
    await ops.submit(page, button, day, base, state);
  } catch { /* Re-read even after loss of the response. Never resubmit. */ }
  if (!state.sent) {
    console.log(day.date, "sin envio", stage);
    onFailure(stage);
    return "no_verificado";
  }
  try {
    await ops.verify(page, day);
    if (state.ack) return "creado_verificado";
  } catch { /* A successful POST alone is insufficient. */ }
  return "guardado_no_confirmado";
}

export function canTransferLogin(backup, stage, error) {
  return !backup && stage === "abrir_formulario" && (error.name === "TimeoutError" ||
    /\bERR_(?:CONNECTION_RESET|CONNECTION_CLOSED|TIMED_OUT|CONNECTION_TIMED_OUT)\b/.test(error.message));
}

export async function run({ api = control, probe = probeLogin, output = process.env.GITHUB_OUTPUT } = {}) {
  const ticket = process.env.ARMADO_TICKET;
  const machine = process.env.ARMADO_MAQUINA;
  check(["crear","respaldo"].includes(machine));
  const backup = machine === "respaldo";
  console.log("Máquina:", machine);
  check(/^[a-f0-9-]{36}$/.test(ticket));
  const { base, days } = await api("tomar", { ticket, protocol:2, backup });
  check(base === today() && days.length > 0 && days.length <= 7 &&
    new Set(days.map(d => d.date)).size === days.length && days.every(d =>
      d.author && d.author === process.env.DIOCESIS_AUTHOR_NAME?.trim() && d.date > base &&
      /^\d{4}-\d\d-\d\d$/.test(d.date) && Date.parse(d.date) - Date.parse(base) <= 7 * 86400000));
  const results = [];
  const pending = new Set(days);
  let page, inventory;
  async function report(day, result) {
    pending.delete(day);
    const observed = {};
    if (result === "existente") {
      const actual = await observedDay(page, day).catch(() => ({}));
      for (const [key, value] of Object.entries(actual)) {
        if (value.length <= 320 || (key === "reflection" && value.length <= 3000)) observed[key] = value;
        else if (key === "reflection") observed[key] = value.slice(0,3000) + "… [extracto]";
      }
    }
    const update = result === "ficha_no_coincide" ? refreshCards(day, inventory) : undefined;
    await api("resultado", { ticket, date:day.date, result, observed, update, backup,
      phase:result === "no_verificado" ? stage : undefined });
    results.push(result);
    console.log(day.date, result);
  }
  let browser;
  let stage = "sondeo";
  async function transfer() {
    stage = "relevo";
    await api("relevo", { ticket });
    pending.clear();
    await appendFile(output, "relevo=true\n");
    console.log("Sin respuesta del panel. Relevo autorizado antes del inicio de sesión.");
  }
  try {
    const access = await preflight(probe, backup);
    if (access === "relevo") {
      await transfer();
      return;
    }
    if (typeof access === "string") stage = access;
    check(access === true);
    stage = "navegador";
    browser = await chromium.launch();
    const context = await browser.newContext({ locale:"es-CO", timezoneId:"America/Bogota",
      viewport:{ width:1400, height:900 }, serviceWorkers:"block" });
    let phase = "login";
    await installReadonlyGuard(context, () => phase);
    await context.routeWebSocket("**/*", socket => socket.close());
    page = await context.newPage();
    page.setDefaultTimeout(12000);
    stage = "acceso";
    await loginPanelReadonly(page, progress => {
      console.log("Acceso:", progress);
      stage = progress.startsWith("reintento_formulario") ? "abrir_formulario" :
        progress === "carga_tardia" ? "esperar_formulario" : progress;
    }, 2);
    phase = "read";
    stage = "calendario";
    const free = await filterFreeDates(page, days, report);
    if (!free.length) {
      check(results.every(r => r === "existente"));
      return;
    }
    stage = "catalogo";
    inventory = await readPanelIndex(page, { maxItems:10000, readAttempts:2 });
    stage = "miniaturas";
    await readPreviewDetails(page, inventory, free.flatMap(d => [d.gospel.detail, d.saint.detail]));
    stage = "orden";
    for (const day of free) {
      stage = "orden";
      const result = await createDay(page, day, base, inventory, undefined, failed => { stage = failed; });
      await report(day, result);
      stage = "orden";
      if (result === "guardado_no_confirmado") break;
    }
  } catch (error) {
    console.error("Etapa interrumpida:", stage, error?.name === "TimeoutError" ? "tiempo agotado" : "sin confirmar");
    if (canTransferLogin(backup, stage, error)) {
      await transfer();
      return;
    }
    throw error;
  } finally {
    await browser?.close().catch(() => {});
    for (const day of pending) await report(day, "no_verificado");
  }
  check(results.every(r => ["creado_verificado","existente","ficha_no_coincide","sin_cambios"].includes(r)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(() => {
    console.error("Orden incompleta. Consulta el resultado por fecha en la revisión privada. No repitas la ejecución.");
    process.exitCode = 1;
  });
}
