#!/usr/bin/env node
import { createHash } from "node:crypto";

import { chromium } from "playwright";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { installReadonlyGuard, loginPanelReadonly } from "./panel_manifest_probe.mjs";

const EVANGELIOS_URL = "https://admin.diocesisdeneiva.org/espiritualidad/evangelios";
const SANTOS_URL = "https://admin.diocesisdeneiva.org/espiritualidad/santos";
const TIMEZONE = "America/Bogota";
const ADMIN_ORIGIN = new URL(EVANGELIOS_URL).origin;
const RECORD_ID = "[0-9]+|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";

function recordPath(kind) {
  if (!["evangelios", "santos"].includes(kind)) throw new Error("Modulo no reconocido.");
  return `^/espiritualidad/${kind}/(${RECORD_ID})(?:/[a-z-]+)?/?$`;
}

function parseArgs(argv) {
  const out = {
    out: null,
    headed: false,
    manualLogin: false,
    readAttempts: 1,
    maxItems: 200,
    fixtureEvangeliosHtml: null,
    fixtureSantosHtml: null,
    debugDir: "output/playwright",
    debug: true,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--out") out.out = argv[++i];
    else if (arg === "--headed") out.headed = true;
    else if (arg === "--manual-login") out.manualLogin = true;
    else if (arg === "--read-attempts") out.readAttempts = Number(argv[++i]);
    else if (arg === "--max-items") out.maxItems = Number.parseInt(argv[++i], 10);
    else if (arg === "--fixture-evangelios-html") out.fixtureEvangeliosHtml = argv[++i];
    else if (arg === "--fixture-santos-html") out.fixtureSantosHtml = argv[++i];
    else if (arg === "--debug-dir") out.debugDir = argv[++i];
    else if (arg === "--no-debug") out.debug = false;
    else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Argumento no reconocido: ${arg}`);
    }
  }
  if (!Number.isInteger(out.maxItems) || out.maxItems < 1) {
    throw new Error("--max-items debe ser un entero >= 1.");
  }
  if (![1, 2, 3].includes(out.readAttempts)) throw new Error("--read-attempts debe estar entre 1 y 3.");
  return out;
}

function printHelp() {
  console.log(`Uso:
  node scripts/panel_index_playwright.mjs --out output/panel/index.json
  node scripts/panel_index_playwright.mjs --fixture-evangelios-html fixtures/evangelios.html --fixture-santos-html fixtures/santos.html --out /tmp/index.json

Opciones:
  --out FILE                         Ruta JSON de salida. Default: stdout.
  --headed                           Muestra navegador en modo panel.
  --manual-login                     Abre Chromium y espera el inicio de sesion local.
  --read-attempts N                  Reintentos de lectura por modulo, de 1 a 3 intentos totales.
  --max-items N                      Limite por listado. Default: 200.
  --fixture-evangelios-html FILE     Fixture HTML de evangelios.
  --fixture-santos-html FILE         Fixture HTML de santos.
  --debug-dir DIR                    Directorio para screenshots/HTML en fallos. Default: output/playwright.
  --no-debug                         Omite capturas y HTML al fallar.
`);
}

function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

function normalizeWhitespace(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function stripTags(html) {
  return normalizeWhitespace(String(html || "").replace(/<[^>]+>/g, " "));
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&aacute;/gi, "á")
    .replace(/&eacute;/gi, "é")
    .replace(/&iacute;/gi, "í")
    .replace(/&oacute;/gi, "ó")
    .replace(/&uacute;/gi, "ú")
    .replace(/&ntilde;/gi, "ñ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'");
}

function extractAdminId(href, kind) {
  let url;
  try {
    url = new URL(href, ADMIN_ORIGIN);
  } catch {
    return null;
  }
  const match = url.origin === ADMIN_ORIGIN && !url.username && !url.password
    && url.pathname.match(new RegExp(recordPath(kind), "i"));
  if (!match) return null;
  const id = match[1];
  return /^\d+$/.test(id) && String(Number(id)) === id && Number.isSafeInteger(Number(id))
    ? Number(id) : id.toLowerCase();
}

function extractReference(text) {
  const match = normalizeWhitespace(text).match(/\b(Mt|Mc|Lc|Jn)\s*\d+\s*,\s*\d+(?:\s*[-–]\s*\d+)?(?:\s*\.\s*\d+(?:\s*[-–]\s*\d+)?)*/i);
  if (!match) return "";
  return match[0].replace(/\s+/g, "").replace(/^([A-Za-z]{2})/, "$1 ");
}

function inferAccordingTo(text) {
  const low = normalizeWhitespace(text).toLocaleLowerCase("es-CO");
  if (low.includes("mateo") || /\bmt\b/i.test(text)) return "San Mateo";
  if (low.includes("marcos") || /\bmc\b/i.test(text)) return "San Marcos";
  if (low.includes("lucas") || /\blc\b/i.test(text)) return "San Lucas";
  if (low.includes("juan") || /\bjn\b/i.test(text)) return "San Juan";
  return "";
}

function firstUsefulLine(text, reference = "") {
  const lines = String(text || "")
    .split(/\r?\n| {2,}/)
    .map((line) => normalizeWhitespace(line))
    .filter(Boolean);
  const refCompact = reference.replace(/\s+/g, "").toLocaleLowerCase("es-CO");
  for (const line of lines) {
    const low = line.replace(/\s+/g, "").toLocaleLowerCase("es-CO");
    if (refCompact && low.includes(refCompact)) continue;
    if (/^(editar|ver|eliminar|agregar|buscar)$/i.test(line)) continue;
    if (/^\d+$/.test(line)) continue;
    return normalizeWhitespace(line.replace(/\b(Editar|Ver|Eliminar|Agregar|Buscar)$/i, ""));
  }
  return lines[0] || "";
}

function extractCardsFromHtml(html) {
  const blocks = [];
  const rowLike = /<(tr|li|article)\b[^>]*>[\s\S]*?<\/\1>/gi;
  for (const match of html.matchAll(rowLike)) {
    blocks.push(match[0]);
  }
  if (!blocks.length) {
    const divLike = /<div\b[^>]*(?:card|border|shadow|rounded|grid|flex)[^>]*>[\s\S]*?<\/div>/gi;
    for (const match of html.matchAll(divLike)) {
      blocks.push(match[0]);
    }
  }
  return blocks;
}

function extractHref(block, kind) {
  const hrefs = [];
  for (const match of block.matchAll(/href=["']([^"']+)["']/gi)) {
    hrefs.push(match[1]);
  }
  return hrefs.find((href) => extractAdminId(href, kind) !== null) || hrefs[0] || "";
}

function extractHeading(block) {
  const match = block.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i);
  return match ? decodeEntities(stripTags(match[1])) : "";
}

function parseEvangeliosHtml(html, maxItems = 200) {
  const out = [];
  for (const block of extractCardsFromHtml(html)) {
    const href = extractHref(block, "evangelios");
    const adminId = extractAdminId(href, "evangelios");
    if (adminId === null) continue;
    const text = decodeEntities(stripTags(block));
    const reference = extractReference(text);
    out.push({
      admin_id: adminId,
      title: extractHeading(block) || firstUsefulLine(text, reference),
      reference,
      according_to: inferAccordingTo(text),
    });
    if (out.length >= maxItems) break;
  }
  return dedupeByAdminId(out);
}

function parseSantosHtml(html, maxItems = 200) {
  const out = [];
  for (const block of extractCardsFromHtml(html)) {
    const href = extractHref(block, "santos");
    const adminId = extractAdminId(href, "santos");
    if (adminId === null) continue;
    const text = decodeEntities(stripTags(block));
    out.push({
      admin_id: adminId,
      name: extractHeading(block) || firstUsefulLine(text),
      source_url: "",
      aci_id: null,
    });
    if (out.length >= maxItems) break;
  }
  return dedupeByAdminId(out);
}

function dedupeByAdminId(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const key = String(item.admin_id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export async function extractListFromPage(page, url, kind, maxItems) {
  const records = new Map();
  let expectedTotal = null;
  let numberedPageCount = null;
  let finishedNumberedPages = false;
  let repeatedNumberedRecords = false;
  let paginationError = null;
  let readError = null;
  const target = new URL(url);
  const isCatalogue = (value) => {
    const candidate = new URL(value);
    return candidate.origin === target.origin && candidate.pathname === target.pathname;
  };
  const observeNavigation = (response) => {
    const request = response.request();
    if (response.status() >= 400 && response.status() <= 599 && request.isNavigationRequest()
      && request.frame() === page.mainFrame() && isCatalogue(response.url())) {
      readError = `http_${response.status()}`;
    }
  };
  page.on("response", observeNavigation);
  try {
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90_000 });
    if (!response?.ok()) readError ||= "read_failed";
    if (!readError) await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
    for (let index = 0; index < maxItems && !readError; index += 1) {
      if (!isCatalogue(page.url())) {
        readError = "unexpected_view";
        break;
      }
      const { rows, total } = await readListPage(page, kind, process.env.ALARMA_REVISION_PRIVADA === "1");
      if (total !== null && expectedTotal !== null && total !== expectedTotal) {
        paginationError = "total_changed_during_read";
        break;
      }
      expectedTotal ??= total;
      const priorSize = records.size;
      for (const item of rows) {
        if (records.size >= maxItems) break;
        records.set(String(item.admin_id), item);
      }
      if (records.size === expectedTotal || records.size >= maxItems) break;
      if (records.size === priorSize) {
        paginationError = "no_new_records";
        break;
      }
      const nextLabel = /^(?:(?:ir a (?:la )?)?(?:p[áa]gina )?siguiente(?: p[áa]gina)?|(?:go to )?next(?: page)?)$/i;
      const next = page.locator('a[rel="next"]').or(
        page.getByRole("button", { name: nextLabel }),
      ).or(page.getByRole("link", { name: nextLabel })).filter({ visible: true });
      let advance = next;
      if (await next.count() !== 1 || !(await next.isEnabled())) {
        const numbered = page.getByRole("button", { name: /^\d+$/ }).or(
          page.getByRole("link", { name: /^\d+$/ }),
        ).filter({ visible: true });
        const labels = (await numbered.allTextContents()).map((text) => Number(text.trim()));
        if (numberedPageCount === null) {
          if (index !== 0 || labels.length < 2 || !labels.every((value, n) => value === n + 1)) break;
          numberedPageCount = labels.length;
        }
        if (labels.some((label) => label > numberedPageCount)) {
          paginationError = "numbered_page_bound_changed";
          break;
        }
        if (records.size - priorSize !== rows.length) {
          repeatedNumberedRecords = true;
        }
        if (index + 1 === numberedPageCount) {
          finishedNumberedPages = labels.includes(numberedPageCount);
          break;
        }
        const nextIndex = labels.indexOf(index + 2);
        if (nextIndex === -1 || labels.lastIndexOf(index + 2) !== nextIndex) {
          paginationError = "numbered_page_missing";
          break;
        }
        advance = numbered.nth(nextIndex);
        if (!(await advance.isEnabled())) break;
      }
      const href = await advance.getAttribute("href");
      const nextUrl = href && !href.startsWith("#") ? new URL(href, page.url()) : null;
      if (nextUrl && !isCatalogue(nextUrl.href)) break;

      const oldIds = new Set(rows.map((row) => row.admin_id));
      await advance.click({ timeout: 10_000 });
      if (readError) break;
      const deadline = Date.now() + 12_000;
      let advanced = false;
      let signature = null;
      let stableSince = 0;
      while (!readError && Date.now() < deadline) {
        const view = await readListPage(page, kind).catch(() => null);
        if (view && isCatalogue(page.url()) && (!nextUrl || page.url() === nextUrl.href)
          && !view.busy && view.rows.some((row) => !oldIds.has(row.admin_id))) {
          const current = JSON.stringify(view.rows);
          if (current !== signature) {
            signature = current;
            stableSince = Date.now();
          } else if (Date.now() - stableSince >= 600) {
            advanced = true;
            break;
          }
        } else {
          signature = null;
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      if (!advanced) {
        paginationError = "pagination_did_not_advance";
        break;
      }
    }
  } catch (error) {
    readError ||= error?.name === "TimeoutError" ? "request_timeout" : "read_failed";
  } finally {
    page.off("response", observeNavigation);
  }

  const complete = !readError && !paginationError &&
    (expectedTotal !== null ? records.size === expectedTotal : finishedNumberedPages && !repeatedNumberedRecords);
  return {
    items: [...records.values()],
    coverage: {
      complete,
      expected_total: expectedTotal ?? (complete ? records.size : null),
      reason: complete ? (expectedTotal === null ? "numbered_pages_exhausted" : "declared_total_matched")
        : readError || paginationError || (repeatedNumberedRecords ? "repeated_catalogue_records" : "total_not_verified"),
    },
    ...(readError ? { error: readError } : {}),
  };

}

export async function readListPage(page, kind, previews = false) {
  return page.evaluate(({ kind, pathPattern, previews }) => {
    const normalize = (value) => String(value || "").replace(/\s+/g, " ").trim();
    const recordPattern = new RegExp(pathPattern, "i");
    const idFromHref = (href) => {
      let url;
      try {
        url = new URL(href, document.baseURI);
      } catch {
        return null;
      }
      const match = url.origin === location.origin && !url.username && !url.password
        && url.pathname.match(recordPattern);
      if (!match) return null;
      const id = match[1];
      return /^\d+$/.test(id) && String(Number(id)) === id && Number.isSafeInteger(Number(id))
        ? Number(id) : id.toLowerCase();
    };
    const accordingTo = (text) => {
      const low = normalize(text).toLocaleLowerCase("es-CO");
      if (low.includes("mateo") || /\bmt\b/i.test(text)) return "San Mateo";
      if (low.includes("marcos") || /\bmc\b/i.test(text)) return "San Marcos";
      if (low.includes("lucas") || /\blc\b/i.test(text)) return "San Lucas";
      if (low.includes("juan") || /\bjn\b/i.test(text)) return "San Juan";
      return "";
    };
    const firstLine = (text, reference = "") => {
      const refCompact = reference.replace(/\s+/g, "").toLocaleLowerCase("es-CO");
      const lines = String(text || "")
        .split(/\r?\n| {2,}/)
        .map((line) => normalize(line))
        .filter(Boolean);
      for (const line of lines) {
        const low = line.replace(/\s+/g, "").toLocaleLowerCase("es-CO");
        if (refCompact && low.includes(refCompact)) continue;
        if (/^(editar|ver|eliminar|agregar|buscar)$/i.test(line)) continue;
        if (/^\d+$/.test(line)) continue;
        return normalize(line.replace(/\b(Editar|Ver|Eliminar|Agregar|Buscar)$/i, ""));
      }
      return lines[0] || "";
    };

    // Text and artwork can be siblings. Never expand past a single identified card.
    const thumbnail = (row, id) => {
      if (!previews) return {};
      const skipped = preview_status => ({ preview_status });
      try {
        let scope = row;
        const boundary = "article, li, tr, [role=listitem], [role=row]";
        while (!scope.matches(boundary)) {
          const parent = scope.parentElement;
          if (!parent || parent.matches("body, main, nav, section, [role=main], [role=list]")) break;
          const links = [...parent.querySelectorAll('a[href*="/espiritualidad/"]')];
          if (links.some(a => idFromHref(a.href) !== id)) break;
          if (parent.querySelectorAll("h1,h2,h3,h4,h5,h6").length > 1) break;
          scope = parent;
        }
        const images = [...scope.querySelectorAll("img")].filter(img =>
          img.getClientRects().length && img.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
        if (!images.length) return skipped("sin_imagen");
        const photos = new Map();
        for (const img of images) {
          if (!img.complete) return skipped("pendiente");
          if (img.naturalWidth >= 100 && img.naturalHeight >= 60) photos.set(img.currentSrc || img.src, img);
        }
        if (!photos.size) {
          if (images.some(img => !img.naturalWidth && img.src.startsWith("http") &&
              new URL(img.currentSrc || img.src).origin !== location.origin)) return skipped("externa");
          return skipped(images.some(img => !img.naturalWidth) ? "sin_cargar" : "pequena");
        }
        if (photos.size !== 1) return skipped("varias");
        const [photo] = photos.values();
        const canvas = document.createElement("canvas");
        const scale = Math.min(320 / photo.naturalWidth, 200 / photo.naturalHeight, 1);
        canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
        canvas.getContext("2d").drawImage(photo, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.75, 0.55, 0.35]) {
          const preview = canvas.toDataURL("image/jpeg", quality);
          if (preview.length <= 48000 && preview.startsWith("data:image/jpeg;base64,")) return { preview };
        }
        return skipped("tamano");
      } catch {
        return skipped("conversion");
      }
    };
    const anchors = Array.from(document.querySelectorAll(`a[href*="/espiritualidad/${kind}/"]`));
    const rows = [];
    const seenElements = new Set();
    for (const anchor of anchors) {
      const adminId = idFromHref(anchor.href);
      if (adminId === null) continue;
      if (!anchor.getClientRects().length) continue;
      let row = anchor;
      for (let ancestor = anchor.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
        const ids = new Set([...ancestor.querySelectorAll("a[href]")].map(a => idFromHref(a.href)).filter(id => id !== null));
        if (ids.size > 1) break;
        row = ancestor;
        if (ancestor.querySelector("h1, h2, h3, h4, h5, h6")) break;
      }
      if (seenElements.has(row)) continue;
      seenElements.add(row);
      const text = row.innerText || anchor.innerText || "";
      if (!text) continue;
      const detailPath = `/espiritualidad/${kind}/${adminId}`;
      const detail = [...row.querySelectorAll("a[href]")].some(link =>
        link.href === location.origin + detailPath) ? { detail_path: detailPath } : {};
      if (kind === "evangelios") {
        const lines = text.split(/\r?\n/).map(normalize);
        const full = lines.map(line => line.replace(/^cita(?: b[ií]blica)?\s*:\s*/i, "")).find(line =>
          /^(?:(?:San\s+)?(?:Mateo|Marcos|Lucas|Juan)|Mt|Mc|Lc|Jn)\s*,?\s*\d+\s*[,.:]/i.test(line));
        const bare = lines.map(line => line.replace(/^cita(?: b[ií]blica)?\s*:\s*/i, "")).find(line =>
          /^\d+\s*,\s*\d+[a-z]?(?:\s*[-–.]\s*\d+[a-z]?)*$/i.test(line));
        const book = lines.find(line => /^(?:evangelio\s+seg[uú]n\s*:?[ ]*)?(?:san\s+)?(?:Mateo|Marcos|Lucas|Juan)$/i.test(line));
        // innerText can collapse spaces. Keep a literal only when a single visible
        // text node contains the entire reference, not a reconstructed citation.
        const literals = new Set();
        if (full) {
          const nodes = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
          while (nodes.nextNode()) {
            const node = nodes.currentNode;
            const raw = node.data.trim().replace(/^cita(?: b[ií]blica)?\s*:\s*/i, "");
            if (normalize(raw) === full && node.parentElement.checkVisibility({ visibilityProperty: true })) {
              literals.add(raw);
            }
          }
        }
        const literal = literals.size === 1 ? [...literals][0] : "";
        const reference = literal || full || (bare && book ? `${book.replace(/^evangelio\s+seg[uú]n\s*:?[ ]*/i, "")} ${bare}` : "");
        const heading = row.querySelector("h1, h2, h3, h4, h5, h6");
        rows.push({
          admin_id: adminId,
          title: normalize(heading?.innerText || "") || firstLine(text, reference),
          reference,
          reference_literal: Boolean(literal),
          ...thumbnail(row, adminId),
          according_to: accordingTo(text),
          ...detail,
        });
      } else {
        const heading = row.querySelector("h1, h2, h3, h4, h5, h6");
        rows.push({
          admin_id: adminId,
          name: normalize(heading?.innerText || "") || firstLine(text),
          ...detail,
          ...thumbnail(row, adminId),
          source_url: "",
          aci_id: null,
        });
      }
    }
    const ranges = [...(document.querySelector("main") || document.body).innerText.matchAll(
      /\b(?:mostrando\s+)?\d+\s*(?:a|[-–])\s*\d+\s+de\s+(\d+)(?=\s|$)|\btotal\s*(?:de\s+(?:registros|resultados|santos|evangelios))?\s*:\s*(\d+)(?=\s|$)|\b(\d+)\s+resultados?\s+en\s+total\b/gi,
    )];
    const totals = [...new Set(ranges.map((match) => Number(match[1] || match[2] || match[3])))];
    const busy = [...document.querySelectorAll('main[aria-busy="true"],main [aria-busy="true"],main [role="progressbar"]')]
      .some(node => node.getClientRects().length > 0);
    return { rows: [...new Map(rows.map((row) => [row.admin_id, row])).values()], busy,
      total: totals.length === 1 ? totals[0] : null };
  }, { kind, pathPattern: recordPath(kind), previews });
}

async function dumpDebug(page, debugDir, label) {
  await mkdir(debugDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await page.screenshot({ path: path.join(debugDir, `panel-index-${label}-${stamp}.png`), fullPage: true }).catch(() => {});
  const html = await page.content().catch(() => "");
  if (html) {
    const redacted = html
      .replace(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g, "***")
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "***@***");
    await writeFile(path.join(debugDir, `panel-index-${label}-${stamp}.html`), redacted, "utf8").catch(() => {});
  }
}

function buildPayload({ evangelios, santos, source, coverage, errors = [] }) {
  return {
    schema_version: "panel.index.v1",
    generated_at: nowIso(),
    timezone: TIMEZONE,
    source,
    evangelios,
    santos,
    ...(coverage ? { coverage } : {}),
    summary: {
      evangelios: evangelios.length,
      santos: santos.length,
      errors,
    },
  };
}

export async function readCatalogues(page, urls, maxItems, onError = () => {}, attempts = 1) {
  const records = {};
  const coverage = {};
  const errors = [];
  for (const kind of ["evangelios", "santos"]) {
    let result;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const current = await extractListFromPage(page, urls[kind], kind, maxItems);
      if (!result || current.coverage.complete || current.items.length >= result.items.length) result = current;
      if (!/^(?:http_(?:429|5\d\d)|request_timeout|read_failed)$/.test(current.error || "")) break;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
    records[kind] = result.items;
    coverage[kind] = result.coverage;
    if (result.error) {
      errors.push(`${kind}:${result.error}`);
      await onError(kind);
    }
  }
  return buildPayload({ ...records, source: "panel-readonly-playwright", coverage, errors });
}

// Only follow detail links observed in this catalogue, never an edit form or a media URL.
export async function readPreviewDetails(page, inventory, paths, budgetMs = 65_000) {
  const deadline = Date.now() + budgetMs;
  const records = new Map();
  for (const kind of ["evangelios", "santos"]) {
    for (const row of inventory[kind]) {
      const expected = `/espiritualidad/${kind}/${row.admin_id}`;
      if (row.detail_path === expected && new RegExp(`^(?:${RECORD_ID})$`, "i").test(String(row.admin_id))) {
        records.set(expected, row);
      }
    }
  }
  for (const path of new Set(paths.slice(0, 21))) {
    const row = records.get(path);
    if (!row || row.content_hash) continue;
    if (Date.now() >= deadline || page.isClosed()) break;
    const url = ADMIN_ORIGIN + path;
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded",
        timeout: Math.max(1, Math.min(6500, deadline - Date.now())) });
      if (!response?.ok() || page.url() !== url) {
        row.preview_status = "detalle";
        if (page.url() !== url || [401,403,429].includes(response?.status())) break;
        continue;
      }
      const handle = await page.waitForFunction(({ url, title }) => {
        if (location.href !== url) return { preview_status: "detalle" };
        const norm = text => String(text || "").trim().replace(/\s+/g, " ").toLowerCase();
        const photos = [...document.querySelectorAll("main figure img")].filter(img =>
          !img.closest("header,nav,aside,footer") && img.getClientRects().length &&
          img.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          norm(title) && norm(img.alt).includes(norm(title)) &&
          norm(img.closest("figure").parentElement.innerText).includes(norm(title)));
        if (!photos.length || !photos.every(img => img.complete && img.naturalWidth)) return false;
        if (new Set(photos.map(img => img.currentSrc || img.src)).size !== 1) return { preview_status: "varias" };
        const photo = photos[0];
        if (photo.naturalWidth < 100 || photo.naturalHeight < 60) return { preview_status: "pequena" };
        const canvas = document.createElement("canvas");
        const scale = Math.min(320 / photo.naturalWidth, 200 / photo.naturalHeight, 1);
        canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
        canvas.getContext("2d").drawImage(photo, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.75, 0.55, 0.35]) {
          const preview = canvas.toDataURL("image/jpeg", quality);
          if (preview.length <= 48000 && preview.startsWith("data:image/jpeg;base64,")) {
            // Scope to the approved picture and its editorial text, not the dashboard shell.
            const figure = photo.closest("figure");
            const scope = figure.closest("article") || figure.parentElement;
            const copy = scope.cloneNode(true);
            for (const n of copy.querySelectorAll("script,style,nav,aside,footer,button,time,[hidden],[role=status]")) n.remove();
            const content = copy.textContent.normalize("NFC").replace(/\s+/g," ").trim();
            return {preview,content};
          }
        }
        return { preview_status: "tamano" };
      }, { url, title: row.title || row.name }, { polling: 150, timeout: Math.max(1, Math.min(4200, deadline - Date.now())) });
      const result = await handle.jsonValue();
      await handle.dispose();
      if (page.url() !== url) break;
      // Keep only a digest of visible editorial text, never export the page.
      const {content} = result;
      delete result.content;
      if (content) row.content_hash = createHash("sha256").update(content).digest("hex");
      Object.assign(row, result);
      if (row.preview) delete row.preview_status;
    } catch (error) {
      row.preview_status = error.name === "TimeoutError" ? "espera" : "conversion";
      if (page.url() !== url) break;
    }
  }
}

export async function readDeclaredBooks(page, payload, origin = ADMIN_ORIGIN) {
  const books = "Mateo|Marcos|Lucas|Juan";
  const declaration = new RegExp(`^Del santo Evangelio según\\s+San (${books})$`, "i");
  const candidates = payload.evangelios.filter(row => !row.reference && row.detail_path);
  if (candidates.length > 8) return;
  for (const row of candidates) {
    const url = origin + row.detail_path;
    if (!new RegExp(recordPath("evangelios"), "i").test(row.detail_path)
      || row.detail_path !== `/espiritualidad/evangelios/${row.admin_id}`) continue;
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 7000 });
      if (!response?.ok() || page.url() !== url) continue;
      await page.getByRole("heading", { name: /^evangelio$/i })
        .waitFor({ state: "visible", timeout: 4000 });
      const { labels, citations } = await page.evaluate(pattern => {
        const lines = (document.querySelector("main") || document.body).innerText.split(/\r?\n/)
          .map(line => line.replace(/\s+/g, " ").trim());
        return {
          labels: lines.filter(value => new RegExp(pattern, "i").test(value)),
          citations: lines.filter(value => /^cita(?: b[ií]blica)?\s*:/i.test(value))
            .map(value => value.replace(/^cita(?: b[ií]blica)?\s*:\s*/i, "")),
        };
      }, declaration.source);
      if (labels.length !== 1 || citations.length > 1) continue;
      const book = labels[0].match(declaration)[1].toLowerCase();
      const value = citations[0];
      if (value && !/^(?:\.{3}|\u2026|-)$/.test(value)) {
        const named = value.match(/^(?:San )?(Mateo|Marcos|Lucas|Juan|Mt|Mc|Lc|Jn)\s*(\d+,\s*\d.*)$/i);
        const code = { mateo: "mt", marcos: "mc", lucas: "lc", juan: "jn" }[book];
        if (named && ![book, code].includes(named[1].toLowerCase())) continue;
        if (!named && !/^\d+,\s*\d/.test(value)) continue;
        row.reference = named ? value : book + " " + value;
      }
      row.declared_book = book;
    } catch {
      // A failed detail read leaves the identity unknown, not absent.
    }
  }
}

async function fromFixtures(args) {
  const evangeliosHtml = args.fixtureEvangeliosHtml
    ? await readFile(args.fixtureEvangeliosHtml, "utf8")
    : "";
  const santosHtml = args.fixtureSantosHtml
    ? await readFile(args.fixtureSantosHtml, "utf8")
    : "";
  return buildPayload({
    evangelios: parseEvangeliosHtml(evangeliosHtml, args.maxItems),
    santos: parseSantosHtml(santosHtml, args.maxItems),
    source: "fixtures",
  });
}

export async function readPanelIndex(page, args) {
  const payload = await readCatalogues(page, { evangelios: EVANGELIOS_URL, santos: SANTOS_URL }, args.maxItems,
    (kind) => args.debug ? dumpDebug(page, args.debugDir, kind).catch(() => {}) : undefined,
    args.readAttempts);
  if (payload.coverage.evangelios.complete) await readDeclaredBooks(page, payload);
  return payload;
}

async function fromPanel(args) {
  if (!args.manualLogin && (!process.env.DIOCESIS_USERNAME || !process.env.DIOCESIS_PASSWORD)) {
    throw new Error("Faltan variables de entorno: DIOCESIS_USERNAME, DIOCESIS_PASSWORD.");
  }
  const browser = await chromium.launch({ headless: !args.headed && !args.manualLogin,
    channel: process.env.ALARMA_CHROME_CHANNEL === "chrome" ? "chrome" : undefined });
  const context = await browser.newContext({
    locale: "es-CO",
    timezoneId: TIMEZONE,
    viewport: { width: 1400, height: 900 },
    serviceWorkers: "block",
  });
  let stage = "login";
  const loginEvents = new Set();
  await installReadonlyGuard(context, () => stage === "login" ? "login" : "read",
    (event) => loginEvents.add(event));
  const page = await context.newPage();
  try {
    if (args.manualLogin) {
      const { waitForManualLogin } = await import("./panel_manifest_probe.mjs");
      await waitForManualLogin(page);
    } else {
      await loginPanelReadonly(page, (event) => loginEvents.add(event));
    }
    stage = "read";
    return await readPanelIndex(page, args);
  } catch (error) {
    if (args.debug) {
      await dumpDebug(page, args.debugDir, "error");
      throw error;
    }
    const http = error?.message?.match(/^Formulario HTTP ([45][0-9]{2})$/)?.[1];
    const failure = http ? `http_${http}` : error?.name === "TimeoutError" ? "tiempo_agotado" : "error_de_lectura";
    const reason = stage === "login" ? [...loginEvents, failure].join(",") : failure;
    throw new Error(`Panel: ${stage} (${reason}).`);
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const useFixtures = Boolean(args.fixtureEvangeliosHtml || args.fixtureSantosHtml);
  const payload = useFixtures ? await fromFixtures(args) : await fromPanel(args);
  const encoded = `${JSON.stringify(payload, null, 2)}\n`;
  if (args.out) await writeFile(args.out, encoded, "utf8");
  else process.stdout.write(encoded);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
