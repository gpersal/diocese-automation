import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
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
    title: "Celebración de prueba " + (i+1), color: "Morado", season: "Tiempo de Adviento",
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
      REVISION_CLIENT_ID:"maquina.access", REVISION_EDITORES:"editor@example.org, segundo@example.org"},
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

const recipient = (run, email = "editor@example.org") => ({
  run, recipient: createHash("sha256").update(run + ":" + email).digest("hex"),
});
const review = run => "/api/revision?revision=" + run;

test("Worker privado: entrega, vista móvil y escritorio, confirmación única y actualización", async t => {
  const {get, post, origin, auth, editor, machine, sign} = await harness(t);
  const data = sample(new Date());
  const send = (token, batch) => post("/api/semana", token, batch);
  assert.equal((await get("/", "no-valido")).status, 403);
  assert.equal((await get("/", await sign({email:"otro@example.org",sub:"otro"}))).status, 403);
  assert.equal((await get("/api/revision", machine)).status, 403);
  assert.equal((await get(review("100"), editor)).status, 410);
  assert.equal((await send(editor, data)).status, 403);
  // Exercise the actual Python producer with fixtures, on the emulator's seven dates.
  const projection = JSON.parse(execFileSync("python3", ["-c",
    "import json; from test_alarma_revision import inputs, review; print(json.dumps(review(*inputs())[1]))"],
    {cwd:"../..", env:{ ...process.env, PYTHONPATH:"tests:scripts" }, encoding:"utf8"}));
  const batch = { ...data, run:"100", days:projection.map((row,i) => ({...row,date:data.days[i].date})) };
  assert.equal((await send(machine,batch)).status, 201);
  const bind = (token, body) => post("/api/destinatario", token, body);
  assert.equal((await get(review("100"), editor)).status, 403);
  assert.equal((await bind(editor, recipient("100"))).status, 403);
  assert.equal((await bind(machine, recipient("100","sinacceso@example.org"))).status, 403);
  assert.equal((await bind(machine, recipient("100"))).status, 201);
  assert.equal((await bind(machine, recipient("100","segundo@example.org"))).status, 409);
  const other = await sign({email:"segundo@example.org",sub:"otra-persona"});
  assert.equal((await get(review("100"), other)).status, 403);
  const delivered = await (await get(review("100"), editor)).json();
  assert.equal("recipient" in delivered, false);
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
  assert.equal((await bind(machine, recipient("100"))).status, 410);
  assert.equal((await bind(machine, recipient(data.run))).status, 201);
  await page.goto(origin + "/?revision=100");
  await page.getByText(/ya no está vigente/).waitFor();
  assert.equal(await page.locator("nav button").count(), 0);
  await page.goto(origin + "/?revision=" + data.run);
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
  await page.locator("input[type=radio]").nth(1).check();
  await page.click("#confirm");
  await page.click("#approve");
  await page.getByText("Aprobación registrada.", {exact:false}).waitFor();
  assert.equal(await page.locator("article .ref").textContent(), "Lucas 1, 26-38");
  const action = { run:data.run, state:"confirmada",
    items:[{date:data.days[5].date, previous:"", choice:"a".repeat(64)}] };
  const decide = (token, body = action) => post("/api/decision", token, body);
  assert.equal((await post("/api/decision", editor, action, "https://example.org")).status,403);
  assert.equal((await decide(machine)).status, 403);
  assert.equal((await decide(other)).status, 403);
  const both = await Promise.all([decide(editor), decide(editor)]);
  assert.deepEqual(both.map(r => r.status).sort(), [200,409]);
  assert.equal((await send(machine,sample(new Date(),"102"))).status, 201);
  assert.equal((await decide(editor)).status, 410);
  assert.equal((await get(review("102"), editor)).status, 403);
  assert.equal((await bind(machine, recipient("102"))).status, 201);
  const fresh = await (await get(review("102"), editor)).json();
  assert.equal(fresh.days.some(d => d.saved), false);
  assert.deepEqual(errors, []);
});

