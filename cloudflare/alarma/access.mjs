import { checkpoint } from "./checkpoint.mjs";

const calendarUrl = "https://admin.diocesisdeneiva.org/espiritualidad/dios-hoy";
const month = /^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+\d{4}$/i;

// A URL change on the login page alone does not establish an authenticated session.
export async function verifyPrivatePage(page, { stage, signals }) {
  if (stage !== "sesion_confirmada" || !signals.includes("post_autorizado") ||
      !signals.some(value => /^http_(?:2\d\d|30[123])$/.test(value)) ||
      signals.some(value => ["post_repetido_bloqueado", "post_sin_respuesta", "redireccion_bloqueada",
        "respuesta_no_entregada", "desafio"].includes(value))) return { reason: "envio_no_confirmado" };
  const response = await page.goto(calendarUrl, { waitUntil: "domcontentloaded", timeout: 15_000 });
  if (response?.headers()["cf-mitigated"] === "challenge") return { reason: "calendario_desafio" };
  if (page.url() !== calendarUrl) return { reason: "calendario_redirigido" };
  if (!response?.ok()) return { reason: "calendario_sin_acceso", http: response?.status() };
  const calendar = page.locator("main section").filter({
    has: page.getByRole("button", { name: month }), visible: true,
  });
  const seen = await calendar.first().waitFor({ state: "visible", timeout: 10_000 }).then(()=>true,()=>false);
  const ok = seen && await calendar.count() === 1 && page.url() === calendarUrl &&
    !await page.locator("#password").isVisible();
  return { http: response.status(), calendar: ok, ...(ok ? {} : { reason: "calendario_no_confirmado" }) };
}

export async function accessOnly(step, read) {
  const result = await checkpoint(step, "Acceso al panel", "acceso", read);
  return { mode: "solo_acceso", status: result.calendar === true && !result.reason ? "verificado" : "sin_verificar",
    reason: result.reason, login: result.login, calendar: result.calendar === true, http: result.http, ms: result.ms };
}
