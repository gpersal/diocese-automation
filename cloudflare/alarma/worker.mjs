import { WorkflowEntrypoint } from "cloudflare:workers";
import { calendar, expectations, windowFor } from "./calendar.mjs";
import { readOrdo } from "./sources.mjs";
import { readAci } from "./aci.mjs";
import { panelReport } from "./panel.mjs";
import { report } from "./comparison.mjs";
import { checkpoint } from "./checkpoint.mjs";

export class AlarmaEditorial extends WorkflowEntrypoint {
  async run(event, step) {
    const { base, dates } = windowFor(event.timestamp);
    const ordo = await checkpoint(step, "Ordo", "ordo", () => readOrdo(this.env.BROWSER, dates));
    const days = calendar(dates, ordo);
    const fallback = days.filter(day => day.saintSource === "aci").map(day => day.date);
    const aci = await checkpoint(step, "Santoral", "aci", () => readAci(fallback));
    const expected = expectations(days, aci);
    const panel = await checkpoint(step, "Panel solo lectura", "panel", () => panelReport(this.env, expected));
    return report(base, expected, panel, { ordo: ordo.ms, aci: aci.ms, panel: panel.ms });
  }
}

export default {
  async scheduled(event, env) {
    const { base } = windowFor(event.scheduledTime);
    if (base !== windowFor(Date.now()).base) throw Error("horario_de_fecha_vencida");
    await env.ALARMA.create({ id: "alarma-" + base });
  },
  fetch() { return new Response(null, { status: 404 }); },
};
