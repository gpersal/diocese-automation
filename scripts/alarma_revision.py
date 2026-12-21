"""Private seven-day projection. No catalogue export, messaging or panel writer."""

from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
import sys

from alarma_revision_enlace import transfer
from panel_catalog_match import panel_reference_key


def digest(value):
    encoded = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()


def card(row, gospel=False):
    image = row.get("preview", "")
    if not isinstance(image, str) or len(image) > 48000 or not re.fullmatch(
            r"data:image/jpeg;base64,[A-Za-z0-9+/]+=*", image):
        image = ""
    reference = row.get("reference", "") if gospel else ""
    data = {"name": row.get("title" if gospel else "name", ""), "reference": reference,
            "image": image, "literal": row.get("reference_literal", True) is True}
    kind = "evangelios" if gospel else "santos"
    if re.fullmatch(r"[0-9a-f]{64}", row.get("content_hash") or ""):
        data["contentHash"] = row["content_hash"]
    identifier = str(row["admin_id"])
    path = f"/espiritualidad/{kind}/{identifier}"
    if (row.get("detail_path") == path and
            re.fullmatch(r"[0-9]+|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", identifier, re.I)):
        data["detail"] = path
    # Bind a choice to the actual row and thumbnail, not just the normalized citation.
    data["key"] = digest([str(row["admin_id"]), data, row.get("variant", "misa_unica")])
    return data


def project_day(day, author, matches, saint, *, trusted_listing):
    ordo, assignment = day["ordo"], day["assignment"]
    liturgy = ordo["liturgy"]
    season = liturgy.get("season", "")
    mass = ordo["provenance"].get("variant", "")
    gospel = next((i for i in day["catalogue"] if i["kind"] == "evangelios"), {})
    passage = gospel.get("key", "")
    rows = [r for r in matches if r.get("variant", "misa_unica") == mass
            and panel_reference_key(r.get("reference")) == passage]
    options = [card(r, True) for r in rows]
    options.sort(key=lambda item: item["key"])
    aci = []
    for candidate in day["aci"]["candidates"]:
        source = candidate.get("source")
        if isinstance(source, str) and re.fullmatch(
                r"https://www\.aciprensa\.com/santo/[0-9]+/[a-zA-Z0-9_-]+/?", source):
            aci.append({"name": candidate["name"], "path": source.removeprefix("https://www.aciprensa.com")})
    reasons = []
    if assignment["status"] != "faltante" or assignment["day_observed"] or (
            assignment["comparison"] != {"evangelio": "sin_asignar", "santo": "sin_asignar"}):
        reasons.append("El día ya existe. No se modifica." if assignment["day_observed"]
                       else "El calendario no confirma que el día esté libre.")
    if (ordo["status"] != "verificado" or not passage or liturgy.get("reason") or not season
            or not liturgy.get("title") or not liturgy.get("color") or not mass):
        reasons.append("Falta verificar la lectura o los datos litúrgicos.")
    if not author:
        reasons.append("Falta configurar el autor.")
    if not saint or not saint.get("name"):
        reasons.append("Falta identificar la plantilla de Navidad." if day["saint_selection"]["source"] == "plantilla_navidad"
                       else "Falta identificar la plantilla dominical." if "future_saints" in day
                       else "Falta identificar una ficha de santo inequívoca.")
    if gospel.get("reason") == "variante_de_tiempo_no_acreditada":
        reasons.append("Hay fichas del pasaje, pero no se confirmó una para este tiempo litúrgico.")
    elif not options or not trusted_listing or gospel.get("status") not in {"encontrado", "ambiguo"}:
        reasons.append("No se verificó una ficha de Evangelio con cobertura suficiente.")
    elif any(not o["literal"] or not o["name"] for o in options):
        reasons.append("No se pudo leer el título o la cita literal de la ficha.")
    elif len(set(o["reference"] for o in options)) != len(options):
        reasons.append("Dos fichas muestran exactamente la misma cita. Verificar el campo original.")
    elif len(options) > 1 and any(not o["image"] for o in options):
        reasons.append("No están disponibles todas las ilustraciones para comparar.")
    if len(options) == 1 and not day.get("proposal") and not reasons:
        reasons.append("El cotejo no confirmó una propuesta única.")
    return {
        "date": day["date"], "title": liturgy.get("title", ""), "color": liturgy.get("color", ""),
        "author": author, "reflection": "Reflexión del día:", "season": season,
        "passage": passage, "citation": ordo["citation"], "mass": mass,
        "seasonal": gospel.get("reason") == "variante_del_tiempo",
        "calendar": {k: assignment[k] for k in ("status", "gospel", "saint", "day_observed")},
        "saint": card(saint) if saint else None,
        "saints": [{"name": i["identity"], "status": i["status"]} for i in day["catalogue"]
                   if i["kind"] == "santos"],
        "options": options, "reasons": reasons, "aci": aci,
    }


