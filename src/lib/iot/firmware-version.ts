/** true jika `latest` lebih baru dari `current` (format "1.2.0"; bagian non-angka dianggap 0). */
export function isNewerFirmwareVersion(latest: string, current: string): boolean {
  const a = latest.split(".").map((p) => Number.parseInt(p, 10) || 0);
  const b = current.split(".").map((p) => Number.parseInt(p, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}
