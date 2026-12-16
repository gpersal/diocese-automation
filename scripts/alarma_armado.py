"""Hito B, fixtures only. No CLI, external panel driver or message transport."""

from collections import Counter
from copy import deepcopy
from dataclasses import dataclass, field
from datetime import date
from threading import Lock

from alarma_liturgia import sunday_template
from panel_catalog_match import (attested_gospel_books, coverage_reason, indexed, panel_reference_key,
                                 reference_key, saint_key, seasonal_rows, verified_editions)


FORM = ("date", "title", "author", "reflection", "color", "color_mode")
LINKS = ("gospel_id", "saint_id")
DETAILS = ("gospel_name", "gospel", "variant", "saint")
VISIBLE = FORM + DETAILS
LABELS = {
    "date": "Fecha", "title": "Título del día", "author": "Autor", "reflection": "Reflexión del día",
    "color": "Color del día", "color_mode": "Modo de color", "gospel_name": "Nombre del evangelio",
    "gospel": "Cita del evangelio", "variant": "Variante", "saint": "Santo del día",
    "gospel_id": "Asociación del evangelio", "saint_id": "Asociación del santo",
}
CREATED = "Días creados y verificados"
UNCERTAIN = "Guardados sin confirmar"


@dataclass
class FixturePanel:
    """A complete in-memory catalogue and a calendar with explicit absence evidence.

    Gospel fixtures include title, reference and variant; saint fixtures include name.
    Both use admin_id and the same coverage metadata as the editorial catalogue.
    A missing key in days does not establish absence: absent must attest it too.
    """

    as_of: str
    catalogue: dict
    absent: set[str]
    days: dict = field(default_factory=dict)
    default_color: str | None = None

    def __post_init__(self):
        from alarma_operativa import window

        self._locks = {target: Lock() for target in window(self.as_of)}

    def _save(self, form):
        target = form["date"]
        record = {key: form[key] for key in FORM + LINKS}
        if record["color_mode"] == "por defecto":
            record["color"] = self.default_color
        return self.days.setdefault(target, record) is record

    def _read(self, target):
        # Reopen the saved associations by ID, not by the expected citation or name.
        row = self.days.get(target)
        if not isinstance(row, dict):
            return {}
        result = {key: row.get(key) for key in FORM + LINKS}
        for kind, link, fields in (
            ("evangelios", "gospel_id", {"gospel_name": "title", "gospel": "reference", "variant": "variant"}),
            ("santos", "saint_id", {"saint": "name"}),
        ):
            matches = [item for item in self.catalogue[kind] if str(item.get("admin_id")) == str(row.get(link))]
            if len(matches) == 1:
                result.update({key: matches[0].get(source) for key, source in fields.items()})
        return result


def _visible(value):
    return (isinstance(value, str) and bool(value.strip()) and value.isprintable()
            and len(value) <= 240 and "<" not in value and ">" not in value and "://" not in value)


def _valid_form(form, liturgy):
    return (
        all(_visible(form.get(key)) for key in FORM + ("saint", "gospel", "variant"))
        and all(type(form.get(key)) in (str, int) and str(form[key]).strip() for key in LINKS)
        and form["author"].startswith("Monseñor ") and len(form["author"].split()) >= 3
        and form["reflection"] == "Reflexión del día:"
        and form["color_mode"] in ("seleccionado", "por defecto")
        and isinstance(liturgy, dict) and not liturgy.get("reason")
        and liturgy.get("title") == form["title"] and liturgy.get("color") == form["color"]
    )


def _eligible(day):
    if not all(isinstance(day.get(k), dict) for k in ("proposal", "assignment", "ordo", "saint_selection")):
        return False
    if not isinstance(day.get("catalogue"), list) or not all(isinstance(i, dict) for i in day["catalogue"]):
        return False
    form, assignment = day["proposal"], day["assignment"]
    ordo, selection = day["ordo"], day["saint_selection"]
    return (
        form.get("date") == day["date"] and _valid_form(form, ordo.get("liturgy"))
        and assignment.get("status") == "faltante" and assignment.get("day_observed") is False
        and not assignment.get("saint_identity_unverified")
        and assignment.get("gospel") == [] and assignment.get("saint") == []
        and assignment.get("comparison") == {"evangelio": "sin_asignar", "santo": "sin_asignar"}
        and ordo.get("status") == "verificado"
        and reference_key(ordo.get("citation")) == panel_reference_key(form["gospel"]) != ""
        and isinstance(ordo.get("provenance"), dict) and ordo["provenance"].get("variant") == form["variant"]
        and selection.get("status") == "verificado"
        and (selection.get("source") == "plantilla_dominical" if date.fromisoformat(day["date"]).weekday() == 6
             else selection.get("source") in ("ordo", "aci"))
    )


