"""Shared identity and coverage rules for the read-only editorial catalog."""

from collections import defaultdict
import re
import unicodedata


BOOKS = {"mateo": "mt", "marcos": "mc", "lucas": "lc", "juan": "jn"}
RECONCILED_INVENTORY = frozenset({"cobertura_verificada", "identificadores_ilegibles"})
BOOK_PATTERN = r"mt|mc|lc|jn|mateo|marcos|lucas|juan"
VERSE = r"\d+[a-z]?(?:-\d+[a-z]?)?"
PASSAGE = rf"\d+,{VERSE}(?:\.{VERSE})*"
REFERENCE = re.compile(rf"({BOOK_PATTERN})({PASSAGE}(?:;{PASSAGE})*)")
CROSS_CHAPTER = re.compile(rf"(?P<book>{BOOK_PATTERN})(?P<chapter>\d+),(?P<first>\d+[a-z]?)"
                           rf"-(?P<end_chapter>\d+),(?P<last>{VERSE}(?:\.{VERSE})*)")
CATALOGUE_COMPACT_RANGES = {
    "juan18,1-19,42", "marcos14,1-15,47",
}

SPACED_VERSE = r"\d+[a-z]?(?:[ \t]*[-\u2013\u2014][ \t]*\d+[a-z]?)?"
SPACED_PASSAGE = rf"\d+[ \t]*,[ \t]*{SPACED_VERSE}(?:[ \t]*\.[ \t]*{SPACED_VERSE})*"
REFERENCE_IN_TEXT = re.compile(
    rf"\b(?P<book>{BOOK_PATTERN})[ \t]*(?P<citation>{SPACED_PASSAGE}(?:[ \t]*;[ \t]*{SPACED_PASSAGE})*)(?!\w)",
    re.IGNORECASE,
)
UNCONFIRMED_CONTINUATION = re.compile(r"[ \t]*(?:\bo\b|/|[-\u2013\u2014]|;|[,.][ \t]*\d)", re.IGNORECASE)
PANEL_REFERENCE_SUFFIX = re.compile(
    r"[ \t]*[-\u2013\u2014][ \t]*(adviento|cuaresma|tiempo ordinario|(?:tiempo de )?navidad|triduo pascual|"
    r"pascua|tiempo pascual)[ \t]*\.?$", re.IGNORECASE)
# ACI and the diocese name the same observance differently on December 10.
SAINT_ALIASES = {"fiesta de la traslacion de la santa casa de loreto": "la santa casa de loreto",
                 "traslacion de la santa casa de loreto": "la santa casa de loreto"}


def reference_key(value):
    if not isinstance(value, str):
        return ""
    original = value
    value = re.sub(r"\s+", "", value.casefold().replace("\u2013", "-").replace("\u2014", "-"))
    value = re.sub(r"^san(?=mateo|marcos|lucas|juan)", "", value)
    match = REFERENCE.fullmatch(value.rstrip("."))
    if not match:
        return cross_chapter_key(original)
    book, citation = match.groups()
    return BOOKS.get(book, book) + citation


def season_label(season):
    value = (season or "").strip().casefold()
    if value in {"i tiempo ordinario", "ii tiempo ordinario"}:
        return "tiempo ordinario"
    return "pascua" if value == "tiempo pascual" else value.removeprefix("tiempo de ")


def panel_season(reference):
    match = PANEL_REFERENCE_SUFFIX.search(reference.strip()) if isinstance(reference, str) else None
    return season_label(match[1]) if match else ""


def seasonal_rows(rows, season):
    """An explicit suffix outranks an unlabelled card. Never fall back to a different season."""
    if not any(panel_season(row["reference"]) for row in rows.values()):
        return rows
    expected = season_label(season)
    return {uid: row for uid, row in rows.items()
            if expected and panel_season(row["reference"]) == expected}


def panel_reference_key(value):
    if not isinstance(value, str):
        return ""
    value = PANEL_REFERENCE_SUFFIX.sub("", value.strip())
    value = re.sub(rf"^((?:san\s+)?(?:{BOOK_PATTERN}))\s*,\s*(?=\d)", r"\1 ", value, flags=re.I)
    if key := reference_key(value):
        return key
    if key := cross_chapter_key(value, allow_catalogue_compact=True):
        return key
    # A comma after an already completed verse segment denotes another segment here.
    if match := re.fullmatch(rf"({BOOK_PATTERN})\s*(\d+)\s*,\s*({VERSE}(?:\s*,\s*{VERSE}){{2,}})",
                             value.casefold()):
        book, chapter, verses = match.groups()
        return reference_key(f"{book}{chapter}," + re.sub(r"\s*,\s*", ".", verses))
    return ""


def cross_chapter_key(value, allow_catalogue_compact=False):
    text = value.strip().casefold().replace("\u2013", "-").replace("\u2014", "-")
    compact = re.sub(r"\s+", "", text).rstrip(".")
    match = CROSS_CHAPTER.fullmatch(compact)
    if not match or int(match["chapter"]) >= int(match["end_chapter"]):
        return ""
    if not re.search(r"[a-z0-9]\s+-\s*[0-9]|[a-z0-9]\s*-\s+[0-9]", text):
        if not allow_catalogue_compact or compact not in CATALOGUE_COMPACT_RANGES:
            return ""
    book = match["book"]
    return (BOOKS.get(book, book) + match["chapter"] + "," + match["first"] + "-"
            + match["end_chapter"] + "," + match["last"])


