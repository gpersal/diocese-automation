#!/usr/bin/env node

import { chromium } from "playwright";
import { readFile, rename, writeFile } from "node:fs/promises";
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
      const signature = JSON.stringify(view.rows);
      if (last !== signature) {
        lastChange = Date.now();
        last = signature;
      }
      const url = new URL(page.url());
      if (url.origin !== origin || url.pathname !== "/espiritualidad/" + kind) return [];
      if ((page.url() !== before || signature !== initial || Date.now() - started >= 3000)
        && Date.now() - lastChange >= 500) return view.rows;
    }
    await sleep(150);
  }
  return [];
}

async function collect(page, kind, items, onProgress) {
  const results = new Map();
  const url = origin + "/espiritualidad/" + kind;
  const response = await page.goto(url, { waitUntil: "load", timeout: 25_000 });
  if (!response?.ok() || page.url() !== url) return [];
  const input = page.locator('input[placeholder*="buscar" i],input[type="search"],input[aria-label*="buscar" i]').filter({ visible: true });
  const button = page.getByRole("button", { name: /^(buscar|search)$/i }).filter({ visible: true });
  if (await input.count() !== 1 || await button.count() !== 1) return [];
  const queries = new Set(items.flatMap(item => searchTerms(kind, item.identity)));
  for (const query of queries) {
    try {
      for (const row of await search(page, kind, input, button, query)) results.set(row.admin_id, row);
    } catch {
      console.error(`Panel: búsqueda de ${kind} incompleta.`);
      break;
    }
    await onProgress([...results.values()]);
  }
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
      try {
        const items = report.items.filter(item => item.kind === kind && item.identity &&
          item.status === "sin_verificar");
        if (items.length) result[kind] = await collect(page, kind, items, async (rows) => {
          result[kind] = rows;
          await save();
        });
      } catch {
        console.error(`Panel: búsqueda de ${kind} incompleta.`);
      }
      await save();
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