def _references(day, catalogue):
    from alarma_operativa import ACI_DAY_ALIASES

    form = day["proposal"]
    aliases = ACI_DAY_ALIASES.get(day["date"][5:], {}) if day["saint_selection"]["source"] == "aci" else {}
    if day["saint_selection"]["source"] == "plantilla_dominical":
        _, aliases = sunday_template(day["ordo"]["liturgy"])
        if saint_key(form["saint"]) not in aliases:
            return "sin_verificar", {}

    def saint_identity(name):
        key = saint_key(name)
        return aliases.get(key, key)

    expected = {}
    for kind, field_name, normalize, link, identity in (
        ("evangelios", "reference", panel_reference_key, "gospel_id", panel_reference_key(form["gospel"])),
        ("santos", "name", saint_identity, "saint_id", saint_identity(form["saint"])),
    ):
        rows = catalogue.get(kind)
        if not isinstance(rows, list):
            return "sin_verificar", {}
        index = indexed(rows, field_name, normalize)
        coverage = coverage_reason(catalogue, kind, index)
        if kind == "evangelios":
            rows = index.get(identity, {})
            books = attested_gospel_books(catalogue, coverage)
            if books and (identity[:2] in books or verified_editions(rows, identity)):
                coverage = "cobertura_verificada"
            index = {identity: seasonal_rows(rows, day["ordo"]["liturgy"].get("season"))}
        if coverage != "cobertura_verificada":
            return "sin_verificar", {}
        # A previously missing alternative may now make the choice ambiguous.
        candidates = [item for item in day["catalogue"] if item.get("kind") == kind]
        found = []
        for item in candidates:
            key = item.get("key")
            if (not key or normalize(item.get("identity")) != key or item.get("date") != day["date"]
                    or item.get("status") not in ("encontrado", "faltante")):
                return "sin_verificar", {}
            matches = index.get(key, {})
            if len(matches) > 1:
                return "ambiguo", {}
            if item["status"] == "encontrado":
                found.append(key)
            elif matches:
                return "ambiguo", {}
        if len(found) > 1:
            return "ambiguo", {}
        if found != [identity] or (kind == "evangelios" and len(candidates) != 1):
            return "sin_verificar", {}
        match = index.get(identity, {}).get(str(form[link]))
        if not match:
            return "sin_verificar", {}
        expected[link] = form[link]
        if kind == "evangelios":
            if match["reference"] != form["gospel"] or match.get("reference_literal") is False:
                return "sin_verificar", {}
            expected.update(gospel_name=match.get("title"), gospel=match["reference"], variant=match.get("variant"))
        else:
            expected["saint"] = match["name"]
    if expected["variant"] != form["variant"] or not all(_visible(expected[k]) for k in DETAILS):
        return "sin_verificar", {}
    return "", expected


def _compare(expected, observed):
    differences = []
    for field_name, wanted in expected.items():
        actual = observed.get(field_name)
        if actual == wanted:
            continue
        readable = _visible(actual)
        if field_name in LINKS:
            readable = readable or type(actual) is int
            wanted, actual = "ficha verificada", "otra ficha"
        differences.append(dict(field=LABELS[field_name], expected=wanted,
                                observed=actual if readable else "sin verificar",
                                reason="valor diferente" if readable else "lectura incompleta"))
    return differences


