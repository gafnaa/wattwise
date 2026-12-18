import type { DashboardOverviewResponse } from "./service";

/** State awal halaman sebelum fetch selesai: kosong, agar data contoh tidak sempat tampil. */
export function buildEmptyOverview(): DashboardOverviewResponse {
  return {
    dataSource: "database",
    workshop: {
      id: "",
      code: "",
      name: "",
      location: "",
      tariffIdrPerKwh: 0,
      workingDaysPerMonth: 0,
      esp32OnlineCount: 0,
      esp32TotalCount: 0,
    },
    metrics: {
      label: "",
      idleLossIdr: 0,
      idleLossDeltaPct: 0,
      topWasteMachine: "-",
      operationalEfficiencyPct: 0,
      efficiencyBadge: "Perlu Perbaikan",
      totalEnergyKwh: 0,
      totalEnergyCostIdr: 0,
      virtualSensorShareKwh: 0,
      isoDistribution: [
        { key: "working", label: "Working", kwh: 0, pct: 0, color: "#10b981" },
        { key: "idle", label: "Idle", kwh: 0, pct: 0, color: "#f59e0b" },
        { key: "startup", label: "Start-up", kwh: 0, pct: 0, color: "#f97316" },
      ],
      paretoScale: 1,
    },
    machines: [],
    virtualSensor: { code: "", name: "", currentPowerW: 0, mainMeterPowerW: 0, prioritySumPowerW: 0 },
    actionLogs: [],
  };
}
