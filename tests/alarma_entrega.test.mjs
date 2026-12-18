import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { runWeek, scheduledId, week } from "../cloudflare/ordo-entrega/entrega.mjs";

const now = Date.parse("2026-12-17T18:00:00Z");
const { base, dates } = week(now);
const event = { instanceId: "ordo-" + base, timestamp: new Date(now) };
const rows = dates.map((date, i) => {
  const feria = date === "2026-12-24";
  const heading = feria ? "24 de diciembre, jueves. Feria privilegiada, Morado" :
    (18+i) + " diciembre, " + ["viernes","sábado","domingo","lunes","martes","miércoles","jueves"][i] +
    ". 3ª Sem. de Adviento, Feria, Morado";
  return { date, heading, celebration: heading, edition: "Ordo 2027", valid_from: "2026-11-29",
    valid_to: "2027-11-27", scope: "Colombia", extracted_at: new Date(now).toISOString(),
    source: "https://web-ordo-colombiano.cec.org.co/liturgico",
    detail: "https://web-ordo-colombiano.cec.org.co/detalle-dia-liturgico",
    season: "Tiempo de Adviento", variant: "misa_unica", citation: feria ? "Lc 1,67-79" : "Mt 1,18-24",
    private: "never-forward-this" };
});

function fixture(options = {}) {
  const calls = [], packets = [];
  const env = {
    ORDO_HABILITADO: base, GITHUB_DISPATCH_TOKEN: "fake-demo",
    BROWSER: {
      limits: async () => options.quota ?? { usedBrowserTimeSeconds: 10, activeSessions: [] },
      script: async (code, settings) => {
        calls.push("browser");
        assert.equal(settings.timeout, 60000);
        assert.equal(code.includes("fake-demo"), false);
        // The reader also contains dates of editorial decisions. Only its argument is a request.
        const requested = code.match(/\.collect\(page, (\[[^\]]*\]), async/);
        assert.deepEqual(JSON.parse(requested[1]), options.expected ?? dates);
        const body = { success: true, result: { items: options.rows || rows } };
        return new Response(options.malformed ? "malformed" : JSON.stringify(body), {
          status: options.status ?? 200, headers: { "cf-browser-session-id": "fake-session", "x-browser-ms-used": "23456" },
        });
      },
      closeSession: async id => {
        calls.push("close:" + id);
        if (options.closeError) throw Error("close");
        return { status: "closed" };
      },
    },
  };
  const api = async (url, init) => {
    assert.equal(init.redirect, "error");
    if (url.endsWith(".yml")) return Response.json({ state: options.inactive ? "disabled_manually" : "active" });
    if (url.includes("/runs?")) return Response.json({ total_count: 0, workflow_runs: [], ...options.history });
    if (url.endsWith("/jobs")) return Response.json(options.receipt);
    if (url.endsWith("/dispatches")) {
      calls.push("dispatch");
      assert.equal(init.method, "POST");
      const data = JSON.parse(init.body);
      assert.equal(data.ref, "main");
      packets.push(data.inputs);
      if (options.lost) throw Error("unexpected disconnect");
      return Response.json({ workflow_run_id: 23 }, { status: options.reject ? 403 : 200 });
    }
    assert.ok(url.endsWith("/runs/23"));
    calls.push("poll");
    return Response.json({ id: 23, status: "completed", conclusion: options.conclusion || "success" });
  };
  const step = { do: async (_, settings, run) => {
    assert.equal(settings.retries.limit, 0);
    return run();
  }, sleep: async () => {} };
  return { calls, packets, env, run: () => runWeek(step, options.event || event, env, api, () => options.time ?? now) };
}

