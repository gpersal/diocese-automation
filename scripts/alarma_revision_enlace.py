"""Optional private-review handoff. Never pass Access credentials to the Gmail sender."""

import hashlib
import json
import os
import re
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def review_url(env):
    origin = env.get("REVISION_ORIGIN", "")
    run = env.get("GITHUB_RUN_ID", "")
    if (not re.fullmatch(r"https://(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", origin)
            or not re.fullmatch(r"[1-9][0-9]{0,19}", run)
            or env.get("GITHUB_REF") != "refs/heads/main" or env.get("GITHUB_RUN_ATTEMPT") != "1"
            or env.get("GITHUB_REPOSITORY") != "gpersal/diocese-automation"):
        return ""
    return f"{origin}/?revision={run}"


def transfer(data, env, endpoint, expected, opener=None):
    if (not review_url(env) or not env["REVISION_CLIENT_ID"] or not env["REVISION_CLIENT_SECRET"]
            or json.loads(data)["run"] != env["GITHUB_RUN_ID"]):
        raise ValueError("invalid_destination")
    request = Request(env["REVISION_ORIGIN"] + endpoint, data=data, headers={
        "Content-Type": "application/json",
        "CF-Access-Client-Id": env["REVISION_CLIENT_ID"],
        "CF-Access-Client-Secret": env["REVISION_CLIENT_SECRET"],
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
