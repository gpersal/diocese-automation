// Manual diagnostic. Only emit counts and matches against the requested literals.
import { chromium } from "playwright";
import { extractListFromPage, readDeclaredBooks } from "./panel_index_playwright.mjs";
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
  stage = "inventario";
  const { items, coverage } = await extractListFromPage(page,
    "https://admin.diocesisdeneiva.org/espiritualidad/evangelios", "evangelios", 10000);
  if (!coverage.complete) throw Error();
  stage = "detalle";
  const blanks = items.filter(row => !row.reference);
  await readDeclaredBooks(page, { evangelios: blanks });
  const unresolved = blanks.filter(row => !row.reference);
  console.log("Inventario completo: %d. Sin referencia tras el detalle: %d.", items.length, unresolved.length);
  for (const row of unresolved.slice(0, 8)) {
    const dots = value => ["...", "....", "…"].includes(value) ? value : "no confirmado";
    const book = ["juan", "lucas", "marcos", "mateo"].includes(row.declared_book) ? row.declared_book : "sin libro";
    console.log("%s | título exacto=%s, línea=%s, detalle=%s | puntos lista=%s, cita detalle=%s",
      book, /^cambiar evangelio$/i.test(row.title), !!row.change_label, !!row.detail_change,
      dots(row.list_dots), dots(row.detail_dots));
  }
} catch {
  console.error("Lectura no acreditada:", stage);
  process.exitCode = 1;
} finally {
  await browser.close();
}
