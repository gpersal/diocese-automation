#!/usr/bin/env python3
"""Compare expected readings and saints against a read-only panel inventory."""

import argparse
from collections import defaultdict
from datetime import timedelta
from email.message import EmailMessage
import hashlib
import json
import os
from pathlib import Path
import re
import smtplib
import ssl
import unicodedata

from fase1_santos import parse_iso_date, today_iso
from validate_artifacts import load_json


MODULES = {
    kind: f"https://admin.diocesisdeneiva.org/espiritualidad/{kind}"
    for kind in ("evangelios", "santos")
}
BOOKS = {"mateo": "mt", "marcos": "mc", "lucas": "lc", "juan": "jn"}
VERSE = r"\d+[a-z]?(?:-\d+[a-z]?)?"
REFERENCE = re.compile(
    rf"(?:san\s+)?(mt|mc|lc|jn|mateo|marcos|lucas|juan)\s*"
    rf"(\d+),({VERSE}(?:\.{VERSE})*)(?:;(\d+),({VERSE}(?:\.{VERSE})*))*"
)


def reference_key(value):
    if not isinstance(value, str):
        return ""
    value = re.sub(r"\s+", "", value.casefold().replace("–", "-").replace("—", "-"))
    value = re.sub(r"^san(?=mateo|marcos|lucas|juan)", "", value)
    match = REFERENCE.fullmatch(value.rstrip("."))
    if not match:
        return ""
    book = match.group(1)
    return BOOKS.get(book, book) + value.rstrip(".")[len(book):]


def normalize_text(value):
    value = unicodedata.normalize("NFKD", value).casefold()
    value = "".join(char for char in value if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


def saint_key(value):
    if not isinstance(value, str):
        return ""
    value = re.sub(r"\s*\(\d{4}\s*[-–]\s*\d{4}\)\s*$", "", value)
    # ACI often appends a role after a comma. Keep all other name qualifiers.
    if "," in value:
        name, suffix = value.rsplit(",", 1)
        roles = {"papa", "martir", "virgen", "obispo", "obispa", "presbitero", "religioso", "religiosa", "abad", "abadesa"}
        if normalize_text(suffix) in roles:
            return normalize_text(name)
    return normalize_text(value)


def indexed(items, field, normalize):
    index = defaultdict(dict)
    for item in items:
        key = normalize(item.get(field))
        if key and item.get("admin_id") not in (None, ""):
            index[key][str(item["admin_id"])] = item
    return index


def covered(panel, kind, valid_count):
    records = panel.get(kind, [])
    coverage = panel.get("coverage", {}).get(kind, {})
    return (coverage.get("complete") is True
            and coverage.get("expected_total") == len(records) == valid_count
            and not panel.get("summary", {}).get("errors"))


def classify(index, key, complete):
    ids = sorted(index.get(key, {}))
    if len(ids) > 1:
        return "ambiguo", ids
    if ids:
        return "encontrado", ids
    return ("faltante" if complete else "sin_verificar"), ids


def build_report(as_of, ordo, santos, panel, window=(1, 2, 3), ordo_snapshot=None):
    date = parse_iso_date(as_of)
    ordo_by_date = {item["date"]: item for item in (ordo_snapshot or {}).get("items", [])}
    ordo_by_date.update({item["date"]: item for item in ordo.get("items", [])})
    santos_by_date = {item["date"]: item for item in santos.get("items", [])}
    evangelios = indexed(panel.get("evangelios", []), "reference", reference_key)
    santoral = indexed(panel.get("santos", []), "name", saint_key)
    coverage = {
        kind: covered(panel, kind, sum(map(len, index.values())))
        for kind, index in (("evangelios", evangelios), ("santos", santoral))
    }
    rows = []

    def add(target, days, kind, identity, key, index):
        status, ids = classify(index, key, coverage[kind]) if key else ("sin_verificar", [])
        rows.append(dict(date=target, days_before=days, kind=kind, identity=identity,
                         key=key, status=status, admin_ids=ids, module_url=MODULES[kind],
                         deadline=(parse_iso_date(target) - timedelta(days=2)).isoformat()))

    for days in window:
        target = (date + timedelta(days=days)).isoformat()
        section = ordo_by_date.get(target, {}).get("sections", {}).get("Evangelio", "")
        citation = section.splitlines()[0].strip() if section.strip() else ""
        add(target, days, "evangelios", citation, reference_key(citation), evangelios)
        source = santos_by_date.get(target, {})
        candidates = {saint_key(item["name"]): item["name"] for item in source.get("candidates", []) if item.get("name")}
        if not candidates:
            add(target, days, "santos", "", "", santoral)
            if source.get("status") == "optional_missing" and not santos.get("summary", {}).get("errors"):
                rows[-1]["status"] = "sin_santo_en_aci"
        for key, name in candidates.items():
            add(target, days, "santos", name, key, santoral)

    inventory = {}
    for kind, index in (("evangelios", evangelios), ("santos", santoral)):
        inventory[kind] = {
            "observed": len(panel.get(kind, [])),
            "complete": coverage[kind],
            "possible_duplicates": [{"key": key, "admin_ids": sorted(ids)}
                                    for key, ids in sorted(index.items()) if len(ids) > 1],
        }
    return {"schema_version": "dios_hoy.alarma.v1", "timezone": "America/Bogota",
            "as_of": as_of, "inventory": inventory, "items": rows}


def smtp_settings():
    host = os.getenv("ALARMA_SMTP_HOST")
    recipient = os.getenv("ALARMA_EMAIL_TO")
    sender = os.getenv("ALARMA_EMAIL_FROM")
    user = os.getenv("ALARMA_SMTP_USER")
    password = os.getenv("ALARMA_SMTP_PASSWORD")
    settings = (host, recipient, sender, user, password)
    if not any(settings):
        return None
    if not all(settings):
        raise ValueError("Configuracion SMTP incompleta.")
    return settings


def send_email(settings, subject, body):
    host, recipient, sender, user, password = settings
    message = EmailMessage()
    message["From"] = sender
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)
    port = int(os.getenv("ALARMA_SMTP_PORT") or "465")
    with smtplib.SMTP_SSL(host, port, context=ssl.create_default_context(), timeout=30) as smtp:
        smtp.login(user, password)
        smtp.send_message(message)


