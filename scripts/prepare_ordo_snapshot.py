#!/usr/bin/env python3
"""Prepare a date-bound, citations-only snapshot from a local Ordo UI export."""

import argparse
from datetime import date, datetime, timedelta
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from alarma_fuentes import ORDO_OFFICIAL, ordo_citation, readings_by_date
from panel_catalog_match import reference_key


BOGOTA = ZoneInfo("America/Bogota")


def make_snapshot(payload, as_of, days):
    if payload.get("source") != "ordo-ui-playwright":
        raise ValueError("La entrada no es una exportacion de la interfaz del Ordo.")
    readings = readings_by_date(payload)
    items = []
    for offset in range(1, days + 1):
        date = (as_of + timedelta(days=offset)).isoformat()
        citation = ordo_citation(readings.get(date, []))
        if not reference_key(citation):
            raise ValueError(f"Cita ausente, duplicada o invalida para {date}.")
        items.append({"date": date, "sections": {"Evangelio": citation}})
    return {"source": ORDO_OFFICIAL, "verified_on": as_of.isoformat(), "items": items}


def validate_snapshot(payload, as_of, days):
    if not isinstance(payload, dict) or payload.get("source") != ORDO_OFFICIAL:
        raise ValueError("El respaldo no identifica la fuente oficial del Ordo.")
    if payload.get("verified_on") != as_of.isoformat():
        raise ValueError("La fecha del respaldo no coincide con la corrida.")
    rows = payload.get("items")
    if not isinstance(rows, list):
        raise ValueError("El respaldo no contiene una lista de fechas.")
    canonical = make_snapshot({"source": "ordo-ui-playwright", "items": rows}, as_of, days)
    if payload != canonical:
        raise ValueError("El respaldo debe contener solo las citas de la ventana solicitada.")
    return canonical


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--days", type=int, choices=range(1, 8), default=3)
    parser.add_argument("--validate-for", type=date.fromisoformat,
                        help="Validate a prepared snapshot for the supplied Bogota run date.")
    args = parser.parse_args()
    try:
        if args.validate_for:
            payload = json.loads(args.input.read_text(encoding="utf-8"))
            validate_snapshot(payload, args.validate_for, args.days)
            return
        as_of = datetime.now(BOGOTA).date()
        if datetime.fromtimestamp(args.input.stat().st_mtime, BOGOTA).date() != as_of:
            raise ValueError("Usa una exportacion local generada hoy (hora de Bogota).")
        payload = json.loads(args.input.read_text(encoding="utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("La exportacion debe ser un objeto JSON.")
        print(json.dumps(make_snapshot(payload, as_of, args.days), ensure_ascii=False))
    except (OSError, ValueError) as exc:
        parser.exit(1, f"No se preparo el respaldo: {exc}\n")


if __name__ == "__main__":
    main()
