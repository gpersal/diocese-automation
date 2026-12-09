#!/usr/bin/env python3
"""Compare expected readings and saints against a read-only panel inventory."""

import argparse
from collections import Counter, defaultdict
from datetime import datetime, timedelta
import hashlib
from html import escape
import json
import os
from pathlib import Path
import re
from zoneinfo import ZoneInfo
from cec_evangelio_scraper import article_url as cec_article_url

from fase1_santos import parse_iso_date, today_iso
from gmail_alarma import GmailError, gmail_settings, send_email, send_test
from panel_catalog_match import (
    attested_gospel_books, classify, coverage_reason, indexed, panel_reference_key,
    reference_key, related_saint_keys, saint_key,
)
from validate_artifacts import load_json, validate_value


MODULES = {
    kind: f"https://admin.diocesisdeneiva.org/espiritualidad/{kind}"
    for kind in ("evangelios", "santos")
}
ORDO_OFFICIAL = "https://web-ordo-colombiano.cec.org.co/inicio"
EDITORIAL_STATUSES = {"faltante", "ambiguo"}
PUBLIC_NOTICE_FIELDS = ("date", "days_before", "kind", "identity", "key", "status", "module_url", "deadline")
TECHNICAL_STAGES = ("Navegador", "Ordo", "Respaldo Ordo", "CEC", "ACI Prensa", "Panel", "Busqueda dirigida", "Informe")
STAGE_LABELS = {"success": "completado", "failure": "fallo", "cancelled": "cancelado",
                "skipped": "omitido", "unknown": "sin resultado"}
RETRY_REASON = re.compile(r"ok|tiempo_agotado|secrets_no_disponibles|http_[45][0-9]{2}|error_de_lectura|"
                          r"inicio_sesion_no_confirmado(?::[a-z0-9_,]+)?")
ROW_TECHNICAL_LABELS = {
    "fuente_no_verificada": "fuente sin datos verificados para la fecha",
    "cec_sin_referencia_oficial": "la cita de la CEC no tiene cotejo oficial",
    "cec_cita_discrepante": "la cita de la CEC no coincide con la referencia oficial",
    "cec_datos_no_validos": "la cita de la CEC no es valida",
    "ordo_fecha_duplicada": "el Ordo devolvio mas de una lectura para la fecha",
    "catalogo_incompleto": "catalogo sin cobertura acreditada",
    "coincidencia_observada": "presencia observada; falta verificar unicidad",
    "coincidencia_por_busqueda": "presencia confirmada por busqueda; falta verificar unicidad",
    "ficha_relacionada": "posible variante de nombre; requiere revision editorial",
    "inventario_discrepante": "la busqueda encontro una ficha que no aparece en el inventario",
}
CATALOG_TECHNICAL_LABELS = {
    "lectura_sin_resultado": "sin resultado de lectura",
    "cobertura_no_acreditada": "cobertura no acreditada",
    "total_no_reconciliado": "el total no coincide con el inventario",
    "lectura_con_errores": "lectura con errores",
    "identidades_no_validas": "identidades no validas",
}
REPORT_SCHEMA = Path(__file__).resolve().parents[1] / "docs/specs/contratos/alarma_dios_hoy.schema.json"
PUBLIC_PANEL_DIAGNOSTIC = re.compile(r"http_[45][0-9]{2}|request_timeout|unexpected_view|read_failed|"
                                    r"total_changed_during_read|no_new_records|pagination_did_not_advance|total_not_verified|"
                                    r"numbered_page_bound_changed|numbered_page_missing|repeated_catalogue_records|"
                                    r"exportacion_desactualizada")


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


def gospel_reference(live, backup, cec_rows, cec_source, as_of):
    if len(live) > 1:
        return "", "no_verificada", "ordo_fecha_duplicada", None
    citation = ordo_citation(live)
    if reference_key(citation):
        return citation, "ordo", None, None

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
        return "", "no_verificada", "cec_sin_referencia_oficial", None
    if reference_key(citation) != official_key:
        return "", "no_verificada", "cec_cita_discrepante", None
    return citation, "cec_corroborada", None, {**evidence, "cec_article": article}


