import { chromium } from "playwright";
import { installReadonlyGuard, loginPanelReadonly } from "./panel_manifest_probe.mjs";
import { readDay } from "./alarma_asignaciones.mjs";
import { readPanelIndex } from "./panel_index_playwright.mjs";
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block"});
  let phase = "login";
  await installReadonlyGuard(ctx,()=>phase);
  await ctx.routeWebSocket("**/*",s=>s.close());
  const page = await ctx.newPage();
  await loginPanelReadonly(page,()=>{},1);
  phase="read";
  for (const date of ["2026-12-25","2026-12-26","2026-12-27"]) {
    const read = () => readDay(page,date,[],{calendarOnly:true});
    const a = await read();
    const b = await read();
    console.log(date,a.status,b.status);
  }
  const index = await readPanelIndex(page,{maxItems:10000,readAttempts:2});
  const rows = index.evangelios.filter(o=>/^(?:san )?(?:mateo|mt)\.?\s*2,\s*13\s*[-–]\s*15/i.test(o.reference));
  console.log("Cobertura",index.coverage.evangelios.complete,index.coverage.santos.complete);
  console.log("Mt 2,13-15…", rows.map(o=>[ /navidad/i.test(o.reference), /ordinario/i.test(o.reference),
    /navidad/i.test(o.title),/ordinario/i.test(o.title),/19\s*[-–]\s*23/.test(o.reference)]));
  console.log("Plantillas familia",index.santos.filter(o=>/sagrada familia/i.test(o.name)).length);
} catch(e) {console.log("Consulta incompleta",e.name);process.exitCode=1;}
finally {await browser.close();}
