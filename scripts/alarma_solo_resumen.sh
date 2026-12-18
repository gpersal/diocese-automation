#!/usr/bin/env bash
set -eu
date_of_run=${ALARMA_AS_OF:-$(TZ=America/Bogota date +%F)}
umask 077
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
read -r -a dates <<< "$(python3 scripts/alarma_operativa.py --as-of "$date_of_run" --dates)"

record() {
  local stage=$1 attempts=$2 reason=$3
  python3 - "$dir/diagnostics.json" "$stage" "$attempts" "$reason" <<'PY'
import json
from pathlib import Path
import sys

path, stage, attempts, reason = Path(sys.argv[1]), *sys.argv[2:]
data = json.loads(path.read_text()) if path.exists() else {}
data[stage] = {"attempts": int(attempts), "reason": reason}
path.write_text(json.dumps(data))
PY
}

silently() {
  local stage=$1 limit=$2 rc=0
  shift 2
  timeout --kill-after=5s "$limit" "$@" > "$dir/$stage.log" 2>&1 || rc=$?
  case $rc in
    0) record "$stage" 1 "";;
    124|137) record "$stage" 1 tiempo_agotado;;
    *) record "$stage" 1 lectura_no_completada;;
  esac
}

if [[ ${ALARMA_SOLO_PANEL:-0} == 1 ]]; then
  printf '{}\n' > "$dir/diagnostics.json"
else
  if [[ -s "$RUNNER_TEMP/ordo-web.json" ]]; then
    mv "$RUNNER_TEMP/ordo-web.json" "$dir/ordo.json"
  else
    record ordo 0 browser_run_entrega_no_recibida
  fi
  silently aci 135s env -u DIOCESIS_USERNAME -u DIOCESIS_PASSWORD python3 \
    scripts/alarma_aci.py "$dir/aci.json" "${dates[@]}"
fi

if [[ ${ALARMA_BROWSER_READY:-1} != 1 ]]; then
  record catalogo 0 navegador_no_disponible
  record asignaciones 0 navegador_no_disponible
elif [[ -z "${DIOCESIS_USERNAME:-}" || -z "${DIOCESIS_PASSWORD:-}" ]]; then
  record catalogo 0 secrets_no_disponibles
  record asignaciones 0 secrets_no_disponibles
else
  silently panel 940s node scripts/alarma_panel.mjs "$dir" "$date_of_run" "${dates[@]}"
  if [[ ${GITHUB_ACTIONS:-} == true ]]; then
    printf '## Lectura de asignaciones (diagnóstico saneado)\n\n'
    sed -nE '/^Acceso GET: etapa=[a-z]+ http=[0-9]{1,3} ms=[0-9]+$/s/^/- /p' "$dir/panel.log"
    sed -n '/^Miniaturas: lectura opcional incompleta$/p' "$dir/panel.log"
    sed -nE '/^[0-9]{4}-[0-9]{2}-[0-9]{2} (presente|faltante|ambiguo|sin_verificar) [0-9]+ [a-z0-9_]+( [a-z0-9_,]+)?$/s/^/- /p' "$dir/panel.log"
    printf '\n'
  fi
fi
unset DIOCESIS_USERNAME DIOCESIS_PASSWORD
if [[ ${ALARMA_SOLO_PANEL:-0} == 1 ]]; then
  python3 scripts/alarma_operativa.py --as-of "$date_of_run" --directory "$dir" --check-panel
  exit 0
fi
rc=0
python3 scripts/alarma_operativa.py --as-of "$date_of_run" --directory "$dir" --check-remote || rc=$?
if [[ ${ALARMA_PREPARAR_AVISO:-0} == 1 && -s "$dir/report.json" ]]; then
  python3 scripts/alarma_entrega.py resumen "$dir/report.json"
fi
exit "$rc"
