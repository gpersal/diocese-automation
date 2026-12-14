import assert from "node:assert/strict";
import test from "node:test";
import { runRemote, scriptFor } from "../scripts/alarma_browser_run.mjs";
import { weekHeadings } from "../scripts/alarma_ordo_calendario.mjs";

const dates = Array.from({ length: 7 }, (_, i) => "2026-12-" + (15 + i));
const headers = ["13 diciembre, domingo. 3ª Sem. de Adviento, Morado o Rosado",
  "14 diciembre, lunes. Memoria, Blanco", "15 diciembre, martes. 3ª Sem. de Adviento, Feria, Morado",
  "16 diciembre, miércoles. 3ª Sem. de Adviento, Feria, Morado", "17 de diciembre, jueves. Feria privilegiada, morado"];
const credentials = { account: "a".repeat(32), token: "private-test-token" };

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
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/" + credentials.account + "/browser-run/script");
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
