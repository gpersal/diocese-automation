import test from "node:test";
import assert from "node:assert/strict";
import { loginTrace, watchNavigation } from "./login.mjs";
import { EventEmitter } from "node:events";
import { checkpoint } from "./checkpoint.mjs";

test("el corte de CPU del Workflow no se confunde con autenticación ni se reintenta", async () => {
  for (const [message,reason] of [["Worker exceeded CPU time limit.","panel_limite_cpu"],
    ["fallo privado","panel_paso_fallido"]]) {
    let attempts = 0;
    const step = { async do(name, config, run) {
      assert.equal(config.retries.limit, 0);
      return run();
    } };
    const result = await checkpoint(step,"Panel solo lectura","panel",async () => {
      attempts++;
      throw new Error(message);
    });
    assert.equal(attempts,1);
    assert.deepEqual(result,{reason});
  }
});

test("las trazas no contienen cuerpos, mensajes, URL ni valores introducidos", () => {
  const { observe, snapshot } = loginTrace();
  for (const label of ["abrir_formulario", "formulario_http_200", "llenar_clave",
    "ignorar-privado", "http_400{dato}", "post_autorizado", "http_401", "esperar_sesion"]) observe(label);
  const result = snapshot(Object.assign(new Error("privado"), { name:"TimeoutError" }));
  assert.deepEqual(result, { stage:"esperar_sesion", formRequests:1,
    signals:["formulario_http_200","post_autorizado","http_401"],failure:"tiempo_agotado" });
});
test("las respuestas de otros sitios y las rutas privadas no se registran", () => {
  const page = new EventEmitter();
  page.mainFrame = () => page;
  const trace = loginTrace();
  watchNavigation(page,trace.observe);
  const request = () => ({ isNavigationRequest:()=>true, frame:()=>page, redirectedFrom:()=>null });
  for (const url of ["https://example.org/dashboard", "https://admin.diocesisdeneiva.org/dashboard?param=privado"])
    page.emit("response", {request,url:()=>url,status:()=>200});
  assert.deepEqual(trace.snapshot().signals, ["destino_autenticado","destino_http_200"]);
});
