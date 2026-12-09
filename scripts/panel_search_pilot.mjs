#!/usr/bin/env node

import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import { installReadonlyGuard, loginPanelReadonly } from "./panel_manifest_probe.mjs";
import { readListPage } from "./panel_index_playwright.mjs";

const origin = "https://admin.diocesisdeneiva.org";
const normalize = value => String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const citation = value => normalize(value).replace(/^(san )?mateo\b/, "mt")
  .replace(/^(san )?lucas\b/, "lc").replace(/^(san )?marcos\b/, "mc").replace(/^(san )?juan\b/, "jn");
const saint = value => normalize(String(value || "").replace(/,\s*(?:papa|virgen)\s*$/i, ""))
  .replace(/^fiesta de (?:la )?/, "");
const terms = {
  evangelios: [
    ["Mt 11, 11-15", ["11, 11-15", "11,11-15", "11-15"]],
    ["Mt 11, 16-19", ["11, 16-19", "11,16-19", "16-19"]],
    ["Lc 1, 39-47", ["1, 39-47", "1,39-47", "39-47"]],
  ],
  santos: [
    ["Fiesta de la Traslación de la Santa Casa de Loreto", ["Loreto"]],
    ["Beato Marco Antonio Durando", ["Durando"]],
    ["San Dámaso I", ["Dámaso", "Damaso"]],
    ["Santa Maravillas de Jesús", ["Maravillas"]],
    ["Fiesta de Nuestra Señora de Guadalupe", ["Guadalupe"]],
  ],
};

function signature(view) {
  return view.rows.map(row => row.admin_id).sort().join(",");
}

