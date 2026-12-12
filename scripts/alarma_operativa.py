"""Build the seven-day read-only editorial report and its unsent notice."""

import argparse
from collections import defaultdict
from datetime import date, datetime, timedelta
from html import escape
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo

from alarma_ordo import ORIGIN, reading
from panel_catalog_match import (attested_gospel_books, classify, coverage_reason, indexed,
                                 panel_reference_key, reference_key, related_saint_keys, saint_key)

KINDS = {"evangelios": ("reference", panel_reference_key), "santos": ("name", saint_key)}
EDITORIAL = {"faltante", "ambiguo"}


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


def build(as_of, ordo, aci, panel, assignments, targeted=None, diagnostics=None, public_ordo=None):
    ordo_by_day, aci_by_day, assignments_by_day = map(by_date, (ordo, aci, assignments))
    public_by_day = by_date(public_ordo or {})
    dates = window(as_of)
    targeted, diagnostics = targeted or {}, diagnostics or {}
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

    def compare(target, kind, identity, key):
        complete = coverage[kind] == "cobertura_verificada" or kind == "evangelios" and key[:2] in books
        status, reason, ids = classify(inventory[kind], key, complete)
        found = observed[kind].get(key, {})
        if len(set(ids) | set(found)) > 1:
            status, reason = "ambiguo", "varias_coincidencias"
        elif status == "faltante" and found:
            status, reason = "sin_verificar", "inventario_discrepante"
        elif (ids or found) and not complete:
            status, reason = "presente_sin_unicidad", "coincidencia_observada"
        elif kind == "santos" and status == "faltante" and related_saint_keys(
                key, inventory[kind].keys() | observed[kind].keys()):
            status, reason = "sin_verificar", "ficha_relacionada"
        if status == "faltante" and not (isinstance(searches.get(kind), list) and key in searches[kind]):
            status, reason = "sin_verificar", "busqueda_dirigida_no_acreditada"
        return {"date": target, "kind": kind, "identity": identity, "key": key, "status": status, "reason": reason}

    days = []
    for target in dates:
        raw_ordo = one(ordo_by_day[target])
        citation, reason, provenance = reading(ordo_by_day[target], target)
        alternate = one(public_by_day[target])
        public_reference = alternate.get("citation") if alternate.get("source") == f"https://recemoshoy.com/{target}/lecturas" else None
        origin = "directo_o_archivo_autorizado"
        if not citation and reference_key(public_reference) and reason in {
                "ordo_fecha_sin_cobertura", "cloudflare_desafio", "http_403", "tiempo_agotado"}:
            citation = public_reference
            provenance = alternate
            origin = "secundario_atribuido"
        elif not citation and alternate.get("reason"):
            issue("ordo_publico", target, alternate, "publico_sin_cobertura")
        if not citation:
            issue("ordo", target, {**raw_ordo, "reason": reason if raw_ordo or not diagnostics.get("ordo") else ""}, reason)
        elif origin == "secundario_atribuido":
            issue("ordo", target, {**raw_ordo, "reason": reason if raw_ordo or not diagnostics.get("ordo") else ""}, reason)
        ordo_day = dict(status=("atribuido" if origin == "secundario_atribuido" else "verificado") if citation else "sin_verificar", citation=citation,
                        reason=reason, provenance={"source": ORIGIN + "/liturgico", **provenance})
        if not citation and alternate.get("reason") == "publico_citas_en_conflicto":
            refs = alternate.get("conflict", {})
            if isinstance(refs, dict) and all(reference_key(refs.get(k)) for k in ("indicaciones_atribuidas_al_ordo", "lectura")):
                ordo_day["conflict"] = refs
        saint_day = one(aci_by_day[target])
        candidates = list_rows(saint_day, "candidates")
        names = {saint_key(row.get("name")): row.get("name") for row in candidates}
        aci_status = saint_day.get("status")
        if "" in names or not (aci_status == "verificado" and names or aci_status == "sin_santo_en_aci" and not names):
            aci_status = "sin_verificar"
            names = {}
            issue("aci", target, saint_day, "aci_fecha_sin_cobertura")
        expectations = ([compare(target, "evangelios", citation, reference_key(citation))] if citation else [])
        if origin == "secundario_atribuido" and expectations and expectations[0]["status"] in EDITORIAL:
            expectations[0]["observacion_provisional"] = expectations[0]["status"]
            expectations[0]["status"] = "sin_verificar"
            expectations[0]["reason"] = "fuente_publica_sin_confirmacion_directa"
        expectations += [compare(target, "santos", name, key) for key, name in names.items()]
        for kind in KINDS:
            scoped = [item for item in expectations if item["kind"] == kind and
                      item["status"] in {"sin_verificar", "presente_sin_unicidad"}]
            if scoped:
                reason = scoped[0]["reason"]
                stage = "busqueda" if reason == "busqueda_dirigida_no_acreditada" else "catalogo"
                reported = "" if diagnostics.get(stage, {}).get("reason") and (not panel_available or stage == "busqueda") else reason
                issue(stage, target, {"reason": reported}, reason)
        assigned = one(assignments_by_day[target])
        day_status = assigned.get("status", "sin_verificar")
        observed_gospel, observed_saint = assigned.get("gospel", []), assigned.get("saint", [])
        if (day_status not in {"presente", "faltante", "ambiguo", "sin_verificar"}
                or not all(isinstance(values, list) and all(isinstance(value, str) for value in values)
                           for values in (observed_gospel, observed_saint))
                or day_status == "faltante" and (observed_gospel or observed_saint)):
            day_status = "sin_verificar"
        assignment = {"status": day_status, "reason": assigned.get("reason", ""),
                      "gospel": observed_gospel if isinstance(observed_gospel, list) else [],
                      "saint": observed_saint if isinstance(observed_saint, list) else [],
                      "day_observed": assigned.get("day_observed") is True or day_status == "presente"}
        if assigned.get("saint_observed") is True:
            assignment["saint_identity_unverified"] = True
        state = "sin_verificar"
        if day_status == "sin_verificar":
            reason = ("asignacion_fecha_duplicada" if len(assignments_by_day[target]) > 1
                      else "asignacion_estado_no_acreditado" if assigned else "asignacion_sin_evidencia")
            issue("asignaciones", target, assigned, reason)
        elif day_status == "ambiguo":
            state = "ambiguo"
        elif citation and aci_status != "sin_verificar":
            keys = {panel_reference_key(value) for value in observed_gospel}
            saints = {saint_key(value) for value in observed_saint}
            right_gospel = keys == {reference_key(citation)} and len(observed_gospel) == 1
            right_saint = (len(observed_saint) == 1 and saints <= names.keys()) or (
                aci_status == "sin_santo_en_aci" and not observed_saint)
            if keys - {reference_key(citation)} or saints - names.keys() or len(observed_gospel) > 1 or len(observed_saint) > 1:
                state = "ambiguo"
            elif right_gospel and right_saint:
                state = "ya_asignado"
            elif all(item["status"] == "encontrado" for item in expectations):
                state = "listo_para_armar"
            elif any(item["status"] in EDITORIAL for item in expectations):
                state = "pendiente_editorial"
        if origin == "secundario_atribuido" and state not in {"sin_verificar", "ambiguo"}:
            state = "cotejo_provisional"
        days.append(dict(date=target, status=state, ordo=ordo_day,
                         aci={"status": aci_status, "source": saint_day.get("source"),
                              "candidates": [row for row in candidates if saint_key(row.get("name")) in names]},
                         catalogue=expectations, assignment=assignment))
    return {"schema_version": "dios_hoy.alarma.operativa.v2", "timezone": "America/Bogota",
            "as_of": as_of, "days": days, "items": [item for day in days for item in day["catalogue"]],
            "catalogue_stage": catalogue_stage,
            "verification_status": "incomplete" if problems else "verified",
            "issues": [dict(stage=stage, attempts=attempts, reason=reason, dates=sorted(set(affected)))
                       for (stage, attempts, reason), affected in problems.items()]}


