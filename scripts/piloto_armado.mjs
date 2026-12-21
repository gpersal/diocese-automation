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
await loginPanelReadonly(page,s=>console.log("INFO etapa",s),2);
phase="read";
await ctx.routeWebSocket("**/*",s=>s.close());
const {observedDay,filterFreeDates,refreshCards,unchanged}=await import('./armado_confirmado.mjs');
const {readPanelIndex,readPreviewDetails}=await import('./panel_index_playwright.mjs');
const days=["22","23","24"].map(n=>({date:"2026-12-"+n,saint:{name:""}}));
stage="calendario";
const free=await filterFreeDates(page,days,async(d,r)=>{console.log("INFO",d.date,r);if(r!=="existente")throw Error()});
if(free.length)throw Error();
for(const d of days){
stage="lectura "+d.date;
const a=await observedDay(page,d);
console.log("INFO",d.date,"campos",Object.keys(a).join(","),"autor esperado",a.author===process.env.DIOCESIS_AUTHOR_NAME?.trim(),"reflexion visible",!!a.reflection);
if(Object.keys(a).length!==6) process.exitCode=1;
d.actual=a;
}
stage="catalogo";
const index=await readPanelIndex(page,{maxItems:10000,readAttempts:2});
console.log("INFO cobertura",index.coverage.evangelios.complete,index.coverage.santos.complete);
for(const d of days){
const g=index.evangelios.filter(r=>r.reference===d.actual.gospel);
const s=index.santos.filter(r=>r.name===d.actual.saint);
console.log("INFO",d.date,"coincidencias",g.length,s.length);
if(g.length!==1||s.length!==1){process.exitCode=1;continue}
d.gospel={detail:g[0].detail_path};d.saint={detail:s[0].detail_path};
}
const paths=days.flatMap(d=>[d.gospel?.detail,d.saint?.detail]).filter(Boolean);
for(let i=1;i<=2;i++){
stage="detalles "+i;
const data=structuredClone(index);
const p=await ctx.newPage();
await readPreviewDetails(p,data,paths); const {createHash}=await import("node:crypto");
for(const row of [...data.evangelios,...data.santos].filter(r=>paths.includes(r.detail_path))){
const title=(row.name||row.title).normalize("NFC").replace(/\s+/g," ").trim();
const onlyTitle=row.content_hash===createHash("sha256").update(title).digest("hex");
console.log("INFO solo_titulo",onlyTitle);
if(onlyTitle)process.exitCode=1;
}await p.close();
for(const d of days.filter(d=>d.gospel)){
const cards=refreshCards(d,data);
console.log("INFO",d.date,"pasada",i,"fichas",!!cards,"coincide",!!cards&&i===2&&unchanged(d,data));
if(!cards){process.exitCode=1;continue}
if(i===1){Object.assign(d.gospel,cards.gospel);Object.assign(d.saint,cards.saint)}
else for(const k of ["saint","gospel"]){
console.log("INFO",d.date,k,"imagen",d[k].image===cards[k].image,"texto",d[k].contentHash===cards[k].contentHash);
if(!unchanged(d,data))process.exitCode=1;
}
}
}
}catch{console.log("INFO fallo",stage);process.exitCode=1}finally{await browser.close()}
