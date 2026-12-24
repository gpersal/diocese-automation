import { DurableObject } from "cloudflare:workers";
import { configured, currentEditor, editor, finishLogin, logout, recipientKey, startLogin, validDelivery } from "./auth.mjs";
import { correction, validPreviews, accept, bogota, decisionsFor, ready, revisedDay, validUpdate } from "./revision.mjs";
import html from "./index.html";
import css from "./revision.css";
import client from "./cliente.js";

const headers = {
  "cache-control": "private, no-store", "referrer-policy": "same-origin",
  "x-content-type-options": "nosniff", "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const result = (status, body = "", type = "text/plain") => new Response(body, {
  status, headers: { ...headers, "content-type": type + "; charset=utf-8" },
});
const validRun = run => typeof run === "string" && /^[1-9]\d{0,19}$/.test(run);
const active = row => ["en_cola", "relevo", "procesando"].includes(row.result);
const internalPaths = ["/api/tomar", "/api/relevo", "/api/resultado"];
const phases = ["sin_tiempo","tiempo_multiple","tiempo_ilegible",
  "panel_rechazo_tiempo","panel_duplicado","panel_acceso","panel_error_accion","panel_excepcion_accion","panel_error_panel","panel_validacion","panel_validacion_fecha","panel_validacion_titulo","panel_validacion_evangelio","panel_validacion_santo","panel_validacion_color","panel_validacion_autor","panel_validacion_reflexion",
  "conexion","sondeo","navegador","acceso","abrir_formulario","esperar_formulario",
  "enviar_formulario","esperar_sesion","desafio","calendario","catalogo","miniaturas","orden",
  "fecha","formulario","validacion_envio","sin_respuesta","respuesta_http","ausente",
  "lectura","gospel","saint","title","color","author","reflection","formato_reflexion","sin_acuse"];
const enabled = env => env.ARMADO_HABILITADO === "1" && !!env.ARMADO &&
  /^[a-f0-9]{64}$/.test(env.REVISION_WRITE_KEY) && env.REVISION_WRITE_KEY !== env.REVISION_DELIVERY_KEY &&
  env.REVISION_WRITE_KEY !== env.REVISION_SESSION_KEY;
const eligible = day => ready(day) && !!day.saint.detail && day.options.every(o => o.detail);
const outcomes = ["creado_verificado", "existente", "no_verificado", "guardado_no_confirmado","ficha_no_coincide","sin_cambios"];

// Only the pilot keeps a previously uploaded demonstration beside the live review.
function inbox(env, run) {
  // Demo IDs can exceed Actions run IDs. Never compare them or carry pilot decisions over.
  if (env.REVISION_DIARIA === "1") return env.BANDEJA.getByName("dios-hoy-diaria");
  const demo = env.REVISION_SAMPLE_RUN;
  return env.BANDEJA.getByName(demo && run !== demo ? "dios-hoy-lectura" : "dios-hoy");
}

function loginPage(run, message, status = 200) {
  const link = validRun(run) ? '<a href="/auth/login?revision=' + run + '">Entrar con GitHub</a>' : "";
  return result(status, '<!doctype html><html lang="es-CO"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Acceso privado | Dios Hoy</title><link rel="stylesheet" href="/revision.css">' +
    '<header><div class="wrap mast"><div>Dios Hoy</div><span>Diócesis de Neiva</span></div></header>' +
    '<main class="login"><p class="label">Agenda editorial</p><h1>Revisión privada</h1><p>' +
    message + '</p>' + link + '</main></html>', "text/html");
}

