"""Metadatos para el armado, independientes de la validación de la cita del Ordo."""

from datetime import date, timedelta
import re
from unicodedata import normalize

from alarma_ordo import advent, saint_observance, valid_heading
from panel_catalog_match import saint_key, season_label


WEEKDAYS = ("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo")
ADVENT = "Tiempo de Adviento"
CHRISTMAS = "Tiempo de Navidad"
LENT = "Tiempo de Cuaresma"
TRIDUUM = "Triduo pascual"
EASTER = "Tiempo pascual"
ORDINARY = ("I Tiempo Ordinario", "II Tiempo Ordinario")
# Las dos secciones del tiempo ordinario conservan su identidad en la evidencia.
WEEKS = {
    ADVENT: ("de Adviento", 4),
    LENT: ("de Cuaresma", 5),
    EASTER: ("de Pascua", 7),
    **{season: ("del tiempo ordinario", 34) for season in ORDINARY},
}
ROMAN = tuple(tens + units for tens in ("", "X", "XX", "XXX")
              for units in ("", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"))
WEEK = re.compile(r"([1-9][0-9]?|[IVX]+)\s*[ªºoa]?\s*(Sem\.|Semana|Dom\.|Domingo)\s+(.+)", re.I)
FERIAS = ("feria", "feria privilegiada")
NAMED_RANKS = ("memoria", "memoria obligatoria", "memoria libre", "fiesta", "solemnidad", "conmemoración")
RANKS = (*FERIAS, "domingo", *NAMED_RANKS)
COLORS = {"verde": "Verde", "morado": "Morado", "morada": "Morado", "rojo": "Rojo", "roja": "Rojo",
          "rosa": "Rosado", "rosado": "Rosado", "rosada": "Rosado", "azul": "Azul",
          "negro": "Negro", "negra": "Negro", "blanco": "Blanco", "blanca": "Blanco"}
TRIDUUM_DETAILS = {
    "Jueves Santo": "Misa vespertina de la Cena del Señor",
    "Viernes Santo": "Celebración de la Pasión del Señor",
}


class _Blocked(ValueError):
    """El dato de armado no queda acreditado; no invalida la lectura."""


def _text(value):
    return " ".join(normalize("NFC", value).split()) if isinstance(value, str) else ""


def _date(target, row):
    try:
        day = date.fromisoformat(target)
    except (TypeError, ValueError):
        raise _Blocked("liturgia_fecha_invalida") from None
    if (day.isoformat() != target or row.get("date", target) != target
            or not 1 < day.year < 9999):
        raise _Blocked("liturgia_fecha_invalida")
    year = day.year + (day >= advent(day.year))
    if (row.get("edition") != f"Ordo {year}" or row.get("valid_from") != advent(year - 1).isoformat()
            or row.get("valid_to") != (advent(year) - timedelta(days=1)).isoformat()):
        raise _Blocked("liturgia_edicion_no_confirmada")
    return day


def _parts(day, heading):
    prefix, _, description = heading.partition(".")
    if (not valid_heading(day.isoformat(), heading)
            or not re.fullmatch(r"[0-9]{1,2} (?:de )?\w+ *, *\w+ *", prefix, re.I)):
        raise _Blocked("liturgia_encabezado_no_confirmado")
    parts = [part.strip() for part in description.split(",")]
    # Solo el sufijo del día identifica colores. Una opción desconocida no
    # convierte las demás en una selección inequívoca.
    colors = []
    unknown = False
    while parts:
        tokens = re.split(r"\s+o\s+|[/;]", parts[-1].casefold())
        options = [COLORS.get(token.strip()) for token in tokens]
        if not any(options):
            break
        unknown |= None in options
        colors[:0] = [option for option in options if option]
        parts.pop()
    if not parts or not all(parts):
        raise _Blocked("liturgia_descripcion_incompleta")
    return parts, colors, unknown


def _color(colors, unknown):
    if unknown or not colors:
        return "", "liturgia_color_no_confirmado"
    if len(colors) != 1:
        return "", "liturgia_color_alternativo"
    if colors[0] == "Azul":
        return "", "liturgia_color_sin_politica"
    return colors[0], ""


def _week(day, season, match):
    value, kind, suffix = match.groups()
    if season not in WEEKS or (kind.lower().startswith("dom") and day.weekday() != 6):
        raise _Blocked("liturgia_semana_incompatible")
    expected, limit = WEEKS[season]
    if season in ORDINARY and suffix.casefold() in ("del to", "de to"):
        suffix = expected
    if suffix.casefold() != expected.casefold():
        raise _Blocked("liturgia_tiempo_en_conflicto")
    number = int(value) if value.isdecimal() else (
        ROMAN.index(value.upper()) if value.upper() in ROMAN else 0)
    if not 1 <= number <= limit:
        raise _Blocked("liturgia_semana_invalida")
    if season == ADVENT and number != 1 + (day - advent(day.year)).days // 7:
        raise _Blocked("liturgia_semana_en_conflicto")
    return number


FAMILY = "La Sagrada Familia de Jesús, María y José"
FAMILY_TITLE = "Fiesta de la Sagrada Familia de Jesús, María y José"
NATIVITY_TITLE = "Solemnidad de la Natividad del Señor"
OCTAVE_FEASTS = {26: "San Esteban, protomártir", 27: "San Juan, apóstol y evangelista",
                 28: "Los Santos Inocentes, mártires"}


def _family_day(day):
    return day.weekday() == 6 or (day.day == 30 and date(day.year, 12, 25).weekday() == 6)


def _names(day, season):
    """Nombres admitidos solo si constan en la fuente. No calculan la celebración."""
    weekday = WEEKDAYS[day.weekday()]
    if season == LENT:
        if weekday == "Domingo":
            return ["Domingo de Ramos", "Domingo de Ramos de la Pasión del Señor"]
        if weekday in ("Lunes", "Martes", "Miércoles"):
            return [weekday + " Santo"] + (["Miércoles de Ceniza"] if weekday == "Miércoles" else [])
    if season == TRIDUUM:
        if weekday in ("Jueves", "Viernes", "Sábado"):
            return [weekday + " Santo"]
        if weekday == "Domingo":
            return ["Domingo de Pascua"]
    if season == EASTER:
        if weekday == "Domingo":
            return ["Domingo de Pascua", "Domingo de la Misericordia", "Domingo de Pentecostés",
                    "Ascensión del Señor"]
        return [weekday + " de la Octava de Pascua"] + (["Ascensión del Señor"] if weekday == "Jueves" else [])
    if season == CHRISTMAS:
        if day.month == 12 and day.day in (24, 25):
            return ["Navidad del Señor", "Natividad del Señor"]
        if day.month == 12 and day.day >= 26:
            if _family_day(day):
                return ["Sagrada Familia", FAMILY, FAMILY[3:]]
            names = [weekday + " de la Octava de Navidad"]
            if day.day in OCTAVE_FEASTS:
                names.append(OCTAVE_FEASTS[day.day])
            return names
        if (day.month, day.day) == (1, 1):
            return ["Santa María, Madre de Dios"]
        if day.month == 1:
            return ["Epifanía", "Epifanía del Señor", "Bautismo del Señor"]
    if season == ORDINARY[1]:
        if weekday == "Domingo":
            return ["Nuestro Señor Jesucristo, Rey del Universo"]
        if weekday == "Viernes":
            return ["Sagrado Corazón de Jesús"]
    return []


def _check_named_week(name, week):
    if name and week:
        if name == "Domingo de la Misericordia" and week == 2:
            return
        if (name == "Domingo de Pascua" or name.endswith(" de la Octava de Pascua")) and week == 1:
            return
        raise _Blocked("liturgia_semana_en_conflicto")


def _describe(day, season, parts):
    rank = ""
    week = None
    descriptors = []
    for part in parts:
        match = WEEK.fullmatch(part)
        if match:
            if week is not None:
                raise _Blocked("liturgia_semana_en_conflicto")
            week = _week(day, season, match)
        elif not rank and part.casefold() in RANKS:
            rank = part
        else:
            descriptors.append(part)
    if ((rank.casefold() in FERIAS and day.weekday() == 6)
            or (rank.casefold() == "domingo" and day.weekday() != 6)):
        raise _Blocked("liturgia_rango_en_conflicto")
    name = ""
    if descriptors:
        label = ", ".join(descriptors).casefold()
        octave = re.fullmatch(r"día ([5-7])[º°] (?:de la )?octava de navidad", label)
        if octave:
            if (season != CHRISTMAS or day.month != 12 or day.day != 24 + int(octave[1])
                    or rank.casefold() != "feria" or day.weekday() == 6 or week is not None):
                raise _Blocked("liturgia_octava_en_conflicto")
            label = WEEKDAYS[day.weekday()].casefold() + " de la octava de navidad"
        if ((day.month, day.day) == (12, 25) and season == CHRISTMAS and rank.casefold() == "solemnidad"
                and label == "en el día de la solemnidad"):
            label = "navidad del señor"
        for candidate in _names(day, season):
            detail = TRIDUUM_DETAILS.get(candidate)
            if label == candidate.casefold() or (detail and label == f"{candidate}, {detail}".casefold()):
                name = candidate
                break
        if not name:
            raise _Blocked("liturgia_descripcion_no_confirmada")
        _check_named_week(name, week)
    return week, rank, name


def _celebration(day, row, rank, name, week):
    value = _text(row.get("celebration"))
    heading = _text(row["heading"])
    if not value:
        raise _Blocked("liturgia_celebracion_ausente")
    if name:
        if value != heading and value.casefold() != name.casefold():
            raise _Blocked("liturgia_celebracion_en_conflicto")
        return name
    if value != heading and rank.casefold() in NAMED_RANKS:
        for candidate in _names(day, row["season"]):
            if value.casefold() == candidate.casefold():
                _check_named_week(candidate, week)
                return candidate
        if saint_observance(row) == "verificado":
            return value
    allowed = ("", "domingo") if day.weekday() == 6 else ("", *FERIAS)
    if value != heading or row["season"] not in WEEKS or rank.casefold() not in allowed:
        raise _Blocked("liturgia_celebracion_no_confirmada")
    return ""


def _confirm_week(day, row, week, required):
    headings = row.get("season_headings")
    distance = (day.weekday() + 1) % 7
    sunday = day - timedelta(days=distance)
    if headings is None or headings == []:
        if required and week is None:
            raise _Blocked("liturgia_domingo_sin_evidencia")
        return week, "encabezado" if week else "", {}
    if not isinstance(headings, list) or len(headings) != distance + 1 or sunday.isoformat() < row["valid_from"]:
        raise _Blocked("liturgia_semana_sin_continuidad")
    anchor_week = None
    for offset, heading in enumerate(headings[:-1]):
        current = sunday + timedelta(days=offset)
        parts, _, _ = _parts(current, _text(heading))
        number, _, _ = _describe(current, row["season"], parts)
        if offset == 0:
            anchor_week = number
        if number and (week or anchor_week) and number != (week or anchor_week):
            raise _Blocked("liturgia_semana_en_conflicto")
    if week is not None or not required:
        return week, "encabezado" if week else "", {}
    if anchor_week is None:
        raise _Blocked("liturgia_domingo_sin_semana")
    return anchor_week, "domingo", {"date": sunday.isoformat(), "heading": headings[0]}


def _ranked_title(name, rank):
    prefix = rank.capitalize()
    if name.casefold().startswith(prefix.casefold() + " "):
        return name
    first, _, rest = name.partition(" ")
    if first in ("El", "La", "Los", "Las"):
        return f"{prefix} del {rest}" if first == "El" else f"{prefix} de {first.lower()} {rest}"
    if name.startswith(("Sagrado Corazón", "Bautismo del Señor")):
        return f"{prefix} del {name}"
    if name.startswith(("Epifanía", "Ascensión", "Bienaventurada Virgen", "Virgen ")):
        return f"{prefix} de la {name}"
    return f"{prefix} de {name}"


def _title(day, season, name, week, rank):
    known = name in _names(day, season)
    if season == CHRISTMAS and ((day.month == 12 and day.day >= 25) or (day.month, day.day) == (1, 1)):
        if not known or (rank.casefold() in FERIAS and day.day not in (29, 30, 31)):
            raise _Blocked("liturgia_octava_en_conflicto")
        if day.month == 1:
            return "Solemnidad de Santa María, Madre de Dios"
        if day.day == 25:
            return NATIVITY_TITLE
        if _family_day(day):
            if rank.casefold() in FERIAS:
                raise _Blocked("liturgia_octava_en_conflicto")
            return FAMILY_TITLE
        if day.day in OCTAVE_FEASTS:
            if name != OCTAVE_FEASTS[day.day]:
                raise _Blocked("liturgia_octava_en_conflicto")
            return _ranked_title(name, "fiesta")
        if rank.casefold() in ("fiesta", "solemnidad"):
            raise _Blocked("liturgia_octava_en_conflicto")
        return f"{ROMAN[day.day - 24]} día de la Octava de Navidad"
    if name:
        if known and (season == TRIDUUM or name.startswith("Domingo ") or name.endswith(" de la Octava de Pascua")
                      or name.endswith(" Santo") or name == "Miércoles de Ceniza"):
            return name
        if rank.casefold() in ("fiesta", "solemnidad") and (known or day.weekday() != 6):
            return _ranked_title(name, rank)
        if not known:
            raise _Blocked("liturgia_titulo_sin_regla")
        return name
    weekday = WEEKDAYS[day.weekday()]
    if season == EASTER and week == 1:
        return "Domingo de Pascua" if day.weekday() == 6 else f"{weekday} de la Octava de Pascua"
    suffix = WEEKS[season][0]
    if day.weekday() == 6:
        return f"Domingo {ROMAN[week]} {suffix}"
    return f"{weekday} de la {ROMAN[week]} semana {suffix}"


def template_source(target):
    if target.endswith("-12-25"):
        return "plantilla_navidad"
    if date.fromisoformat(target).weekday() == 6:
        return "plantilla_dominical"
    return ""


def template_for(target, info):
    source = template_source(target)
    if source == "plantilla_dominical":
        return sunday_template(info)
    if (source == "plantilla_navidad" and info.get("season") == CHRISTMAS
            and info.get("title") in ("Navidad del Señor", NATIVITY_TITLE) and not info.get("reason")):
        label = "Navidad del Señor"
        return label, {saint_key(label): saint_key(label)}
    return "", {}


def sunday_template(info):
    """Return a public label and exact catalog aliases, never a person's name."""
    season, week = info.get("season"), info.get("week")
    title = info.get("title", "")
    if not title or season not in (*WEEKS, CHRISTMAS, TRIDUUM):
        return "", {}
    if season in WEEKS and type(week) is int and 1 <= week <= WEEKS[season][1] and (
            title == f"Domingo {ROMAN[week]} {WEEKS[season][0]}"):
        if season == ADVENT:
            label = f"{ROMAN[week]} Domingo de Adviento"
            numbers = [ROMAN[week], str(week), f"{week}º", ("", "primer", "segundo", "tercer", "cuarto")[week]]
            if week in (1, 3):
                numbers.append(numbers[-1] + "o")
            aliases = [pattern.format(n) for n in numbers for pattern in (
                "{} Domingo de Adviento", "Domingo {} de Adviento", "Domingo de Adviento {}",
                "{} Domingo del tiempo de Adviento", "Domingo {} del tiempo de Adviento",
                "{} Domingo Adviento", "Domingo {} Adviento", "Domingo Adviento {}")]
        else:
            label = "Domingo " + WEEKS[season][0]
            aliases = [label, "Domingo " + season_label(season)]
            if season not in ORDINARY:
                aliases.extend(["Domingo del tiempo de " + season_label(season), "Domingo " + season])
    elif season == CHRISTMAS and title in {"Sagrada Familia", FAMILY, FAMILY_TITLE}:
        label = "La Sagrada Familia"
        aliases = [label, FAMILY, "Sagrada Familia", "Fiesta de la Sagrada Familia", title]
    elif title.startswith("Domingo "):
        label, aliases = title, [title]
    elif season == ADVENT:
        return "", {}
    else:
        label = "Domingo de " + season_label(season).capitalize()
        if season in ORDINARY:
            label = "Domingo del tiempo ordinario"
        aliases = [label, "Domingo " + season]
    return label, {saint_key(name): saint_key(label) for name in aliases}


def liturgy(target, row) -> dict:
    """Analiza una fila ya validada por reading(); solo reason vacío habilita el armado."""
    row = row if isinstance(row, dict) else {}
    result = dict(title="", color="", colors=[], season=_text(row.get("season")), week=None,
                  week_source="", week_anchor={}, rank="", celebration="", reason="")
    try:
        day = _date(target, row)
        season = result["season"]
        if (season not in (*WEEKS, CHRISTMAS, TRIDUUM) or season != row.get("season")
                or season == ADVENT and not advent(day.year) <= day <= date(day.year, 12, 24)):
            raise _Blocked("liturgia_tiempo_no_confirmado")
        heading = _text(row.get("heading"))
        parts, colors, unknown = _parts(day, heading)
        result["colors"] = colors
        headings = row.get("season_headings")
        if isinstance(headings, list) and headings and _text(headings[-1]).casefold() != heading.casefold():
            raise _Blocked("liturgia_listado_en_conflicto")
        # The agreed heading can verify a color independently of the title.
        result["color"], result["reason"] = _color(colors, unknown)
        week, rank, name = _describe(day, season, parts)
        result["rank"] = rank
        name = _celebration(day, row, rank, name, week)
        result["celebration"] = name or rank
        if (season in WEEKS and name and name not in _names(day, season)
                and rank.casefold() not in ("fiesta", "solemnidad") and saint_observance(row) == "verificado"):
            name = ""  # La memoria sigue en celebration; el título depende de la semana.
        week, source, anchor = _confirm_week(day, row, week, required=not name)
        result.update(week=week, week_source=source, week_anchor=anchor)
        result["title"] = _title(day, season, name, week, rank)
        if not name and day.weekday() == 6:
            result["celebration"] = f"{ROMAN[week]} Domingo {WEEKS[season][0]}"
        elif not result["celebration"]:
            result["celebration"] = result["title"]
    except _Blocked as exc:
        result["reason"] = str(exc)
    return result
