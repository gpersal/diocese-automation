"""Build the seven-day read-only editorial report and its unsent notice."""

import argparse
from collections import defaultdict
from datetime import date, datetime, timedelta
from html import escape
import json
import os
from pathlib import Path
import re
import sys
from zoneinfo import ZoneInfo

from alarma_ordo import ORIGIN, reading, saint_observance
from alarma_liturgia import ROMAN, liturgy, template_for, template_source
from alarma_armado import notice_sections
import alarma_revision
from panel_catalog_match import (RECONCILED_INVENTORY, attested_gospel_books, classify, coverage_reason,
                                 covered_for_match, indexed,
                                 panel_reference_key, panel_season, reference_key, related_saint_keys,
                                 saint_key, season_label, seasonal_rows)

KINDS = {"evangelios": ("reference", panel_reference_key), "santos": ("name", saint_key)}
EDITORIAL = {"faltante", "ambiguo"}
NAME_PART = r"[^\W\d_]+(?:['’.-][^\W\d_]+)*"
AUTHOR = re.compile(rf"Monseñor {NAME_PART}(?: {NAME_PART})+")
ACI_DAY_ALIASES = {
    "12-16": {"san jose manyanet y vives": "san josep manyanet y vives"},
    "12-17": {"san lazaro de betania": "san lazaro"},
    "12-18": {"san modesto de jerusalen": "san modesto",
              "san modesto patriarca de jerusalen": "san modesto",
              "san modesto arzobispo de jerusalen": "san modesto",
              "san modesto obispo de jerusalen": "san modesto",
              "virgen de la o": "santa maria de la o",
              "virgen de la esperanza": "santa maria de la o",
              "nuestra senora de la dulce espera": "santa maria de la o"},
}


def today():
    return datetime.now(ZoneInfo("America/Bogota")).date().isoformat()


def window(as_of):
    start = date.fromisoformat(as_of)
    return [(start + timedelta(days=days)).isoformat() for days in range(1, 8)]


def by_date(data):
    rows = defaultdict(list)
    for item in list_rows(data, "items"):
        if isinstance(item.get("date"), str):
            rows[item["date"]].append(item)
    return rows


def list_rows(data, key):
    value = data.get(key)
    return value if isinstance(value, list) and all(isinstance(row, dict) for row in value) else []


def one(rows):
    return rows[0] if len(rows) == 1 else {}


def sunday_inventory(rows):
    """Report only counts for known liturgical categories, never panel labels or IDs."""
    counts = defaultdict(int)
    for row in rows:
        words = saint_key(row.get("name")).split()
        if "domingo" not in words or words[:2] in (["santo", "domingo"], ["san", "domingo"]):
            continue
        season = next((s for s in ("adviento", "ordinario", "cuaresma", "pascua", "navidad")
                       if s in words), "otro")
        if season == "adviento":
            number = next((str(n) for n in range(1, 5) if ROMAN[n].lower() in words or str(n) in words
                           or ("", "primer", "segundo", "tercer", "cuarto")[n] in words), "?")
            season += " " + number
        counts[season] += 1
    return dict(sorted(counts.items()))


def match_assignment(values, expected, normalize, *, known, read, optional=False):
    if not read:
        return "sin_verificar"
    if len(values) > 1:
        return "multiple"
    if not values:
        return "coincide" if known and optional else "sin_asignar"
    key = normalize(values[0])
    if not known or not key:
        return "sin_verificar"
    return "coincide" if key in expected else "no_coincide"


