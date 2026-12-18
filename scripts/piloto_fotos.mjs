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
    const listing = await readListPage(page,kind,true);
    const entry=listing.rows.find(r=>r.admin_id);
    if (!entry) throw Error();
    const target = url+"/"+entry.admin_id;
    const ok=await page.evaluate(t=>Array.from(document.links).some(l=>l.href===t),target);
    if(!ok) throw Error();
    const res=await page.goto(target,{waitUntil:"domcontentloaded",timeout:30000});
    if(!res.ok() || page.url()!==target) throw Error();
    await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
    const details=await page.evaluate(([title,cite])=>{
      const main=document.querySelector("main") || document.body;
      const label=t=>String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
      const match=t=>/^imagen|^ilustracion|^portada|^foto/.test(label(t));
      return {
        main:!!document.querySelector("main"), title:label(main.innerText).includes(label(title)),cite:!!cite&&label(main.innerText).includes(label(cite)),
        mediaLabels:[...main.querySelectorAll("p,label,span,h2,h3,h4,dt,strong")].filter(n=>match(n.innerText)).length,
        media:[...main.querySelectorAll("img")].slice(0,8).map(x=>{
          const u=new URL(x.currentSrc||x.src||location.href);
          const host=u.origin===location.origin?"panel":u.hostname.endsWith(".diocesisdeneiva.org")?"sub":u.hostname==="diocesisdeneiva.org"?"web":u.protocol==="data:"?"inline":"other";
          const p = u.pathname.startsWith("/_next/image")?u.searchParams.get("url"):"";
          return {w:x.naturalWidth,h:x.naturalHeight,display:x.getClientRects().length>0,host,proxy:!!p,
            alt_name:!!title&&label(x.alt).includes(label(title)),alt_illustration:/imagen|sant|evangelio|ilustracion|portada/.test(label(x.alt)),
            alt_logo:/avatar|logo|usuario|perfil/.test(label(x.alt)), levels: [x.parentElement,x.parentElement?.parentElement,x.parentElement?.parentElement?.parentElement].map(n=>n&&[n.tagName,n.querySelectorAll("img").length,match(n.innerText),label(n.innerText).includes(label(title)),n.querySelectorAll("h1,h2,h3,h4").length])};
        }),
        backgrounds:[...main.querySelectorAll("div,figure,span")].filter(x=>getComputedStyle(x).backgroundImage.includes("url(")).map(x=>[x.clientWidth,x.clientHeight, x.closest("header,nav,aside")!==null]),
      };
    },[entry.title||entry.name,entry.reference||""]);
    console.log("MUESTRA",kind,JSON.stringify(details));
    const rows = [];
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