def build_report(as_of, ordo, santos, panel, window=(1, 2, 3), ordo_snapshot=None, cec=None, targeted=None):
    date = parse_iso_date(as_of)
    if panel.get("source") == "panel_export_authorized":
        try:
            captured = datetime.fromisoformat(panel["generated_at"])
            current = captured.utcoffset() is not None and captured.astimezone(ZoneInfo("America/Bogota")).date() == date
        except (KeyError, TypeError, ValueError):
            current = False
        if not current:
            panel = {"coverage": {kind: {"reason": "exportacion_desactualizada"} for kind in MODULES}}
    ordo_by_date = readings_by_date(ordo)
    snapshot = ordo_snapshot or {}
    verified_backup = snapshot.get("source") == ORDO_OFFICIAL and snapshot.get("verified_on") == as_of
    backup_by_date = readings_by_date(snapshot) if verified_backup else {}
    cec_by_date = readings_by_date(cec)
    cec_source = (cec or {}).get("source")
    santos_by_date = {item["date"]: item for item in santos.get("items", [])}
    evangelios = indexed(panel.get("evangelios", []), "reference", panel_reference_key)
    santoral = indexed(panel.get("santos", []), "name", saint_key)
    reasons = {
        kind: coverage_reason(panel, kind, index)
        for kind, index in (("evangelios", evangelios), ("santos", santoral))
    }
    coverage = {kind: reason == "cobertura_verificada" for kind, reason in reasons.items()}
    attested_books = attested_gospel_books(panel, reasons["evangelios"])
    targeted = targeted or {}
    search_indexes = {
        "evangelios": indexed(targeted.get("evangelios", []), "reference", panel_reference_key),
        "santos": indexed(targeted.get("santos", []), "name", saint_key),
    }
    rows = []

    def add(target, days, kind, identity, key, index, source, optional_missing=False,
            source_reason=None, evidence=None):
        complete = coverage[kind] or (kind == "evangelios" and key[:2] in attested_books)
        status, reason, ids = classify(index, key, complete)
        if key:
            search_key = key
            matches = search_indexes[kind].get(search_key, {})
            if kind == "santos":
                alias = re.sub(r"^fiesta de (?:la )?", "", key)
                matches = {**matches, **search_indexes[kind].get(alias, {}),
                           **search_indexes[kind].get(f"fiesta de {alias}", {}),
                           **search_indexes[kind].get(f"fiesta de la {alias}", {})}
            ids = sorted(set(ids) | set(matches))
            if len(ids) > 1:
                status, reason = "ambiguo", "varias_coincidencias"
            elif matches and complete and status == "faltante":
                status, reason = "sin_verificar", "inventario_discrepante"
            elif matches and not complete:
                status, reason = "presente_sin_unicidad", "coincidencia_por_busqueda"
            elif kind == "santos" and status in {"faltante", "sin_verificar"} and not ids:
                if related_saint_keys(key, index.keys() | search_indexes[kind].keys()):
                    status, reason = "sin_verificar", "ficha_relacionada"
        if optional_missing:
            status, reason = "sin_santo_en_aci", "sin_candidato_en_aci"
        rows.append(dict(date=target, days_before=days, kind=kind, identity=identity,
                         key=key, status=status, admin_ids=ids, module_url=MODULES[kind],
                         source=source if key or optional_missing else "no_verificada", reason=source_reason or reason,
                         deadline=(parse_iso_date(target) - timedelta(days=2)).isoformat(),
                         **({"reference_evidence": evidence} if evidence else {})))

    for days in window:
        target = (date + timedelta(days=days)).isoformat()
        citation, reference_source, source_reason, evidence = gospel_reference(
            ordo_by_date.get(target, []), backup_by_date.get(target, []), cec_by_date.get(target, []), cec_source, as_of,
        )
        add(target, days, "evangelios", citation, reference_key(citation), evangelios, reference_source,
            source_reason=source_reason, evidence=evidence)
        source = {} if santos.get("summary", {}).get("errors") else santos_by_date.get(target, {})
        candidates = {saint_key(item["name"]): item["name"] for item in source.get("candidates", []) if item.get("name")}
        if not candidates:
            add(target, days, "santos", "", "", santoral, "aci", optional_missing=source.get("status") == "optional_missing")
        for key, name in candidates.items():
            add(target, days, "santos", name, key, santoral, "aci")

    inventory = {}
    for kind, index in (("evangelios", evangelios), ("santos", santoral)):
        diagnostic = panel.get("coverage", {}).get(kind, {}).get("reason", "")
        inventory[kind] = {
            "observed": len(panel.get(kind, [])),
            "complete": coverage[kind],
            "reason": reasons[kind],
            "possible_duplicates": [{"key": key, "admin_ids": sorted(ids)}
                                    for key, ids in sorted(index.items()) if len(ids) > 1],
        }
        if kind == "evangelios" and attested_books:
            inventory[kind]["verified_books"] = sorted(attested_books)
        if not coverage[kind] and isinstance(diagnostic, str) and PUBLIC_PANEL_DIAGNOSTIC.fullmatch(diagnostic):
            inventory[kind]["diagnostic"] = diagnostic
    verified = all(coverage.values()) and all(row["status"] != "sin_verificar" for row in rows)
    needs_review = any(row["status"] in EDITORIAL_STATUSES for row in rows)
    return {"schema_version": "dios_hoy.alarma.v1", "timezone": "America/Bogota",
            "as_of": as_of, "inventory": inventory, "items": rows,
            "summary": {"verification_status": "verified" if verified else "incomplete",
                        "editorial_status": "needs_review" if needs_review else "no_confirmed_issues"}}


