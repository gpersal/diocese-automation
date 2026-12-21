"""Validate the dated references emitted by the public Ordo calendar reader."""

from datetime import date, datetime, timedelta
import re

from panel_catalog_match import normalize_text, reference_key

ORIGIN = "https://web-ordo-colombiano.cec.org.co"
CHRISTMAS_DAY = "2026-12-25"


def long_form(row):
    """Recheck both labelled alternatives independently of their order in the browser."""
    summary = row.get("summary_citation")
    if not isinstance(summary, str) or len(summary) > 220 or row.get("reading_form") != "larga":
        return False
    forms = {}
    for item in re.split(r"\s+o\s+", summary.strip(), flags=re.I):
        match = re.fullmatch(r"(.+?)\s*\(forma (larga|breve)\)", item, re.I)
        if not match or match[2].lower() in forms:
            return False
        forms[match[2].lower()] = reference_key(match[1])
    long, short = forms.get("larga"), forms.get("breve")
    return (bool(long and short) and long != short and long[:2] == short[:2]
            and long == reference_key(row.get("citation"))
            and (row["date"] != CHRISTMAS_DAY or (long, short) == ("jn1,1-18", "jn1,1-5.9-14")))


def advent(year):
    november = date(year, 11, 27)
    return november + timedelta(days=(6 - november.weekday()) % 7)


def valid_heading(target, heading):
    day = date.fromisoformat(target)
    months = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
    weekdays = "lunes martes miercoles jueves viernes sabado domingo".split()
    return isinstance(heading, str) and bool(re.match(
        rf"^0?{day.day} (?:de )?{months[day.month - 1]} {weekdays[day.weekday()]} ",
        normalize_text(heading)))


def saint_observance(metadata):
    """Only the dated title above Misa is evidence; never scan notes or the Gospel."""
    title = metadata.get("celebration", "")
    heading = metadata.get("heading") or title
    value = normalize_text(title)
    rank = normalize_text(heading)
    if title == heading and re.search(r"\b(?:feria|domingo)\b", rank) and not re.search(
            r"\b(?:memoria|fiesta|solemnidad|conmemoracion|san|santa|santo|beato|beata|virgen)\b", rank):
        return "sin_santo_aplicable"
    if not re.search(r"\b(?:memoria|fiesta|solemnidad|conmemoracion)\b", rank):
        return "sin_verificar"
    if re.search(r"\b(?:aniversario|nota|parroquia|arquidiocesis|diocesis|vicariato|patrono de la ciudad)\b", value):
        return "sin_verificar"
    if value == "los santos inocentes martires" and re.match(r"^28 (?:de )?diciembre ", rank):
        return "verificado"
    saint = r"(?:san|santo|santa|beato|beata|nuestra senora|bienaventurada virgen maria|virgen)"
    if "/" in title or ";" in title or re.search(rf"\b(?:santos|santas|beatos|beatas|o|y {saint})\b", value):
        return "ambiguo"
    if re.match(rf"^{saint} ", value) and len(title) <= 160:
        return "verificado"
    return "sin_verificar"


