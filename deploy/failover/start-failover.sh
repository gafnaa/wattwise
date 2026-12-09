#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ECOSYSTEM_FILE="${ROOT_DIR}/deploy/failover/ecosystem.config.cjs"
LOG_DIR="${ROOT_DIR}/logs/pm2"

REBUILD=false
SYNC_TELEGRAM=false

for arg in "$@"; do
  case "$arg" in
    --rebuild)
      REBUILD=true
      ;;
    --sync-telegram)
      SYNC_TELEGRAM=true
      ;;
    -h|--help)
      echo "Penggunaan: $0 [--rebuild] [--sync-telegram]"
      echo "  --rebuild        Bangun ulang produksi (npm run build:webpack) sebelum start"
      echo "  --sync-telegram  Pindahkan Telegram Webhook otomatis ke URL failover"
      exit 0
      ;;
    *)
      echo "Argumen tidak dikenal: $arg" >&2
      exit 1
      ;;
  esac
done

cd "$ROOT_DIR"

if [[ -f "${ROOT_DIR}/.env.failover" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env.failover"
  set +a
fi

WATTWISE_PORT="${WATTWISE_PORT:-3000}"

if ! command -v pm2 >/dev/null 2>&1; then
  echo "Error: pm2 tidak ditemukan di PATH." >&2
  exit 1
fi

if [[ ! -x /usr/local/bin/cloudflared ]]; then
  echo "Error: /usr/local/bin/cloudflared tidak ditemukan." >&2
  exit 1
fi

if [[ "$REBUILD" == true || ! -f "${ROOT_DIR}/.next/BUILD_ID" ]]; then
  echo "[WattWise Failover] Membangun production build..."
  npm run build:webpack
fi

mkdir -p "$LOG_DIR"

# Bersihkan log tunnel lama agar URL quick tunnel yang terbaca selalu terbaru
: > "${LOG_DIR}/wattwise-tunnel-error.log"
: > "${LOG_DIR}/wattwise-tunnel-out.log"

echo "[WattWise Failover] Menyalakan wattwise-web (127.0.0.1:${WATTWISE_PORT}) & wattwise-tunnel via PM2..."
echo "[WattWise Failover] (Tidak menyentuh Nginx, WAF, atau proses PM2 lain)"

# Hapus hanya proses wattwise lama jika ada, lalu start ulang bersih
pm2 delete wattwise-web wattwise-tunnel >/dev/null 2>&1 || true
pm2 start "$ECOSYSTEM_FILE"

# Tunggu healthcheck lokal siap
echo -n "[WattWise Failover] Menunggu aplikasi lokal siap"
HEALTH_OK=false
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${WATTWISE_PORT}/api/health" >/dev/null 2>&1; then
    HEALTH_OK=true
    break
  fi
  echo -n "."
  sleep 1
done
echo ""

if [[ "$HEALTH_OK" != true ]]; then
  echo "Error: wattwise-web gagal merespons /api/health. Cek: pm2 logs wattwise-web --lines 40" >&2
  exit 1
fi

PUBLIC_URL=""
if [[ -n "${CLOUDFLARE_TUNNEL_TOKEN:-}" ]]; then
  echo "[WattWise Failover] Mode: Cloudflare Named Tunnel (permanen)."
  PUBLIC_URL="${FAILOVER_PUBLIC_URL:-}"
else
  echo -n "[WattWise Failover] Mode: Cloudflare Quick Tunnel. Menunggu URL publik"
  for _ in $(seq 1 20); do
    PUBLIC_URL="$(grep -hEo 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' "${LOG_DIR}/wattwise-tunnel-error.log" "${LOG_DIR}/wattwise-tunnel-out.log" 2>/dev/null | tail -n 1 || true)"
    if [[ -n "$PUBLIC_URL" ]]; then
      break
    fi
    echo -n "."
    sleep 1
  done
  echo ""
fi

echo ""
echo "============================================================"
echo " WattWise Failover AKTIF"
echo " Lokal  : http://127.0.0.1:${WATTWISE_PORT}"
if [[ -n "$PUBLIC_URL" ]]; then
  echo " Publik : ${PUBLIC_URL}"
else
  echo " Publik : (cek dengan: pm2 logs wattwise-tunnel --lines 20)"
fi
echo "============================================================"

if [[ "$SYNC_TELEGRAM" == true ]]; then
  if [[ -z "$PUBLIC_URL" ]]; then
    echo "Peringatan: URL publik belum terdeteksi; lewati sinkronisasi Telegram Webhook." >&2
    echo "Isi FAILOVER_PUBLIC_URL di .env.failover jika memakai Named Tunnel." >&2
    exit 0
  fi

  if [[ -f "${ROOT_DIR}/.env" ]]; then
    set -a
    # shellcheck disable=SC1091
    source "${ROOT_DIR}/.env"
    set +a
  fi

  if [[ -z "${TELEGRAM_BOT_TOKEN:-}" || -z "${TELEGRAM_WEBHOOK_SECRET:-}" ]]; then
    echo "Peringatan: TELEGRAM_BOT_TOKEN atau TELEGRAM_WEBHOOK_SECRET tidak ditemukan di .env." >&2
    exit 0
  fi

  echo "[WattWise Failover] Memindahkan Telegram Webhook ke ${PUBLIC_URL}/api/telegram/webhook ..."
  curl -fsS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
    -H "Content-Type: application/json" \
    -d "{\"url\":\"${PUBLIC_URL}/api/telegram/webhook\",\"secret_token\":\"${TELEGRAM_WEBHOOK_SECRET}\"}"
  echo ""
fi