def editorial_notices(report):
    return [{key: row[key] for key in PUBLIC_NOTICE_FIELDS} for row in report["items"]
            if row["status"] in EDITORIAL_STATUSES]


def print_github_summary(report):
    lines = ["# Alarma editorial", ""]
    for key, status in report["summary"].items():
        lines.append(f"- {key}: `{status}`")
    for kind, inventory in report["inventory"].items():
        diagnostic = inventory.get("diagnostic", "")
        detail = f" (`{diagnostic}`)" if isinstance(diagnostic, str) and PUBLIC_PANEL_DIAGNOSTIC.fullmatch(diagnostic) else ""
        lines.append(f"- {kind}: {inventory['observed']} observados, `{inventory['reason']}`, "
                     f"{len(inventory['possible_duplicates'])} posibles grupos repetidos{detail}")
        if books := inventory.get("verified_books"):
            lines.append(f"  - Libros verificados para el cotejo: {', '.join(books)}.")
    by_date = defaultdict(list)
    for row in report["items"]:
        by_date[row["date"]].append(row)
    for date, rows in sorted(by_date.items()):
        counts = Counter(row["status"] for row in rows)
        lines.append(f"- {date}: " + ", ".join(f"{status}={count}" for status, count in sorted(counts.items())))
        for row in rows:
            label = escape(" ".join(row["identity"].split())) if row["source"] != "no_verificada" else ""
            lines.append(f"  - {row['kind']}: {label or 'Identidad por verificar'}: "
                         f"`{row['status']}` (`{row['reason']}`, `{row['source']}`)")

    summary = "\n".join(lines)
    print(summary)
    if github_summary := os.getenv("GITHUB_STEP_SUMMARY"):
        with Path(github_summary).open("a", encoding="utf-8") as output:
            print(summary, file=output)
    if github_output := os.getenv("GITHUB_OUTPUT"):
        with Path(github_output).open("a", encoding="utf-8") as output:
            for key in ("verification_status", "editorial_status"):
                print(f"{key}={report['summary'][key]}", file=output)
            if report["summary"]["verification_status"] == "incomplete":
                print("detalle_tecnico=" + json.dumps(technical_details(report)), file=output)
            if notices := editorial_notices(report):
                print("avisos=" + json.dumps({"as_of": report["as_of"], "items": notices}), file=output)


def technical_details(report):
    unresolved = Counter((row["date"], row["kind"], row["reason"]) for row in report["items"]
                         if row["status"] in {"sin_verificar", "presente_sin_unicidad"})
    return {
        "window": sorted({row["date"] for row in report["items"]}),
        "unresolved": [{"date": date, "kind": kind, "reason": reason, "count": count}
                       for (date, kind, reason), count in sorted(unresolved.items())],
        "catalogues": {kind: {key: inventory[key] for key in ("reason", "diagnostic") if key in inventory}
                       for kind in MODULES if not (inventory := report["inventory"][kind])["complete"]},
    }


