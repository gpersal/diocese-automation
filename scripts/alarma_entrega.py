"""Receive a weekly public Ordo snapshot from Cloudflare. Never request a browser here."""

from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import sys
from urllib.request import HTTPRedirectHandler, Request, build_opener

from alarma_correo_html import gospel_state
from alarma_lanzar import BOGOTA, prepare, week
from alarma_operativa import ACI_DAY_ALIASES, load, notice, template_name, window
from alarma_ordo_fuente import capture_time
from panel_catalog_match import saint_key

REPO = "gpersal/diocese-automation"
WORKFLOW = "diocesis-alarma-entrega.yml"
SLOTS = ("0630", "0730", "0830")


def recheck_key(base, env):
    key = env.get("ORDO_REVALIDAR", "")
    if key and not re.fullmatch("ordo-" + base + r"-(?:verificar|ensayo)-[1-9][0-9]{0,15}", key):
        raise ValueError("revalidacion_no_autorizada")
    return key


def validate(inputs, env, now):
    base = now.astimezone(BOGOTA).date().isoformat()
    slot = env.get("ORDO_TURNO", "")
    key = recheck_key(base, env) or "ordo-" + base
    if slot:
        if (slot not in SLOTS or env.get("ORDO_REVALIDAR") or env.get("ORDO_CORREO") != "diario"
                or now.astimezone(BOGOTA).strftime("%H%M") < slot):
            raise ValueError("turno_no_autorizado")
        key += "-" + slot
    if not (env.get("GITHUB_ACTIONS") == "true" and env.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and env.get("GITHUB_REPOSITORY") == REPO and env.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
            and env.get("GITHUB_REF") == "refs/heads/main" and env.get("GITHUB_RUN_ATTEMPT") == "1"
            and env.get("ORDO_ACTOR_ID", "").isdigit() and env["ORDO_ACTOR_ID"] == env.get("GITHUB_ACTOR_ID")
            and inputs.get("clave") == key):
        raise ValueError("origen_no_autorizado")
    raw = inputs.get("lote")
    if not isinstance(raw, str) or len(raw.encode()) > 60000:
        raise ValueError("tamano_invalido")
    data = json.loads(raw)
    if not isinstance(data, dict) or data.get("schema") != "ordo.entrega.v1" or data.get("base") != base:
        raise ValueError("lote_invalido")
    captured = capture_time(data.get("generated_at"))
    if (not captured or not now - timedelta(hours=1) <= captured <= now + timedelta(minutes=5)
            or captured.astimezone(BOGOTA).date().isoformat() != base):
        raise ValueError("lote_caducado")
    rows = data.get("items")
    if (not isinstance(rows, list) or len(rows) != 7 or not all(isinstance(row, dict) for row in rows)
            or [row.get("date") for row in rows] != week(now)):
        raise ValueError("semana_no_valida")
    attempts = data.get("attempts")
    if type(attempts) is not int or attempts not in (0, 1):
        raise ValueError("intentos_invalidos")
    reused = data.get("reused", [])
    if (not isinstance(reused, list) or not all(isinstance(day, str) for day in reused)
            or len(set(reused)) != len(reused) or not set(reused) <= set(week(now))
            or reused and slot not in SLOTS[1:]):
        raise ValueError("reutilizacion_no_autorizada")
    for row in rows:
        if not attempts and row["date"] not in reused and row.get("status") != "sin_verificar":
            raise ValueError("lectura_sin_consulta")
        for key, value in row.items():
            if key == "attempts" and type(value) is int and 0 <= value <= 2:
                continue
            if key == "season_headings" and isinstance(value, list) and len(value) <= 7 and all(
                    isinstance(h, str) and 0 < len(h) <= 220 for h in value):
                continue
            if not isinstance(value, str) or len(value) > 220 or re.search(r"[\x00-\x1f\x7f]", value):
                raise ValueError("campo_no_valido")
    return base, prepare(data, now, reused=reused)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def prior_mail_pending(data):
    jobs = data.get("jobs", [])
    if len(jobs) != data.get("total_count"):
        return False
    mail = [job for job in jobs if job["name"] == "correo"]
    if len(mail) != 1:
        return False
    if mail[0]["conclusion"] == "skipped":
        return True
    steps = {step["name"]: step["conclusion"] for step in mail[0].get("steps", [])}
    sent = steps.get("Enviar un único resumen o diagnóstico con Gmail")
    return sent != "success" and (sent == "skipped" or steps.get("Gmail no aceptó el envío") == "success")