async function settle(page, kind, initial) {
  const start = Date.now();
  let last = "";
  let since = start;
  while (Date.now() - start < 6500) {
    const view = await readListPage(page, kind);
    const signals = await page.evaluate(() => {
      const root = document.querySelector("main") || document.body;
      return {
        empty: /no se encontr(?:aron|ó|o)|(?:no hay|sin)\s+(?:ning[uú]n\s+)?(?:resultados|registros|evangelios|santos)|ning[uú]n resultado|no encontramos|no existen/i.test(root.innerText),
        busy: Boolean(root.querySelector('[aria-busy="true"],[role="progressbar"]')),
        pages: root.querySelectorAll('a[href*="page="],button[aria-current="page"]').length,
      };
    });
    const key = JSON.stringify([signature(view), signals]);
    if (key !== last) {
      last = key;
      since = Date.now();
    }
    if (!signals.busy && Date.now() - since >= 500 &&
      (signature(view) !== initial || Date.now() - start >= 3000)) {
      return { ...view, ...signals };
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  return null;
}

async function probe(page, kind) {
  const url = origin + "/espiritualidad/" + kind;
  const response = await page.goto(url, { waitUntil: "load", timeout: 35_000 });
  if (!response?.ok() || new URL(page.url()).origin + new URL(page.url()).pathname !== url) {
    return { result: "catalogue_not_reached" };
  }
  const input = page.locator('input[placeholder*="buscar" i],input[type="search"],input[aria-label*="buscar" i]').filter({ visible: true });
  if (await input.count() !== 1) return { result: "search_control_not_unique" };
  const button = page.getByRole("button", { name: /^(buscar|search)$/i }).filter({ visible: true });
  const shape = await input.evaluate((el, { kind }) => {
    const root = document.querySelector("main") || document.body;
    const passage = /(?:\b(?:mt|mc|lc|jn|mateo|marcos|lucas|juan)\s*)?\d{1,2}\s*[,.:]\s*\d{1,3}\s*[-–]\s*\d{1,3}/i;
    const links = [...root.querySelectorAll(`a[href*="/espiritualidad/${kind}/"]`)]
      .filter(a => /\/\d+(?:\/|\?|$)/.test(a.href)).slice(0, 30);
    const levels = [0, 0, 0, 0, 0, 0];
    for (const link of links) {
      let node = link;
      for (let i = 0; node && i < levels.length; i++, node = node.parentElement) {
        if (passage.test(node.innerText)) levels[i]++;
      }
    }
    return {
      tag: el.tagName, type_search: el.type === "search", has_form: Boolean(el.form),
      nearby_buttons: [...(el.parentElement?.parentElement?.querySelectorAll("button") || [])].map(b => ({
        named: Boolean(b.getAttribute("aria-label") || b.innerText),
        submit: b.type === "submit",
        search_icon: Boolean(b.querySelector('[class*="search" i]')),
      })),
      passages_in_view: passage.test(root.innerText), passage_link_levels: levels,
    };
  }, { kind });
  shape.named_search_buttons = await button.count();
  const identity = kind === "evangelios" ? "reference" : "name";
  const baseline = await readListPage(page, kind);
  const known = baseline.rows.find(row => row[identity]) || baseline.rows.find(row => row.title);
  if (!known) return { result: "positive_control_unavailable", shape };

  async function search(query) {
    const initial = signature(await readListPage(page, kind));
    await input.fill(query);
    if (await button.count() === 1) await button.click({ timeout: 3000 });
    else await input.press("Enter", { timeout: 3000 });
    return settle(page, kind, initial);
  }
  const positiveTerm = kind === "evangelios"
    ? known[identity]?.match(/\d[\d\s,.:–-]+/)?.[0]?.trim() || known.title
    : known[identity].split(/\s+/).filter(part => part.length > 4).at(-1) || known[identity];
  const positive = await search(positiveTerm || known.title);
  const negative = await search("zzzdioshoysincoincidenciazzzz");
  const checks = {
    positive_matches: Boolean(positive?.rows.some(row => row.admin_id === known.admin_id)),
    positive_filters: Boolean(positive && signature(positive) !== signature(baseline)),
    negative_empty: Boolean(negative?.empty && !negative.rows.length),
    baseline_with_identity: baseline.rows.filter(row => row[identity]).length,
    baseline_count: baseline.rows.length,
    positive_count: positive?.rows.length ?? null,
    negative_count: negative?.rows.length ?? null,
  };
  const canonical = kind === "evangelios" ? citation : saint;
  const candidates = [];
  for (const [name, queries] of terms[kind]) {
    const evidence = [];
    const matches = new Set();
    for (const query of queries) {
      const view = await search(query);
      if (!view) { evidence.push({ timed_out: true }); continue; }
      let exact = 0;
      for (const row of view.rows) {
        if (canonical(row[identity]) === canonical(name)) { exact++; matches.add(row.admin_id); }
      }
      const related = view.rows.filter(row => {
        const key = canonical(row[identity]);
        return key && canonical(name) !== key &&
          (canonical(name).endsWith(" " + key) || key.endsWith(" " + canonical(name)));
      }).length;
      evidence.push({ rows: view.rows.length, identified: view.rows.filter(row => row[identity]).length,
        exact, related, empty: view.empty, pages: view.pages });
      if (exact) break;
    }
    candidates.push({ candidate: name, exact_observed: matches.size, evidence });
  }
  return { result: "observed", shape, checks, candidates };
}

async function main() {
  const output = process.argv[2];
  if (!output || !process.env.DIOCESIS_USERNAME || !process.env.DIOCESIS_PASSWORD) {
    throw new Error("Faltan variables de entorno: DIOCESIS_USERNAME, DIOCESIS_PASSWORD.");
  }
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
    const result = {};
    for (const kind of Object.keys(terms)) {
      try { result[kind] = await probe(page, kind); }
      catch { result[kind] = { result: "search_read_failed" }; }
      await writeFile(output, JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
    }
  } catch (error) {
    console.error(`Panel: ${stage} (${error?.name === "TimeoutError" ? "tiempo_agotado" : "error_de_lectura"}).`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

await main();
