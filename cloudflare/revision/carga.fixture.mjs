// Offline only: generate the large week on an empty, local Chromium page.
import { createHash } from "node:crypto";
import { bogota } from "./revision.mjs";

export async function loadWeek(page, now = new Date()) {
  if (page.url() !== "about:blank") throw Error("Se requiere una página local vacía");
  const images = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 200;
    const ctx = canvas.getContext("2d");
    const frame = ctx.createImageData(320, 200);
    let seed = 531;
    return Array.from({ length: 19 }, (_, index) => {
      const noise = Float32Array.from({ length: 64000 }, () => {
        seed = seed * 16807 % 2147483647;
        return seed / 2147483647 - 0.5;
      });
      // Use valid JPEGs near the per-image limit, not padding or external images.
      let low = 0, high = 375, image = "";
      for (let n = 0; n < 10; n++) {
        const gain = (low + high) / 2;
        for (let i = 0; i < noise.length; i++) {
          const v = 125 + noise[i] * gain;
          frame.data[4*i] = v + 16;
          frame.data[4*i+1] = v;
          frame.data[4*i+2] = v + 22;
          frame.data[4*i+3] = 255;
        }
        ctx.putImageData(frame, 0, 0);
        ctx.fillStyle = "#fff";
        ctx.font = "24px Georgia";
        ctx.fillText("PRUEBA " + (index + 1), 48, 100);
        const jpeg = canvas.toDataURL("image/jpeg", 0.75);
        if (jpeg.length > 46800) high = gain;
        else { image = jpeg; low = gain; }
      }
      return image;
    });
  });
  const base = bogota(now);
  const key = value => createHash("sha256").update(value).digest("hex");
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.parse(base) + (i + 1) * 86400000).toISOString().slice(0, 10);
    return {
      date, title: "PRUEBA · Fecha ficticia " + (i+1), color: "Morado", season: "Adviento",
      author: "Ejemplo", reflection: "Reflexión del día:", mass: "misa_unica",
      citation: "Lc 1,26-38", passage: "lc1,26-38", seasonal: false,
      calendar: { status: "faltante", day_observed: false, gospel: [], saint: [] },
      reasons: [], saints: [],
      saint: { key: key("s" + date), name: "Ficha ficticia " + (i+1), image: images.shift() },
      options: Array.from({ length: i < 5 ? 2 : 1 }, (_, j) => ({
        key: key("g" + date + j), name: "Ejemplo " + (j+1), image: images.shift(),
        literal: true, reference: j ? "Lucas 1,26-38" : "Lucas 1, 26-38",
      })),
    };
  });
  return { base, run: String(now.getTime()), days };
}