def preview_paths(days):
    # Give ambiguous readings priority if a slow panel exhausts the time budget.
    paths = {}
    for day in sorted(days, key=lambda d: len(d["options"]) <= 1):
        for item in [*day["options"], day["saint"]]:
            if item and not item.get("contentHash") and item.get("detail"):
                paths[item["detail"]] = None
    return list(paths)[:21]


def preview_summary(days, catalogue):
    """Aggregate the selected cards only. Never print a URL, ID, title or arbitrary reason."""
    reasons = {"varias", "espera", "conversion", "detalle", "pequena", "tamano", "pendiente",
               "externa", "sin_cargar", "sin_imagen"}
    for kind in ("evangelios", "santos"):
        by_path = {row["detail_path"]: row.get("preview_status") for row in catalogue.get(kind, [])
                   if isinstance(row, dict) and row.get("detail_path")}
        cards = [card for d in days for card in (d["options"] if kind == "evangelios" else [d["saint"]]) if card]
        missing = Counter()
        for item in cards:
            if not item["image"]:
                reason = by_path.get(item.get("detail"))
                missing[reason if reason in reasons else "sin_miniatura"] += 1
        counts = ", ".join(f"{key}: {n}" for key, n in sorted(missing.items()))
        total = len(cards)
        print(f"Miniaturas de {kind}: {total - sum(missing.values())}/{total}" + (f" ({counts})" if counts else ""))
        if len(days) == 7:
            groups = [(d["date"], d["options"] if kind == "evangelios" else
                       ([d["saint"]] if d["saint"] else [])) for d in days]
            absent = [date for date, group in groups if not group]
            incomplete = [date for date, group in groups if group and not all(c["image"] for c in group)]
            print(f"Fechas con imágenes de {kind}: {7-len(absent)-len(incomplete)}/7. "
                  f"Sin ficha seleccionada: {', '.join(absent) or 'ninguna'}. "
                  f"Con ficha sin imagen: {', '.join(incomplete) or 'ninguna'}.")


def save(path, base, days, run, *, verified):
    if not run.isdigit() or len(days) != 7:
        raise ValueError("invalid_review")
    days = [day if day["date"] in verified or day["reasons"] else
            dict(day, reasons=["No se completó la verificación técnica de esta fecha."]) for day in days]
    data = json.dumps({"base": base, "run": run, "days": days}, ensure_ascii=False).encode()
    if len(data) > 900_000:
        raise ValueError("oversize_review")
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
        out.write(data)


def send(data, env, opener=None):
    transfer(data, env, "/api/semana", b"recibida", opener)


if __name__ == "__main__":
    path = Path(os.environ["RUNNER_TEMP"]) / "revision-privada.json"
    try:
        send(path.read_bytes(), os.environ)
    except Exception:
        sys.exit("No se confirmó la entrega a la vista privada. No repetir la lectura del Ordo.")
    finally:
        path.unlink(missing_ok=True)