const accepted = { name: "Enviar un único resumen o diagnóstico con Gmail", conclusion: "success" };
const rejected = { name: "Gmail no aceptó el envío", conclusion: "success" };
function morning() {
  let state = {};
  function turn(hour, previous, receipt, extra = {}) {
    const time = Date.parse(base + "T" + hour + ":30:00Z");
    const job = receipt === "skipped" ? { conclusion: "skipped" } : { steps: receipt ?? [accepted] };
    const f = fixture({ time, event: { instanceId: scheduledId(time), timestamp: new Date(time) },
      history: { total_count: previous.length, workflow_runs: previous },
      receipt: { total_count: 1, jobs: [{ name: "correo", ...job }] },
      rows: rows.map(r => ({ ...r, extracted_at: new Date(time).toISOString() })), ...extra });
    f.env.ORDO_HABILITADO = "diario";
    f.env.LECTURAS = { getByName: () => ({
      claim: async () => true, load: async () => structuredClone(state), save: async data => { state = structuredClone(data); },
    }) };
    return f;
  }
  return turn;
}

const firstRun = { id: 23, status: "completed", display_title: "ordo-" + base + "-0630", run_attempt: 1 };

test("06:30, 07:30, 08:30 Bogotá: Gmail aceptado evita otros navegadores y entregas", async () => {
  const turn = morning();
  const first = turn(11, []);
  await first.run();
  assert.equal(first.packets[0].clave, firstRun.display_title);
  for (const hour of [12, 13]) {
    const f = turn(hour, [firstRun]);
    assert.equal((await f.run()).state, "gmail_aceptado");
    assert.deepEqual(f.calls, []);
  }
  assert.throws(() => scheduledId(now));
});

test("fallo del panel o rechazo explícito: se recuperan las siete citas sin nueva sesión", async () => {
  for (const receipt of ["skipped", [{ ...accepted, conclusion: "failure" }, rejected]]) {
    const turn = morning();
    await assert.rejects(turn(11, [], receipt, { conclusion: "failure" }).run());
    const f = turn(13, [firstRun], receipt);
    // The simulated previous and current jobs both fail; the batch must still be reused.
    await assert.rejects(f.run(), /actions_fallo/);
    assert.deepEqual(f.calls, ["dispatch", "poll"]);
    assert.deepEqual(JSON.parse(f.packets[0].lote).reused, dates);
    assert.equal(JSON.parse(f.packets[0].lote).attempts, 0);
    const py = spawnSync("python3", ["-c", [
      "import datetime as d, json, sys; sys.path.insert(0, 'scripts')",
      "from alarma_entrega import validate",
      "env=dict(GITHUB_ACTIONS='true',RUNNER_ENVIRONMENT='github-hosted',GITHUB_REF='refs/heads/main',",
      " GITHUB_REPOSITORY='gpersal/diocese-automation',GITHUB_EVENT_NAME='workflow_dispatch',",
      " GITHUB_RUN_ATTEMPT='1',ORDO_ACTOR_ID='1',GITHUB_ACTOR_ID='1',ORDO_CORREO='diario',ORDO_TURNO='0830')",
      "_,data=validate(json.load(sys.stdin),env,d.datetime.fromisoformat('2026-12-17T13:30:05+00:00'))",
      "assert sum(bool(r.get('citation')) for r in data['items'])==7 and data['browser_attempts']==0",
    ].join("\n")], {input: JSON.stringify(f.packets[0]), encoding: "utf8"});
    assert.equal(py.status, 0, py.stderr);
  }
});

test("fallo parcial del Ordo: consulta únicamente la fecha pendiente", async () => {
  const turn = morning();
  const subset = rows.slice(1).map(row => ({ ...row, extracted_at: base + "T11:30:00Z" }));
  await assert.rejects(turn(11, [], "skipped", {rows: subset, conclusion: "failure"}).run());
  const backup = turn(12, [firstRun], "skipped", {expected: dates.slice(0, 1)});
  await assert.rejects(backup.run(), /actions_fallo/);
  const batch = JSON.parse(backup.packets[0].lote);
  assert.deepEqual(batch.reused, dates.slice(1));
  assert.equal(batch.items.filter(r => r.citation).length, 7);
});

test("sin correo confirmado, entrega sin ID o trabajo en curso: no se repite a ciegas", async () => {
  const turn = morning();
  await assert.rejects(turn(11, [], null, {lost: true}).run());
  const lost = turn(12, []);
  await assert.rejects(lost.run(), /no_conciliada/);
  const pending = turn(12, [{ ...firstRun, status: "in_progress" }]);
  assert.equal((await pending.run()).state, "en_curso");
  const uncertain = turn(13, [firstRun], [{...accepted, conclusion: "failure"}]);
  await assert.rejects(uncertain.run(), /gmail_sin_confirmar/);
  assert.deepEqual([...lost.calls, ...pending.calls, ...uncertain.calls], []);
});

