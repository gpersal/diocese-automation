import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { readListPage, readPreviewDetails } from "../scripts/panel_index_playwright.mjs";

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

test("una lectura por detalle seleccionado, sin logos, edición ni URL ajenas", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const origin = "https://admin.diocesisdeneiva.org";
    const paths = ["/espiritualidad/evangelios/1", "/espiritualidad/santos/2", "/espiritualidad/santos/3"];
    const visited = [];
    let paragraph = "Contenido editorial inicial";
    await page.route("**/*", route => {
      const url = route.request().url();
      if (url === origin + "/lista") {
        return route.fulfill({contentType:"text/html",body:paths.map((path,i)=>
          `<article><h3>Ficha ${i}</h3><p>Juan 1, 1-18</p><a href="${path}">Ver</a></article>`).join("")});
      }
      visited.push(url);
      const index = paths.indexOf(new URL(url).pathname);
      const title = "Ficha " + index;
      const image = photo(index ? "green" : "blue", 'alt="' + title + '"');
      return route.fulfill({contentType:"text/html",body:`<main>
        <header><figure>${photo("red",'alt="' + title + '"')}</figure></header>
        <nav>Actividad ${visited.length}</nav>
        <div><h3>${title}</h3><figure>${image}</figure><p>${paragraph}</p>
          <button>Actividad ${visited.length}</button></div></main>`});
    });
    await page.goto(origin + "/lista");
    const inventory = {};
    for (const kind of ["evangelios","santos"]) inventory[kind] = (await readListPage(page,kind,true)).rows;
    const [gospel] = inventory.evangelios, [saint, other] = inventory.santos;
    await readPreviewDetails(page, inventory, paths, 0);
    assert.equal(visited.length, 0);
    await readPreviewDetails(page, inventory, [paths[0], paths[0], paths[1], paths[2]+"/editar", "https://otro.test"]);
    assert.deepEqual(visited, paths.slice(0,2).map(path => origin + path));
    assert.ok([gospel,saint].every(r=>r.preview?.startsWith("data:image/jpeg;base64,")));
    assert.notEqual(gospel.preview, saint.preview);
    assert.match(gospel.content_hash, /^[0-9a-f]{64}$/);
    assert.notEqual(gospel.content_hash, saint.content_hash);
    const reread = async () => {
      const row = { ...gospel, content_hash:undefined, preview:undefined };
      await readPreviewDetails(page,{evangelios:[row],santos:[]},[paths[0]]);
      assert.ok(!JSON.stringify(row).includes(paragraph));
      assert.equal(row.preview,gospel.preview);
      return row.content_hash;
    };
    assert.equal(await reread(),gospel.content_hash);
    paragraph = "Contenido editorial actualizado";
    assert.notEqual(await reread(),gospel.content_hash);
    assert.ok(!other.preview);
  } finally {
    await browser.close();
  }
});

test("busqueda dirigida -> ilustraciones elegidas -> lote privado, sin datos internos en el aviso", async t => {
  const dir = mkdtempSync(join(tmpdir(), "revision-fotos-"));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const run = code => execFileSync("python3", ["-c", code], {
    encoding:"utf8", env:{PATH:process.env.PATH, PYTHONPATH:"tests:scripts", RUNNER_TEMP:dir,
      GITHUB_RUN_ID:"700", ALARMA_REVISION_PRIVADA:"1", DIOCESIS_AUTHOR_NAME:"Monseñor Juan Ejemplo"},
  });
  const setup = `
import os, sys, json
from pathlib import Path
from alarma_operativa import main, window
from unittest.mock import patch
from test_alarma_revision import inputs, ORDINARY
root = Path(os.environ["RUNNER_TEMP"])
base, ordo, aci, panel, assignments = inputs(ORDINARY, ["Lucas 1, 26-38"])
sys.argv = ["alarma", "--directory", str(root), "--as-of", base]
`;
  run(setup + `
for kind, rows in (("evangelios", panel["evangelios"]), ("santos", panel["santos"])):
    for i, row in enumerate(rows):
        row.update(admin_id=i+1, preview="", detail_path=f"/espiritualidad/{kind}/{i+1}")
aci["items"][0]["candidates"].append({"name":"Santa Alternativa"})
for name, data in (("ordo", ordo),("aci", aci),("catalogue", panel),("assignments", assignments)):
    (root / (name+".json")).write_text(json.dumps(data))
sys.argv.append("--preliminary")
main()
`);
  const json = file => JSON.parse(readFileSync(join(dir, file + ".json")));
  const inventory = json("catalogue");
  const preliminary = json("preliminary");
  assert.ok(preliminary.items.some(item => item.identity === "Santa Alternativa"));
  const imagePaths = () => JSON.parse(run(setup + `
sys.argv.append("--preview-paths")
main()
`));
  assert.deepEqual(imagePaths(), ["/espiritualidad/evangelios/1"]);
  writeFileSync(join(dir,"targeted.json"),JSON.stringify({completed_identities:{santos:["santa alternativa"]}}));
  const paths = imagePaths();
  assert.deepEqual(paths, ["/espiritualidad/evangelios/1", "/espiritualidad/santos/1"]);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route("**/*", route => {
    const name = route.request().url().endsWith(paths[0]) ? inventory.evangelios[0].title : inventory.santos[0].name;
    return route.fulfill({contentType:"text/html; charset=utf-8",
      body:`<main><div><h2>${name}</h2><figure>${photo("blue", 'alt="' + name + '"')}</figure></div></main>`});
  });
  await readPreviewDetails(page,inventory,paths);
  writeFileSync(join(dir,"catalogue.json"),JSON.stringify(inventory));
  const summary = run(setup + `
sys.argv.append("--check-remote")
with patch("alarma_operativa.verified_dates", return_value=window(base)):
    main()
`);
  assert.match(summary,/Miniaturas de evangelios: 1\/1/);
  assert.match(summary,/Miniaturas de santos: 1\/1/);
  assert.doesNotMatch(summary,/espiritualidad\/(santos|evangelios)\/1|base64,/);
  const day = json("revision-privada").days[0];
  assert.deepEqual(day.reasons, []);
  assert.deepEqual([day.options[0].detail,day.saint.detail],paths);
  for (const card of [day.options[0],day.saint]) assert.match(card.image,/^data:image\/jpeg;base64,\/9j\//);
});
