import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { Miniflare, Response, convertV4MiniflareOptions } from "miniflare";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { accept, bogota, decision, ready } from "./revision.mjs";
import { readListPage } from "../../scripts/panel_index_playwright.mjs";

function sample(now, run = "101") {
  const base = bogota(now);
  const days = Array.from({length: 7}, (_, i) => ({
    date: new Date(Date.parse(base) + (i + 1) * 86400000).toISOString().slice(0,10),
    title: "Domingo IV de Adviento", color: "Morado", season: "Tiempo de Adviento",
    author: "Monseñor Juan Ejemplo", reflection: "Reflexión del día:",
    citation: "Lc 1,26-38", passage: "lc1,26-38", mass: "misa_unica", seasonal: true,
    calendar: { status: "faltante", day_observed: false, saint: [], gospel: [] },
    options: [{ key: "a".repeat(64), name: "La Anunciación", image: "", literal: true,
      reference: "Lucas 1, 26-38 - Adviento" }],
    saint: { key: "b".repeat(64), name: "Santo Domingo de Silos", image: "" },
    saints: [], reasons: [],
  }));
  days[1].calendar = { status: "presente", day_observed: true, gospel: ["Lucas 1, 26-38"], saint: ["San Ejemplo"] };
  days[1].reasons = ["El día ya existe. No se modifica."];
  days[2].saint = null;
  days[2].reasons = ["Falta identificar la ficha del santo."];
  return { base, run, days };
}

test("el cambio de fecha de Bogotá invalida el lote y las decisiones", () => {
  const before = new Date("2027-01-01T04:59:59Z");
  const after = new Date("2027-01-01T05:00:00Z");
  const data = sample(before);
  assert.equal(data.base, "2026-12-31");
  assert.equal(accept(data, null, before), 201);
  assert.equal(accept(data, data, before), 409);
  assert.equal(accept(data, null, after), 400);
  const d = data.days[0];
  const approval = {run: data.run, date: d.date, previous: "", state: "confirmada", choice:d.options[0].key};
  assert.equal(decision(data, approval, null, "editor", before).date, d.date);
  assert.equal(decision(data, approval, null, "editor", after), null);
  for (const patch of [{date:data.days[1].date}, {date:data.days[2].date}, {run:"100"}, {choice:"otro"}]) {
    assert.equal(decision(data, {...approval, ...patch}, null, "editor", before), null);
  }
  for (const patch of [{saint:null}, {title:""}, {color:""}, {options:[]}, {calendar:data.days[1].calendar}]) {
    assert.equal(ready({...d, ...patch}), false);
  }
  data.days[1].date = d.date;
  assert.equal(accept(data, null, before), 400);
});

async function harness(t) {
  const dir = mkdtempSync(join(tmpdir(), "revision-prueba-"));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  execFileSync("node_modules/.bin/wrangler", ["deploy", "--dry-run", "--outdir", dir], {
    env: {...process.env, WRANGLER_SEND_METRICS: "false", CI: "1"},
  });
  const {publicKey, privateKey} = await generateKeyPair("RS256");
  const jwk = { ...await exportJWK(publicKey), kid:"test", alg:"RS256" };
  const issuer = "https://equipo-prueba.cloudflareaccess.com";
  const audience = "test";
  const sign = payload => new SignJWT(payload).setProtectedHeader({alg:"RS256", kid:"test"})
    .setAudience(audience).setIssuer(issuer).setExpirationTime("5m").sign(privateKey);
  const editor = await sign({ sub: "persona", email:"editor@example.org" });
  const machine = await sign({ sub:"", common_name:"maquina.access" });
  const emulator = new Miniflare(convertV4MiniflareOptions({
    name:"revision",
    compatibilityDate:"2026-12-01", modulesRoot: dir,
    modules: [{type:"ESModule", path: join(dir,"worker.js")},
      ...readdirSync(dir).filter(f => /-(?:cliente.js|index.html|revision.css)$/.test(f))
        .map(f => ({type:"Text", path:join(dir, f)}))],
    durableObjects:{ BANDEJA:{ className:"Bandeja", useSQLite:true } },
    bindings:{ACCESS_ISSUER:issuer, ACCESS_AUD:audience,
      REVISION_CLIENT_ID:"maquina.access", REVISION_EDITORES:"editor@example.org"},
    outboundService(request) {
      assert.equal(request.url, issuer + "/cdn-cgi/access/certs");
      return Response.json({keys: [jwk]});
    },
  }));
  t.after(() => emulator.dispose());
  const origin = (await emulator.ready).origin;
  const auth = token => ({"Cf-Access-Jwt-Assertion":token});
  const get = (path, token) => fetch(origin + path, {headers: auth(token)});
  const post = (path, token, data, from = origin) => fetch(origin + path, {
    method:"POST", headers:{ ...auth(token), Origin:from, "Content-Type":"application/json" },
    body:JSON.stringify(data),
  });
  return {get, post, origin, auth, editor, machine, sign};
}

