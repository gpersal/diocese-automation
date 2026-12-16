import { DurableObject, WorkflowEntrypoint } from "cloudflare:workers";
import { runWeek, scheduledId, week } from "./entrega.mjs";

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
