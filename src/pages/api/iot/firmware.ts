import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { NextApiRequest, NextApiResponse } from "next";
import { hashDeviceApiKey, timingSafeEqualHex } from "@/lib/auth";
import { db } from "@/lib/db";
import { isNewerFirmwareVersion } from "@/lib/iot/firmware-version";

const RELEASE_DIR = path.join(process.cwd(), "firmware", "releases");

/**
 * HTTP OTA untuk node ESP32 (`HTTPUpdate`): 304 jika tidak ada versi baru, atau kirim
 * `firmware/releases/latest.bin` jika `latest.json` lebih baru dari header `x-ESP32-version`.
 * Sengaja Pages API Route: Route Handler App Router membuang header Content-Length,
 * padahal `HTTPUpdate` ESP32 menolak respons tanpa Content-Length.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method tidak didukung." });
  }

  const deviceUid = req.headers["x-device-uid"];
  const rawApiKey = req.headers["x-api-key"];
  if (typeof deviceUid !== "string" || typeof rawApiKey !== "string") {
    return res.status(401).json({
      error: "Header X-Device-UID dan X-API-Key wajib disertakan oleh node ESP32.",
    });
  }

  const device = await db.device.findUnique({ where: { deviceUid } });
  if (!device || !timingSafeEqualHex(hashDeviceApiKey(rawApiKey), device.apiKeyHash)) {
    return res.status(401).json({ error: "Perangkat tidak dikenal." });
  }

  const manifest = await readFile(path.join(RELEASE_DIR, "latest.json"), "utf8")
    .then((text) => JSON.parse(text) as { version?: string })
    .catch(() => null);
  const currentVersion = req.headers["x-esp32-version"];

  if (
    !manifest?.version ||
    !isNewerFirmwareVersion(manifest.version, typeof currentVersion === "string" ? currentVersion : "")
  ) {
    return res.status(304).end();
  }

  const binary = await readFile(path.join(RELEASE_DIR, "latest.bin"));
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("x-MD5", createHash("md5").update(binary).digest("hex"));
  return res.send(binary); // res.send(Buffer) mengisi Content-Length
}