test("el runtime del Worker acepta redirect:error sin seguir redirecciones de GitHub", () => {
  const config = JSON.parse(readFileSync(new URL("../cloudflare/ordo-entrega/wrangler.jsonc", import.meta.url)));
  const flags = config.compatibility_flags ?? [];
  assert.ok(config.compatibility_date >= "2026-12-22" || flags.includes("fetch_redirect_error"));
  assert.ok(!flags.includes("no_fetch_redirect_error"));
});

test("semana de Bogotá cruza año y se calcula antes de medianoche local", () => {
  const result = week(Date.parse("2027-01-01T04:59:59Z"));
  assert.equal(result.base, "2026-12-31");
  assert.equal(result.dates[6], "2027-01-07");
});

test("una sola sesión y entrega apta para el receptor Python, sin secretos ni datos extra", async () => {
  const f = fixture();
  const result = await f.run();
  assert.deepEqual(f.calls, ["browser", "close:fake-session", "dispatch", "poll"]);
  assert.deepEqual(result.usage, [{ ms: 23456, close: "closed" }]);
  const raw = JSON.stringify(f.packets[0]);
  assert.doesNotMatch(raw, /fake-session|fake-demo|never-forward-this/);
  const py = spawnSync("python3", ["-c", [
    "import json,sys,datetime as dt",
    "sys.path.insert(0, 'scripts')",
    "from alarma_entrega import validate",
    "env=dict(GITHUB_ACTIONS='true',RUNNER_ENVIRONMENT='github-hosted',GITHUB_REF='refs/heads/main',",
    " GITHUB_REPOSITORY='gpersal/diocese-automation',GITHUB_EVENT_NAME='workflow_dispatch',",
    " GITHUB_RUN_ATTEMPT='1',ORDO_ACTOR_ID='123',GITHUB_ACTOR_ID='123')",
    "base, data=validate(json.load(sys.stdin),env,dt.datetime.fromisoformat('2026-12-17T18:00:10+00:00'))",
    "assert len(data['items']) == 7 and all(row.get('citation') for row in data['items'])",
    "assert data['items'][-1]['citation'] == 'Lc 1,67-79' and data['items'][-1]['season'] == 'Tiempo de Adviento'",
  ].join("\n")], { input: raw, encoding: "utf8" });
  assert.equal(py.status, 0, py.stderr);
});

test("el lote conserva las formas de Navidad y Python revalida el día y la forma larga", async () => {
  const time = Date.parse("2026-12-18T11:30:00Z");
  const { base, dates } = week(time);
  const heading = "25 de diciembre, viernes. EN EL DÍA DE LA SOLEMNIDAD, Solemnidad, Blanco";
  const christmas = { ...rows[0], date: dates[6], heading, celebration: heading,
    season: "Tiempo de Navidad", mass: "del_dia", reading_form: "larga", citation: "Jn 1,1-18",
    summary_citation: "Jn 1,1-18 (forma larga) o Jn 1,1-5.9-14 (forma breve)" };
  const f = fixture({ time, event: { instanceId: "ordo-" + base, timestamp: new Date(time) }, expected: dates,
    rows: [...rows.slice(1), christmas].map(row => ({ ...row, extracted_at: new Date(time).toISOString() })) });
  f.env.ORDO_HABILITADO = base;
  await f.run();
  const py = spawnSync("python3", ["-c", [
    "import json,sys,datetime as dt",
    "sys.path.insert(0, 'scripts')",
    "from alarma_entrega import validate",
    "from alarma_operativa import build",
    "env=dict(GITHUB_ACTIONS='true',RUNNER_ENVIRONMENT='github-hosted',GITHUB_REF='refs/heads/main',",
    " GITHUB_REPOSITORY='gpersal/diocese-automation',GITHUB_EVENT_NAME='workflow_dispatch',",
    " GITHUB_RUN_ATTEMPT='1',ORDO_ACTOR_ID='123',GITHUB_ACTOR_ID='123')",
    "base,data=validate(json.load(sys.stdin),env,dt.datetime.fromisoformat('2026-12-18T11:30:10+00:00'))",
    "assert all(r.get('citation') for r in data['items'])",
    "day=build(base,data,{},{},{})['days'][-1]",
    "assert day['ordo']['citation']=='Jn 1,1-18' and day['ordo']['provenance']['reading_form']=='larga'",
    "assert day['saint_selection']=={'source':'plantilla_navidad','status':'verificado'}",
  ].join("\n")], { input: JSON.stringify(f.packets[0]), encoding: "utf8" });
  assert.equal(py.status, 0, py.stderr);
});

