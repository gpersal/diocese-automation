"""Produce a live public Ordo week before dispatching the read-only GitHub job."""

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
REPO = "gpersal/diocese-automation"
BRANCH = "codex/alarma-editorial"
WORKFLOW = "diocesis-panel-readonly-dry-run.yml"
BOGOTA = ZoneInfo("America/Bogota")


def week(now):
    return window(now.astimezone(BOGOTA).date().isoformat())


def failure(day, reason, attempts=0):
    return dict(date=day, status="sin_verificar", reason=reason, attempts=attempts)


def clean(rows, day, now):
    """Project only public calendar fields, both before transmission and on receipt."""
    row = rows[0] if len(rows) == 1 else {}
    attempts = row.get("attempts")
    attempts = attempts if type(attempts) is int and 0 <= attempts <= 2 else 0
    citation, reason, evidence = reading(rows, day)
    if not evidence:
        return failure(day, reason, attempts)
    if not valid_heading(day, row.get("heading")) or not all(
            re.fullmatch(r"[\w .,:;()/'\u2019\u2013\u2014-]{1,220}", row[key])
            for key in ("heading", "celebration")):
        return failure(day, "ordo_encabezado_no_confirmado", attempts)
    if not now - timedelta(hours=1) <= capture_time(row["extracted_at"]) <= now + timedelta(minutes=5):
        return failure(day, "ordo_captura_fuera_de_vigencia", attempts)
    if not citation and reason != "ordo_cita_o_variante_no_verificada":
        return failure(day, reason, attempts)
    result = {key: row[key] for key in (
        "date", "heading", "celebration", "edition", "valid_from", "valid_to",
        "source", "detail", "scope", "extracted_at",
    )}
    if evidence.get("reading_view"):
        result.update(reading_view=evidence["reading_view"], summary_citation=row["summary_citation"])
    return result | {"citation": row["citation"].strip() if citation else "", "attempts": attempts,
                     "variant": row["variant"] if citation else "sin_verificar", "acquisition": "lector_web_local"}


def prepare(rows, now, sha):
    indexed = by_date({"items": rows})
    return dict(schema_version=SCHEMA, generated_at=now.isoformat(), revision=sha,
                items=[clean(indexed[day], day, now) for day in week(now)])


def receive(body, now, sha):
    try:
        data = json.loads(body)
        generated = capture_time(data.get("generated_at")) if isinstance(data, dict) else None
        if (not generated or data.get("schema_version") != SCHEMA
                or not re.fullmatch("[a-f0-9]{40}", sha) or data.get("revision") != sha
                or not now - timedelta(hours=1) <= generated <= now + timedelta(minutes=5)
                or week(generated) != week(now) or not isinstance(data.get("items"), list)):
            raise ValueError
        return prepare(data["items"], now, sha)["items"]
    except (ValueError, TypeError, OverflowError, RecursionError):
        return [failure(day, "ordo_entrega_no_valida_o_caducada") for day in week(now)]


def collect(now, sha, run=subprocess.run):
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder) / "ordo.json"
        env = {k: os.environ[k] for k in ("PATH", "HOME", "TMPDIR", "PLAYWRIGHT_BROWSERS_PATH") if k in os.environ}
        try:
            run(["node", "scripts/alarma_ordo_calendario.mjs", str(output), *week(now)],
                cwd=ROOT, env=env, timeout=215, check=True)
            reason = "ordo_fecha_sin_cobertura"
        except subprocess.TimeoutExpired:
            reason = "tiempo_agotado"
        except (subprocess.CalledProcessError, OSError):
            reason = "ordo_navegador_no_disponible"
        rows = load(output).get("items", [])
        recorded = by_date({"items": rows})
        for day in week(now):
            if day not in recorded:
                rows.append(failure(day, reason, 1))
        return prepare(rows, now, sha)


def dispatch(payload, run=subprocess.run):
    # The dispatch is authenticated by gh. Never place the JSON on the command line.
    run(["gh", "workflow", "run", WORKFLOW, "--repo", REPO, "--ref", BRANCH, "--json"],
        input=json.dumps({"ordo_web": json.dumps(payload, ensure_ascii=False)}), text=True, check=True)


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--recibir", type=Path)
    mode.add_argument("--solo-local", action="store_true")
    mode.add_argument("--solo-resumen", action="store_true")
    args = parser.parse_args()
    now = datetime.now(timezone.utc)
    if args.recibir:
        rows = receive(os.environ.get("ORDO_WEB", ""), now, os.environ.get("GITHUB_SHA", ""))
        args.recibir.write_text(json.dumps({"items": rows}), encoding="utf-8")
        return
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    if args.solo_resumen:
        subprocess.run(["git", "diff", "--quiet", "HEAD", "--", "scripts", ".github/workflows"],
                       cwd=ROOT, check=True)
        head = subprocess.check_output(["gh", "api", f"repos/{REPO}/commits/{BRANCH}", "--jq", ".sha"],
                                       text=True).strip()
        if head != sha:
            parser.error("El productor y la rama de Actions no tienen la misma revision.")
    payload = collect(now, sha)
    for row in payload["items"]:
        print(row["date"], row.get("citation") or row.get("reason", "sin_verificar"),
              row.get("celebration", ""), flush=True)
    if args.solo_resumen:
        dispatch(payload)


if __name__ == "__main__":
    main()
