#!/usr/bin/env python3
"""Emit aggregate catalogue citation diagnostics without logging records."""

import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re

from panel_catalog_match import BOOK_PATTERN, panel_reference_key
from validate_artifacts import load_json


REFERENCE_HEAD = re.compile(rf"^(?:san\s+)?(?:{BOOK_PATTERN})\s*\d+\s*(?P<sep>[:,.])", re.I)
ALTERNATIVES = re.compile(r"\s+(?:o|u)\s+|/|\bforma (?:larga|breve)\b", re.I)
VERSES_LETTERS = re.compile(r"\d+[a-z]\b", re.I)
TRAILING_LABEL = re.compile(r"\s+[-\u2013\u2014]\s+[^\W\d_]", re.UNICODE)


def citation_bucket(value):
    if not isinstance(value, str) or not value.strip():
        return "cita_no_extraida"
    citation = value.strip()
    if panel_reference_key(citation):
        return "cita_interpretable"
    if ALTERNATIVES.search(citation):
        return "variantes_o_barras"
    if TRAILING_LABEL.search(citation):
        return "rotulo_no_reconocido"
    head = REFERENCE_HEAD.match(citation)
    if not head:
        return "inicio_no_reconocido"
    if head["sep"] in ":.":
        return "separador_capitulo_no_admitido"
    if ";" in citation or "+" in citation or VERSES_LETTERS.search(citation):
        return "segmentos_o_literales_no_admitidos"
    return "sintaxis_no_reconocida"


def audit(panel):
    rows = panel.get("evangelios", [])
    counts = Counter(citation_bucket(row.get("reference")) for row in rows)
    counts["fichas_observadas"] = len(rows)
    counts["uuids_observados"] = sum(
        bool(isinstance(row.get("admin_id"), str)
             and re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", row["admin_id"], re.I))
        for row in rows
    )
    return counts


def write_private_review(panel, output):
    if os.environ.get("GITHUB_ACTIONS", "").lower() == "true":
        raise ValueError("El detalle privado no se puede generar en GitHub Actions.")
    rows = []
    for item in panel.get("evangelios", []):
        reason = citation_bucket(item.get("reference"))
        if reason != "cita_interpretable":
            rows.append({key: item.get(key) for key in ("admin_id", "title", "reference", "according_to")}
                        | {"reason": reason})
    docs = {"source": panel.get("source"), "generated_at": panel.get("generated_at"), "evangelios": rows}
    fd = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        json.dump(docs, handle, ensure_ascii=False, indent=2)
        handle.write("\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("panel", type=Path)
    parser.add_argument("--private-review", type=Path, help="Local-only JSON of unreadable catalogue citations.")
    args = parser.parse_args()
    if not args.panel.is_file():
        if args.private_review:
            parser.exit(1, "No existe el inventario de entrada.\n")
        print("No se generó el inventario privado de Evangelios.")
        return
    panel = load_json(args.panel)
    if args.private_review:
        try:
            write_private_review(panel, args.private_review)
        except ValueError as error:
            parser.exit(1, f"{error}\n")
        except OSError:
            parser.exit(1, "No se pudo crear un archivo privado nuevo en el destino.\n")
        return
    print("\n## Diagnóstico de citas en el catálogo de Evangelios\n")
    for key, count in sorted(audit(panel).items()):
        print(f"- {key}: {count}")


if __name__ == "__main__":
    main()
