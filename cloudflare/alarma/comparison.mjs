import { gospelKey, saintKey } from "./calendar.mjs";
import { possibleSaint } from "./match.mjs";

const kinds = ["evangelios", "santos"];
const books = { mateo: "mt", marcos: "mc", lucas: "lc", juan: "jn" };
const idOf = row => String(row.admin_id ?? "").trim();
function related(key, keys) {
  const common = new Set("fiesta santo santa san beato beata virgen nuestra senora senor traslacion casa de del la las los el y".split(" "));
  const tokens = key.split(" ").filter(word => !common.has(word));
  return tokens.some(word => word.length >= 5) && keys.some(other => other !== key &&
    tokens.every(word => other.split(" ").includes(word)));
}

export function targets(days) {
  return days.flatMap(day => {
    const group = day.saintSource === "aci" ? day.date : "";
    const saints = day.saints.map(identity => ({ kind: "santos", identity, date: day.date, group,
      key: saintKey(identity, group) }));
    if (day.citation) saints.unshift({ kind: "evangelios", identity: day.citation,
      key: gospelKey(day.citation), date: day.date, group: "" });
    return saints.filter(item => item.key);
  });
}

export function catalogueIndex(inventory, kind) {
  const rows = inventory[kind] || [];
  const coverage = inventory.coverage?.[kind];
  const ids = new Set(rows.map(idOf));
  const excluded = new Set();
  let complete = coverage?.complete === true && coverage.expected_total === rows.length &&
    ids.size === rows.length && !ids.has("") && !inventory.summary?.errors?.some(error => error.startsWith(kind + ":"));
  const entries = rows.map(row => {
    const key = kind === "evangelios" ? gospelKey(row.reference, true) : saintKey(row.name);
    if (!key) {
      if (kind === "evangelios" && !row.reference && Object.hasOwn(books, row.declared_book))
        excluded.add(books[row.declared_book]);
      else complete = false;
    }
    return { id: idOf(row), key };
  });
  return { complete, excluded, entries };
}

export function classify(target, index, search = {}) {
  const { kind, group, key } = target;
  const normalize = value => group ? saintKey(value, group) : value;
  const keys = index.entries.map(entry => normalize(entry.key));
  const ids = new Set(index.entries.filter((row, i) => row.id && keys[i] === key).map(row => row.id));
  const matches = new Set(ids);
  for (const row of search.rows || []) {
    const candidate = kind === "evangelios" ? gospelKey(row.reference, true) : saintKey(row.name, group);
    keys.push(candidate);
    if (candidate === key && idOf(row)) matches.add(idOf(row));
  }
  if (matches.size > 1) return "ambiguo";
  if (!index.complete || kind === "evangelios" && index.excluded.has(key.slice(0, 2)))
    return matches.size ? "presente_sin_unicidad" : "sin_verificar";
  if (ids.size === 1) return "encontrado";
  if (matches.size || !search.confirmed?.includes(key) || kind === "santos" && related(key, keys))
    return "sin_verificar";
  return "faltante";
}

export function compareDay(day, dayRead, observed) {
  const status = dayRead?.status || "sin_verificar";
  const fields = {};
  for (const kind of kinds) {
    const group = observed.filter(row => row.date === day.date && row.kind === kind);
    const actual = (kind === "evangelios" ? dayRead?.gospel : dayRead?.saint) || [];
    const key = value => kind === "evangelios" ? gospelKey(value, true)
      : saintKey(value, day.saintSource === "aci" ? day.date : "");
    let assignment = "sin_verificar";
    if (group.length && status === "faltante") assignment = "sin_dia";
    if (group.length && status === "presente") {
      if (!actual.length) assignment = "sin_asignar";
      else if (actual.length > 1) assignment = "ambiguo";
      else if (key(actual[0])) {
        const candidate = key(actual[0]);
        assignment = group.some(item => item.key === candidate) ? "coincide" :
          kind === "santos" && group.some(item => possibleSaint(item.key, candidate)) ? "posible_coincidencia" : "no_coincide";
      }
    }
    fields[kind] = { assignment, cards: group.map(({ identity, result }) => ({ identity, result })) };
  }
  return { status, reason: dayRead?.reason, ...fields };
}

export function report(base, days, panel, elapsed) {
  const items = days.map(day => {
    const local = panel.days?.find(item => item.date === day.date)?.result ??
      compareDay(day, null, targets([day]).map(item => ({ ...item, result: "sin_verificar" })));
    const observations = [];
    if (!day.citation) observations.push("cita_sin_verificar");
    if (!day.saints.length) observations.push("santoral_sin_verificar");
    if (local.status !== "presente") observations.push("dia_" + local.status);
    for (const kind of kinds) {
      if (!["coincide", "sin_dia"].includes(local[kind].assignment))
        observations.push(kind + "_" + local[kind].assignment);
      for (const item of local[kind].cards)
        if (item.result !== "encontrado") observations.push(kind + "_ficha_" + item.result);
    }
    return { ...day, panel: local, observations: [...new Set(observations)] };
  });
  const checked = items.filter(day => day.panel.status === "presente" || day.panel.status === "faltante").length;
  const issues = items.filter(day => !day.citation || !day.saints.length ||
    !["presente", "faltante"].includes(day.panel.status) ||
    kinds.some(kind => !day.panel[kind].cards.length || ["sin_verificar", "posible_coincidencia"].includes(day.panel[kind].assignment) ||
      day.panel[kind].cards.some(card => !["encontrado", "faltante"].includes(card.result))));
  return { base, mode: "solo_lectura", status: issues.length || panel.reason ? "incompleto" :
    items.some(item => item.observations.length) ? "con_pendientes" : "revisado",
    counts: { citas: days.filter(day => day.citation).length, santoral: days.filter(day => day.saints.length).length,
      diasPanel: checked, sinVerificar: issues.length }, panelReason: panel.reason, login: panel.login, elapsed, items };
}