def reading(rows, target):
    if len(rows) != 1:
        return "", "ordo_fecha_duplicada" if rows else "ordo_fecha_sin_cobertura", {}
    row = rows[0]
    if row.get("status") == "sin_verificar":
        reason = row.get("reason")
        return "", reason if isinstance(reason, str) and re.fullmatch(r"[a-z0-9_]+", reason) else "ordo_no_verificado", {}
    day = date.fromisoformat(target)
    year = day.year + int(day >= advent(day.year))
    metadata = {key: row.get(key) for key in (
        "edition", "valid_from", "valid_to", "celebration", "variant", "scope", "source", "detail",
        "extracted_at", "acquisition", "heading",
    )}
    try:
        captured = datetime.fromisoformat(row.get("extracted_at"))
    except (TypeError, ValueError):
        captured = None
    if (row.get("date") != target or row.get("source") != ORIGIN + "/liturgico"
            or row.get("detail") != ORIGIN + "/detalle-dia-liturgico" or row.get("scope") != "Colombia"
            or row.get("edition") != f"Ordo {year}"
            or row.get("valid_from") != advent(year - 1).isoformat()
            or row.get("valid_to") != (advent(year) - timedelta(days=1)).isoformat()
            or captured is None or captured.utcoffset() is None
            or "heading" in row and not valid_heading(target, row["heading"])
            or not isinstance(row.get("celebration"), str) or not row["celebration"].strip()):
        return "", "ordo_procedencia_o_vigencia_no_acreditada", {}
    if row.get("variant") not in ("misa_unica", "pasion_del_senor") or not reference_key(row.get("citation")):
        return "", "ordo_cita_o_variante_no_verificada", metadata
    if "reading_form" in row or target == CHRISTMAS_DAY or (
            isinstance(row.get("summary_citation"), str) and "forma" in row["summary_citation"].lower()):
        if not long_form(row):
            return "", "ordo_forma_larga_no_confirmada", {}
        metadata.update(reading_form="larga", summary_citation=row["summary_citation"])
    if target == CHRISTMAS_DAY:
        if (row.get("mass") != "del_dia" or row["variant"] != "misa_unica"
                or row.get("season") != "Tiempo de Navidad"
                or not re.fullmatch(r"25\s+(?:de\s+)?diciembre\s*,\s*viernes\s*\.\s*en el día de la solemnidad\s*,\s*solemnidad\s*,\s*blanco\.?",
                                    row.get("heading", "").strip(), re.I)
                or normalize_text(row["celebration"]) != normalize_text(row["heading"])):
            return "", "ordo_navidad_del_dia_no_confirmada", {}
        metadata.update(mass="del_dia", celebration_choice="Navidad del Señor (misa del día)")
    elif "mass" in row:
        return "", "ordo_misa_no_confirmada", {}
    if target == "2026-12-24":
        # The daytime feria has one Gospel. Christmas vigil and midnight are separate entries.
        if (row.get("season") != "Tiempo de Adviento" or row["variant"] != "misa_unica"
                or reference_key(row["citation"]) != "lc1,67-79"
                or not re.fullmatch(r"24\s+(?:de\s+)?diciembre\s*,\s*jueves\s*\.\s*feria privilegiada\s*,\s*morado\.?",
                                    row.get("heading", "").strip(), re.I)
                or normalize_text(row["celebration"]) != normalize_text(row["heading"])):
            return "", "ordo_feria_de_adviento_no_confirmada", {}
        metadata["celebration_choice"] = "Feria de Adviento (misa del día)"
    if target == "2026-12-16":
        summary = reference_key(row.get("summary_citation"))
        if (row.get("reading_view") != ORIGIN + "/lectura-dia" or reference_key(row["citation"]) != "lc7,19-23"
                or summary not in {"lc7,18b-23", "lc7,19-23"} or row["variant"] != "misa_unica"
                or "adviento" not in row["celebration"].casefold()):
            return "", "ordo_discrepancia_sin_lectura_confirmada", metadata
        metadata["reading_view"] = row["reading_view"]
        if summary != "lc7,19-23":
            metadata["summary_citation"] = "Lc 7,18b-23"
    if target == "2026-12-12":
        if reference_key(row["citation"]) == "lc1,39-48" and "guadalupe" in row["celebration"].casefold():
            metadata["observation"] = "Resumen Lc 1,39-48; prevalece la cita de Lecturas del día del Ordo vigente."
            return "Lc 1,39-47", "", metadata
        if reference_key(row["citation"]) == "lc1,39-48" or (
            "guadalupe" in row["celebration"].casefold() and reference_key(row["citation"]) != "lc1,39-47"
        ):
            return "", "ordo_cita_discrepante", metadata
    return row["citation"].strip(), "", metadata
