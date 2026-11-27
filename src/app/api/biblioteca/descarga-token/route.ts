import { exigirPermiso } from "@/lib/gestor-auth";
import {
  crearTokenDescarga,
  type PermisoDescarga,
} from "@/lib/tokens-descarga";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(req: Request) {
  const permiso = (new URL(req.url).searchParams.get("permiso") ??
    "copias") as PermisoDescarga;
  if (permiso !== "copias" && permiso !== "musica") {
    return Response.json(
      { error: "Permiso de descarga desconocido." },
      { status: 400, headers: NO_STORE },
    );
  }
  const denegado = exigirPermiso(req, permiso);
  if (denegado) return denegado;
  return Response.json(
    { token: crearTokenDescarga(permiso) },
    { headers: NO_STORE },
  );
}
