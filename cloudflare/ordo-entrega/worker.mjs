import { DurableObject, WorkerEntrypoint, WorkflowEntrypoint } from "cloudflare:workers";
import { github, runWeek, scheduledId, week } from "./entrega.mjs";

// Private RPC only. Neither method starts a workflow in Cloudflare or opens a browser.
export class Armado extends WorkerEntrypoint {
  async iniciar(ticket) {
    if (!/^[a-f0-9-]{36}$/.test(ticket)) throw Error("orden");
    const response = await fetch("https://api.github.com/repos/gpersal/diocese-automation/actions/workflows/diocesis-armar.yml/dispatches", {
      ...github(this.env.GITHUB_DISPATCH_TOKEN), method: "POST",
      body: JSON.stringify({ ref: "main", inputs: { ticket } }),
    });
    if (!response.ok) throw Error("entrega");
    const id = (await response.json()).workflow_run_id;
    if (!Number.isSafeInteger(id) || id <= 0) throw Error("sin_acuse");
    return String(id);
  }

}

// One object per Bogotá date, only public Ordo rows and delivery checkpoints.
export class LecturasDiarias extends DurableObject {
  async claim(slot, base) {
    const storage = this.ctx.storage;
    const now = Date.now();
    if (week(now).base !== base) return false;
    const acquired = storage.transactionSync(() => {
      const prior = storage.kv.get("turn");
      if (prior && (prior.slot >= slot || prior.until > now)) return false;
      storage.kv.put("turn", { slot, until: now + 10 * 60000 });
      return true;
    });
    if (acquired) await storage.setAlarm(Date.parse(base + "T00:00:00-05:00") + 86400000);
    return acquired;
  }

  async load() {
    return (await this.ctx.storage.get("morning")) ?? {};
  }

  async save(data) {
    if (this.ctx.storage.kv.get("turn")?.slot !== data.slot) throw Error("turno_vencido");
    await this.ctx.storage.put("morning", data);
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

export class EntregaOrdo extends WorkflowEntrypoint {
  async run(event, step) {
    return runWeek(step, event, this.env);
  }
}

export default {
  async scheduled(event, env) {
    if (env.ORDO_HABILITADO !== "diario") return;
    const { base } = week(event.scheduledTime);
    if (base !== week(Date.now()).base) throw Error("horario_vencido");
    await env.SEMANA.create({ id: scheduledId(event.scheduledTime), params: { scheduledTime: event.scheduledTime } });
  },
  fetch() { return new Response(null, { status: 404 }); },
};
