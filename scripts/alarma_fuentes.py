"""Select the official Gospel citation for a given Colombian liturgical date."""

from collections import defaultdict

from cec_evangelio_scraper import CEC_RSS_URL, article_url as cec_article_url, verify_dated_citation
from panel_catalog_match import reference_key


ORDO_OFFICIAL = "https://web-ordo-colombiano.cec.org.co/inicio"


def readings_by_date(payload):
    rows = defaultdict(list)
    for item in (payload or {}).get("items", []):
        if isinstance(item, dict) and isinstance(item.get("date"), str):
            rows[item["date"]].append(item)
    return rows


def ordo_citation(rows):
    if len(rows) != 1 or not isinstance(rows[0].get("sections"), dict):
        return ""
    section = rows[0]["sections"].get("Evangelio")
    return section.strip().splitlines()[0].strip() if isinstance(section, str) and section.strip() else ""


def gospel_reference(live, backup, cec_rows, cec_source, cec_feed, as_of):
    if len(live) > 1:
        return "", "no_verificada", "ordo_fecha_duplicada", None
    citation = ordo_citation(live)
    if reference_key(citation):
        return citation, "ordo", None, None
    has_unparsed_live_reference = bool(citation)

    official = ordo_citation(backup)
    official_key = reference_key(official)
    evidence = {"official_source": ORDO_OFFICIAL, "verified_on": as_of} if official_key else None
    if not cec_rows:
        if official_key:
            return official, "ordo_snapshot", None, evidence
        return "", "no_verificada", "fuente_no_verificada", None
    if len(cec_rows) != 1 or cec_source != "cec":
        return "", "no_verificada", "cec_datos_no_validos", None
    article = cec_article_url(cec_rows[0].get("link"))
    citation = cec_rows[0].get("citation_raw")
    if not article or not reference_key(citation):
        return "", "no_verificada", "cec_datos_no_validos", None
    if not official_key:
        if not backup and not has_unparsed_live_reference and cec_feed == CEC_RSS_URL and verify_dated_citation(cec_rows[0]):
            return citation, "cec_oficial", None, {
                "official_source": CEC_RSS_URL, "verified_on": as_of, "cec_article": article,
            }
        return "", "no_verificada", "cec_sin_referencia_oficial", None
    if reference_key(citation) != official_key:
        return "", "no_verificada", "cec_cita_discrepante", None
    return citation, "cec_corroborada", None, {**evidence, "cec_article": article}
