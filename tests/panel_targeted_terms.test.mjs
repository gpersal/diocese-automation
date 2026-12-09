import assert from "node:assert/strict";
import test from "node:test";
import { orderedQueries } from "../scripts/panel_targeted_search.mjs";

test("prioritizes a search for each saint before spelling variants", () => {
  assert.deepEqual(orderedQueries("santos", [
    { identity: "San Dámaso I, Papa" },
    { identity: "Fiesta de Nuestra Señora de Guadalupe" },
  ]).slice(0, 3), ["Dámaso", "Guadalupe", "Damaso"]);
});

test("does not generate queries for unparseable gospel citations", () => {
  assert.deepEqual(orderedQueries("evangelios", [{ identity: "Sin cita" }]), []);
});
