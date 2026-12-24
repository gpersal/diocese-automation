import test from "node:test";
import assert from "node:assert/strict";
import { createDay, unchanged, validatePost, preflight, filterFreeDates, run, canTransferLogin } from "../scripts/armado_confirmado.mjs";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mismatch, actionDiagnostic, rejectsAction } from "../scripts/armado_confirmado.mjs";

test("diagnóstico de alta distingue resultado de acción sin revelar datos ni asumir persistencia", () => {
  const headers = {"content-type":"text/x-component; charset=utf-8"};
  const root = '0:{"a":"$@2"}\n1:{"error":"otra sección"}\n';
  assert.equal(actionDiagnostic(headers,root+'2:{"success":false,"message":"privado"}'),"error_accion");
  assert.equal(actionDiagnostic(headers,root+'2:E{"digest":"privado"}'),"excepcion_accion");
  assert.equal(actionDiagnostic(headers,root+'2:{"ok":true}'),"exito_declarado");
  assert.equal(actionDiagnostic(headers,root),"sin_indicador");
  assert.equal(actionDiagnostic(headers,root+'2:{"message":"Ya existe una fecha privada"}'),"duplicado");
  assert.equal(actionDiagnostic(headers,root+"2:false"),"error_accion");
  assert.equal(rejectsAction(actionDiagnostic(headers,root+'2:{"message":"Título inválido"}')),true);
  assert.equal(rejectsAction("excepcion_accion"),true);
  assert.equal(rejectsAction("exito_declarado"),false);
  assert.equal(rejectsAction("sin_indicador"),false);
  assert.equal(actionDiagnostic({"content-type":"text/html"},"privado"),"html");
  assert.equal(actionDiagnostic({"content-type":"application/json"},'{"error":"privado"}'),"error_accion");
});

test("relectura distingue un día ausente, datos incompletos y discrepancia literal",()=>{
  const actual = {...day,formatted:true,gospel:day.gospel.reference,saint:day.saint.name};
  assert.equal(mismatch(actual,day),"");
  assert.equal(mismatch({...actual,formatted:false},day),"formato_reflexion");
  assert.equal(mismatch({absent:true},day),"ausente");
  assert.equal(mismatch({},day),"lectura");
  assert.equal(mismatch({...actual,gospel:"Juan 1, 1-18"},day),"gospel");
  assert.equal(mismatch({...actual,reflection:"otra"},day),"reflection");
});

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

test("el relevo por navegación solo procede antes de cargar el formulario", () => {
  const timeout = {name:"TimeoutError"};
  assert.equal(canTransferLogin(false,"abrir_formulario",timeout),true);
  assert.equal(canTransferLogin(true,"abrir_formulario",timeout),false);
  assert.equal(canTransferLogin(false,"abrir_formulario",Error("Formulario HTTP 403")),false);
  for (const stage of ["desafio","esperar_formulario","enviar_formulario","esperar_sesion","orden","calendario"])
    assert.equal(canTransferLogin(false,stage,timeout),false);
});

test("permite comprobar el formulario tras espera transitoria, nunca ante rechazo", async () => {
  for (const [stage, status, retry, allowed] of [["conexion",0,true,"relevo"],["http",403,false,false],
    ["desafio",403,true,"desafio"],["http",200,false,true],["http",503,true,true]]) {
    assert.equal(await preflight(async () => ({stage,status,retry,ok:status===200,ms:1})),allowed);
  }
});