def build(as_of, ordo, aci, panel, assignments, targeted=None, diagnostics=None, *, author="", reviews=None):
    ordo_by_day, aci_by_day, assignments_by_day = map(by_date, (ordo, aci, assignments))
    dates = window(as_of)
    targeted, diagnostics = targeted or {}, dict(diagnostics or {})
    if diagnostics.get("panel", {}).get("reason"):
        for stage in ("catalogo", "asignaciones", "busqueda"):
            diagnostics.setdefault(stage, diagnostics["panel"])
    panel_available = bool(panel)
    panel = dict(panel)
    for kind in KINDS:
        if kind in panel and not list_rows(panel, kind) and panel[kind] != []:
            del panel[kind]
    for key in ("coverage", "summary"):
        panel[key] = panel[key] if isinstance(panel.get(key), dict) else {}
    panel["coverage"] = {kind: data for kind, data in panel["coverage"].items() if isinstance(data, dict)}
    if not isinstance(panel["summary"].get("errors", []), list):
        panel["summary"]["errors"] = ["lectura_con_errores"]
    inventory = {kind: indexed(list_rows(panel, kind), field, normalizer)
                 for kind, (field, normalizer) in KINDS.items()}
    observed = {kind: indexed(list_rows(targeted, kind), field, normalizer)
                for kind, (field, normalizer) in KINDS.items()}
    coverage = {kind: coverage_reason(panel, kind, index) for kind, index in inventory.items()}
    catalogue_stage = {kind: {"coverage": coverage[kind], "observed": len(list_rows(panel, kind))} for kind in KINDS}
    books = attested_gospel_books(panel, coverage["evangelios"])
    catalogue_stage["evangelios"]["books"] = sorted(books)
    catalogue_stage["evangelios"]["blank"] = sum(not row.get("reference") for row in list_rows(panel, "evangelios"))
    for kind in KINDS:
        stats = targeted.get("diagnostics", {})
        stats = stats.get(kind) if isinstance(stats, dict) else None
        if isinstance(stats, dict):
            catalogue_stage[kind]["search"] = {k: int(stats.get(k, 0)) for k in (
                "control", "responses", "explicit_empty", "confirmed", "queries_completed", "queries_failed",
            ) if isinstance(stats.get(k, 0), int)}
    searches = targeted.get("completed_identities", {})
    if not isinstance(searches, dict):
        searches = {}
    problems = defaultdict(list)

    def issue(stage, target, row, default):
        attempts, reason = row.get("attempts"), row.get("reason")
        diag = diagnostics.get(stage, {})
        reason = reason or diag.get("reason") or default
        if not isinstance(reason, str) or not re.fullmatch(r"[a-z0-9_:,]+", reason):
            reason = default
        attempts = attempts if type(attempts) is int else diag.get("attempts", 0)
        problems[stage, attempts, reason].append(target)

    def compare(target, kind, identity, key, aliases=None, *, season=""):
        index = inventory[kind]
        found = dict(observed[kind].get(key, {}))
        if aliases:
            index = {key: dict(index.get(key, {}))}
            for alias, normalized in aliases.items():
                if normalized == key:
                    index[key].update(inventory[kind].get(alias, {}))
                    found.update(observed[kind].get(alias, {}))
        rows = index.get(key, {})
        field = KINDS[kind][0]
        if any(uid in rows and rows[uid][field] != row[field] for uid, row in found.items()):
            return dict(date=target, kind=kind, identity=identity, key=key, status="sin_verificar",
                        reason="inventario_discrepante")
        if kind == "evangelios":
            choices = seasonal_rows(rows | found, season)
            if (rows or found) and not choices:
                return dict(date=target, kind=kind, identity=identity, key=key, status="sin_verificar",
                            reason="variante_de_tiempo_no_acreditada")
            index = {key: {uid: rows[uid] for uid in choices if uid in rows}}
            found = {uid: found[uid] for uid in choices if uid in found}
        complete = covered_for_match(coverage[kind], index.get(key),
                                     book_verified=kind == "evangelios" and key[:2] in books)
        status, reason, ids = classify(index, key, complete)
        if len(set(ids) | set(found)) > 1:
            status, reason = "ambiguo", "varias_coincidencias"
        elif status == "faltante" and found:
            status, reason = "sin_verificar", "inventario_discrepante"
        elif (ids or found) and not complete:
            status, reason = "presente_sin_unicidad", "coincidencia_observada"
        elif kind == "santos" and status == "faltante" and not template_source(target) and related_saint_keys(
                key, inventory[kind].keys() | observed[kind].keys()):
            status, reason = "sin_verificar", "ficha_relacionada"
        if status == "faltante" and not (isinstance(searches.get(kind), list) and key in searches[kind]):
            status, reason = "sin_verificar", "busqueda_dirigida_no_acreditada"
        if status == "encontrado":
            selected[kind, key] = index[key][ids[0]]
            if kind == "evangelios" and panel_season(selected[kind, key]["reference"]):
                reason = "variante_del_tiempo"
        return {"date": target, "kind": kind, "identity": identity, "key": key, "status": status, "reason": reason}

    days = []
    for target in dates:
        selected = {}
        proposal = None
        raw_ordo = one(ordo_by_day[target])
        citation, reason, provenance = reading(ordo_by_day[target], target)
        if not citation:
            issue("ordo", target, {**raw_ordo, "reason": reason if raw_ordo or not diagnostics.get("ordo") else ""}, reason)
        ordo_day = dict(status="verificado" if citation else "sin_verificar", citation=citation,
                        reason=reason, provenance={"source": ORIGIN + "/liturgico", **provenance})
        fields = liturgy(target, raw_ordo) if provenance else {}
        ordo_day["liturgy"] = fields
        saint_day = one(aci_by_day[target])
        candidates = list_rows(saint_day, "candidates")
        observance = saint_observance(provenance)
        aliases = ACI_DAY_ALIASES.get(target[5:], {}) if observance == "sin_santo_aplicable" else {}

        def day_key(name):
            key = saint_key(name)
            return aliases.get(key, key)

        aci_names = {day_key(row.get("name")): row.get("name") for row in candidates}
        aci_status = saint_day.get("status")
        if "" in aci_names or not (aci_status == "verificado" and aci_names or
                                   aci_status == "sin_santo_en_aci" and saint_day.get("candidates") == []):
            aci_status = "sin_verificar"
            aci_names = {}
        selection = {"source": "ordo", "status": observance}
        future_saints = []
        template = template_source(target)
        if template:
            # Historical saints must never participate in assignment or approval.
            historical = dict(aci_names)
            if observance == "verificado":
                name = provenance["celebration"]
                historical[saint_key(name)] = name
            for key, name in historical.items():
                item = compare(target, "santos", name, key, aliases)
                item["ordo"] = observance == "verificado" and key == saint_key(provenance["celebration"])
                future_saints.append(item)
            if aci_status == "sin_verificar":
                issue("aci", target, saint_day, "aci_fecha_sin_cobertura")
            label, aliases = template_for(target, fields)
            names = {saint_key(label): label} if label else {}
            selection = {"source": template, "status": "verificado" if label else "sin_verificar"}
            if not label and citation:
                issue("ordo", target, {}, "plantilla_tiempo_sin_verificar")
        elif observance == "verificado":
            name = provenance["celebration"]
            if target.endswith("-12-28") and saint_key(name) == "los santos inocentes martires":
                aliases = {saint_key("Santos Inocentes, mártires"): saint_key(name)}
            names = {saint_key(name): name}
        elif observance == "sin_santo_aplicable":
            names = aci_names
            selection.update(source="aci", status=aci_status)
            if aci_status == "sin_verificar":
                issue("aci", target, saint_day, "aci_fecha_sin_cobertura")
        else:
            # Evidence for review only: keep selection unverified and never substitute a feast.
            catalogue_failed = diagnostics.get("catalogo", {}).get("reason") and not panel_available
            names = aci_names if observance == "sin_verificar" and not provenance and not catalogue_failed else {}
            if names:
                selection["source"] = "aci"
            if observance == "sin_verificar" and provenance:
                issue("ordo", target, {"attempts": raw_ordo.get("attempts")}, "ordo_santoral_no_acreditado")
        known_saint = selection["status"] in {"verificado", "sin_santo_en_aci"}
        season = fields.get("season", "") if not fields.get("reason") else ""
        expectations = ([compare(target, "evangelios", citation, reference_key(citation), season=season)]
                        if citation else [])
        expectations += [compare(target, "santos", name, key, aliases) for key, name in names.items()]
        for kind in KINDS:
            scoped = [item for item in expectations if item["kind"] == kind and
                      item["status"] in {"sin_verificar", "presente_sin_unicidad"}]
            for reason in sorted({item["reason"] for item in scoped}):
                stage = "busqueda" if reason == "busqueda_dirigida_no_acreditada" else "catalogo"
                reported = "" if diagnostics.get(stage, {}).get("reason") and (not panel_available or stage == "busqueda") else reason
                issue(stage, target, {"reason": reported}, reason)
        assigned = one(assignments_by_day[target])
        day_status = assigned.get("status", "sin_verificar")
        observed_gospel, observed_saint = assigned.get("gospel", []), assigned.get("saint", [])
        if (day_status not in {"presente", "faltante", "ambiguo", "sin_verificar"}
                or not all(isinstance(values, list) and all(isinstance(value, str) for value in values)
                           for values in (observed_gospel, observed_saint))
                or day_status == "faltante" and (observed_gospel or observed_saint or
                    assigned.get("day_observed") or assigned.get("saint_observed"))):
            day_status = "sin_verificar"
        assignment = {"status": day_status, "reason": assigned.get("reason", ""),
                      "gospel": observed_gospel if isinstance(observed_gospel, list) else [],
                      "saint": observed_saint if isinstance(observed_saint, list) else [],
                      "day_observed": assigned.get("day_observed") is True or day_status == "presente"}
        if assigned.get("saint_observed") is True:
            assignment["saint_identity_unverified"] = True
        if not template and observance == "sin_verificar" and aci_status == "verificado":
            selection["aci_provisional"] = match_assignment(
                assignment["saint"], aci_names.keys(), saint_key, known=True, read=day_status == "presente")
        assignment["comparison"] = {
            "evangelio": match_assignment(assignment["gospel"], {reference_key(citation)}, panel_reference_key,
                                           known=bool(citation), read=day_status in {"presente", "faltante"} or (
                                               day_status == "sin_verificar" and bool(assigned.get("day_observed"))
                                               and bool(assignment["gospel"]))),
            "santo": match_assignment(assignment["saint"], names.keys(), day_key,
                                      known=known_saint, read=day_status in {"presente", "faltante"},
                                      optional=selection["status"] == "sin_santo_en_aci"),
        }
        if assignment["comparison"]["evangelio"] == "coincide" and len(assignment["gospel"]) == 1:
            assigned_season = panel_season(assignment["gospel"][0])
            tagged = any(panel_season(r["reference"]) for r in
                         inventory["evangelios"].get(reference_key(citation), {}).values())
            if assigned_season and season and assigned_season != season_label(season):
                assignment["comparison"]["evangelio"] = "no_coincide"
            elif (tagged and not assigned_season) or (assigned_season and not season):
                assignment["comparison"]["evangelio"] = "sin_verificar"
        comparisons = set(assignment["comparison"].values())
        state = "sin_verificar"
        saints = [item for item in expectations if item["kind"] == "santos"]
        available = [item for item in saints if item["status"] == "encontrado"]
        ready_saint = (selection["status"] == "verificado" and len(available) == 1 and
                       all(item["status"] in {"encontrado", "faltante"} for item in saints))
        if day_status == "sin_verificar":
            reason = ("asignacion_fecha_duplicada" if len(assignments_by_day[target]) > 1
                      else "asignacion_estado_no_acreditado" if assigned else "asignacion_sin_evidencia")
            issue("asignaciones", target, assigned, reason)
        elif day_status == "ambiguo" or selection["status"] == "ambiguo" or comparisons & {"no_coincide", "multiple"}:
            state = "ambiguo"
        elif citation and known_saint:
            # Only one saint is assigned. Missing alternatives stay in the notice.
            if "sin_verificar" in comparisons:
                issue("asignaciones", target, assigned, "asignacion_identidad_no_acreditada")
            elif comparisons == {"coincide"}:
                state = "ya_asignado"
            elif day_status == "presente":
                state = "pendiente_editorial"
            elif not saints:
                issue("armado", target, {}, "santo_no_elegido")
            elif day_status == "faltante" and expectations[0]["status"] == "encontrado" and ready_saint:
                gospel = selected["evangelios", expectations[0]["key"]]
                saint = selected["santos", available[0]["key"]]
                variant = provenance["variant"]
                # A single Mass is identified by its complete citation. Special
                # variants require an explicit matching declaration in the catalogue.
                if gospel.get("variant", "misa_unica") != variant:
                    issue("armado", target, {}, "variante_de_ficha_no_acreditada")
                elif gospel.get("reference_literal") is False:
                    issue("armado", target, {}, "cita_literal_no_acreditada")
                elif fields.get("reason") or not fields.get("title") or not fields.get("color"):
                    issue("armado", target, {"attempts": raw_ordo.get("attempts", 1)},
                          fields.get("reason") or "metadatos_liturgicos_incompletos")
                elif not author or not AUTHOR.fullmatch(author):
                    issue("armado", target, {}, "autor_diocesano_no_configurado")
                else:
                    state = "listo_para_armar"
                    proposal = dict(date=target, title=fields["title"], author=author,
                                    reflection="Reflexión del día:", color=fields["color"],
                                    color_mode="seleccionado", gospel=gospel["reference"], variant=variant,
                                    saint=saint["name"], gospel_id=gospel["admin_id"],
                                    saint_id=saint["admin_id"])
            elif len(available) > 1:
                state = "ambiguo"
            elif any(item["status"] in EDITORIAL for item in expectations):
                state = "pendiente_editorial"
        days.append(dict(date=target, status=state, ordo=ordo_day, saint_selection=selection,
                         aci={"status": aci_status, "source": saint_day.get("source"),
                              "candidates": [row for row in candidates if day_key(row.get("name")) in aci_names]},
                         catalogue=expectations, assignment=assignment))
        if template:
            days[-1]["future_saints"] = future_saints
        if proposal:
            days[-1]["proposal"] = proposal
        if reviews is not None:
            key = reference_key(citation)
            existing = inventory["evangelios"].get(key, {})
            matches = list(seasonal_rows(existing, season).values())
            trusted = covered_for_match(coverage["evangelios"], matches, book_verified=key[:2] in books)
            for identifier, row in observed["evangelios"].get(key, {}).items():
                if identifier not in existing or row["reference"] != existing[identifier]["reference"]:
                    trusted = False
            pick = selected.get(("santos", available[0]["key"])) if ready_saint else None
            reviews.append(alarma_revision.project_day(
                days[-1], author if AUTHOR.fullmatch(author) else "", matches, pick,
                trusted_listing=trusted))
    return {"schema_version": "dios_hoy.alarma.operativa.v2", "timezone": "America/Bogota",
            "as_of": as_of, "days": days, "items": [item for day in days for item in day["catalogue"]],
            "catalogue_stage": catalogue_stage,
            "verification_status": "incomplete" if problems else "verified",
            "issues": [dict(stage=stage, attempts=attempts, reason=reason, dates=sorted(set(affected)))
                       for (stage, attempts, reason), affected in problems.items()]}