def technical_lines(technical, as_of):
    stages = technical.get("stages", {})
    lines = ["La revision quedo incompleta. Los registros sin verificar no se declaran faltantes."]
    base = parse_iso_date(as_of)
    days = technical.get("days")
    window = [(base + timedelta(days=i)).isoformat()
              for i in range(1, (days if type(days) is int and 1 <= days <= 7 else 3) + 1)]
    lines.append(f"Ventana solicitada (Bogota): {window[0]} a {window[-1]}.")
    for stage in TECHNICAL_STAGES:
        result = stages.get(stage, {})
        if not isinstance(result, dict):
            result = {"outcome": result}
        outcome = result.get("outcome")
        label = STAGE_LABELS.get(outcome, "sin resultado") if isinstance(outcome, str) else "sin resultado"
        reason = result.get("reason", "")
        attempts = result.get("attempts")
        detail = ""
        if type(attempts) is int and 1 <= attempts <= 3 and isinstance(reason, str) and RETRY_REASON.fullmatch(reason):
            # Login signals can carry environment-specific detail; do not put it in mail.
            detail = f" ({attempts}/3 intentos; {reason.split(':', 1)[0]})"
        lines.append(f"- {stage}: {label}{detail}")
    details = technical.get("details") or {}
    if details.get("window") == window:
        for kind, data in details.get("catalogues", {}).items():
            label = CATALOG_TECHNICAL_LABELS.get(data.get("reason")) if kind in MODULES else None
            if label:
                diagnostic = data.get("diagnostic", "")
                extra = f" ({diagnostic})" if isinstance(diagnostic, str) and PUBLIC_PANEL_DIAGNOSTIC.fullmatch(diagnostic) else ""
                lines.append(f"- Catalogo de {kind}: {label}{extra}.")
        for row in details.get("unresolved", []):
            date, kind, count = row.get("date"), row.get("kind"), row.get("count")
            label = ROW_TECHNICAL_LABELS.get(row.get("reason"))
            if date in window and kind in MODULES and type(count) is int and count > 0 and label:
                lines.append(f"- {date} | {kind}: {count} por revisar ({label}).")
    else:
        lines.append("No se pudo validar el detalle por fecha; esta corrida no permite confirmar ausencias.")
    run_url = technical.get("run_url", "")
    if re.fullmatch(r"https://github\.com/[\w.-]+/[\w.-]+/actions/runs/[0-9]+", run_url):
        lines.append(f"Resumen y motivos: {run_url}")
    return lines


def email_pending(report, state_path, technical=None, clear_days=None):
    settings = gmail_settings()
    if settings is None:
        raise GmailError("Falta configurar Gmail OAuth.")
    sent = json.loads(state_path.read_text(encoding="utf-8")) if state_path.is_file() else {}
    sent = {key: date for key, date in sent.items() if date >= report["as_of"]}
    pending = {}
    unconfirmed = False
    for row in editorial_notices(report):
        stage = "vencimiento" if row["days_before"] <= 2 else "inicial"
        key = json.dumps([stage, *[row[k] for k in ("date", "kind", "key", "status")]])
        digest = hashlib.sha256(key.encode()).hexdigest()
        if f"unconfirmed:{digest}" in sent:
            unconfirmed = True
        elif digest not in sent:
            pending[digest] = row
    diagnostic_key = "technical:" + report["as_of"]
    diagnostic_unconfirmed = technical is not None and f"unconfirmed:{diagnostic_key}" in sent
    unconfirmed |= diagnostic_unconfirmed
    send_diagnostic = technical is not None and diagnostic_key not in sent and not diagnostic_unconfirmed
    clear_key = f"clear:{report['as_of']}:{clear_days}"
    can_report_clear = clear_days is not None and technical is None and not report["items"]
    clear_unconfirmed = can_report_clear and f"unconfirmed:{clear_key}" in sent
    unconfirmed |= clear_unconfirmed
    send_clear = can_report_clear and clear_key not in sent and not clear_unconfirmed
    review_mail = "Hay un envio previo no confirmado. Comprueba el buzon antes de reenviar."
    if not pending and not send_diagnostic and not send_clear:
        if unconfirmed:
            raise GmailError(review_mail)
        return "sin_avisos_nuevos"

    lines = []
    for row in pending.values():
        label = row["identity"] or "Identidad pendiente de confirmar"
        lines.append(f"{row['date']} (D-{row['days_before']}) | {row['kind']} | {row['status']} | {label}\n"
                     f"Fecha de seguimiento: {row['deadline']} (Bogota) | {row['module_url']}")
    if send_diagnostic:
        lines.insert(0, "\n".join(technical_lines(technical, report["as_of"])))
    subject = "Revision incompleta" if send_diagnostic else "Revision editorial"
    attempted = {key: row["date"] for key, row in pending.items()}
    if send_diagnostic:
        attempted[diagnostic_key] = report["as_of"]
    if send_clear:
        base = parse_iso_date(report["as_of"])
        first, last = base + timedelta(days=1), base + timedelta(days=clear_days)
        subject = "Revision sin pendientes"
        lines.append(f"Ventana verificada (Bogota): {first.isoformat()} a {last.isoformat()}.\n"
                     "No se confirmaron faltantes ni coincidencias ambiguas en esa ventana.")
        attempted[clear_key] = report["as_of"]
    state_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        send_email(settings, f"Dios Hoy | {subject} del {report['as_of']}", "\n\n".join(lines))
    except GmailError as error:
        if error.unconfirmed:
            sent.update({f"unconfirmed:{key}": date for key, date in attempted.items()})
            state_path.write_text(json.dumps(sent), encoding="utf-8")
        raise
    sent.update(attempted)
    state_path.write_text(json.dumps(sent), encoding="utf-8")
    if unconfirmed:
        raise GmailError(review_mail)
    return "enviado"


