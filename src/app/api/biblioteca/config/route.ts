import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import {
  cookieSesion,
  puedeEscribir,
  soloEscritura,
  quienEntra,
  exigirPermiso,
  tokenDeSesion,
} from "@/lib/gestor-auth";
import {
  cambiarPinRescate,
  codigoPinTemporal,
  cuentasDuenoActivas,
  desactivarPinRescate,
  fijarPinLectura,
  generarPinTemporal,
  hayCuentasActivas,
  horasEspectadorFijo,
  loginPinDisponible,
  pinDelEntorno,
  pinEstaDesactivado,
  pinLecturaEfectivo,
  pinLecturaFijadoPorEntorno,
  pinPersonalizado,
  pinTemporalVigente,
  quitarPinTemporal,
} from "@/lib/llave-servidor";
import { registrarEvento } from "@/lib/auditoria";
import { acercaBloqueado } from "@/lib/festival-datos";

function actorDe(req: Request): string {
  const quien = quienEntra(req);
  if (!quien) return "Desconocido";
  return `${quien.nombre} (${quien.rol})`;
}

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export const VERSION_PANEL = "2.1.12";

function prohibido() {
  return Response.json(
    { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
    { status: 401, headers: NO_STORE },
  );
}

function estadoPinTemporal(conCodigo: boolean) {
  const vigente = pinTemporalVigente();
  if (!vigente) return { activo: false };
  return {
    activo: true,
    expiraISO: vigente.expiraISO,
    creadoISO: vigente.creadoISO,
    creadoPor: vigente.creadoPor,
    ...(conCodigo ? { codigo: codigoPinTemporal() } : {}),
  };
}

export async function GET(req: Request) {
  const quien = quienEntra(req);
  if (!quien) return prohibido();

  if (quien.rol === "espectador") {
    return Response.json(
      { error: "El acceso temporal es de solo lectura." },
      { status: 403, headers: NO_STORE },
    );
  }
  return Response.json(
    {
      version: VERSION_PANEL,
      rol: quien.rol,
      pinTemporal: estadoPinTemporal(puedeEscribir(req)),

      pinPersonalizado: pinPersonalizado(),
      pinDelEntorno: pinDelEntorno(),
      loginPinDisponible: loginPinDisponible(),

      acercaBloqueado: acercaBloqueado(),

      ...(quien.rol === "dueno"
        ? {
            pinDesactivado: pinEstaDesactivado(),
            pinLecturaActiva:
              pinLecturaEfectivo() &&
              !pinEstaDesactivado() &&
              hayCuentasActivas(),
            pinLecturaFijadaPorEntorno: pinLecturaFijadoPorEntorno(),
            espectadorHoras: horasEspectadorFijo(),
            cuentasDuenoActivas: cuentasDuenoActivas(),
          }
        : {}),
    },
    { headers: NO_STORE },
  );
}

export async function PATCH(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();

  const denegado = soloEscritura(req);
  if (denegado) return denegado;
  const quien = quienEntra(req);
  if (!quien) return prohibido();

  const cuerpo = (await req.json().catch(() => null)) as {
    accion?: string;
    horas?: number;
    codigo?: string;
    nuevo?: string;
    activar?: boolean;
  } | null;

  const accionDueno = ["cambiarPinRescate", "desactivarPin", "pinLectura"];
  if (accionDueno.includes(String(cuerpo?.accion ?? ""))) {
    const bloqueo = exigirPermiso(req, "acceso");
    if (bloqueo) return bloqueo;
  }

  const actor = actorDe(req);

  try {
    if (cuerpo?.accion === "generarPinTemporal") {
      const yaHabia = pinTemporalVigente() !== null;
      const { codigo, expiraISO } = generarPinTemporal({
        horas: Number(cuerpo.horas ?? 24),
        codigo: cuerpo.codigo,
        creadoPor: quien.tipo === "cuenta" ? quien.nombre : "Panel",
      });
      registrarEvento(
        actor,
        yaHabia ? "PIN temporal regenerado" : "PIN temporal generado",
        `expira ${new Date(expiraISO).toLocaleString("es-MX")} (${Number(cuerpo.horas ?? 24)} h)`,
      );
      return Response.json(
        {
          ok: true,
          pinTemporal: estadoPinTemporal(true),
          aviso:
            `PIN temporal listo: ${codigo}. Expira ${new Date(expiraISO).toLocaleString("es-MX")}. ` +
            "Quien lo use solo podrá VER el panel; al expirar, su acceso se cierra solo.",
        },
        { headers: NO_STORE },
      );
    }

    if (cuerpo?.accion === "quitarPinTemporal") {
      const habia = quitarPinTemporal();
      if (habia) registrarEvento(actor, "PIN temporal quitado");
      return Response.json(
        {
          ok: true,
          pinTemporal: estadoPinTemporal(false),
          aviso: habia
            ? "PIN temporal quitado: los accesos de solo lectura se cerraron al instante."
            : "No había PIN temporal activo.",
        },
        { headers: NO_STORE },
      );
    }

    if (cuerpo?.accion === "cambiarPinRescate") {
      const reactivando = pinEstaDesactivado();
      try {
        cambiarPinRescate(String(cuerpo.nuevo ?? ""));
      } catch (error) {
        return Response.json(
          {
            error:
              error instanceof Error
                ? error.message
                : "No se pudo cambiar el PIN",
          },
          { status: 400, headers: NO_STORE },
        );
      }
      registrarEvento(
        actor,
        reactivando ? "PIN reactivado" : "PIN de rescate cambiado",
        reactivando
          ? "nuevo PIN personalizado; el acceso con PIN vuelve a funcionar"
          : undefined,
      );

      const token = quien.tipo === "pin" ? tokenDeSesion() : undefined;
      return Response.json(
        {
          ok: true,
          ...(token ? { token } : {}),
          aviso: reactivando
            ? "PIN reactivado: desde ahora el acceso con PIN usa este PIN nuevo. Los accesos abiertos con el anterior quedaron cerrados."
            : "PIN cambiado: desde ahora el rescate usa este PIN nuevo. Puedes seguir en el panel — y te recomendamos crear una cuenta con contraseña para administrar.",
          ...(reactivando ? { pinDesactivado: false } : {}),
        },
        {
          headers: {
            ...(token ? { "Set-Cookie": cookieSesion(req, token) } : {}),
            ...NO_STORE,
          },
        },
      );
    }

    if (cuerpo?.accion === "desactivarPin") {
      if (pinEstaDesactivado()) {
        return Response.json(
          {
            ok: true,
            pinDesactivado: true,
            aviso: "El PIN ya estaba desactivado.",
          },
          { headers: NO_STORE },
        );
      }
      if (cuentasDuenoActivas() < 1) {
        return Response.json(
          {
            error:
              "No puedes desactivar el PIN sin una cuenta de dueño activa: crearía la posibilidad de quedarte sin acceso. Crea tu cuenta de dueño primero (o reactiva la que tienes).",
          },
          { status: 400, headers: NO_STORE },
        );
      }
      desactivarPinRescate();
      registrarEvento(
        actor,
        "PIN desactivado",
        "el acceso con PIN quedó cerrado; quedan las cuentas con contraseña",
      );
      return Response.json(
        {
          ok: true,
          pinDesactivado: true,
          aviso:
            "PIN desactivado: ya no abre nada. Los accesos abiertos con PIN se cerraron. Para volver a tener PIN, fija uno nuevo aquí abajo.",
        },
        { headers: NO_STORE },
      );
    }

    if (cuerpo?.accion === "pinLectura") {
      const activar = cuerpo.activar === true;
      if (pinLecturaFijadoPorEntorno()) {
        return Response.json(
          {
            error:
              "El acceso de lectura lo controla quien administra el servidor: pídele que lo cambie.",
            codigo: "fijado_por_servidor",
          },
          { status: 400, headers: NO_STORE },
        );
      }
      if (activar) {
        if (!hayCuentasActivas()) {
          return Response.json(
            {
              error:
                "El acceso de lectura necesita cuentas activas: es para VER el panel cuando ya administran cuentas con contraseña.",
            },
            { status: 400, headers: NO_STORE },
          );
        }
        if (pinEstaDesactivado()) {
          return Response.json(
            {
              error:
                "El PIN está desactivado: fija un PIN nuevo antes de dar acceso de lectura con él.",
            },
            { status: 400, headers: NO_STORE },
          );
        }
      }
      fijarPinLectura(activar);
      registrarEvento(
        actor,
        activar
          ? "Acceso de lectura con el PIN activado"
          : "Acceso de lectura con el PIN desactivado",
        activar
          ? `accesos de invitado de ${horasEspectadorFijo()} h`
          : "los accesos de invitado abiertos se cerraron",
      );
      return Response.json(
        {
          ok: true,
          pinLecturaActiva: activar,
          aviso: activar
            ? `Acceso de lectura activado: el PIN abre el panel como invitado de solo lectura, con acceso de ${horasEspectadorFijo()} h.`
            : "Acceso de lectura apagado: el PIN ya no abre el panel y los accesos de invitado se cerraron.",
        },
        { headers: NO_STORE },
      );
    }

    return Response.json(
      { error: "Acción no reconocida" },
      { status: 400, headers: NO_STORE },
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo guardar el PIN temporal",
      },
      { status: 400, headers: NO_STORE },
    );
  }
}
