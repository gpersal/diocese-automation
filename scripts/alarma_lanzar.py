"""Obtain the Ordo in Browser Run from the current hosted Actions job."""

import argparse
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from zoneinfo import ZoneInfo

from alarma_operativa import by_date, load, window
from alarma_ordo import reading, valid_heading
from alarma_ordo_fuente import SCHEMA, capture_time

ROOT = Path(__file__).resolve().parents[1]
BOGOTA = ZoneInfo("America/Bogota")


def week(now):
    return window(now.astimezone(BOGOTA).date().isoformat())


def failure(day, reason, attempts=0):
    return dict(date=day, status="sin_verificar", reason=reason, attempts=attempts)


def clean(rows, day, now, *, reused=False):
    """Project only public calendar fields, both before transmission and on receipt."""
    row = rows[0] if len(rows) == 1 else {}
    # Older deliveries can contain a literal placeholder above Misa.
    if isinstance(row.get("celebration"), str) and row["celebration"].strip().casefold() == "null":
        row = {**row, "celebration": row.get("heading")}
        rows = [row]
    attempts = row.get("attempts")
    attempts = attempts if type(attempts) is int and 0 <= attempts <= 2 else 0
    citation, reason, evidence = reading(rows, day)
    if not evidence:
        return failure(day, reason, attempts)
    if not valid_heading(day, row.get("heading")) or not all(
            re.fullmatch(r"[\w .,:;()/'\u2019\u2013\u2014-]{1,220}",
                         re.sub(r"(?<=\d)°(?=\s|$)", "º", row[key]))
            for key in ("heading", "celebration")):
        return failure(day, "ordo_encabezado_no_confirmado", attempts)
    taken = capture_time(row["extracted_at"])
    if (not now - timedelta(hours=3 if reused else 1) <= taken <= now + timedelta(minutes=5)
            or reused and taken.astimezone(BOGOTA).date() != now.astimezone(BOGOTA).date()):
        return failure(day, "ordo_captura_fuera_de_vigencia", attempts)
    if not citation and reason != "ordo_cita_o_variante_no_verificada":
        return failure(day, reason, attempts)
    result = {key: row[key] for key in (
        "date", "heading", "celebration", "edition", "valid_from", "valid_to",
        "source", "detail", "scope", "extracted_at",
    )}
    season, headings = row.get("season"), row.get("season_headings")
    if isinstance(season, str) and len(season) <= 60:
        result["season"] = season
    if isinstance(headings, list) and len(headings) <= 7 and all(
            isinstance(h, str) and 0 < len(h) <= 220 for h in headings):
        result["season_headings"] = headings
    for field in ("reading_view", "reading_form", "mass"):
        if field in evidence:
            result[field] = evidence[field]
    if evidence.get("reading_view") or evidence.get("reading_form"):
        result["summary_citation"] = row["summary_citation"]
    return result | {"citation": row["citation"].strip() if citation else "", "attempts": attempts,
                     "variant": row["variant"] if citation else "sin_verificar", "acquisition": "browser_run"}


def prepare(data, now, *, reused=()):
    indexed = by_date(data)
    reason = data.get("reason")
    if not isinstance(reason, str) or not re.fullmatch(r"browser_run_[a-z0-9_]+|cloudflare_desafio", reason):
        reason = "ordo_fecha_sin_cobertura"
    attempts = data.get("attempts")
    attempts = attempts if type(attempts) is int and attempts in (0, 1, 2) else 1
    usage = data.get("usage")
    metrics = []
    for sample in usage[:attempts] if isinstance(usage, list) else []:
        if not isinstance(sample, dict):
            continue
        ms, close = sample.get("ms"), sample.get("close")
        metrics.append(dict(ms=ms if type(ms) is int and 0 <= ms < 10**9 else None,
                            close=close if close in ("closed", "closing", "no_encontrada", "sin_referencia",
                                                      "sin_respuesta", "sin_confirmar") else "sin_confirmar"))
    return dict(schema_version=SCHEMA, generated_at=now.isoformat(), browser_attempts=attempts, browser_usage=metrics,
                items=[clean(indexed[day], day, now, reused=day in reused) if indexed[day] else failure(day, reason, attempts)
                       for day in week(now)])


def collect(now, run=subprocess.run):
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder) / "ordo.json"
        env = {k: os.environ[k] for k in ("PATH", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_BROWSER_RUN_TOKEN")
               if k in os.environ}
        try:
            run(["node", "scripts/alarma_browser_run.mjs", str(output), *week(now)],
                cwd=ROOT, env=env, timeout=190, check=True)
            data = load(output) or {"reason": "browser_run_formato_invalido"}
        except subprocess.TimeoutExpired:
            data = {"reason": "browser_run_tiempo_agotado"}
        except (subprocess.CalledProcessError, OSError):
            data = {"reason": "browser_run_no_disponible"}
        return prepare(data, now)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted":
        parser.error("La adquisición requiere un runner alojado por GitHub.")
    now = datetime.now(timezone.utc)
    # A browser session may cross midnight before the panel is opened.
    if os.environ.get("GITHUB_ENV"):
        with Path(os.environ["GITHUB_ENV"]).open("a", encoding="utf-8") as env:
            env.write(f"ALARMA_AS_OF={now.astimezone(BOGOTA).date().isoformat()}\n")
    data = collect(now)
    usage = data.pop("browser_usage", [])
    args.output.write_text(json.dumps(data), encoding="utf-8")
    lines = ["### Ordo en Cloudflare",
             f"- Intentos de API: {data['browser_attempts']}. Citas verificadas: "
             f"{sum(bool(r.get('citation')) for r in data['items'])}/7."]
    if not data["browser_attempts"]:
        lines.append("- Configuración de Browser Run incompleta. No se inició la consulta.")
    for i, sample in enumerate(usage, 1):
        duration = f"{sample['ms'] / 1000:.3f} s" if sample["ms"] is not None else "sin medición"
        lines.append(f"- Intento {i}: navegador hasta la respuesta: {duration}; cierre: {sample['close']}.")
    summary = "\n".join(lines) + "\n\n"
    print(summary, end="")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as out:
            out.write(summary)


if __name__ == "__main__":
    main()