def sections(report):
    editorial, ready = [], []
    for day in report["days"]:
        for item in day["catalogue"]:
            if item["status"] in EDITORIAL and (item["kind"] != "evangelios" or day["ordo"]["status"] != "atribuido"):
                editorial.append(f"{day['date']} | {item['kind']} | {item['identity']} | {item['status']}")
        if day["status"] == "ambiguo" and (day["assignment"]["status"] == "ambiguo" or day["ordo"]["status"] != "atribuido"):
            editorial.append(f"{day['date']} | discrepancia o duplicidad en asignaciones")
        if day["status"] == "listo_para_armar":
            ready.append(day["date"])
    failures = [f"{item['stage']}: {item['reason']} ({item['attempts']} intentos) | {', '.join(item['dates'])}"
                for item in report["issues"]]
    return {"Faltantes o ambigüedades confirmados": editorial, "Listos para armar": ready, "Fallos técnicos": failures}


def notice(report):
    groups = sections(report)
    if not any(groups.values()):
        return "Sin pendientes: las siete fechas quedaron verificadas."
    return "\n\n".join(title + "\n" + "\n".join("- " + row for row in rows) for title, rows in groups.items() if rows)


def deliver_notice(report, transport):
    return transport(notice(report))


def github_summary(report):
    # Publish only statuses and public source data, never observed panel references or IDs.
    lines = ["# Alarma editorial · solo_resumen", "", f"Verificación: **{report['verification_status']}**", ""]
    for kind, value in report["catalogue_stage"].items():
        lines.append(f"- Catálogo {kind}: {value['observed']} fichas observadas; {value['coverage']}.")
    lines.extend(("",
                  "| Fecha | Ordo (cita y procedencia) | ACI | Catálogo (estados) | Asignación | Día |",
                  "| --- | --- | --- | --- | --- | --- |"))
    for day in report["days"]:
        ordo = day["ordo"]
        p = ordo["provenance"]
        counts = defaultdict(int)
        for item in day["catalogue"]:
            counts[item["status"]] += 1
        origin = f"[{p['edition']}]({ORIGIN}/liturgico)" if p.get("edition") else "[Ordo](" + ORIGIN + "/liturgico)"
        if ordo["status"] == "atribuido":
            origin = f"[Recemos hoy](https://recemoshoy.com/{day['date']}/lecturas) (atribuido al Ordo)"
        evidence = (escape(ordo["citation"]) + " · " + origin + " · " + p["variant"]) if ordo["citation"] else "sin_verificar · " + origin
        if p.get("observation"):
            evidence += " (rango del resumen corregido)"
        if p.get("acquisition") == "archivo_autorizado" and ordo["citation"]:
            evidence += " · archivo autorizado"
        if ordo.get("conflict"):
            refs = ordo["conflict"]
            evidence += " · conflicto en Recemos hoy: " + escape(refs["indicaciones_atribuidas_al_ordo"]) + " / " + escape(refs["lectura"])
        aci_url = "https://www.aciprensa.com/santos/mes/" + str(date.fromisoformat(day["date"]).month)
        assignment = day["assignment"]
        observed = ("; fecha observada" if assignment["day_observed"] else "")
        if assignment["gospel"] or assignment["saint"]:
            observed += f"; evangelios observados: {len(assignment['gospel'])}; santos observados: {len(assignment['saint'])}"
        if assignment.get("saint_identity_unverified"):
            observed += "; hay santo asignado, identidad sin verificar"
        lines.append(f"| {day['date']} | {evidence} | [ACI]({aci_url}): {day['aci']['status']} "
                     f"({len(day['aci']['candidates'])}) | "
                     f"{', '.join(f'{status}: {count}' for status, count in sorted(counts.items())) or 'sin cotejo'} | "
                     f"{assignment['status']}{observed} | {day['status']} |")
    for title, rows in sections(report).items():
        if rows:
            lines.extend(("", "## " + title, "", *("- " + escape(row) for row in rows)))
    if not any(sections(report).values()):
        lines += ["", notice(report)]
    return "\n".join(lines) + "\n"


def load(path):
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--as-of", default=today())
    parser.add_argument("--directory", type=Path)
    parser.add_argument("--dates", action="store_true")
    parser.add_argument("--preliminary", action="store_true")
    args = parser.parse_args()
    if args.dates:
        print(*window(args.as_of))
        return
    inputs = [load(args.directory / (name + ".json")) for name in
              ("ordo", "aci", "catalogue", "assignments", "targeted", "diagnostics", "ordo-publico")]
    report = build(args.as_of, *inputs)
    if args.preliminary:
        # Search all known identities, including apparent misses, before confirming absence.
        (args.directory / "preliminary.json").write_text(json.dumps({"items": [
            {**item, "status": "sin_verificar"} for item in report["items"]
            if item["status"] not in {"encontrado", "ambiguo"}]}), encoding="utf-8")
    else:
        (args.directory / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        print(github_summary(report), end="")


if __name__ == "__main__":
    main()
