"""Report which requested dates have an unambiguous candidate from the CEC."""

import argparse
from collections import defaultdict
from datetime import date, timedelta
import json
import os
from pathlib import Path

from cec_evangelio_scraper import article_url
from panel_catalog_match import reference_key


def count_candidates(payload, base, days):
    if payload.get("source") != "cec":
        return 0
    window = {(base + timedelta(days=n)).isoformat() for n in range(1, days + 1)}
    by_date = defaultdict(list)
    for row in payload.get("items", []):
        if isinstance(row, dict) and isinstance(row.get("date"), str) and row["date"] in window:
            by_date[row["date"]].append(row)
    return sum(
        len(rows) == 1 and bool(article_url(rows[0].get("link")) and reference_key(rows[0].get("citation_raw")))
        for rows in by_date.values()
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument("--as-of", required=True, type=date.fromisoformat)
    parser.add_argument("--days", required=True, type=int, choices=range(1, 8))
    args = parser.parse_args()
    payload = json.loads(args.path.read_text(encoding="utf-8"))
    count = count_candidates(payload, args.as_of, args.days)
    line = f"- CEC: {count} de {args.days} fechas con cita candidata; requiere cotejo."
    print(line)
    if summary := os.getenv("GITHUB_STEP_SUMMARY"):
        with Path(summary).open("a", encoding="utf-8") as file:
            print(line, file=file)
    if output := os.getenv("GITHUB_OUTPUT"):
        with Path(output).open("a", encoding="utf-8") as file:
            print(f"fechas_candidatas={count}", file=file)


if __name__ == "__main__":
    main()
