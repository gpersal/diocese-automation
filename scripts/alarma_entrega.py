"""Receive a weekly public Ordo snapshot from Cloudflare. Never request a browser here."""

from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import sys
from urllib.request import HTTPRedirectHandler, Request, build_opener

from alarma_lanzar import BOGOTA, prepare, week
from alarma_operativa import ACI_DAY_ALIASES, load, notice
from alarma_ordo_fuente import capture_time
from panel_catalog_match import saint_key

REPO = "gpersal/diocese-automation"
WORKFLOW = "diocesis-alarma-entrega.yml"


def recheck_key(base, env):
    key = env.get("ORDO_REVALIDAR", "")
    if key and not re.fullmatch("ordo-" + base + r"-verificar-[1-9][0-9]{0,15}", key):
        raise ValueError("revalidacion_no_autorizada")
    return key


def validate(inputs, env, now):
    base = now.astimezone(BOGOTA).date().isoformat()
    if not (env.get("GITHUB_ACTIONS") == "true" and env.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and env.get("GITHUB_REPOSITORY") == REPO and env.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
            and env.get("GITHUB_REF") == "refs/heads/main" and env.get("GITHUB_RUN_ATTEMPT") == "1"
            and env.get("ORDO_ACTOR_ID", "").isdigit() and env["ORDO_ACTOR_ID"] == env.get("GITHUB_ACTOR_ID")
            and inputs.get("clave") == (recheck_key(base, env) or "ordo-" + base)):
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
    for row in rows:
        if not attempts and row.get("status") != "sin_verificar":
            raise ValueError("lectura_sin_consulta")
        for key, value in row.items():
            if key == "attempts" and type(value) is int and 0 <= value <= 2:
                continue
            if key == "season_headings" and isinstance(value, list) and len(value) <= 7 and all(
                    isinstance(h, str) and 0 < len(h) <= 220 for h in value):
                continue
            if not isinstance(value, str) or len(value) > 220 or re.search(r"[\x00-\x1f\x7f]", value):
                raise ValueError("campo_no_valido")
    return base, prepare(data, now)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def check_unique(base, env, opener=None):
    # Include the current run in the result; fail closed on an incomplete or stale listing.
    url = (f"https://api.github.com/repos/{REPO}/actions/workflows/{WORKFLOW}/runs"
           f"?branch=main&event=workflow_dispatch&per_page=100&created=%3E%3D{base}")
    request = Request(url, headers={"Authorization": "Bearer " + env["GH_TOKEN"],
                                    "X-GitHub-Api-Version": "2026-03-10", "Accept": "application/vnd.github+json"})
    with (opener or build_opener(NoRedirect())).open(request, timeout=15) as response:
        history = json.load(response)
    runs = history["workflow_runs"]
    original = "ordo-" + base
    recheck = recheck_key(base, env)
    first = [run for run in runs if run["display_title"] == original]
    repeats = [run for run in runs if run["display_title"].startswith(original + "-verificar-")]
    selected = repeats if recheck else first
    if (history["total_count"] != len(runs) or len(selected) != 1
            or selected[0]["id"] != int(env["GITHUB_RUN_ID"])
            or selected[0]["display_title"] != (recheck or original)
            or (not recheck and repeats)
            or (recheck and (len(first) != 1 or first[0].get("status") != "completed"
                             or first[0].get("conclusion") != "failure"
                             or recheck != f"{original}-verificar-{first[0]['id']}"))):
        raise ValueError("duplicado_o_historial_incompleto")


def append(key, text):
    with Path(os.environ[key]).open("a", encoding="utf-8") as out:
        print(text, file=out)


