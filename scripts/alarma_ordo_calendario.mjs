import { rename, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { collect } from "./alarma_ordo_lector.mjs";
export * from "./alarma_ordo_lector.mjs";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import("playwright");
  const [output, ...args] = process.argv.slice(2);
  const exportMode = args[0] === "--export";
  const dates = exportMode ? args.slice(1) : args;
  if (!output || !dates.length || dates.some(value => !/^\d{4}-\d{2}-\d{2}$/.test(value)
    || new Date(value + "T12:00:00Z").toJSON()?.slice(0, 10) !== value) || new Set(dates).size !== dates.length) {
    throw new Error("Se espera un archivo de salida y fechas civiles ISO únicas.");
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale: "es-CO", timezoneId: "America/Bogota", serviceWorkers: "block" });
    page.setDefaultTimeout(6500);
    let latest;
    const write = async payload => {
      await writeFile(output + ".tmp", JSON.stringify(payload), { mode: 0o600 });
      await rename(output + ".tmp", output);
    };
    await collect(page, dates, async payload => {
      latest = payload;
      if (!exportMode) await write(payload);
    });
    if (exportMode) {
      if (latest?.items?.length !== dates.length || !latest.items.some(row => row.citation)) {
        throw new Error("No se generaron citas; no se reemplaza el archivo anterior.");
      }
      await write({ schema_version: "ordo.referencias.v1", generated_at: new Date().toISOString(), items: latest.items });
    }
  } finally {
    await browser.close();
  }
}
