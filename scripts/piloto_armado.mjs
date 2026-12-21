import {chromium} from 'playwright';
import {installReadonlyGuard,loginPanelReadonly,LOGIN_URL} from './panel_manifest_probe.mjs';
import {probeLogin} from './alarma_panel.mjs';
import {readDay} from './alarma_asignaciones.mjs';
if(new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date())!=="2026-12-21")process.exit(1);
const check=await probeLogin();
console.log("INFO sondeo",check.status,check.stage);
if(!check.ok && !check.retry)process.exit(1);
const browser=await chromium.launch();
let phase="login",stage="login";
try{
const ctx=await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block"});
await installReadonlyGuard(ctx,()=>phase);
const page=await ctx.newPage();
page.setDefaultTimeout(10000);
await loginPanelReadonly(page,()=>{},2);
phase="read";
const inspect=async(date,scope)=>{
const tags=await page.evaluate(()=>{
 const visible = document.body.innerText.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
 return {creador:/cread[oa] por|registrad[oa] por|usuario creador|creador:|ingresad[oa] por|agregad[oa] por/.test(visible),
 publicador:/publicad[oa] por|usuario publicador|publicador:/.test(visible),
 modificador:/actualizad[oa] por|editad[oa] por|modificad[oa] por/.test(visible),
 historial:/historial|auditoria|bitacora|registro de actividad|registro de cambios/.test(visible),
 autor:/autor/.test(visible),usuario:/usuario/.test(document.querySelector("main")?.innerText.toLowerCase()||"")};
});
console.log("INFO",date,scope,JSON.stringify(tags));
};
for(const date of ["2026-12-22","2026-12-23","2026-12-24"]){
 stage=date;
 const evidence={};
 const day=await readDay(page,date,[],{evidence});
 if(day.status!=="presente"||!evidence.edit)throw Error();
 await inspect(date,"asignaciones");
 for (const [scope,url] of [["calendario",new URL(LOGIN_URL).origin+"/espiritualidad/dios-hoy"],["dia",evidence.edit],["evangelio",evidence.edit.replace(/\/editar$/,"/evangelios-y-santo/evangelium")]]){
 const response=await page.goto(url,{waitUntil:"domcontentloaded"});
 if(!response.ok()||page.url()!==url)throw Error();
 await page.waitForLoadState("networkidle");
 if(scope==="dia"&&await page.locator("#dailyItemDate").inputValue()!==date)throw Error();
 await inspect(date,scope);
 }
}
}catch{console.log("INFO fallo",stage);process.exitCode=1}finally{await browser.close()}
