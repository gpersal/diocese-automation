import { checkpoint } from "./checkpoint.mjs";
import { calendar, expectations, windowFor } from "./calendar.mjs";
import { report } from "./comparison.mjs";

export async function browserUsage(binding) {
  try {
    const { usedBrowserTimeSeconds, activeSessions } = await binding.limits();
    return { seconds: Number.isFinite(usedBrowserTimeSeconds) && usedBrowserTimeSeconds >= 0 ? usedBrowserTimeSeconds : null,
      active: Array.isArray(activeSessions) ? activeSessions.length : null };
  } catch { return { seconds: null, active: null }; }
}

// A single non-replaying step, including the public sources and every panel read.
export async function weekly(step, timestamp, { binding, ordo, aci, panel }) {
  const { base, dates } = windowFor(timestamp);
  const result = await checkpoint(step, "Semana por buscadores", "semana", async () => {
    const before = await browserUsage(binding);
    if (before.active !== 0 || before.seconds === null || before.seconds > 450)
      return { reason: "cuota_no_acreditada", before };
    const source = await ordo(binding, dates);
    const days = calendar(dates, source);
    const fallback = days.filter(day => day.saintSource === "aci").map(day => day.date);
    const saints = await aci(fallback);
    const expected = expectations(days, saints);
    const remaining = await browserUsage(binding);
    const budget = Math.min(180_000, (600 - remaining.seconds - 20) * 1000);
    const read = !expected.some(day => day.citation) ? { reason: "sin_citas" } :
      remaining.seconds === null || budget < 60_000 ? { reason: "cuota_panel_insuficiente" } :
      await panel(expected, budget);
    const after = await browserUsage(binding);
    return { ...report(base, expected, read, { ordo: source.ms, aci: saints.ms, panel: read.ms }),
      usage: { before, afterOrdo: remaining, after }, searches: read.searches };
  });
  return { base, status: "incompleto", ...result, mode: "solo_busquedas" };
}
