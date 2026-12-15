import { readListPage } from "../../scripts/panel_index_playwright.mjs";
import { confirmedFilter, retainObservations, searchTerms } from "../../scripts/panel_targeted_search.mjs";
import { searchResult, termsFor } from "./match.mjs";

const origin = "https://admin.diocesisdeneiva.org";
const fold = s => s.normalize("NFD").replace(/\p{Diacritic}|\s/gu, "").toLowerCase();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function searchCards(page, kind, items, until) {
  const url = origin + "/espiritualidad/" + kind;
  const field = kind === "evangelios" ? "reference" : "name";
  const stats = { control: false, tried: 0, confirmed: 0, withCards: 0, errors: 0, targets: items.length, queried: 0 };
  const seen = new Map();
  const asked = new Set();
  const input = page.locator('input[placeholder*="buscar" i],input[type="search"],input[aria-label*="buscar" i]').filter({ visible: true });
  const button = page.getByRole("button", { name: /^(buscar|search)$/i }).filter({ visible: true });
  const sameView = () => {
    const target = new URL(page.url());
    return target.origin + target.pathname === url;
  };
  let previous;
  async function query(term, controlId) {
    if (!sameView() || Date.now() >= until || asked.has(term)) return;
    asked.add(term);
    stats.tried++;
    const evidence = { control: controlId != null || stats.control };
    const observe = response => {
      const target = new URL(response.url());
      if (target.origin === origin && response.request().method() === "GET" &&
          [...target.searchParams.values()].includes(term)) {
        if (response.ok()) evidence.response = true;
        else evidence.failed = true;
      }
    };
    page.on("response", observe);
    try {
      await input.fill(term, { timeout: 3500 });
      await button.click({ timeout: 3500 });
      // Wait on the remote response rather than polling the entire catalogue through CDP.
      for (let i = 0; i < 15 && !evidence.response && !evidence.failed; i++) await pause(100);
      await pause(550);
      let view = await readListPage(page, kind);
      if (view.busy || !view.rows.length || !view.rows.some(row => fold(row[field] || "").includes(fold(term)))) {
        await pause(650);
        view = await readListPage(page, kind);
      }
      if (evidence.failed || view.busy || !sameView() || (await input.inputValue({ timeout: 2000 })).trim() !== term)
        throw Error("filtro_no_acreditado");
      const signature = view.rows.map(row => row.admin_id).join(",");
      const matched = view.rows.filter(row => fold(row[field] || "").includes(fold(term)));
      const valid = confirmedFilter({ ...evidence, changed: signature !== previous, sameInput: true,
        sameView: true, count: view.rows.length, matched: matched.length === view.rows.length });
      previous = signature;
      if (controlId != null) stats.control = valid && matched.some(row => row.admin_id === controlId);
      if (valid && stats.control) stats.confirmed++;
      // A returned card is positive evidence only, never proof of absence or uniqueness.
      if (matched.length) {
        stats.withCards++;
        retainObservations(seen, matched, field);
      }
    } catch { stats.errors++; }
    finally { page.off("response", observe); }
  }

  const plans = items.map(item => ({ item, terms: termsFor(item) }));
  try {
    if (items.length && Date.now() < until) {
      const response = await page.goto(url, { waitUntil: "load", timeout: 15_000 });
      if (!response?.ok() || page.url() !== url) throw Error("catalogo_no_confirmado");
      await input.waitFor({ state: "visible", timeout: 5000 });
      if (await input.count() !== 1 || await button.count() !== 1) throw Error("controles_no_unicos");
      const initial = await readListPage(page, kind);
      previous = initial.rows.map(row => row.admin_id).join(",");
      const control = initial.rows.find(row => row[field] && searchTerms(kind, row[field]).length);
      if (control) await query(searchTerms(kind, control[field])[0], control.admin_id);
      for (let pass = 0; pass < 4 && Date.now() < until; pass++) {
        for (const { item, terms } of plans) {
          if (!terms[pass] || Date.now() >= until) continue;
          if (pass && ["presente_sin_unicidad", "ambiguo"].includes(searchResult(item, seen.values()))) continue;
          await query(terms[pass]);
        }
      }
    }
  } catch { stats.errors++; }
  stats.queried = plans.filter(({ terms }) => terms.some(term => asked.has(term))).length;
  for (const item of items) item.result = searchResult(item, seen.values());
  return { stats, names: kind === "santos" ? [...seen.values()].map(row => row.name) : [] };
}
