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
from alarma_aviso import MODULES, PUBLIC_PANEL_DIAGNOSTIC, render_notice
from alarma_fuentes import ORDO_OFFICIAL, gospel_reference, readings_by_date

from fase1_santos import parse_iso_date, today_iso
from gmail_alarma import GmailError, gmail_settings, send_email, send_test
from panel_catalog_match import (
    RECONCILED_INVENTORY, attested_gospel_books, classify, coverage_reason, covered_for_match, indexed, panel_reference_key,
    reference_key, related_saint_keys, saint_key,
)
from validate_artifacts import load_json, validate_value


EDITORIAL_STATUSES = {"faltante", "ambiguo"}
PUBLIC_NOTICE_FIELDS = ("date", "days_before", "kind", "identity", "key", "status", "module_url", "deadline")
REPORT_SCHEMA = Path(__file__).resolve().parents[1] / "docs/specs/contratos/alarma_dios_hoy.schema.json"


def read_evidence(path, label, lists, *, catalogue=False):
    if not path:
        return {}
    try:
        data = load_json(Path(path))
    except FileNotFoundError:
        return {}
    except (OSError, ValueError):
        print(f"::warning::{label}: evidencia JSON ilegible; se conservan las demas fuentes.")
        return {}
    if not isinstance(data, dict):
        print(f"::warning::{label}: evidencia JSON no valida; se conservan las demas fuentes.")
        return {}
    for key in lists:
        if key in data and (not isinstance(data[key], list) or any(not isinstance(row, dict) for row in data[key])):
            print(f"::warning::{label}: lista {key} no valida; se conserva el resto de la evidencia.")
            del data[key]
    if "summary" in data:
        summary = data["summary"]
        if not isinstance(summary, dict) or not isinstance(summary.get("errors", []), list):
            print(f"::warning::{label}: resumen de errores no valido; no se acredita su cobertura.")
            data["summary"] = {"errors": ["resumen_no_valido"]}
    if catalogue:
        coverage = data.get("coverage")
        if not isinstance(coverage, dict):
            coverage = {}
        data["coverage"] = {kind: value for kind, value in coverage.items() if isinstance(value, dict)}
    return data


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
    cec_feed = (cec or {}).get("rss")
    santos_by_date = readings_by_date(santos)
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
        complete = covered_for_match(reasons[kind], index.get(key),
                                     book_verified=kind == "evangelios" and key[:2] in attested_books)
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
            ordo_by_date.get(target, []), backup_by_date.get(target, []), cec_by_date.get(target, []),
            cec_source, cec_feed, as_of,
        )
        add(target, days, "evangelios", citation, reference_key(citation), evangelios, reference_source,
            source_reason=source_reason, evidence=evidence)
        aci_rows = santos_by_date.get(target, [])
        source = aci_rows[0] if len(aci_rows) == 1 and not santos.get("summary", {}).get("errors") else {}
        raw = source.get("candidates")
        valid = isinstance(raw, list) and all(isinstance(item, dict) and saint_key(item.get("name")) for item in raw)
        candidates = {saint_key(item["name"]): item["name"] for item in raw} if valid else {}
        if not candidates:
            add(target, days, "santos", "", "", santoral, "aci",
                optional_missing=valid and source.get("status") == "optional_missing")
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
    verified = (all(reason in RECONCILED_INVENTORY for reason in reasons.values())
                and all(row["status"] not in {"sin_verificar", "presente_sin_unicidad"} for row in rows))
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

    subject, body = render_notice(report["as_of"], pending.values(), technical if send_diagnostic else None,
                                  clear_days if send_clear else None)
    attempted = {key: row["date"] for key, row in pending.items()}
    if send_diagnostic:
        attempted[diagnostic_key] = report["as_of"]
    if send_clear:
        attempted[clear_key] = report["as_of"]
    state_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        send_email(settings, subject, body)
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
    parser.add_argument("--cec", type=Path, help="Optional dated citations from the official CEC daily feed.")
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
        ordo = read_evidence(args.ordo, "Ordo", ("items",))
        santos = read_evidence(args.santos, "ACI Prensa", ("items",))
        panel = read_evidence(args.panel, "Panel", MODULES, catalogue=True)
        snapshot = read_evidence(args.ordo_snapshot, "Respaldo Ordo", ("items",))
        cec = read_evidence(args.cec, "CEC", ("items",))
        targeted = read_evidence(args.panel_busqueda, "Busqueda dirigida", MODULES)
        report = build_report(args.as_of, ordo, santos, panel, window=range(1, args.days + 1),
                              ordo_snapshot=snapshot, cec=cec, targeted=targeted)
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
