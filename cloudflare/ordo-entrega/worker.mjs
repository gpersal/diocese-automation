import { WorkflowEntrypoint } from "cloudflare:workers";
import { runWeek, week } from "./entrega.mjs";

export class EntregaOrdo extends WorkflowEntrypoint {
  async run(event, step) {
    return runWeek(step, event, this.env);
  }
}

export default {
  async scheduled(event, env) {
    const { base } = week(event.scheduledTime);
    if (base !== week(Date.now()).base) throw Error("horario_vencido");
    await env.SEMANA.create({ id: "ordo-" + base });
  },
  fetch() { return new Response(null, { status: 404 }); },
};
