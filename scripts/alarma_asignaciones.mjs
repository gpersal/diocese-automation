import { chromium } from "playwright";
import { readFile, rename, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { installReadonlyGuard, loginPanelReadonly } from "./panel_manifest_probe.mjs";

const origin = "https://admin.diocesisdeneiva.org";
const base = "/espiritualidad/dios-hoy";
const id = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const editPath = new RegExp("^" + base + "/(" + id + ")/editar$");
const bound = { timeout: 7000 };
const visible = locator => locator.filter({ visible: true });

async function navigate(page, url) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 18_000 });
  if (!response?.ok()) throw new Error(response ? "http_" + response.status() : "panel_sin_respuesta");
  if (page.url() !== url) throw new Error("panel_ruta_no_confirmada");
}

async function link(scope, name, matches) {
  const links = visible(scope.getByRole("link", { name, exact: true }));
  if (await links.count() !== 1) return null;
  const url = new URL(await links.getAttribute("href", bound) || "/", origin);
  return url.origin === origin && !url.hash && !url.username && !url.password && matches(url) ? url : null;
}

async function calendarButton(control, reused = false) {
  if (await control.count() !== 1 || !await control.isEnabled() || !await control.evaluate(el => !el.form)) {
    throw new Error("calendario_control_no_confirmado");
  }
  try {
    await control.click(reused ? { timeout: 1000 } : bound);
  } catch (error) {
    if (reused && error.name === "TimeoutError") throw new Error("calendario_control_ocupado");
    throw error;
  }
}

