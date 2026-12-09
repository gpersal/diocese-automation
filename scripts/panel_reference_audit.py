#!/usr/bin/env python3
"""Emit aggregate catalogue citation diagnostics without logging records."""

import argparse
from collections import Counter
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("panel", type=Path)
    args = parser.parse_args()
    if not args.panel.is_file():
        print("No se generó el inventario privado de Evangelios.")
        return
    print("\n## Diagnóstico de citas en el catálogo de Evangelios\n")
    for key, count in sorted(audit(load_json(args.panel)).items()):
        print(f"- {key}: {count}")


if __name__ == "__main__":
    main()