test("fallo de conexión: un único relevo sin cerrar las fechas; el segundo fallo sí las cierra", async t => {
  const folder = mkdtempSync(join(tmpdir(),"relevo-"));
  const output = join(folder,"output");
  const old = process.env;
  t.after(()=>{ process.env=old; rmSync(folder,{recursive:true}); });
  process.env = {...old, ARMADO_TICKET:"a".repeat(36), ARMADO_MAQUINA:"crear", DIOCESIS_AUTHOR_NAME:day.author};
  const days = [day,{...day,date:new Date(Date.parse(base)+2*86400000).toISOString().slice(0,10)}];
  const calls=[];
  const api = async (path,args)=>{calls.push([path,args]);return {base,days};};
  const probe = async ()=>({stage:"conexion",status:0,ok:false,retry:true,ms:15000});
  await run({api,probe,output});
  assert.deepEqual(calls.map(c=>c[0]),["tomar","relevo"]);
  process.env.ARMADO_MAQUINA="respaldo";
  await assert.rejects(run({api,probe,output}),/evidencia_insuficiente/);
  assert.deepEqual(calls.slice(2).map(c=>c[0]),["tomar","resultado","resultado"]);
  for (const [,args] of calls.slice(3)) {
    assert.equal(args.backup,true);
    assert.equal(args.result,"no_verificado");
    assert.equal(args.phase,"conexion");
  }
  assert.equal(readFileSync(output,"utf8"),"relevo=true\n");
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

test("clic interceptado antes del POST no equivale a guardado sin confirmar", async () => {
  const stages = [];
  const result = await createDay(null,day,base,inventory,{
    readDay:async()=>({status:"faltante",gospel:[],saint:[]}),fill:async()=>{},
    submit:async()=>{ throw Error("click intercepted"); },
    verify:async()=>{ stages.push("verify"); },
  }, stage=>stages.push(stage));
  assert.equal(result,"no_verificado");
  assert.deepEqual(stages,["validacion_envio"]);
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
      "1_dailyLiturgicalColorId":"2", "1_dailyItemReflectionText":JSON.stringify({ops:[{attributes:{italic:true,bold:true},insert:day.reflection},{attributes:{align:"center",header:1},insert:"\n"}]}),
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
    {"1_dailyItemReflectionText":JSON.stringify({ops:[{insert:day.reflection+"\n"}]})},
    {"1_dailyItemReflectionText":"{}"}]) await assert.rejects(validatePost(await request(diff),day));
});

test("otra ficha de Navidad requiere revisión antes de usar su identificador", async()=>{
  const d = {...day,date:"2026-12-27",season:"Tiempo de Navidad",title:"Sagrada Familia",
    originalReference:"Mateo 2, 13-15.19-23"};
  const data = structuredClone(inventory);
  const row = data.evangelios[0];
  row.reference = d.originalReference+" - Tiempo Ordinario";
  data.santos[0].name = "Domingo del Tiempo Ordinario";
  const variant = {...row,admin_id:"45",detail_path:"/espiritualidad/evangelios/45",
    reference:"Mateo 2,13-15.19-23 - Navidad"};
  data.evangelios.push(variant);
  data.santos.push({...data.santos[0],name:"La Sagrada Familia",admin_id:"24",detail_path:"/espiritualidad/santos/24"});
  const {refreshCards} = await import("../scripts/armado_confirmado.mjs");
  const update = refreshCards(d,data);
  assert.equal(update.gospel.detail,variant.detail_path);
  assert.equal(update.saint.name,"La Sagrada Familia");
  assert.equal(unchanged(d,data),false);
  const variants = [variant.detail_path,row.detail_path];
  assert.equal(update.recommended,variant.detail_path);
  assert.equal(unchanged({...d,...update,variants,reviewed:true},data),true);
  assert.equal(unchanged({...d,...update,variants,reviewed:true,gospel:update.alternatives[0]},data),true);
  const replaced = structuredClone(data);
  replaced.evangelios.shift();
  replaced.evangelios[0].reference = "San Mateo, 2, 13-15. 19-23 — Tiempo de Navidad.";
  assert.equal(refreshCards(d,replaced).gospel.detail,variant.detail_path);
  replaced.evangelios[0].reference = "Mateo 2, 13-18 - Navidad";
  assert.equal(refreshCards(d,replaced),null);
  data.evangelios.push({...variant,admin_id:"46",detail_path:"/espiritualidad/evangelios/46",reference:d.originalReference+" - Navidad"});
  assert.equal(refreshCards(d,data).recommended,"");
});