def check_unique(base, env, opener=None):
    # Include the current run in the result; fail closed on an incomplete or stale listing.
    url = (f"https://api.github.com/repos/{REPO}/actions/workflows/{WORKFLOW}/runs"
           f"?branch=main&event=workflow_dispatch&per_page=100&created=%3E%3D{base}")
    request = Request(url, headers={"Authorization": "Bearer " + env["GH_TOKEN"],
                                    "X-GitHub-Api-Version": "2026-03-10", "Accept": "application/vnd.github+json"})
    client = opener or build_opener(NoRedirect())
    with client.open(request, timeout=15) as response:
        history = json.load(response)
    runs = history["workflow_runs"]
    original = "ordo-" + base
    slot = env.get("ORDO_TURNO", "")
    if slot:
        today = [r for r in runs if r["display_title"].startswith(original)]
        key = original + "-" + slot
        titles = {r["display_title"] for r in today}
        if (history["total_count"] != len(runs) or len(titles) != len(today)
                or not titles <= {original + "-" + s for s in SLOTS if s <= slot}
                or not any(r["display_title"] == key and str(r["id"]) == env["GITHUB_RUN_ID"] for r in today)):
            raise ValueError("turno_duplicado_o_invalido")
        for prior in today:
            if prior["display_title"] == key:
                continue
            if prior["status"] != "completed" or prior.get("run_attempt") != 1:
                raise ValueError("revision_previa_o_en_curso")
            endpoint = f"https://api.github.com/repos/{REPO}/actions/runs/{int(prior['id'])}/jobs"
            with client.open(Request(endpoint, headers=request.headers), timeout=15) as response:
                if not prior_mail_pending(json.load(response)):
                    raise ValueError("correo_aceptado_o_incierto")
        return
    recheck = recheck_key(base, env)
    first = [run for run in runs if run["display_title"] == original]
    repeats = [run for run in runs if run["display_title"].startswith(original + "-")]
    pilot = recheck.startswith(original + "-ensayo-")
    if pilot and len(repeats) == 2:
        # Only replace a failed format test whose mail job provably never ran.
        current = [r for r in repeats if str(r["id"]) == env["GITHUB_RUN_ID"]]
        failed = [r for r in repeats if str(r["id"]) != env["GITHUB_RUN_ID"]]
        if (history["total_count"] != len(runs) or len(first) != 1 or len(current) != 1 or len(failed) != 1
                or any(r.get("run_attempt") != 1 for r in first + repeats)
                or first[0].get("status") != "completed" or first[0].get("conclusion") != "success"
                or failed[0].get("status") != "completed" or failed[0].get("conclusion") != "failure"
                or failed[0]["display_title"] != f"{original}-ensayo-{first[0]['id']}"
                or current[0]["display_title"] != recheck or recheck != f"{original}-ensayo-{failed[0]['id']}"):
            raise ValueError("ensayo_previo_invalido")
        endpoint = f"https://api.github.com/repos/{REPO}/actions/runs/{int(failed[0]['id'])}/jobs"
        with client.open(Request(endpoint, headers=request.headers), timeout=15) as response:
            jobs = json.load(response)
        if not prior_mail_pending(jobs) or not any(
                j["name"] == "correo" and j.get("conclusion") == "skipped" for j in jobs["jobs"]):
            raise ValueError("correo_previo_no_omitido")
        return
    purpose = "ensayo" if pilot else "verificar"
    selected = repeats if recheck else first
    if (history["total_count"] != len(runs) or len(selected) != 1
            or any(r["display_title"].startswith(original + "-" + s) for s in SLOTS for r in runs)
            or selected[0]["id"] != int(env["GITHUB_RUN_ID"])
            or selected[0]["display_title"] != (recheck or original)
            or (not recheck and repeats)
            or (recheck and (len(first) != 1 or first[0].get("status") != "completed"
                             or first[0].get("conclusion") != ("success" if pilot else "failure")
                             or recheck != f"{original}-{purpose}-{first[0]['id']}"))):
        raise ValueError("duplicado_o_historial_incompleto")