test("Worker privado: entrega, vista móvil y escritorio, confirmación única y actualización", async t => {
  const {get, post, origin, auth, editor, machine, sign} = await harness(t);
  const data = sample(new Date());
  const send = (token, batch) => post("/api/semana", token, batch);
  assert.equal((await get("/", "no-valido")).status, 403);
  assert.equal((await get("/", await sign({email:"otro@example.org",sub:"otro"}))).status, 403);
  assert.equal((await get("/api/revision", machine)).status, 403);
  assert.equal((await get("/api/revision", editor)).status, 410);
  assert.equal((await send(editor, data)).status, 403);
  // Exercise the actual Python producer with fixtures, on the emulator's seven dates.
  const projection = JSON.parse(execFileSync("python3", ["-c",
    "import json; from test_alarma_revision import inputs, review; print(json.dumps(review(*inputs())[1]))"],
    {cwd:"../..", env:{ ...process.env, PYTHONPATH:"tests:scripts" }, encoding:"utf8"}));
  const batch = { ...data, run:"100", days:projection.map((row,i) => ({...row,date:data.days[i].date})) };
  assert.equal((await send(machine,batch)).status, 201);
  const delivered = await (await get("/api/revision", editor)).json();
  assert.equal(delivered.days[0].options[0].reference, "Lucas 1, 26-38 - Adviento");
  assert.deepEqual(delivered.days.map(d => d.ready), [true,false,false,false,false,false,false]);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({extraHTTPHeaders:auth(editor)});
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const image = await page.evaluate(() => {
    const node = document.createElement("canvas");
    node.width = 240;
    node.height = 140;
    const ctx = node.getContext("2d");
    ctx.fillStyle = "#d6ceb5";
    ctx.fillRect(0, 0, 240, 140);
    ctx.fillStyle = "#614a23";
    ctx.font = "16px Georgia";
    ctx.fillText("Ilustración de prueba", 45, 74);
    return node.toDataURL("image/jpeg");
  });
  data.days[0].options[0].image = image;
  data.days[0].saint.image = image;
  data.days[2].seasonal = false;
  data.days[2].saint = data.days[0].saint;
  data.days[2].reasons = [];
  data.days[2].options = [
    { ...data.days[0].options[0], reference:"Lucas 1,26-38" },
    { ...data.days[0].options[0], reference:"Lucas 1, 26-38", key:"c".repeat(64), name:"<script>ejemplo</script>" },
  ];
  data.days[3].saint.image = image;
  data.days[3].options[0].image = image;
  data.days[4].saint = null;
  data.days[4].reasons = ["Falta identificar la ficha del santo."];
  assert.equal((await send(machine,data)).status, 201);
  assert.equal((await send(machine,data)).status, 409);
  await page.goto(origin);
  await page.locator("nav button").first().waitFor();
  assert.equal(await page.locator("nav button").count(), 7);
  assert.equal(await page.locator("dt").count(), 7);
  assert.equal(await page.locator(".ref").textContent(), "Lucas 1, 26-38 - Adviento");
  assert.equal(await page.locator("img").count(), 2);
  await page.locator("nav button").nth(3).click();
  for (const width of [1280,375]) {
    await page.setViewportSize({width, height:950});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    if (process.env.REVISION_SCREENSHOTS) {
      await page.locator("#mode").evaluate(node => node.textContent = "Prueba · Datos simulados");
      await page.screenshot({path:"../../output/playwright/revision-" + width + ".png", fullPage:true, animations:"disabled"});
    }
  }
  await page.locator("nav button").first().click();
  await page.click("#defer");
  await page.getByText("Pendiente. Puedes", {exact:false}).waitFor();
  await page.click("#confirm");
  await page.click("#back");
  assert.equal(await page.locator("#defer").isDisabled(), true);
  await page.click("#confirm");
  await page.click("#approve");
  await page.getByText("Aprobación registrada.", {exact:false}).waitFor();
  await page.reload();
  await page.locator("nav button").first().click();
  await page.getByText("Aprobación registrada.", {exact:false}).waitFor();
  await page.locator("nav button").nth(1).click();
  assert.equal(await page.locator("#confirm").isVisible(), false);
  await page.locator("nav button").nth(2).click();
  assert.equal(await page.locator("#confirm").isDisabled(), true);
  assert.equal(await page.locator("article script").count(), 0);
  await page.locator("input").nth(1).check();
  await page.click("#confirm");
  await page.click("#approve");
  await page.getByText("Aprobación registrada.", {exact:false}).waitFor();
  assert.equal(await page.locator(".ref").textContent(), "Lucas 1, 26-38");
  const action = { date:data.days[5].date, run:data.run, previous:"", state:"confirmada", choice:"a".repeat(64) };
  const decide = (token, body = action) => post("/api/decision", token, body);
  assert.equal((await post("/api/decision", editor, action, "https://example.org")).status,403);
  assert.equal((await decide(machine)).status, 403);
  const both = await Promise.all([decide(editor), decide(editor)]);
  assert.deepEqual(both.map(r => r.status).sort(), [200,409]);
  assert.equal((await send(machine,sample(new Date(),"102"))).status, 201);
  assert.equal((await decide(editor)).status, 409);
  const fresh = await (await get("/api/revision", editor)).json();
  assert.equal(fresh.days.some(d => d.saved), false);
  assert.deepEqual(errors, []);
});

test("el catálogo conserva los espacios originales y no inventa una cita literal", async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route("**/*", route => route.fulfill({contentType:"text/html",body:
    '<main><ul>' + ["Lucas 1,  26-38 - Adviento","Lucas 1,26-38 - Cuaresma","San Lucas<br>1,26-38"].map(
      (r,i) => '<li><h3>La Anunciación</h3><p>' + r + '</p><a href="/espiritualidad/evangelios/' +
        (i+1) + '/editar">Editar</a></li>').join("") + '</ul></main>'}));
  await page.goto("https://panel.example.org/espiritualidad/evangelios");
  const {rows} = await readListPage(page, "evangelios", true);
  assert.deepEqual(rows.map(r => r.reference), ["Lucas 1,  26-38 - Adviento","Lucas 1,26-38 - Cuaresma","San Lucas 1,26-38"]);
  assert.deepEqual(rows.map(r => r.reference_literal), [true,true,false]);
});
