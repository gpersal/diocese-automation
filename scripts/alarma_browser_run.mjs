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

export async function runRemote(dates, { account, token }, api = fetch,
    wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const failed = (reason, attempts) => ({ items: [], reason, attempts });
  if (!/^[a-f0-9]{32}$/i.test(account || "") || !token?.trim()) return failed("browser_run_no_configurado", 0);
  const url = "https://api.cloudflare.com/client/v4/accounts/" + account + "/browser-run/script";
  const body = JSON.stringify({ library: "playwright", timeout: 60000, code: scriptFor(dates) });
  for (let attempts = 1; attempts <= 2; attempts++) {
    try {
      const response = await api(url, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(85_000),
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body,
      });
      if (response.headers.get("cf-mitigated") === "challenge") return failed("cloudflare_desafio", attempts);
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data?.success !== true || !Array.isArray(data.result?.items)) {
          return failed("browser_run_formato_invalido", attempts);
        }
        return { items: data.result.items, attempts };
      }
      if (attempts === 2 || ![502, 503, 504].includes(response.status)) {
        return failed("browser_run_http_" + response.status, attempts);
      }
    } catch (error) {
      if (attempts === 2 || !["EAI_AGAIN", "ECONNRESET", "ETIMEDOUT"].includes(error.cause?.code)) {
        return failed(error.name === "TimeoutError" ? "browser_run_tiempo_agotado" : "browser_run_error_red", attempts);
      }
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
