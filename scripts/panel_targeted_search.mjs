#!/usr/bin/env node

import { chromium } from "playwright";
import { appendFile, readFile, rename, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { installReadonlyGuard, loginPanelReadonly } from "./panel_manifest_probe.mjs";
import { readListPage } from "./panel_index_playwright.mjs";

const origin = "https://admin.diocesisdeneiva.org";
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

export function searchTerms(kind, value) {
  if (kind === "evangelios") {
    const passage = value.match(/\d+\s*,\s*[0-9a-z.;,\s–—-]+$/i)?.[0]?.trim();
    if (!passage) return [];
    const standard = passage.replace(/[–—]/g, "-").replace(/\s*,\s*/g, ", ");
    return [...new Set([standard, standard.replace(/\s/g, ""), standard.split(", ").at(-1)])];
  }
  const words = value.match(/[\p{L}]+/gu)?.filter(word =>
    word.length > 4 && !/^(santa|santo|beato|beata|fiesta|señora|virgen)$/i.test(word),
  ).slice(-2).reverse() || [];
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

function guadalupeSignals(rows) {
  const fold = value => String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/^fiesta de (?:la )?/, "");
  return {
    rows: rows.length,
    with_name: rows.filter(row => Boolean(row.name)).length,
    guadalupe_token: rows.filter(row => /\bguadalupe\b/.test(fold(row.name))).length,
    exact: rows.filter(row => fold(row.name) === "nuestra senora de guadalupe").length,
  };
}

async function search(page, kind, input, button, query) {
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
      if (url.origin !== origin || url.pathname !== "/espiritualidad/" + kind) return [];
      const elapsed = Date.now() - started;
      if (!busy && (page.url() !== before || signature !== initial || elapsed >= 3000)
        && elapsed >= (view.rows.length ? 1000 : 3000) && Date.now() - lastChange >= 500) return view.rows;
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
  for (const query of orderedQueries(kind, items)) {
    try {
      const rows = await search(page, kind, input, button, query);
      if (!rows) {
        diagnostic.queries_failed++;
        continue;
      }
      diagnostic.queries_completed++;
      if (rows.length) diagnostic.queries_with_cards++;
      if (kind === "santos" && query === "Guadalupe") diagnostic.filtered = guadalupeSignals(rows);
      retainObservations(results, rows, identity);
    } catch {
      diagnostic.queries_failed++;
      continue;
    }
    await onProgress([...results.values()]);
  }
  if (kind === "santos") diagnostic.retained = guadalupeSignals([...results.values()]);
  diagnostic.outcome = diagnostic.queries_failed ? "partial" : "observed";
  return [...results.values()];
}

async function main() {
  const [input, output] = process.argv.slice(2);
  if (!process.env.DIOCESIS_USERNAME || !process.env.DIOCESIS_PASSWORD) {
    throw new Error("Faltan variables de entorno: DIOCESIS_USERNAME, DIOCESIS_PASSWORD.");
  }
  if (!input || !output) throw new Error("La búsqueda necesita un informe de entrada y una salida privada.");
  const report = JSON.parse(await readFile(input, "utf8"));
  const result = { evangelios: [], santos: [] };
  const diagnostics = {};
  const save = async () => {
    await writeFile(output + ".tmp", JSON.stringify(result), { mode: 0o600 });
    await rename(output + ".tmp", output);
  };
  const browser = await chromium.launch();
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
    for (const kind of Object.keys(result)) {
      const diagnostic = { outcome: "skipped", queries_completed: 0, queries_failed: 0, queries_with_cards: 0 };
      diagnostics[kind] = diagnostic;
      try {
        const items = report.items.filter(item => item.kind === kind && item.identity &&
          item.status === "sin_verificar");
        if (items.length) result[kind] = await collect(page, kind, items, async (rows) => {
          result[kind] = rows;
          await save();
        }, diagnostic);
      } catch {
        diagnostic.outcome = "read_failed";
      }
      await save();
    }
    if (process.env.GITHUB_STEP_SUMMARY || process.env.ALARMA_SEARCH_DIAGNOSTICS) {
      const lines = Object.entries(diagnostics).map(([kind, d]) =>
        `- ${kind}: ${d.outcome}; consultas terminadas ${d.queries_completed}, con fichas ${d.queries_with_cards}, con error ${d.queries_failed}.`);
      lines.push("GUADALUPE_TRACE " + JSON.stringify({
        filtered: diagnostics.santos?.filtered ?? null, retained: diagnostics.santos?.retained ?? null,
        persisted: guadalupeSignals(JSON.parse(await readFile(output, "utf8")).santos),
      }));
      const summary = "\n### Consultas al catálogo\n\n" + lines.join("\n") + "\n";
      if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
      if (process.env.ALARMA_SEARCH_DIAGNOSTICS) await writeFile(process.env.ALARMA_SEARCH_DIAGNOSTICS, summary, { mode: 0o600 });
    }
  } catch (error) {
    throw new Error(`Panel: ${stage} (${error?.name === "TimeoutError" ? "tiempo_agotado" : "error_de_lectura"}).`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
