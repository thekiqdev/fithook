#!/bin/sh
set -eu

case "${FITHOOK_PUBLIC_HOST:-}" in
  ''|*[!a-z0-9.-]*|.*|*.) echo 'FITHOOK_PUBLIC_HOST deve ser um domínio sem protocolo ou barra final.' >&2; exit 1 ;;
esac
case "${FITHOOK_BACKEND:-}" in
  ''|*[!a-zA-Z0-9_.:-]*|:*|*:*:*) echo 'FITHOOK_BACKEND deve ser host-interno:porta, sem http://.' >&2; exit 1 ;;
esac
port="${FITHOOK_BACKEND#*:}"
if [ "$port" = "$FITHOOK_BACKEND" ] || ! printf '%s\n' "$port" | grep -Eq '^[1-9][0-9]{0,4}$' || [ "$port" -gt 65535 ]; then
  echo 'FITHOOK_BACKEND exige uma porta válida. Exemplo: agenciadev_fithook:4173' >&2
  exit 1
fi
