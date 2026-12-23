import assert from "node:assert/strict";
import test from "node:test";
import { orderedQueries, retainObservations, confirmedFilter } from "../scripts/panel_targeted_search.mjs";

test("un filtro sin cambio de URL requiere respuesta o resultado positivo y control", () => {
  const empty = { sameView: true, sameInput: true, control: true, changed: true, count: 0 };
  assert.equal(confirmedFilter(empty), false);
  assert.equal(confirmedFilter({ ...empty, response: true }), true);
  assert.equal(confirmedFilter({ ...empty, response: true, failed: true }), false);
  assert.equal(confirmedFilter({ ...empty, response: true, control: false }), false);
  assert.equal(confirmedFilter({ ...empty, count: 1, matched: true }), true);
  assert.equal(confirmedFilter({ ...empty, count: 1, matched: true, sameView: false }), false);
  assert.equal(confirmedFilter({ ...empty, count: 1, matched: true, changed: false }), false);
});

test("buscar Becket por apellido antes que por cargo", () => {
  assert.equal(orderedQueries("santos", [{ identity: "SANTO TOMAS BECKET, Arzobispo y Mártir" }])[0], "Becket");
});

test("la plantilla de Navidad se busca con los dos nombres aprobados", () => {
  assert.deepEqual(orderedQueries("santos", [{ identity: "Navidad del Señor" }]), ["Navidad", "Natividad"]);
});

test("prioritizes a search for each saint before spelling variants", () => {
  assert.deepEqual(orderedQueries("santos", [
    { identity: "San Dámaso I, Papa" },
    { identity: "Fiesta de Nuestra Señora de Guadalupe" },
  ]).slice(0, 3), ["Dámaso", "Guadalupe", "Damaso"]);
});

test("does not generate queries for unparseable gospel citations", () => {
  assert.deepEqual(orderedQueries("evangelios", [{ identity: "Sin cita" }]), []);
});

test("las búsquedas no confunden títulos o sufijos con la identidad del santo", () => {
  assert.deepEqual(orderedQueries("santos", [
    { identity: "SANTA ADELAIDA, Viuda" }, { identity: "BEATO URBANO V, Papa" },
    { identity: "SAN PEDRO CANISIO, presbítero" },
  ]), ["Adelaida", "Urbano", "Canisio", "Pedro"]);
});

test("a later query does not overwrite a previously observed identity", () => {
  const observations = new Map();
  const exact = { admin_id: 1, name: "Nuestra Señora de Guadalupe" };
  const variant = { admin_id: 1, name: "Fiesta de Nuestra Señora de Guadalupe" };
  retainObservations(observations, [exact, variant, exact], "name");
  assert.deepEqual([...observations.values()], [exact, variant]);
});
