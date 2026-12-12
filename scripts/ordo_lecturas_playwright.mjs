#!/usr/bin/env node

import { chromium } from "playwright";
import { rename, writeFile } from "node:fs/promises";

const INICIO_URL = "https://web-ordo-colombiano.cec.org.co/inicio";
const TIMEZONE = "America/Bogota";
const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const SECTION_HEADINGS = [
  "Primera lectura",
  "Salmo",
  "Segunda lectura",
  "Aclamación",
  "Evangelio",
];
const FORWARD_WINDOW = 7;
const UPCOMING_DAYS = 5;

function parseArgs(argv) {
  const out = {
    startDate: todayIso(),
    daysAhead: 3,
    headed: false,
    out: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--start-date") out.startDate = argv[++i];
    else if (arg === "--days-ahead") out.daysAhead = Number.parseInt(argv[++i], 10);
    else if (arg === "--out") out.out = argv[++i];
    else if (arg === "--headed") out.headed = true;
    else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Argumento no reconocido: ${arg}`);
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.startDate) || dateToIso(parseIso(out.startDate)) !== out.startDate) {
    throw new Error("--start-date debe tener formato YYYY-MM-DD.");
  }
  if (!Number.isInteger(out.daysAhead) || out.daysAhead < 0) {
    throw new Error("--days-ahead debe ser un entero >= 0.");
  }
  return out;
}

function printHelp() {
  console.log(`Uso:
  npm run ordo:lecturas:playwright -- --start-date 2026-06-15 --days-ahead 3 --out /tmp/ordo.json

Opciones:
  --start-date YYYY-MM-DD   Fecha inicial. Default: hoy.
  --days-ahead N            Ventana futura, incluye start-date. Default: 3.
  --out FILE                Ruta JSON de salida. Default: stdout.
  --headed                  Muestra el navegador.
`);
}

function todayIso() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function parseIso(iso) {
  const [y, m, d] = iso.split("-").map((part) => Number.parseInt(part, 10));
  return new Date(y, m - 1, d);
}

function dateToIso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function dayDiff(a, b) {
  const ms = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
    - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round(ms / 86_400_000);
}

function dayCardLabel(date) {
  return new RegExp(`^0?${date.getDate()}\\s+(?:de\\s+)?${MONTHS_ES[date.getMonth()]}\\b`, "i");
}

async function waitForInicio(page) {
  const inicio = page.locator("app-inicio.ion-page:not(.ion-page-hidden)");
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const response = await page.goto(INICIO_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });
    if (!response?.ok()) throw new Error(`El Ordo respondió con HTTP ${response?.status() ?? "desconocido"}.`);
    try {
      await inicio.getByText("Hoy", { exact: true }).waitFor({ timeout: 25_000 });
      return;
    } catch (error) {
      if (error?.name !== "TimeoutError") throw error;
      if (attempt === 2) {
        const count = await page.locator("app-inicio").count();
        throw new Error(`El Ordo no presentó el selector diario tras dos cargas (vistas de inicio: ${count}).`);
      }
    }
  }
}

function activeSlide(inicio) {
  return inicio.locator("ion-header .swiper-slide-active").filter({ has: inicio.page().locator("ion-card:not([drag-scroll-item])") });
}

async function waitForSelectedDate(inicio, date) {
  await activeSlide(inicio).getByRole("heading", { name: dayCardLabel(date) }).waitFor();
}

async function navigateByArrows(inicio, today, deltaDays) {
  const direction = Math.sign(deltaDays);
  const button = inicio.locator("ion-button").filter({ hasText: direction > 0 ? /siguiente/i : /anterior/i });
  await waitForSelectedDate(inicio, today);
  for (let i = 1; i <= Math.abs(deltaDays); i += 1) {
    await button.click();
    await waitForSelectedDate(inicio, addDays(today, i * direction));
  }
}

async function openDayDetail(page, date, today, delta) {
  const inicio = page.locator("app-inicio.ion-page:not(.ion-page-hidden)");
  const useUpcoming = delta > 3;
  const selectorDelta = useUpcoming ? Math.max(0, delta - UPCOMING_DAYS) : delta;
  await navigateByArrows(inicio, today, selectorDelta);
  let card;
  if (useUpcoming) {
    const upcoming = inicio.locator("ion-grid").filter({
      has: page.getByRole("heading", { name: "Próximas celebraciones", exact: true }),
    });
    const weekday = new Intl.DateTimeFormat("es-CO", { weekday: "long" }).format(date);
    const cards = upcoming.locator("ion-row").last().locator(":scope > ion-col");
    card = cards.nth(delta - selectorDelta - 1).filter({ hasText: new RegExp(`^\\s*${weekday}\\b`, "i") });
  } else {
    card = activeSlide(inicio).locator("ion-card:not([drag-scroll-item])").filter({
      has: page.getByRole("heading", { name: dayCardLabel(date) }),
    });
  }
  await card.waitFor({ timeout: 30_000 });
  await card.scrollIntoViewIfNeeded();
  try {
    await card.click({ timeout: 10_000 });
  } catch (error) {
    if (!String(error).includes("intercepts pointer events")) throw error;
    await card.evaluate((element) => element.click());
  }
  const detail = page.locator("app-detalle-dia-liturgico.ion-page:not(.ion-page-hidden)");
  await detail.getByRole("heading", { name: dayCardLabel(date) }).waitFor();
}

async function openLecturas(page) {
  const detail = page.locator("app-detalle-dia-liturgico.ion-page:not(.ion-page-hidden)");
  await detail.getByText("Lecturas del día", { exact: true }).click();
  await page.locator("app-lectura-dia.ion-page:not(.ion-page-hidden)").waitFor({ timeout: 30_000 });
}

async function extractLecturas(page) {
  const active = page.locator("app-lectura-dia.ion-page:not(.ion-page-hidden)");
  await active.getByText("Evangelio", { exact: true }).waitFor({ timeout: 30_000 });
  const text = await active.innerText();
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const header = lines[0] || "";
  const sections = {};
  const headingSet = new Set(SECTION_HEADINGS);

  for (let i = 0; i < lines.length; i += 1) {
    const heading = lines[i];
    if (!headingSet.has(heading)) continue;

    let end = lines.length;
    for (let j = i + 1; j < lines.length; j += 1) {
      if (headingSet.has(lines[j])) {
        end = j;
        break;
      }
    }
    const body = lines.slice(i + 1, end).join("\n").trim();
    if (body) sections[heading] = body;
  }

  return { header, sections };
}

async function fetchReadingDays({ startDate, daysAhead, headed }, onProgress = async () => {}) {
  const maxPast = 3;
  const maxFuture = Number(process.env.ORDO_MAX_DELTA_DAYS || FORWARD_WINDOW);
  const start = parseIso(startDate);
  const today = parseIso(todayIso());
  const startDelta = dayDiff(start, today);
  const endDelta = startDelta + daysAhead;

  if (!Number.isInteger(maxFuture) || maxFuture < 0 || startDelta < -maxPast || endDelta > Math.min(maxFuture, FORWARD_WINDOW)) {
    throw new Error(
      `Rango de extracción del Ordo: hoy - ${maxPast} a hoy + ${FORWARD_WINDOW}. `
      + `startDelta=${startDelta}, endDelta=${endDelta}.`
    );
  }

  const browser = await chromium.launch({ headless: !headed,
    channel: process.env.ALARMA_CHROME_CHANNEL === "chrome" ? "chrome" : undefined });
  const context = await browser.newContext({
    locale: "es-CO",
    timezoneId: TIMEZONE,
    viewport: { width: 1400, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);

  try {
    const items = [];
    for (let i = 0; i <= daysAhead; i += 1) {
      const current = addDays(start, i);
      const currentIso = dateToIso(current);
      await waitForInicio(page);
      await openDayDetail(page, current, today, dayDiff(current, today));
      await openLecturas(page);
      const { header, sections } = await extractLecturas(page);
      if (!dayCardLabel(current).test(header) || !sections.Evangelio) {
        throw new Error(`El Ordo no confirmó el encabezado o el Evangelio de ${currentIso}.`);
      }
      items.push({ date: currentIso, header, sections });
      await onProgress(items);
    }
    return items;
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const encode = (items) => `${JSON.stringify({
    source: "ordo-ui-playwright",
    start_date: args.startDate,
    days_ahead: args.daysAhead,
    items,
  }, null, 2)}\n`;
  const save = async (items) => {
    await writeFile(`${args.out}.tmp`, encode(items), "utf8");
    await rename(`${args.out}.tmp`, args.out);
  };
  const items = await fetchReadingDays(args, args.out ? save : undefined);
  if (!args.out) process.stdout.write(encode(items));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
