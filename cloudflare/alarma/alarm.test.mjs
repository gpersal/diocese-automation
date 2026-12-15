import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { calendar, windowFor, gospelKey, saintKey, expectations } from "./calendar.mjs";
import { readOrdo, remote } from "./sources.mjs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { targets, report, catalogueIndex, classify, compareDay } from "./comparison.mjs";

const date = "2026-12-17";
const heading = "17 diciembre, jueves. Feria privilegiada, Morado";
const row = { date, heading, celebration: heading, edition: "Ordo 2027", valid_from: "2026-11-29",
  valid_to: "2027-11-27", scope: "Colombia", extracted_at: "2026-12-15T13:32:18Z",
  season: "Tiempo de Adviento", season_headings: ["13 diciembre, domingo. 3ª Sem. de Adviento, Morado",
    "14 diciembre, lunes. Memoria, Blanco", "15 diciembre, martes. Feria, Morado",
    "16 diciembre, miércoles. Feria, Morado", heading],
  source: "https://web-ordo-colombiano.cec.org.co/liturgico",
  detail: "https://web-ordo-colombiano.cec.org.co/detalle-dia-liturgico", variant: "misa_unica", citation: "Mt 1,1-17" };
const day = { date, citation: row.citation, saints: ["San Lázaro"], saintSource: "aci" };

