#!/usr/bin/env bash
set -u

source_name=$1
limit=$2
shift 2
log=$(mktemp)
trap 'rm -f "$log"' EXIT

finish() {
  if [[ -n ${GITHUB_OUTPUT:-} ]]; then
    printf 'intentos=%s\nultimo_motivo=%s\n' "$attempt" "$reason" >> "$GITHUB_OUTPUT"
  fi
  exit "$code"
}

for attempt in 1 2 3; do
  timeout --kill-after=5s "$limit" "$@" >"$log" 2>&1
  code=$?
  signal=
  if (( code == 0 )); then
    reason=ok
  elif (( code == 124 || code == 137 )); then
    reason=tiempo_agotado
  elif grep -q 'Faltan variables de entorno: DIOCESIS_' "$log"; then
    reason=secrets_no_disponibles
  elif grep -q 'Panel: login' "$log"; then
    signal=$(sed -nE 's/^Panel: login \(([a-z0-9_,]+)\)\.$/\1/p' "$log" | head -n 1)
    reason="inicio_sesion_no_confirmado${signal:+:$signal}"
  elif grep -Eqi 'HTTP[^0-9]*[45][0-9]{2}' "$log"; then
    status=$(grep -Eoi 'HTTP[^0-9]*[45][0-9]{2}' "$log" | head -n 1 | tr -cd '0-9')
    reason="http_$status"
  else
    reason=error_de_lectura
  fi
  printf '%s: intento %s/3, %s\n' "$source_name" "$attempt" "$reason"
  if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
    printf -- '- %s, intento %s/3: `%s`\n' "$source_name" "$attempt" "$reason" >> "$GITHUB_STEP_SUMMARY"
  fi
  if (( code == 0 )) || [[ "$reason" =~ ^(secrets_no_disponibles|http_401|http_403)$ ]] || [[ "$signal" =~ (^|,)(http_401|http_403)(,|$) ]]; then
    finish
  fi
  if (( attempt < 3 )); then sleep "$((attempt * 5))"; fi
done
finish