test("correo de prueba a selección múltiple: revisar, excluir, cancelar y confirmar sin publicar", async t => {
  const {get, post, auth, editor, machine, origin} = await harness(t);
  const batch = sample(new Date());
  const {run, days} = batch;
  const last = days.at(-1);
  if (last.date.endsWith("-12-25")) {
    const christmas = JSON.parse(execFileSync("python3", ["-c",
      "import json; from test_alarma_revision import PrivateReview, review; print(json.dumps(review(*PrivateReview().christmas('Natividad del Señor'))[1][0]))"],
      {cwd:"../..", env:{ ...process.env, PYTHONPATH:"tests:scripts" }, encoding:"utf8"}));
    Object.assign(last, christmas, {date:last.date});
    last.options[0].image = "";
  }
  else if (new Date(last.date).getUTCDay() === 0) last.saint.name = "Plantilla dominical de prueba";
  const mail = JSON.parse(execFileSync("python3", ["-c", `
import io, json, sys
from datetime import date
from unittest.mock import Mock
from test_alarma_entrega import Delivery
from alarma_correo_entrega import deliver
from alarma_revision_enlace import bind_recipient
from alarma_entrega import email_week
from test_alarma_revision import inputs, review
batch = json.load(sys.stdin)
test = Delivery()
test.setUp()
week = email_week(review(*inputs())[0])
for i, (day, row) in enumerate(zip(week["days"], batch["days"])):
    day.update(date=row["date"], title=row["title"], calendar=row["calendar"]["status"],
               status="ya_asignado" if i == 1 else "pendiente_editorial" if i in (2,3) else "listo_para_armar",
               season=row["season"], saints=[[row["saint"]["name"], "encontrado", False]] if row["saint"] else [],
               template=None, citation=row["citation"], gospel="ambiguo" if i == 3 else "encontrado")
env = test.mail | dict(FECHA_REVISION=batch["base"], GITHUB_RUN_ID=batch["run"],
                       ORDO_CORREO="diario", ORDO_TURNO="0630", REVISION_CLIENT_ID="test",
                       REVISION_ORIGIN="https://revision.example.org", REVISION_CLIENT_SECRET="fake",
                       ALARMA_EMAIL_TO="Editor@example.org", AVISO=json.dumps(dict(
                           text="Informe ficticio", week=week, verified=[d["date"] for d in batch["days"]])))
client = Mock()
client.open.return_value = io.BytesIO(b"vinculado")
client.open.return_value.status = 201
bind_recipient(env, client)
transport = Mock()
deliver(env, date.fromisoformat(batch["base"]), transport)
print(json.dumps(dict(html=transport.call_args.kwargs["html"], text=transport.call_args.args[2],
                      binding=json.loads(client.open.call_args.args[0].data))))
  `], {cwd:"../..", input:JSON.stringify(batch), env:{...process.env, PYTHONPATH:"tests:scripts"}, encoding:"utf8"}));
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:375,height:850}});
  page.setDefaultTimeout(4500);
  const errors = [], requests = [];
  page.on("pageerror", err => errors.push(err.message));
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ede9d9";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#855414";
    ctx.font = "18px Georgia";
    ctx.fillText("Ilustración de prueba", 62, 80);
    return canvas.toDataURL("image/jpeg");
  });
  days[3].options[0].image = image;
  days[3].options.push({...days[3].options[0], name:"Alternativa", reference:"Lucas 1,26-38", key:"d".repeat(64)});
  assert.equal((await post("/api/semana", machine, batch)).status,201);
  assert.equal((await post("/api/destinatario", machine, mail.binding)).status,201);
  const host = "https://revision.example.org";
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== host) {
      errors.push("Destino no simulado");
      return route.abort();
    }
    const path = url.pathname + url.search;
    const init = {method:req.method(),headers:auth(editor)};
    if (req.method() === "POST") {
      requests.push(req.postDataJSON());
      assert.equal(req.headers().origin, host);
      Object.assign(init.headers, {Origin:origin,"Content-Type":"application/json"});
      init.body = req.postData();
    }
    const response = await fetch(origin + path, init);
    await route.fulfill({status:response.status, contentType:response.headers.get("content-type") || "text/plain",
      body:await response.text()});
  });
  await page.setContent(mail.html);
  const link = page.getByRole("link", {name:"Revisar y seleccionar días"});
  assert.equal(await link.getAttribute("href"), host + "/?revision=" + run);
  assert.ok(mail.text.includes(await link.getAttribute("href")));
  if (process.env.REVISION_SCREENSHOTS) {
    await page.screenshot({path:"../../output/playwright/correo-seleccion.png"});
  }
  await link.click();
  const boxes = page.locator("nav input");
  await boxes.first().waitFor();
  const marked = () => page.locator("nav input:checked").count();
  assert.equal(await marked(),0);
  assert.equal(requests.length,0);
  for (const i of [1,2,3]) assert.equal(await boxes.nth(i).isDisabled(),true);
  await page.click("#defer");
  await page.getByText("Pendiente. Puedes", {exact:false}).waitFor();
  await page.check("#all");
  assert.equal(await marked(),3);
  assert.equal(await boxes.first().isChecked(),false);
  await page.click("#clear");
  assert.equal(await marked(),0);
  await page.locator("nav button").nth(3).click();
  await page.locator("input[type=radio]").nth(1).check();
  await page.check("#all");
  assert.equal(await marked(),4);
  await page.locator("input[type=radio]").first().check();
  assert.equal(await boxes.nth(3).isChecked(),false);
  await page.locator("input[type=radio]").nth(1).check();
  await boxes.nth(3).check();
  await boxes.nth(5).uncheck();
  assert.equal(await page.locator("#all").evaluate(e => e.indeterminate),true);
  await page.locator("nav button").last().click();
  if (process.env.REVISION_SCREENSHOTS) {
    await page.locator("#mode").evaluate(node => node.textContent = "Prueba · Datos simulados");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({path:"../../output/playwright/seleccion-375.png", animations:"disabled"});
  }
  await page.click("#review");
  assert.equal(await page.locator("#selection li").count(),3);
  assert.equal(await page.locator("#selection .ref").first().textContent(), "Lucas 1,26-38");
  assert.equal(await page.locator("#selection .comparison .caption").count(),6);
  if (last.date.endsWith("-12-25")) {
    const line = await page.locator("#selection li").last().textContent();
    assert.match(line, /Plantilla de Navidad/);
    assert.match(line, /Natividad del Señor/);
    assert.match(line, /Juan 1, 1-18/);
    assert.doesNotMatch(line, /Santo Domingo de Silos/);
  }
  assert.equal(await page.locator("dialog").evaluate(el => el.scrollWidth <= el.clientWidth),true);
  await page.click("#back");
  assert.equal(await marked(),3);
  assert.equal(requests.length,1);
  await page.setViewportSize({width:1280,height:950});
  if (process.env.REVISION_SCREENSHOTS) {
    await page.screenshot({path:"../../output/playwright/seleccion-1280.png", fullPage:true, animations:"disabled"});
  }
  await page.click("#review");
  if (process.env.REVISION_SCREENSHOTS) {
    await page.screenshot({path:"../../output/playwright/confirmacion-grupo.png", animations:"disabled"});
  }
  await page.click("#approve");
  await page.getByText(/3 fechas confirmadas en la revisión/).waitFor();
  assert.equal(await marked(),0);
  assert.equal(requests.length,2);
  assert.deepEqual(requests[1].items.map(i => i.date),[days[3].date, days[4].date, days[6].date]);
  assert.equal(requests[1].items[0].choice,"d".repeat(64));
  const report = await (await get(review(run), editor)).json();
  assert.deepEqual(report.days.map(d => d.saved?.state || ""),["pendiente","","","confirmada","confirmada","","confirmada"]);
  assert.deepEqual(report.days.map(d => d.calendar),days.map(d => d.calendar));
  assert.deepEqual(errors, []);
});

