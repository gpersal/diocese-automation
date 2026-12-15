import test from "node:test";
import assert from "node:assert/strict";
import { targets, compareDay } from "./comparison.mjs";
import { termsFor, searchResult } from "./match.mjs";
import { weekly, browserUsage } from "./weekly.mjs";

const day = { date: "2026-12-17", citation: "Mt 1,1-17", saints: ["San Lázaro"], saintSource: "aci" };
const [gospel, lazaro] = targets([day]);
const saint = (name, d) => targets([{ ...day, date: "2026-12-" + d, saints: [name] }])[1];
const found = (item, ...names) => searchResult(item, names.map((name, admin_id) => ({ name, admin_id })));

test("forma corta, traducción y advocación: solo equivalencias acotadas", () => {
  const manyanet = saint("San Josep Manyanet y Vives (1833-1901)",16);
  assert.equal(termsFor(manyanet)[0], "Manyanet");
  assert.equal(found(manyanet, "San José Manyanet y Vives"), "presente_sin_unicidad");
  assert.equal(found(lazaro, "SAN LAZARO DE BETANIA"), "presente_sin_unicidad");
  assert.equal(found(saint("San Lázaro",20), "San Lázaro de Betania"), "posible_coincidencia");
  const maria = saint("Santa María de la O",18);
  assert.ok(termsFor(maria).includes("Esperanza"));
  assert.equal(found(maria, "Nuestra Señora de la Dulce Espera"), "presente_sin_unicidad");
  assert.equal(found(saint("San Modesto",18), "San Modesto, obispo de Jerusalén"), "presente_sin_unicidad");
  assert.equal(found(saint("SANTA ADELAIDA, Viuda",16), "Santa Adelaida"), "presente_sin_unicidad");
});

test("un apellido, título, ordinal o nombre relacionado no autoriza una asignación", () => {
  assert.equal(found(saint("Beato Urbano V, Papa",19), "Beato Urbano VI"), "posible_coincidencia");
  assert.equal(found(saint("San Pedro Canisio",21), "Canisio, Pedro"), "posible_coincidencia");
  assert.equal(found(saint("San Pedro Canisio",21), "San Pedro"), "posible_coincidencia");
  assert.equal(found(lazaro, "San Lázaro", "San Lázaro de Betania"), "ambiguo");
  assert.equal(found(lazaro), "sin_verificar");
  assert.equal(found(lazaro, "Santa Adelaida"), "sin_verificar");
  assert.equal(compareDay(day, {status:"presente", saint:["Lázaro, mártir"]}, [lazaro]).santos.assignment,
    "posible_coincidencia");
});

test("verifica evangelista y rango completo y conserva IDs diferentes sin duplicar un mismo ID", () => {
  const rows = ["Mc 1,1-17", "Mateo 1,1-17a", "Mt 1,1-18", "Mt 11,1-17"].map((reference, admin_id) => ({reference,admin_id}));
  assert.equal(searchResult(gospel, rows), "sin_verificar");
  rows.push({admin_id:"a",reference:"San Mateo 1, 1–17"});
  assert.equal(searchResult(gospel, [...rows,...rows]), "presente_sin_unicidad");
  assert.equal(searchResult(gospel, [...rows,{admin_id:"b",reference:"Mt 1,1-17"}]), "ambiguo");
});

test("una sola invocación, sin repetir autenticación ni persistir datos privados", async () => {
  const calls = [];
  const step = {do:async (name, opts, run) => {
    calls.push("step");
    assert.equal(opts.retries.limit,0);
    return run();
  }};
  const binding = {limits:async()=>({activeSessions:[],usedBrowserTimeSeconds:300})};
  const value = await weekly(step,"2026-12-15T14:00Z",{binding,
    ordo: async (_, dates) => {
      calls.push("ordo");
      assert.equal(dates.length,7);
      return {items:[{date:day.date, heading:"17 diciembre, jueves. Feria privilegiada, Morado",
        celebration:"17 diciembre, jueves. Feria privilegiada, Morado",edition:"Ordo 2027",
        valid_from:"2026-11-29",valid_to:"2027-11-27",scope:"Colombia",extracted_at:"2026-12-15T14:00Z",
        source:"https://web-ordo-colombiano.cec.org.co/liturgico",
        detail:"https://web-ordo-colombiano.cec.org.co/detalle-dia-liturgico", citation:day.citation,variant:"misa_unica"}]};
    },
    aci:async dates=>{ calls.push("aci"); assert.deepEqual(dates,[day.date]); return {items:[]}; },
    panel:async days=>{ calls.push("panel");assert.equal(days.length,7);return {reason:"no_disponible", secret:"privado"}; },
  });
  assert.deepEqual(calls,["step","ordo","aci","panel"]);
  assert.equal(value.items.length,7);
  assert.equal(value.mode,"solo_busquedas");
  assert.equal(value.status,"incompleto");
  assert.doesNotMatch(JSON.stringify(value),/privado|faltante/);
});

test("presupuesto compartido: no inicia el navegador si no hay margen o hay otra sesión", async () => {
  const step = {do:(_,opts,run)=>run()};
  for (const [used, active] of [[480,[]],[10,[{id:"privado"}]],[undefined,[]]]) {
    const binding={limits:async()=>({activeSessions:active,usedBrowserTimeSeconds:used})};
    const output = await weekly(step,"2026-12-15T14:00Z",{binding});
    assert.equal(output.reason,"cuota_no_acreditada");
    assert.doesNotMatch(JSON.stringify(output),/privado/);
  }
  assert.deepEqual(await browserUsage({}),{seconds:null,active:null});
});