test("sin autorización, receptor inactivo o ejecución previa no se adquiere navegador", async () => {
  for (const opts of [{}, { inactive: true }, { history: { total_count: 1,
    workflow_runs: [{ display_title: event.instanceId, status: "completed" }] } }]) {
    const f = fixture(opts);
    if (!Object.keys(opts).length) delete f.env.ORDO_HABILITADO;
    await assert.rejects(f.run);
    assert.deepEqual(f.calls, []);
  }
});

test("la segunda prueba requiere permiso exacto, un fallo previo y ninguna revalidación", async () => {
  const previous = { display_title: event.instanceId, status: "completed", id: 23, conclusion: "failure" };
  const clave = event.instanceId + "-verificar-23";
  const check = (runs, permit) => {
    const f = fixture({ event: { ...event, instanceId: clave },
      history: { total_count: runs.length, workflow_runs: runs } });
    f.env.ORDO_HABILITADO = permit;
    return f;
  };
  for (const f of [check([], clave), check([previous], base), check([previous], "diario"),
    check([{ ...previous, id: 24 }], clave), check([{ ...previous, conclusion: "success" }], clave),
    check([previous, { ...previous, display_title: clave }], clave),
    check([{ ...previous, status: "in_progress" }], clave)]) {
    await assert.rejects(f.run);
    assert.deepEqual(f.calls, []);
  }
  const allowed = check([previous], clave);
  await allowed.run();
  assert.deepEqual(allowed.calls, ["browser", "close:fake-session", "dispatch", "poll"]);
  assert.equal(allowed.packets[0].clave, clave);
});

test("ensayo de formato: permiso fechado, éxito original y sin otras repeticiones", async () => {
  const first = {display_title: event.instanceId, status: "completed", id: 23, conclusion: "success"};
  const key = first.display_title + "-ensayo-23";
  const check = (runs, permission = key) => {
    const f = fixture({event: {...event, instanceId:key}, history: {total_count:runs.length, workflow_runs:runs}});
    f.env.ORDO_HABILITADO = permission;
    return f;
  };
  for (const f of [check([]), check([first], "diario"), check([first], base), check([{...first, id: 42}]),
    check([{...first, conclusion:"failure"}]), check([first, {...first, display_title:key}])]) {
    await assert.rejects(f.run);
    assert.deepEqual(f.calls, []);
  }
  const f = check([first]);
  await f.run();
  assert.equal(f.packets[0].clave, key);
  assert.equal(f.calls.filter(c => c === "browser").length, 1);
});

test("solo sustituye un ensayo fallido con correo omitido y autorización vinculada a ese intento", async () => {
  const first = {display_title:event.instanceId, id:11, run_attempt:1, status:"completed", conclusion:"success"};
  const failed = {...first, id:12, display_title:event.instanceId+"-ensayo-11", conclusion:"failure"};
  const key = event.instanceId + "-ensayo-12";
  const check = (runs, mail, permission = key) => {
    const f = fixture({event:{...event,instanceId:key}, history:{total_count:runs.length,workflow_runs:runs},
      receipt:{total_count:1,jobs:[{name:"correo",conclusion:mail}]}});
    f.env.ORDO_HABILITADO = permission;
    return f;
  };
  for (const f of [check([first,failed],"success"), check([first,failed],"failure"),
    check([first,failed],"skipped",base), check([first,{...failed,run_attempt:2}],"skipped"),
    check([first,failed,{...failed,display_title:key}],"skipped")]) {
    await assert.rejects(f.run);
    assert.deepEqual(f.calls, []);
  }
  const f = check([failed,first],"skipped");
  await f.run();
  assert.deepEqual(f.calls, ["browser","close:fake-session","dispatch","poll"]);
});

