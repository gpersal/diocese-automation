#!/usr/bin/env bash
set -eu

case "${CORREO:-}" in
  prueba) exec python3 scripts/gmail_alarma.py prueba ;;
  avisos) ;;
  *) echo 'No se habilitó el envío de correo.'; exit 0 ;;
esac

umask 077
mkdir -p output/alarma
if [[ -n "$AVISOS" ]]; then
  printf '%s\n' "$AVISOS" > output/alarma/avisos.json
else
  as_of="${FECHA_REVISION:-$(TZ=America/Bogota date +%F)}"
  printf '{"as_of":"%s","items":[]}\n' "$as_of" > output/alarma/avisos.json
fi

flags=()
if [[ "$VERIFICACION" != verified || "$REVISION" != success ]]; then
  python3 - <<'PY'
import json
import os
from pathlib import Path

run_url = f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
days = os.environ["DIAS_REVISION"]
payload = {"stages": json.loads(os.environ["ETAPAS"] or "{}"), "run_url": run_url,
           "days": int(days) if days in ("1", "2", "3", "4", "5", "6", "7") else 3,
           "details": json.loads(os.environ["DETALLE_TECNICO"] or "{}")}
Path("output/alarma/diagnostico.json").write_text(json.dumps(payload), encoding="utf-8")
PY
  flags+=(--technical-input output/alarma/diagnostico.json)
elif [[ "$ESTADO_EDITORIAL" == no_confirmed_issues && -z "$AVISOS" && "$DIAS_REVISION" =~ ^[1-7]$ ]]; then
  flags+=(--verified-clear-days "$DIAS_REVISION")
elif [[ "$ESTADO_EDITORIAL" != needs_review || -z "$AVISOS" ]]; then
  echo '::error::El resumen no contiene el estado editorial esperado.'
  exit 1
fi

exec python3 scripts/alarma_dios_hoy.py --report-input output/alarma/avisos.json \
  --mail-state output/alarma/enviados.json "${flags[@]}"
