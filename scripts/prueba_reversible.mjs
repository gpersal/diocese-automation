import {chromium} from "playwright";
import {observedDay} from "./armado_confirmado.mjs";
import {installReadonlyGuard,loginPanelReadonly} from "./panel_manifest_probe.mjs";
import {readReflection} from "./correccion_reflexion.mjs";
const browser=await chromium.launch();
try {
 const context=await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block"});
 let phase="login";
 await installReadonlyGuard(context,()=>phase);
 await context.routeWebSocket("**/*",s=>s.close());
 const page=await context.newPage();page.setDefaultTimeout(10000);
 await loginPanelReadonly(page);phase="read";
 console.log("Acceso verificado");
 for(const d of ["01","02","03","04","05","06","07","08","09","10","11","12","13","14","15","16","17","18","19","20","21","22"]){
  const date="2026-12-"+d,e={};
  const a=await observedDay(page,{date,saint:{name:""},edit:"preparar"},e);
  console.log("Candidato",d,!!a.author,!!a.saint,e.canSwap,!!a.formatted,a.reflection?.length);
  if(e.canSwap && a.saint && a.author) break;
 }
} catch(e){console.log("Detenido",e.name,e.stack?.match(/prueba_reversible.mjs:\d+/)?.[0]);process.exitCode=1}
finally{await browser.close()}
