import { chromium } from "playwright";
import { installReadonlyGuard, loginPanelReadonly, LOGIN_URL } from "./panel_manifest_probe.mjs";
import { readListPage, readPreviewDetails } from "./panel_index_playwright.mjs";
const origin = new URL(LOGIN_URL).origin;
let phase = "login";
if (new Date().toISOString().slice(0, 10) !== "2026-12-18") process.exit(1);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block",viewport:{width:1400,height:900}});
  await installReadonlyGuard(context, () => phase);
  const page = await context.newPage();
  await loginPanelReadonly(page, () => {}, 3);
  phase = "read";
  for (const kind of ["evangelios","santos"]) {
    const url = origin + "/espiritualidad/" + kind;
    await page.goto(url, {waitUntil:"domcontentloaded",timeout:40000});
    await page.waitForLoadState("networkidle",{timeout:15000}).catch(()=>{});
    if (page.url() !== url) throw Error();
    const {rows} = await readListPage(page,kind,true);
    const inventory = { evangelios:[], santos:[], [kind]:rows };
    const item = rows.find(x=>x.detail_path);
    if (!item) throw Error();
    const started=Date.now();
    await readPreviewDetails(page,inventory,[item.detail_path,item.detail_path],13000);
    const ok=item.preview?.startsWith("data:image/jpeg;base64,/9j/") && item.preview.length <= 48000;
    console.log("MINIATURAS",kind,"vinculos",rows.filter(x=>!!x.detail_path).length,"JPEG",ok?"ok":item.preview_status||"no", "longitud",item.preview?.length||0,"ms",Date.now()-started);
    if(!ok)process.exitCode=1;
  }
} catch { console.error("FOTOS fallo en",phase); process.exitCode=1; }
finally {await browser.close();}
