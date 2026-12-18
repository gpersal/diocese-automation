"""Private seven-day projection. No catalogue export, messaging or panel writer."""

import hashlib
import json
import os
from pathlib import Path
import re
import sys
from urllib.request import HTTPRedirectHandler, Request, build_opener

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
        "options": options, "reasons": reasons,
    }


def save(path, base, days, run):
    if not run.isdigit() or len(days) != 7:
        raise ValueError("invalid_review")
    data = json.dumps({"base": base, "run": run, "days": days}, ensure_ascii=False).encode()
    if len(data) > 900_000:
        raise ValueError("oversize_review")
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
        out.write(data)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def send(data, env, opener=None):
    origin = env["REVISION_ORIGIN"]
    if (not re.fullmatch(r"https://[a-z0-9][a-z0-9.-]*\.[a-z]{2,}", origin)
            or not env["REVISION_CLIENT_ID"] or not env["REVISION_CLIENT_SECRET"]
            or env.get("GITHUB_REF") != "refs/heads/main" or env.get("GITHUB_RUN_ATTEMPT") != "1"
            or env.get("GITHUB_REPOSITORY") != "gpersal/diocese-automation"
            or json.loads(data)["run"] != env["GITHUB_RUN_ID"]):
        raise ValueError("invalid_destination")
    request = Request(origin + "/api/semana", data=data, headers={
        "Content-Type": "application/json",
        "CF-Access-Client-Id": env["REVISION_CLIENT_ID"],
        "CF-Access-Client-Secret": env["REVISION_CLIENT_SECRET"],
    })
    with (opener or build_opener(NoRedirect())).open(request, timeout=15) as response:
        if response.status != 201 or response.read(64) != b"recibida":
            raise ValueError("not_received")


if __name__ == "__main__":
    path = Path(os.environ["RUNNER_TEMP"]) / "revision-privada.json"
    try:
        send(path.read_bytes(), os.environ)
    except Exception:
        sys.exit("No se confirmó la entrega a la vista privada. No repetir la lectura del Ordo.")
    finally:
        path.unlink(missing_ok=True)