def template_name(day):
    return ("Plantilla de Navidad" if day["saint_selection"]["source"] == "plantilla_navidad"
            else "Plantilla dominical")


def sections(report):
    editorial, ready = [], []
    for day in report["days"]:
        for item in day["catalogue"]:
            if item["status"] in EDITORIAL:
                kind = (template_name(day).lower() if "future_saints" in day and item["kind"] == "santos"
                        else item["kind"])
                editorial.append(f"{day['date']} | {kind} | {item['identity']} | {item['status']}")
        if day["assignment"]["status"] == "ambiguo":
            editorial.append(f"{day['date']} | registro del dia ambiguo")
        if day["assignment"]["status"] == "presente" and "sin_asignar" in day["assignment"]["comparison"].values():
            editorial.append(f"{day['date']} | día existente incompleto; no se modifica")
        if day["saint_selection"]["status"] == "ambiguo":
            editorial.append(f"{day['date']} | celebraciones alternativas del Ordo sin resolver")
        if day["status"] == "ambiguo" and day["assignment"]["comparison"]["santo"] == "sin_asignar" and sum(
                item["kind"] == "santos" and item["status"] == "encontrado" for item in day["catalogue"]) > 1:
            editorial.append(f"{day['date']} | varios santos disponibles; falta elegir uno")
        for kind, comparison in day["assignment"]["comparison"].items():
            if comparison in {"no_coincide", "multiple"}:
                field = template_name(day).lower() if "future_saints" in day and kind == "santo" else kind
                editorial.append(f"{day['date']} | asignacion de {field}: {comparison}")
        if day["status"] == "listo_para_armar":
            ready.append(day["date"])
        elif day.get("proposal") and day["status"] in {"ambiguo", "pendiente_editorial"}:
            editorial.append(f"{day['date']} | revisión previa al armado: {day['status']}")
    failures = [f"{item['stage']}: {item['reason']} (intentos: {item['attempts']}) | {', '.join(item['dates'])}"
                for item in report["issues"]]
    for item in report["items"]:
        if item["reason"] == "ficha_relacionada":
            failures.append(f"{item['date']} | identidad de la fuente por cotejar: {item['identity']}")
    return {"Faltantes o ambigüedades confirmados": editorial, "Listos para armar": ready, "Fallos técnicos": failures}