def email_test():
    return send_test(gmail_settings())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", default=today_iso())
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--report-input", type=Path, help="Send the editorial notices prepared by the review job.")
    modes.add_argument("--github-summary", type=Path, help="Validate report and summarize it without sending mail.")
    parser.add_argument("--days", type=int, choices=range(1, 8), default=3, help="Number of days after today to check.")
    parser.add_argument("--ordo-snapshot", type=Path, help="Official Ordo citations verified on --as-of.")
    parser.add_argument("--cec", type=Path, help="Optional CEC JSON; exact citations require the dated Ordo snapshot.")
    parser.add_argument("--panel-busqueda", type=Path, help="Private catalogue rows observed via targeted UI searches.")
    for name in ("ordo", "santos", "panel"):
        parser.add_argument(f"--{name}")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--mail-state", type=Path, help="Enable Gmail and persist successful notices.")
    parser.add_argument("--technical-input", type=Path, help="Optional technical summary for an incomplete review.")
    parser.add_argument("--verified-clear-days", type=int, choices=range(1, 8),
                        help="Confirm an explicitly verified review with no editorial issues.")
    parser.add_argument("--test-mail", action="store_true", help="Send a test message without editorial data.")
    args = parser.parse_args()
    if args.technical_input and not args.report_input:
        parser.error("--technical-input requiere --report-input.")
    if args.verified_clear_days and (not args.report_input or args.technical_input):
        parser.error("--verified-clear-days requiere un informe verificado sin diagnostico tecnico.")
    if args.github_summary:
        if args.mail_state or args.test_mail:
            parser.error("--github-summary no envia correo.")
        schema = load_json(REPORT_SCHEMA)
        report = load_json(args.github_summary)
        if validate_value(value=report, schema=schema, root_schema=schema, path="$"):
            print("El reporte de alarma no cumple el contrato.")
            return 1
        print_github_summary(report)
        return 0
    if args.report_input:
        if not args.mail_state or args.test_mail:
            parser.error("--report-input requiere --mail-state.")
        report = load_json(args.report_input)
    else:
        if not all((args.ordo, args.santos, args.panel, args.out)):
            parser.error("La revision requiere --ordo, --santos, --panel y --out.")
        inputs = [load_json(path) if path.is_file() else {} for path in map(Path, (args.ordo, args.santos, args.panel))]
        snapshot = load_json(args.ordo_snapshot) if args.ordo_snapshot else None
        cec = load_json(args.cec) if args.cec and args.cec.is_file() else None
        targeted = load_json(args.panel_busqueda) if args.panel_busqueda and args.panel_busqueda.is_file() else None
        report = build_report(args.as_of, *inputs, window=range(1, args.days + 1), ordo_snapshot=snapshot, cec=cec, targeted=targeted)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    delivery = "solo_resumen"
    if args.mail_state or args.test_mail:
        try:
            technical = load_json(args.technical_input) if args.technical_input else None
            delivery = (email_test() if args.test_mail else
                        email_pending(report, args.mail_state, technical, args.verified_clear_days))
        except GmailError as error:
            print(error)
            delivery = "error_de_entrega"
        except (OSError, ValueError):
            delivery = "error_de_entrega"
    if github_output := os.getenv("GITHUB_OUTPUT"):
        with Path(github_output).open("a", encoding="utf-8") as output:
            print(f"estado_correo={delivery}", file=output)
    print(f"Correo de la alarma: {delivery}")
    return int(delivery == "error_de_entrega")


if __name__ == "__main__":
    raise SystemExit(main())
