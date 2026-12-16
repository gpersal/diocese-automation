// Manual diagnostic. Only emit counts and matches against the requested literals.
import { chromium } from "playwright";
import { readDeclaredBooks } from "./panel_index_playwright.mjs";
import { search } from "./panel_targeted_search.mjs";
import { installReadonlyGuard, loginPanelReadonly } from "./panel_manifest_probe.mjs";

const browser = await chromium.launch();
let stage = "acceso";
try {
  const context = await browser.newContext({
    locale: "es-CO", timezoneId: "America/Bogota", serviceWorkers: "block",
    viewport: { width: 1400, height: 900 },
  });
  let phase = "login";
  await installReadonlyGuard(context, () => phase);
  const page = await context.newPage();
  await loginPanelReadonly(page);
  phase = "read";
  stage = "búsqueda";
  await page.goto("https://admin.diocesisdeneiva.org/espiritualidad/evangelios", { waitUntil: "load" });
  const input = page.locator('input[placeholder*="buscar" i],input[type="search"],input[aria-label*="buscar" i]').filter({ visible: true });
  const button = page.getByRole("button", { name: /^(buscar|search)$/i }).filter({ visible: true });
  const records = new Map();
  for (const query of ["....", "Cambiar", "..."]) {
    const rows = await search(page, "evangelios", input, button, query);
    for (const row of rows || []) {
      if (!row.reference && row.list_dots) records.set(row.admin_id, row);
    }
    if (records.size === 2) break;
  }
  if (!records.size) throw Error();
  stage = "detalle";
  const blanks = [...records.values()];
  await readDeclaredBooks(page, { evangelios: blanks });
  const unresolved = blanks.filter(row => !row.reference);
  console.log("Marcadores localizados: %d.", unresolved.length);
  for (const row of unresolved.slice(0, 8)) {
    const dots = value => ["...", "....", "…"].includes(value) ? value : "no confirmado";
    const book = ["juan", "lucas", "marcos", "mateo"].includes(row.declared_book) ? row.declared_book : "sin libro";
    const label = /^(?:(?:para |por )?(?:cambia(?:r|do)?|cambio|eliminar|borrar|editar|modificar|reemplazar)(?: (?:de |el |este |del )?)?(?:evangelio)?|evangelio (?:para |por )?cambiar|prueba)[\s.0-9!()_-]*$/i;
    console.log("%s | título administrativo=%s, contiene cambiar=%s, contiene evangelio=%s, detalle=%s | puntos lista=%s, cita detalle=%s",
      book, label.test(row.title) ? row.title : "otro", /cambiar/i.test(row.title), /evangelio/i.test(row.title), !!row.detail_change,
      dots(row.list_dots), dots(row.detail_dots));
  }
} catch {
  console.error("Lectura no acreditada:", stage);
  process.exitCode = 1;
} finally {
  await browser.close();
}
