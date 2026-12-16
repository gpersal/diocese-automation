#!/usr/bin/env bash
# Exit successfully only when the preceding panel stage exhausted access attempts.
case "${1:-}" in
  inicio_sesion_no_confirmado|inicio_sesion_no_confirmado:*|secrets_no_disponibles|http_401|http_403) exit 0 ;;
  *) exit 1 ;;
esac
