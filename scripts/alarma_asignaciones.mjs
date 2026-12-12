import { chromium } from "playwright";
import { rename, writeFile } from "node:fs/promises";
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
  await page.waitForLoadState("networkidle", bound);
}

async function link(scope, name, matches) {
  const links = visible(scope.getByRole("link", { name, exact: true }));
  if (await links.count() !== 1) return null;
  const url = new URL(await links.getAttribute("href", bound) || "/", origin);
  return url.origin === origin && !url.hash && !url.username && !url.password && matches(url) ? url : null;
}

async function calendarButton(control) {
  if (await control.count() !== 1 || !await control.isEnabled() || !await control.evaluate(el => !el.form)) {
    throw new Error("calendario_control_no_confirmado");
  }
  await control.click(bound);
}

async function assigned(page, type, labels, empty) {
  const main = page.locator("main");
  await visible(main.getByRole("heading", { name: /^evangelios y santo$/i })).waitFor(bound);
  await visible(main.getByRole("heading", { name: labels[1], exact: true })).waitFor(bound);
  const heading = visible(main.getByRole("heading", { name: labels[0], exact: true }));
  await heading.waitFor(bound);
  const section = heading.locator("..");
  const rows = await section.evaluate((node, kind) => {
    const output = new Set();
    for (const element of node.querySelectorAll("button, a, h3, h4, p")) {
      const value = element.innerText?.trim();
      if (!value || !element.getClientRects().length || element.closest("form")) continue;
      if (kind === "gospel" && /^(?:(?:San\s+)?(?:Mateo|Marcos|Lucas|Juan)|Mt|Mc|Lc|Jn)\s*,?\s*\d+\s*,/i.test(value)) output.add(value);
      if (kind === "saint" && element.matches("h3, h4, p") && element.closest("a, article, li")) output.add(value);
    }
    return [...output];
  }, type);
  const explicitlyEmpty = await visible(section.getByText(empty, { exact: true })).count() === 1;
  if (explicitlyEmpty && !rows.length) return [];
  if (rows.length && !explicitlyEmpty) return rows;
  throw new Error(type === "gospel" ? "evangelio_asignado_no_acreditado" : "santo_asignado_no_acreditado");
}

export async function readDay(page, date) {
  await navigate(page, origin + base);
  const stamp = new Date(date + "T12:00:00Z");
  const monthName = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" }).format(stamp);
  const year = stamp.getUTCFullYear();
  const day = String(stamp.getUTCDate());
  const dateName = new RegExp("^" + day + " de " + monthName + " de " + year + "$", "i");
  const monthNameExact = new RegExp("^" + monthName + " " + year + "$", "i");
  const calendar = visible(page.locator("main section").filter({ has: page.getByRole("button", { name: monthNameExact }) }));
  if (await calendar.count() !== 1) {
    const next = visible(page.locator("main").getByRole("button", { name: /^(siguiente mes|mes siguiente)$/i }));
    if (await next.count() === 1) await calendarButton(next);
  }
  if (await calendar.count() !== 1) throw new Error("calendario_mes_no_acreditado");
  await calendarButton(visible(calendar.getByRole("button", { name: day, exact: true })));
  const dateLabel = visible(calendar.getByText(dateName, { exact: true }));
  await dateLabel.waitFor(bound);
  const create = await link(calendar, "Agregar d\u00eda", url => url.pathname === base + "/agregar"
    && url.searchParams.get("date") === date && [...url.searchParams].length === 1);
  const edit = await link(calendar, "Editar d\u00eda", url => editPath.test(url.pathname) && !url.search);
  const editCount = await visible(calendar.getByRole("link", { name: "Editar d\u00eda", exact: true })).count();
  const createCount = await visible(calendar.getByRole("link", { name: "Agregar d\u00eda", exact: true })).count();
  if (editCount > 1 || createCount > 1 || (create && edit)) return { status: "ambiguo" };
  if (create && !editCount && !await visible(calendar.getByRole("link", { name: "Evangelio y santo", exact: true })).count()) {
    return { status: "faltante", gospel: [], saint: [] };
  }
  if (!edit || createCount) throw new Error("registro_del_dia_no_acreditado");
  const relations = base + "/" + editPath.exec(edit.pathname)[1] + "/evangelios-y-santo";
  const gospelUrl = await link(calendar, "Evangelio y santo", url => url.pathname === relations + "/evangelium" && !url.search);
  if (!gospelUrl) throw new Error("vista_de_asignaciones_no_acreditada");
  await navigate(page, gospelUrl.href);
  const saintUrl = await link(page.locator("main"), "Santo", url => url.pathname === relations + "/sanctus" && !url.search);
  if (!saintUrl) throw new Error("vista_de_santo_no_acreditada");
  const gospel = await assigned(page, "gospel", ["Evangelios actuales", "Evangelios disponibles"],
    /^(?:no hay evangelios (?:actuales|asignados)|sin evangelios asignados)\.?$/i);
  try {
    await navigate(page, saintUrl.href);
    const saint = await assigned(page, "saint", ["Santo asignado", "Santos disponibles"],
      /^(?:no hay (?:un )?santo asignado|sin santo asignado)\.?$/i);
    return { status: "presente", gospel, saint };
  } catch (error) {
    error.evidence = { day_observed: true, gospel, saint: [] };
    throw error;
  }
}

async function main(output, dates) {
  const items = [];
  const save = async () => {
    await writeFile(output + ".tmp", JSON.stringify({ items }), { mode: 0o600 });
    await rename(output + ".tmp", output);
  };
  if (!process.env.DIOCESIS_USERNAME || !process.env.DIOCESIS_PASSWORD) {
    for (const date of dates) items.push({ date, status: "sin_verificar", reason: "secrets_no_disponibles", attempts: 0 });
    return save();
  }
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ locale: "es-CO", timezoneId: "America/Bogota", serviceWorkers: "block" });
    let phase = "login";
    await installReadonlyGuard(context, () => phase);
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    try {
      await loginPanelReadonly(page);
    } catch {
      for (const date of dates) items.push({ date, status: "sin_verificar", reason: "inicio_sesion_no_confirmado", attempts: 1 });
      return save();
    }
    phase = "read";
    for (const date of dates) {
      for (let attempts = 1; attempts <= 2; attempts++) {
        try {
          items.push({ date, attempts, ...await readDay(page, date) });
          break;
        } catch (error) {
          const timeout = error.name === "TimeoutError";
          if (attempts === 1 && (timeout || /^http_(408|429|50[0234])$/.test(error.message))) continue;
          const reason = timeout ? "tiempo_agotado" : /^[a-z_0-9]+$/.test(error.message) ? error.message : "error_de_lectura";
          items.push({ date, status: "sin_verificar", attempts, reason, ...error.evidence });
        }
      }
      await save();
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [output, ...dates] = process.argv.slice(2);
  await main(output, dates);
}
