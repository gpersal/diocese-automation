#!/usr/bin/env node

import { chromium } from "playwright";
import { appendFile, readFile, rename, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { installReadonlyGuard, loginPanelReadonly } from "./panel_manifest_probe.mjs";
import { readListPage } from "./panel_index_playwright.mjs";

const origin = "https://admin.diocesisdeneiva.org";
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

export function searchTerms(kind, value) {
  if (kind === "santos" && value === "Navidad del Señor") return ["Navidad", "Natividad"];
  if (kind === "evangelios") {
    const passage = value.match(/\d+\s*,\s*[0-9a-z.;,\s–—-]+$/i)?.[0]?.trim();
    if (!passage) return [];
    const standard = passage.replace(/[–—]/g, "-").replace(/\s*,\s*/g, ", ");
    return [...new Set([standard, standard.replace(/\s/g, ""), standard.split(", ").at(-1)])];
  }
  // Search by the name first. Full identity and ambiguity are checked against the inventory.
  const name = value.split(",", 1)[0];
  const words = name.match(/[\p{L}]+/gu)?.filter(word =>
    word.length > 3 && !/^(santa|santo|beato|beata|fiesta|señora|virgen|nuestra|papa|viuda|mártir|obispo|presbítero|abad|religiosa|religioso|fundadora)$/i.test(word),
  ).slice(-2).reverse().map(word => word[0].toUpperCase() + word.slice(1).toLowerCase()) || [];
  return [...new Set(words.flatMap(word => [word, word.normalize("NFD").replace(/\p{Diacritic}/gu, "")]))];
}

export function orderedQueries(kind, items) {
  const variants = items.map(item => searchTerms(kind, item.identity));
  return [...new Set(Array.from({ length: Math.max(0, ...variants.map(terms => terms.length)) },
    (_, index) => variants.map(terms => terms[index]).filter(Boolean)).flat())];
}

export function retainObservations(results, rows, identity) {
  for (const row of rows) {
    if (row[identity]) results.set(JSON.stringify([row.admin_id, row[identity]]), row);
  }
}

export function confirmedFilter(evidence) {
  if (evidence.failed || !evidence.sameView || !evidence.sameInput || !evidence.control) return false;
  if (evidence.count) return Boolean(evidence.matched && (evidence.changed || evidence.response));
  // This establishes that the request completed, not absence outside this filter.
  return Boolean(evidence.response || (evidence.explicitEmpty && evidence.changed));
}

export async function search(page, kind, input, button, query, evidence = {}) {
  const before = page.url();
  const initial = JSON.stringify((await readListPage(page, kind)).rows);
  await input.fill(query, { timeout: 5000 });
  await button.click({ timeout: 5000 });
  const started = Date.now();
  const deadline = started + 6500;
  let last = null;
  let lastChange = Date.now();
  while (Date.now() < deadline) {
    const view = await readListPage(page, kind).catch(() => null);
    if (view) {
      const busy = await page.locator('main [aria-busy="true"],main [role="progressbar"]').filter({ visible: true }).count();
      const signature = JSON.stringify(view.rows);
      const state = JSON.stringify([signature, busy]);
      if (last !== state) {
        lastChange = Date.now();
        last = state;
      }
      const url = new URL(page.url());
      if (url.origin !== origin || url.pathname !== "/espiritualidad/" + kind) return null;
      const elapsed = Date.now() - started;
      if (!busy && !view.busy && (page.url() !== before || signature !== initial || elapsed >= 3000)
        && elapsed >= (view.rows.length ? 1000 : 3000) && Date.now() - lastChange >= 500) {
        evidence.changed = signature !== initial;
        evidence.sameView = true;
        evidence.sameInput = (await input.inputValue({ timeout: 1500 })).trim() === query;
        evidence.count = view.rows.length;
        return view.rows;
      }
    }
    await sleep(150);
  }
  return null;
}

async function collect(page, kind, items, onProgress, diagnostic) {
  const results = new Map();
  const url = origin + "/espiritualidad/" + kind;
  const response = await page.goto(url, { waitUntil: "load", timeout: 25_000 });
  if (!response?.ok() || page.url() !== url) {
    diagnostic.outcome = "catalogue_not_reached";
    return [];
  }
  const input = page.locator('input[placeholder*="buscar" i],input[type="search"],input[aria-label*="buscar" i]').filter({ visible: true });
  const button = page.getByRole("button", { name: /^(buscar|search)$/i }).filter({ visible: true });
  await input.waitFor({ state: "visible", timeout: 5000 });
  if (await input.count() !== 1 || await button.count() !== 1) {
    diagnostic.outcome = "search_controls_not_unique";
    return [];
  }
  const identity = kind === "evangelios" ? "reference" : "name";
  const established = new Set();
  const queries = orderedQueries(kind, items);
  const first = await readListPage(page, kind);
  const control = first.rows.find(row => row[identity] && searchTerms(kind, row[identity]).length);
  const check = control && searchTerms(kind, control[identity])[0];
  const fold = value => value.normalize("NFD").replace(/\p{Diacritic}|\s/gu, "").toLowerCase();
  for (const query of new Set(check ? [check, ...queries] : queries)) {
    const evidence = { control: diagnostic.control };
    const observe = response => {
      const target = new URL(response.url());
      if (target.origin !== origin || response.request().method() !== "GET"
        || !["document", "xhr", "fetch"].includes(response.request().resourceType())) return;
      if (response.status() >= 400) evidence.failed = true;
      if (response.ok() && [...target.searchParams.values()].includes(query)) evidence.response = true;
    };
    page.on("response", observe);
    try {
      const rows = await search(page, kind, input, button, query, evidence);
      if (!rows) {
        diagnostic.queries_failed++;
        continue;
      }
      diagnostic.queries_completed++;
      if (rows.length) diagnostic.queries_with_cards++;
      evidence.matched = rows.length && rows.every(row => fold(row[identity] || "").includes(fold(query)));
      evidence.explicitEmpty = !rows.length && await page.locator("main").getByText(
        /^(?:no se encontraron (?:registros|resultados|santos|evangelios)|sin resultados|no hay resultados)\.?$/i,
      ).filter({ visible: true }).count() === 1;
      if (evidence.response) diagnostic.responses++;
      if (evidence.explicitEmpty) diagnostic.explicit_empty++;
      if (query === check && rows.some(row => row.admin_id === control.admin_id)
        && confirmedFilter({ ...evidence, control: true })) {
        diagnostic.control = evidence.control = true;
      }
      if (confirmedFilter(evidence)) established.add(query);
      diagnostic.confirmed = established.size;
      retainObservations(results, rows, identity);
    } catch {
      diagnostic.queries_failed++;
      continue;
    } finally {
      page.off("response", observe);
    }
    await onProgress([...results.values()], items.filter(item => {
      const queries = searchTerms(kind, item.identity);
      return queries.length && queries.every(term => established.has(term));
    }).map(item => item.key));
  }
  diagnostic.outcome = diagnostic.queries_failed ? "partial" : "observed";
  return [...results.values()];
}

export async function searchPanel(page, input, output) {
  const report = JSON.parse(await readFile(input, "utf8"));
  const result = { evangelios: [], santos: [], completed_identities: {} };
  const diagnostics = {};
  const save = async () => {
    await writeFile(output + ".tmp", JSON.stringify(result), { mode: 0o600 });
    await rename(output + ".tmp", output);
  };
  for (const kind of ["evangelios", "santos"]) {
    const diagnostic = { outcome: "skipped", queries_completed: 0, queries_failed: 0, queries_with_cards: 0,
      control: false, responses: 0, explicit_empty: 0, confirmed: 0 };
    diagnostics[kind] = diagnostic;
    try {
      const items = report.items.filter(item => item.kind === kind && item.identity &&
        (item.status === "sin_verificar" || item.status === "faltante"));
      if (items.length) result[kind] = await collect(page, kind, items, async (rows, completed) => {
        result[kind] = rows;
        result.completed_identities[kind] = completed;
        await save();
      }, diagnostic);
    } catch {
      diagnostic.outcome = "read_failed";
    }
    result.diagnostics = diagnostics;
    await save();
  }
  if (process.env.GITHUB_STEP_SUMMARY || process.env.ALARMA_SEARCH_DIAGNOSTICS) {
    const lines = Object.entries(diagnostics).map(([kind, d]) => {
      const ids = new Set(result[kind].map(row => String(row.admin_id)));
      const uuids = [...ids].filter(id => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)).length;
      return `- ${kind}: ${d.outcome}; consultas terminadas ${d.queries_completed}, con fichas ${d.queries_with_cards}, con error ${d.queries_failed}; IDs UUID observados: ${uuids}.`;
    });
    const summary = "\n### Consultas al catálogo\n\n" + lines.join("\n") + "\n";
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
    if (process.env.ALARMA_SEARCH_DIAGNOSTICS) await writeFile(process.env.ALARMA_SEARCH_DIAGNOSTICS, summary, { mode: 0o600 });
  }
}

async function main() {
  const [input, output] = process.argv.slice(2);
  if (!process.env.DIOCESIS_USERNAME || !process.env.DIOCESIS_PASSWORD) {
    throw new Error("Faltan variables de entorno: DIOCESIS_USERNAME, DIOCESIS_PASSWORD.");
  }
  if (!input || !output) throw new Error("La búsqueda necesita un informe de entrada y una salida privada.");
  const browser = await chromium.launch({
    channel: process.env.ALARMA_CHROME_CHANNEL === "chrome" ? "chrome" : undefined,
  });
  let stage = "login";
  try {
    const context = await browser.newContext({
      locale: "es-CO", timezoneId: "America/Bogota", serviceWorkers: "block",
      viewport: { width: 1400, height: 900 },
    });
    await installReadonlyGuard(context, () => stage);
    const page = await context.newPage();
    await loginPanelReadonly(page);
    stage = "read";
    await searchPanel(page, input, output);
  } catch (error) {
    throw new Error(`Panel: ${stage} (${error?.name === "TimeoutError" ? "tiempo_agotado" : "error_de_lectura"}).`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
