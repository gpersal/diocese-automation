#!/usr/bin/env bash
set -eu
date_of_run=$(TZ=America/Bogota date +%F)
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
    *)
      local reason=lectura_no_completada
      if [[ $stage == catalogo || $stage == busqueda ]]; then
        local login
        login=$(sed -nE 's/^Panel: login \(([a-z0-9_,]+)\)\.$/\1/p' "$dir/$stage.log" | head -1)
        if [[ -n "$login" ]]; then reason="login_no_confirmado:$login"; fi
      fi
      record "$stage" 1 "$reason"
      ;;
  esac
}

if [[ -n ${ORDO_REFERENCIAS_URL:-} ]]; then
  silently ordo 75s env -u DIOCESIS_USERNAME -u DIOCESIS_PASSWORD python3 \
    scripts/alarma_ordo_fuente.py "$dir/ordo.json" --as-of "$date_of_run"
elif [[ ${ALARMA_BROWSER_READY:-1} == 1 ]]; then
  silently ordo 215s env -u DIOCESIS_USERNAME -u DIOCESIS_PASSWORD node \
    scripts/alarma_ordo_calendario.mjs "$dir/ordo.json" "${dates[@]}"
else
  record ordo 0 navegador_no_disponible
fi
if python3 - "$dir/ordo.json" "$date_of_run" <<'PY'
import sys
from pathlib import Path
sys.path.insert(0, "scripts")
from alarma_operativa import by_date, load, window
from alarma_ordo import reading

rows = by_date(load(Path(sys.argv[1])))
sys.exit(not any(not reading(rows[day], day)[0] for day in window(sys.argv[2])))
PY
then
  silently ordo_publico 115s env -u DIOCESIS_USERNAME -u DIOCESIS_PASSWORD python3 \
    scripts/alarma_ordo_publico.py "$dir/ordo-publico.json" --as-of "$date_of_run"
fi
silently aci 135s env -u DIOCESIS_USERNAME -u DIOCESIS_PASSWORD python3 \
  scripts/alarma_aci.py "$dir/aci.json" "${dates[@]}"

if [[ ${ALARMA_BROWSER_READY:-1} != 1 ]]; then
  record catalogo 0 navegador_no_disponible
  record asignaciones 0 navegador_no_disponible
elif [[ -z "${DIOCESIS_USERNAME:-}" || -z "${DIOCESIS_PASSWORD:-}" ]]; then
  record catalogo 0 secrets_no_disponibles
  record asignaciones 0 secrets_no_disponibles
else
  silently catalogo 330s node scripts/panel_index_playwright.mjs --no-debug --read-attempts 2 \
    --max-items 10000 --out "$dir/catalogue.json"
  silently asignaciones 290s env ALARMA_CATALOGUE_FILE="$dir/catalogue.json" \
    node scripts/alarma_asignaciones.mjs "$dir/assignments.json" "${dates[@]}"
  if [[ ${GITHUB_ACTIONS:-} == true ]]; then
    printf '## Lectura de asignaciones (diagnóstico saneado)\n\n'
    sed -nE '/^[0-9]{4}-[0-9]{2}-[0-9]{2} (presente|faltante|ambiguo|sin_verificar) [0-9]+ [a-z0-9_]+( [a-z0-9_,]+)?$/s/^/- /p' "$dir/asignaciones.log"
    printf '\n'
  fi
  python3 scripts/alarma_operativa.py --as-of "$date_of_run" --directory "$dir" --preliminary
  if [[ -s "$dir/catalogue.json" ]] && python3 -c 'import json,sys; sys.exit(not json.load(open(sys.argv[1]))["items"])' "$dir/preliminary.json"; then
    silently busqueda 170s node scripts/panel_targeted_search.mjs "$dir/preliminary.json" "$dir/targeted.json"
  fi
fi
python3 scripts/alarma_operativa.py --as-of "$date_of_run" --directory "$dir"
