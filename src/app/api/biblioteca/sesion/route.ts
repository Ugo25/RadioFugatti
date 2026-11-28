import {
  cookieBorrada,
  cookieSesion,
  quienEntra,
  sesionValidaConToken,
  tokenDeSesion,
} from "@/lib/gestor-auth";
import { entrarConCuenta } from "@/lib/cuentas";
import {
  accesoDuenoDeRescate,
  firmarTokenEspectador,
  firmarTokenEspectadorFijo,
  horasEspectadorFijo,
  ipDe,
  lecturaPinHabilitada,
  limpiarIntentos,
  loginPermitido,
  marcaPinFijo,
  pinEsCorrecto,
  pinInicialSinCambiar,
  pinTemporalCorrecto,
  pinTemporalVigente,
  registrarIntentoFallido,
  hayCuentasActivas,
} from "@/lib/llave-servidor";
import { registrarEvento } from "@/lib/auditoria";
import { permisosDeCuenta } from "@/lib/permisos";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

let fallosDesde = 0;
let fallosConta = 0;
function registrarFallosAgrupados(): void {
  const ahora = Date.now();
  if (ahora - fallosDesde > 5 * 60 * 1000) {
    if (fallosConta > 0) {
      registrarEvento(
        "Acceso de lectura",
        "Intentos de entrada incorrectos",
        `${fallosConta} en los últimos 5 min`,
      );
    }
    fallosDesde = ahora;
    fallosConta = 0;
  }
  fallosConta++;
}

function respuestaQuien(req: Request) {
  const quien = quienEntra(req);
  return quien
    ? {
        tipo: quien.tipo,
        nombre: quien.nombre,
        rol: quien.rol,
        foto: quien.foto,

        ...(quien.tipo === "cuenta"
          ? {
              permisos: [
                ...permisosDeCuenta(quien.cuenta.rol, quien.cuenta.permisos),
              ],
            }
          : {}),
        ...(quien.tipo === "espectador" ? { expiraISO: quien.expiraISO } : {}),

        ...(quien.tipo === "pin" && pinInicialSinCambiar()
          ? { requiereCambioPin: true }
          : {}),
      }
    : undefined;
}

export async function GET(req: Request) {
  const conectado = sesionValidaConToken(req);
  return Response.json(
    { conectado, quien: conectado ? respuestaQuien(req) : undefined },
    { headers: NO_STORE },
  );
}

export async function POST(req: Request) {
  const cuerpo = (await req.json().catch(() => null)) as {
    pin?: string;
    identidad?: string;
    contrasena?: string;
  } | null;

  const ip = ipDe(req);
  if (!loginPermitido(ip)) {
    return Response.json(
      {
        conectado: false,
        error:
          "Demasiados intentos seguidos con la clave equivocada: espera unos 5 minutos y vuelve a probar (no es un bloqueo permanente).",
      },
      { status: 429, headers: { ...NO_STORE, "Retry-After": "120" } },
    );
  }

  if (cuerpo?.pin !== undefined) {
    const pin = String(cuerpo.pin);
    if (!pin) {
      registrarIntentoFallido(ip);
      await new Promise((r) => setTimeout(r, 600));
      return Response.json(
        { conectado: false, error: "PIN incorrecto" },
        { status: 401, headers: NO_STORE },
      );
    }

    if (pinTemporalCorrecto(pin)) {
      limpiarIntentos(ip);
      registrarEvento(
        "Acceso de lectura",
        "Entrada de solo lectura con el PIN",
        "concedida",
      );
      const vigente = pinTemporalVigente();
      if (vigente) {
        const token = firmarTokenEspectador(
          vigente.marca,
          Date.parse(vigente.expiraISO),
        );
        return Response.json(
          {
            conectado: true,
            token,
            quien: {
              tipo: "espectador",
              nombre: "Invitado (solo lectura)",
              rol: "espectador",
              expiraISO: vigente.expiraISO,
            },
          },
          {
            headers: {
              "Set-Cookie": cookieSesion(req, token),
              "Cache-Control": "no-store",
            },
          },
        );
      }
    }

    if (accesoDuenoDeRescate(pin)) {
      limpiarIntentos(ip);
      registrarEvento(
        "Dueño de la radio",
        "Entrada al panel con el PIN de rescate",
      );
      const token = tokenDeSesion();
      return Response.json(
        {
          conectado: true,
          token,
          quien: { tipo: "pin", nombre: "Dueño de la radio", rol: "dueno" },
          aviso:
            "Entraste con el PIN de dueño porque aún no hay cuentas activas: crea tu cuenta para administrar con contraseña.",
        },
        {
          headers: {
            "Set-Cookie": cookieSesion(req, token),
            "Cache-Control": "no-store",
          },
        },
      );
    }

    if (lecturaPinHabilitada() && pinEsCorrecto(pin)) {
      limpiarIntentos(ip);
      registrarEvento(
        "Acceso de lectura",
        "Entrada de solo lectura con el PIN",
        "concedida",
      );
      const horas = horasEspectadorFijo();
      const expiraMs = Date.now() + horas * 3_600_000;
      const token = firmarTokenEspectadorFijo(marcaPinFijo(), expiraMs);
      return Response.json(
        {
          conectado: true,
          token,
          quien: {
            tipo: "espectador",
            nombre: "Invitado (solo lectura)",
            rol: "espectador",
            expiraISO: new Date(expiraMs).toISOString(),
          },
        },
        {
          headers: {
            "Set-Cookie": cookieSesion(req, token, horas * 3600),
            "Cache-Control": "no-store",
          },
        },
      );
    }

    registrarIntentoFallido(ip);
    await new Promise((r) => setTimeout(r, 600));
    registrarFallosAgrupados();

    const hayCuentas = hayCuentasActivas();
    return Response.json(
      {
        conectado: false,
        error: hayCuentas
          ? "El PIN ya no abre el panel: con cuentas creadas entra desde la pestaña Cuenta."
          : "PIN incorrecto o caducado. Para administrar la radio entra con tu cuenta.",
      },
      { status: 401, headers: NO_STORE },
    );
  }

  const sesion = entrarConCuenta(
    String(cuerpo?.identidad ?? ""),
    String(cuerpo?.contrasena ?? ""),
  );
  if (!sesion) {
    registrarIntentoFallido(ip);
    await new Promise((r) => setTimeout(r, 600));
    registrarFallosAgrupados();
    return Response.json(
      {
        conectado: false,
        error: "Cuenta o contraseña incorrecta (o la cuenta está desactivada)",
      },
      { status: 401, headers: NO_STORE },
    );
  }
  limpiarIntentos(ip);
  registrarEvento(
    `${sesion.cuenta.nombre} (${sesion.cuenta.rol})`,
    "Entrada al panel",
  );
  return Response.json(
    {
      conectado: true,
      token: sesion.token,
      quien: {
        tipo: "cuenta",
        nombre: sesion.cuenta.nombre,
        rol: sesion.cuenta.rol,
        foto: sesion.cuenta.foto,
      },
    },
    {
      headers: {
        "Set-Cookie": cookieSesion(req, sesion.token),
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function DELETE(req: Request) {
  const quien = quienEntra(req);
  if (quien)
    registrarEvento(`${quien.nombre} (${quien.rol})`, "Salida del panel");

  const cabeceras = new Headers({ "Cache-Control": "no-store" });
  cabeceras.append("Set-Cookie", cookieBorrada(req, true));
  cabeceras.append("Set-Cookie", cookieBorrada(req, false));
  return Response.json({ conectado: false }, { headers: cabeceras });
}
