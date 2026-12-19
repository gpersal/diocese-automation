import {chromium} from 'playwright';
import {installReadonlyGuard,loginPanelReadonly,LOGIN_URL} from './panel_manifest_probe.mjs';
import {probeLogin} from './alarma_panel.mjs';
import {readDay} from './alarma_asignaciones.mjs';
if(new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date())!=="2026-12-19")process.exit(1);
const check=await probeLogin();
console.log("INFO sondeo",check.status,check.stage);
if(!check.ok)process.exit(1);
const browser=await chromium.launch();
let phase="login",stage="login";
try{
const ctx=await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block"});
await installReadonlyGuard(ctx,()=>phase);
const page=await ctx.newPage();
page.setDefaultTimeout(10000);
await loginPanelReadonly(page,()=>{},2);
phase="read";
const root=new URL(LOGIN_URL).origin+"/espiritualidad/dios-hoy";
async function inspect(type) {
  await page.waitForLoadState("networkidle").catch(()=>{});
  const elements=await page.locator("main").evaluate(main=>{
    const safe=s=>s&&/^[\p{L}\d .:_\-áéíóú*¿?]+$/u.test(s)&&s.length<=54&&!/\d{4}|[a-f\d]{7}|@/i.test(s)?s:"";
    const controls=[...main.querySelectorAll('form,input:not([type="hidden"]),textarea,[role=combobox],select,[contenteditable=true],button,label')].filter(n=>n.getClientRects().length);
    return {forms:main.querySelectorAll('form').length,groups:main.querySelectorAll('section').length,controls:controls.slice(0,34).map(el=>[el.localName,el.type, safe(el.name),safe(el.id),safe(el.placeholder),el.getAttribute("role"),el.getAttribute("contenteditable"),el.readOnly,el.disabled,el.form?"form":"",/^(agregar|guardar|cancelar|siguiente|crear|seleccion|asignar|actualizar|morad|verde|color|publicar|blanco|título|fecha|autor|reflexión|evangelio del día|santo del día|buscar)/i.test(el.innerText?.trim())?safe(el.innerText.trim()):""] .filter(Boolean)),counts:controls.length};
  });
  console.log("INFO",type,JSON.stringify(elements));
}

stage="yaExiste";
const evidence={};
try{
 const old=await readDay(page,"2026-12-19",[],{evidence});
 if(old.status==="presente" && evidence.edit){
 await page.goto(evidence.edit);await inspect("editar");
 await page.goto(evidence.edit.replace(/\/editar$/, "/evangelios-y-santo/evangelium")); 
 const h=page.getByText("Evangelios actuales",{exact:true});
 await h.waitFor({timeout:3000});
 const entry=h.locator("..").getByRole("button").first();
 await entry.click({timeout:2500});
 await page.getByText("Editar reflexión",{exact:true}).click({timeout:2500});
 await inspect("reflexion");
 }
}catch(e){console.log("INFO anterior",!!evidence.edit,e.name);}
const day="2026-12-24";
stage="form";
if((await readDay(page,day)).status!=="faltante")throw Error();
const url=root+"/agregar?date="+day;
await page.goto(url); await page.waitForLoadState("networkidle");
if(page.url()!==url) throw Error();
const f=page.locator('main form');
const labels=["Lucas 1, 67-79","San Viator","Morado"];
for(let i=0;i<3;i++){
 stage="campo"+i;const box=f.getByRole('combobox').nth(i);await box.click();
 const opts=page.getByRole("option");await opts.first().waitFor();
 const values=await opts.evaluateAll(os=>os.map(o=>o.textContent));
 const wanted=values.findIndex(s=>s.trim()===labels[i]);
 if(i===0)console.log("INFO variantes",JSON.stringify(values.filter(s=>/^Juan\s+1\s*,\s*1\s*[-–]\s*18/i.test(s.trim())).map(t=>[t.length,t.replace(/[^ ,\-\d]/g,"x").slice(0,19)])));
 console.log("INFO option",i,values.length,wanted>=0);
 if(wanted<0) {await box.press("Escape");continue;}
 await opts.nth(wanted).click();
 console.log("INFO selected",i,JSON.stringify(await box.evaluate((n,want)=>{
 let parent=n;for(let j=0;j<6;j++)parent=parent.parentElement;
 return [parent.querySelector("label")?.textContent?.slice(0,20),[...parent.querySelectorAll('*')].filter(c=>c.textContent===want).map(c=>[c.localName,c.className.slice(0,55)]),[...parent.querySelectorAll('input')].map(c=>[c.type,c.name,c.value.length])];},labels[i])));
}
stage="relleno";
await f.locator("#dailyItemTitle").fill("Jueves de la IV semana de Adviento");
await f.locator("#dailyItemReflectionAuthor").fill("Monseñor Autor Ejemplo");
await f.locator(".ql-editor").click();await page.keyboard.insertText("Reflexión del día:");await page.waitForTimeout(400);
console.log("INFO json",JSON.stringify(await f.evaluate(el=>[...el.querySelectorAll('input[type=hidden]')].map(n=>[n.name,n.value.length,n.value.includes('Reflexión del día:')]))));
stage="aislado";
// No outbound requests at any point in this stage. Observe only field presence.
await ctx.setOffline(true);
await page.route("**/*",async route=>{
 const req=route.request();const u=new URL(req.url());const data=req.postData()||"";
 if(req.method()==="POST"){
const fd=await new Response(req.postDataBuffer(),{headers:{"content-type":req.headers()["content-type"]}}).formData();
console.log("INFO forma",JSON.stringify(Array.from(fd,([k,v])=>[k,k.endsWith("ReflectionText")?v.replace(/[^<>{}:,\[\]" ]/g,"x").slice(0,200):v.length,/^[0-9a-f-]{36}$/.test(v), v.includes("Reflexión del día:")])));
}
if(req.method()==="POST")console.log("INFO local",JSON.stringify([u.origin===new URL(url).origin,u.pathname.replace(/[a-f0-9-]{10,}/g,"_").slice(0,59),u.search===new URL(url).search,!!req.headers()["next-action"],req.headers()['content-type']?.split(";")[0],["dailyItemDate","dailyItemTitle","editorContent","editorDeltaContent","Reflexión del día:","dailyItemReflectionAuthor"].map(n=>data.includes(n)),[...data.matchAll(/name="([a-zA-Z0-9_]+)"/g)].map(m=>m[1].replace(/[a-f0-9]{8,}/gi,"_").slice(0,55)).slice(0,28)]));
 await route.abort();
});
await f.getByRole("button",{name:"Agregar día",exact:true}).click({timeout:3500,noWaitAfter:true}).catch(()=>{});await page.waitForTimeout(1400);
} catch(e){console.log("INFO fallo",stage,e.name);process.exitCode=1;}finally{await browser.close();}
