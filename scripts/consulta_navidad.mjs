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
  const index = await readPanelIndex(page,{maxItems:10000,readAttempts:2});
  console.log("Cobertura",index.coverage.evangelios.complete,index.coverage.santos.complete);
  for (const [type, rows] of [["g",index.evangelios],["s",index.santos]]) {
    for (const row of rows) {
      const label = type==="g" ? row.reference : row.name;
      if (!(type==="g" ? /(?:mateo|mt)\D*2\D+13\b/i : /doming.*(?:navid|ordinario)|navid.*doming|sagrada familia|familia.*jes/i).test(label)) continue;
      const text = label+" "+(row.title||"");
      console.log("Clase",type,/navid/i.test(text)?"navidad":/ordinario/i.test(text)?"ordinario":"sin-tiempo",
        /sagrada familia/i.test(text)?"familia":"otra",type==="g"?label.replace(/[^0-9.,;–\- ]/g,"").trim():"");
    }
  }
} catch(e) {console.log("Consulta incompleta",e.name);process.exitCode=1;}
finally {await browser.close();}