def receive():
    inputs = load(Path(os.environ["GITHUB_EVENT_PATH"]))["inputs"]
    base, data = validate(inputs, os.environ, datetime.now(timezone.utc))
    check_unique(base, os.environ)
    samples = data.pop("browser_usage")
    with (Path(os.environ["RUNNER_TEMP"]) / "ordo-web.json").open("x", encoding="utf-8") as file:
        json.dump(data, file)
    count = sum(bool(item.get("citation")) for item in data["items"])
    summary = f"### Ordo recibido para {base} (Bogotá)\n\nCitas verificadas: {count}/7. Sesiones solicitadas: {data['browser_attempts']}."
    for sample in samples:
        duration = f"{sample['ms']} ms" if sample["ms"] is not None else "sin medición"
        summary += f"\n- Navegador hasta la respuesta: {duration}; cierre: {sample['close']}."
    append("GITHUB_STEP_SUMMARY", summary + "\n")
    append("GITHUB_ENV", "ALARMA_AS_OF=" + base)
    append("GITHUB_OUTPUT", "base=" + base)


def message(report):
    # Only public expectations and verification states, never observed panel values or IDs.
    lines = ["Dios Hoy | Revisión de siete días en solo lectura. No se creó ni editó ningún día.", ""]
    panel_offline = all(day["assignment"]["status"] == "sin_verificar" for day in report["days"]) and any(
        issue["reason"].startswith("login_") for issue in report["issues"])
    if panel_offline:
        lines.append("No se pudo acceder al panel. No se verificaron días, fichas ni asignaciones. "
                     "Esto no significa que falten. Las referencias siguientes provienen de las fuentes públicas.")
    for day in report["days"]:
        lines.extend(["", day["date"]])
        if not panel_offline:
            lines.append("  Día en el panel: " + day["assignment"]["status"].replace("_", " "))
            if day["status"] != day["assignment"]["status"]:
                lines.append("  Resultado: " + day["status"].replace("_", " "))
        lines.append("  Evangelio (Ordo): " + (day["ordo"]["citation"] or "sin confirmar en la fuente"))
        aliases = ACI_DAY_ALIASES.get(day["date"][5:], {})
        shown = set()
        for item in day["catalogue"]:
            if item["kind"] == "santos":
                mark = " (Ordo)" if day["saint_selection"]["source"] == "ordo" else ""
                label = f"Santo{mark}: " + item["identity"]
                key = saint_key(item["identity"])
                shown.add(aliases.get(key, key))
            elif panel_offline:
                continue
            else:
                label = "Ficha del evangelio"
            suffix = "" if panel_offline else " | Panel: " + item["status"].replace("_", " ")
            if not panel_offline and item["kind"] == "evangelios":
                if item.get("reason") == "variante_del_tiempo":
                    suffix += " (" + day["ordo"]["liturgy"]["season"] + ")"
                elif item.get("reason") == "variante_de_tiempo_no_acreditada":
                    suffix += " (comprobar variante del tiempo litúrgico)"
            lines.append("  " + label + suffix)
        # Additional public names are informative, not panel results or alternative assignments.
        aci = day["aci"]
        if aci["status"] == "verificado":
            for row in aci["candidates"]:
                key = saint_key(row["name"])
                key = aliases.get(key, key)
                if key and key not in shown:
                    lines.append("  Santo: " + row["name"])
                    shown.add(key)
        if not shown:
            lines.append("  Santo: " + day["saint_selection"]["status"].replace("_", " "))
    lines.extend(["", notice(report)])
    return "\n".join(lines)


def main():
    if sys.argv[1:] == ["recibir"]:
        receive()
    elif len(sys.argv) == 3 and sys.argv[1] == "resumen":
        report = load(Path(sys.argv[2]))
        if report.get("as_of") != os.environ["ALARMA_AS_OF"]:
            raise ValueError("fecha_no_valida")
        body = message(report)
        if len(body) > 24000:
            body = body[:23900] + "\nInforme recortado. Consulte el resumen de Actions."
        append("GITHUB_OUTPUT", "aviso=" + json.dumps(body))
    else:
        raise ValueError("modo_no_valido")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        code = str(error) if type(error) is ValueError and re.fullmatch("[a-z_]+", str(error)) else "datos_o_historial_no_verificables"
        sys.exit("Alarma: " + code + ". No reenviar sin comprobar la ejecución.")
