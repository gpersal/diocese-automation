import assert from "node:assert/strict";
import test from "node:test";
import { orderedQueries, retainObservations } from "../scripts/panel_targeted_search.mjs";

test("prioritizes a search for each saint before spelling variants", () => {
  assert.deepEqual(orderedQueries("santos", [
    { identity: "San Dámaso I, Papa" },
    { identity: "Fiesta de Nuestra Señora de Guadalupe" },
  ]).slice(0, 3), ["Dámaso", "Guadalupe", "Damaso"]);
});

test("does not generate queries for unparseable gospel citations", () => {
  assert.deepEqual(orderedQueries("evangelios", [{ identity: "Sin cita" }]), []);
});

test("a later query does not overwrite a previously observed identity", () => {
  const observations = new Map();
  const exact = { admin_id: 1, name: "Nuestra Señora de Guadalupe" };
  const variant = { admin_id: 1, name: "Fiesta de Nuestra Señora de Guadalupe" };
  retainObservations(observations, [exact, variant, exact], "name");
  assert.deepEqual([...observations.values()], [exact, variant]);
});
