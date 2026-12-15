import { edition } from "../../scripts/alarma_ordo_calendario.mjs";

const origin = "https://web-ordo-colombiano.cec.org.co";
const months = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");
const weekdays = "domingo lunes martes miercoles jueves viernes sabado".split(" ");
const books = { mateo: "mt", marcos: "mc", lucas: "lc", juan: "jn" };
const fold = text => (text || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim();

export function windowFor(instant) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric",
    month: "2-digit", day: "2-digit" }).formatToParts(new Date(instant));
  const { year, month, day } = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const iso = offset => new Date(Date.UTC(+year, month - 1, +day + offset)).toISOString().slice(0, 10);
  return { base: iso(0), dates: Array.from({ length: 7 }, (_, i) => iso(i + 1)) };
}

export function gospelKey(value, panel = false) {
  let text = (value || "").trim().toLowerCase().replace(/[–—]/g, "-");
  if (panel) text = text.replace(/\s+-\s+(adviento|cuaresma|tiempo ordinario)\.?$/, "")
    .replace(/^((?:san\s+)?(?:mateo|marcos|lucas|juan|mt|mc|lc|jn))\s*,\s*(?=\d)/, "$1 ");
  const [, book, rest] = text.replace(/\s/g, "").replace(/\.$/, "")
    .match(/^(?:san)?(mt|mc|lc|jn|mateo|marcos|lucas|juan)(\d+,[\da-z.,;-]+)$/) || [];
  if (!book) return "";
  const code = books[book] || book;
  const passage = /^\d+,\d+[a-z]?(?:-\d+[a-z]?)?(?:\.\d+[a-z]?(?:-\d+[a-z]?)?)*$/;
  if (rest.split(";").every(part => passage.test(part))) return code + rest;
  const cross = rest.match(/^(\d+),\d+[a-z]?-(\d+),(.+)$/);
  if (cross && +cross[1] < +cross[2] && passage.test(cross[2] + "," + cross[3]) &&
      (/\s-|\-\s/.test(text) || (panel && ["juan18,1-19,42", "marcos14,1-15,47"].includes(book + rest)))) return code + rest;
  if (panel && /^\d+,\d+[a-z]?(?:-\d+[a-z]?)?(?:,\d+[a-z]?(?:-\d+[a-z]?)?){2,}$/.test(rest))
    return code + rest.replace(/,(?=.*,)/, ":").replaceAll(",", ".").replace(":", ",");
  return "";
}

export function saintKey(value, date = "") {
  const name = (value || "").replace(/\s*\(\d{4}\s*[-–]\s*\d{4}\)\s*$/, "");
  const role = fold(name.split(",").at(-1));
  const roles = ["papa", "martir", "virgen", "obispo", "obispa", "presbitero", "religioso", "religiosa",
    "abad", "abadesa", "doctor de la iglesia", "presbitero y doctor de la iglesia", "fundadora", "viuda"];
  const key = fold(name.includes(",") && roles.includes(role) ? name.slice(0, name.lastIndexOf(",")) : name);
  if (/^(fiesta de la |)traslacion de la santa casa de loreto$/.test(key)) return "la santa casa de loreto";
  const day = date.slice(5);
  if (day === "12-16" && key === "san jose manyanet y vives") return "san josep manyanet y vives";
  if (day === "12-17" && key === "san lazaro de betania") return "san lazaro";
  if (day === "12-18") {
    if (/^san modesto (?:patriarca |arzobispo |obispo )?de jerusalen$/.test(key)) return "san modesto";
    if (["virgen de la o", "virgen de la esperanza", "nuestra senora de la dulce espera"].includes(key))
      return "santa maria de la o";
  }
  return key;
}

function saintSource({ celebration, heading }) {
  const rank = fold(heading);
  const value = fold(celebration);
  if (celebration === heading && /\b(feria|domingo)\b/.test(rank) &&
      !/\b(memoria|fiesta|solemnidad|conmemoracion|san|santa|santo|beato|beata|virgen)\b/.test(rank)) return "aci";
  if (!/\b(memoria|fiesta|solemnidad|conmemoracion)\b/.test(rank) ||
      /\b(aniversario|nota|parroquia|arquidiocesis|diocesis|vicariato|patrono de la ciudad)\b/.test(value)) return "sin_verificar";
  if (/[;/]/.test(celebration) || /\b(santos|santas|beatos|beatas|o|y (san|santa|santo|beato|beata|virgen))\b/.test(value))
    return "ambiguo";
  return /^(san|santa|santo|beato|beata|nuestra senora|bienaventurada virgen maria|virgen) /.test(value) &&
    celebration.length <= 160 ? "ordo" : "sin_verificar";
}

