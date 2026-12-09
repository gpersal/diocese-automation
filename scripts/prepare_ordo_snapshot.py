#!/usr/bin/env python3
"""Prepare a date-bound, citations-only snapshot from a local Ordo UI export."""

import argparse
from datetime import datetime, timedelta
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from alarma_dios_hoy import ORDO_OFFICIAL, ordo_citation, readings_by_date, reference_key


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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--days", type=int, choices=range(1, 8), default=3)
    args = parser.parse_args()
    try:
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
