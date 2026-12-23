import { LOGIN_URL } from "./panel_manifest_probe.mjs";

const months = "ene feb mar abr may jun jul ago sep oct nov dic".split(" ");
const iso = d => d.toISOString().slice(0,10);
export function shift(date, days) {
  return iso(new Date(Date.parse(date) + days * 86400000));
}

// El año litúrgico empieza el domingo entre el 27 de noviembre y el 3 de diciembre.
export function cycle(date) {
  const y = Number(date.slice(0,4));
  const start = y + "-11-27";
  return y + Number(date >= shift(start, (7-new Date(start).getUTCDay())%7));
}

function parseDate(raw) {
  const [d,m,y] = raw.split(" ");
  const date = new Date(Date.UTC(+y, months.indexOf(m), +d));
  if (months.indexOf(m)<0 || date.getUTCDate()!==+d) throw Error("fecha");
  return iso(date);
}

export function periods(text) {
  const ranges = [];
  const normalized = text.toLowerCase().replace(/sept\./g,"sep").replace(/\./g,"").replace(/\s+/g," ");
  for (const match of normalized.matchAll(/\b(\d{1,2} [a-z]{3} \d{4}) al (\d{1,2} [a-z]{3} \d{4})\b/g)) {
    const from = parseDate(match[1]), to = parseDate(match[2]);
    if (from > to) throw Error("intervalo");
    ranges.push({from,to});
  }
  if (!ranges.length || ranges.length !== (normalized.match(/\beliminar\b/g)||[]).length)
    throw Error("lectura");
  return ranges;
}

export async function coverage(page, dates) {
  const result = {};
  for (const year of new Set(dates.map(cycle))) {
    const group = dates.filter(date=>cycle(date)===year);
    try {
      const url = new URL("/espiritualidad/anio-liturgico/"+year+"/tiempos", LOGIN_URL).href;
      const response = await page.goto(url,{waitUntil:"domcontentloaded", timeout:12000});
      if (!response?.ok() || page.url()!==url) throw Error("ruta");
      await page.getByRole("heading",{name:new RegExp("^tiempos litúrgicos del año "+year+"$","i")}).waitFor({timeout:5000});
      await page.getByRole("button",{name:/^eliminar$/i}).first().waitFor({timeout:5000});
      const ranges = periods(await page.locator("body").innerText({timeout:3000}));
      for (const date of group) {
        const count = ranges.filter(r=>r.from<=date && date<=r.to).length;
        result[date] = count===1 ? "ok" : count ? "tiempo_multiple" : "sin_tiempo";
      }
    } catch {
      for (const date of group) result[date] = "tiempo_ilegible";
    }
  }
  return result;
}

export async function coverageWarning(page, base) {
  const dates = Array.from({length:14},(_,i)=>shift(base,i+1));
  const status = await coverage(page,dates);
  const date = dates.find(d=>status[d]!=="ok");
  if (!date) return "";
  const reason = {sin_tiempo:"Falta configurar el tiempo litúrgico", tiempo_multiple:"Hay tiempos litúrgicos superpuestos",
    tiempo_ilegible:"No se pudo comprobar el calendario litúrgico"}[status[date]];
  return reason+" para el "+date+". Revisa el año litúrgico "+cycle(date)+" en el panel antes de crear días.";
}
