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

const day="2026-12-24";
stage="form";
if((await readDay(page,day)).status!=="faltante")throw Error();
const url=root+"/agregar?date="+day;
await page.goto(url); await page.waitForLoadState("networkidle");
if(page.url()!==url) throw Error();
const f=page.locator('main form');
const controls=await f.evaluate((el,day)=>({
 buttons:[...el.querySelectorAll('button[type=submit],button:not([type])')].map(e=>e.innerText.trim().slice(0,30)),
 date:el.querySelector('#dailyItemDate').value===day,
 editor:el.querySelector('[contenteditable=true]').className.slice(0,60),
 hidden:[...el.querySelectorAll('[type=hidden]')].map(e=>e.name.slice(0,45)),
 selects:[...el.querySelectorAll('input[role=combobox]')].map(e=>[e.labels.length,e.closest('label')!==null,Array.from({length:6},(_,i)=>{let p=e;for(let n=0;n<=i;n++)p=p?.parentElement;return p?.querySelectorAll('label').length})])
}),day);
console.log("INFO forma",JSON.stringify(controls));
for(let i=0;i<3;i++){
 stage="campo"+i; const box=f.getByRole('combobox').nth(i);
 await box.click();await page.waitForTimeout(350);
 const opts=page.getByRole("option");
 console.log("INFO op",i,JSON.stringify(await opts.evaluateAll((rows,i)=>({
 n:rows.length, match:rows.filter(n=>i===0?/Juan\s+1,\s*1-18/.test(n.textContent):i===1?/San Viator/i.test(n.textContent):/Morado/i.test(n.textContent)).map(n=>({literal:/^(?:Juan 1, ?1-18|San Viator|Morado)$/i.test(n.textContent.trim()),hasChild:n.children.length,spaced:n.textContent.includes(", "),len:n.textContent.length})),
 options:i===2?rows.map(n=>n.textContent.trim().slice(0,19)).slice(0,14):undefined,
 shape:rows[0]&&[...rows[0].attributes].map(a=>a.name), textSpans:rows[0]&&[...rows[0].children].map(c=>c.tagName)
 }),i)));
 await box.press("Escape");
}
stage="readback";
await page.goto(root);await page.waitForLoadState("networkidle");
await page.locator('main section').getByRole("button",{name:"18",exact:true}).first().click();
const links=await page.locator('main a[href]').evaluateAll(a=>a.map(x=>x.href));
for(const [kind,suffix] of [["gospel","/evangelios-y-santo/evangelium"],["saint","/evangelios-y-santo/sanctus"],["editor","/editar"]]){
 const href=links.find(s=>s.startsWith(root+"/")&&s.endsWith(suffix)&&/^[a-f0-9-]{36}$/.test(s.slice(root.length+1,-suffix.length)));
 if(!href)continue;
 await page.goto(href); if(page.url()!==href)continue;await page.waitForLoadState("networkidle");
 console.log("INFO read",kind,JSON.stringify(await page.locator("main").evaluate((m,kind)=>{
 const title=[...m.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(h=>/^(Evangelios actuales|Santo asignado)$/i.test(h.innerText.trim()));
 const r=title?.parentElement?.parentElement;
 const safeUrl=u=>u.replace(/[a-f0-9-]{16,}|\d+/gi,"_").split("?")[0];
 return {
 links:[...m.querySelectorAll('a[href]')].slice(0,8).map(a=>safeUrl(a.getAttribute("href"))).filter(s=>s.startsWith("/espiritualidad/dios-hoy")),
 structure:r&&[...r.querySelectorAll('a,button,form,input,h2,h3,h4,p,span')].slice(0,13).map(n=>[n.tagName,n.type||"",n.name||"",n.id?.length||0,n.textContent.length,n.value?.length||0,n.getAttribute("href")?.includes("/espiritualidad/")||false]),
 form:kind==="editor"&&[...m.querySelectorAll("input")].map(n=>[n.name,n.value.length])
 };
 },kind)));
}
} catch(e){console.log("INFO fallo",stage,e.name);process.exitCode=1;}finally{await browser.close();}
