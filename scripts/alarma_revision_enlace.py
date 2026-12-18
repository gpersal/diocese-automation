"""Sign the optional private-review handoff separately from Gmail and editor login."""

import hashlib
import hmac
import json
import os
import re
import time
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def review_url(env):
    origin = env.get("REVISION_ORIGIN", "")
    run = env.get("GITHUB_RUN_ID", "")
    if (not re.fullmatch(r"https://(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", origin)
            or not re.fullmatch(r"[1-9][0-9]{0,19}", run)
            or env.get("GITHUB_REF") != "refs/heads/codex/prueba-revision-qikl0cufca" or env.get("GITHUB_RUN_ATTEMPT") != "1"
            or env.get("GITHUB_REPOSITORY") != "gpersal/diocese-automation"):
        return ""
    return f"{origin}/?revision={run}"


def transfer(data, env, endpoint, expected, opener=None):
    key = env.get("REVISION_DELIVERY_KEY", "")
    if (env.get("REVISION_ORIGIN") != "https://diocesis-revision-prueba.gabrielperdomosalazar.workers.dev" or not review_url(env) or not re.fullmatch(r"[a-f0-9]{64}", key)
            or endpoint not in {"/api/semana", "/api/destinatario"}
            or json.loads(data)["run"] != env["GITHUB_RUN_ID"]):
        raise ValueError("invalid_destination")
    target = env["REVISION_ORIGIN"] + endpoint
    stamp = str(int(time.time()))
    signed = f"{stamp}\n{target}\n".encode() + data
    request = Request(target, data=data, headers={
        "Content-Type": "application/json",
        "User-Agent": "DiosHoy-Revision/1.0 (+https://github.com/gpersal/diocese-automation)",
        "X-Revision-Time": stamp,
        "X-Revision-Signature": hmac.new(key.encode(), signed, "sha256").hexdigest(),
    })
    with (opener or build_opener(NoRedirect())).open(request, timeout=15) as response:
        if response.status != 201 or response.read(64) != expected:
            raise ValueError("not_received")


def bind_recipient(env, opener=None):
    run = env["GITHUB_RUN_ID"]
    email = env["ALARMA_EMAIL_TO"].strip().lower()
    if not re.fullmatch(r"[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}", email):
        raise ValueError("invalid_recipient")
    recipient = hashlib.sha256(f"{run}:{email}".encode()).hexdigest()
    data = json.dumps({"run": run, "recipient": recipient}).encode()
    transfer(data, env, "/api/destinatario", b"vinculado", opener)


if __name__ == "__main__":
    try:
        bind_recipient(os.environ)
    except Exception:
        raise SystemExit("No se vinculó la revisión privada. El aviso seguirá sin enlace.")