test("jueves existente: dos relecturas y una ausencia posterior nunca habilitan el alta",async()=>{
  const task = {date:"2026-12-31",readExisting:true,verifyOnly:true};
  const results = [];
  for (const status of ["presente","presente","faltante"]) {
    const free = await filterFreeDates(null,[task],async(_,result)=>results.push(result),async()=>({status}));
    assert.deepEqual(free,[]);
  }
  assert.deepEqual(results,["existente","existente","no_verificado"]);
  let calls = 0;
  const trap = ()=>{calls++; throw Error("alta");};
  assert.equal(await createDay(null,task,"",null,{fill:trap,submit:trap}),"no_verificado");
  assert.equal(calls,0);
});

test("corregir exige identidad, lectura estable y confirmación posterior",async()=>{
  const {processEdit}=await import("../scripts/armado_confirmado.mjs");
  const base=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date());
  const before={title:"Inicial",color:"Blanco",gospel:"Juan 1, 1-18",saint:"San Silvestre",author:"A",reflection:"Texto"};
  const task={before,patch:{title:"Nuevo"},edit:"corregir",verifyOnly:false,readExisting:true,record:"123"};
  let actual=before,writes=0;
  const read=async(p,t,e)=>{e.edit="/123/editar";return actual};
  const write=async(p,t,u,b,state)=>{writes++;state.sent=state.ack=true};
  const runEdit=(t=task,fn=write)=>processEdit(null,t,base,read,fn);
  await assert.rejects(runEdit({...task,patch:{date:base}}));
  actual={...before,reflection:"Otro"};
  assert.equal((await runEdit()).applied,false);
  actual=before;
  assert.equal((await runEdit({...task,record:"124"})).applied,false);
  assert.equal(writes,0);
  assert.equal((await runEdit()).applied,false);
  assert.equal((await runEdit(task,async(...args)=>{await write(...args);actual={...before,...task.patch}})).applied,true);
  assert.equal(writes,2);
});

test("edición sin conexión: exige identidad, color y contenido exactos",async()=>{
  const {validateEdit}=await import("../scripts/armado_confirmado.mjs");
  const record="00000000-1234-4567-8000-000000000000";
  const url=kind=>"https://admin.diocesisdeneiva.org/espiritualidad/"+kind+"/"+record+"/editar";
  async function request(kind,fields) {
    const data=new FormData();
    data.set("0",'[null,"$K1"]');
    for (const [k,v] of Object.entries(fields)) if(v!==undefined) data.set("1_"+k,v);
    const response=new Response(data), buffer=Buffer.from(await response.arrayBuffer());
    return {method:()=>"POST",url:()=>url(kind),postDataBuffer:()=>buffer,
      headers:()=>({"next-action":"simulada","content-type":response.headers.get("content-type")})};
  }
  const task={date:"2026-12-23",record,patch:{title:"Prueba"},before:{color:"Morado"}};
  const edit=async patch=>validateEdit(await request("dios-hoy",{dailyItemTitle:"Prueba",dailyItemId:record,
    dailyItemDate:task.date,dailyLiturgicalColorId:"2",...patch}),url("dios-hoy"),task);
  await edit({});
  for(const bad of [{dailyItemId:undefined},{dailyItemId:"otro"},{dailyLiturgicalColorId:"1"},{dailyItemDate:"otra"},{extra:"1"}])
    await assert.rejects(edit(bad));
});

