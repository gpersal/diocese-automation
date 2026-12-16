#!/usr/bin/env python3
"""Authorize and send Dios Hoy notices through the Gmail send-only API."""

import argparse
import base64
from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import parsedate_to_datetime
import json
import logging
import os
from pathlib import Path
import ssl
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


SCOPE = "https://www.googleapis.com/auth/gmail.send"
TOKEN_URL = "https://oauth2.googleapis.com/token"
SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
CLIENT_KEYS = ("ALARMA_GMAIL_CLIENT_ID", "ALARMA_GMAIL_CLIENT_SECRET", "ALARMA_GMAIL_REFRESH_TOKEN")
MAIL_KEYS = ("ALARMA_EMAIL_FROM", "ALARMA_EMAIL_TO")


class GmailError(Exception):
    def __init__(self, message, *, retryable=False, retry_after=None, unconfirmed=False):
        super().__init__(message)
        self.retryable = retryable
        self.retry_after = retry_after
        self.unconfirmed = unconfirmed


def gmail_settings(values=None):
    values = os.environ if values is None else values
    settings = tuple(values.get(key) for key in (*CLIENT_KEYS, *MAIL_KEYS))
    if not any(settings[:3]):
        return None
    if not all(settings):
        raise GmailError("Configuracion OAuth de Gmail incompleta.")
    return settings


def retry_delay(headers):
    value = headers.get("Retry-After", "").strip() if headers else ""
    if value.isascii() and value.isdecimal():
        return min(int(value), 31) if len(value) <= 2 else 31
    if value:
        try:
            target = parsedate_to_datetime(value)
            if target.tzinfo is not None:
                return max(0, (target - datetime.now(timezone.utc)).total_seconds())
        except (ValueError, TypeError, OverflowError):
            pass
    return None


def post_json(request, operation):
    try:
        with urlopen(request, timeout=30, context=ssl.create_default_context()) as response:
            return json.load(response)
    except HTTPError as error:
        if operation == "renovacion" and error.code == 400:
            try:
                reason = json.load(error).get("error")
            except (ValueError, AttributeError):
                reason = None
            if reason == "invalid_grant":
                raise GmailError("Google rechazo el token. Reautoriza la cuenta remitente.") from None
        ambiguous = operation == "entrega" and (error.code == 408 or error.code >= 500)
        detail = " Entrega no confirmada; no reenviar sin comprobar el buzon." if ambiguous else ""
        raise GmailError(
            f"Gmail: fallo de {operation} (HTTP {error.code}).{detail}",
            retryable=error.code == 429 or (
                operation == "renovacion" and error.code in {408, 500, 502, 503, 504}
            ),
            retry_after=retry_delay(error.headers),
            unconfirmed=ambiguous,
        ) from None
    except (URLError, OSError, ValueError):
        ambiguous = operation == "entrega"
        detail = " No reenviar sin comprobar el buzon." if ambiguous else ""
        raise GmailError(
            f"Gmail: no se pudo confirmar la {operation}.{detail}",
            retryable=not ambiguous, unconfirmed=ambiguous,
        ) from None


def post_with_retries(request, operation):
    for attempt in range(1, 4):
        try:
            return post_json(request, operation)
        except GmailError as error:
            if not error.retryable:
                raise
            if attempt == 3:
                raise GmailError(f"{error} Se agotaron los 3 intentos.") from None
            delay = max(2 ** attempt, error.retry_after or 0)
            if delay > 30:
                raise GmailError(f"{error} Gmail pide esperar mas de 30 segundos; reprograma la prueba.") from None
            time.sleep(delay)


