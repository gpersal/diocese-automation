// Exercise the packaged Worker on workerd without network, a real Workflow or a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

test("programación de Bogotá, pausa, disparos simultáneos y aislamiento de la caché", async t => {
  const config = "../ordo-entrega/wrangler.jsonc";
  const { vars, triggers } = JSON.parse(readFileSync(config, "utf8"));
  assert.deepEqual(triggers.crons, ["30 11,12,13 * * *"]);
  assert.equal(vars.ORDO_HABILITADO, "diario");
  const dir = mkdtempSync(join(tmpdir(), "turnos-prueba-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync("node_modules/.bin/wrangler", ["deploy", "--dry-run", "--outdir", dir,
    "--config", config], {
    env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" },
  });
  const code = `
    import worker from "./worker.js";
    export { LecturasDiarias } from "./worker.js";
    export default {
      async fetch(request, env) {
        const base = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Bogota"}).format(new Date());
        const cache = env.LECTURAS.getByName(base);
        const shadow = env.LECTURAS.getByName("otra-fecha");
        const started = [];
        const mock = { SEMANA: {create: ({id}) => started.push(id)} };
        const scheduledTime = Date.parse(base + "T11:30:00Z");
        await worker.scheduled({ scheduledTime }, mock);
        const off = started.length;
        mock.ORDO_HABILITADO = env.ORDO_HABILITADO;
        for (const hour of [11, 12, 13]) {
          await worker.scheduled({ scheduledTime: Date.parse(base + "T" + hour + ":30:00Z") }, mock);
        }
        const locks = await Promise.all([cache.claim("0630", base), cache.claim("0630", base)]);
        await cache.save({ base, slot:"0630", items:["dato de prueba"] });
        return Response.json({off, started, base, locks, saved: await cache.load(), empty: await shadow.load(),
          competing: await cache.claim("0730", base)});
      }
    };`;
  const emulator = new Miniflare(convertV4MiniflareOptions({
    name: "turnos", compatibilityDate: "2026-12-01", modulesRoot: dir, bindings: vars,
    modules: [{ type:"ESModule", path:join(dir, "entry.js"), contents:code },
      { type:"ESModule", path:join(dir, "worker.js") }],
    durableObjects: { LECTURAS: { className:"LecturasDiarias", useSQLite:true } },
    outboundService: () => { throw Error("no debe consultar fuentes"); },
  }));
  t.after(() => emulator.dispose());
  const response = await emulator.dispatchFetch("https://turnos.test/");
  const result = await response.text();
  assert.equal(response.status, 200, result.slice(0, 450));
  const data = JSON.parse(result);
  assert.equal(data.off, 0);
  assert.deepEqual(data.started, ["0630", "0730", "0830"].map(slot => "ordo-" + data.base + "-" + slot));
  assert.equal(data.locks.filter(Boolean).length, 1);
  assert.equal(data.competing, false);
  assert.deepEqual(data.saved.items, ["dato de prueba"]);
  assert.deepEqual(data.empty, {});
});
