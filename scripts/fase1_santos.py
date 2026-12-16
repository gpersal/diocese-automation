#!/usr/bin/env python3

from __future__ import annotations

import argparse
import hashlib
import html
from html.parser import HTMLParser
import json
import re
import ssl
import sys
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

try:
    import certifi  # type: ignore
except Exception:  # pragma: no cover
    certifi = None


TIMEZONE = ZoneInfo("America/Bogota")
SCHEMA_VERSION = "fase1.santos.v1"
ACI_BASE_URL = "https://www.aciprensa.com"

MONTHS_ES = {
    "enero": 1,
    "febrero": 2,
    "marzo": 3,
    "abril": 4,
    "mayo": 5,
    "junio": 6,
    "julio": 7,
    "agosto": 8,
    "septiembre": 9,
    "setiembre": 9,
    "octubre": 10,
    "noviembre": 11,
    "diciembre": 12,
}


@dataclass(frozen=True)
class SaintCandidate:
    aci_id: int
    slug: str
    name: str
    source_url: str
    feast_day: int
    feast_month: int
    content_html: str = ""
    content_text: str = ""
    image_url: str = ""
    admin_id: str | int | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "aci_id": self.aci_id,
            "slug": self.slug,
            "name": self.name,
            "source_url": self.source_url,
            "feast_day": self.feast_day,
            "feast_month": self.feast_month,
            "content_html": self.content_html,
            "content_text": self.content_text,
            "image_url": self.image_url,
            "admin_id": self.admin_id,
        }


def parse_iso_date(value: str) -> date:
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValueError(f"Fecha invalida, se esperaba YYYY-MM-DD: {value}") from exc


def today_iso() -> str:
    return datetime.now(TIMEZONE).date().isoformat()


def date_window(start_iso: str, days_ahead: int) -> list[str]:
    if days_ahead < 0:
        raise ValueError("days_ahead debe ser >= 0.")
    start = parse_iso_date(start_iso)
    return [(start + timedelta(days=offset)).isoformat() for offset in range(days_ahead + 1)]


def month_url(month: int, page: int | None = None) -> str:
    url = f"{ACI_BASE_URL}/santos/mes/{month}"
    if page and page > 1:
        return f"{url}?page={page}"
    return url


