import { execFileSync } from "node:child_process";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { installReadonlyGuard, loginPanelReadonly } from "./panel_manifest_probe.mjs";
import { readPanelIndex } from "./panel_index_playwright.mjs";
import { readAssignments } from "./alarma_asignaciones.mjs";
import { searchPanel } from "./panel_targeted_search.mjs";

export async function runPanel({ login, catalogo, asignaciones, busqueda, record }) {
  let attempts = 1;
  let stage = "abrir_formulario";
  let observed = "";
  try {
    await login(event => {
      if (/^reintento_formulario_\d+$/.test(event)) attempts++;
      else if (/^(http_[45]\d\d|post_no_permitido|navegacion_no_permitida|post_sin_respuesta)$/.test(event)) observed = event;
      else if (["abrir_formulario", "esperar_formulario", "enviar_formulario", "esperar_sesion"].includes(event)) stage = event;
    });
  } catch (error) {
    const code = error.message?.match(/^Formulario HTTP ([45]\d\d)$/)?.[1];
    const network = error.message?.match(/\bERR_(CONNECTION_RESET|CONNECTION_CLOSED|TIMED_OUT|NAME_NOT_RESOLVED|CONNECTION_REFUSED)\b/)?.[1];
    const failure = code ? "http_" + code : observed || network?.toLowerCase() ||
      (error.name === "TimeoutError" ? "tiempo_agotado" : "no_confirmado");
    for (const name of ["catalogo", "asignaciones"]) {
      await record(name, { attempts, reason: "login_" + stage + "_" + failure });
    }
    return;
  }
  async function read(name, operation) {
    let reason = "";
    try {
      await operation();
    } catch (error) {
      reason = error.name === "TimeoutError" ? "tiempo_agotado" : "lectura_no_completada";
    }
    await record(name, { attempts: 1, reason });
    return !reason;
  }
  const catalogueAvailable = await read("catalogo", catalogo);
  await read("asignaciones", asignaciones);
  if (catalogueAvailable) await read("busqueda", busqueda);
}

async function main(dir, asOf, ...dates) {
  const path = name => join(dir, name + ".json");
  const browser = await chromium.launch({
    channel: process.env.ALARMA_CHROME_CHANNEL === "chrome" ? "chrome" : undefined,
  });
  try {
    const context = await browser.newContext({
      locale: "es-CO", timezoneId: "America/Bogota", serviceWorkers: "block",
      viewport: { width: 1400, height: 900 },
    });
    let phase = "login";
    let inventory;
    // Isolate each stage's navigation and deadline, never the login cookies.
    async function withPage(limit, operation) {
      const page = await context.newPage();
      let expired = false;
      const timer = setTimeout(() => {
        expired = true;
        page.close().catch(() => {});
      }, limit);
      try {
        await operation(page);
      } finally {
        clearTimeout(timer);
        await page.close().catch(() => {});
        if (expired) throw Object.assign(new Error(), { name: "TimeoutError" });
      }
    }
    await runPanel({
      login: async progress => {
        await installReadonlyGuard(context, () => phase, progress);
        await withPage(220_000, async page => {
          await loginPanelReadonly(page, progress);
          phase = "read";
        });
      },
      catalogo: () => withPage(280_000, async page => {
        inventory = await readPanelIndex(page, { maxItems: 10000, readAttempts: 2 });
        await writeFile(path("catalogue"), JSON.stringify(inventory), { mode: 0o600 });
      }),
      asignaciones: () => withPage(240_000, async page => {
        page.setDefaultTimeout(7000);
        await readAssignments(page, path("assignments"), dates, inventory);
      }),
      busqueda: async () => {
        execFileSync("python3", ["scripts/alarma_operativa.py", "--as-of", asOf, "--directory", dir, "--preliminary"],
          { env: { PATH: process.env.PATH }, timeout: 15000 });
        const { items } = JSON.parse(await readFile(path("preliminary"), "utf8"));
        if (items.length) await withPage(155_000, page => searchPanel(page, path("preliminary"), path("targeted")));
      },
      record: async (stage, result) => {
        const file = path("diagnostics");
        const diagnostics = JSON.parse(await readFile(file, "utf8"));
        diagnostics[stage] = result;
        await writeFile(file + ".tmp", JSON.stringify(diagnostics), { mode: 0o600 });
        await rename(file + ".tmp", file);
      },
    });
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(...process.argv.slice(2));
}
