import test from "node:test";
import assert from "node:assert/strict";
import { createDay, unchanged, validatePost, preflight, filterFreeDates } from "../scripts/armado_confirmado.mjs";

test("solo pasan fechas libres; fecha ocupada durante el cotejo no abre formulario", async () => {
  const results = [];
  const days = ["presente","ambiguo","error","faltante"].map(date => ({date}));
  const free = await filterFreeDates(null, days, (d,r) => results.push(r), async (_,date) => {
    if (date === "error") throw Error();
    return {status:date};
  });
  assert.deepEqual(results,["existente","no_verificado","no_verificado"]);
  assert.deepEqual(free,[days[3]]);
});

test("permite comprobar el formulario tras espera transitoria, nunca ante rechazo", async () => {
  for (const [stage, status, retry, allowed] of [["conexion",0,true,true],["http",403,false,false],
    ["desafio",403,true,false],["http",200,false,true]]) {
    assert.equal(await preflight(async () => ({stage,status,retry,ok:status===200,ms:1})),allowed);
  }
});

test("un día presente no depende de la disponibilidad de miniaturas ni permite otra alta", async () => {
  assert.equal(await createDay(null,day,base,{}, {
    readDay:async()=>({status:"presente"})
  }), "existente");
});

const base = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Bogota"}).format(new Date());
const date = new Date(Date.parse(base) + 86400000).toISOString().slice(0,10);
const day = { date, title:"Día de prueba", color:"Verde", reflection:"Reflexión del día:", author:"Ejemplo",
  gospel:{ reference:"Juan 1, 1 - 18",name:"Ejemplo",detail:"/espiritualidad/evangelios/42",image:"foto" },
  saint:{ name:"San Ejemplo",detail:"/espiritualidad/santos/23",image:"foto" } };
const inventory = {
  coverage:{ evangelios:{complete:true}, santos:{complete:true} },
  evangelios:[{ reference:day.gospel.reference, title:"Ejemplo", detail_path:day.gospel.detail,
    reference_literal:true, admin_id:"42", preview:"foto" }],
  santos:[{ name:"San Ejemplo", detail_path:day.saint.detail, admin_id:"23", preview:"foto" }],
};

for (const [kind,card] of [["evangelios",day.gospel],["santos",day.saint]]) {
  inventory[kind][0].content_hash = card.contentHash = "a".repeat(64);
}

test("una ficha cambiada o sin evidencia no autoriza el alta", async () => {
  for (const kind of ["evangelios","santos"]) {
    for (const diff of [{content_hash:"b".repeat(64)}, {content_hash:undefined}, {preview:"nueva"}, {preview:undefined}]) {
      const input = structuredClone(inventory);
      Object.assign(input[kind][0],diff);
      const result = await createDay(null,day,base,input,{
        readDay:async()=>({status:"faltante",gospel:[],saint:[]})
      });
      assert.equal(result,"ficha_no_coincide");
    }
  }
});

test("verificar no abre el alta aunque todo coincida", async () => {
  const result = await createDay(null,{...day,verifyOnly:true},base,inventory,{
    readDay:async()=>({status:"faltante",gospel:[],saint:[]})
  });
  assert.equal(result,"sin_cambios");
});

test("identidad literal, miniatura y cobertura antes de abrir el formulario", () => {
  assert.ok(unchanged(day,inventory));
  for (const diff of [{preview:"otra"},{admin_id:"45"},{reference:"Juan 1, 1-18"},{reference_literal:false}]) {
    const input = structuredClone(inventory);
    Object.assign(input.evangelios[0],diff);
    assert.ok(!unchanged(day,input));
  }
  assert.ok(!unchanged(day,{...inventory,santos:inventory.santos.concat(inventory.santos)}));
});

test("no sobrescribe, no reintenta, no anuncia creación sin releer", async () => {
  for (const [status,ack,reads,expected] of [
    ["presente",true,true,"existente"],["ambiguo",true,true,"no_verificado"],
    ["faltante",true,false,"guardado_no_confirmado"],["faltante",false,true,"guardado_no_confirmado"],
    ["faltante",true,true,"creado_verificado"]]) {
    let submits = 0;
    const result = await createDay(null,day,base,inventory,{
      readDay:async()=>({status,gospel:[],saint:[]}),fill:async()=>{},
      submit:async(p,b,d,base,state)=>{ submits++;state.sent=true;state.ack=ack;if(!ack)throw Error(); },
      verify:async()=>{ if (!reads) throw Error(); },
    });
    assert.equal(result,expected);
    assert.equal(submits,Number(status==="faltante"));
  }
});

test("solo acepta el formulario de alta exacto, con las dos fichas y sin campos añadidos", async () => {
  const request = async (change={}) => {
    const fields = { "0":"[]", "1_dailyItemTitle":day.title, "1_dailyItemDate":day.date,
      "1_dailyItemReflectionAuthor":day.author, "1_gospelId":"42", "1_saintId":"23",
      "1_dailyLiturgicalColorId":"2", "1_dailyItemReflectionText":JSON.stringify({ops:[{insert:day.reflection+"\n"}]}),
      ...change };
    const data = new FormData();
    for (const [k,v] of Object.entries(fields)) data.set(k,v);
    const response = new Response(data);
    const buffer = Buffer.from(await response.arrayBuffer());
    return { method:()=>"POST", url:()=>"https://admin.diocesisdeneiva.org/espiritualidad/dios-hoy/agregar?date="+date,
      headers:()=>({"content-type":response.headers.get("Content-Type"),"next-action":"action"}),
      postDataBuffer:()=>buffer };
  };
  await validatePost(await request(),day);
  for (const diff of [{"1_dailyItemDate":"otro"},{"1_saintId":"22"},{"1_gospelId":"11"},{extra:"1"},
    {"1_dailyItemReflectionText":"{}"}]) await assert.rejects(validatePost(await request(diff),day));
});
