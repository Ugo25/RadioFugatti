import { guardarFotoCuenta } from "@/lib/cuentas";
import { TOPES, primerArchivoChico } from "@/lib/subidas";
import { exigirPermiso, quienEntra } from "@/lib/gestor-auth";
import { registrarEvento } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function actorDe(req: Request): string {
  const quien = quienEntra(req);
  if (!quien) return "Desconocido";
  return `${quien.nombre} (${quien.rol})`;
}

export async function POST(req: Request) {
  const denegado = exigirPermiso(req, "cuentas");
  if (denegado) return denegado;
  const datos = await primerArchivoChico(req, TOPES.imagen);
  if (datos === "grande") {
    return Response.json(
      { error: "La foto pesa más de 8 MB: usa una más chica." },
      { status: 413, headers: NO_STORE },
    );
  }
  if (!datos) {
    return Response.json(
      { error: "Falta la foto (campo 'foto')" },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const ruta = guardarFotoCuenta(datos);
    registrarEvento(
      actorDe(req),
      "Foto de cuenta puesta",
      quienEntra(req)?.nombre ?? "",
    );
    return Response.json({ foto: ruta }, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "no se pudo guardar la foto",
      },
      { status: 400, headers: NO_STORE },
    );
  }
}