test("corregir compara la cita esperada aunque la publicada sea otra",async()=>{
  const {correctionRows}=await import("../scripts/armado_confirmado.mjs");
  const row=(kind,admin_id)=>({admin_id,detail_path:"/espiritualidad/"+kind+"/"+admin_id});
  const inventory={coverage:{evangelios:{complete:true},santos:{complete:true}},
    evangelios:["Juan 1, 1-18 - Navidad","Lucas 1, 57-66","Juan 1,1-18","Mateo 2, 1-3"].map((reference,i)=>
      ({...row("evangelios",i),reference,reference_literal:true})),
    santos:["San José","San Juan","San Juan Pablo"].map((name,i)=>({...row("santos",i),name}))};
  const task={expectedGospel:"Jn 1,1-18",expectedSaints:["San Jose"]};
  const actual={gospel:"Lucas 1, 57-66",saint:"San Juan"};
  const result=correctionRows(task,actual,inventory);
  assert.deepEqual(result.gospels.map(r=>r.admin_id),[1,0,2]);
  assert.deepEqual(result.saints.map(r=>r.admin_id),[1,0]);
  inventory.coverage.santos.complete=false;
  assert.deepEqual(correctionRows(task,actual,inventory).saints,[]);
  assert.equal(correctionRows(task,actual,inventory).partial,true);
});

test("cambio de evangelio: nunca retirar sin alta y doble verificación, no copiar video como texto",async()=>{
  const {swapSteps,transferable,reflectionDelta}=await import("../scripts/armado_confirmado.mjs");
  const before={reflection:"Reflexión del día:"},delta=reflectionDelta(before.reflection);
  assert.equal(transferable(delta,before),true);
  delta.ops.push({insert:{video:"https://example.invalid"}});
  assert.equal(transferable(delta,before),false);
  let removed=0;
  const detach=()=>++removed;
  await swapSteps(()=>false,()=>assert.fail(),detach);
  await swapSteps(()=>true,()=>false,detach);
  await assert.rejects(swapSteps(()=>true,()=>{throw Error("otra ficha")},detach));
  assert.equal(removed,0);
  await swapSteps(()=>true,()=>true,detach);
  assert.equal(removed,1);
});

test("asociación: bloquear controles de otro registro o de otra ficha",async()=>{
  const {validateLink}=await import("../scripts/armado_confirmado.mjs");
  const task={record:"dia",card:{detail:"/espiritualidad/santos/12"}};
  const request=async fields=>{
    const f=new FormData();
    f.set("0",'[null,"$K1"]');
    for(const [k,v] of Object.entries({$ACTION_REF_1:"","$ACTION_1:0":"abc","$ACTION_1:1":"def",$ACTION_KEY:"key",dailyItemId:"dia",...fields})) f.set("1_"+k,v);
    const r=new Response(f),body=Buffer.from(await r.arrayBuffer());
    return {url:()=>"url",method:()=>"POST",headers:()=>({"next-action":"abc","content-type":r.headers.get("content-type")}),postDataBuffer:()=>body};
  };
  await validateLink(await request({saintId:"12"}),"url",task);
  await validateLink(await request({dailyItemGospelReflectionId:"anterior"}),"url",task,"anterior");
  for(const fields of [{saintId:"13"},{saintId:"12",dailyItemId:"otro"},{saintId:"12",otro:"x"}])
    await assert.rejects(validateLink(await request(fields),"url",task));
  await assert.rejects(validateLink(await request({dailyItemGospelReflectionId:"nueva"}),"url",task,"anterior"));
});

test("la huella del video y formato se compara antes y después incluso al editar título",async()=>{
  const {processEdit}=await import("../scripts/armado_confirmado.mjs");
  const base=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date());
  const before={title:"Inicial",color:"Rojo",gospel:"Juan 1, 1-18",saint:"San Juan",author:"A",reflection:"Texto"};
  const task={before,patch:{title:"Nuevo"},edit:"corregir",verifyOnly:false,readExisting:true,record:"123",refHash:"a".repeat(64)};
  let writes=0,hash="b".repeat(64);
  const read=async(p,t,e)=>{e.edit="/123/editar";e.refHash=hash;return writes?{...before,...task.patch}:before};
  const write=async(p,t,u,b,state)=>{writes++;hash="b".repeat(64);state.sent=state.ack=true};
  assert.equal((await processEdit(null,task,base,read,write)).applied,false);
  assert.equal(writes,0);
  hash=task.refHash;
  assert.equal((await processEdit(null,task,base,read,write)).applied,false);
  assert.equal(writes,1);
});
