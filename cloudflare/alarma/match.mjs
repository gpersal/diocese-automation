import { gospelKey, saintKey } from "./calendar.mjs";

const generic = new Set(("san santa santo beato beata santos santas beatos beatas bienaventurada " +
  "bienaventurado senor nuestra senora virgen fiesta memoria solemnidad de del la los las el y " +
  "presbitero doctor iglesia viuda obispo papa abad martir fundadora religiosa religioso").split(" "));
const words = key => key.split(" ").filter(word => word && !generic.has(word));
const fold = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function termsFor(item) {
  if (item.kind === "evangelios") {
    const passage = item.key.slice(2);
    const verses = passage.split(",").at(-1);
    return [...new Set([verses, passage.replaceAll(",", ", "), passage])].filter(s => s.length > 1);
  }
  const values = (item.identity.match(/\p{L}+/gu) || []).filter(word =>
    word.length >= 3 && !generic.has(fold(word)) && !/^[ivxlcdm]+$/i.test(word));
  const distinctive = values.map(word => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .reverse().sort((a,b) => b.length - a.length);
  const alternates = item.group.endsWith("-12-18") && item.key === "santa maria de la o"
    ? ["de la O", "Esperanza", "Dulce Espera"] : [];
  return [...new Set([...alternates, ...distinctive.flatMap(s => [s, s.normalize("NFD").replace(/\p{Diacritic}/gu, "")])])].slice(0, 4);
}

// Shared tokens identify candidates only. Numerals, qualifiers and surnames cannot be discarded.
export function possibleSaint(key, candidate) {
  const a = words(key), b = words(candidate);
  const shared = a.filter(word => b.includes(word) && word.length >= 3);
  return shared.length > 0 && (a.every(word => b.includes(word)) || b.every(word => a.includes(word)) ||
    shared.some(word => word.length >= 5 && !["maria", "jose", "pedro", "pablo", "jesus"].includes(word)));
}

export function searchResult(item, rows) {
  const ids = new Set();
  let possible = false;
  for (const row of rows) {
    const candidate = item.kind === "evangelios" ? gospelKey(row.reference, true) : saintKey(row.name, item.group);
    if (!candidate || !String(row.admin_id ?? "").trim()) continue;
    if (candidate === item.key) ids.add(String(row.admin_id));
    else if (item.kind === "santos" && possibleSaint(item.key, candidate)) possible = true;
  }
  if (ids.size > 1) return "ambiguo";
  if (ids.size) return "presente_sin_unicidad";
  return possible ? "posible_coincidencia" : "sin_verificar";
}
