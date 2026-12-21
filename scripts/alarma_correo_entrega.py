"""Single gated delivery from the protected alarma-correo job."""

from datetime import datetime, timedelta
import json
import os
import re
import sys
from zoneinfo import ZoneInfo

from gmail_alarma import GmailError, gmail_settings, send_email
from alarma_correo_html import render
from alarma_revision_enlace import review_url


def deliver(env, today, transport=send_email):
    base = env.get("FECHA_REVISION", "")
    recheck = env.get("ORDO_REVALIDAR", "")
    allowed = (env.get("ORDO_CORREO") == recheck and
               re.fullmatch("ordo-" + today.isoformat() + r"-(?:verificar|ensayo)-[1-9][0-9]{0,15}", recheck)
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
    if not isinstance(body, dict) or env.get("RESULTADO") != "success":
        raise GmailError("Informe no disponible. Consultar el resumen de GitHub.")
    dates = [(today + timedelta(days=i)).isoformat() for i in range(1, 8)]
    verified = body.get("verified")
    if (not isinstance(verified, list) or verified[:3] != dates[:3]
            or verified != [day for day in dates if day in verified]):
        raise GmailError("Sin evidencia suficiente de las tres fechas inmediatas.")
    week = body.get("week")
    complete = len(verified) == 7
    body = body.get("text")
    if not isinstance(body, str) or not body or len(body) > 24000:
        raise GmailError("Informe no disponible. Consultar el resumen de GitHub.")
    slot = env.get("ORDO_TURNO")
    if (slot and (slot not in ("0630", "0730", "0830") or env.get("ORDO_CORREO") != "diario" or recheck)
            or not slot and env.get("ORDO_CORREO") == "diario"):
        raise GmailError("Turno sin autorización para enviar este informe.")
    status = "Revisión semanal" if complete else "Revisión incompleta"
    subject = f"Dios Hoy | {status} del {base}" + (" (segunda prueba)" if recheck else "")
    if "-ensayo-" in recheck:
        subject = f"[PRUEBA] Dios Hoy | {status} del {base}"
    body = f"Fechas verificadas: {len(verified)}/7. Las tres próximas fechas están verificadas.\n\n" + body
    link = "https://github.com/gpersal/diocese-automation/actions/runs/" + env["GITHUB_RUN_ID"]
    review = review_url(env)
    if review:
        body += ("\n\nRevisar y seleccionar días: " + review +
                 "\nRevisión privada hasta medianoche de Bogotá. Solo «Confirmar y crear» solicita la publicación.")
    options = {}
    if week:
        try:
            html = render(week, base, link, complete, verified, review=review)
            if len(html.encode()) < 94000:
                options["html"] = html
        except (KeyError, ValueError, TypeError, IndexError, AttributeError):
            pass  # The plain alternative must survive a malformed presentation.
    transport(settings, subject, body + "\n\nEjecución en GitHub: " + link, **options)
    if transport is send_email:
        print("Formato entregado: " + ("HTML y texto alternativo." if options else "solo texto."))
    return complete


if __name__ == "__main__":
    try:
        complete = deliver(os.environ, datetime.now(ZoneInfo("America/Bogota")).date())
    except GmailError as error:
        if not error.unconfirmed and os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
                print("rechazado=true", file=output)
        sys.exit(f"Gmail: {error} Verificar el buzón antes de repetir.")
    except Exception:
        sys.exit("Gmail: envío no confirmado. No repetir automáticamente.")
    print("Gmail aceptó el aviso. Confirmar recepción en el buzón.")
    if not complete:
        print("La revisión está incompleta; no repetir el correo.")
