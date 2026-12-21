import {chromium} from 'playwright';
import {installReadonlyGuard,loginPanelReadonly,LOGIN_URL} from './panel_manifest_probe.mjs';
import {probeLogin} from './alarma_panel.mjs';
import {readDay} from './alarma_asignaciones.mjs';
if(new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date())!=="2026-12-21")process.exit(1);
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
stage="calendar";
const before=await readDay(page,"2026-12-22");
console.log("INFO martes",before.status,"evangelios",before.gospel?.length,"santos",before.saint?.length,"cita",/1,\s*46-56/.test(before.gospel?.[0]));
console.log("INFO coincidencias",/^Lucas 1, ?46-56$/.test(before.gospel[0]),/^Santa Clotilde(?:,? Viuda)?$/i.test(before.saint[0]),"espacio",before.gospel[0]==="Lucas 1, 46-56");
stage="catalogo";
const {readPanelIndex}=await import('./panel_index_playwright.mjs');
const index=await readPanelIndex(page,{maxItems:10000,readAttempts:2});
const gospel=index.evangelios.filter(r=>/^Lucas 1, ?46-56$/.test(r.reference));
const saint=index.santos.filter(r=>/^Santa Clotilde(?:,? Viuda)?$/i.test(r.name));
console.log("INFO cotejo literal",index.coverage.evangelios.complete,index.coverage.santos.complete,gospel.length,saint.length,gospel[0]?.reference===before.gospel[0],saint[0]?.name===before.saint[0]);
}catch{console.log("INFO fallo",stage);process.exitCode=1}finally{await browser.close()}
