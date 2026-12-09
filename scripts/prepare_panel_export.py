#!/usr/bin/env python3
"""Reconcile two authorized CSV catalogue exports without printing their rows."""

import argparse
import csv
from datetime import datetime
import json
import os
from pathlib import Path
from zoneinfo import ZoneInfo

from panel_catalog_match import indexed, panel_reference_key, saint_key
from validate_artifacts import load_json, validate_value


BOGOTA = ZoneInfo("America/Bogota")
CONTRACT = Path(__file__).resolve().parents[1] / "docs/specs/contratos/panel_index.schema.json"
COLUMNS = {
    "evangelios": ("admin_id", "title", "reference", "according_to"),
    "santos": ("admin_id", "name"),
}


def read_catalogue(path, kind, total):
    fields = COLUMNS[kind]
    with path.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        if (not reader.fieldnames or len(set(reader.fieldnames)) != len(reader.fieldnames)
                or not set(fields).issubset(reader.fieldnames)):
            raise ValueError(f"{kind}: faltan columnas o hay encabezados repetidos.")
        rows = []
        for row in reader:
            if None in row or any(row[field] is None for field in fields):
                raise ValueError(f"{kind}: fila CSV incompleta o mal formada.")
            rows.append({field: row[field].strip() for field in fields})
    if len(rows) != total:
        raise ValueError(f"{kind}: el numero de filas no coincide con el total declarado.")
    identities = indexed(rows, "reference" if kind == "evangelios" else "name",
                         panel_reference_key if kind == "evangelios" else saint_key)
    if len({key for group in identities.values() for key in group}) != total:
        raise ValueError(f"{kind}: hay IDs repetidos o identidades no interpretables.")
    return rows


def prepare(sources, totals, exported_at):
    if exported_at.utcoffset() is None:
        raise ValueError("La fecha de exportacion debe incluir zona horaria.")
    if any(type(total) is not int or total < 0 for total in totals.values()):
        raise ValueError("Los totales declarados deben ser enteros no negativos.")
    rows = {kind: read_catalogue(sources[kind], kind, totals[kind]) for kind in COLUMNS}
    payload = {
        "schema_version": "panel.index.v1",
        "generated_at": exported_at.astimezone(BOGOTA).isoformat(),
        "timezone": "America/Bogota",
        "source": "panel_export_authorized",
        **rows,
        "coverage": {kind: {"complete": True, "expected_total": total, "reason": "declared_export_total_matched"}
                     for kind, total in totals.items()},
        "summary": {**totals, "errors": []},
    }
    schema = load_json(CONTRACT)
    if validate_value(value=payload, schema=schema, root_schema=schema, path="$"):
        raise ValueError("El indice no cumple panel.index.v1.")
    return payload


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for kind in COLUMNS:
        parser.add_argument(f"--{kind}", required=True, type=Path)
        parser.add_argument(f"--total-{kind}", required=True, type=int,
                            help="Total independiente declarado por quien administra el panel.")
    parser.add_argument("--exported-at", required=True, type=datetime.fromisoformat)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    try:
        now = datetime.now(BOGOTA)
        captured = args.exported_at
        if captured.utcoffset() is None or captured.astimezone(BOGOTA).date() != now.date() or captured > now:
            raise ValueError("Usa una exportacion de hoy en Bogota, con hora y zona horaria.")
        payload = prepare({kind: getattr(args, kind) for kind in COLUMNS},
                          {kind: getattr(args, f"total_{kind}") for kind in COLUMNS}, captured)
        with os.fdopen(os.open(args.out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600),
                       "w", encoding="utf-8") as output:
            json.dump(payload, output, ensure_ascii=False)
    except (ValueError, csv.Error) as exc:
        parser.exit(1, f"No se valido la exportacion: {exc}\n")
    except OSError:
        parser.exit(1, "No se pudo abrir la entrada o crear la salida privada sin sobrescribir.\n")
    print("Exportacion reconciliada; no se imprimieron fichas.")


if __name__ == "__main__":
    main()