def notice(report):
    groups = sections(report)
    groups.update(notice_sections(report))
    if not any(groups.values()):
        return "Sin pendientes: las siete fechas quedaron verificadas."
    return "\n\n".join(title + "\n" + "\n".join("- " + row for row in rows) for title, rows in groups.items() if rows)


def deliver_notice(report, transport):
    return transport(notice(report))


def github_summary(report):
    # Publish only statuses and public source data, never observed panel references or IDs.
    lines = ["# Alarma editorial · solo_resumen", "", f"Verificación: **{report['verification_status']}**", ""]
    if report.get("time_warning"):
        lines.extend([report["time_warning"], ""])
    for kind, value in report["catalogue_stage"].items():
        lines.append(f"- Catálogo {kind}: {value['observed']} fichas observadas; {value['coverage']}.")
        if value.get("books"):
            lines.append("- Cobertura por libro acreditada: " + ", ".join(value["books"]) + ".")
        if value.get("blank"):
            lines.append(f"- Fichas sin cita en el inventario: {value['blank']}.")
        if value.get("search"):
            lines.append("- Filtros " + kind + ": " + ", ".join(f"{k}={v}" for k, v in value["search"].items()))
    lines.extend(("",
                  "| Fecha | Ordo (cita y procedencia) | Santo y fuente | Catálogo (estados) | Asignación | Día |",
                  "| --- | --- | --- | --- | --- | --- |"))
    for day in report["days"]:
        ordo = day["ordo"]
        p = ordo["provenance"]
        counts = defaultdict(int)
        for item in day["catalogue"]:
            counts[item["kind"] + " " + item["status"]] += 1
        origin = f"[{p['edition']}]({ORIGIN}/liturgico)" if p.get("edition") else "[Ordo](" + ORIGIN + "/liturgico)"
        evidence = (escape(ordo["citation"]) + " · " + origin + " · " + p["variant"]) if ordo["citation"] else "sin_verificar · " + origin
        if p.get("observation"):
            evidence += " (rango del resumen corregido)"
        if p.get("celebration_choice"):
            evidence += " · " + escape(p["celebration_choice"])
        if p.get("reading_form") == "larga":
            evidence += " · forma larga"
        if p.get("acquisition") == "archivo_autorizado" and ordo["citation"]:
            evidence += " · archivo autorizado"
        if p.get("acquisition") == "browser_run" and ordo["citation"]:
            evidence += " · Browser Run " + escape(p["extracted_at"])
        if p.get("acquisition") == "ordo_local" and ordo["citation"]:
            evidence += " · Ordo en navegador local " + escape(p["extracted_at"])
        if p.get("reading_view") and ordo["citation"]:
            evidence += " · [Lecturas del día](" + p["reading_view"] + ")"
            if p.get("summary_citation"):
                evidence += " · resumen: " + escape(p["summary_citation"])
        aci_url = "https://www.aciprensa.com/santos/mes/" + str(date.fromisoformat(day["date"]).month)
        selection = day["saint_selection"]
        saint = (f"[ACI]({aci_url}): {selection['status']} ({len(day['aci']['candidates'])})"
                 if selection["source"] == "aci" else "Ordo: " + selection["status"])
        if "future_saints" in day:
            template = next((i for i in day["catalogue"] if i["kind"] == "santos"), {})
            saint = template_name(day) + ": " + template.get("status", "sin_verificar")
            history = ", ".join(escape(i["identity"]) + ": " + i["status"] for i in day["future_saints"])
            saint += ("; no asignar: " if selection["source"] == "plantilla_navidad" else "; solo otros años: ")
            saint += history or "sin referencia"
        if "aci_provisional" in selection:
            saint += f"; [ACI]({aci_url}) provisional: {selection['aci_provisional']}"
        assignment = day["assignment"]
        observed = ("; fecha observada" if assignment["day_observed"] else "")
        if assignment["gospel"] or assignment["saint"]:
            observed += f"; evangelios observados: {len(assignment['gospel'])}; santos observados: {len(assignment['saint'])}"
        if assignment.get("saint_identity_unverified"):
            observed += "; hay santo asignado, identidad sin verificar"
        observed += "; " + "; ".join(f"{kind}: {status}" for kind, status in assignment["comparison"].items())
        lines.append(f"| {day['date']} | {evidence} | {saint} | "
                     f"{', '.join(f'{status}: {count}' for status, count in sorted(counts.items())) or 'sin cotejo'} | "
                     f"{assignment['status']}{observed} | {day['status']} |")
    if any(day["ordo"].get("liturgy") for day in report["days"]):
        lines.extend(("", "## Metadatos litúrgicos", ""))
        for day in report["days"]:
            info = day["ordo"].get("liturgy") or {}
            if not info:
                continue
            anchor = info["week_anchor"]
            provenance = (f"domingo {anchor['date']}: {anchor['heading']}" if anchor else info["week_source"])
            color = " o ".join(info["colors"]) or "sin verificar"
            pieces = [day["date"], info["title"], info["celebration"], color, provenance, info["reason"]]
            lines.append("- " + " · ".join(escape(str(value)) for value in pieces if value))
    for title, rows in sections(report).items():
        if rows:
            lines.extend(("", "## " + title, "", *("- " + escape(row) for row in rows)))
    if not any(sections(report).values()) and not report.get("armado"):
        lines += ["", "Sin pendientes: las siete fechas quedaron verificadas."]
    return "\n".join(lines) + "\n"


