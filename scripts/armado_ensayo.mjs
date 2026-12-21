// Verify forms only. Network mutations stay denied, even if the offline check fails.
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { accept, ready } from "../cloudflare/revision/revision.mjs";
import { loginPanelReadonly, installReadonlyGuard } from "./panel_manifest_probe.mjs";
import { fill, validatePost } from "./armado_confirmado.mjs";
import { readDay } from "./alarma_asignaciones.mjs";

async function inspect(context, day) {
  const page = await context.newPage();
  page.setDefaultTimeout(11000);
  try {
    if ((await readDay(page,day.date)).status !== "faltante") throw Error();
    const button = await fill(page,day);
    await context.setOffline(true);
    await page.route("**/*", route => route.abort());
    const captured = page.waitForRequest(req => req.method() === "POST", {timeout:5000}).catch(()=>null);
    await button.click({ timeout:4500,noWaitAfter:true }).catch(()=>{});
    await validatePost(await captured,day);
  } finally {
    await page.close();
    await context.setOffline(false);
  }
}

const payload = JSON.parse(await readFile(join(process.env.RUNNER_TEMP, "revision-privada.json"),"utf8"));
if (accept(payload,null,new Date()) !== 201 || payload.run !== process.env.GITHUB_RUN_ID)
  throw Error("lote_invalido");
const checks = [];
for (const day of payload.days) {
  const cards = [day.saint,...day.options];
  const images = cards.every(c => c?.detail && c.image);
  console.log(day.date,"opciones",day.options.length,"santo",!!day.saint,"imagenes",images,"apta",ready(day));
  if (!images || !day.options.length || (!day.calendar.day_observed && !ready(day))) process.exitCode=1;
  if (ready(day)) for (const gospel of day.options) checks.push({...day,gospel});
}
if (process.exitCode || !checks.length) process.exit(1);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({locale:"es-CO",timezoneId:"America/Bogota",serviceWorkers:"block"});
  await context.routeWebSocket("**/*", socket => socket.close());
  let phase = "login";
  await installReadonlyGuard(context,()=>phase);
  const page = await context.newPage();
  await loginPanelReadonly(page,()=>{},2);
  phase="read";
  await page.close();
  for (const day of checks) {
    await inspect(context,day);
    console.log(day.date,"formulario desconectado validado");
  }
} catch {
  console.error("No se pudo confirmar el ensayo de formularios.");
  process.exitCode=1;
} finally {
  await browser.close();
}