def http_get(url: str, timeout: int = 60) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "diocese-automation/1.0 (+https://github.com/)",
            "Accept": "text/html,application/xhtml+xml",
        },
    )
    ctx = None
    if certifi is not None:
        try:
            ctx = ssl.create_default_context(cafile=certifi.where())
        except Exception:
            ctx = None
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def normalize_space(value: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def extract_aci_id_and_slug(url: str) -> tuple[int, str]:
    path = urllib.parse.urlparse(url).path
    match = re.search(r"/santo/(\d+)/([^/?#]+)", path)
    if not match:
        return 0, ""
    return int(match.group(1)), match.group(2)


class MonthSaintParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.items: list[SaintCandidate] = []
        self._inside_li = False
        self._inside_anchor = False
        self._li_text: list[str] = []
        self._anchor_text: list[str] = []
        self._anchor_href = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attrs_dict = {key: value or "" for key, value in attrs}
        if tag == "li":
            self._inside_li = True
            self._li_text = []
            self._anchor_text = []
            self._anchor_href = ""
        elif self._inside_li and tag == "a":
            href = attrs_dict.get("href", "")
            if "/santo/" in href:
                self._inside_anchor = True
                self._anchor_href = urllib.parse.urljoin(ACI_BASE_URL, href)
                self._anchor_text = []

    def handle_data(self, data: str) -> None:
        if self._inside_li:
            self._li_text.append(data)
        if self._inside_anchor:
            self._anchor_text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a":
            self._inside_anchor = False
        elif tag == "li" and self._inside_li:
            self._finalize_li()
            self._inside_li = False

    def _finalize_li(self) -> None:
        if not self._anchor_href:
            return
        name = normalize_space(" ".join(self._anchor_text))
        li_text = normalize_space(" ".join(self._li_text))
        match = re.search(
            r"\b(\d{1,2})\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)\b",
            li_text,
        )
        if not name or not match:
            return
        month = MONTHS_ES.get(match.group(2).casefold())
        if not month:
            return
        aci_id, slug = extract_aci_id_and_slug(self._anchor_href)
        if not aci_id:
            return
        self.items.append(
            SaintCandidate(
                aci_id=aci_id,
                slug=slug,
                name=name,
                source_url=self._anchor_href,
                feast_day=int(match.group(1)),
                feast_month=month,
            )
        )


def parse_month_saints(html_text: str) -> list[SaintCandidate]:
    parser = MonthSaintParser()
    parser.feed(html_text)
    return parser.items


def extract_next_page_url(html_text: str) -> str:
    match = re.search(r'<a\s+[^>]*href="([^"]+)"[^>]*rel="next"', html_text, re.IGNORECASE)
    if not match:
        match = re.search(r'<a\s+[^>]*rel="next"[^>]*href="([^"]+)"', html_text, re.IGNORECASE)
    if not match:
        return ""
    return urllib.parse.urljoin(ACI_BASE_URL, html.unescape(match.group(1)))


def fetch_month_saints(month: int, *, max_pages: int = 10) -> list[SaintCandidate]:
    url = month_url(month)
    seen_urls: set[str] = set()
    candidates: list[SaintCandidate] = []

    while url and url not in seen_urls and len(seen_urls) < max_pages:
        seen_urls.add(url)
        page_html = http_get(url)
        parsed = parse_month_saints(page_html)
        if not parsed:
            raise ValueError(f"ACI no devolvio un listado verificable para el mes {month}.")
        candidates.extend(parsed)
        url = extract_next_page_url(page_html)

    if url:
        raise ValueError(f"Paginacion incompleta del santoral para el mes {month}.")
    candidates.sort(key=lambda item: (item.feast_day, item.aci_id, item.name.casefold()))
    return candidates


def extract_tag_text(html_text: str, tag_name: str, class_name: str) -> str:
    pattern = (
        rf'<{tag_name}\b(?=[^>]*class="[^"]*\b{re.escape(class_name)}\b[^"]*")[^>]*>'
        rf"(.*?)</{tag_name}>"
    )
    match = re.search(pattern, html_text, re.IGNORECASE | re.DOTALL)
    if not match:
        return ""
    return html_to_text(match.group(1))


def extract_page_content(html_text: str) -> str:
    match = re.search(
        r'<div\b(?=[^>]*class="[^"]*\bpage-content\b[^"]*")[^>]*>(.*?)</div>',
        html_text,
        re.IGNORECASE | re.DOTALL,
    )
    return match.group(1).strip() if match else ""


def extract_first_image_url(block_html: str, page_html: str, base_url: str) -> str:
    for haystack in (block_html, page_html):
        match = re.search(r'<img\b[^>]*\bsrc="([^"]+)"', haystack, re.IGNORECASE)
        if match:
            return urllib.parse.urljoin(base_url, html.unescape(match.group(1)))
    return ""


def html_to_text(block_html: str) -> str:
    text = block_html
    text = re.sub(r"<\s*br\s*/?\s*>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"</\s*(p|li|h[1-6])\s*>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def parse_saint_detail(html_text: str, source_url: str) -> dict[str, str]:
    title = extract_tag_text(html_text, "h1", "page-title")
    title = re.sub(r"\s*D[ií]a festivo:.*$", "", title, flags=re.IGNORECASE).strip()
    content_html = extract_page_content(html_text)
    content_text = html_to_text(content_html)
    image_url = extract_first_image_url(content_html, html_text, source_url)
    return {
        "name": title,
        "content_html": content_html,
        "content_text": content_text,
        "image_url": image_url,
    }


def with_detail(candidate: SaintCandidate) -> SaintCandidate:
    details = parse_saint_detail(http_get(candidate.source_url), candidate.source_url)
    return SaintCandidate(
        aci_id=candidate.aci_id,
        slug=candidate.slug,
        name=details["name"] or candidate.name,
        source_url=candidate.source_url,
        feast_day=candidate.feast_day,
        feast_month=candidate.feast_month,
        content_html=details["content_html"],
        content_text=details["content_text"],
        image_url=details["image_url"],
        admin_id=candidate.admin_id,
    )


def selectable_candidates(candidates: list[SaintCandidate]) -> list[SaintCandidate]:
    ready = [candidate for candidate in candidates if candidate.content_text]
    return ready or candidates


def deterministic_selected(date_iso: str, candidates: list[SaintCandidate]) -> SaintCandidate | None:
    if not candidates:
        return None
    ordered = sorted(selectable_candidates(candidates), key=lambda item: (item.aci_id, item.name.casefold()))
    digest = hashlib.sha256(date_iso.encode("utf-8")).hexdigest()
    index = int(digest, 16) % len(ordered)
    return ordered[index]


def grouped_months(date_isos: list[str]) -> set[int]:
    return {parse_iso_date(date_iso).month for date_iso in date_isos}


def fetch_candidates_for_window(
    date_isos: list[str],
    *,
    include_details: bool,
    request_wait: float,
) -> dict[str, list[SaintCandidate]]:
    all_candidates: list[SaintCandidate] = []
    for month in sorted(grouped_months(date_isos)):
        all_candidates.extend(fetch_month_saints(month))

    by_date: dict[str, list[SaintCandidate]] = {date_iso: [] for date_iso in date_isos}
    for candidate in all_candidates:
        for date_iso in date_isos:
            parsed = parse_iso_date(date_iso)
            if parsed.day == candidate.feast_day and parsed.month == candidate.feast_month:
                by_date[date_iso].append(candidate)

    if include_details:
        detail_cache: dict[str, SaintCandidate] = {}
        for date_iso, candidates in list(by_date.items()):
            detailed = []
            for candidate in candidates:
                if candidate.source_url not in detail_cache:
                    try:
                        detail_cache[candidate.source_url] = with_detail(candidate)
                    except Exception:
                        detail_cache[candidate.source_url] = candidate
                    if request_wait > 0:
                        time.sleep(request_wait)
                detailed.append(detail_cache[candidate.source_url])
            by_date[date_iso] = detailed

    return by_date


def validate_day(candidates: list[SaintCandidate], selected: SaintCandidate | None) -> tuple[str, dict[str, list[str]]]:
    missing_fields: list[str] = []
    warnings: list[str] = []

    if not candidates:
        return "optional_missing", {
            "missing_fields": [],
            "warnings": ["No hay santos de ACI para esta fecha."],
        }

    if selected is None:
        missing_fields.append("selected")
    else:
        if not selected.content_text:
            missing_fields.append("selected.content_text")
        if not selected.image_url:
            warnings.append("selected.image_url faltante; la imagen final se resolvera con plantilla/branding.")

    status = "ready" if not missing_fields else "incomplete"
    return status, {
        "missing_fields": missing_fields,
        "warnings": warnings,
    }


def build_payload_from_candidates(
    *,
    start_date: str,
    days_ahead: int,
    dry_run: bool,
    by_date: dict[str, list[SaintCandidate]],
) -> dict[str, Any]:
    items = []
    for date_iso in date_window(start_date, days_ahead):
        candidates = sorted(by_date.get(date_iso, []), key=lambda item: (item.aci_id, item.name.casefold()))
        selected = deterministic_selected(date_iso, candidates)
        status, validation = validate_day(candidates, selected)
        items.append(
            {
                "date": date_iso,
                "status": status,
                "selected": selected.to_dict() if selected else None,
                "candidates": [candidate.to_dict() for candidate in candidates],
                "validation": validation,
            }
        )

    return {
        "schema_version": SCHEMA_VERSION,
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "timezone": "America/Bogota",
        "start_date": start_date,
        "days_ahead": days_ahead,
        "dry_run": dry_run,
        "panel_writes": "not_implemented",
        "source": "aci-prensa",
        "items": items,
        "summary": {
            "ready": sum(1 for item in items if item["status"] == "ready"),
            "incomplete": sum(1 for item in items if item["status"] == "incomplete"),
            "optional_missing": sum(1 for item in items if item["status"] == "optional_missing"),
            "candidate_count": sum(len(item["candidates"]) for item in items),
            "errors": [],
        },
    }


def build_payload(
    *,
    start_date: str,
    days_ahead: int,
    dry_run: bool,
    include_details: bool,
    request_wait: float = 0.0,
) -> dict[str, Any]:
    dates = date_window(start_date, days_ahead)
    by_date = fetch_candidates_for_window(
        dates,
        include_details=include_details,
        request_wait=request_wait,
    )
    return build_payload_from_candidates(
        start_date=start_date,
        days_ahead=days_ahead,
        dry_run=dry_run,
        by_date=by_date,
    )


def write_payload(payload: dict[str, Any], out_path: str | None) -> None:
    encoded = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    if out_path:
        path = Path(out_path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(encoded, encoding="utf-8")
    else:
        sys.stdout.write(encoded)


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Fase 1: consolida santos del dia desde ACI Prensa."
    )
    parser.add_argument("--start-date", default=today_iso(), help="YYYY-MM-DD (default: hoy)")
    parser.add_argument("--days-ahead", type=int, default=15, help="Ventana futura inclusiva")
    parser.add_argument("--out", default=None, help="Ruta JSON de salida (default stdout)")
    parser.add_argument("--dry-run", action="store_true", help="No escribe en el panel")
    parser.add_argument("--no-details", action="store_true", help="No descarga paginas de detalle")
    parser.add_argument("--request-wait", type=float, default=0.0, help="Espera entre detalles ACI, en segundos")
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Retorna codigo 1 si alguna fecha queda incomplete.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    start_date = parse_iso_date(args.start_date).isoformat()
    days_ahead = max(0, int(args.days_ahead))
    payload = build_payload(
        start_date=start_date,
        days_ahead=days_ahead,
        dry_run=bool(args.dry_run),
        include_details=not bool(args.no_details),
        request_wait=max(0.0, float(args.request_wait)),
    )
    write_payload(payload, args.out)

    if args.strict and payload["summary"]["incomplete"] > 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