def email_pending(report, state_path):
    settings = smtp_settings()
    if settings is None:
        return "sin_configurar"
    sent = json.loads(state_path.read_text(encoding="utf-8")) if state_path.is_file() else {}
    sent = {key: date for key, date in sent.items() if date >= report["as_of"]}
    pending = {}
    for row in report["items"]:
        if row["status"] not in ("faltante", "ambiguo", "sin_verificar"):
            continue
        stage = "vencimiento" if row["days_before"] <= 2 else "inicial"
        key = json.dumps([stage, *[row[k] for k in ("date", "kind", "key", "status")]])
        digest = hashlib.sha256(key.encode()).hexdigest()
        if digest not in sent:
            pending[digest] = row
    if not pending:
        return "sin_avisos_nuevos"

    lines = []
    for row in pending.values():
        label = row["identity"] or "Identidad pendiente de confirmar"
        lines.append(f"{row['date']} (D-{row['days_before']}) | {row['kind']} | {row['status']} | {label}\n"
                     f"Fecha de seguimiento: {row['deadline']} (Bogota) | {row['module_url']}")
    send_email(settings, f"Dios Hoy | Revision editorial del {report['as_of']}", "\n\n".join(lines))
    sent.update({key: row["date"] for key, row in pending.items()})
    state_path.parent.mkdir(parents=True, exist_ok=True)
    state_path.write_text(json.dumps(sent), encoding="utf-8")
    return "enviado"


def email_test():
    settings = smtp_settings()
    if settings is None:
        raise ValueError("Falta configurar SMTP.")
    send_email(settings, "Dios Hoy | Prueba de correo", "El correo de prueba de la alarma editorial llego al destinatario configurado.")
    return "prueba_enviada"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", default=today_iso())
    parser.add_argument("--days", type=int, choices=range(1, 8), default=3, help="Number of days after today to check.")
    parser.add_argument("--ordo-snapshot", type=Path, help="Verified public Ordo citations, used only for dates absent from live results.")
    for name in ("ordo", "santos", "panel"):
        parser.add_argument(f"--{name}", required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--mail-state", type=Path, help="Enable SMTP and persist successful notices.")
    parser.add_argument("--test-mail", action="store_true", help="Send a test message without editorial data.")
    args = parser.parse_args()
    inputs = [load_json(path) if path.is_file() else {} for path in map(Path, (args.ordo, args.santos, args.panel))]
    snapshot = load_json(args.ordo_snapshot) if args.ordo_snapshot else None
    report = build_report(args.as_of, *inputs, window=range(1, args.days + 1), ordo_snapshot=snapshot)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    delivery = "solo_resumen"
    if args.mail_state or args.test_mail:
        try:
            delivery = email_test() if args.test_mail else email_pending(report, args.mail_state)
        except (OSError, ValueError, smtplib.SMTPException):
            delivery = "error_de_entrega"
    if github_output := os.getenv("GITHUB_OUTPUT"):
        with Path(github_output).open("a", encoding="utf-8") as output:
            print(f"estado_correo={delivery}", file=output)
    print(f"Correo de la alarma: {delivery}")
    return int(delivery == "error_de_entrega")


if __name__ == "__main__":
    raise SystemExit(main())
