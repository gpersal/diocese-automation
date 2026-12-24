import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { Miniflare, Response, convertV4MiniflareOptions } from "miniflare";
import { SignJWT } from "jose";
import { configured } from "./auth.mjs";
import { correction, accept, bogota, decision, ready } from "./revision.mjs";
import { loadWeek } from "./carga.fixture.mjs";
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
  for (const patch of [{title:" "},{title:"<b>"},{title:"a".repeat(321)},{date:data.days[1].date}, {date:data.days[2].date}, {run:"100"}, {choice:"otro"}]) {
    assert.equal(decision(data, {...approval, ...patch}, null, "editor", before), null);
  }
  for (const patch of [{saint:null}, {title:""}, {color:""}, {options:[]}, {calendar:data.days[1].calendar}]) {
    assert.equal(ready({...d, ...patch}), false);
  }
  data.days[1].date = d.date;
  assert.equal(accept(data, null, before), 400);
});

async function harness(t, extraBindings = {}, mockOrders = false) {
  const dir = mkdtempSync(join(tmpdir(), "revision-prueba-"));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  execFileSync("node_modules/.bin/wrangler", ["deploy", "--env=", "--dry-run", "--outdir", dir], {
    env: {...process.env, WRANGLER_SEND_METRICS: "false", CI: "1"},
  });
  const origin = "https://revision.example.org";
  const machine = Symbol("entrega");
  const sessionKey = "e".repeat(64), deliveryKey = "a".repeat(64);
  const github = { calls:[], id:42, scope:"" };
  const options = bindings => convertV4MiniflareOptions({
    name:"revision",
    compatibilityDate:"2026-12-01", modulesRoot: dir,
    modules: [...(mockOrders ? [{type:"ESModule", path:join(dir,"test.js"), contents:
      'import app, {Bandeja as Real} from "./worker.js";' +
      'const ARMADO={iniciar:async ticket=>(await fetch("https://orden.test/"+ticket)).text(),lecturas:async()=>[]};' +
      'export class Bandeja extends Real {constructor(ctx, env){super(ctx,{...env,ARMADO});}}' +
      'export default {fetch:(req,env)=>app.fetch(req,{...env,ARMADO})};'}] : []),
      {type:"ESModule", path: join(dir,"worker.js")},
      ...readdirSync(dir).filter(f => /-(?:cliente.js|index.html|revision.css)$/.test(f))
        .map(f => ({type:"Text", path:join(dir, f)}))],
    durableObjects:{ BANDEJA:{ className:"Bandeja", useSQLite:true } },
    bindings:{REVISION_ORIGIN:origin, REVISION_GITHUB_ID:"42", REVISION_EDITOR:"editor@example.org",
      GITHUB_CLIENT_ID:" client ", GITHUB_CLIENT_SECRET:"\tprivate\r\n",
      REVISION_SESSION_KEY:sessionKey, REVISION_DELIVERY_KEY:deliveryKey, ...bindings},
    async outboundService(request) {
      github.calls.push(request.url);
      if (mockOrders && request.url.startsWith("https://orden.test/")) return new Response("987");
      if (request.url === "https://github.com/login/oauth/access_token") {
        const grant = new URLSearchParams(await request.text());
        assert.equal(request.method, "POST");
        assert.equal(grant.get("client_id"),"client");
        assert.equal(grant.get("client_secret"),"private");
        assert.equal(grant.get("redirect_uri"),origin + "/auth/callback");
        assert.equal(createHash("sha256").update(grant.get("code_verifier")).digest("base64url"),github.challenge);
        if (grant.get("code") !== "ok") return Response.json({error:"bad_verification_code"});
        return Response.json({access_token:"one-use",scope:github.scope});
      }
      assert.equal(request.url, "https://api.github.com/user");
      assert.equal(request.headers.get("Authorization"), "Bearer one-use");
      return Response.json({id:github.id, login:"renombrado", email:null});
    },
  });
  const emulator = new Miniflare(options(extraBindings));
  const reconfigure = bindings => emulator.setOptions(options(bindings));
  t.after(() => emulator.dispose());
  const dispatch = (path, init) => emulator.dispatchFetch(origin + path, {...init, redirect:"manual"});
  const auth = token => token && token !== machine ? {cookie:token} : {};
  const get = (path, token) => dispatch(path, {headers:auth(token)});
  function signature(path, body, time = Math.floor(Date.now()/1000), key = deliveryKey) {
    return {"X-Revision-Time":String(time), "X-Revision-Signature":createHmac("sha256",key)
      .update(time + "\n" + origin + path + "\n" + body).digest("hex")};
  }
  function post(path, token, data, from = origin) {
    const body = JSON.stringify(data);
    const creds = token === machine ? signature(path, body) : auth(token);
    return dispatch(path, {method:"POST", body,
      headers:{...creds, Origin:from, "Content-Type":"application/json"}});
  }
  async function begin(run = "101") {
    const response = await get("/auth/login?revision=" + run);
    assert.equal(response.status,303,await response.text());
    const url = new URL(response.headers.get("location"));
    assert.equal(url.origin + url.pathname,"https://github.com/login/oauth/authorize");
    assert.equal(url.searchParams.get("client_id"),"client");
    assert.equal(url.searchParams.has("client_secret"),false);
    assert.equal(url.searchParams.get("scope"),null);
    assert.equal(url.searchParams.get("code_challenge_method"),"S256");
    github.challenge = url.searchParams.get("code_challenge");
    const cookie = response.headers.get("set-cookie").split(";")[0];
    return {cookie, path:"/auth/callback?code=ok&state=" + url.searchParams.get("state")};
  }
  const flow = await begin();
  const callback = await get(flow.path, flow.cookie);
  assert.equal(callback.status,303,github.calls.join(", "));
  assert.equal(callback.headers.get("location"),"/?revision=101");
  const session = callback.headers.getSetCookie().find(c => c.startsWith("__Host-revision="));
  assert.match(session,/Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=1800/);
  const editor = session.split(";")[0];
  const sign = async (sub, expiry = "5m") => "__Host-revision=" + await new SignJWT({
    sub, binding:recipient(sub).recipient,
  }).setProtectedHeader({alg:"HS256"}).setIssuer(origin).setAudience("__Host-revision")
    .setIssuedAt().setExpirationTime(expiry).sign(Buffer.from(sessionKey));
  const connect = async page => {
    await page.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      const response = await dispatch(url.pathname + url.search, {method:req.method(),
        headers:await req.allHeaders(), body:req.postData() ?? undefined});
      const headers = Object.fromEntries(response.headers);
      if (response.headers.has("set-cookie")) headers["set-cookie"] = response.headers.getSetCookie().join("\n");
      await route.fulfill({status:response.status,headers,body:await response.text()});
    });
    await page.context().addCookies([{url:origin,name:"__Host-revision",value:editor.split("=")[1],secure:true,httpOnly:true}]);
  };
  return {get, post, origin, auth, editor, machine, sign, github, begin, dispatch, signature, connect, reconfigure};
}

