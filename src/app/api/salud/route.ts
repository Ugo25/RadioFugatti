import fs from "node:fs";
import path from "node:path";
import { senalSilenciada } from "@/lib/estado-radio";
import { estadoBase } from "@/lib/db";

export const dynamic = "force-dynamic";

const MARCA = path.join(process.cwd(), "media", ".salud.tmp");

function mediaEscribible(): boolean {
  try {
    fs.writeFileSync(MARCA, String(Date.now()), "utf8");
    fs.rmSync(MARCA, { force: true });
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  const escribible = mediaEscribible();

  const baseDatos = estadoBase();

  const pendiente = (globalThis as { migracionPendiente?: string })
    .migracionPendiente;
  const cuerpo = {
    ok: escribible && baseDatos,
    senalActiva: !senalSilenciada(),
    horaISO: new Date().toISOString(),
    ...(pendiente ? { migracionPendiente: pendiente } : {}),
  };
  return Response.json(cuerpo, {
    status: escribible && baseDatos ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
