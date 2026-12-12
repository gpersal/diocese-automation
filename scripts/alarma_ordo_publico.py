"""Read only citation metadata from Recemos hoy's public Colombian calendar."""

import argparse
from datetime import date, timedelta
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import ssl
import time
from urllib.error import HTTPError, URLError
from urllib.request import HTTPSHandler, Request, build_opener

from alarma_operativa import window
from alarma_ordo import advent
from alarma_ordo_fuente import NoRedirect
from fase1_santos import certifi
from panel_catalog_match import normalize_text, reference_key

PUBLIC = "https://recemoshoy.com"
MONTHS = ("enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre").split()
WEEKDAYS = "lunes martes miercoles jueves viernes sabado domingo".split()
ATTRIBUTION = "fuente ordo colombiano conferencia episcopal de colombia"
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}


class ConflictingCitations(ValueError):
    def __init__(self, summary, reading):
        super().__init__("publico_citas_en_conflicto")
        self.references = {"indicaciones_atribuidas_al_ordo": summary, "lectura": reading}


class ReadingPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack = []
        self.metadata = {}
        self.fields = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and attrs.get("rel") == "canonical":
            self.metadata.setdefault("canonical", []).append(attrs.get("href"))
        if tag == "meta" and attrs.get("property") == "og:locale":
            self.metadata.setdefault("locale", []).append(attrs.get("content"))
        if tag not in VOID:
            classes = (attrs.get("class") or "").split()
            names = [frame[0] for frame in self.stack]
            inside_ordo = any(frame[1] == "ordo" for frame in self.stack)
            field = ("ordo" if "day-source-content" in classes else
                     "p_ordo" if tag == "p" and inside_ordo else
                     "citation" if "mass-reading-citation" in classes else
                     "heading" if tag == "h3" and "header" in names else
                     "title" if tag == "h1" else
                     "mass" if tag == "details" else
                     "p" if tag == "p" else None)
            self.stack.append((tag, field, []))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_data(self, data):
        if any(frame[0] in {"script", "style"} for frame in self.stack):
            return
        for _, field, content in self.stack:
            if field:
                content.append(data)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                for _, field, content in reversed(self.stack[i:]):
                    if field:
                        value = " ".join("".join(content).split())
                        if field == "heading":
                            self.fields["last_heading"] = value
                        if field != "citation" or self.fields.get("last_heading") == "Evangelio":
                            self.fields.setdefault(field, []).append(value)
                del self.stack[i:]
                break


def parse(html, target):
    page = ReadingPage()
    page.feed(html)
    fields = page.fields
    day = date.fromisoformat(target)
    url = f"{PUBLIC}/{target}/lecturas"
    if page.metadata != {"canonical": [url], "locale": ["es_CO"]}:
        raise ValueError("publico_fecha_o_pais_no_confirmado")
    prefix = rf"^0?{day.day} (?:de )?{MONTHS[day.month - 1]} {WEEKDAYS[day.weekday()]}\b"
    source = [normalize_text(p) for p in fields.get("p_ordo", [])]
    if (sum(bool(re.match(prefix, p)) for p in source) != 1
            or "fuente conferencia episcopal de colombia" not in source
            or ATTRIBUTION not in map(normalize_text, fields.get("p", []))):
        raise ValueError("publico_atribucion_o_fecha_no_confirmada")
    masses = [entry.removeprefix("Indicaciones de la misa").strip()
              for entry in fields.get("mass", []) if entry.startswith("Indicaciones de la misa")]
    if (len(masses) != 1 or re.search(r"vigilia|medianoche|aurora|forma (?:larga|breve)|misa (?:de la noche|del d[ií]a)",
                                     masses[0], re.I)):
        raise ValueError("publico_variante_no_confirmada")
    summary = masses[0].split("/")[-1].strip()
    keys = [citation for citation in fields.get("citation", []) if re.match(r"^(?:Mt|Mc|Lc|Jn)\b", citation)]
    if fields.get("heading", []).count("Evangelio") != 1 or len(keys) != 1 or not reference_key(keys[0]):
        raise ValueError("publico_cita_no_confirmada")
    exception = (day.month == 12 and day.day == 12 and "guadalupe" in normalize_text(" ".join(fields.get("title", [])))
                 and reference_key(keys[0]) == "lc1,39-47" and reference_key(summary) == "lc1,39-48")
    if not reference_key(summary):
        raise ValueError("publico_indicaciones_no_confirmadas")
    if not exception and reference_key(keys[0]) != reference_key(summary):
        raise ConflictingCitations(summary, keys[0])
    if len(fields.get("title", [])) != 1 or not fields["title"][0]:
        raise ValueError("publico_celebracion_no_confirmada")
    year = day.year + int(day >= advent(day.year))
    result = dict(date=target, citation=keys[0], celebration=fields["title"][0], scope="Colombia",
                  variant="misa_unica", calendar_year=year, calendar_from=advent(year - 1).isoformat(),
                  calendar_to=(advent(year) - timedelta(days=1)).isoformat(),
                  source=url, attribution="Recemos hoy atribuye la fecha al Ordo Colombiano (CEC).")
    if exception:
        result["observation"] = "Guadalupe: Lc 1,39-47 junto al Evangelio; el resumen muestra Lc 1,39-48."
    return result


def download(url):
    request = Request(url, headers={"Accept": "text/html", "User-Agent": "diocese-automation/1.0"})
    context = ssl.create_default_context(cafile=certifi.where()) if certifi is not None else None
    with build_opener(NoRedirect, HTTPSHandler(context=context)).open(request, timeout=10) as response:
        if response.headers.get_content_type() != "text/html":
            raise ValueError("publico_formato_no_confirmado")
        data = response.read(1_000_001)
        if len(data) > 1_000_000:
            raise ValueError("publico_archivo_demasiado_grande")
        return data.decode("utf-8")


def collect(dates, get=download, wait=time.sleep):
    results = []
    for index, target in enumerate(dates):
        if index:
            wait(1)
        url = f"{PUBLIC}/{target}/lecturas"
        for attempt in range(1, 3):
            transient = False
            evidence = {}
            try:
                results.append(parse(get(url), target) | {"attempts": attempt})
                break
            except HTTPError as error:
                reason = f"publico_http_{error.code}"
                transient = error.code in (408, 500, 502, 503, 504)
            except (URLError, OSError) as error:
                reason = "publico_error_de_red"
                transient = isinstance(getattr(error, "reason", error), (TimeoutError, ConnectionError))
            except ValueError as error:
                reason = str(error) if re.fullmatch(r"publico_[a-z_]+", str(error)) else "publico_formato_no_confirmado"
                if isinstance(error, ConflictingCitations):
                    evidence = {"conflict": error.references}
            if attempt == 2 or not transient:
                results.append(dict(date=target, status="sin_verificar", reason=reason, attempts=attempt, source=url) | evidence)
                break
            wait(2)
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--as-of", required=True)
    args = parser.parse_args()
    args.output.write_text(json.dumps({"items": collect(window(args.as_of))}, ensure_ascii=False), encoding="utf-8")
