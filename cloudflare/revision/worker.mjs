import { DurableObject } from "cloudflare:workers";
import { authorize } from "./auth.mjs";
import { accept, bogota, decision, ready } from "./revision.mjs";
import html from "./index.html";
import css from "./revision.css";
import client from "./cliente.js";

const headers = {
  "cache-control": "private, no-store", "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff", "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
const result = (status, body = "", type = "text/plain") => new Response(body, {
  status, headers: { ...headers, "content-type": type + "; charset=utf-8" },
});

export class Bandeja extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS current_week (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS decisions (day TEXT PRIMARY KEY, payload TEXT NOT NULL)");
  }

  // No await between checking the unique run/date and writing its decision.
  async handle(path, input, actor) {
    const now = new Date();
    const previous = this.sql.exec("SELECT payload FROM current_week WHERE id=1").toArray()[0];
    const batch = previous && JSON.parse(previous.payload);
    if (path === "/api/semana") {
      const status = accept(input, batch, now);
      if (status === 201) {
        this.ctx.storage.transactionSync(() => {
          this.sql.exec("DELETE FROM decisions");
          this.sql.exec("INSERT OR REPLACE INTO current_week VALUES(1,?)", JSON.stringify(input));
        });
        await this.ctx.storage.setAlarm(Date.parse(input.base + "T00:00:00-05:00") + 86400000);
      }
      return { status, body: status === 201 ? "recibida" : "" };
    }
    if (!batch || batch.base !== bogota(now)) return { status: 410 };
    const decisions = Object.fromEntries(this.sql.exec("SELECT day, payload FROM decisions")
      .toArray().map(row => [row.day, JSON.parse(row.payload)]));
    if (path === "/api/revision") {
      return { status: 200, body: JSON.stringify({
        ...batch, days: batch.days.map(day => {
          const saved = decisions[day.date];
          return { ...day, ready: ready(day), saved: saved && {
            state: saved.state, choice: saved.choice, at: saved.at,
          }};
        }),
      }) };
    }
    const record = decision(batch, input, decisions[input?.date], actor, now);
    if (!record) return { status: 409 };
    this.sql.exec("INSERT OR REPLACE INTO decisions VALUES(?,?)", record.date, JSON.stringify(record));
    return { status: 200 };
  }

  async alarm() {
    const row = this.sql.exec("SELECT payload FROM current_week WHERE id=1").toArray()[0];
    if (row && JSON.parse(row.payload).base !== bogota(new Date())) {
      this.sql.exec("DELETE FROM decisions");
      this.sql.exec("DELETE FROM current_week");
    }
  }
}

export default {
  async fetch(request, env) {
    const { origin, pathname } = new URL(request.url);
    const method = request.method;
    const post = pathname === "/api/semana" || pathname === "/api/decision";
    if (method !== (post ? "POST" : "GET")) return result(405);
    const actor = await authorize(request, env).catch(() => null);
    if (!actor) return result(403);
    if (pathname === "/") return result(200, html, "text/html");
    if (pathname === "/revision.css") return result(200, css, "text/css");
    if (pathname === "/cliente.js") return result(200, client, "text/javascript");
    if (!post && pathname !== "/api/revision") return result(404);
    let data = null;
    if (post) {
      if (pathname === "/api/decision" && request.headers.get("Origin") !== origin) return result(403);
      if (request.headers.get("Content-Type") !== "application/json") return result(415);
      const length = Number(request.headers.get("Content-Length"));
      if (!length || length > (pathname === "/api/semana" ? 900000 : 1024)) return result(413);
      try { data = await request.json(); } catch { return result(400); }
    }
    const store = env.BANDEJA.getByName("dios-hoy");
    const { status, body } = await store.handle(pathname, data, actor);
    return result(status, body, pathname === "/api/revision" ? "application/json" : "text/plain");
  },
};