def send_email(settings, subject, body, *, html=None):
    client_id, client_secret, refresh_token, sender, recipient = settings
    token = post_with_retries(Request(TOKEN_URL, data=urlencode({
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
        "scope": SCOPE,
    }).encode()), "renovacion")
    if not isinstance(token, dict) or not token.get("access_token"):
        raise GmailError("Google no devolvio el token de acceso.")
    if set((token.get("scope") or SCOPE).split()) != {SCOPE}:
        raise GmailError("Google no confirmo un token exclusivo de gmail.send.")

    message = EmailMessage()
    message["From"] = sender
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)
    if html:
        message.add_alternative(html, subtype="html")
    raw = base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")
    result = post_with_retries(Request(SEND_URL, data=json.dumps({"raw": raw}).encode(), headers={
        "Authorization": f"Bearer {token['access_token']}",
        "Content-Type": "application/json",
    }), "entrega")
    if not isinstance(result, dict) or not result.get("id"):
        raise GmailError("Gmail no confirmo la aceptacion del mensaje; no reenviar sin comprobar el buzon.",
                         unconfirmed=True)


def authorize(client_path, output):
    from google_auth_oauthlib.flow import InstalledAppFlow, WSGITimeoutError

    if output.exists():
        raise GmailError("La salida ya existe. Usa otra ruta para renovar la autorizacion.")
    client = json.loads(client_path.read_text(encoding="utf-8")).get("installed", {})
    if (not all(client.get(key) for key in ("client_id", "client_secret"))
            or client.get("auth_uri") not in {
                "https://accounts.google.com/o/oauth2/auth", "https://accounts.google.com/o/oauth2/v2/auth",
            }
            or client.get("token_uri") != TOKEN_URL):
        raise GmailError("Selecciona el JSON de un cliente de escritorio de Google.")

    flow = InstalledAppFlow.from_client_config({"installed": client}, scopes=[SCOPE], autogenerate_code_verifier=True)
    logging.getLogger("google_auth_oauthlib.flow").setLevel(logging.WARNING)
    try:
        credentials = flow.run_local_server(
            host="127.0.0.1", port=0, prompt="consent", access_type="offline", timeout_seconds=180,
            authorization_prompt_message="Autoriza el envio de Gmail en el navegador que se abrira.",
            success_message="Google devolvio la autorizacion. Vuelve a la terminal.",
        )
    except WSGITimeoutError:
        raise GmailError("No se recibio el consentimiento a tiempo. Ejecuta autorizar y aprueba en el navegador.") from None
    if not credentials.refresh_token or set(credentials.granted_scopes or []) != {SCOPE}:
        raise GmailError("Google no devolvio una autorizacion exclusiva de gmail.send.")

    values = dict(zip(CLIENT_KEYS, (credentials.client_id, credentials.client_secret, credentials.refresh_token)))
    with os.fdopen(os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as handle:
        json.dump(values, handle)
    print("Autorizacion de solo envio guardada. Usa el archivo privado para configurar Actions.")


def send_test(settings):
    if settings is None:
        raise GmailError("Falta configurar Gmail OAuth.")
    send_email(settings, "Dios Hoy | Prueba de correo", "Correo de prueba de la alarma editorial de Dios Hoy.")
    return "prueba_enviada"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="operation", required=True)
    setup = commands.add_parser("autorizar")
    setup.add_argument("--cliente", type=Path, required=True)
    setup.add_argument("--salida", type=Path, required=True)
    test = commands.add_parser("prueba")
    test.add_argument("--credenciales", type=Path)
    test.add_argument("--remitente")
    test.add_argument("--destinatario")
    args = parser.parse_args()
    try:
        if args.operation == "autorizar":
            authorize(args.cliente, args.salida)
        elif args.credenciales:
            values = json.loads(args.credenciales.read_text(encoding="utf-8"))
            values.update(zip(MAIL_KEYS, (args.remitente, args.destinatario)))
            print(send_test(gmail_settings(values)))
        else:
            if args.remitente or args.destinatario:
                parser.error("--remitente y --destinatario requieren --credenciales.")
            print(send_test(gmail_settings()))
    except GmailError as error:
        parser.exit(1, f"{error}\n")
    except ImportError:
        parser.exit(1, "Instala google-auth-oauthlib en el entorno de autorizacion.\n")
    except Exception:
        parser.exit(1, "No se pudo completar la operacion. Comprueba el consentimiento, el archivo y los datos de Gmail.\n")


if __name__ == "__main__":
    main()
