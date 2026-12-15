import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { searchCards } from "../cloudflare/alarma/search.mjs";
import { targets } from "../cloudflare/alarma/comparison.mjs";

test("pulsa Buscar: consulta a controles, filtros con variantes y resultados vacíos, sin abrir fichas", async () => {
  const browser = await chromium.launch();
  const methods = [];
  try {
    const page = await browser.newPage();
    const url = "https://admin.diocesisdeneiva.org/espiritualidad/santos";
    await page.route("**/*", route => {
      const request = route.request();
      methods.push(request.method());
      const target = new URL(request.url());
      if (target.origin + target.pathname !== url) return route.abort();
      const term = target.searchParams.get("buscar") || "";
      const names = ["San Ejemplo", "San José Manyanet y Vives", "Santa Adelaida"];
      const rows = names.map((name,i) => name.includes(term) ?
        '<article><a href="'+url+'/'+(i+1)+'"><h3>'+name+'</h3></a></article>' : "").join("");
      return route.fulfill({contentType:"text/html; charset=utf-8",
        body:'<main><form><input name="buscar" placeholder="Buscar" value="'+term+'"><button>Buscar</button></form>'+rows+'</main>'});
    });
    const items = targets([{date:"2026-12-16",saintSource:"aci",
      saints:["San Josep Manyanet y Vives (1833-1901)", "SANTA ADELAIDA, Viuda","San Ausente"]}]);
    const result = await searchCards(page, "santos", items, Date.now()+20000);
    assert.ok(result.stats.control);
    assert.equal(result.stats.queried,3);
    assert.equal(result.stats.errors,0);
    assert.deepEqual(items.map(item => item.result),["presente_sin_unicidad","presente_sin_unicidad","sin_verificar"]);
    assert.ok(methods.length >= 4 && methods.every(method=>method==="GET"));
  } finally { await browser.close(); }
});
