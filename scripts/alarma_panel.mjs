import { coverageWarning } from "./tiempos_panel.mjs";
import { execFileSync } from "node:child_process";
import { appendFile, readFile, rename, writeFile } from "node:fs/promises";
import { get } from "node:https";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { installReadonlyGuard, loginPanelReadonly, LOGIN_URL } from "./panel_manifest_probe.mjs";
import { readPanelIndex, readPreviewDetails } from "./panel_index_playwright.mjs";
import { readAssignments } from "./alarma_asignaciones.mjs";
import { searchPanel } from "./panel_targeted_search.mjs";

// One ordinary GET without cookies, credentials, redirects or a saved response body.
export function probeLogin(request = get) {
  return new Promise(resolve => {
    let stage = "dns";
    const start = Date.now();
    const finish = (ok, retry, status = 0) => {
      clearTimeout(timer);
      resolve({ stage, status, ok, retry, ms: Date.now() - start });
    };
    const req = request(LOGIN_URL, response => {
      const status = response.statusCode;
      stage = response.headers["cf-mitigated"] === "challenge" ? "desafio" : "http";
      finish(stage === "http" && status === 200, stage === "http" && [408, 500, 502, 503, 504].includes(status), status);
      response.destroy();
    });
    const timer = setTimeout(() => {
      finish(false, true);
      req.destroy();
    }, 15_000);
    req.on("socket", socket => {
      socket.once("lookup", error => { if (!error) stage = "conexion"; });
      socket.once("connect", () => { stage = "tls"; });
      socket.once("secureConnect", () => { stage = "respuesta"; });
    });
    req.on("error", error => finish(false, ["ETIMEDOUT", "EAI_AGAIN", "ECONNRESET", "ECONNREFUSED"].includes(error.code)));
  });
}

// A second runner is eligible only before any HTTP response or credential submission.
export function transferAllowed(check) {
  return check.retry === true && check.ok === false && check.status === 0 &&
    ["dns", "conexion", "tls", "respuesta"].includes(check.stage);
}

function logCheck(check) {
  console.log("Acceso GET: etapa=" + check.stage + " http=" + check.status + " ms=" + check.ms);
}

export async function runPanel({ login, catalogo, asignaciones, busqueda, record }) {
  let attempts = 1;
  let stage = "abrir_formulario";
  let observed = "";
  try {
    await login(event => {
      if (/^reintento_formulario_\d+$/.test(event)) attempts++;
      else if (/^(http_[45]\d\d|desafio|preconsulta_(?:dns|conexion|tls|respuesta|http_\d{3})|post_no_permitido|navegacion_no_permitida|post_sin_respuesta)$/.test(event)) observed = event;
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
        const prior = process.env.ALARMA_ACCESO_PREVIO;
        const check = prior ? JSON.parse(prior) : await probeLogin();
        logCheck(check);
        if (!check.ok && !check.retry) {
          progress(check.stage === "desafio" ? check.stage :
            "preconsulta_" + (check.status ? "http_" + check.status : check.stage));
          throw new Error("Acceso no confirmado");
        }
        if (check.retry && !(prior && transferAllowed(check))) await new Promise(resolve => setTimeout(resolve, 3000));
        progress("reintento_formulario_1");
        await installReadonlyGuard(context, () => phase, progress);
        await withPage(220_000, async page => {
          await loginPanelReadonly(page, progress, 2);
          phase = "read";
        });
      },
      catalogo: () => withPage(280_000, async page => {
        inventory = await readPanelIndex(page, { maxItems: 10000, readAttempts: 2 });
        inventory.time_warning = await coverageWarning(page, asOf);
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
    // Optional artwork must not change coverage, trigger another login or block Gmail.
    if (inventory && process.env.ALARMA_REVISION_PRIVADA === "1") {
      try {
        // Directed searches can narrow the saint candidates after the preliminary pass.
        const paths = JSON.parse(execFileSync("python3",
          ["scripts/alarma_operativa.py", "--as-of", asOf, "--directory", dir, "--preview-paths"],
          { env: { PATH: process.env.PATH, ALARMA_REVISION_PRIVADA: "1" }, encoding: "utf8", timeout: 15000 }));
        if (paths?.length) {
          await withPage(70_000, page => readPreviewDetails(page, inventory, paths)).catch(() => {});
          await writeFile(path("catalogue") + ".tmp", JSON.stringify(inventory), { mode: 0o600 });
          await rename(path("catalogue") + ".tmp", path("catalogue"));
        }
      } catch {
        console.log("Miniaturas: lectura opcional incompleta");
      }
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--preflight") {
    const check = await probeLogin();
    logCheck(check);
    const transfer = transferAllowed(check);
    await appendFile(process.env.GITHUB_OUTPUT,
      "probe=" + JSON.stringify(check) + "\ntrasladar=" + transfer + "\n");
    if (transfer) console.log("Sin respuesta antes del acceso. La revisión pasa a un segundo runner.");
  } else {
    await main(...process.argv.slice(2));
  }
}
