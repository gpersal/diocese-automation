import { launch } from "@cloudflare/playwright";
import { installReadonlyGuard, loginPanelReadonly } from "../../scripts/panel_manifest_probe.mjs";
import { readPanelIndex } from "../../scripts/panel_index_playwright.mjs";
import { readDay, readWithRetry } from "../../scripts/alarma_asignaciones.mjs";
import { collect } from "../../scripts/panel_targeted_search.mjs";
import { catalogueIndex, classify, targets, compareDay } from "./comparison.mjs";
import { loginTrace, watchNavigation } from "./login.mjs";
import { verifyPrivatePage } from "./access.mjs";

async function lookup(page, kind, items) {
  const diagnostic = { queries_completed: 0, queries_failed: 0, queries_with_cards: 0, responses: 0,
    explicit_empty: 0, control: false, confirmed: 0 };
  let result = {};
  if (items.length) {
    try {
      await collect(page, kind, items, async (rows, confirmed) => { result = { rows, confirmed }; }, diagnostic);
    } catch { return { ...result, confirmed: [] }; }
  }
  return result;
}

export async function panelReport(env, days, { accessOnly = false } = {}) {
  if (!env.DIOCESIS_USERNAME || !env.DIOCESIS_PASSWORD) return { reason: "panel_sin_credenciales", ms: 0 };
  const start = Date.now();
  const results = [];
  const trace = loginTrace();
  const observe = event => { if (phase === "login") trace.observe(event); };
  let browser, timer, phase = "navegador";
  try {
    browser = await launch(env.BROWSER, { keep_alive: 60_000, recording: false });
    browser.on("disconnected", () => observe("navegador_desconectado"));
    timer = setTimeout(() => {
      observe("limite_local");
      browser.close().catch(() => {});
    }, accessOnly ? 80_000 : 285_000);
    const context = await browser.newContext({ timezoneId: "America/Bogota", serviceWorkers: "block" });
    const page = await context.newPage();
    await installReadonlyGuard(context, () => phase, observe, page);
    page.on("close", () => observe("pagina_cerrada"));
    watchNavigation(page, observe);
    phase = "login";
    await loginPanelReadonly(page, observe, 1, env, { fill: true });
    if (accessOnly) {
      phase = "confirmar_acceso";
      const verification = await verifyPrivatePage(page, trace.snapshot());
      return { ...verification, ms: Date.now() - start, login: trace.snapshot() };
    }
    phase = "catalogo";
    const inventory = await readPanelIndex(page, { maxItems: 10000, readAttempts: 2 });
    const names = inventory.santos.map(row => row.name).filter(Boolean);
    const observed = targets(days);
    phase = "busqueda";
    for (const kind of ["evangelios", "santos"]) {
      const index = catalogueIndex(inventory, kind);
      const rows = observed.filter(item => item.kind === kind);
      const missing = rows.filter(item => classify(item, index) === "sin_verificar");
      const search = await lookup(page, kind, missing);
      for (const item of rows) item.result = classify(item, index, search);
    }
    phase = "asignaciones";
    for (const day of days) {
      if (Date.now() - start > 280_000) throw Error("limite_panel");
      const assigned = await readWithRetry(day.date, () => readDay(page, day.date, names));
      results.push({ date: day.date, result: compareDay(day, assigned, observed) });
    }
    return { days: results, ms: Date.now() - start, login: trace.snapshot() };
  } catch (error) {
    // No Playwright exception, DOM, account or full catalogue goes into Workflow state.
    return { days: results, reason: "panel_" + phase, ms: Date.now() - start,
      login: trace.snapshot(phase === "login" ? error : null) };
  } finally {
    clearTimeout(timer);
    await browser?.close().catch(() => {});
  }
}
