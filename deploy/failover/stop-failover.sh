#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RESTORE_RAILWAY=false
RAILWAY_URL_ARG=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --restore-railway)
      RESTORE_RAILWAY=true
      if [[ $# -gt 1 && "$2" != --* ]]; then
        RAILWAY_URL_ARG="$2"
        shift
      fi
      ;;
    -h|--help)
      echo "Penggunaan: $0 [--restore-railway [URL_RAILWAY]]"
      echo "  Mematikan hanya wattwise-web & wattwise-tunnel di PM2 (tidak menyentuh proses lain)."
      echo "  --restore-railway  Kembalikan Telegram Webhook ke Railway setelah failover dimatikan"
      exit 0
      ;;
    *)
      echo "Argumen tidak dikenal: $1" >&2
      exit 1
      ;;
  esac
  shift
done

if [[ -f "${ROOT_DIR}/.env.failover" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env.failover"
  set +a
fi

echo "[WattWise Failover] Mematikan wattwise-web & wattwise-tunnel di PM2..."
pm2 delete wattwise-web wattwise-tunnel >/dev/null 2>&1 || true
echo "[WattWise Failover] Selesai. Nginx, WAF, dan proses PM2 lain tidak tersentuh."

if [[ "$RESTORE_RAILWAY" == true ]]; then
  TARGET_URL="${RAILWAY_URL_ARG:-${RAILWAY_PUBLIC_URL:-https://wattwise-production-fc0ed64a.up.railway.app}}"
  TARGET_URL="${TARGET_URL%/}"

  if [[ -f "${ROOT_DIR}/.env" ]]; then
    set -a
    # shellcheck disable=SC1091
    source "${ROOT_DIR}/.env"
    set +a
  fi

  if [[ -z "${TELEGRAM_BOT_TOKEN:-}" || -z "${TELEGRAM_WEBHOOK_SECRET:-}" ]]; then
    echo "Peringatan: TELEGRAM_BOT_TOKEN atau TELEGRAM_WEBHOOK_SECRET tidak ditemukan di .env." >&2
    exit 1
  fi

  echo "[WattWise Failover] Mengembalikan Telegram Webhook ke ${TARGET_URL}/api/telegram/webhook ..."
  curl -fsS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
    -H "Content-Type: application/json" \
    -d "{\"url\":\"${TARGET_URL}/api/telegram/webhook\",\"secret_token\":\"${TELEGRAM_WEBHOOK_SECRET}\"}"
  echo ""
fi