function matchesDay(date, heading) {
  const d = new Date(date + "T12:00:00Z");
  const label = new RegExp("^0?" + d.getUTCDate() + " (?:de )?" + months[d.getUTCMonth()] + " " + weekdays[d.getUTCDay()] + " ");
  return label.test(fold(heading));
}

function metadata(row) {
  const { heading, season, season_headings: list = [] } = row;
  const options = heading.split(",").at(-1).trim().split(/\s+o\s+|[/;]/i);
  const palette = { verde: "Verde", morado: "Morado", morada: "Morado", rojo: "Rojo", roja: "Rojo",
    rosa: "Rosado", rosado: "Rosado", rosada: "Rosado", negro: "Negro", negra: "Negro", blanco: "Blanco", blanca: "Blanco" };
  const color = options.length === 1 ? palette[fold(options[0])] || null : null;
  const day = new Date(row.date + "T12:00:00Z");
  const offset = day.getUTCDay();
  const valid = list.length === offset + 1 && list.at(-1).trim() === heading.trim() &&
    list.every((text, i) => matchesDay(new Date(+day - (offset - i) * 86400000).toISOString().slice(0,10), text));
  const roman = Array.from({ length: 35 }, (_, i) => "X".repeat(Math.floor(i / 10)) +
    ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][i % 10]);
  const weekOf = text => {
    const token = text.match(/\b(\d+|[IVX]+)\s*[ªºoa]?\s*(?:sem\.|semana|dom\.|domingo)\s+/i)?.[1];
    return Number(token) || roman.indexOf(token?.toUpperCase());
  };
  const direct = weekOf(heading);
  const num = direct > 0 ? direct : valid ? weekOf(list[0]) : 0;
  const limit = { "Tiempo de Adviento": 4, "Tiempo de Cuaresma": 5, "Tiempo pascual": 7,
    "I Tiempo Ordinario": 34, "II Tiempo Ordinario": 34 }[season] || 0;
  const week = num > 0 && num <= limit && (!list.length || valid && list.every(text => weekOf(text) < 1 || weekOf(text) === num))
    ? roman[num] : null;
  return { season, week, weekSource: week ? (direct > 0 ? "encabezado" : "domingo") : null,
    color, heading, celebration: row.celebration };
}

export function calendar(dates, result) {
  return dates.map(date => {
    const rows = (result.items || []).filter(item => item.date === date);
    const fail = reason => ({ date, reason, saintSource: "sin_verificar", citation: null });
    if (rows.length !== 1) return fail(result.reason || (rows.length ? "ordo_fecha_duplicada" : "ordo_sin_dato"));
    const row = rows[0];
    if (row.status === "sin_verificar") return fail(row.reason || "ordo_no_verificado");
    if (row.source !== origin + "/liturgico" || row.detail !== origin + "/detalle-dia-liturgico" ||
        row.scope !== "Colombia" || !matchesDay(date, row.heading) || !row.celebration?.trim() ||
        !Number.isFinite(Date.parse(row.extracted_at)) || Object.entries(edition(date)).some(([k,v]) => row[k] !== v))
      return fail("ordo_procedencia");
    const publicData = { date, ...metadata(row), edition: row.edition, source: row.detail,
      saintSource: saintSource(row), attempts: row.attempts };
    const key = gospelKey(row.citation);
    let citation = row.citation;
    if (!key || !["misa_unica", "pasion_del_senor"].includes(row.variant))
      return { ...publicData, citation: null, reason: "ordo_cita_o_variante" };
    if (date === "2026-12-16" && (key !== "lc7,19-23" || row.reading_view !== origin + "/lectura-dia" ||
        !["lc7,18b-23", "lc7,19-23"].includes(gospelKey(row.summary_citation)) || !/adviento/i.test(row.celebration)))
      return { ...publicData, citation: null, reason: "ordo_lectura_no_confirmada" };
    if (date === "2026-12-12" && /guadalupe/i.test(row.celebration)) {
      if (!["lc1,39-47","lc1,39-48"].includes(key)) return { ...publicData, citation: null, reason: "ordo_discrepancia" };
      citation = "Lc 1,39-47";
    }
    return { ...publicData, citation, variant: row.variant, extractedAt: row.extracted_at,
      reading: row.reading_view, summaryCitation: row.summary_citation };
  });
}

export function expectations(days, aci) {
  return days.map(day => {
    if (day.saintSource === "ordo") return { ...day, saints: [day.celebration] };
    if (day.saintSource !== "aci") return { ...day, saints: [], saintReason: "ordo_santoral_" + day.saintSource };
    const row = aci.items?.find(item => item.date === day.date);
    const saints = [...new Set(row?.candidates.map(item => item.name) || [])];
    return { ...day, saints, saintReason: saints.length ? undefined : row?.reason || aci.reason || "aci_sin_dato" };
  });
}