export class Bandeja extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS current_week (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS decisions (day TEXT PRIMARY KEY, payload TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS approvals (day TEXT, actor TEXT, payload TEXT NOT NULL, PRIMARY KEY(day,actor))");
  }

  persistApproval(batch, row) {
    if (!batch?.publish || !row.actor || row.result !== "creado_verificado" || row.readExisting) return;
    const source = batch.days.find(d=>d.date===row.date);
    if (!source) return;
    const day = revisedDay(source,row);
    const gospel = day.options.find(o=>o.key===row.choice);
    if (!gospel || !day.saint) return;
    const approved = {title:row.title ?? day.title,color:day.color,gospel:gospel.reference,
      saint:day.saint.name,author:day.author,reflection:day.reflection};
    this.sql.exec("INSERT OR IGNORE INTO approvals VALUES(?,?,?)",row.date,row.actor,JSON.stringify(approved));
  }

  // Parse the large, authenticated payload here, not in the 10 ms HTTP Worker.
  async receive(bytes) {
    let data;
    try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { return { status: 400 }; }
    if (this.env.REVISION_SAMPLE_RUN && data?.run === this.env.REVISION_SAMPLE_RUN) return { status: 409 };
    return this.handle("/api/semana", data, null, null);
  }

  save(records) {
    this.ctx.storage.transactionSync(() => {
      for (const record of records) {
        this.sql.exec("INSERT OR REPLACE INTO decisions VALUES(?,?)", record.date, JSON.stringify(record));
      }
    });
  }

  // No await between checking the unique run/date and writing its decision.
  async handle(path, input, actor, recipient) {
    const now = new Date();
    const previous = this.sql.exec("SELECT payload FROM current_week WHERE id=1").toArray()[0];
    const batch = previous && JSON.parse(previous.payload);
    const decisions = Object.fromEntries(this.sql.exec("SELECT day, payload FROM decisions")
      .toArray().map(row => {
        const saved = JSON.parse(row.payload);
        // Migrate uncertain orders in place on their next read-only action.
        if (saved.result === "guardado_no_confirmado") {
          saved.state = "reintentar";
          saved.version ||= "check:" + saved.at;
        }
        return [row.day, saved];
      }));
    const rows = Object.values(decisions);
    // Recover verified orders from a still-active pre-upgrade inbox.
    for (const row of rows) if (row.result === "creado_verificado") this.persistApproval(batch,row);
    if (path === "/api/semana") {
      // An explicit rehearsal may replace its source only once, never tomorrow's inbox.
      if (input?.replaces && (!enabled(this.env) || !batch?.recipient ||
          batch.base !== input.base || batch.run !== input.replaces)) return { status: 409 };
      const status = accept(input, batch, now);
      if (status === 201) {
        if (batch?.base === input.base && rows.some(row => active(row) &&
          now - Date.parse(row.at) < 20 * 60000)) return { status: 409 };
        this.ctx.storage.transactionSync(() => {
          this.sql.exec("DELETE FROM decisions");
          const { base, run, days } = input;
          const publish = enabled(this.env);
          this.sql.exec("INSERT OR REPLACE INTO current_week VALUES(1,?)", JSON.stringify({ base, run, days, publish }));
        });
        await this.ctx.storage.setAlarm(Date.parse(input.base + "T00:00:00-05:00") + 86400000);
      }
      return { status, body: status === 201 ? "recibida" : "" };
    }
    if (!batch || batch.base !== bogota(now)) return { status: 410 };
    const publish = !!batch.publish && enabled(this.env);
    if (internalPaths.includes(path)) {
      if (!publish || !batch.recipient || !validRun(input.run) || typeof input.ticket !== "string")
        return { status: 403 };
      const group = rows.filter(row => row.ticket === input.ticket && row.job === input.run);
      if (!group.length) return { status: 409 };
      const backup = input.backup === true;
      if (path === "/api/relevo") {
        if (backup || group.some(row => row.result !== "procesando" || row.backup ||
            now - Date.parse(row.at) > 15 * 60000)) return { status:409 };
        this.save(group.map(row => ({ ...row, result:"relevo" })));
        return {status:200, body:"{}"};
      }
      if (path === "/api/resultado") {
        const row = group.find(r => r.date === input.date);
        if (row?.result !== "procesando" || !!row.backup !== backup || !outcomes.includes(input.result)) return { status: 409 };
        const observed = input.observed ?? {};
        if (typeof observed !== "object" || Array.isArray(observed) ||
            !Object.entries(observed).every(([k,v]) => input.result === "existente" &&
              ["title","color","gospel","saint","author","reflection"].includes(k) &&
              typeof v === "string" && v.length <= (k === "reflection" ? 3020 : 320))) return { status:400 };
        if (input.update != null && (input.result !== "ficha_no_coincide" || !validUpdate(input.update)))
          return {status:400};
        if (input.result === "sin_cambios" && row.state !== "verificar") return {status:409};
        if (row.state === "verificar" && ["creado_verificado","guardado_no_confirmado"].includes(input.result))
          return {status:409};
        if (row.readExisting && !["existente","no_verificado"].includes(input.result)) return {status:409};
        const next = {...row, result:input.result, observed};
        if (row.edit && input.result==="existente") {
          if (row.edit==="preparar") {
            if (typeof input.record!=="string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.record) || !validPreviews(input.previews) ||
                !validPreviews(input.saintPreviews ?? [],"saint")) return {status:400};
            next.record=input.record;
            if(typeof input.refHash==="string" && /^[a-f0-9]{64}$/.test(input.refHash)) next.refHash=input.refHash;
            next.canSwap=input.canSwap===true;
            next.previews=input.previews;
            next.saintPreviews=input.saintPreviews || [];
            next.partial=input.partial===true;
          } else {
            const expected = {...row.before,...row.patch};
            const ok = input.applied===true && input.record===row.record &&
              Object.keys(expected).every(k=>observed[k]===expected[k]);
            next.corrected=ok;
            if (ok) {
              const prior=this.sql.exec("SELECT payload FROM approvals WHERE day=? AND actor=?",row.date,row.actor).toArray()[0];
              const approved={...JSON.parse(prior?.payload || "{}"),...row.patch};
              this.sql.exec("INSERT OR REPLACE INTO approvals VALUES(?,?,?)",row.date,row.actor,JSON.stringify(approved));
            }
          }
        }
        if (row.readExisting) next.version = crypto.randomUUID();
        if (["no_verificado","guardado_no_confirmado"].includes(input.result) && phases.includes(input.phase)) next.phase = input.phase;
        if (["ficha_no_coincide","sin_cambios","no_verificado"].includes(input.result)) {
          next.state = input.update || input.result === "sin_cambios" ? "revisar" : "reintentar";
          next.version = crypto.randomUUID();
          if (input.update) {
            next.originalChoice = row.originalChoice || row.choice;
            next.update = input.update;
            if (input.update.alternatives) {
              const prior = revisedDay(batch.days.find(d=>d.date===row.date),row).options.find(o=>o.key===row.choice);
              const stillValid = row.update?.alternatives && [input.update.gospel,...input.update.alternatives]
                .some(o=>Object.entries(o).every(([k,v])=>prior?.[k]===v));
              next.choice = stillValid ? row.choice : input.update.recommended;
            } else next.choice = next.originalChoice;
          }
        } else next.state = "confirmada";
        if (input.result === "existente") next.checkedAt = now.toISOString();
        this.persistApproval(batch,next);
        this.save([next]);
        return { status: 200, body: "{}" };
      }
      if (group.some(row => row.result !== (backup ? "relevo" : "en_cola") || now - Date.parse(row.at) > 15 * 60000))
        return { status: 409 };
      if (group.some(r => r.state === "verificar") && input.protocol !== 2) return {status:409};
      const days = group.map(row => {
        const source = batch.days.find(d => d.date === row.date);
        const day = revisedDay(source,row);
        if (row.readExisting && row.state === "verificar") {
          if (row.edit) return {date:row.date,readExisting:true,verifyOnly:row.edit==="preparar",
            expectedGospel:day.citation,expectedSaints:[day.saint?.name,...day.saints.map(s=>s.name)].filter(Boolean),
            edit:row.edit,card:row.card,refHash:row.refHash,record:row.record,before:row.before,patch:row.patch,saint:{name:day.saint?.name || ""}};
          return {date:row.date,verifyOnly:true,readExisting:true,saint:{name:day.saint?.name || ""}};
        }
        const gospel = day?.options.find(o => o.key === row.choice);
        if (!day || !gospel || !eligible(day) || row.saint !== day.saint.key) throw Error("orden");
        return { verifyOnly:row.state === "verificar", date: day.date, title: row.title ?? day.title, originalTitle:day.title, color: day.color, author: day.author,
          season:day.season, originalReference:source.options.find(o=>o.key===(row.originalChoice || row.choice)).reference,
          ...(row.update?.alternatives ? {reviewed:true,variants:day.options.map(o=>o.detail)} : {}),
          reflection: day.reflection, gospel, saint: day.saint };
      });
      this.save(group.map(row => ({ ...row, backup, result: "procesando" })));
      return { status: 200, body: JSON.stringify({ base: batch.base, days }) };
    }
    if (batch.run !== input?.run) return { status: 410 };
    if (path === "/api/destinatario") {
      if (batch.recipient) return { status: 409 };
      this.sql.exec("UPDATE current_week SET payload=? WHERE id=1", JSON.stringify({ ...batch, recipient }));
      return { status: 201, body: "vinculado" };
    }
    if (!recipient || batch.recipient !== recipient) return { status: 403 };
    if (path === "/api/revision") {
      return { status: 200, body: JSON.stringify({
        base: batch.base, run: batch.run, publish, days: batch.days.map(day => {
          const saved = decisions[day.date];
          const latest = revisedDay(day,saved);
          const approval = this.sql.exec("SELECT payload FROM approvals WHERE day=? AND actor=?",day.date,actor).toArray()[0];
          return { ...latest, approved:approval && JSON.parse(approval.payload), title:saved?.title ?? latest.title, readExisting:!!saved?.readExisting, ready: publish ? eligible(latest) : ready(latest),
            original:saved?.update && {gospel:day.options.find(o=>o.key===(saved.originalChoice || saved.choice)),saint:day.saint},
            saved: saved && {
            edit:saved.edit,canSwap:saved.canSwap,canEditReflection:!!saved.refHash,previews:saved.previews,saintPreviews:saved.saintPreviews,partial:saved.partial,corrected:saved.corrected,version:saved.version, checkedAt:saved.checkedAt,
            phase:saved.phase, backup:saved.backup,
            result: active(saved) && now - Date.parse(saved.at) > 20 * 60000 ? "incierto" : saved.result,
            state: saved.state, choice: saved.choice, at: saved.at, observed: saved.observed,
          }};
        }),
      }) };
    }
    const editing=["preparar","corregir"].includes(input.state);
    if (editing && !publish) return {status:409};
    const records = editing ? correction(batch,input,decisions[input.items?.[0]?.date],actor,now)
      : decisionsFor(batch, input, decisions, actor, now);
    if (!records) return { status: 409 };
    if (input.state === "confirmada" && (input.publish === true) !== publish) return { status: 409 };
    if (input.state === "verificar" && (!publish || input.publish !== false)) return {status:409};
    if (!publish || input.state === "pendiente") {
      this.save(records);
      return { status: 200 };
    }
    if (!records.every(r => (r.readExisting && r.state === "verificar") || eligible(batch.days.find(d => d.date === r.date)))) return { status: 409 };
    const ticket = crypto.randomUUID();
    const order = records.map(r => ({ ...r, ticket, result: "en_cola" }));
    this.save(order);
    let job;
    try { job = await this.env.ARMADO.iniciar(ticket); } catch { /* No automatic replay. */ }
    if (batch.base !== bogota(new Date())) return { status: 410 };
    this.save(order.map(r => validRun(job) ? { ...r, job } : { ...r, result: "sin_entrega" }));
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
    const { origin, pathname, searchParams } = new URL(request.url);
    const method = request.method;
    if (origin !== env.REVISION_ORIGIN) return result(403);
    const internal = internalPaths.includes(pathname);
    const delivery = internal || pathname === "/api/semana" || pathname === "/api/destinatario";
    const post = delivery || pathname === "/api/decision" || pathname === "/auth/logout";
    if (method !== (post ? "POST" : "GET")) return result(405);
    if (post && !delivery && request.headers.get("Origin") !== origin) return result(403);
    if (pathname === "/revision.css") return result(200, css, "text/css");
    if (pathname === "/auth/logout") {
      return logout(loginPage(null, "Sesión cerrada. Para volver, abre el enlace del último correo."));
    }
    const run = searchParams.get("revision");
    if (pathname === "/auth/callback") {
      const diagnostic = {stage:"aplicacion"};
      const response = configured(env) && await finishLogin(request, env, result(303), diagnostic).catch(() => null);
      if (response) return response;
      const messages = {
        inicio:"El inicio venció, falta la cookie o se abrió otra solicitud. Usa una sola pestaña.",
        cancelado:"GitHub no completó la autorización.",
        github:"No se pudo completar la consulta a GitHub. Intenta de nuevo.",
        codigo:"El código de GitHub venció o ya se usó. Inicia un acceso nuevo.",
        aplicacion:"No se pudo validar la configuración o los permisos de la aplicación.",
        cuenta:"La cuenta de GitHub no es la autorizada para esta revisión.",
        sesion:"No se pudo iniciar la sesión de revisión."
      };
      // A stale callback must not sign out a valid session in another tab.
      return loginPage(diagnostic.run, messages[diagnostic.stage] +
        (validRun(diagnostic.run) ? "" : " Abre el enlace del último correo."), 403);
    }
    if (pathname === "/auth/login") {
      if (!validRun(run)) return result(400);
      if (!configured(env)) return result(503);
      return startLogin(env, run, result(303));
    }
    const actor = !delivery && configured(env) && await currentEditor(request, env).catch(() => null);
    if (pathname === "/" && !actor) {
      if (!validRun(run)) return loginPage(null, "Abre el enlace del último correo de Dios Hoy.");
      if (!configured(env)) return loginPage(null, "El acceso aún no está configurado.", 503);
      return loginPage(run, "Ingresa con la cuenta autorizada para revisar los siete días. Entrar no confirma ninguna fecha.");
    }
    if (!delivery && !actor) return result(403);
    if (pathname === "/") return result(200, html, "text/html");
    if (pathname === "/cliente.js") return result(200, client, "text/javascript");
    if (!post && pathname !== "/api/revision") return result(404);
    let data = { run };
    if (post) {
      if (request.headers.get("Content-Type") !== "application/json") return result(415);
      const length = Number(request.headers.get("Content-Length"));
      if (!length || length > (pathname === "/api/semana" ? 900000 :
          pathname === "/api/resultado" ? 640000 : 2048)) return result(413);
      const body = await request.arrayBuffer();
      if (body.byteLength !== length) return result(400);
      const signer = internal ? { REVISION_ORIGIN: origin, REVISION_DELIVERY_KEY: env.REVISION_WRITE_KEY,
        REVISION_SESSION_KEY: env.REVISION_SESSION_KEY } : env;
      if ((internal && !enabled(env)) || (delivery && !await validDelivery(request, signer, body))) return result(403);
      if (pathname === "/api/semana") {
        const accepted = await inbox(env, null).receive(body);
        return result(accepted.status, accepted.body);
      }
      try { data = JSON.parse(new TextDecoder().decode(body)); } catch { return result(400); }
    }
    if (!validRun(data?.run)) return result(400);
    let recipient = null;
    if (pathname === "/api/destinatario") {
      const allowed = editor(env);
      if (!allowed || data.recipient !== await recipientKey(data.run, allowed.email)) return result(403);
      recipient = data.recipient;
    } else if (actor?.email) {
      recipient = await recipientKey(data.run, actor.email);
    }
    const store = inbox(env, data.run);
    const { status, body } = await store.handle(pathname, data, actor?.id || null, recipient);
    return result(status, body, pathname === "/api/revision" ? "application/json" : "text/plain");
  },
};
