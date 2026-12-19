import { chromium } from "playwright";
import { installReadonlyGuard, loginPanelReadonly, LOGIN_URL } from "./panel_manifest_probe.mjs";
import { readListPage, readPreviewDetails } from "./panel_index_playwright.mjs";
const origin = new URL(LOGIN_URL).origin;
let phase = "login";
if (new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date()) !== "2026-12-18") process.exit(1);
import {probeLogin,transferAllowed} from "./alarma_panel.mjs";
const check=await probeLogin();
console.log("Sondeo",check.stage,check.status,check.ms,"transferible",transferAllowed(check));
if (!check.ok) process.exit(1);
let stage="inicio";
const browser = await chromium.launch();
try {
  const context = await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block",viewport:{width:1400,height:900}});
  await installReadonlyGuard(context, () => phase);
  const page = await context.newPage();
  await loginPanelReadonly(page, event=>{if (/^[a-z0-9_]{1,40}$/.test(event)) stage=event;}, 2);
  phase = "read";
  for (const kind of ["evangelios","santos"]) {
    stage=kind;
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
    if(!ok) {process.exitCode=1;continue;}
    const dims=await page.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight];},item.preview);
    console.log("JPEG decodificado",kind,dims.join("x"));
    if(!(dims[0]>0 && dims[0]<=320 && dims[1]>0 && dims[1]<=200)) process.exitCode=1;
  }
} catch { console.error("FOTOS fallo en",phase,stage); process.exitCode=1; }
finally {await browser.close();}
