import { chromium } from "playwright";
import { installReadonlyGuard, loginPanelReadonly, LOGIN_URL } from "./panel_manifest_probe.mjs";
import { readListPage } from "./panel_index_playwright.mjs";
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
    const outcomes = {};
    for (const row of rows) {
      const result = row.preview ? "ok" : row.preview_status;
      outcomes[result] = (outcomes[result] ?? 0) + 1;
    }
    const media = await page.evaluate(kind=>{
      const scope = document.querySelector("main") || document.body;
      const imgs = [...scope.querySelectorAll("img")];
      const links = [...scope.querySelectorAll('a[href]')].filter(a=>a.origin===location.origin && a.pathname.startsWith("/espiritualidad/"+kind+"/"));
      const bg = [...scope.querySelectorAll("div,figure,span")].filter(x=>getComputedStyle(x).backgroundImage.includes("url("));
      const stats = {
        img:imgs.length, bg:bg.length, lazy:imgs.filter(x=>x.loading==="lazy").length, loaded:imgs.filter(x=>x.naturalWidth).length,
        visible:imgs.filter(x=>x.getClientRects().length>0).length,
        ext:imgs.filter(x=>x.src.startsWith("https:")&&new URL(x.src).origin!==location.origin).length,
        diocesis:imgs.filter(x=>/^https:\/\/(?:www\.)?diocesisdeneiva\.org\//.test(x.src)).length,
        next:imgs.filter(x=>x.src.includes("/_next/image")).length,
        detail:links.filter(x=>/^\/espiritualidad\/(evangelios|santos)\/[\da-f-]+$/i.test(x.pathname)).length,
        edit:links.filter(x=>/\/(editar|edit)$/.test(x.pathname)).length,
        cards:scope.querySelectorAll("article,li,tr").length, headings:scope.querySelectorAll("h3,h4").length
      };
      return stats;
    },kind);
    console.log("FOTOS",kind,rows.length,JSON.stringify(outcomes),JSON.stringify(media));
  }
} catch { console.error("FOTOS fallo en",phase); process.exitCode=1; }
finally {await browser.close();}
