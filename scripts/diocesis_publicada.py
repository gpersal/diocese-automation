#!/usr/bin/env python3
"""Summarize public date assignments without changing catalogue or source evidence."""

import argparse
from datetime import date, timedelta
from html.parser import HTMLParser
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from alarma_dios_hoy import REPORT_SCHEMA
from panel_catalog_match import normalize_text, panel_reference_key, saint_key
from validate_artifacts import load_json, validate_value


ORIGIN = "https://diocesisdeneiva.org"
PATHS = {"evangelios": "evangelio-del-dia", "santos": "santo-del-dia"}
EMPTY = {
    "evangelios": "lo sentimos aun no se ha asignado un evangelio para este dia",
    "santos": "lo sentimos aun no se ha asignado un santo para este dia",
}
MAX_BYTES = 2 * 1024 * 1024


def location(kind, day):
    return f"/pastoral/espiritualidad/{PATHS[kind]}?date={day}"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class PublicationView(HTMLParser):
    def __init__(self):
        super().__init__()
        self.inside = False
        self.section_count = 0
        self.heading = None
        self.headings = []
        self.links = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "main" and "content" in (attrs.get("class") or "").split():
            self.section_count += 1
            self.inside = True
        if not self.inside:
            return
        if tag in {"h3", "h4", "h5"}:
            self.heading = (tag, [])
        if tag == "a":
            self.links.add(attrs.get("href"))

    def handle_data(self, data):
        if self.heading:
            self.heading[1].append(data)

    def handle_endtag(self, tag):
        if self.heading and self.heading[0] == tag:
            self.headings.append((tag, " ".join(" ".join(self.heading[1]).split())))
            self.heading = None
        if tag == "main":
            self.inside = False


def observe(kind, day, html):
    view = PublicationView()
    view.feed(html)
    titles = [label for tag, label in view.headings if tag == "h3"]
    if view.section_count != 1 or len(titles) != 1 or not titles[0]:
        return "vista_no_reconocida", ""
    if normalize_text(titles[0]) == EMPTY[kind]:
        return "sin_asignacion_publica", ""
    companion = "santos" if kind == "evangelios" else "evangelios"
    if location(companion, day) not in view.links:
        return "fecha_no_confirmada", ""
    if kind == "evangelios":
        prefix = "Texto del Evangelio"
        citations = [label[len(prefix):].strip() for tag, label in view.headings
                     if tag == "h5" and label.startswith(prefix + " ")]
        if len(citations) != 1 or not panel_reference_key(citations[0]):
            return "vista_no_reconocida", ""
        return "publicado", panel_reference_key(citations[0])
    if not any(tag == "h4" and normalize_text(label) == "ruega por nosotros" for tag, label in view.headings):
        return "vista_no_reconocida", ""
    return "publicado", saint_key(titles[0])


def fetch(kind, day):
    request = Request(ORIGIN + location(kind, day), headers={"Accept": "text/html"})
    try:
        with build_opener(NoRedirect).open(request, timeout=8) as response:
            if response.status != 200 or response.headers.get_content_type() != "text/html":
                return "vista_no_reconocida", ""
            data = response.read(MAX_BYTES + 1)
            if len(data) > MAX_BYTES:
                return "vista_no_reconocida", ""
            return observe(kind, day, data.decode("utf-8"))
    except HTTPError as error:
        return f"http_{error.code}", ""
    except (URLError, OSError, ValueError):
        return "error_de_consulta", ""


def summarize(base, days, report=None, reader=fetch):
    lines = ["## Asignaciones en el sitio público", "",
             "La publicación no certifica la cobertura del panel ni reemplaza al Ordo. "
             "Una página sin asignación no demuestra que falte una ficha.", ""]
    for offset in range(1, days + 1):
        day = (base + timedelta(days=offset)).isoformat()
        for kind in PATHS:
            status, identity = reader(kind, day)
            suffix = ""
            if status == "publicado":
                rows = (report or {}).get("items", [])
                expected = {row["key"] for row in rows if row["date"] == day and row["kind"] == kind and row["key"]}
                if expected:
                    suffix = " (coincide con la fuente consultada)" if identity in expected else " (no coincide; revisar)"
                else:
                    suffix = " (sin cotejo con la fuente)"
            lines.append(f"- {day} | [{kind}]({ORIGIN}{location(kind, day)}): `{status}`{suffix}")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", type=date.fromisoformat, required=True)
    parser.add_argument("--days", type=int, choices=range(1, 8), default=3)
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    report = None
    if args.report and args.report.is_file():
        try:
            candidate, schema = load_json(args.report), load_json(REPORT_SCHEMA)
            if (not validate_value(value=candidate, schema=schema, root_schema=schema, path="$")
                    and candidate["as_of"] == args.as_of.isoformat()):
                report = candidate
        except (OSError, ValueError):
            pass
    summary = summarize(args.as_of, args.days, report)
    print(summary, end="")
    if target := os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(target).open("a", encoding="utf-8") as output:
            output.write(summary)


if __name__ == "__main__":
    main()
