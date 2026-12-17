# Firmware Node Sensor WattWise (ESP32 + PZEM-004T v3.0)

Firmware referensi produksi (`v1.2.0`) untuk node sensor mesin prioritas maupun meter induk WattWise.

## Fitur Utama
- **HTTPS TLS (`WiFiClientSecure`)**: Terintegrasi dengan Root CA **ISRG Root X1** (kompatibel langsung dengan domain HTTPS Railway / Let's Encrypt) serta auto-detect HTTP untuk pengujian LAN lokal.
- **Sampling 2 detik + Batch Flush 10 detik**: Membaca PZEM-004T setiap 2 detik (resolusi optimal untuk deteksi `START_UP` Random Forest) dan mengirim batch 5 sampel tiap 10 detik (5× lebih hemat request HTTP, tetap di dalam ambang heartbeat online 30 detik).
- **Sinkronisasi NTP & Backfill Offline**: Menunggu NTP saat boot dan mengisi ulang timestamp sampel offline secara akurat ketika Wi-Fi kembali tersambung.
- **Offline Ring-Buffer (50 sampel) + Chunked Flush (25/request)**: Tetap merekam daya saat Wi-Fi terputus (reconnect non-blocking tiap 15 detik), aman terhadap retry karena backend mendukung deduplikasi `(device_id, recorded_at)`.

## Wiring (UART2 ESP32)
| PZEM-004T v3.0 | ESP32 DevKit |
| :--- | :--- |
| `5V` | `5V` (dari LM2596 Buck Converter / PSU 5V) |
| `GND` | `GND` |
| `TX` | `GPIO 16` (`RX2`) |
| `RX` | `GPIO 17` (`TX2`) |

## Flash Pertama (sekali saja, lewat USB)
1. Board package **esp32 by Espressif v3.0+**. Install library **PZEM004Tv30** (`mandulaj`), **ArduinoJson** (`v7+`), dan **WiFiManager** (`tzapu`, `v2.0+`).
2. **Tools → Partition Scheme → `Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)`**. Wajib: dengan partisi default firmware ini memakai 99% flash, dan OTA butuh slot ini.
3. Ganti `OTA_PASSWORD` dan `PORTAL_AP_PASS` di `esp32_pzem_wattwise.ino`, lalu upload via USB.

## Setup Node dari HP (tanpa edit kode)
1. Daftarkan node di dashboard `/devices` untuk mendapatkan `Device UID` dan `API key`.
2. Saat belum ada Wi-Fi tersimpan (atau Wi-Fi tersimpan tidak bisa dijangkau), ESP32 membuka hotspot **`WattWise-<UID>`** (password `PORTAL_AP_PASS`). Sambungkan HP, buka `192.168.4.1` → *Configure WiFi*.
3. Pilih Wi-Fi bengkel, isi **Server endpoint** (`https://<domain>/api/iot/telemetry`), **Device UID**, dan **API key** → *Save*. Tersimpan di NVS, tidak hilang saat OTA.
4. Untuk mengubah konfigurasi lagi: **tahan tombol BOOT** saat menekan EN/reset → portal terbuka. Portal tutup sendiri setelah 3 menit dan node lanjut merekam offline.

## Update Firmware Tanpa Kabel
- **ArduinoOTA (laptop & ESP32 satu jaringan):** di Arduino IDE pilih port jaringan **`<Device UID> at <IP>`** → Upload → masukkan `OTA_PASSWORD`.
- **HTTP OTA dari server (semua node sekaligus, beda jaringan pun bisa):**
  1. Naikkan `FIRMWARE_VER` (mis. `1.2.0` → `1.2.1`).
  2. Arduino IDE → **Sketch → Export Compiled Binary** (partisi Minimal SPIFFS yang sama).
  3. Salin `build/.../esp32_pzem_wattwise.ino.bin` menjadi `firmware/releases/latest.bin`, dan tulis `firmware/releases/latest.json` berisi `{"version": "1.2.1"}`.
  4. Commit & push ke `main` → Railway deploy. Setiap node mengecek `GET /api/iot/firmware` saat boot & tiap 6 jam, mengunduh hanya jika versi server **lebih baru**, memverifikasi MD5, lalu reboot. Versi aktif tiap node terlihat di `/devices`.

## Mode Payload
- `MINIMAL_3COL_MODE = false` *(default)* → mengirim seluruh metrik PZEM-004T (`voltage_v`, `current_a`, `power_w`, `energy_kwh`, `frequency_hz`, `power_factor`).
- `MINIMAL_3COL_MODE = true` → hanya mengirim 3 kolom ringkas (`index`, `timestamp`, `daya`).

## Uji Endpoint Tanpa Hardware (Simulator CLI)
```bash
npm run iot:simulate -- --mode=telemetry --device=ESP32-CNC-1325 --key=ww_dev_cnc_1325_demo
```
Atau simulasi tick seluruh bengkel:
```bash
WATTWISE_API_URL=http://127.0.0.1:3000 npm run iot:simulate -- --mode=demo-tick --scenario=high_idle
```
