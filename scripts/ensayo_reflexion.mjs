// Offline rehearsal only. Never pass a captured request to the network.
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { observedDay } from "./armado_confirmado.mjs";
import { LOGIN_URL, loginPanelReadonly, installReadonlyGuard } from "./panel_manifest_probe.mjs";

function requireEvidence(ok) {
  if (!ok) throw Error("reflexion_no_verificada");
}

import { replaceText, readReflection, fingerprint, fillReflection, validateReflection } from "./correccion_reflexion.mjs";
export { replaceText };
export function inspectPayload(data,expected) {
  const fields=[...data.entries()];
  const deltas=fields.filter(([,value])=>{
    try { return isDeepStrictEqual(JSON.parse(value),expected.delta); }
    catch { return false; }
  });
  requireEvidence(deltas.length===1 && fields.filter(([,v])=>v===expected.author).length===1);
  requireEvidence(fields.every(([name,v])=>/^[a-zA-Z0-9_]+$/.test(name) && typeof v==="string"));
  return fields.map(([name])=>name).sort();
}

export async function rehearse(page,date,readDay=observedDay) {
  const context=page.context();
  const evidence={};
  const actual=await readDay(page,{date,saint:{name:""}},evidence);
  requireEvidence(evidence.edit && actual.author && actual.reflection && actual.gospel);
  const url=page.url();
  requireEvidence(url.startsWith(evidence.edit.replace(/\/editar$/, "/evangelios-y-santo/evangelium/reflexion/")) &&
    /\/[a-f0-9-]{36}\/editar$/i.test(url));
  if(readDay===observedDay) {
    console.log("Etapa: lectura"); const tab=await context.newPage(); tab.setDefaultTimeout(8000);
    const target=evidence.edit.replace(/\/editar$/,"/evangelios-y-santo/evangelium");
    await tab.goto(target,{waitUntil:"domcontentloaded"}); await tab.getByRole("button",{name:actual.gospel,exact:true}).waitFor(); await tab.waitForLoadState("networkidle"); console.log("Etapa: asociación");
    await context.setOffline(true);
    await tab.route("**/*",route=>route.abort());
    requireEvidence(await tab.evaluate(()=>!navigator.onLine));
    tab.on("dialog",d=>d.accept()); await tab.getByRole("button",{name:actual.gospel,exact:true}).click(); console.log("Etapa: selección");
    const capture=tab.waitForRequest(r=>r.method()==="POST" && r.url()===target,{timeout:5000}).catch(()=>null);
    await tab.getByRole("button",{name:"Eliminar Evangelio",exact:true}).click();
    const removal=await capture;
    if(removal){
      const data=await new Response(removal.postDataBuffer(),{headers:{"Content-Type":removal.headers()["content-type"]}}).formData();
      evidence.removal=data.get("1_dailyItemGospelReflectionId");
      console.log("Estructura",data.get("0")==='[null,"$K1"]',JSON.stringify([...data.keys()]));
    }
    console.log("Etapa: captura",!!removal); await tab.close();
  }
  console.log("Etapa: reflexión"); const snap=await readReflection(page,evidence.edit);
  const author=actual.author+" ensayo";
  const task={record:evidence.edit.split("/").at(-2),before:actual,refHash:fingerprint(snap),
    patch:{author,reflection:actual.reflection+" ensayo"}};
  if(readDay!==observedDay) await context.setOffline(true);
  await page.route("**/*",route=>route.abort());
  requireEvidence(await page.evaluate(()=>!navigator.onLine));
  const {button,delta:expected}=await fillReflection(page,task,evidence.edit);
  const captured=page.waitForRequest(r=>r.method()==="POST" && r.url()===url,{timeout:5000}).catch(()=>null);
  await button.click({timeout:3500,noWaitAfter:true});
  const req=await captured;
  requireEvidence(req && req.headers()["next-action"] && req.postDataBuffer()?.length<64000);
  const data=await new Response(req.postDataBuffer(),{headers:{"Content-Type":req.headers()["content-type"]}}).formData();
  if(readDay===observedDay) validateReflection(data,task,expected);
  if(readDay===observedDay){
    console.log("Identidad comprobada",evidence.removal===data.get("1_reflectionId"),evidence.removal===url.split("/").at(-2));
  }
  return inspectPayload(data,{author,delta:expected});
}

async function main(date) {
  requireEvidence(/^\d{4}-\d{2}-\d{2}$/.test(date));
  const remote=process.env.GITHUB_ACTIONS==="true";
  const browser=await chromium.launch({headless:remote});
  try {
    const context=await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block"});
    let phase="login";
    await installReadonlyGuard(context,()=>phase);
    await context.routeWebSocket("**/*",s=>s.close());
    const login=await context.newPage();
    if (remote) await loginPanelReadonly(login);
    else await login.goto(LOGIN_URL);
    if (!remote) await login.waitForURL(u=>u.origin===new URL(LOGIN_URL).origin && u.pathname==="/dashboard",{timeout:600000});
    phase="read";
    console.log("Acceso comprobado");
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    console.log("Envío bloqueado. Campos comprobados:",await rehearse(page,date));
  } finally { await browser.close(); }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main(process.argv[2]).catch(e=>{ console.error(e.name,e.stack?.match(/ensayo_reflexion.mjs:\d+/)?.[0]); console.error("Ensayo incompleto; no se habilitaron escrituras."); process.exitCode=1; });
