import assert from "node:assert/strict";
import test from "node:test";
import { runRemote, scriptFor } from "../scripts/alarma_browser_run.mjs";
import { weekHeadings } from "../scripts/alarma_ordo_calendario.mjs";

const dates = Array.from({ length: 7 }, (_, i) => "2026-12-" + (15 + i));
const headers = ["13 diciembre, domingo. 3ª Sem. de Adviento, Morado o Rosado",
  "14 diciembre, lunes. Memoria, Blanco", "15 diciembre, martes. 3ª Sem. de Adviento, Feria, Morado",
  "16 diciembre, miércoles. 3ª Sem. de Adviento, Feria, Morado", "17 de diciembre, jueves. Feria privilegiada, morado"];
const credentials = { account: "a".repeat(32), token: "private-test-token" };
const session = "12345678-1234-1234-1234-123456789012";
const metered = {"cf-browser-session-id":session, "x-browser-ms-used":"31082"};

test("cierra únicamente la sesión de Ordo, también ante error, sin revelar el identificador", async () => {
  for (const status of [200,403,429]) {
    const calls = [];
    const api = async (url, opts) => {
      calls.push(opts.method);
      if (opts.method === "POST") {
        return Response.json({success:true,result:{items:dates.map(date=>({date}))}}, {status,headers:metered});
      }
      assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/"+credentials.account+
        "/browser-rendering/devtools/browser/"+session);
      assert.equal(opts.redirect,"error");
      return Response.json({status:"closing"});
    };
    const result = await runRemote(dates,credentials,api);
    assert.deepEqual(calls,["POST","DELETE"]);
    assert.equal(result.items.length,status === 200 ? 7:0);
    assert.deepEqual(result.usage,[{ms:31082,close:"closing"}]);
    assert.ok(!JSON.stringify(result).includes(session));
  }
});

test("cierra antes de reintentar y un cierre incierto no descarta citas ni reenvía la consulta", async () => {
  const calls = [];
  const api = async (_,opts) => {
    calls.push(opts.method);
    if (opts.method === "DELETE") throw Error("privado");
    if (calls.length === 1) return new Response("",{status:503,headers:metered});
    return Response.json({success:true,result:{items:[{date:dates[0]}]}},{headers:metered});
  };
  const result = await runRemote(dates,credentials,api,async()=>{});
  assert.deepEqual(calls,["POST","DELETE","POST","DELETE"]);
  assert.equal(result.items.length,1);
  assert.equal(result.usage.length,2);
  assert.ok(result.usage.every(entry=>entry.close==="sin_confirmar"));
  assert.doesNotMatch(JSON.stringify(result),/privado/);
});

test("no usa un encabezado mal formado como ruta ni lo escribe en el resumen", async () => {
  let calls=0;
  const result=await runRemote(dates,credentials,async()=>{
    calls++;
    return new Response("privado",{headers:{"cf-browser-session-id":"../privado","x-browser-ms-used":"privado"}});
  });
  assert.equal(calls,1);
  assert.equal(result.reason,"browser_run_formato_invalido");
  assert.deepEqual(result.usage,[{ms:null,close:"sin_referencia"}]);
});

test("el listado conserva el domingo, no cruza ediciones ni sustituye un detalle distinto", () => {
  assert.deepEqual(weekHeadings(dates[2], headers, headers[4]), headers);
  assert.deepEqual(weekHeadings(dates[2], headers.slice(1), headers[4]), []);
  assert.deepEqual(weekHeadings(dates[2], headers, headers[4] + " o Rojo"), [headers[4]]);
  assert.deepEqual(weekHeadings(dates[2], headers.slice(2), headers[4] + " o Rojo"), [headers[4]]);
  assert.deepEqual(weekHeadings(dates[2], [...headers, headers[1]], headers[4]), []);
});

test("el programa enviado a Browser Run es autónomo y se detiene ante un desafío", async () => {
  const code = scriptFor(dates);
  assert.doesNotMatch(code, /import |process\.|node:|DIOCESIS|CLOUDFLARE_/);
  const fn = Function("return (" + code + ")")();
  let visits = 0;
  const page = { setDefaultTimeout() {}, goto: async () => {
    visits++;
    return { headers: () => ({ "cf-mitigated": "challenge" }) };
  } };
  const result = await fn({ page });
  assert.equal(visits, 1);
  assert.deepEqual(result.items.map(row => row.date), dates);
  assert.ok(result.items.every(row => row.reason === "cloudflare_desafio"));
});

test("solo se envían el lector y las siete fechas; un 503 transitorio admite un segundo intento", async () => {
  let calls = 0;
  const api = async (url, opts) => {
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/" + credentials.account +
      "/browser-run/script?keep_alive=10000&recording=false");
    assert.equal(opts.redirect, "error");
    const payload = JSON.parse(opts.body);
    assert.equal(payload.library, "playwright");
    assert.equal(payload.code, scriptFor(dates));
    assert.ok(!opts.body.includes(credentials.token));
    if (++calls === 1) return new Response("", {status: 503});
    return Response.json({ success: true, result: { items: [{ date: dates[0], citation: "Lc 1,5-25" }] } });
  };
  const result = await runRemote(dates, credentials, api, async () => {});
  assert.equal(calls, 2);
  assert.equal(result.items[0].citation, "Lc 1,5-25");
  assert.equal(result.attempts, 2);
});

test("sin configuración, rechazo, desafío o formato desconocido: sin fallback ni reenvío", async () => {
  for (const [key, make, reason] of [
    [{}, null, "browser_run_no_configurado"],
    [credentials, () => new Response("privado", {status: 403}), "browser_run_http_403"],
    [credentials, () => new Response("", {status: 503, headers: {"cf-mitigated": "challenge"}}), "cloudflare_desafio"],
    [credentials, () => Response.json({success: false, errors: ["privado"]}), "browser_run_formato_invalido"],
  ]) {
    let count = 0;
    const response = await runRemote(dates, key, async () => { count++; return make(); });
    assert.equal(count, make ? 1 : 0);
    assert.equal(response.reason, reason);
    assert.equal(response.items.length, 0);
    assert.ok(!JSON.stringify(response).includes("privado"));
  }
});
