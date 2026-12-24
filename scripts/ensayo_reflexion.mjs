// Offline rehearsal only. Never pass a captured request to the network.
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { formatReflection, observedDay } from "./armado_confirmado.mjs";
import { LOGIN_URL, loginPanelReadonly, installReadonlyGuard } from "./panel_manifest_probe.mjs";

function requireEvidence(ok) {
  if (!ok) throw Error("reflexion_no_verificada");
}

// Keep block attributes and every embed in place. Never flatten rich text.
export function replaceText(delta, previous, next) {
  requireEvidence(Array.isArray(delta?.ops) && previous?.trim() && next?.trim()===next &&
    next.length>0 && next.length<=3000 && !/[<>\r\n]/.test(next));
  const copy=structuredClone(delta);
  const matches=copy.ops.filter(op=>typeof op.insert==="string" &&
    (op.insert===previous || op.insert===previous+"\n"));
  requireEvidence(matches.length===1 && !matches[0].attributes?.link);
  matches[0].insert=next+matches[0].insert.slice(previous.length);
  return copy;
}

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
  const form=page.locator("main form");
  const editor=form.locator(".ql-editor[contenteditable=true]");
  const read=async()=>form.evaluate(node=>{
    const values=[];
    for (const input of node.querySelectorAll('input[type="hidden"]')) {
      try {
        const delta=JSON.parse(input.value);
        if(Array.isArray(delta?.ops)) values.push(delta);
      } catch { /* Unrelated form controls. */ }
    }
    return values;
  });
  console.log("Editor identificado",await form.evaluate(f=>[...f.querySelectorAll("input")].map(i=>[i.name,i.type,i.value.length>0])));
  const [delta,...other]=await read();
  console.log("estructura",delta?.ops.map(op=>[typeof op.insert,typeof op.insert==="string"?op.insert.length:Object.keys(op.insert),Object.keys(op.attributes||{})]));
  console.log("Delta",!!delta,other.length,delta?.ops.length);
  requireEvidence(delta && !other.length);
  const next=actual.reflection+" ensayo";
  const expected=replaceText(delta,actual.reflection,next);
  const author=actual.author+" ensayo";
  await context.setOffline(true);
  await page.route("**/*",route=>route.abort());
  requireEvidence(await page.evaluate(()=>!navigator.onLine));
  await form.locator("#dailyItemReflectionAuthor").fill(author);
  const selected=await editor.evaluate((node,text)=>{
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
    const nodes=[];
    while (walker.nextNode()) if (walker.currentNode.data===text) nodes.push(walker.currentNode);
    if (nodes.length!==1) return false;
    node.focus();
    const range=document.createRange();
    range.selectNodeContents(nodes[0]);
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return selection.toString()===text;
  },actual.reflection);
  requireEvidence(selected);
  await page.keyboard.insertText(next);
  await page.waitForFunction(text=>document.querySelector("main form .ql-editor")?.innerText.trim()===text,next,{timeout:3000});
  console.log("Texto en memoria, formato conservado",isDeepStrictEqual(await read(),[expected]));
  const captured=page.waitForRequest(r=>r.method()==="POST" && r.url()===url,{timeout:5000}).catch(()=>null);
  await form.getByRole("button",{name:"Editar reflexión",exact:true}).click({timeout:3500,noWaitAfter:true});
  const req=await captured;
  requireEvidence(req && req.headers()["next-action"] && req.postDataBuffer()?.length<64000);
  const data=await new Response(req.postDataBuffer(),{headers:{"Content-Type":req.headers()["content-type"]}}).formData();
  console.log("Solo nombres",Array.from(data.keys()).filter(k=>/^[a-zA-Z0-9_]{1,60}$/.test(k)));
  console.log("Identidades",Array.from(data.values()).map(v=>v===url.split("/").at(-2)?"ref":v===evidence.edit.split("/").at(-2)?"dia":"campo"));
  const ref=data.get("1_reflectionId");
  console.log("ref tipo",typeof ref,ref?.length,/^[a-f0-9-]{36}$/.test(ref),ref===url.split("/").at(-2),data.get("0")==='[null,"$K1"]');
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
    const evidence={};
    const actual=await observedDay(page,{date,saint:{name:""}},evidence);
    requireEvidence(evidence.edit && actual.gospel && actual.saint);
    for(const [section,name,control] of [["sanctus","San Agustin de Hipona","Agregar Santo"],["evangelium","Lucas 1, 57-66","Agregar Evangelio"],["evangelium",actual.gospel,"Eliminar Evangelio"],["sanctus",actual.saint,"Eliminar Santo"]]){
      const tab=await context.newPage();
      try {
        tab.setDefaultTimeout(6000);
        const target=evidence.edit.replace(/\/editar$/,"/evangelios-y-santo/"+section);
        await tab.goto(target,{waitUntil:"domcontentloaded"});
        const choice=tab.getByRole("button",{name,exact:true});
        const add=control==="Agregar Evangelio";
        await choice.waitFor();
        await tab.waitForLoadState("networkidle");
        if(add){
          await choice.click();
          await tab.getByRole("link",{name:control,exact:true}).click();
          await tab.locator("main form .ql-editor").waitFor();
          console.log("alta",await tab.locator("main form input").evaluateAll(xs=>xs.map(x=>[x.name,x.id,x.type])));
        }
        await context.setOffline(true);
        await tab.route("**/*",route=>route.abort());
        tab.on("dialog",dialog=>dialog.accept());
        const blocked=tab.waitForRequest(r=>r.method()==="POST",{timeout:10000}).catch(()=>null);
        if(add) {
          const form=tab.locator("main form");
          await form.locator('input[type=text]').first().fill(actual.author);
          await formatReflection(tab,form,{reflection:"Reflexión del día:"});
        }else if(control!=="Eliminar Santo")await choice.click();
        await tab.getByRole("button",{name:control,exact:true}).click();
        console.log(control,await tab.getByRole("dialog").count());
        const req=await blocked;
        console.log(section,!!req,req?.url()===target,req?.headers()["content-type"]?.split(";")[0]);
        if(req){
          const raw=req.postDataBuffer().toString();
          if(req.headers()["content-type"].includes("multipart")) {
            const data=await new Response(req.postDataBuffer(),{headers:{"Content-Type":req.headers()["content-type"]}}).formData();
            console.log(section,JSON.stringify([...data].map(([k,v])=>[k,typeof v==="string"?v.length:null])));
          }else {
            const shape=v=>Array.isArray(v)?v.map(shape):v && typeof v==="object"?Object.fromEntries(Object.entries(v).map(([k,a])=>[k,shape(a)])):
              typeof v==="string" && v.length===36 ? target.includes(v)?"day":"uuid":typeof v;
            console.log(section,JSON.stringify(shape(JSON.parse(raw))));
          }
        }
      } catch {console.log(control,"incompleto")} finally {await tab.close();await context.setOffline(false)}
    }
    console.log("Envío bloqueado. Campos comprobados:",await rehearse(page,date,async(p,d,e)=>{e.edit=evidence.edit;return actual}));
  } finally { await browser.close(); }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main(process.argv[2]).catch(()=>{ console.error("Ensayo incompleto; no se habilitaron escrituras."); process.exitCode=1; });
