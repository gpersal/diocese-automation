import test from "node:test";
import assert from "node:assert/strict";
import { accessOnly, verifyPrivatePage } from "./access.mjs";

const login = { stage:"sesion_confirmada", signals:["post_autorizado","http_200","respuesta_entregada"] };
const calendarUrl = "https://admin.diocesisdeneiva.org/espiritualidad/dios-hoy";
const step = { do: async (name, config, fn) => {
  assert.equal(name, "Acceso al panel");
  assert.equal(config.retries.limit, 0);
  return fn();
} };

function fixture({status=200, redirect=false, challenge=false, visible=true, count=1, password=false}={}) {
  const view = {
    filter:()=>view, first:()=>view, count:async()=>count,
    waitFor:async()=>{ if (!visible) throw Error("not visible"); },
  };
  return {
    goto:async url=>{
      assert.equal(url, calendarUrl);
      return { status:()=>status, ok:()=>status===200, headers:()=>challenge?{"cf-mitigated":"challenge"}:{} };
    },
    url:()=>redirect ? "https://admin.diocesisdeneiva.org/auth/login" : calendarUrl,
    getByRole:(role,{name})=>{
      assert.equal(role,"button");
      assert.ok(name.test("diciembre 2026"));
      return {};
    },
    locator:name=>name==="main section" ? view : { isVisible:async()=>password },
  };
}

test("el acceso aislado requiere tanto la respuesta al envío como la vista privada",async()=>{
  const output = await accessOnly(step, async()=>({...await verifyPrivatePage(fixture(),login),login,private:"omitido"}));
  assert.equal(output.status,"verificado");
  assert.equal(output.http,200);
  assert.equal(output.calendar,true);
  assert.equal(output.private,undefined);
  for (const options of [{status:401},{status:403},{challenge:true},{redirect:true},
    {visible:false},{count:2},{password:true}]) {
    const data = await accessOnly(step,()=>verifyPrivatePage(fixture(options),login));
    assert.equal(data.status,"sin_verificar");
    assert.equal(data.calendar,false);
  }
});
test("no abre el calendario cuando falta evidencia del envío o hubo una repetición bloqueada",async()=>{
  for (const signals of [[],["post_autorizado","http_401"],[...login.signals,"post_repetido_bloqueado"]]) {
    assert.deepEqual(await verifyPrivatePage({}, {...login,signals}), {reason:"envio_no_confirmado"});
  }
});
test("error de CPU o falta de secretos no equivale a una contraseña inválida",async()=>{
  const noSecrets = await accessOnly(step,async()=>({reason:"panel_sin_credenciales"}));
  assert.equal(noSecrets.status,"sin_verificar");
  const stopped = await accessOnly(step,async()=>{throw Error("Worker exceeded CPU time limit.");});
  assert.equal(stopped.reason,"acceso_limite_cpu");
  assert.equal(stopped.calendar,false);
});
