# WattWise Failover Runbook (PM2 + Cloudflare Tunnel)

Konfigurasi **standby** untuk menjalankan WattWise di server lokal secara terisolasi apabila Railway sedang down/limit.

## Prinsip Keamanan untuk Server Nginx + WAF
- **Zero-touch ke Nginx, WAF, dan port 80/443:** `wattwise-web` hanya di-bind ke `127.0.0.1:3000` (localhost only).
- **Outbound-only:** `cloudflared` membuka koneksi keluar ke edge Cloudflare tanpa membuka port inbound dan tanpa mengekspos IP asli server.
- **Batas memori ketat:** `wattwise-web` dibatasi `max_memory_restart: 512M` (`--max-old-space-size=384`) dan `wattwise-tunnel` dibatasi `256M`.
- **Terisolasi dari proses PM2 lain:** skrip hanya menyalakan/mematikan `wattwise-web` dan `wattwise-tunnel` (tidak pernah menyentuh `wa-bot` atau proses lain).

---

## 1. Nyalakan Darurat (1 Perintah — Tanpa Akun Cloudflare)

Langsung menghasilkan URL HTTPS publik (`https://*.trycloudflare.com`):

```bash
bash /var/gafna/wattwise/deploy/failover/start-failover.sh
```

Jika ingin sekaligus memindahkan **Telegram Webhook** ke URL failover:

```bash
bash /var/gafna/wattwise/deploy/failover/start-failover.sh --sync-telegram
```

Jika ada perubahan kode terbaru dan perlu build ulang sebelum nyala:

```bash
bash /var/gafna/wattwise/deploy/failover/start-failover.sh --rebuild --sync-telegram
```

---

## 2. Mode URL Permanen (Opsional — Cloudflare Named Tunnel)

Jika suatu saat sudah punya domain di Cloudflare Zero Trust:
1. Salin template:
   ```bash
   cp /var/gafna/wattwise/.env.failover.example /var/gafna/wattwise/.env.failover
   ```
2. Isi `CLOUDFLARE_TUNNEL_TOKEN` dan `FAILOVER_PUBLIC_URL` (contoh: `https://wattwise.my.id`) di `.env.failover`.
3. Jalankan perintah yang sama:
   ```bash
   bash /var/gafna/wattwise/deploy/failover/start-failover.sh --sync-telegram
   ```

---

## 3. Matikan Failover (Saat Railway Sudah Normal)

Mematikan `wattwise-web` & `wattwise-tunnel` tanpa menyentuh proses PM2 lain:

```bash
bash /var/gafna/wattwise/deploy/failover/stop-failover.sh
```

Jika sebelumnya memindahkan Telegram Webhook, kembalikan ke Railway dalam 1 perintah:

```bash
bash /var/gafna/wattwise/deploy/failover/stop-failover.sh --restore-railway
```

---

## 4. Opsional: Laporan Harian 07.00 WIB via Crontab (Saat Failover Aktif Lama)

Tidak diaktifkan secara default. Jika failover dipakai berhari-hari, tambahkan baris ini di `crontab -e`:

```cron
0 7 * * * cd /var/gafna/wattwise && WATTWISE_API_URL=http://127.0.0.1:3000 npm run cron:daily >> /var/gafna/wattwise/logs/pm2/cron-daily.log 2>&1
```