def load(path):
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


def panel_inputs_verified(report, panel, diagnostics):
    return (
        panel.get("source") == "panel-readonly-playwright"
        and all(stage["observed"] and stage["coverage"] in RECONCILED_INVENTORY
                for stage in report["catalogue_stage"].values())
        and not any(diagnostics.get(stage, {}).get("reason") for stage in
                    ("panel", "catalogo", "asignaciones", "busqueda"))
        and len(report["days"]) == 7
        and all(day["assignment"]["status"] != "sin_verificar" for day in report["days"])
    )


def verified_dates(report, panel, *, acquisition="browser_run"):
    """Technical coverage, independent of whether an editor has created a day."""
    if (panel.get("source") != "panel-readonly-playwright" or
            any(not stage["observed"] or stage["coverage"] not in RECONCILED_INVENTORY
                for stage in report["catalogue_stage"].values())):
        return []
    return [day["date"] for day in report["days"] if (
        day["ordo"]["status"] == "verificado" and day["ordo"]["citation"]
        and day["ordo"]["provenance"].get("acquisition") == acquisition
        and day["saint_selection"]["status"] != "sin_verificar"
        and day["assignment"]["status"] in {"presente", "faltante", "ambiguo"}
        and all(item["status"] != "sin_verificar" or item.get("reason") in
                {"ficha_relacionada", "variante_de_tiempo_no_acreditada"}
                for item in day["catalogue"]))]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--as-of", default=today())
    parser.add_argument("--directory", type=Path)
    parser.add_argument("--dates", action="store_true")
    parser.add_argument("--preliminary", action="store_true")
    parser.add_argument("--preview-paths", action="store_true")
    parser.add_argument("--check-remote", action="store_true")
    parser.add_argument("--check-panel", action="store_true")
    args = parser.parse_args()
    if args.dates:
        print(*window(args.as_of))
        return
    inputs = [load(args.directory / (name + ".json")) for name in
              ("ordo", "aci", "catalogue", "assignments", "targeted", "diagnostics")]
    private = (os.environ.get("ALARMA_REVISION_PRIVADA") == "1" and args.check_remote
               and not args.preliminary and not args.check_panel)
    preview = args.preview_paths and os.environ.get("ALARMA_REVISION_PRIVADA") == "1"
    reviews = [] if private or preview else None
    report = build(args.as_of, *inputs, author=os.environ.get("DIOCESIS_AUTHOR_NAME", "").strip(),
                   reviews=reviews)
    if inputs[2].get("time_warning"):
        report["time_warning"] = inputs[2]["time_warning"]
    if args.preview_paths:
        print(json.dumps(alarma_revision.preview_paths(reviews or [])))
        return
    if args.check_panel:
        print("Domingos por categoría:", sunday_inventory(list_rows(inputs[2], "santos")))
        for kind, stage in report["catalogue_stage"].items():
            print(f"Catálogo {kind}: {stage['observed']} fichas; {stage['coverage']}.")
        total = sum(day["assignment"]["status"] != "sin_verificar" for day in report["days"])
        print(f"Calendario: {total}/7 fechas leídas. Sin consulta al Ordo, ACI ni correo.")
        for issue in report["issues"]:
            if issue["stage"] in {"catalogo", "asignaciones", "busqueda"}:
                print(f"{issue['stage']}: {issue['reason']}")
        if not panel_inputs_verified(report, inputs[2], inputs[5]):
            raise SystemExit("Lectura del panel incompleta.")
        return
    if args.preliminary:
        # Search all known identities, including apparent misses, before confirming absence.
        preliminary = {"items": [
            {**item, "status": "sin_verificar"} for day in report["days"]
            for item in day["catalogue"] + day.get("future_saints", [])
            if item["status"] not in {"encontrado", "ambiguo"}]}
        (args.directory / "preliminary.json").write_text(json.dumps(preliminary), encoding="utf-8")
    else:
        if args.check_remote:
            rehearsal = (os.environ.get("GITHUB_WORKFLOW") == "Dios Hoy - Ensayo editorial autorizado"
                         and os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
                         and os.environ.get("GITHUB_REF") == "refs/heads/main")
            report["verified_dates"] = verified_dates(report, inputs[2],
                acquisition="ordo_local" if rehearsal else "browser_run")
        (args.directory / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        print(github_summary(report), end="", flush=True)
        if args.check_remote:
            verified = report["verified_dates"]
            missing = [d for d in window(args.as_of)[:3] if d not in verified]
            print(f"\nCobertura técnica: {len(verified)}/7. Fechas verificadas: {', '.join(verified) or 'ninguna'}.")
            if missing:
                print("Correo omitido. Sin verificar en D+1 a D+3: " + ", ".join(missing))
                print("::error::No se pudieron verificar las tres fechas inmediatas.", file=sys.stderr)
                raise SystemExit(1)
            print("D+1 a D+3 verificados. Se permite el aviso si está autorizado.")
            if private:
                try:
                    alarma_revision.preview_summary(reviews, inputs[2])
                    alarma_revision.save(Path(os.environ["RUNNER_TEMP"]) / "revision-privada.json",
                                         args.as_of, reviews, os.environ["GITHUB_RUN_ID"], verified=verified)
                except (OSError, ValueError):
                    print("::warning::Vista privada no disponible. Se conserva el informe de lectura.")


if __name__ == "__main__":
    main()