def append(key, text):
    with Path(os.environ[key]).open("a", encoding="utf-8") as out:
        print(text, file=out)


def receive():
    inputs = load(Path(os.environ["GITHUB_EVENT_PATH"]))["inputs"]
    match = re.fullmatch(r"ordo-\d{4}-\d{2}-\d{2}-(\d{4})", inputs.get("clave", ""))
    slot = match[1] if match else ""
    env = dict(os.environ, ORDO_TURNO=slot)
    base, data = validate(inputs, env, datetime.now(timezone.utc))
    check_unique(base, env)
    samples = data.pop("browser_usage")
    with (Path(os.environ["RUNNER_TEMP"]) / "ordo-web.json").open("x", encoding="utf-8") as file:
        json.dump(data, file)
    count = sum(bool(item.get("citation")) for item in data["items"])
    summary = f"### Ordo recibido para {base} (Bogotá)\n\nCitas verificadas: {count}/7. Sesiones solicitadas: {data['browser_attempts']}."
    if slot:
        summary += f" Turno {slot[:2]}:{slot[2:]}. Fechas reutilizadas: {len(json.loads(inputs['lote']).get('reused', []))}."
    for sample in samples:
        duration = f"{sample['ms']} ms" if sample["ms"] is not None else "sin medición"
        summary += f"\n- Navegador hasta la respuesta: {duration}; cierre: {sample['close']}."
    append("GITHUB_STEP_SUMMARY", summary + "\n")
    append("GITHUB_ENV", "ALARMA_AS_OF=" + base)
    append("GITHUB_OUTPUT", "base=" + base)
    append("GITHUB_OUTPUT", "turno=" + slot)


def public_saints(day):
    if "future_saints" in day:
        for item in day["future_saints"]:
            yield item["identity"], item["status"], item["ordo"]
        return
    aliases = ACI_DAY_ALIASES.get(day["date"][5:], {})
    shown = set()
    for item in day["catalogue"]:
        if item["kind"] != "santos":
            continue
        key = saint_key(item["identity"])
        shown.add(aliases.get(key, key))
        yield item["identity"], item["status"], day["saint_selection"]["source"] == "ordo"
    if day["aci"]["status"] == "verificado":
        for row in day["aci"]["candidates"]:
            key = saint_key(row["name"])
            key = aliases.get(key, key)
            if key and key not in shown:
                shown.add(key)
                yield row["name"], "", False


def template_card(day):
    if "future_saints" in day:
        template = next((i for i in day["catalogue"] if i["kind"] == "santos"), {})
        return {"label": template.get("identity", ""), "status": template.get("status", "sin_verificar"),
                "title": template_name(day)}


def email_week(report):
    # Only public source labels and comparison states cross into the mail job.
    days = []
    for day in report["days"]:
        info = day["ordo"].get("liturgy") or {}
        gospel = next((item for item in day["catalogue"] if item["kind"] == "evangelios"), {})
        assignment = day["assignment"]
        days.append(dict(date=day["date"], title=info.get("title") or info.get("celebration"),
                         season=info.get("season"), colors=info.get("colors") or [],
                         week=info.get("week"), status=day["status"], calendar=assignment["status"],
                         comparison=assignment.get("comparison", {}), citation=day["ordo"]["citation"],
                         gospel=gospel.get("status"), variant=gospel.get("reason") == "variante_del_tiempo",
                         long_form=day["ordo"]["provenance"].get("reading_form") == "larga",
                         template=template_card(day), saints=list(public_saints(day))))
    return dict(days=days, time_warning=report.get("time_warning", ""), issues=report["issues"], counts={
        kind: stage["observed"] for kind, stage in report["catalogue_stage"].items()})


