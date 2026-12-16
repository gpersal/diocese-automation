"""Check the forward Gospel window without a panel, mail or manual snapshot."""

import argparse
from datetime import date, timedelta
from html import escape
import json
import os
from pathlib import Path

from alarma_fuentes import ORDO_OFFICIAL, gospel_reference, readings_by_date


def load_source(path, expected_source):
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}, "sin salida"
    except (OSError, ValueError):
        return {}, "salida ilegible"
    if (not isinstance(payload, dict) or payload.get("source") != expected_source
            or not isinstance(payload.get("items"), list)):
        return {}, "salida no valida"
    return payload, f'{len(payload["items"])} entradas recibidas'


def check_window(base, days, ordo, cec):
    live_by_date, cec_by_date = readings_by_date(ordo), readings_by_date(cec)
    rows = []
    for offset in range(1, days + 1):
        day = (base + timedelta(days=offset)).isoformat()
        citation, source, reason, evidence = gospel_reference(
            live_by_date[day], [], cec_by_date[day], cec.get("source"), cec.get("rss"), base.isoformat()
        )
        url = (evidence or {}).get("cec_article", ORDO_OFFICIAL) if citation else None
        rows.append((day, citation, source, reason, url))
    return rows


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", required=True, type=date.fromisoformat)
    parser.add_argument("--days", type=int, default=3, choices=range(1, 8))
    parser.add_argument("--ordo", required=True, type=Path)
    parser.add_argument("--cec", type=Path, help="Omit to check only live Ordo coverage.")
    args = parser.parse_args()
    ordo, ordo_status = load_source(args.ordo, "ordo-ui-playwright")
    cec, cec_status = load_source(args.cec, "cec") if args.cec else ({}, "no consultada")
    rows = check_window(args.as_of, args.days, ordo, cec)
    verified = sum(bool(citation) for _, citation, _, _, _ in rows)
    lines = [
        f"### Cobertura anticipada: {verified}/{args.days} fechas verificadas",
        "",
        f"- Fecha de observacion (Bogota): {args.as_of.isoformat()}",
        f"- Ordo: {ordo_status}",
        f"- CEC: {cec_status}",
        "",
    ]
    for day, citation, source, reason, url in rows:
        if citation:
            lines.append(f'- {day}: <code>{escape(citation)}</code> '
                         f'(<a href="{escape(url, quote=True)}">{source}</a>)')
        else:
            lines.append(f"- {day}: sin verificar (`{reason}`)")
    result = "\n".join(lines) + "\n"
    print(result, end="")
    if summary := os.getenv("GITHUB_STEP_SUMMARY"):
        with Path(summary).open("a", encoding="utf-8") as file:
            file.write("\n" + result)
    return int(verified != args.days)


if __name__ == "__main__":
    raise SystemExit(run())
