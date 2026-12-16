"""Single gated delivery from the protected alarma-correo job."""

from datetime import datetime
import json
import os
import re
import sys
from zoneinfo import ZoneInfo

from gmail_alarma import GmailError, gmail_settings, send_email


def deliver(env, today, transport=send_email):
    base = env.get("FECHA_REVISION", "")
    recheck = env.get("ORDO_REVALIDAR", "")
    allowed = (env.get("ORDO_CORREO") == recheck and
               re.fullmatch("ordo-" + today.isoformat() + r"-verificar-[1-9][0-9]{0,15}", recheck)
               if recheck else env.get("ORDO_CORREO") in (base, "diario"))
    if not (base == today.isoformat() and allowed
            and env.get("GITHUB_RUN_ATTEMPT") == "1" and env.get("GITHUB_REF") == "refs/heads/main"
            and env.get("GITHUB_REPOSITORY") == "gpersal/diocese-automation"
            and env.get("GITHUB_RUN_ID", "").isdigit()):
        raise GmailError("Envío no autorizado o fuera de fecha.")
    settings = gmail_settings(env)
    if not settings:
        raise GmailError("No se configuró Gmail.")
    try:
        body = json.loads(env.get("AVISO", ""))
    except ValueError:
        body = None
    complete = env.get("RESULTADO") == "success"
    if not isinstance(body, str) or not body or len(body) > 24000:
        complete = False
        body = "No se recuperó el informe de las siete fechas. Revisar la ejecución; no se confirman faltantes."
    status = "Revisión semanal" if complete else "Revisión incompleta"
    subject = f"Dios Hoy | {status} del {base}" + (" (segunda prueba)" if recheck else "")
    link = "https://github.com/gpersal/diocese-automation/actions/runs/" + env["GITHUB_RUN_ID"]
    transport(settings, subject, body + "\n\nEjecución en GitHub: " + link)
    return complete


if __name__ == "__main__":
    try:
        complete = deliver(os.environ, datetime.now(ZoneInfo("America/Bogota")).date())
    except GmailError as error:
        sys.exit(f"Gmail: {error} Verificar el buzón antes de repetir.")
    except Exception:
        sys.exit("Gmail: envío no confirmado. No repetir automáticamente.")
    print("Gmail aceptó el aviso. Confirmar recepción en el buzón.")
    if not complete:
        print("La revisión está incompleta; no repetir el correo.")
