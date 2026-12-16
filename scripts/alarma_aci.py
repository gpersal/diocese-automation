"""Read the verified legacy monthly calendar, without downloading biographies."""

import argparse
from collections import defaultdict
from datetime import date
from html.parser import HTMLParser
import json
from pathlib import Path
import ssl
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin
from urllib.request import Request, urlopen

from fase1_santos import ACI_BASE_URL, certifi, month_url, parse_month_saints


class Pagination(HTMLParser):
    def __init__(self, base):
        super().__init__()
        self.base = base
        self.pages = {1}

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        href = attributes.get("href")
        if tag not in ("a", "link") or not href:
            return
        target = urljoin(self.base, href)
        prefix = self.base + "?page="
        if target.startswith(prefix) and target[len(prefix):].isascii() and target[len(prefix):].isdigit():
            self.pages.add(int(target[len(prefix):]))
        elif "next" in (attributes.get("rel") or "").lower().split():
            raise ValueError("aci_paginacion_incompleta")


def download(url):
    request = Request(url, headers={"User-Agent": "diocese-automation/1.0", "Accept": "text/html"})
    context = ssl.create_default_context(cafile=certifi.where()) if certifi is not None else None
    with urlopen(request, timeout=18, context=context) as response:
        if response.geturl() != url or response.headers.get_content_type() != "text/html":
            raise ValueError("aci_redireccion_o_formato")
        return response.read().decode("utf-8")


def read_month(first, get=download):
    base = month_url(first.month)
    days = defaultdict(dict)
    visited, advertised = set(), {1}
    while advertised - visited:
        page = min(advertised - visited)
        if page < 1 or page > 10 or page != len(visited) + 1:
            raise ValueError("aci_paginacion_incompleta")
        if page > 1:
            time.sleep(1)
        html = get(base if page == 1 else month_url(first.month, page))
        links = Pagination(base)
        links.feed(html)
        advertised.update(links.pages)
        parsed = parse_month_saints(html)
        if not parsed or any(row.feast_month != first.month or not 1 <= row.feast_day <= 31
                             or not row.source_url.startswith(ACI_BASE_URL + "/santo/") for row in parsed):
            raise ValueError("aci_listado_no_reconocido")
        for row in parsed:
            candidate = {"name": row.name, "source": row.source_url, "aci_id": row.aci_id}
            days[row.feast_day][(row.aci_id, row.name)] = candidate
        visited.add(page)
    return {day: list(rows.values()) for day, rows in days.items()}


def collect(dates, fetch=read_month):
    months = {}
    results = []
    for value in dates:
        day = date.fromisoformat(value)
        key = day.replace(day=1)
        if key not in months:
            for attempt in range(1, 4):
                try:
                    months[key] = fetch(key), "", attempt
                    break
                except HTTPError as error:
                    reason = f"http_{error.code}"
                    transient = error.code in (408, 429, 500, 502, 503, 504)
                except (TimeoutError, ConnectionError, URLError) as error:
                    reason = "aci_error_de_red"
                    transient = isinstance(getattr(error, "reason", error), (TimeoutError, ConnectionError))
                except (ValueError, OSError) as error:
                    reason = str(error) if str(error).startswith("aci_") else "aci_formato_no_verificado"
                    transient = False
                months[key] = {}, reason, attempt
                if not transient or attempt == 3:
                    break
                time.sleep(attempt * 2)
        listings, reason, attempts = months[key]
        candidates = listings.get(day.day, [])
        results.append(dict(date=value, status="verificado" if candidates else "sin_verificar",
                            reason=reason or ("aci_fecha_sin_cobertura" if not candidates else ""),
                            source=month_url(day.month), attempts=attempts, candidates=candidates))
    return results


def fallback_dates(dates, ordo):
    from alarma_operativa import by_date
    from alarma_ordo import reading, saint_observance

    indexed = by_date(ordo)
    return [day for day in dates if saint_observance(reading(indexed[day], day)[2]) != "verificado"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("dates", nargs="+")
    parser.add_argument("--ordo", type=Path)
    args = parser.parse_args()
    if args.ordo:
        from alarma_operativa import load
        args.dates = fallback_dates(args.dates, load(args.ordo))
    args.output.write_text(json.dumps({"items": collect(args.dates)}, ensure_ascii=False), encoding="utf-8")
