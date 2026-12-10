"""Render a fixed fictional editorial case and send it only on explicit confirmation."""

import argparse
from datetime import date, timedelta
import os

from alarma_aviso import render_notice
from gmail_alarma import GmailError, gmail_settings, send_email


def make_sample():
    base = date(2000, 1, 1)
    day = (base + timedelta(days=1)).isoformat()
    rows = [{"date": day, "days_before": 1, "kind": "santos", "status": "faltante",
             "identity": "Ficha ficticia de prueba", "deadline": base.isoformat(),
             "module_url": "https://example.org/"}]
    technical = {"days": 3, "stages": {"Ordo": {"outcome": "failure", "attempts": 1, "reason": "http_403"}},
                 "details": {"window": [(base + timedelta(days=i)).isoformat() for i in range(1, 4)],
                             "unresolved": [{"date": day, "kind": "evangelios", "count": 1,
                                             "reason": "fuente_no_verificada"}]}}
    subject, body = render_notice(base.isoformat(), rows, technical)
    return "[PRUEBA] " + subject, "DATOS FICTICIOS. No crear ni editar fichas a partir de este mensaje.\n\n" + body


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--confirmar-envio", action="store_true")
    args = parser.parse_args(argv)
    subject, body = make_sample()
    if not args.confirmar_envio:
        print(subject, body, sep="\n\n")
        return
    if os.environ.get("GITHUB_ACTIONS") == "true" and (
        os.environ.get("GITHUB_REF") != "refs/heads/main"
        or os.environ.get("GITHUB_RUN_ATTEMPT") != "1"
    ):
        parser.exit(1, "El piloto solo puede enviar en el primer intento desde main.\n")
    try:
        settings = gmail_settings()
        if settings is None:
            raise GmailError("Falta configurar Gmail OAuth.")
        send_email(settings, subject, body)
    except GmailError as error:
        parser.exit(1, f"{error}\n")
    print("prueba_editorial_aceptada")


if __name__ == "__main__":
    main()
