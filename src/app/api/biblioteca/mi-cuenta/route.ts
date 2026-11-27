import { quienEntra } from "@/lib/gestor-auth";
import { cambiarDatosPropios, guardarFotoCuenta } from "@/lib/cuentas";
import { TOPES, primerArchivoChico } from "@/lib/subidas";
import { registrarEvento } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function actorDe(quien: { nombre: string; rol: string }): string {
  return `${quien.nombre} (${quien.rol})`;
}

export async function GET(req: Request) {
  const quien = quienEntra(req);
  if (!quien || quien.tipo !== "cuenta") {
    return Response.json(
      { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
      { status: 401, headers: NO_STORE },
    );
  }
  return Response.json(
    {
      cuenta: {
        id: quien.cuenta.id,
        nombre: quien.cuenta.nombre,
        correo: quien.cuenta.correo,
        usuario: quien.cuenta.usuario,
        foto: quien.cuenta.foto,
        rol: quien.cuenta.rol,
        permisos: quien.cuenta.permisos ?? null,
      },
    },
    { headers: NO_STORE },
  );
}

export async function PATCH(req: Request) {
  const quien = quienEntra(req);
  if (!quien || quien.tipo !== "cuenta") {
    return Response.json(
      { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
      { status: 401, headers: NO_STORE },
    );
  }
  const cuerpo = (await req.json().catch(() => null)) as {
    contrasenaActual?: string;
    nuevaContrasena?: string;
    correo?: string;
    usuario?: string;
    nombre?: string;
    foto?: string | null;
  } | null;
  if (!cuerpo) {
    return Response.json(
      { error: "No llegaron datos para guardar." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const { cuenta, tocados } = cambiarDatosPropios(quien.cuenta.id, {
      contrasenaActual: cuerpo.contrasenaActual,
      nuevaContrasena: cuerpo.nuevaContrasena,
      correo: cuerpo.correo,
      usuario: cuerpo.usuario,
      nombre: cuerpo.nombre,
      foto: cuerpo.foto,
    });
    registrarEvento(
      actorDe(quien),
      "Cambios en su propia cuenta",
      tocados.join(", ") || "sin cambios",
    );
    return Response.json({ cuenta }, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "No se pudo guardar." },
      { status: 400, headers: NO_STORE },
    );
  }
}

export async function POST(req: Request) {
  const quien = quienEntra(req);
  if (!quien || quien.tipo !== "cuenta") {
    return Response.json(
      { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
      { status: 401, headers: NO_STORE },
    );
  }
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
    const { cuenta } = cambiarDatosPropios(quien.cuenta.id, { foto: ruta });
    registrarEvento(actorDe(quien), "Cambios en su propia cuenta", "foto");
    return Response.json({ foto: ruta, cuenta }, { headers: NO_STORE });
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
