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

stage="alta";
for (const date of ["2026-12-24","2026-12-22","2026-12-26"]){
  const d=await readDay(page,date);
  if(d.status!=="faltante") continue;
  const url=root+"/agregar?date="+date;
  await page.goto(url);
  if(page.url()!==url)throw Error();
  await inspect("alta");
  break;
}
stage="asociaciones";
await readDay(page,"2026-12-18").catch(()=>{});
if(page.url().endsWith("/sanctus")) await inspect("santo");
stage="editor";
await page.goto(root);await page.waitForLoadState("networkidle");
await page.locator('main section').getByRole("button",{name:"18",exact:true}).first().click();
const links=await page.locator('main a[href]').evaluateAll(a=>a.map(x=>x.href));
for(const [kind,suffix] of [["gospel","/evangelios-y-santo/evangelium"],["editor","/editar"]]){
 const href=links.find(s=>s.startsWith(root+"/")&&s.endsWith(suffix)&&/^[a-f0-9-]{36}$/.test(s.slice(root.length+1,-suffix.length)));
 if(!href)continue;
 await page.goto(href);if(page.url()===href)await inspect(kind);
}
} catch(e){console.log("INFO fallo",stage,e.name);process.exitCode=1;}finally{await browser.close();}
