import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { readListPage } from "../scripts/panel_index_playwright.mjs";

const photo = (color, extra = "") => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="${color}"/></svg>`;
  return `<img ${extra} src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`;
};
const card = (kind, id, media) => `<article>${media}<div><h3>Ficha ${id}</h3>
  <p>Juan 1, 1-18</p><a href="/espiritualidad/${kind}/${id}/editar">Editar</a></div></article>`;

test("la portada puede estar fuera del bloque de texto, nunca fuera de la ficha", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const requests = [];
    await page.route("**/*", route => {
      requests.push(route.request().resourceType());
      return route.fulfill({ contentType: "text/html", body: `<main>
        ${photo("orange")}
        ${card("evangelios", 1, photo("red"))}
        ${card("evangelios", 2, "")}
        ${card("evangelios", 3, photo("blue") + photo("red"))}
        ${card("evangelios", 4, photo("blue") + photo("red", "hidden"))}
        ${card("evangelios", 5, photo("red") + photo("red"))}
        ${card("santos", 6, photo("blue"))}</main>` });
    });
    await page.goto("https://panel.example.test/espiritualidad/evangelios");
    const basic = await readListPage(page, "evangelios");
    assert.ok(basic.rows.every(row => !("preview" in row) && !("preview_status" in row)));
    const { rows } = await readListPage(page, "evangelios", true);
    assert.deepEqual(rows.map(r => r.admin_id), [1, 2, 3, 4, 5]);
    assert.match(rows[0].preview, /^data:image\/jpeg;base64,/);
    assert.ok(rows[0].preview.length <= 48000);
    assert.equal(rows[1].preview, undefined);
    assert.equal(rows[2].preview, undefined);
    assert.notEqual(rows[0].preview, rows[3].preview);
    assert.equal(rows[4].preview, rows[0].preview);
    const saints = await readListPage(page, "santos", true);
    assert.equal(saints.rows[0].preview, rows[3].preview);
    assert.deepEqual(requests, ["document"]);
  } finally {
    await browser.close();
  }
});
