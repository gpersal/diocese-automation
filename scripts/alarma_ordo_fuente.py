"""Load a citation-only export from a CEC or diocese-approved HTTPS origin."""

import argparse
from datetime import datetime, timedelta, timezone
from pathlib import Path
import json
import socket
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from alarma_operativa import by_date, window
from alarma_ordo import reading

SCHEMA = "ordo.referencias.v1"
MAX_BYTES = 2_000_000


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def download(url):
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or parsed.username or parsed.password or parsed.fragment or parsed.query
            or parsed.port not in (None, 443)
            or not any(parsed.hostname == domain or (parsed.hostname or "").endswith("." + domain)
                       for domain in ("cec.org.co", "diocesisdeneiva.org"))):
        raise ValueError("ordo_canal_no_autorizado")
    request = Request(url, headers={"Accept": "application/json", "User-Agent": "diocese-automation/1.0"})
    with build_opener(NoRedirect).open(request, timeout=15) as response:
        if response.headers.get_content_type() != "application/json":
            raise ValueError("ordo_canal_formato_no_verificado")
        raw = response.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError("ordo_canal_archivo_demasiado_grande")
        return json.loads(raw)


def capture_time(value):
    try:
        result = datetime.fromisoformat(value)
        return result if result.utcoffset() is not None else None
    except (TypeError, ValueError):
        return None


def select(payload, dates, now):
    received = capture_time(payload.get("generated_at")) if isinstance(payload, dict) else None
    if not received or payload.get("schema_version") != SCHEMA or not isinstance(payload.get("items"), list):
        raise ValueError("ordo_canal_formato_no_verificado")
    if not now - timedelta(days=8) <= received <= now + timedelta(minutes=5):
        raise ValueError("ordo_canal_archivo_fuera_de_vigencia")
    expected = by_date(payload)
    for day in dates:
        rows = expected[day]
        citation, reason, evidence = reading(rows, day)
        captured = capture_time(evidence.get("extracted_at"))
        if citation and not received - timedelta(days=8) <= captured <= received + timedelta(minutes=5):
            reason = "ordo_canal_fila_fuera_de_vigencia"
        if reason:
            yield dict(date=day, status="sin_verificar", reason=reason)
        else:
            # Do not copy arbitrary fields (for example a full gospel text).
            row = rows[0]
            verified = {key: row[key] for key in (
                "date", "citation", "scope", "edition", "valid_from", "valid_to",
                "celebration", "variant", "extracted_at", "source", "detail",
            )}
            if evidence.get("celebration_choice"):
                verified.update(heading=row["heading"], season=row["season"])
            for field in ("reading_view", "reading_form", "mass"):
                if field in evidence:
                    verified[field] = evidence[field]
            if evidence.get("reading_view") or evidence.get("reading_form"):
                verified["summary_citation"] = row["summary_citation"]
            yield verified | {"acquisition": "archivo_autorizado"}


def acquire(url, dates, *, get=download, now=None, sleep=time.sleep):
    now = now or datetime.now(timezone.utc)
    for attempt in range(1, 4):
        transient = False
        try:
            return [row | {"attempts": attempt} for row in select(get(url), dates, now)]
        except HTTPError as error:
            reason = "ordo_canal_http_" + str(error.code)
            transient = error.code in (408, 429, 500, 502, 503, 504)
        except (OSError, URLError) as error:
            reason = "ordo_canal_error_de_red"
            transient = isinstance(getattr(error, "reason", error), (socket.timeout, ConnectionError))
        except (ValueError, TypeError, OverflowError) as error:
            reason = str(error) if str(error).startswith("ordo_canal_") else "ordo_canal_formato_no_verificado"
        if not transient or attempt == 3:
            return [dict(date=day, status="sin_verificar", reason=reason, attempts=attempt) for day in dates]
        sleep(attempt * 2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--as-of", required=True)
    args = parser.parse_args()
    from os import environ
    args.output.write_text(json.dumps(
        {"items": acquire(environ["ORDO_REFERENCIAS_URL"], window(args.as_of))}, ensure_ascii=False
    ), encoding="utf-8")