async function assigned(page, type, labels, empty, catalogue = []) {
  const main = page.locator("main");
  await visible(main.getByRole("heading", { name: /^evangelios y santo$/i })).waitFor(bound);
  await visible(main.getByRole("heading", { name: labels[1], exact: true })).waitFor(bound);
  const heading = visible(main.getByRole("heading", { name: labels[0], exact: true }));
  await heading.waitFor(bound);
  const candidates = () => heading.evaluate((node, options) => {
    const shown = el => el.getClientRects().length && getComputedStyle(el).visibility === "visible";
    const text = el => el.innerText?.trim().replace(/\s+/g, " ") || "";
    const scopes = [];
    for (let scope = node.parentElement; scope && scope.tagName !== "MAIN"; scope = scope.parentElement) {
      if ([...scope.querySelectorAll("h1,h2,h3,h4,h5,h6")].some(el =>
        shown(el) && [options.available.toLowerCase(), "evangelios y santo"].includes(text(el).toLowerCase()))) break;
      scopes.push(scope);
    }
    const scope = scopes.at(-1);
    if (!scope) return { rows: null, signals: [] };
    const empty = new RegExp(options.empty, "i");
    const explicitlyEmpty = [...scope.querySelectorAll("p, span, div, h3, h4")].some(el => shown(el) && empty.test(text(el)));
    const rows = [];
    for (const element of scope.querySelectorAll("button, [role=button], a, h3, h4, p, span")) {
      const value = text(element);
      if (element === node || !shown(element) || !value || empty.test(value)) continue;
      if (options.type === "gospel"
          && !element.closest("form")
          && element.matches('button, [role="button"], a, h3, h4')
          && /^(?:(?:San\s+)?(?:Mateo|Marcos|Lucas|Juan)|Mt|Mc|Lc|Jn)\s*,?\s*\d+\s*,/i.test(value)) {
        const literal = element.textContent.trim();
        rows.push(literal.replace(/\s+/g, " ") === value ? literal : value);
      }
      if (options.type === "saint" && element.matches("a, h3, h4, p, span") &&
          (!element.closest("form") || element.matches("h3, h4, p") &&
            !element.closest('button, [role="button"], label, select, [role="combobox"]')) &&
          ![...element.children].some(child => text(child) === value) &&
          /^(?:(?:San|Santa|Santo|Santos|Santas|Beato|Beata|Nuestra Se[nñ]ora|Virgen|Bienaventurad[ao])\s|(?:Fiesta|Memoria) de\s)/i.test(value)
          && value.length < 160) rows.push(value);
    }
    const removeControls = options.type === "saint" ? [...scope.querySelectorAll('button,[role="button"]')].filter(el =>
      shown(el) && /^(?:eliminar|quitar|desasignar)(?: el)? santo[.!]?$/i.test(text(el))) : [];
    if (!rows.length && removeControls.length === 1 && !explicitlyEmpty && options.catalogue.length) {
      const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const names = new Map(options.catalogue.map(name => [normalize(name), name]));
      const matches = new Set();
      for (const el of scope.querySelectorAll("p,span,strong,b,div,h3,h4,h5,h6,dt,dd")) {
        if (shown(el) && !el.closest('button,[role="button"],select,[role="combobox"],[role="listbox"]')) {
          const value = normalize(text(el));
          if (value && names.has(value)) matches.add(names.get(value));
        }
      }
      if (matches.size === 1) rows.push([...matches][0]);
    }
    if (!rows.length && removeControls.length === 1 && !explicitlyEmpty) {
      // Only catalog links or a selected option within this same assignment are evidence.
      const form = removeControls[0].closest("form");
      const owner = form && scope.contains(form) ? form.parentElement : removeControls[0].parentElement;
      const probes = owner && scope.contains(owner) ? [...owner.querySelectorAll("a[href],select,[role=combobox]")] : [];
      const identities = new Set();
      for (const el of probes) {
        if (!shown(el)) continue;
        if (el.matches("a[href]") && el.origin === location.origin &&
            /^\/espiritualidad\/santos\/(?:\d+|[a-f0-9-]{36})(?:\/(?:editar|ver))?$/i.test(el.pathname)) {
          if (text(el)) identities.add(text(el));
        } else if (el.matches("select") && el.selectedOptions.length === 1 && el.value && text(el.selectedOptions[0])) {
          identities.add(text(el.selectedOptions[0]));
        }
      }
      if (identities.size === 1) rows.push([...identities][0]);
    }
    if (!rows.length && removeControls.length === 1 && !explicitlyEmpty) {
      // A remove control proves association, but its nearby label must establish identity.
      for (let card = removeControls[0].parentElement; card; card = card.parentElement) {
        const labels = new Set([...card.querySelectorAll("p,h3,h4,h5,h6,strong,b,div,span")].filter(el => {
          const value = text(el);
          return shown(el) && !el.closest('button,[role="button"],[role="combobox"],label,select')
            && ![...el.children].some(child => text(child) === value)
            && /^[\p{L}][\p{L}\p{M}\s,.'’()-]{2,100}$/u.test(value)
            && !/^(?:santos? asignados?|eliminar|quitar|desasignar|seleccion|buscar|agregar|no |sin |va[cs][ií]o)/i.test(value);
        }).map(text));
        if (labels.size) {
          if (labels.size === 1) rows.push([...labels][0]);
          break;
        }
        if (card === scope) break;
      }
    }
    const signals = [];
    if (options.type === "saint") {
      if (explicitlyEmpty) signals.push("texto_vacio_reconocido");
      if (removeControls.length === 1) signals.push("asignacion_observada");
      for (const el of scope.querySelectorAll("p,span,div,h3,h4")) {
        const value = text(el);
        if (!shown(el) || !value || value.length > 110 || [...el.children].some(child => text(child) === value)) continue;
        if (/^(?:(?:este|el) d[ií]a no (?:tiene|cuenta con)|no existe|no se encontr[oó]|no se ha seleccionado|no hay)\b[^!?.]{0,70}\bsant[oa]s?\b/i.test(value)) {
          signals.push("texto_de_santo_ausente");
        }
      }
      if (scope.querySelector("[role=alert],[role=status]")) signals.push("region_de_estado");
      if (scope.querySelector("h3,h4")) signals.push("encabezado_interno");
      if (scope.querySelector("img")) signals.push("imagen");
      if (scope.querySelector("form")) signals.push("formulario");
      if (scope.querySelector('a[href*="/espiritualidad/santos/"]')) signals.push("enlace_de_ficha");
      if (scope.querySelector("p,span")) signals.push("elementos_de_texto");
      if (scope.querySelector("strong,h5,h6")) signals.push("rotulo_alterno");
      if (scope.querySelector("[role=combobox],select")) signals.push("combobox_asignado");
      if (scope.querySelector('input[type="hidden"]')) signals.push("hay_campos_ocultos_no_leidos");
      if (scope.querySelector("[data-testid]")) signals.push("hay_testid");
      if (scope.querySelector("a")) signals.push("hay_enlaces");
      for (const el of scope.querySelectorAll("button, [role=combobox], input, p, span")) {
        const value = text(el);
        if (!shown(el) || !value || value.length > 110) continue;
        if (/^(?:seleccion(?:e|ar)|buscar|escog[ea]) (?:un |el )?santo\b/i.test(value)) signals.push("selector_de_santo");
        if (/\b(?:no asignad[oa]|no seleccionad[oa]|no definido|sin asignar|ningun[oa]|vac[ií]o)\b/i.test(value)) signals.push("indicador_sin_asignar");
        if (/^(?:eliminar|quitar|desasignar)(?: el)? santo\b/i.test(value)) signals.push("control_de_quitar");
        if (/^agregar(?: un| el)? santo\b/i.test(value)) signals.push("control_de_agregar");
        if (/^(?:san|santa|beato|beata|nuestra se[nñ]ora|virgen)\s/i.test(value)) signals.push("nombre_en_texto");
      }
    }
    return { rows: explicitlyEmpty ? (rows.length ? null : []) : (rows.length ? rows : null), signals: [...new Set(signals)] };
  }, { type, available: labels[1], empty: empty.source, catalogue });
  let result = await candidates();
  if (result.rows === null) {
    await page.waitForLoadState("networkidle", bound).catch(() => {});
    result = await candidates();
  }
  if (result.rows !== null) return result.rows;
  const error = new Error(type === "gospel" ? "evangelio_asignado_selector_no_confirmado" : "santo_asignado_selector_no_confirmado");
  error.signals = result.signals;
  throw error;
}

export async function readDay(page, date, catalogue = [], { reuseCalendar = false, evidence, calendarOnly = false } = {}) {
  if (!reuseCalendar || page.url() !== origin + base) await navigate(page, origin + base);
  const stamp = new Date(date + "T12:00:00Z");
  const monthName = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" }).format(stamp);
  const year = stamp.getUTCFullYear();
  const day = String(stamp.getUTCDate());
  const dateName = new RegExp("^" + day + " de " + monthName + " de " + year + "$", "i");
  const monthNameExact = new RegExp("^" + monthName + " " + year + "$", "i");
  const calendar = visible(page.locator("main section").filter({ has: page.getByRole("button", { name: monthNameExact }) }));
  await page.waitForLoadState("networkidle", bound).catch(() => {});
  if (await calendar.count() !== 1) {
    const next = visible(page.locator("main").getByRole("button", { name: /^(siguiente mes|mes siguiente)$/i }));
    if (await next.count() === 1) await calendarButton(next);
  }
  if (await calendar.count() !== 1) throw new Error("calendario_mes_no_acreditado");
  await calendarButton(visible(calendar.getByRole("button", { name: day, exact: true })), reuseCalendar);
  const dateLabel = visible(calendar.getByText(dateName, { exact: true }));
  try {
    await dateLabel.waitFor(bound);
  } catch (error) {
    if (error.name === "TimeoutError") throw new Error("calendario_fecha_no_confirmada");
    throw error;
  }
  const create = await link(calendar, "Agregar d\u00eda", url => url.pathname === base + "/agregar"
    && url.searchParams.get("date") === date && [...url.searchParams].length === 1);
  const edit = await link(calendar, "Editar d\u00eda", url => editPath.test(url.pathname) && !url.search);
  const editCount = await visible(calendar.getByRole("link", { name: "Editar d\u00eda", exact: true })).count();
  const createCount = await visible(calendar.getByRole("link", { name: "Agregar d\u00eda", exact: true })).count();
  const relationCount = await visible(calendar.getByRole("link", { name: "Evangelio y santo", exact: true })).count();
  if (editCount > 1 || createCount > 1 || relationCount > 1 || (create && (editCount || relationCount))) {
    return { status: "ambiguo" };
  }
  if (create && !editCount && !relationCount) {
    return { status: "faltante", gospel: [], saint: [] };
  }
  const relationLink = new RegExp("^" + base + "/(" + id + ")/evangelios-y-santo/evangelium$");
  const gospelUrl = await link(calendar, "Evangelio y santo", url => relationLink.test(url.pathname) && !url.search);
  if (createCount || (!edit && !gospelUrl)) throw new Error("registro_del_dia_no_acreditado");
  const editId = edit && editPath.exec(edit.pathname)[1];
  const relationId = gospelUrl && relationLink.exec(gospelUrl.pathname)[1];
  if (editId && relationId && editId !== relationId) return { status: "ambiguo" };
  if (calendarOnly) return { status: "presente" };
  if (evidence && editId && relationId) evidence.edit = edit.href;
  const relations = base + "/" + (editId || relationId) + "/evangelios-y-santo";
  let gospel = [];
  let stage = "evangelio";
  try {
    if (!gospelUrl) throw new Error("vista_de_asignaciones_no_acreditada");
    await navigate(page, gospelUrl.href);
    const gospelMain = page.locator("main");
    await visible(gospelMain.getByRole("link", { name: "Santo", exact: true })).waitFor(bound);
    const saintUrl = await link(gospelMain, "Santo", url => url.pathname === relations + "/sanctus" && !url.search);
    gospel = await assigned(page, "gospel", ["Evangelios actuales", "Evangelios disponibles"],
      /^(?:no (?:hay|se han asignado) evangelios(?: actuales| asignados)?|sin evangelios asignados)\.?$/i);
    stage = "santo";
    if (!saintUrl) throw new Error("vista_de_santo_no_acreditada");
    await navigate(page, saintUrl.href);
    const saint = await assigned(page, "saint", ["Santo asignado", "Santos disponibles"],
      /^(?:no (?:hay|tiene) (?:un |ning[uú]n )?santo asignado(?: a (?:este|el) d[ií]a)?|no se ha asignado (?:un |ning[uú]n )?santo(?: a (?:este|el) d[ií]a)?|sin santo asignado|ning[uú]n santo asignado)[.!]?$/i,
      catalogue);
    return { status: "presente", gospel, saint };
  } catch (error) {
    error.evidence = { day_observed: true, gospel, saint: [] };
    if (error.signals?.includes("asignacion_observada")) error.evidence.saint_observed = true;
    error.stage = stage;
    throw error;
  }
}

async function saveAssignments(output, items) {
  await writeFile(output + ".tmp", JSON.stringify({ items }), { mode: 0o600 });
  await rename(output + ".tmp", output);
}

export async function readAssignments(page, output, dates, inventory) {
  const items = [];
  let canReuse = true;
  const names = Array.isArray(inventory?.santos) ? inventory.santos.map(row => row?.name)
    .filter(value => typeof value === "string" && value.length > 2 && value.length < 160) : [];
  for (const date of dates) {
    const previous = items.at(-1);
    let reuseCalendar = canReuse && previous?.status === "faltante" && previous.date.slice(0, 7) === date.slice(0, 7);
    items.push(await readWithRetry(date, async () => {
      const reuse = reuseCalendar;
      reuseCalendar = false;
      try {
        return await readDay(page, date, names, { reuseCalendar: reuse });
      } catch (error) {
        if (!reuse || !/^calendario_/.test(error.message)) throw error;
        // A previous day's overlay can obstruct the calendar. Never force a click through it.
        canReuse = false;
        return readDay(page, date, names);
      }
    }));
    const result = items.at(-1);
    if (process.env.GITHUB_ACTIONS === "true") {
      console.log([date, result.status, result.attempts, result.reason || "lectura_confirmada",
        result.signals?.join(",")].filter(value => value !== undefined).join(" "));
    }
    await saveAssignments(output, items);
  }
}

async function main(output, dates) {
  const items = [];
  const inventory = process.env.ALARMA_CATALOGUE_FILE
    ? await readFile(process.env.ALARMA_CATALOGUE_FILE, "utf8").then(JSON.parse).catch(() => null) : null;
  if (!process.env.DIOCESIS_USERNAME || !process.env.DIOCESIS_PASSWORD) {
    for (const date of dates) items.push({ date, status: "sin_verificar", reason: "secrets_no_disponibles", attempts: 0 });
    return saveAssignments(output, items);
  }
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ locale: "es-CO", timezoneId: "America/Bogota", serviceWorkers: "block" });
    let phase = "login";
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const loginEvents = new Set();
    await installReadonlyGuard(context, () => phase, event => loginEvents.add(event));
    let loginStage = "abrir_formulario";
    let loginAttempts = 1;
    try {
      await loginPanelReadonly(page, stage => {
        if (stage.startsWith("reintento_formulario_")) loginAttempts++;
        else loginStage = stage;
      });
    } catch (error) {
      const code = error.message?.match(/^Formulario HTTP (\d{3})$/)?.[1];
      const observed = [...loginEvents].find(event => /^http_[45]\d\d$/.test(event));
      const reason = "login_" + loginStage + "_" + (code ? "http_" + code : observed ||
        (error.name === "TimeoutError" ? "tiempo_agotado" : "no_confirmado"));
      for (const date of dates) items.push({ date, status: "sin_verificar", reason, attempts: loginAttempts });
      return saveAssignments(output, items);
    }
    phase = "read";
    await readAssignments(page, output, dates, inventory);
  } finally {
    await browser.close();
  }
}

export async function readWithRetry(date, read) {
  let bestEvidence;
  for (let attempts = 1; attempts <= 2; attempts++) {
    try {
      return { date, attempts, ...await read() };
    } catch (error) {
      const timeout = error.name === "TimeoutError";
      if (error.evidence && (!bestEvidence || error.evidence.gospel.length >= bestEvidence.gospel.length)) {
        bestEvidence = error.evidence;
      }
      if (attempts === 1 && (timeout || /^http_(408|429|50[0234])$/.test(error.message))) continue;
      const reason = timeout ? (error.stage ? error.stage + "_tiempo_agotado" : "tiempo_agotado")
        : /^[a-z_0-9]+$/.test(error.message) ? error.message : "error_de_lectura";
      return { date, status: "sin_verificar", attempts, reason, ...bestEvidence,
        ...(error.signals?.length ? { signals: error.signals } : {}) };
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [output, ...dates] = process.argv.slice(2);
  await main(output, dates);
}