test("la espera de disponibilidad no abre sesiones ni repite la entrega", async () => {
  const ready = {usedBrowserTimeSeconds:27,activeSessions:[],allowedBrowserAcquisitions:1};
  for (const [limits, reason, probes] of [
    [{activeSessions:[{id:"privado"}]},"sesion_activa",3],
    [{allowedBrowserAcquisitions:0},"sin_aperturas",3],
    [{timeUntilNextAllowedBrowserAcquisition:1},"espera_apertura",3],
    [{usedBrowserTimeSeconds:550},"saldo_insuficiente",1],
    [{usedBrowserTimeSeconds:NaN},"saldo_desconocido",1]]) {
    const f = fixture();
    let n = 0;
    f.env.BROWSER.limits = async () => { n++; return {...ready,...limits}; };
    await f.run();
    assert.equal(n, probes);
    assert.deepEqual(f.calls, ["dispatch","poll"]);
    assert.equal(JSON.parse(f.packets[0].lote).items[0].reason, "browser_run_"+reason);
    assert.ok(!f.packets[0].lote.includes("privado"));
  }
  const f = fixture();
  const sequence = [{...ready,allowedBrowserAcquisitions:0},{...ready,timeUntilNextAllowedBrowserAcquisition:1},ready];
  f.env.BROWSER.limits = async () => sequence.shift();
  await f.run();
  assert.deepEqual(f.calls, ["browser","close:fake-session","dispatch","poll"]);
  assert.equal(sequence.length,0);
});

test("cuota insuficiente, desconocida o en uso: cero sesiones, siete diagnósticos", async () => {
  for (const quota of [{}, { usedBrowserTimeSeconds: 564, activeSessions: [] },
    { usedBrowserTimeSeconds: 1, activeSessions: [{}] },
    { usedBrowserTimeSeconds: 1, activeSessions: [], timeUntilNextAllowedBrowserAcquisition: 4 }]) {
    const f = fixture({ quota });
    await f.run();
    assert.deepEqual(f.calls, ["dispatch", "poll"]);
    const packet = JSON.parse(f.packets[0].lote);
    assert.equal(packet.attempts, 0);
    assert.equal(packet.items.length, 7);
    assert.ok(packet.items.every(row => row.status === "sin_verificar" && row.reason.startsWith("browser_run_")));
  }
});

test("se preservan cinco días sanos si uno falta y otro se duplica", async () => {
  const f = fixture({ rows: [rows[0], ...rows.slice(0, 6)], closeError: true });
  await f.run();
  const packet = JSON.parse(f.packets[0].lote);
  assert.equal(packet.items[0].reason, "ordo_fecha_duplicada");
  assert.equal(packet.items[6].reason, "ordo_fecha_sin_cobertura");
  assert.equal(packet.items.filter(row => row.citation).length, 5);
  assert.equal(packet.usage[0].close, "sin_confirmar");
});

test("cierra incluso con error o cuerpo inválido y no reintenta el navegador", async () => {
  for (const opts of [{ status: 403 }, { malformed: true }]) {
    const f = fixture(opts);
    await f.run();
    assert.deepEqual(f.calls, ["browser", "close:fake-session", "dispatch", "poll"]);
    assert.ok(JSON.parse(f.packets[0].lote).items.every(row => !row.citation));
  }
});

test("no vuelve a solicitar el Ordo ni repite el POST tras un desenlace incierto", async () => {
  for (const opts of [{ lost: true }, { reject: true }, { conclusion: "failure" }]) {
    const f = fixture(opts);
    await assert.rejects(f.run);
    assert.equal(f.packets.length, 1);
    assert.equal(f.calls.filter(call => call === "browser").length, 1);
  }
});
