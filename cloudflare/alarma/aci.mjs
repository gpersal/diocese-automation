const months = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");

async function parsePage(response, base, month) {
  const rows = [];
  const pages = new Set();
  // Only public list entries and pagination are retained, never the full page.
  let item = null;
  const parser = new HTMLRewriter()
    .on("li", {
      element(el) {
        item = { text: "", name: "" };
        el.onEndTag(() => {
          if (item?.source) rows.push(item);
          item = null;
        });
      },
      text(chunk) { if (item) item.text += chunk.text; },
    })
    .on('li a[href*="/santo/"]', {
      element(el) {
        if (!item) return;
        const link = new URL(el.getAttribute("href"), base);
        if (link.origin !== "https://www.aciprensa.com" || !/^\/santo\/\d+\/[^/]+/.test(link.pathname) ||
            link.username || link.password || item.source) throw Error();
        item.source = link.href;
      },
      text(chunk) { if (item) item.name += chunk.text; },
    })
    .on('a[href*="?page="], a[rel="next"], link[rel="next"]', {
      element(el) {
        const href = new URL(el.getAttribute("href"), base).href;
        if (!href.startsWith(base + "?page=")) {
          if (el.getAttribute("rel") === "next") throw Error();
          return;
        }
        const n = Number(href.slice(base.length + 6));
        if (!Number.isInteger(n) || n < 1 || n > 10) throw Error();
        pages.add(n);
      },
    });
  await parser.transform(response).body.pipeTo(new WritableStream({ write() {} }));
  if (!rows.length) throw Error();
  const parsed = rows.map(({ name, source, text }) => {
    const match = text.match(/\b(\d{1,2})\s+(\p{L}+)\b/u);
    name = name.replace(/\s+/g, " ").trim();
    if (!match || match[2].toLowerCase() !== months[month - 1] || !name || name.length > 160 ||
        +match[1] < 1 || +match[1] > 31 || /&(?:#\d+|[a-z]+);/i.test(name)) throw Error();
    return { day: match[1].padStart(2, "0"), name, source };
  });
  return { parsed, pages };
}

export async function readAci(dates, get = fetch) {
  const start = Date.now();
  const items = [];
  for (const month of new Set(dates.map(date => date.slice(0, 7)))) {
    const number = Number(month.slice(-2));
    const base = "https://www.aciprensa.com/santos/mes/" + number;
    const rows = new Map();
    let reason = "";
    const pending = new Set([1]);
    for (let n = 1; pending.size && !reason; n++) {
      if (!pending.delete(n)) { reason = "aci_paginacion_incompleta"; break; }
      const url = n === 1 ? base : base + "?page=" + n;
      try {
        const response = await get(url, { redirect:"manual", signal:AbortSignal.timeout(15_000),
          headers: { Accept:"text/html", "User-Agent":"diocese-automation/1.0" } });
        if (!response.ok || response.headers.get("cf-mitigated") === "challenge" ||
            !/^text\/html\b/i.test(response.headers.get("Content-Type") || "")) {
          reason = response.ok ? "aci_formato_no_confirmado" : "aci_http_" + response.status;
          await response.body?.cancel();
          break;
        }
        const { pages, parsed } = await parsePage(response, base, number);
        for (const page of pages) if (page > n) pending.add(page);
        for (const row of parsed) rows.set(row.day + row.source, row);
      } catch (error) { reason = error.name === "TimeoutError" ? "aci_tiempo" : "aci_listado_no_reconocido"; }
    }
    for (const date of dates.filter(value => value.startsWith(month))) {
      const candidates = reason ? [] : [...rows.values()].filter(row => row.day === date.slice(-2));
      items.push({ date, candidates, reason: reason || (candidates.length ? "" : "aci_sin_dato") });
    }
  }
  return { items, ms: Date.now() - start };
}