def _assemble(day, panel, evidence):
    target = day["date"]
    if not _eligible(day):
        return "sin_verificar"
    problem, references = _references(day, panel.catalogue)
    if problem:
        return problem
    if target in panel.days:
        try:
            current = panel._read(target)
        except (TimeoutError, ConnectionError):
            return "sin_verificar"
        if not current or current.get("date") != target:
            return "sin_verificar"
        if any(current.get(k) and current[k] != references[k] for k in LINKS):
            return "ambiguo"
        if not all(current.get(k) for k in LINKS + DETAILS):
            return "pendiente_editorial"
        return "ambiguo" if _compare(references, current) else "ya_asignado"
    if day["status"] != "listo_para_armar" or target not in panel.absent:
        return "sin_verificar"

    form = day["proposal"]
    expected = {key: form[key] for key in FORM}
    expected.update(references)
    # Consume the absence proof even if the simulated acknowledgment is lost.
    panel.absent.remove(target)
    problems = []
    try:
        saved = panel._save(form)
    except (TimeoutError, ConnectionError):
        saved = None
    if saved is False:
        return "sin_verificar"
    if saved is not True:
        problems.append(dict(field="Guardado", reason="respuesta incierta"))
    try:
        observed = panel._read(target)
        if not isinstance(observed, dict) or not observed:
            problems.append(dict(field="Relectura", reason="lectura incompleta"))
        else:
            problems.extend(_compare(expected, observed))
    except (TimeoutError, ConnectionError):
        problems.append(dict(field="Relectura", reason="lectura interrumpida"))
    if problems:
        evidence[target] = {"problems": problems}
        return "guardado_no_confirmado"
    evidence[target] = {"values": {k: observed[k] for k in VISIBLE}}
    return "dia_creado"


def simulate(report, panel):
    """Return a new report. Only the fixture retains calendar state across runs."""
    if type(panel) is not FixturePanel:
        raise TypeError("Se requiere un FixturePanel en memoria")
    result = deepcopy(report)
    result.pop("armado", None)
    evidence = {}
    dates = Counter(day.get("date") for day in result["days"])
    for day in result["days"]:
        if not day.get("proposal") or day.get("status") not in (
                "listo_para_armar", "dia_creado", "guardado_no_confirmado"):
            continue
        target = day.get("date")
        lock = panel._locks.get(target)
        if not lock or dates[target] != 1:
            day["status"] = "sin_verificar"
        else:
            with lock:
                if result.get("timezone") != "America/Bogota" or result.get("as_of") != panel.as_of:
                    day["status"] = "sin_verificar"
                else:
                    day["status"] = _assemble(day, panel, evidence)
        if day["status"] in {"sin_verificar", "guardado_no_confirmado"}:
            result["verification_status"] = "incomplete"
        if day["status"] == "sin_verificar":
            result["issues"].append(dict(stage="armado", reason="revalidacion_no_acreditada",
                                         dates=[target], attempts=1))
    if evidence:
        result["armado"] = evidence
    return result


def _created(values):
    return "\n".join((
        f"Día creado y verificado: {values['date']}",
        f"Título del día: {values['title']}",
        f"Fecha: {values['date']}",
        f"Evangelio del día: {values['gospel_name']} ({values['gospel']})",
        f"Santo del día: {values['saint']}",
        f"Color del día: {values['color']} ({values['color_mode']})",
        f"Autor: {values['author']}",
        f"Reflexión del día: «{values['reflection']}»",
    ))


def notice_sections(report) -> dict[str, list[str]]:
    """Render only this run's readback, never proposed form values."""
    groups = {CREATED: [], UNCERTAIN: []}
    for day in sorted(report["days"], key=lambda row: row["date"]):
        if day["status"] not in ("dia_creado", "guardado_no_confirmado"):
            continue
        target = day["date"]
        data = report.get("armado", {}).get(target, {})
        values = data.get("values", {})
        if (day["status"] == "dia_creado" and values.get("date") == target
                and all(_visible(values.get(k)) for k in VISIBLE)):
            groups[CREATED].append(_created(values))
            continue
        lines = [f"Guardado sin confirmar: {target}"]
        problems = data.get("problems") or [{"field": "Relectura", "reason": "lectura incompleta"}]
        for problem in problems:
            lines.extend((f"Campo: {problem['field']}", f"Motivo: {problem['reason']}"))
            if "expected" in problem:
                lines.extend((f"Esperado: {problem['expected']}", f"Observado: {problem['observed']}"))
        groups[UNCERTAIN].append("\n".join(lines))
    return groups
