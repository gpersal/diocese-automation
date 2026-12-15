import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { calendarReader } from "./alarma_ordo_calendario.mjs";

export function scriptFor(dates) {
  if (dates.length !== 7 || new Set(dates).size !== 7 ||
      dates.some(day => !/^\d{4}-\d{2}-\d{2}$/.test(day))) throw new Error("Semana no válida");
  return "async ({ page }) => {\n" + calendarReader.toString() +
    "\npage.setDefaultTimeout(6500);\n" +
    "let result = {items: []};\n" +
    "await calendarReader().collect(page, " + JSON.stringify(dates) + ", async value => {result = value});\n" +
    "return result;\n}";
}

async function release(response, root, token, api) {
  const raw = response.headers.get("x-browser-ms-used");
  const ms = /^\d{1,9}$/.test(raw || "") ? Number(raw) : null;
  const id = response.headers.get("cf-browser-session-id");
  if (!id || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
    return { ms, close: "sin_referencia" };
  try {
    const end = await api(root + "/browser-rendering/devtools/browser/" + id, {
      method: "DELETE", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: { Authorization: "Bearer " + token },
    });
    if (end.status === 404) return { ms, close: "no_encontrada" };
    if (end.ok) {
      const data = await end.json();
      const status = data?.status ?? data?.result?.status;
      if (["closed", "closing"].includes(status)) return { ms, close: status };
    }
  } catch { /* Preserve the readings even if the close acknowledgement was lost. */ }
  return { ms, close: "sin_confirmar" };
}

export async function runRemote(dates, { account, token }, api = fetch,
    wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const usage = [];
  const failed = (reason, attempts) => ({ items: [], reason, attempts, usage });
  if (!/^[a-f0-9]{32}$/i.test(account || "") || !token?.trim()) return failed("browser_run_no_configurado", 0);
  const root = "https://api.cloudflare.com/client/v4/accounts/" + account;
  const url = root + "/browser-run/script?keep_alive=10000&recording=false";
  const body = JSON.stringify({ library: "playwright", timeout: 60000, code: scriptFor(dates) });
  for (let attempts = 1; attempts <= 2; attempts++) {
    let response;
    try {
      response = await api(url, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(85_000),
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body,
      });
      if (response.headers.get("cf-mitigated") === "challenge") return failed("cloudflare_desafio", attempts);
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data?.success !== true || !Array.isArray(data.result?.items)) {
          return failed("browser_run_formato_invalido", attempts);
        }
        return { items: data.result.items, attempts, usage };
      }
      if (attempts === 2 || ![502, 503, 504].includes(response.status)) {
        return failed("browser_run_http_" + response.status, attempts);
      }
    } catch (error) {
      if (attempts === 2 || !["EAI_AGAIN", "ECONNRESET", "ETIMEDOUT"].includes(error.cause?.code)) {
        return failed(error.name === "TimeoutError" ? "browser_run_tiempo_agotado" : "browser_run_error_red", attempts);
      }
    } finally {
      usage.push(response ? await release(response, root, token, api) : { ms: null, close: "sin_respuesta" });
    }
    await wait(3000);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [output, ...dates] = process.argv.slice(2);
  const result = await runRemote(dates, {
    account: process.env.CLOUDFLARE_ACCOUNT_ID, token: process.env.CLOUDFLARE_BROWSER_RUN_TOKEN,
  });
  await writeFile(output, JSON.stringify(result), { mode: 0o600 });
}
