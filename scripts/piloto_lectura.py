"""One-off read-only pilot. Receives public references, never sends email."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys

from alarma_lanzar import BOGOTA, prepare, week
from alarma_revision_enlace import transfer

def require(condition):
    if not condition:
        raise SystemExit("Entrada de prueba no valida")

def main():
    now = datetime.now(timezone.utc)
    base = now.astimezone(BOGOTA).date().isoformat()
    e = os.environ
    require(base == "2026-12-18" and e.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and e.get("GITHUB_REPOSITORY") == "gpersal/diocese-automation"
            and e.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
            and e.get("GITHUB_RUN_ATTEMPT") == "1" and e.get("GITHUB_ACTOR_ID") == "257298351"
            and e.get("GITHUB_REF") == "refs/heads/codex/prueba-revision-qikl0cufca")
    folder = Path(e["RUNNER_TEMP"])
    if sys.argv[1] == "recibir":
        payload = json.loads(Path(e["GITHUB_EVENT_PATH"]).read_text())["inputs"]["lote"]
        require(len(payload.encode()) <= 60000)
        packet = json.loads(payload)
        require(packet["schema"] == "ordo.entrega.v1" and packet["base"] == base
                and packet["attempts"] == 1 and not packet.get("reused")
                and [row["date"] for row in packet["items"]] == week(now))
        data = prepare(packet, now)
        require(all(r.get("citation") for r in data["items"][:3]))
        with (folder / "ordo-web.json").open("x") as f:
            json.dump(data, f)
        print("Ordo verificado:", sum(bool(r.get("citation")) for r in data["items"]), "/7")
        return
    require(sys.argv[1] == "entregar")
    file = folder / "revision-privada.json"
    raw = file.read_bytes()
    data = json.loads(raw)
    require(data["base"] == base and [d["date"] for d in data["days"]] == week(now)
            and data["run"] == e["GITHUB_RUN_ID"] and len(raw) <= 900000)
    for day in data["days"]:
        cards = day["options"]
        images = sum(bool(card["image"]) for card in cards)
        print("COBERTURA", day["date"], "opciones", len(cards), "miniaturas", images,
              "especial", int(day["seasonal"]), "dia_observado", int(day["calendar"]["day_observed"]),
              "propuesta", int(not day["reasons"]))
    try:
        transfer(raw, dict(e, REVISION_ORIGIN="https://diocesis-revision-prueba.gabrielperdomosalazar.workers.dev"), "/api/semana", b"recibida")
    except Exception as exc:
        print("Fallo de entrega:",type(exc).__name__,getattr(exc, "code", "-"))
        raise SystemExit(1)
    print("ENTREGA 201", len(raw))

if __name__ == "__main__":
    main()