test("grupo con fechas inválidas, repetidas o ya decididas: no guardar una parte", async t => {
  const {get, post, editor, machine} = await harness(t);
  const data = sample(new Date());
  assert.equal((await post("/api/semana", machine, data)).status, 201);
  assert.equal((await post("/api/destinatario", machine, recipient(data.run))).status, 201);
  const item = i => ({ date:data.days[i].date, choice:data.days[i].options[0].key, previous:"" });
  const decide = (items, state = "confirmada") => post("/api/decision", editor, {run:data.run, state, items});
  const saved = async () => (await (await get(review(data.run), editor)).json()).days.filter(d => d.saved);
  for (const group of [[], [null], [item(0),item(0)], [item(0),item(1)], [item(0),item(2)],
    [item(0), {...item(3), choice:"otro"}], [item(0), {...item(3),date:data.base}],
    [item(0), {...item(3), previous:"pendiente"}], Array(8).fill(item(0))]) {
    assert.equal((await decide(group)).status,409);
  }
  assert.equal((await decide([item(0),item(3)],"pendiente")).status,409);
  assert.equal((await saved()).length, 0);
  const results = await Promise.all([decide([item(0),item(3)]), decide([item(3),item(4)])]);
  assert.deepEqual(results.map(r => r.status).sort(), [200,409]);
  assert.equal((await saved()).length, 2);
  assert.equal((await decide([item(6),item(3)])).status,409);
  assert.equal((await saved()).length, 2);
  const next = sample(new Date(), "102");
  next.days[1] = {...next.days[0], date:next.days[1].date};
  next.days[2] = {...next.days[0], date:next.days[2].date};
  assert.equal((await post("/api/semana", machine, next)).status, 201);
  assert.equal((await post("/api/destinatario", machine, recipient(next.run))).status, 201);
  assert.equal((await post("/api/decision", editor, {run:next.run, state:"confirmada",
    items:next.days.map((_,i) => item(i))})).status,200);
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
