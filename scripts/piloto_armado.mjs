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
const root=new URL(LOGIN_URL).origin+"/espiritualidad/dios-hoy";
const {fill,validatePost}=await import('./armado_confirmado.mjs');
const day={date:"2026-12-24",title:"Jueves de la IV semana de Adviento",author:"Monseñor Ejemplo",color:"Morado",reflection:"Reflexión del día:",gospel:{reference:"Lucas 1, 67-79"},saint:{name:"San Viator"}};
stage="libre";
if((await readDay(page,day.date)).status!=="faltante")throw Error();
stage="nombres";
await page.goto(root+"/agregar?date="+day.date);await page.waitForLoadState("networkidle");
for(let i=0;i<2;i++){
const box=page.locator("main form").getByRole("combobox").nth(i);await box.click();
const opts=page.getByRole("option");await opts.first().waitFor();
const values=await opts.allTextContents();
const check=values.filter(v=>i?/inocente|familia|domingo.*navidad|navidad|esteban|natividad/i.test(v):/^Lucas 2,\s*22/.test(v)).map(s=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^ a-z,0-9-]/g,"").split(" ").map(t=>/^(?:los|san|santo|santa|santos|inocentes|martires|protomartir|esteban|la|sagrada|familia|jesus|maria|y|jose|de|del|domingo|senor|el|navidad|natividad|tiempo|fiesta|solemnidad|lucas|[\d,-]+),?$/.test(t)?t:"_").join(" "));
console.log("INFO opciones",i,JSON.stringify(check));await box.press("Escape");}
stage="fill";
const btn=await fill(page,day);
stage="sin red";await ctx.setOffline(true);
let ok=false;
await page.route("**/*",async route=>{
 const req=route.request();
 try{if(req.method()==="POST"){
 const fd=await new Response(req.postDataBuffer(),{headers:{"content-type":req.headers()["content-type"]}}).formData();
 day.gospel.detail="/"+fd.get("1_gospelId");day.saint.detail="/"+fd.get("1_saintId");
 await validatePost(req,day);
 ok=true;console.log("INFO validado, sin red");
 }}catch(e){console.log("INFO solicitud rechazada",e.name)}finally{await route.abort();}
});
await btn.click({timeout:4500,noWaitAfter:true}).catch(()=>{});await page.waitForTimeout(800);if(!ok)throw Error();
} catch(e){console.log("INFO fallo",stage,e.name);process.exitCode=1;}finally{await browser.close();}
