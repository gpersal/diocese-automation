// This function is also serialized into the isolated Browser Run script.
export function calendarReader() {
  const source = "https://web-ordo-colombiano.cec.org.co/liturgico";
  const home = new URL("/inicio", source).href;
  const listing = new URL("/detalle-liturgico", source).href;
  const detail = new URL("/detalle-dia-liturgico", source).href;
  const readingView = new URL("/lectura-dia", source).href;
  const seasons = ["Tiempo de Adviento", "Tiempo de Navidad", "I Tiempo Ordinario", "Tiempo de Cuaresma",
    "Triduo pascual", "Tiempo pascual", "II Tiempo Ordinario"];
  const format = new Intl.DateTimeFormat("es-CO", { month: "long", weekday: "long", timeZone: "UTC" });
  const iso = day => day.toISOString().slice(0, 10);
  const advent = year => {
    const day = new Date(Date.UTC(year, 10, 27));
    day.setUTCDate(27 + (7 - day.getUTCDay()) % 7);
    return day;
  };

  function label(date) {
    const day = new Date(date + "T12:00:00Z");
    const words = Object.fromEntries(format.formatToParts(day).map(({ type, value }) => [type, value]));
    return new RegExp(String.raw`^0?${day.getUTCDate()}\s+(?:de\s+)?${words.month}\s*,\s*${words.weekday}\s*\.`, "i");
  }

  function edition(date) {
    const current = new Date(date + "T12:00:00Z");
    const year = current.getUTCFullYear() + Number(date >= iso(advent(current.getUTCFullYear())));
    return { edition: "Ordo " + year, valid_from: iso(advent(year - 1)),
      valid_to: iso(new Date(advent(year).getTime() - 86_400_000)) };
  }

  function weekHeadings(date, headings, detailHeading) {
    // Retain a conflicting listing even if the Sunday is missing. An empty list
    // would otherwise allow an explicit week to hide a conflicting color.
    const normalized = text => text.trim().replace(/\s+/g, " ").toLowerCase();
    const targetLabel = label(date);
    const listed = headings.find(text => targetLabel.test(text.trim()));
    if (listed && normalized(listed) !== normalized(detailHeading)) return [listed.trim()];
    const day = new Date(date + "T12:00:00Z");
    const count = day.getUTCDay() + 1;
    const rows = [];
    let previous;
    for (let offset = count - 1; offset >= 0; offset--) {
      const target = iso(new Date(day.getTime() - offset * 86_400_000));
      if (edition(target).edition !== edition(date).edition) return [];
      const pattern = label(target);
      const index = headings.findIndex(value => pattern.test(value.trim()));
      if (index < 0 || (previous !== undefined && index !== previous + 1) ||
          headings.some((value, i) => i !== index && pattern.test(value.trim()))) return [];
      rows.push(headings[index].trim());
      previous = index;
    }
    return rows;
  }

  function gospelFromMisa(text, date) {
    // Never compare lengths across Masses. Only the labelled daytime block is in scope.
    const christmas = date === "2026-12-25";
    const blocks = text.split(/^\s*Ad libitum\s*:/im);
    if (blocks.length > 1) {
      if (christmas || blocks.length !== 2) return null;
      const main = gospelFromMisa(blocks[0], date);
      const alternative = gospelFromMisa(blocks[1], date);
      // Alternate first readings may be followed by the same Gospel twice.
      if (!main || !alternative || main.citation !== alternative.citation ||
          main.summary_citation !== alternative.summary_citation) return null;
      return main;
    }
    if (christmas) {
      const blocks = text.split(/^\s*Del d[ií]a\s*;/im);
      if (blocks.length !== 2 || !/^\s*De la aurora\s*;/im.test(blocks[0])) return null;
      text = blocks[1];
    }
    // Lectionary references are slash-delimited. Keep the complete final segment for validation.
    const references = text.split("/").map(segment => segment.trim());
    const gospel = references.filter(segment => /^(?:Mt|Mc|Lc|Jn)\s*\d+\s*,/i.test(segment));
    if (references.length < 3 || gospel.length !== 1 || gospel[0] !== references.at(-1)
        || /vigilia|medianoche|aurora|misa (?:de la noche|del d[ií]a)/i.test(text)) return null;
    const summary = gospel[0].replace(/\s+/g, " ").replace(/\.$/, "");
    if (!christmas && !/forma\s+(?:larga|breve)/i.test(summary)) return { citation: summary };
    const forms = summary.split(/\s+o\s+/i).map(value =>
      value.match(/^((?:Mt|Mc|Lc|Jn)\s*\d+\s*,\s*[\d.a-z,; \u2013\u2014-]+?)\s*\(forma (larga|breve)\)$/i));
    if (forms.length !== 2 || forms.some(form => !form)) return null;
    const long = forms.find(form => form[2].toLowerCase() === "larga");
    const short = forms.find(form => form[2].toLowerCase() === "breve");
    if (!long || !short || long[1].slice(0, 2) !== short[1].slice(0, 2)) return null;
    if (christmas && (!/^Jn\s*1\s*,\s*1\s*-\s*18$/i.test(long[1]) ||
        !/^Jn\s*1\s*,\s*1\s*-\s*5\s*\.\s*9\s*-\s*14$/i.test(short[1]))) return null;
    return { citation: long[1], summary_citation: summary, reading_form: "larga",
      ...(christmas ? { mass: "del_dia" } : {}) };
  }

  function citationFromMisa(text) {
    return gospelFromMisa(text)?.citation || "";
  }

  const feriaDate = "2026-12-24";
  function daytimeFeria(text) {
    return /^24\s+(?:de\s+)?diciembre\s*,\s*jueves\s*\.\s*feria privilegiada\s*,\s*morado\.?$/i.test(text.trim());
  }

  function candidateSeasons(date, periods) {
    const pattern = label(date);
    const matches = [...periods].flatMap(([season, texts]) =>
      texts.filter(text => pattern.test(text.trim())).map(text => ({ season, text })));
    // One daytime feria, not the Christmas vigil listed under the same civil date.
    // Do not extend this decision to Sundays, other solemnities or unknown headings.
    if (date === feriaDate && matches.length === 2 &&
        matches.some(m => m.season === "Tiempo de Adviento" && daytimeFeria(m.text)) &&
        matches.some(m => m.season === "Tiempo de Navidad" &&
          /\bnacimiento del se[ñn]or\b.*\ben la vigilia\b/i.test(m.text.replace(/\s+/g, " ")))) {
      return ["Tiempo de Adviento"];
    }
    return matches.map(m => m.season);
  }

  const active = (page, name) => page.locator(name + ".ion-page:not(.ion-page-hidden)");

  async function selectHomeDate(page, date) {
    // After 19:00 in Bogota, tomorrow may already be today for the browser.
    const stamp = new Date(date + "T12:00:00Z");
    const words = Object.fromEntries(format.formatToParts(stamp).map(({ type, value }) => [type, value]));
    const day = new RegExp(String.raw`^0?${stamp.getUTCDate()}\s+(?:de\s+)?${words.month}$`, "i");
    const header = active(page, "app-inicio").locator("ion-header ion-slide.swiper-slide-active");
    await header.first().waitFor({ state: "visible" });
    if (await header.count() !== 1) throw new Error("ordo_selector_fecha_no_unico");
    const target = header.getByRole("heading", { level: 2, name: day });
    if (await target.count() === 1) {
      const weekday = await header.locator("h3").innerText();
      if (weekday.trim().toLowerCase() !== words.weekday) throw new Error("ordo_fecha_no_confirmada");
      await target.click();
    } else {
      const upcoming = active(page, "app-inicio").locator("ion-grid").filter({
        has: page.getByRole("heading", { name: "Pr\u00f3ximas celebraciones", exact: true }),
      });
      const card = upcoming.locator("ion-row").last().locator(":scope > ion-col")
        .filter({ hasText: new RegExp("^\\s*" + words.weekday + "\\b", "i"), visible: true });
      await card.first().waitFor({ state: "visible" });
      if (await card.count() !== 1) throw new Error("ordo_selector_fecha_no_unico");
      await card.click();
    }
  }

  async function readGospelCitation(page, view, date) {
    const readingsLink = view.getByRole("heading", { name: "Lecturas del d\u00eda", exact: true }).filter({ visible: true });
    if (!await readingsLink.count()) {
      // The annual view can omit the daily readings that the home page offers.
      await openOrdo(page, home);
      await selectHomeDate(page, date);
      await view.getByRole("heading", { name: label(date) }).waitFor();
      if (page.url() !== detail) throw new Error("ordo_fecha_no_confirmada");
    }
    await readingsLink.click();
    const readings = active(page, "app-lectura-dia");
    await readings.getByRole("heading", { name: label(date) }).waitFor();
    if (page.url() !== readingView) throw new Error("ordo_fecha_no_confirmada");
    const heading = readings.getByRole("heading", { name: "Evangelio", exact: true });
    await heading.waitFor();
    const pattern = /^(?:Mt|Mc|Lc|Jn)\s*\d+\s*,\s*\d+[a-z]?(?:\s*-\s*\d+[a-z]?)?\.?$/i;
    const lines = (await readings.locator("ion-content").innerText()).split(/\r?\n/).map(text => text.trim());
    const start = lines.findIndex(text => text === "Evangelio");
    const citation = start >= 0 ? lines.slice(start + 1).find(Boolean) : "";
    if (!pattern.test(citation || "")) throw new Error("ordo_lectura_sin_cita_confirmada");
    return citation.replace(/\.$/, "");
  }

  function checkResponse(response) {
    if (response?.headers()["cf-mitigated"] === "challenge") throw new Error("cloudflare_desafio");
    if (response?.status() >= 400) throw new Error("http_" + response.status());
  }

  async function openOrdo(page, url) {
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 18_000 });
    checkResponse(response);
    if (!response?.ok() || page.url() !== url) throw new Error("ordo_ruta_no_confirmada");
  }

  async function openSeason(page, name) {
    await openOrdo(page, source);
    await active(page, "app-liturgico").getByRole("heading", { name, exact: true }).click();
    const list = active(page, "app-detalle-liturgico");
    await list.getByRole("heading", { level: 3 }).first().waitFor({ state: "visible" });
    return list;
  }

  async function collect(page, dates, save = async () => {}) {
    const rows = new Map();
    const periods = new Map();
    let currentSeason;
    async function selectList(season, attempt) {
      // Ionic can restore a different list on Back. Reuse only the exact verified listing.
      if (attempt === 1 && currentSeason === season) {
        if (page.url() === detail && page.goBack) {
          const response = await page.goBack({ waitUntil: "domcontentloaded", timeout: 6500 });
          checkResponse(response);
          if (new URL(page.url()).origin !== new URL(source).origin) throw Error("ordo_ruta_no_confirmada");
        }
        if (page.url() === listing) {
          const list = active(page, "app-detalle-liturgico");
          const headings = list.getByRole("heading", { level: 3 });
          await headings.first().waitFor({ state: "visible" });
          const values = await headings.allTextContents();
          const saved = periods.get(season);
          if (values.length === saved.length && values.every((text, i) => text === saved[i])) return list;
        }
      }
      currentSeason = season;
      return openSeason(page, season);
    }
    const record = (date, values) => rows.set(date, { date, attempts: 1, ...values });
    const flush = () => save({ items: [...rows.values()], source });
    try {
      for (const season of seasons) {
        const list = await openSeason(page, season);
        const headings = await list.getByRole("heading", { level: 3 }).allTextContents();
        periods.set(season, headings);
        currentSeason = season;
        if (season === seasons[0] && !dates.some(date => label(edition(date).valid_from).test(headings[0]?.trim() || ""))) {
          throw new Error("ordo_edicion_no_confirmada");
        }
        if (dates.every(date => [...periods.values()].some(values => values.some(text => label(date).test(text.trim()))))
            && dates.every(date => !label(date).test(headings.at(-1)?.trim() || ""))) break;
      }
    } catch (error) {
      const reason = error.message === "cloudflare_desafio" || /^http_\d{3}$|^ordo_[a-z_]+$/.test(error.message)
        ? error.message : error.name === "TimeoutError" ? "tiempo_agotado" : "ordo_navegacion_no_confirmada";
      if (!periods.size || ["ordo_edicion_no_confirmada", "cloudflare_desafio", "http_401", "http_403"].includes(reason)) {
        for (const date of dates) record(date, { status: "sin_verificar", reason });
        return flush();
      }
    }
    for (const date of dates) {
      const year = edition(date);
      const candidates = candidateSeasons(date, periods);
      if (!label(year.valid_from).test(periods.get(seasons[0])?.[0]?.trim() || "") || candidates.length !== 1) {
        record(date, { status: "sin_verificar", reason: candidates.length > 1 ? "ordo_fecha_duplicada" : "ordo_fecha_sin_cobertura" });
      } else {
        let reason = "ordo_formato_no_reconocido";
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const list = await selectList(candidates[0], attempt);
            await list.getByRole("heading", { level: 3, name: label(date) }).click();
            const view = active(page, "app-detalle-dia-liturgico");
            const header = await view.getByRole("heading", { name: label(date) }).innerText();
            if (page.url() !== detail) throw new Error("ordo_fecha_no_confirmada");
            const misa = view.getByRole("heading", { name: "Misa", exact: true }).locator("..");
            const celebration = await misa.evaluate(node => {
              const content = node.closest("ion-content");
              const text = content?.querySelector("ion-grid, ion-col");
              if (!text || !text.contains(node)) return null;
              return [...text.querySelectorAll("p")].filter(candidate =>
                candidate.getClientRects().length && !candidate.querySelector("p, h2") &&
                Boolean(candidate.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING))
                .map(candidate => candidate.innerText.trim())
                .filter(value => value && value.toLowerCase() !== "null").join(" / ");
            });
            if (celebration === null) throw new Error("ordo_encabezado_no_confirmado");
            const evidence = { ...year, source, detail, heading: header, celebration: celebration || header,
              season: candidates[0], season_headings: weekHeadings(date, periods.get(candidates[0]), header),
              scope: "Colombia", extracted_at: new Date().toISOString(), attempts: attempt };
            const selected = gospelFromMisa(await misa.innerText(), date);
            const summary = selected?.citation;
            if (date === feriaDate && (evidence.season !== "Tiempo de Adviento" ||
                !daytimeFeria(header) || !/^Lc\s*1\s*,\s*67\s*-\s*79$/i.test(summary))) {
              throw new Error("ordo_feria_de_adviento_no_confirmada");
            }
            if (!summary) {
              record(date, { ...evidence, citation: "", variant: "sin_verificar" });
              break;
            }
            const checked = date === "2026-12-16";
            const citation = checked ? await readGospelCitation(page, view, date) : summary;
            record(date, { ...evidence, ...selected, citation, variant: "misa_unica",
              ...(checked ? { reading_view: readingView, summary_citation: summary } : {}) });
            break;
          } catch (error) {
            reason = /^http_\d{3}$|^ordo_[a-z_]+$|^cloudflare_desafio$/.test(error.message) ? error.message
              : error.name === "TimeoutError" ? "tiempo_agotado" : "ordo_formato_no_reconocido";
            record(date, { status: "sin_verificar", reason, attempts: attempt });
            if (!/^(http_(408|429|50[0234])|tiempo_agotado)$/.test(reason)) break;
          }
        }
        if (["cloudflare_desafio", "http_401", "http_403"].includes(reason)) {
          for (const pending of dates) if (!rows.has(pending)) record(pending, { status: "sin_verificar", reason, attempts: 0 });
          return flush();
        }
      }
      await flush();
    }
  }

  return { collect, edition, citationFromMisa, gospelFromMisa, weekHeadings, selectHomeDate, candidateSeasons };
}

export const { collect, edition, citationFromMisa, weekHeadings } = calendarReader();

export function scriptFor(dates, partial = false) {
  if ((!partial && dates.length !== 7) || !dates.length || dates.length > 7 || new Set(dates).size !== dates.length ||
      dates.some(day => !/^\d{4}-\d{2}-\d{2}$/.test(day))) throw new Error("Semana no válida");
  return "async ({ page }) => {\n" + calendarReader.toString() +
    "\npage.setDefaultTimeout(6500);\n" +
    "let result = {items: []};\n" +
    "await calendarReader().collect(page, " + JSON.stringify(dates) + ", async value => {result = value});\n" +
    "return result;\n}";
}
