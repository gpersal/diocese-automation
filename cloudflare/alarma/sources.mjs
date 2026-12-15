import { scriptFor } from "../../scripts/alarma_browser_run.mjs";

// Only public dates and static reader code go to the script endpoint.
export async function remote(binding, code, timeout) {
  const started = Date.now();
  let response;
  try {
    response = await binding.script(code, { library: "playwright", keepAlive: 10_000, timeout });
    if (!response.ok) return { reason: "browser_http_" + response.status };
    const body = await response.json();
    if (body?.success !== true || !Array.isArray(body.result?.items)) return { reason: "browser_formato" };
    return { items: body.result.items, ms: Date.now() - started };
  } catch {
    return { reason: "browser_no_disponible" };
  } finally {
    const id = response?.headers.get("cf-browser-session-id");
    if (id) await binding.closeSession(id).catch(() => {});
  }
}

export function readOrdo(binding, dates) {
  return remote(binding, scriptFor(dates), 90_000);
}
