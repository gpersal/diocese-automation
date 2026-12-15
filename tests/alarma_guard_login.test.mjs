import assert from "node:assert/strict";
import test from "node:test";
import { installReadonlyGuard, loginPanelReadonly, LOGIN_URL } from "../scripts/panel_manifest_probe.mjs";

const origin = new URL(LOGIN_URL).origin;
function fakeBrowser() {
  const events = [];
  const commands = [];
  const session = {
    on: (_, fn) => { session.respond = fn; },
    send: async (name, args) => { commands.push([name,args]); },
  };
  const context = {
    newCDPSession: async () => session,
    route: async (_, handler) => { context.intercept = handler; },
    routeWebSocket: async () => {},
  };
  const page = { context:()=>context, url:()=>LOGIN_URL, mainFrame:()=>page };
  const post = (path="/auth/login") => context.intercept({
    request:()=>({ url:()=>origin + path, method:()=>"POST", frame:()=>page }),
    abort:()=>false, continue:()=>true,
  });
  return { context, page, events, session, commands, post };
}

test("el navegador solo envía un POST para el acceso y nunca para edición", async () => {
  const { context, page, events, post, commands } = fakeBrowser();
  let phase = "login";
  await installReadonlyGuard(context, () => phase, e=>events.push(e), page);
  assert.equal(commands[0][0],"Fetch.enable");
  assert.ok(commands[0][1].patterns.every(item=>item.requestStage==="Response"));
  assert.equal(await post("/espiritualidad/dios-hoy/agregar"),false);
  assert.equal(await post("/api/auth/callback/credentials"),true);
  assert.equal(await post(),false);
  phase = "read";
  assert.equal(await post(),false);
  assert.deepEqual(events,["post_no_permitido","post_autorizado","post_repetido_bloqueado"]);
});

test("se bloquean respuestas que reenviarían el formulario o saldrían del panel", async () => {
  const {context,page,events,session,commands} = fakeBrowser();
  await installReadonlyGuard(context,()=>"login",e=>events.push(e),page);
  for (const [code, location, allow] of [[307,"/dashboard",false],[308,"/dashboard",false],
    [302,"https://example.org",false],[303,"/dashboard?email=privado",false],[303,"/dashboard",true],
    [302,"/dashboard",true],[401,"",true],[200,"",true],[undefined,"",false]]) {
    await session.respond({requestId:"fixture", request:{method:"POST",url:LOGIN_URL},
      responseStatusCode:code,responseHeaders:[{name:"Location",value:location}]});
    assert.equal(commands.at(-1)[0],allow ? "Fetch.continueRequest" : "Fetch.failRequest");
  }
  assert.doesNotMatch(JSON.stringify(events),/privado|example/);
});

test("sin protección de respuestas no se instala el envío por navegador", async () => {
  const {context,page} = fakeBrowser();
  context.newCDPSession = async () => { throw Error("sin soporte"); };
  await assert.rejects(installReadonlyGuard(context,()=>"login",()=>{},page),/sin soporte/);
  assert.equal(context.intercept,undefined);
});

test("un campo inválido impide el envío y deja una razón sin datos del formulario",async () => {
  const events = [];
  let submitted = false;
  const page = { url:()=>LOGIN_URL, goto:async()=>({status:()=>200}), waitForLoadState:async()=>{},
    evaluate:async()=>false, locator:()=>({waitFor:async()=>{},fill:async()=>{},pressSequentially:async()=>{},
      click:async()=>{submitted=true;}}) };
  await assert.rejects(loginPanelReadonly(page, e=>events.push(e), 1,
    { DIOCESIS_USERNAME:"fixture", DIOCESIS_PASSWORD:"fixture" }),/Formulario no apto/);
  assert.equal(submitted,false);
  assert.equal(events.at(-1),"formulario_invalido");
  assert.doesNotMatch(JSON.stringify(events),/fixture/);
});