test("Bogotá: siete fechas, excluye hoy y cruza el año", () => {
  const { base, dates } = windowFor("2027-01-01T04:59:59Z");
  assert.equal(base, "2026-12-31");
  assert.equal(dates.length, 7);
  assert.equal(dates[0], "2027-01-01");
  assert.equal(dates[6], "2027-01-07");
  assert.equal(windowFor("2027-01-01T05:00:00Z").base, "2027-01-01");
});
test("solo acepta fecha única, encabezado, edición, variante y procedencia", () => {
  for (const items of [[], [row,row], ...[{heading:"otra"}, {edition:"Ordo 2026"}, {scope:"otro"},
    {variant:"vigilia"}, {source:"otra"}, {extracted_at:""}, {citation:"Mt 1,1 o 2"}].map(x => [{...row,...x}])])
    assert.equal(calendar([date], {items})[0].citation, null);
  const [item] = calendar([date], { items:[row] });
  assert.equal(item.week, "III");
  assert.equal(item.color, "Morado");
  assert.equal(item.citation, row.citation);
  assert.equal(item.saintSource, "aci");
});
test("un color alternativo no invalida la cita ni inventa un color", () => {
  const [item] = calendar([date], { items:[{...row, heading:heading+" o Blanco"}] });
  assert.equal(item.color,null);
  assert.equal(item.citation,row.citation);
});
test("solo la sección Evangelio confirma el 16 de diciembre", () => {
  const d = "2026-12-16";
  const sample = { ...row, date:d, heading:"16 diciembre, miércoles. 3ª Sem. de Adviento, Feria, Morado",
    celebration:"3ª Sem. de Adviento", citation:"Lc 7,19-23", summary_citation:"Lc 7,18b-23" };
  assert.equal(calendar([d], { items:[sample] })[0].citation, null);
  sample.reading_view = row.source.replace("/liturgico","/lectura-dia");
  assert.equal(calendar([d], { items:[sample] })[0].citation,"Lc 7,19-23");
});
test("el santo propio prima; un Ordo bloqueado no se reemplaza por ACI", () => {
  const own = { ...row, celebration:"San Ejemplo, obispo", heading:"17 diciembre, jueves. Memoria, Blanco" };
  const fallback = { items:[{date, candidates:[{name:"San A"},{name:"San B"}]}] };
  assert.deepEqual(expectations(calendar([date],{items:[own]}), fallback)[0].saints, [own.celebration]);
  assert.deepEqual(expectations(calendar([date],{items:[row]}), fallback)[0].saints, ["San A","San B"]);
  assert.deepEqual(expectations(calendar([date],{reason:"http_403"}), fallback)[0].saints, []);
});
test("no mezcla capítulos, segmentos, letras ni alternativas", () => {
  assert.equal(gospelKey("San Mateo 1, 1–17"), "mt1,1-17");
  assert.equal(gospelKey("Lucas 7,18b-23"), "lc7,18b-23");
  assert.equal(gospelKey("Jn 1,1.3-5;2,1-3"), "jn1,1.3-5;2,1-3");
  assert.equal(gospelKey("Lc 7,18b-23 o Jn 5,6"), "");
  assert.equal(saintKey("San Lázaro de Betania",date),"san lazaro");
  assert.notEqual(saintKey("San Lázaro de Betania"),"san lazaro");
});
test("no declara ausencias sin cobertura y búsqueda acreditada", () => {
  const [target] = targets([day]);
  const index = catalogueIndex({ evangelios:[{admin_id:"1", reference:"Mc 1,1-17"}],
    coverage:{ evangelios:{ complete:true, expected_total:1 } } }, "evangelios");
  const search = { confirmed:[target.key] };
  assert.equal(classify(target,index), "sin_verificar");
  assert.equal(classify(target,index,search), "faltante");
  assert.equal(classify(target,{...index,complete:false},search), "sin_verificar");
  index.entries.push({id:"2", key:target.key});
  assert.equal(classify(target,index), "encontrado");
  assert.equal(classify(target,{...index,complete:false}), "presente_sin_unicidad");
  index.entries.push({id:"3", key:target.key});
  assert.equal(classify(target,index), "ambiguo");
});
test("distingue la ficha de su asignación al día", () => {
  const cards = targets([day]).map(item=>({...item,result:"encontrado"}));
  const match = compareDay(day, {status:"presente",gospel:["Mateo 1,1-17"],saint:["San Lázaro de Betania"]},cards);
  assert.equal(match.evangelios.assignment,"coincide");
  assert.equal(match.santos.assignment,"coincide");
  assert.equal(compareDay(day,{status:"faltante"},cards).santos.assignment,"sin_dia");
  assert.equal(compareDay(day,null,cards).santos.assignment,"sin_verificar");
});
test("sin secretos: informe incompleto y nunca una ficha faltante", () => {
  const days = windowFor("2026-12-15T17:00:00Z").dates.map(date=>({...day,date}));
  const output = report("2026-12-15",days,{reason:"panel_sin_credenciales"},{});
  assert.equal(output.counts.sinVerificar,7);
  assert.equal(output.counts.diasPanel,0);
  assert.doesNotMatch(JSON.stringify(output),/faltante/);
});
test("cierra la sesión incluso si falla Browser Run y no expone cuerpos de error", async () => {
  let closed;
  const binding = { script:async()=>new Response("private",{status:403,headers:{"cf-browser-session-id":"session"}}),
    closeSession:async id=>{closed=id;} };
  assert.deepEqual(await remote(binding,"",1000),{reason:"browser_http_403"});
  assert.equal(closed,"session");
  let code;
  binding.script = async value => {code=value;return Response.json({success:true,result:{items:[]}});};
  const dates = windowFor("2026-12-15T17:00:00Z").dates;
  await readOrdo(binding,dates);
  assert.ok(dates.every(d=>code.includes(d)));
  assert.doesNotMatch(code,/DIOCESIS_|GITHUB_|api\.github/);
});
test("ACI en el runtime de Workers: paginación, redirección, rechazo y ausencia de datos", async () => {
  const source = await readFile(new URL("./aci.mjs",import.meta.url),"utf8");
  const simulator = new Miniflare(convertV4MiniflareOptions({ modules:true, compatibilityDate:"2026-12-01", script:source + `
    export default {async fetch(req) {
      const code = +new URL(req.url).pathname.slice(1);
      const dates = ["2026-12-17","2026-12-18"];
      let calls = 0;
      const data = await readAci(dates, async (url, opts) => {
        calls++;
        if (opts.redirect !== "manual") throw Error();
        const next = '<a href="?page=2" rel="next">2</a>';
        const card = '<li><a href="/santo/1/ejemplo"><b>San Ejemplo</b></a> <span>17 diciembre</span></li>';
        return new Response(card + (calls === 1 ? next : ""), {
          status:calls === 1 ? 200 : code, headers:{"content-type":"text/html"} });
      });
      return Response.json({ ...data, calls });
    }};` }));
  try {
    for (const code of [200,302,403]) {
      const {items,calls} = await (await simulator.dispatchFetch("https://example.org/" + code)).json();
      assert.equal(calls,2);
      assert.equal(items[0].candidates.length,code === 200 ? 1 : 0);
      assert.equal(items[1].reason,code === 200 ? "aci_sin_dato" : "aci_http_"+code);
    }
  } finally { await simulator.dispose(); }
});
test("despliegue privado, sin cron ni variables de ejecución públicas", async () => {
  const config = JSON.parse(await readFile(new URL("./wrangler.jsonc",import.meta.url),"utf8"));
  assert.equal(config.workers_dev,false);
  assert.equal(config.preview_urls,false);
  assert.deepEqual(config.triggers.crons,[]);
  assert.ok(!config.routes && !config.vars && !config.workflows[0].schedules);
});