const recipient = (run, email = "editor@example.org") => ({
  run, recipient: createHash("sha256").update(run + ":" + email).digest("hex"),
});
const review = run => "/api/revision?revision=" + run;

test("OAuth: tolerar espacios exteriores sin aceptar credenciales vacías ni partidas", () => {
  const env = {REVISION_GITHUB_ID:"42", REVISION_EDITOR:"editor@example.org",
    REVISION_SESSION_KEY:"e".repeat(64), GITHUB_CLIENT_ID:" client ", GITHUB_CLIENT_SECRET:"\tprivate\n"};
  assert.equal(configured(env),true);
  for (const key of ["GITHUB_CLIENT_ID","GITHUB_CLIENT_SECRET"]) {
    for (const value of [undefined, " \t", "part ida", "part\nida"]) {
      assert.equal(configured({...env,[key]:value}),false);
    }
  }
});

test("armado: confirmación nueva, una orden por lote y un solo consumo firmado", async t => {
  const key = "d".repeat(64);
  const {get,post,editor,github,machine,dispatch,signature,connect,origin} = await harness(t,
    { REVISION_WRITE_KEY:key, ARMADO_HABILITADO:"1" },true);
  const data = sample(new Date());
  for (const d of data.days) {
    if (d.saint) d.saint.detail = "/espiritualidad/santos/42";
    for (const o of d.options) o.detail = "/espiritualidad/evangelios/43";
  }
  data.days[3].options[0].reference="Juan 1, 1-18";
  const run = data.run;
  const first = data.days[5].options[0];
  first.reference = "Juan 1, 1 - 18";
  first.image = "data:image/jpeg;base64,REVG";
  data.days[5].options.push({...first, reference:"Juan 1, 1-18",
    key:"b".repeat(64),detail:"/espiritualidad/evangelios/44"});
  const days = [data.days[0], data.days[4]];
  const items = days.map(d => ({ date:d.date, choice:d.options[0].key, previous:"" }));
  items[0].title = "Sábado de la Octava de Navidad";
  const body = {run, items, state:"confirmada"};
  assert.equal((await post("/api/semana",machine,data)).status,201);
  assert.equal((await post("/api/destinatario",machine,recipient(run))).status,201);
  assert.equal((await post("/api/decision",editor,body)).status,409);
  const submit = () => post("/api/decision",editor,{...body,publish:true});
  assert.deepEqual((await Promise.all([submit(),submit()])).map(r=>r.status).sort(),[200,409]);
  const calls = github.calls.filter(url => url.startsWith("https://orden.test/"));
  assert.equal(calls.length,1);
  const ticket = calls[0].split("/").at(-1);
  const send = (path, args={}) => {
    const body = JSON.stringify({ticket,run:"987",...args});
    return dispatch(path,{method:"POST",body,headers:{"Content-Type":"application/json",
      ...signature(path,body,undefined,key)}});
  };
  const view = async () => (await (await get(review(run),editor)).json());
  assert.equal(JSON.stringify(await view()).includes(ticket),false);
  assert.equal((await post("/api/tomar",machine,{ticket,run:"987"})).status,403);
  assert.equal((await send("/api/tomar",{run:"988"})).status,409);
  assert.equal((await send("/api/tomar",{backup:true})).status,409);
  const received = (await (await send("/api/tomar")).json()).days;
  assert.deepEqual(received.map(d=>d.date),days.map(d=>d.date));
  assert.equal(received[0].title,items[0].title);
  assert.equal(received[0].originalTitle,days[0].title);
  assert.equal(received[1].title,days[1].title);
  assert.equal((await send("/api/tomar")).status,409);
  const reply = {date:days[0].date,result:"creado_verificado"};
  assert.equal((await send("/api/resultado",reply)).status,200);
  assert.equal((await send("/api/relevo")).status,409);
  assert.equal((await send("/api/resultado",reply)).status,409);
  const uncertain = {date:days[1].date,result:"guardado_no_confirmado",phase:"ausente"};
  assert.equal((await send("/api/resultado",uncertain)).status,200);
  const saved = (await view()).days[4].saved;
  assert.equal(saved.state,"reintentar");
  assert.equal(saved.phase,"ausente");
  const retryItem = {...items[1],previous:saved.state,version:saved.version};
  assert.equal((await post("/api/decision",editor,{...body,items:[retryItem],publish:true})).status,409);
  assert.equal((await post("/api/decision",editor,{run,items:[retryItem],state:"verificar",publish:false})).status,200);
  const readTicket = github.calls.filter(url=>url.startsWith("https://orden.test/")).at(-1).split("/").at(-1);
  const reading = await (await send("/api/tomar",{ticket:readTicket,protocol:2})).json();
  assert.equal(reading.days[0].verifyOnly,true);
  assert.equal(reading.days[0].gospel.detail,days[1].options[0].detail);
  assert.equal((await view()).days[0].saved.result,reply.result);
  const existing = {date:days[1].date,result:"existente",observed:{
    gospel:"Lucas 1, 46-56",saint:"Santa Clotilde",reflection:"Texto del panel"
  }};
  assert.equal((await send("/api/resultado",{...existing,ticket:readTicket,observed:{ticket:"privado"}})).status,400);
  assert.equal((await send("/api/resultado",{...existing,ticket:readTicket})).status,200);
  assert.deepEqual((await view()).days[4].saved.observed,existing.observed);
  const target = data.days[5];
  const item = {date:target.date,choice:target.options[0].key,previous:""};
  const decide = (state,fields={}) => post("/api/decision",editor,{
    run,state,publish:state==="confirmada",items:[{...item,...fields}]
  });
  const latest = () => github.calls.filter(url=>url.startsWith("https://orden.test/")).at(-1).split("/").at(-1);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(4500);
  await connect(page);
  await page.goto(origin + "/?revision=" + run);
  await page.locator("nav button").nth(5).click();
  await page.locator(".options input").first().click();
  await page.click("#refresh");
  await page.locator("#result").getByText("En cola para verificar").waitFor();
  const row = page.locator("nav .day").nth(5);
  assert.equal(await row.getAttribute("data-status"),"checking");
  assert.equal(await row.locator(".status").isVisible(),true);
  const checkingColor = await row.evaluate(r=>getComputedStyle(r).borderBottomColor);
  const checkTicket = latest();
  assert.equal((await send("/api/tomar",{ticket:checkTicket})).status,409);
  const checked = await (await send("/api/tomar",{ticket:checkTicket,protocol:2})).json();
  assert.equal(checked.days[0].verifyOnly,true);
  const backup = {ticket:checkTicket, protocol:2, backup:true};
  assert.equal((await send("/api/relevo",{ticket:checkTicket,run:"988"})).status,409);
  assert.equal((await send("/api/relevo",{ticket:checkTicket})).status,200);
  assert.equal((await view()).days[5].saved.result,"relevo");
  assert.equal((await send("/api/tomar",{ticket:checkTicket,protocol:2})).status,409);
  const attempts = await Promise.all([send("/api/tomar",backup),send("/api/tomar",backup)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
  assert.deepEqual(await attempts.find(r=>r.ok).json(),checked);
  assert.equal((await send("/api/relevo",{ticket:checkTicket})).status,409);
  assert.equal((await send("/api/resultado",{ticket:checkTicket,date:item.date,result:"no_verificado"})).status,409);
  assert.equal((await send("/api/resultado",{...backup,date:item.date,result:"creado_verificado"})).status,409);
  const card = {image:"data:image/jpeg;base64,QUJD", contentHash:"a".repeat(64)};
  const alternate = {...card,name:"Solemnidad de la Navidad",reference:"Juan 1, 1-18",
    image:first.image, detail:first.detail};
  const update = {alternatives:[alternate],recommended:"/espiritualidad/evangelios/45",
    gospel:{...card,name:"Nuevo",reference:"Juan 1, 1-18 - Navidad",detail:"/espiritualidad/evangelios/45"},
    saint:{...card,name:"Nombre actualizado",reference:""}};
  assert.equal((await send("/api/resultado",{...backup,date:item.date,
    result:"ficha_no_coincide",update})).status,200);
  const refreshed = (await view()).days[5];
  assert.equal(refreshed.original.gospel.name,target.options[0].name);
  assert.equal(refreshed.options[0].image,card.image);
  assert.equal(refreshed.saved.state,"revisar");
  assert.equal(refreshed.ready,true);
  assert.deepEqual(refreshed.options.map(o=>o.detail),[update.gospel.detail,alternate.detail]);
  assert.equal(refreshed.original.gospel.detail,first.detail);
  assert.equal((await decide("confirmada",{previous:"revisar",version:refreshed.saved.version,
    choice:target.options[1].key})).status,409);
  await page.reload();
  await page.locator("nav button").nth(5).click();
  await page.getByText("Comparación con el correo").waitFor();
  assert.match(await page.locator("#detail").innerText(),/miniatura/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const selector = page.locator("#gospel-variant");
  assert.equal(await selector.inputValue(),update.recommended);
  const preview = page.locator("#detail dd").filter({has:selector});
  assert.equal(await preview.locator("img").getAttribute("src"),card.image);
  await selector.selectOption(alternate.detail);
  assert.equal(await preview.locator("img").getAttribute("src"),alternate.image);
  assert.match(await preview.innerText(),/Solemnidad de la Navidad/);
  assert.equal(await page.locator(".comparison img").nth(1).getAttribute("src"),card.image);
  await page.click("#confirm");
  assert.match(await page.locator("#selection").innerText(),/Nombre actualizado/);
  assert.equal((await decide("confirmada",{previous:"revisar",version:"anterior"})).status,409);
  await page.locator("#selection .editor-title").fill("Fiesta de prueba corregida");
  const accepted = page.waitForResponse(r=>r.url().endsWith("/api/decision"));
  await page.click("#approve");
  assert.equal((await accepted).status(),200);
  await page.locator("#result").getByText("En cola para crear").waitFor();
  assert.equal(await row.getAttribute("data-status"),"building");
  assert.notEqual(await row.evaluate(r=>getComputedStyle(r).borderBottomColor),checkingColor);
  const confirmed = await (await send("/api/tomar",{ticket:latest(),protocol:2})).json();
  assert.equal(confirmed.days[0].title,"Fiesta de prueba corregida");
  assert.equal(confirmed.days[0].verifyOnly,false);
  assert.equal(confirmed.days[0].saint.name,update.saint.name);
  assert.equal(confirmed.days[0].gospel.image,alternate.image);
  assert.equal(confirmed.days[0].gospel.detail,alternate.detail);
  const retry = {ticket:latest(), protocol:2};
  assert.equal((await send("/api/relevo",retry)).status,200);
  const second = await (await send("/api/tomar",{...retry,backup:true})).json();
  assert.deepEqual(second,confirmed);
  assert.equal((await send("/api/resultado",{...retry,backup:true,date:item.date,
    result:"no_verificado",phase:"conexion"})).status,200);
  await page.reload();
  await page.locator("nav button").nth(5).click();
  assert.match(await page.locator("#detail").innerText(),/segunda máquina.*no se envió el alta/);
  assert.equal(await page.locator("#refresh").isEnabled(),true);
  assert.equal(await page.locator("#confirm").isEnabled(),false);
  // Reopen an already existing date twice, plus a verified creation and an occupied email date.
  let repeats=0;
  for (const index of [4,4,0,0,0,1]) {
    await page.reload();
    await page.locator("nav button").nth(index).click();
    assert.equal(await page.locator("#confirm").isVisible(),false);
    assert.equal(await page.locator("#refresh").isEnabled(),true);
    await page.click("#refresh");
    await page.locator("#result").getByText("En cola para verificar").waitFor();
    const ticket = latest();
    const task = (await (await send("/api/tomar",{ticket,protocol:2})).json()).days[0];
    assert.equal(task.date,data.days[index].date);
    assert.equal(task.readExisting,true);
    assert.equal(task.verifyOnly,true);
    assert.equal(task.gospel,undefined);
    const same = index===0 && ++repeats===3;
    const result = {ticket,date:task.date,result:"existente",observed:same ? {
      title:items[0].title,author:days[0].author,color:days[0].color,reflection:days[0].reflection,
      gospel:days[0].options[0].reference,saint:days[0].saint.name
    } : {title:"Consulta "+index}};
    assert.equal((await send("/api/resultado",{...result,result:"creado_verificado",observed:{}})).status,409);
    assert.equal((await send("/api/resultado",result)).status,200);
    const observed = (await view()).days[index].saved;
    assert.equal(observed.observed.title,result.observed.title);
    await page.reload();
    await page.locator("nav button").nth(index).click();
    const detail = page.locator("#detail");
    assert.equal(await detail.locator("select,.options,.card").count(),0);
    assert.match(await detail.innerText(),/Verificado el/);
    if (same) {
      assert.match(await detail.innerText(),/Coincide con lo confirmado/);
      assert.equal(await detail.locator(".warning").count(),0);
    } else if (index===0) {
      assert.ok((await detail.innerText()).includes("Último valor aprobado: "+items[0].title));
      assert.equal(await detail.locator(".warning").count(),1);
    } else assert.match(await detail.innerText(),/Sin confirmación original para comparar/);
    assert.equal((await post("/api/decision",editor,{run,state:"confirmada",publish:true,
      items:[{date:task.date,choice:observed.choice,previous:observed.state,version:observed.version}]})).status,409);
  }
  const single = data.days[3];
  const lookup = {date:single.date,choice:single.options[0].key,previous:""};
  assert.equal((await post("/api/decision",editor,{run,items:[lookup],state:"verificar",publish:false})).status,200);
  assert.equal((await send("/api/tomar",{ticket:latest(),protocol:2})).status,200);
  const untagged = {...update,recommended:"",gospel:{...update.gospel,reference:"Juan 1,1-18"}};
  assert.equal((await send("/api/resultado",{ticket:latest(),date:single.date,
    result:"ficha_no_coincide",update:untagged})).status,200);
  await page.reload();
  await page.locator("nav button").nth(3).click();
  assert.equal(await selector.inputValue(),"");
  assert.equal(await page.locator("#confirm").isDisabled(),true);
  await selector.selectOption(alternate.detail);
  assert.equal(await page.locator("#confirm").isEnabled(),true);
  const other = data.days[6];
  const newItem = {date:other.date,choice:other.options[0].key,previous:""};
  assert.equal((await post("/api/decision",editor,{...body,items:[newItem],publish:true})).status,200);
  assert.equal((await send("/api/tomar",{ticket:latest(),protocol:2})).status,200);
  assert.equal((await send("/api/resultado",{ticket:latest(),date:other.date,
    result:"guardado_no_confirmado"})).status,200);
  await page.reload();
  await page.locator("nav button").last().click();
  assert.equal(await page.locator("#refresh").isVisible(),true);
  assert.equal(await page.locator("#refresh").isEnabled(),true);
  assert.equal(await page.locator("#confirm").isDisabled(),true);
  await page.click("#refresh");
  await page.locator("#result").getByText("En cola para verificar").waitFor();
  assert.equal((await (await send("/api/tomar",{ticket:latest(),protocol:2})).json()).days[0].verifyOnly,true);
  assert.equal((await send("/api/resultado",{ticket:latest(),date:other.date,result:"existente",observed:{}})).status,200);

  await page.reload();
  await page.locator("nav button").first().click();
  await page.click("#edit-day",{timeout:3000});
  await page.locator("#result").getByText("En cola para verificar").waitFor({timeout:3500});
  const prepTicket=latest();
  const prep=(await (await send("/api/tomar",{ticket:prepTicket,protocol:2})).json()).days[0];
  assert.equal(prep.verifyOnly,true);
  assert.equal(prep.edit,"preparar");
  assert.equal(prep.expectedGospel,days[0].citation);
  assert.ok(prep.expectedSaints.includes(days[0].saint.name));
  const observedEdit={title:items[0].title,author:days[0].author,color:days[0].color,reflection:days[0].reflection,
    gospel:days[0].options[0].reference,saint:days[0].saint.name};
  const record="10000000-0000-4000-8000-000000000001";
  assert.equal((await send("/api/resultado",{ticket:prepTicket,date:prep.date,result:"existente",observed:observedEdit,
    refHash:"a".repeat(64),canSwap:true,saintPreviews:[{...update.saint,name:observedEdit.saint,detail:"/espiritualidad/santos/20"},
      {...update.saint,name:"Otro santo",detail:"/espiritualidad/santos/21"}],
    previews:[{...update.gospel,reference:observedEdit.gospel},alternate],record})).status,200);
  await page.reload();
  await page.locator("nav button").first().click();
  const form=page.locator(".correction");
  await form.getByLabel("Autor",{exact:true}).fill("Otro autor",{timeout:3500});
  await form.getByText("Revisar cambios").click();
  assert.ok(await form.getByText("Confirmar corrección").isVisible());
  await form.getByLabel(/Comparar evangelios/).selectOption(alternate.detail,{timeout:3000});
  assert.equal(await form.locator("img").first().getAttribute("src"),alternate.image);
  await form.locator("select").last().selectOption("/espiritualidad/santos/21");
  assert.ok(await form.getByText("Otro santo",{exact:true}).last().isVisible());
  await form.getByText("Revisar cambios").click();
  assert.equal(await form.getByText("Confirmar corrección").count(),0);
  await form.getByText("Cancelar").click();
  assert.equal(latest(),prepTicket);
  await page.click("#edit-day");
  await form.locator("select").first().selectOption("Blanco",{timeout:3000});
  await form.getByText("Revisar cambios").click();
  await form.getByText("Confirmar corrección").click();
  await page.locator("#result").getByText("En cola para corregir").waitFor({timeout:3000});
  const editTicket=latest();
  const correctionTask=(await (await send("/api/tomar",{ticket:editTicket,protocol:2})).json()).days[0];
  assert.deepEqual(correctionTask.patch,{color:"Blanco"});
  assert.equal(correctionTask.verifyOnly,false);
  assert.equal((await send("/api/resultado",{ticket:editTicket,date:prep.date,result:"existente",
    observed:{...observedEdit,color:"Blanco"},record,applied:true})).status,200);
  assert.equal((await view()).days[0].approved.color,"Blanco");
  const replacement = sample(new Date(),"102");
  replacement.days[0].title = "Otro título del correo";
  replacement.days[0].calendar = {...replacement.days[1].calendar};
  assert.equal((await post("/api/semana",machine,{...replacement,replaces:run})).status,201);
  assert.equal((await post("/api/destinatario",machine,recipient("102"))).status,201);
  const refreshedWeek = await (await get(review("102"),editor)).json();
  assert.equal(refreshedWeek.days[0].approved.title,items[0].title);
  assert.equal(refreshedWeek.days[4].approved,undefined);
});

test("OAuth: identidad, origen, caducidad y retorno solo a la revisión solicitada", async t => {
  const {get, post, origin, begin, dispatch, editor, github, sign} = await harness(t);
  const access = await get("/?revision=109");
  const page = await access.text();
  assert.match(page,/href="\/auth\/login\?revision=109"/);
  assert.doesNotMatch(page,/cliente\.js|__Host-|client_secret/);
  assert.equal((await get("/auth/login?revision=https://example.org")).status,400);
  assert.equal((await get(review("101"), await sign("github:42","-1s"))).status,403);
  assert.equal((await get(review("101"), editor + "; " + editor)).status,403);
  assert.equal((await get(review("101"), editor.slice(0,-4))).status,403);
  const flow = await begin("109");
  const calls = github.calls.length;
  for (const [path, cookie] of [[flow.path, ""], [flow.path + "wrong", flow.cookie],
    [flow.path + "&state=other", flow.cookie], [flow.path + "&error=access_denied", flow.cookie]]) {
    assert.equal((await get(path,cookie)).status,403);
  }
  assert.equal(github.calls.length,calls);
  const expired = await get(flow.path.replace("code=ok","code=expired"),flow.cookie);
  assert.equal(expired.status,403);
  assert.match(await expired.text(),/ya se usó.*auth\/login\?revision=109/);
  const stale = await get(flow.path,editor);
  assert.equal(stale.status,403);
  assert.equal(stale.headers.has("set-cookie"),false);
  assert.match(await stale.text(),/una sola pestaña/);
  github.id = 43;
  const denied = await get(flow.path,flow.cookie);
  assert.equal(denied.status,403);
  assert.match(await denied.text(),/no es la autorizada/);
  github.id = 42;
  github.scope = "repo";
  assert.equal((await get(flow.path,flow.cookie)).status,403);
  github.scope = "";
  const allowed = await get(flow.path + "&next=https://example.org",flow.cookie);
  assert.equal(allowed.status,303);
  assert.equal(allowed.headers.get("location"),"/?revision=109");
  assert.doesNotMatch(allowed.headers.get("set-cookie"),/one-use/);
  assert.equal((await post("/auth/logout",editor,{},"https://example.org")).status,403);
  const out = await dispatch("/auth/logout",{method:"POST", headers:{Origin:origin,Cookie:editor}});
  assert.equal(out.headers.getSetCookie().filter(v => v.endsWith("Max-Age=0")).length,2);
});

test("el piloto separa la muestra anterior de la semana real y no permite reemplazarla", async t => {
  const {get, post, editor, machine} = await harness(t, {REVISION_SAMPLE_RUN:"999"});
  const week = sample(new Date());
  assert.equal((await post("/api/semana",machine,week)).status,201);
  assert.equal((await post("/api/destinatario",machine,recipient(week.run))).status,201);
  assert.equal((await post("/api/semana",machine,{...week,run:"999"})).status,409);
  assert.equal((await get(review("999"),editor)).status,410);
  assert.equal((await get(review(week.run))).status,403);
  assert.equal((await get(review(week.run),editor)).status,200);
  assert.equal((await post("/api/decision",editor,{run:week.run,state:"pendiente",
    items:[{date:week.days[0].date,choice:"",previous:""}]})).status,200);
  assert.equal((await (await get(review(week.run),editor)).json()).days[0].saved.state,"pendiente");
});

test("la bandeja diaria no hereda decisiones ni números de revisión de las dos bandejas piloto", async t => {
  const {get, post, editor, machine, reconfigure} = await harness(t);
  async function load(run) {
    const week = sample(new Date(),run);
    assert.equal((await post("/api/semana",machine,week)).status,201);
    assert.equal((await post("/api/destinatario",machine,recipient(run))).status,201);
    assert.equal((await post("/api/decision",editor,{run,state:"pendiente",
      items:[{date:week.days[0].date,choice:"",previous:""}]})).status,200);
  }
  await load("999");
  await reconfigure({REVISION_SAMPLE_RUN:"999"});
  await load("888");
  for (const id of ["999","888"]) assert.equal((await get(review(id),editor)).status,200);
  const config = JSON.parse(readFileSync("wrangler.jsonc","utf8")).env.diaria;
  assert.deepEqual(config.triggers.crons,[]);
  assert.equal(config.preview_urls,false);
  await reconfigure(config.vars);
  for (const id of ["999","888"]) assert.equal((await get(review(id),editor)).status,410);
  const week = sample(new Date());
  assert.equal((await post("/api/semana",machine,week)).status,201);
  assert.equal((await post("/api/destinatario",machine,recipient(week.run))).status,201);
  const response = await get(review(week.run),editor);
  assert.equal(response.status,200);
  assert.ok((await response.json()).days.every(day => !day.saved));
  assert.equal((await post("/api/semana",machine,week)).status,409);
});

test("entrega firmada: rechazar modificaciones, rutas distintas y firmas antiguas o futuras", async t => {
  const {dispatch, signature, get} = await harness(t);
  const path = "/api/semana";
  const body = JSON.stringify(sample(new Date()));
  const now = Math.floor(Date.now()/1000);
  const truncated = body.slice(0,-1);
  const invalid = await dispatch(path, {method:"POST",body:truncated,
    headers:{"Content-Type":"application/json",...signature(path,truncated)}});
  assert.equal(invalid.status,400);
  for (const signed of [signature(path,body+" "), signature("/api/destinatario",body),
    signature(path,body,now - 121), signature(path,body,now + 145), {"Cf-Access-Jwt-Assertion":"anterior"}]) {
    const response = await dispatch(path, {method:"POST",body,headers:{"Content-Type":"application/json",...signed}});
    assert.equal(response.status,403);
  }
  assert.equal((await get(review("101"))).status,403);
});

test("Worker privado: entrega, vista móvil y escritorio, confirmación única y actualización", async t => {
  const {get, post, origin, connect, editor, machine, sign} = await harness(t);
  const data = sample(new Date());
  const send = (token, batch) => post("/api/semana", token, batch);
  assert.equal((await get(review("100"), "__Host-revision=no-valido")).status, 403);
  assert.equal((await get(review("100"), await sign("github:43"))).status, 403);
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
  assert.equal((await bind(machine, recipient("100"))).status, 409);
  const other = await sign("github:43");
  assert.equal((await get(review("100"), other)).status, 403);
  const delivered = await (await get(review("100"), editor)).json();
  assert.equal("recipient" in delivered, false);
  assert.equal(delivered.days[0].options[0].reference, "Lucas 1, 26-38 - Adviento");
  assert.deepEqual(delivered.days.map(d => d.ready), [true,false,false,false,false,false,false]);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await connect(page);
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
  data.days[0].options[0].detail = "/espiritualidad/evangelios/12";
  data.days[0].saint.image = image;
  data.days[0].saint.detail = "/espiritualidad/santos/47";
  data.days[0].aci = [{ name:"Santo Domingo de Silos", path:"/santo/3/santo-domingo-de-silos" }];
  data.days[2].seasonal = false;
  data.days[2].saint = data.days[0].saint;
  data.days[2].reasons = [];
  data.days[2].options = [
    { ...data.days[0].options[0], reference:"Lucas 1,26-38" },
    { ...data.days[0].options[0], reference:"Lucas 1, 26-38", key:"c".repeat(64), name:"<script>ejemplo</script>",
      detail:"/espiritualidad/evangelios/13" },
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
  assert.deepEqual(await page.locator("#detail a").evaluateAll(links => links.map(a => a.href)), [
    "https://web-ordo-colombiano.cec.org.co/liturgico",
    "https://admin.diocesisdeneiva.org/espiritualidad/evangelios/12",
    "https://admin.diocesisdeneiva.org/espiritualidad/santos/47",
    "https://www.aciprensa.com/santo/3/santo-domingo-de-silos",
  ]);
  assert.equal(await page.locator('#detail a:not([target="_blank"][rel~="noreferrer"][rel~="noopener"])').count(), 0);
  await page.locator("nav button").nth(3).click();
  assert.equal(await page.locator('#detail a[href$="/espiritualidad/evangelios"]').count(), 1);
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
  assert.equal(await page.locator(".options label a").count(), 0);
  assert.equal(await page.locator(".options a").nth(1).getAttribute("href"),
    "https://admin.diocesisdeneiva.org/espiritualidad/evangelios/13");
  await page.locator("input[type=radio]").nth(1).click();
  await page.setViewportSize({width:1200,height:900});
  const pair = await page.locator("#detail dl .card").evaluateAll(cards => cards.map(c=>c.closest("dl>div").offsetTop));
  assert.equal(pair.length,2);
  assert.equal(pair[0],pair[1]);
  assert.equal(await page.locator("nav .day").nth(1).locator(".status").isVisible(),true);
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
  const {get, post, auth, editor, machine, origin, dispatch} = await harness(t);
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
                       ORDO_CORREO="diario", ORDO_TURNO="0630", REVISION_DELIVERY_KEY="a" * 64,
                       REVISION_ORIGIN="https://revision.example.org",
                       ALARMA_EMAIL_TO="Editor@example.org", AVISO=json.dumps(dict(
                           text="Informe ficticio", week=week, verified=[d["date"] for d in batch["days"]])))
client = Mock()
client.open.return_value = io.BytesIO(b"vinculado")
client.open.return_value.status = 201
bind_recipient(env, client)
transport = Mock()
deliver(env, date.fromisoformat(batch["base"]), transport)
print(json.dumps(dict(html=transport.call_args.kwargs["html"], text=transport.call_args.args[2],
                      binding=client.open.call_args.args[0].data.decode(),
                      headers=dict(client.open.call_args.args[0].header_items()))))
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
  assert.equal((await dispatch("/api/destinatario", {method:"POST",headers:mail.headers,body:mail.binding})).status,201);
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
    const response = await dispatch(path, init);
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
  await page.locator("input[type=radio]").nth(1).click();
  await page.check("#all");
  assert.equal(await marked(),4);
  await page.click("#change-gospel");
  await page.locator("input[type=radio]").first().click();
  assert.equal(await boxes.nth(3).isChecked(),false);
  await page.click("#change-gospel");
  await page.locator("input[type=radio]").nth(1).click();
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

test("comparar siete actualizaciones con 19 JPEG iniciales sin autorizar altas", async t => {
  const key = "d".repeat(64);
  const {get,post,editor,github,machine,dispatch,signature} = await harness(t,
    {REVISION_WRITE_KEY:key,ARMADO_HABILITADO:"1"},true);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const batch = await loadWeek(await browser.newPage());
  const items = batch.days.map((d,i)=>{
    d.saint.detail = "/espiritualidad/santos/" + (i+1);
    d.options.forEach((o,j)=>{o.detail="/espiritualidad/evangelios/"+(2*i+j+1);});
    for (const o of [d.saint,...d.options]) o.contentHash="a".repeat(64);
    return {date:d.date,previous:"",choice:d.options[0].key};
  });
  assert.equal((await post("/api/semana",machine,batch)).status,201);
  assert.equal((await post("/api/destinatario",machine,recipient(batch.run))).status,201);
  assert.equal((await post("/api/decision",editor,{run:batch.run,state:"verificar",items,publish:false})).status,200);
  const ticket = github.calls.find(url=>url.startsWith("https://orden.test/")).split("/").at(-1);
  const send = (path, fields) => {
    const body = JSON.stringify({ticket,run:"987",...fields});
    return dispatch(path,{method:"POST",body,headers:{"Content-Type":"application/json",
      ...signature(path,body,undefined,key)}});
  };
  const taken = await (await send("/api/tomar",{protocol:2})).json();
  assert.equal(taken.days.length,7);
  for (const d of taken.days) {
    assert.equal(d.verifyOnly,true);
    const card = (o,image) => ({image,contentHash:"b".repeat(64),name:o.name,reference:o.reference||""});
    assert.equal((await send("/api/resultado",{date:d.date,result:"ficha_no_coincide",
      update:{gospel:card(d.gospel,d.saint.image),saint:card(d.saint,d.gospel.image)}})).status,200);
  }
  const body = await (await get(review(batch.run),editor)).text();
  t.diagnostic("Comparación privada: "+Buffer.byteLength(body)+" bytes");
  assert.ok(JSON.parse(body).days.every(d=>d.saved.state==="revisar" && d.original.saint.image!==d.saint.image));
});

test("carga de prueba: 19 JPEG, selección y relectura de siete fechas", async t => {
  const {post, connect, machine, origin} = await harness(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:375,height:930}});
  await connect(page);
  page.setDefaultTimeout(6500);
  const batch = await loadWeek(page);
  const bytes = Buffer.byteLength(JSON.stringify(batch));
  t.diagnostic("Tamaño del lote: " + bytes + " bytes");
  assert.ok(bytes > 880000 && bytes <= 900000);
  assert.equal((await post("/api/semana", machine, batch)).status, 201);
  assert.equal((await post("/api/destinatario", machine, recipient(batch.run))).status, 201);
  await page.goto(origin + "/?revision=" + batch.run);
  for (let i=0; i<7; i++) {
    await page.locator("nav button").nth(i).click();
    await page.locator("article img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
    if (i < 5) await page.locator("input[type=radio]").last().click();
  }
  await page.check("#all");
  await page.click("#review");
  assert.equal(await page.locator("#selection img").count(), 14);
  await page.click("#approve");
  await page.getByText("7 de 7 fechas confirmadas", {exact:true}).waitFor();
  assert.equal(await page.locator("#all").isDisabled(), true);
  const exit = page.waitForResponse(r => r.url() === origin + "/auth/logout");
  await page.getByRole("button", {name:"Cerrar sesión"}).click();
  assert.equal((await exit).status(),200);
  await page.getByText(/Sesión cerrada/).waitFor();
  await page.goto(origin + "/?revision=" + batch.run);
  await page.getByRole("link", {name:"Entrar con GitHub"}).waitFor();
  assert.equal(await page.locator("nav button").count(),0);
  if (process.env.REVISION_SCREENSHOTS) {
    await page.screenshot({path:"../../output/playwright/entrada-github.png"});
  }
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

test("la revisión rechaza enlaces de otros sitios, edición y rutas de otra clase", () => {
  const now = new Date();
  for (const detail of ["//otro.test","/espiritualidad/evangelios/42/editar",
    "/espiritualidad/santos/42","/espiritualidad/evangelios/../42","/espiritualidad/evangelios/42?x=1"]) {
    const data = sample(now);
    data.days[0].options[0].detail = detail;
    assert.equal(accept(data,null,now),400);
  }
  const data = sample(now);
  data.days[0].aci = [{name:"Ejemplo",path:"//otro.test/santo/4/a"}];
  assert.equal(accept(data,null,now),400);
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

test("correcciones separadas, solo las fichas acreditadas y el titular de la propuesta",()=>{
  const now=new Date(), batch=sample(now), day=batch.days[0];
  day.calendar.day_observed=true;
  const observed={title:"Día",color:"Rojo",saint:"San José",gospel:"Juan 1, 1-18",author:"Autor",reflection:"Texto"};
  const previous={state:"verificar",edit:"preparar",actor:"titular",record:"id",result:"existente",observed,
    version:"abc",checkedAt:now.toISOString(),refHash:"a".repeat(64),canSwap:true,
    previews:[{detail:"ev",reference:"Juan 1, 1-18 - Navidad"}],saintPreviews:[{detail:"sa",name:"San Pedro"}]};
  const submit=(patch,detail,extra={})=>correction(batch,{state:"corregir",run:batch.run,publish:true,
    items:[{date:day.date,previous:"verificar",version:"abc",patch,detail}]},{...previous,...extra},"titular",now);
  assert.ok(submit({author:"Nuevo",reflection:"Nueva"}));
  assert.equal(submit({title:"Martes",author:"Nuevo"}),null);
  assert.equal(submit({reflection:"Nueva"},null,{refHash:null}),null);
  const gospel={gospel:previous.previews[0].reference};
  assert.equal(submit(gospel,"ev")[0].card.detail,"ev");
  assert.equal(submit(gospel,"ev",{canSwap:false}),null);
  assert.equal(submit(gospel,"otra"),null);
  assert.equal(submit({saint:"San Pedro"},"sa")[0].card.name,"San Pedro");
  assert.equal(submit({saint:"San Pablo"},"sa"),null);
  assert.equal(submit(gospel,"ev",{actor:"visitante"}),null);
  assert.equal(submit(gospel,"ev",{checkedAt:new Date(now-910000).toISOString()}),null);
});