def find_reference(*texts):
    for text in texts:
        if not isinstance(text, str):
            continue
        match = REFERENCE_IN_TEXT.search(text)
        if match is None:
            continue
        if UNCONFIRMED_CONTINUATION.match(text, match.end()):
            return ""
        book = match.group("book").casefold()
        return BOOKS.get(book, book).capitalize() + " " + match.group("citation")
    return ""


def normalize_text(value):
    value = unicodedata.normalize("NFKD", value).casefold()
    value = "".join(char for char in value if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


ROLE = (r"papa|martir|virgen|(?:arz)?obispo|obispa|presbitero|religios[oa]|abad|abadesa|"
        r"doctor de la iglesia|fundadora?|viud[ao]|diacono|sacerdote|evangelista|apostol")
ROLE_LIST = re.compile(rf"(?:{ROLE})(?: (?:y |e )?(?:{ROLE}))*")
# Require the whole dedication: a Sunday or the Nativity of Mary is not Christmas.
CHRISTMAS_TEMPLATE = re.compile(
    r"(?:(?:solemnidad|fiesta) (?:de (?:la )?)?)?(?:navidad|(?:navidad|natividad) "
    r"(?:del |de (?:nuestro )?)(?:senor(?: jesu(?:s|cristo))?|jesu(?:s|cristo)))"
)


def saint_key(value):
    if not isinstance(value, str):
        return ""
    value = re.sub(r"\s*\(\d{4}\s*[-\u2013]\s*\d{4}\)\s*$", "", value)
    # Keep surnames, places and unrecognized qualifiers; remove only complete roles.
    name, separator, suffix = value.partition(",")
    if separator and name.strip() and ROLE_LIST.fullmatch(normalize_text(suffix)):
        value = name
    key = normalize_text(value)
    if CHRISTMAS_TEMPLATE.fullmatch(key):
        return "navidad del senor"
    return SAINT_ALIASES.get(key, key)


def indexed(items, field, normalize):
    index = defaultdict(dict)
    for item in items:
        if not isinstance(item, dict):
            continue
        key = normalize(item.get(field))
        admin_id = item.get("admin_id")
        if key and type(admin_id) in (int, str) and str(admin_id).strip():
            index[key][str(admin_id)] = item
    return index


def related_saint_keys(key, observed):
    devotional = {"fiesta", "santo", "santa", "san", "beato", "beata", "virgen", "nuestra",
                  "senora", "senor", "traslacion", "casa"}
    stopwords = devotional | {"de", "del", "la", "las", "los", "el", "y"}

    def tokens(value):
        return set(value.split()) - stopwords

    expected = tokens(key)
    # We require all distinctive tokens, not an arbitrary substring.
    if not expected or not any(len(token) >= 5 for token in expected):
        return set()
    return {other for other in observed if other != key and expected <= tokens(other)}


def coverage_reason(panel, kind, index):
    if kind not in panel:
        return "lectura_sin_resultado"
    for error in panel.get("summary", {}).get("errors", []):
        scope, sep, _ = error.partition(":") if isinstance(error, str) else ("", "", "")
        if not sep or scope not in ("evangelios", "santos") or scope == kind:
            return "lectura_con_errores"
    records = panel[kind]
    coverage = panel.get("coverage", {}).get(kind, {})
    if coverage.get("complete") is not True:
        return "cobertura_no_acreditada"
    total = coverage.get("expected_total")
    if type(total) is not int or total != len(records):
        return "total_no_reconciliado"
    ids = [row.get("admin_id") for row in records if isinstance(row, dict)]
    if (any(type(uid) not in (int, str) or not str(uid).strip() for uid in ids)
            or len(set(map(str, ids))) != total):
        return "identidades_no_validas"
    if sum(map(len, index.values())) != total:
        return "identificadores_ilegibles"
    return "cobertura_verificada"


def covered_for_match(reason, matches, *, book_verified=False):
    """An unreadable citation or name limits absence, not a match on a different card."""
    return (reason == "cobertura_verificada" or book_verified
            or (reason == "identificadores_ilegibles" and bool(matches)))


def attested_gospel_books(panel, reason):
    if reason != "identificadores_ilegibles" or panel.get("source") != "panel-readonly-playwright":
        return set()
    excluded = set()
    for row in panel["evangelios"]:
        if not panel_reference_key(row.get("reference")):
            book = row.get("declared_book")
            if row.get("reference") or book not in BOOKS:
                return set()
            excluded.add(BOOKS[book])
    return set(BOOKS.values()) - excluded if excluded else set()


def classify(index, key, complete):
    if not key:
        return "sin_verificar", "fuente_no_verificada", []
    ids = sorted(index.get(key, {}))
    if len(ids) > 1:
        return "ambiguo", "varias_coincidencias", ids
    if not complete:
        return "sin_verificar", "coincidencia_observada" if ids else "catalogo_incompleto", ids
    if ids:
        return "encontrado", "coincidencia_unica", ids
    return "faltante", "ausencia_confirmada", ids
