import type { NextRequest } from "next/server";
import { consultaTodas } from "@/lib/db";

export const dynamic = "force-dynamic";

const CLAVES = [
  "senal",
  "silencio",
  "biblioteca",
  "letras",
  "albumes",
  "redes",
] as const;

const AGUANTE_MS = Number(process.env.CENTINELA_AGUANTE_MS ?? 20_000) || 20_000;
const LATIDO_MS = 1_000;

type Sellos = Record<string, number>;

function medir(): { version: number; cambios: Sellos } {
  const filas = consultaTodas<{ clave: string; version: number }>(
    "SELECT clave, version FROM centinela_versiones",
  );
  const sellos: Sellos = {};
  let version = 0;
  for (const fila of filas) {
    if ((CLAVES as readonly string[]).includes(fila.clave)) {
      sellos[fila.clave] = fila.version;
      version += fila.version;
    }
  }
  return { version, cambios: sellos };
}

export async function GET(req: NextRequest) {
  const parametros = new URL(req.url).searchParams;
  const esperarCambios = parametros.has("desde");
  const desde = Number(parametros.get("desde") ?? 0) || 0;
  const limite = Date.now() + AGUANTE_MS;
  let estado = medir();

  while (
    esperarCambios &&
    estado.version === desde &&
    Date.now() < limite &&
    !req.signal.aborted
  ) {
    await new Promise((r) => setTimeout(r, LATIDO_MS));
    estado = medir();
  }
  return Response.json(estado, { headers: { "Cache-Control": "no-store" } });
}
