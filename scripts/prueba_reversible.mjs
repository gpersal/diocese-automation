import {chromium} from "playwright";
import {observedDay,editForm,submit,literalButton,open,reflectionDelta,formatReflection,editPayload,validateLink} from "./armado_prueba.mjs";
import {installReadonlyGuard,loginPanelReadonly} from "./panel_manifest_probe.mjs";
import {readReflection,replaceText,fingerprint} from "./correccion_reflexion.mjs";
import {readDay} from "./alarma_asignaciones.mjs";
import assert from "node:assert/strict";
const date="2026-12-01";
const base=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date());
assert.equal(base,"2026-12-24");
assert.equal(process.env.GITHUB_RUN_NUMBER,"4");
assert.equal(process.env.GITHUB_RUN_ATTEMPT,"1");
const browser=await chromium.launch();
try {
 const context=await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block"});
 let phase="login";
 await installReadonlyGuard(context,()=>phase);
 await context.routeWebSocket("**/*",s=>s.close());
 const page=await context.newPage();page.setDefaultTimeout(12000);
 await loginPanelReadonly(page);phase="read";
 const day={date,saint:{name:""},edit:"corregir"};
 async function get(){
   for(let i=0;i<3;i++)try {
    const e={},a=await observedDay(page,day,e);
    assert(a.author&&a.saint&&a.gospel&&a.reflection&&e.refHash);
    const r=await readReflection(page,e.edit);
    return {a,hash:e.refHash,edit:e.edit,delta:r.delta,url:r.url};
   }catch(err){if(i===2)throw err}
 }
 const original=await get();
 const {a,edit,delta}=original;
 const record=edit.split("/").at(-2);
 assert(!a.gospel.includes(" · ") && a.saint.includes("Carlos"));
 assert(/^Reflexión del día:?$/i.test(a.reflection) && a.author.includes("Merchan") && a.formatted);
 const task={...day,record,before:a,refHash:original.hash};
 console.log("PRUEBA inicio",date,"formato",a.formatted,"video",delta.ops.some(o=>o.insert?.video));
 async function round(name,patch,card,back){
   const initial=await get();
   assert.deepEqual(initial,original);
   const state={};
   const expected=patch.reflection?replaceText(delta,a.reflection,patch.reflection):delta;
   try{
    await editForm(page,{...task,patch,card},edit,base,state);
   }catch(e){console.log("INCIDENCIA envío",name,e.name)}
   let changed=false;
   try {
    const now=await get();
    changed=Object.entries(patch).every(([k,v])=>now.a[k]===v);
    console.log("PRUEBA",name,"envío",!!state.sent,"acuse",!!state.ack,"persistencia",changed);
    if(changed) {assert.deepEqual(now.a,{...a,...patch});assert.deepEqual(now.delta,expected)}
   } finally {
    const now=await get();
    assert.equal(now.edit,edit);assert.equal(now.url,original.url);
    const restore={};
    for(const [k,v] of Object.entries(patch)) if(now.a[k]===v)restore[k]=a[k];
    if(Object.keys(restore).length) {
      const restored={};
      await editForm(page,{...task,before:now.a,patch:restore,card:back,refHash:now.hash},edit,base,restored);
    }
    assert.deepEqual(await get(),original);
    console.log("RESTAURADO",name,"coincidencia íntegra");
   }
 }
 assert(a.author.startsWith("Monseñor "));
 await round("autor y reflexión",{author:a.author.replace("Merchan","Merchán"),reflection:a.reflection.endsWith(":")?"Reflexión del Día:":"Reflexión del día:"});

 const {readPanelIndex}=await import("./panel_index_playwright.mjs");
 const inventory=await readPanelIndex(page,{maxItems:10000,readAttempts:2});
 assert(inventory.coverage.santos.complete);
 const saint=name=>{
  const rows=inventory.santos.filter(r=>r.name===name);
  assert(rows.length===1 && rows[0].detail_path==="/espiritualidad/santos/"+rows[0].admin_id);
  return {name,detail:rows[0].detail_path};
 };
 const back=saint(a.saint);
 const alt=inventory.santos.find(r=>/^San Agust[ií]n de Hipona$/i.test(r.name) && r.name!==a.saint);
 assert(alt);
 const next=saint(alt.name);
 console.log("PRUEBA dos santos identificados");
 await round("santo",{saint:next.name},next,back);

 const citation="Lucas 1, 57-66";
 assert.notEqual(citation,a.gospel);
 const target=edit.replace(/\/editar$/,"/evangelios-y-santo/evangelium");
 const section=()=>page.getByText("Evangelios actuales",{exact:true}).locator("..");
 const go=async()=>{await open(page,target);await literalButton(section(),a.gospel)};
 const readExtra=async()=>{
   await go();
   const buttons=section().getByRole("button",{name:citation,exact:true});
   if(await buttons.count()===0)return null;
   await (await literalButton(section(),citation)).click();
   await page.getByText("Editar reflexión",{exact:true}).click();
   await page.locator("#dailyItemReflectionAuthor").waitFor();
   const item=await readReflection(page,edit);
   assert.notEqual(item.url,original.url);
   assert.equal(await item.form.locator("#dailyItemReflectionAuthor").inputValue(),a.author);
   assert.deepEqual(item.delta,reflectionDelta("Reflexión del día:"));
   return item.url.split("/").at(-2);
 };
 assert.deepEqual(await get(),original);
 assert.equal(await readExtra(),null);
 await (await literalButton(page,citation)).click();
 const dest=await page.getByRole("link",{name:"Agregar Evangelio",exact:true}).evaluate(a=>a.href);
 const gid=dest.split("/").at(-2);
 assert(/^[a-f0-9-]{36}$/i.test(gid) && dest===target+"/"+gid+"/agregar");
 await open(page,dest);
 const form=page.locator("main form");
 await form.locator("#dailyItemReflectionAuthor").fill(a.author);
 await formatReflection(page,form,{reflection:"Reflexión del día:"});
 const state={};
 try{
   await submit(page,form.getByRole("button",{name:"Agregar Evangelio",exact:true}),task,base,state,dest,async req=>{
     const data=await editPayload(req,dest,64000,["dailyItemId","dailyItemReflectionAuthor","dailyItemReflectionText","gospelId"]);
     assert.equal(data.get("1_dailyItemId"),record);
     assert.equal(data.get("1_gospelId"),gid);
     assert.equal(data.get("1_dailyItemReflectionAuthor"),a.author);
     assert.deepEqual(JSON.parse(data.get("1_dailyItemReflectionText")),reflectionDelta("Reflexión del día:"));
   });
   const both=await readDay(page,date,[a.saint]);
   console.log("PRUEBA evangelio",!!state.sent,!!state.ack,both.gospel.includes(a.gospel),both.gospel.includes(citation));
 }finally{
   if(state.sent){
    const extra=await readExtra();
    if(extra){
     await go();
     await (await literalButton(section(),citation)).click();
     const restore={};
     await submit(page,page.getByRole("button",{name:"Eliminar Evangelio",exact:true}),task,base,restore,target,req=>validateLink(req,target,task,extra));
     console.log("RESTAURACIÓN evangelio temporal",!!restore.sent,!!restore.ack);
    }
   }
   assert.deepEqual(await get(),original);
   console.log("RESTAURADO registro completo, asociación y formato originales");
 }
} catch(e){console.log("Detenido",e.name,e.stack?.match(/prueba_reversible.mjs:\d+/)?.[0]);process.exitCode=1}
finally{await browser.close()}

