import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";
import { db } from "@/lib/db";

const updateMachineSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  ratedPowerW: z.number().min(1).max(100_000).optional(),
  annualOperatingHours: z.number().min(10).max(8760).optional(),
  portfolioQuadrant: z
    .enum(["CRITICAL", "LEVERAGE_POWER", "LEVERAGE_TIME", "NONCRITICAL"])
    .optional(),
  hasPhysicalSensor: z.boolean().optional(),
  idleAlertThresholdMin: z.number().int().min(1).max(240).optional(),
  baselineIdleW: z.number().min(0).max(100_000).optional(),
  baselineWorkingW: z.number().min(0).max(100_000).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, response: authError } = await requireApiAuth({
    roles: ["OWNER", "ADMIN"],
  });
  if (authError) return authError;

  const { id } = await context.params;
  const rawBody = await request.json().catch(() => null);
  const parsed = updateMachineSchema.safeParse(rawBody);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data pembaruan mesin tidak valid.",
      },
      { status: 400 }
    );
  }

  try {
    const workshop = session?.workshopId
      ? await db.workshop.findUnique({ where: { id: session.workshopId } })
      : await db.workshop.findFirst({ orderBy: { createdAt: "asc" } });

    if (!workshop) {
      return NextResponse.json({
        ok: true,
        persisted: false,
        machine: { id, ...parsed.data },
      });
    }

    const existing = await db.machine.findFirst({
      where: { id, workshopId: workshop.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Mesin tidak ditemukan pada workshop ini." },
        { status: 404 }
      );
    }

    const updated = await db.machine.update({
      where: { id: existing.id },
      data: parsed.data,
    });
    return NextResponse.json({
      ok: true,
      persisted: true,
      machine: updated,
    });
  } catch {
    return NextResponse.json({
      ok: true,
      persisted: false,
      machine: { id, ...parsed.data },
    });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, response: authError } = await requireApiAuth({
    roles: ["OWNER", "ADMIN"],
  });
  if (authError) return authError;
  // Hapus menghilangkan riwayat telemetri, jadi selalu wajib login walau WATTWISE_ENFORCE_AUTH mati
  if (!session) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan. Silakan login terlebih dahulu." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const machine = await db.machine.findFirst({
    where: { id, workshopId: session.workshopId },
    select: { id: true, machineType: true },
  });
  if (!machine) {
    return NextResponse.json(
      { error: "Mesin tidak ditemukan pada workshop ini." },
      { status: 404 }
    );
  }
  if (machine.machineType === "VIRTUAL_AGGREGATE") {
    return NextResponse.json(
      { error: "Mesin Virtual CT dipakai untuk estimasi beban dan tidak bisa dihapus." },
      { status: 400 }
    );
  }

  // Telemetri & sesi ikut terhapus (cascade); perangkat ESP32 dilepas (SetNull) dan bisa dipasangkan ulang
  await db.machine.delete({ where: { id: machine.id } });
  return NextResponse.json({ ok: true });
}