def message(report):
    # Only public expectations and verification states, never observed panel values or IDs.
    lines = ["Dios Hoy | Revisión de siete días en solo lectura. No se creó ni editó ningún día.", ""]
    panel_offline = all(day["assignment"]["status"] == "sin_verificar" for day in report["days"]) and any(
        issue["reason"].startswith("login_") for issue in report["issues"])
    if report.get("time_warning"):
        lines.append(report["time_warning"])
    if panel_offline:
        lines.append("No se pudo acceder al panel. No se verificaron días, fichas ni asignaciones. "
                     "Esto no significa que falten. Las referencias siguientes provienen de las fuentes públicas.")
    for day in report["days"]:
        lines.extend(["", day["date"]])
        if not panel_offline:
            lines.append("  Día en el panel: " + day["assignment"]["status"].replace("_", " "))
            if day["status"] != day["assignment"]["status"]:
                lines.append("  Resultado: " + day["status"].replace("_", " "))
        form = " (forma larga)" if day["ordo"]["provenance"].get("reading_form") == "larga" else ""
        lines.append("  Evangelio (Ordo): " + (day["ordo"]["citation"] or "sin confirmar en la fuente") + form)
        info = day["ordo"].get("liturgy") or {}
        if info.get("title"):
            lines.append("  " + info["title"] + " | " + (" o ".join(info.get("colors", [])) or "Color sin confirmar"))
        for item in day["catalogue"]:
            if item["kind"] == "santos" or panel_offline:
                continue
            suffix = " | Panel: " + gospel_state(item["status"])
            if item.get("reason") == "variante_del_tiempo":
                suffix += " (" + day["ordo"]["liturgy"]["season"] + ")"
            elif item.get("reason") == "variante_de_tiempo_no_acreditada":
                suffix += " (comprobar variante del tiempo litúrgico)"
            lines.append("  Ficha del evangelio" + suffix)
        template = template_card(day)
        if template:
            label = template["label"] or "Tiempo por verificar"
            lines.append(f"  {template['title']}: {label} | Panel: " + template["status"].replace("_", " "))
            lines.append("  Santoral de referencia, no asignar:" if day["saint_selection"]["source"] == "plantilla_navidad"
                         else "  Solo para otros años, no asignar este domingo:")
        saints = list(public_saints(day))
        for name, status, ordo in saints:
            mark = " (Ordo)" if ordo else ""
            suffix = "" if panel_offline or not status else " | Panel: " + status.replace("_", " ")
            lines.append(f"  Santo{mark}: " + name + suffix)
        if not saints:
            lines.append("  Santo: " + ("sin referencia" if template else
                                        day["saint_selection"]["status"].replace("_", " ")))
    lines.extend(["", notice(report)])
    return "\n".join(lines)


def main():
    if sys.argv[1:] == ["recibir"]:
        receive()
    elif len(sys.argv) == 3 and sys.argv[1] == "resumen":
        report = load(Path(sys.argv[2]))
        if report.get("as_of") != os.environ["ALARMA_AS_OF"]:
            raise ValueError("fecha_no_valida")
        verified = report.get("verified_dates", [])
        if not all(d in verified for d in window(report["as_of"])[:3]):
            return
        body = message(report)
        if len(body) > 24000:
            body = body[:23900] + "\nInforme recortado. Consulte el resumen de Actions."
        envelope = json.dumps({"text": body, "week": email_week(report), "verified": verified})
        if len(envelope.encode()) > 90000:
            envelope = json.dumps({"text": body, "verified": verified})
        append("GITHUB_OUTPUT", "aviso=" + envelope)
    else:
        raise ValueError("modo_no_valido")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        code = str(error) if type(error) is ValueError and re.fullmatch("[a-z_]+", str(error)) else "datos_o_historial_no_verificables"
        sys.exit("Alarma: " + code + ". No reenviar sin comprobar la ejecución.")
