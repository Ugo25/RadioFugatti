import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import {
  crearCuenta,
  editarCuenta,
  eliminarCuenta,
  leerCuentas,
  type RolGuardable,
} from "@/lib/cuentas";
import { exigirPermiso, quienEntra } from "@/lib/gestor-auth";
import { cuentasDuenoActivas, pinEstaDesactivado } from "@/lib/llave-servidor";
import { registrarEvento } from "@/lib/auditoria";
import { permisoValido } from "@/lib/permisos";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function actorDe(req: Request): string {
  const quien = quienEntra(req);
  if (!quien) return "Desconocido";
  return `${quien.nombre} (${quien.rol})`;
}

function sesionDueno(req: Request): boolean {
  const quien = quienEntra(req);
  return !!quien && quien.rol === "dueno";
}

function soloGestionCuentas(req: Request) {
  const denegado = exigirPermiso(req, "cuentas");
  return denegado;
}

function soloDuenoParaDuenos(req: Request): Response | null {
  if (sesionDueno(req)) return null;
  return Response.json(
    { error: "Las cuentas de dueño las gestiona el dueño de la radio" },
    { status: 403, headers: NO_STORE },
  );
}

export async function GET(req: Request) {
  const bloqueo = soloGestionCuentas(req);
  if (bloqueo) return bloqueo;
  return Response.json({ cuentas: leerCuentas() }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const bloqueo = soloGestionCuentas(req);
  if (bloqueo) return bloqueo;
  const cuerpo = (await req.json().catch(() => null)) as {
    nombre?: string;
    correo?: string;
    usuario?: string;
    contrasena?: string;
    rol?: RolGuardable;
    permisos?: string[];
    foto?: string;
  } | null;
  const rol = (cuerpo?.rol ?? "colaborador") as RolGuardable;

  if (rol === "dueno") {
    const denegado = soloDuenoParaDuenos(req);
    if (denegado) return denegado;
  }

  const sesionEraPin = quienEntra(req)?.tipo === "pin";
  try {
    const cuenta = crearCuenta({
      nombre: String(cuerpo?.nombre ?? ""),
      correo: cuerpo?.correo,
      usuario: cuerpo?.usuario,
      contrasena: String(cuerpo?.contrasena ?? ""),
      rol,
      permisos: Array.isArray(cuerpo?.permisos)
        ? cuerpo.permisos.filter(permisoValido)
        : undefined,
      foto: cuerpo?.foto,
    });
    registrarEvento(
      actorDe(req),
      "Cuenta creada",
      `${cuenta.nombre} (${cuenta.rol})`,
    );

    const sugerirDesactivarPin =
      cuenta.rol === "dueno" &&
      cuenta.activo &&
      cuentasDuenoActivas() === 1 &&
      !pinEstaDesactivado();

    return Response.json(
      {
        cuenta,
        ...(sugerirDesactivarPin ? { sugerirDesactivarPin: true } : {}),
        ...(sesionEraPin ? { cerrarSesionRescate: true } : {}),
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "no se pudo crear la cuenta",
      },
      { status: 400, headers: NO_STORE },
    );
  }
}

export async function PATCH(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const bloqueo = soloGestionCuentas(req);
  if (bloqueo) return bloqueo;
  const cuerpo = (await req.json().catch(() => null)) as {
    id?: string;
    nombre?: string;
    correo?: string;
    usuario?: string;
    contrasena?: string;
    rol?: RolGuardable;
    permisos?: string[] | null;
    foto?: string;
    activo?: boolean;
  } | null;
  if (!cuerpo?.id) {
    return Response.json(
      { error: "Falta el id de la cuenta" },
      { status: 400, headers: NO_STORE },
    );
  }

  const previa = leerCuentas().find((c) => c.id === cuerpo.id);
  if (
    (cuerpo.rol === "dueno" || previa?.rol === "dueno") &&
    cuerpo.rol !== undefined
  ) {
    const denegado = soloDuenoParaDuenos(req);
    if (denegado) return denegado;
  }
  try {
    const cuenta = editarCuenta(cuerpo.id, {
      nombre: cuerpo.nombre,
      correo: cuerpo.correo,
      usuario: cuerpo.usuario,
      contrasena: cuerpo.contrasena,
      rol: cuerpo.rol,
      permisos: cuerpo.permisos,
      foto: cuerpo.foto,
      activo: cuerpo.activo,
    });
    if (!cuenta) {
      return Response.json(
        { error: "Esa cuenta no existe" },
        { status: 404, headers: NO_STORE },
      );
    }

    const tocados = [
      cuerpo.nombre !== undefined && "nombre",
      cuerpo.contrasena !== undefined && "contraseña",
      cuerpo.rol !== undefined && "rol",
      cuerpo.permisos !== undefined && "permisos",
      cuerpo.activo !== undefined &&
        (cuenta.activo ? "reactivada" : "desactivada"),
      cuerpo.foto !== undefined && "foto",
      cuerpo.correo !== undefined && "correo",
      cuerpo.usuario !== undefined && "usuario",
    ].filter(Boolean) as string[];
    registrarEvento(
      actorDe(req),
      "Cuenta editada",
      `${cuenta.nombre}: ${tocados.join(", ") || "sin cambios"}`,
    );
    return Response.json({ cuenta }, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "no se pudo editar la cuenta",
      },
      { status: 400, headers: NO_STORE },
    );
  }
}

export async function DELETE(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const bloqueo = soloGestionCuentas(req);
  if (bloqueo) return bloqueo;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) {
    return Response.json(
      { error: "Falta el id de la cuenta" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (leerCuentas().some((c) => c.id === id && c.rol === "dueno")) {
    const denegado = soloDuenoParaDuenos(req);
    if (denegado) return denegado;
  }

  const nombreEliminada = leerCuentas().find((c) => c.id === id)?.nombre ?? id;
  try {
    if (!eliminarCuenta(id)) {
      return Response.json(
        { error: "Esa cuenta no existe" },
        { status: 404, headers: NO_STORE },
      );
    }
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "no se pudo borrar la cuenta",
      },
      { status: 400, headers: NO_STORE },
    );
  }
  registrarEvento(actorDe(req), "Cuenta eliminada", nombreEliminada);
  return Response.json({ borrada: true }, { headers: NO_STORE });
}
