import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import { exigirPermiso, quienEntra } from "@/lib/gestor-auth";
import { ipDe } from "@/lib/llave-servidor";
import { registrarEvento } from "@/lib/auditoria";
import {
  credencialesSpotify,
  guardarSpotify,
  probarConexionSpotify,
  pruebaPermitida,
  quitarSpotify,
  spotifyGuardado,
  validarCredencialesSpotify,
  vistaSpotifyPanel,
} from "@/lib/integraciones";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function prohibido(estado: number, texto: string) {
  return Response.json({ error: texto }, { status: estado, headers: NO_STORE });
}

function actorDe(req: Request): string {
  const quien = quienEntra(req);
  if (!quien) return "Desconocido";
  return `${quien.nombre} (${quien.rol})`;
}

export async function GET(req: Request) {
  const denegado = exigirPermiso(req, "integraciones");
  if (denegado) return denegado;
  return Response.json({ spotify: vistaSpotifyPanel() }, { headers: NO_STORE });
}

export async function PUT(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const denegado = exigirPermiso(req, "integraciones");
  if (denegado) return denegado;

  const cuerpo = (await req.json().catch(() => null)) as {
    clientId?: string;
    secreto?: string;
  } | null;
  const clientId = String(cuerpo?.clientId ?? "");
  let secreto = String(cuerpo?.secreto ?? "");

  if (!secreto.trim()) {
    const guardado = spotifyGuardado();
    if (guardado?.secreto) {
      secreto = guardado.secreto;
    }
  }

  const errorValidacion = validarCredencialesSpotify(clientId, secreto);
  if (errorValidacion) {
    return prohibido(400, errorValidacion);
  }

  try {
    guardarSpotify({ clientId, secreto, creadoPor: actorDe(req) });
  } catch (error) {
    return prohibido(
      400,
      error instanceof Error
        ? error.message
        : "No se pudieron guardar las credenciales.",
    );
  }

  registrarEvento(actorDe(req), "Credenciales de Spotify guardadas");
  return Response.json(
    {
      ok: true,
      spotify: vistaSpotifyPanel(),
      aviso:
        "Credenciales de Spotify guardadas (el secret quedó cifrado en el servidor). " +
        "Prueba la conexión para confirmar que Spotify las acepta.",
    },
    { headers: NO_STORE },
  );
}

export async function DELETE(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const denegado = exigirPermiso(req, "integraciones");
  if (denegado) return denegado;
  const habia = quitarSpotify();
  if (habia) {
    registrarEvento(actorDe(req), "Credenciales de Spotify borradas");
  }
  return Response.json(
    {
      ok: true,
      spotify: vistaSpotifyPanel(),
      aviso: habia
        ? "Credenciales borradas. Las portadas vuelven a salir del MP3, manuales o por defecto."
        : "No había credenciales guardadas en el panel.",
    },
    { headers: NO_STORE },
  );
}

export async function POST(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const denegado = exigirPermiso(req, "integraciones");
  if (denegado) return denegado;

  const ip = ipDe(req);
  if (!pruebaPermitida(ip)) {
    return prohibido(
      429,
      "Demasiadas pruebas seguidas: espera un minuto y vuelve a intentar.",
    );
  }

  const cuerpo = (await req.json().catch(() => null)) as {
    clientId?: string;
    secreto?: string;
  } | null;

  let credenciales = credencialesSpotify();
  const clientIdForm = String(cuerpo?.clientId ?? "").trim();
  const secretoForm = String(cuerpo?.secreto ?? "").trim();
  if (clientIdForm && secretoForm) {
    const errorValidacion = validarCredencialesSpotify(
      clientIdForm,
      secretoForm,
    );
    if (errorValidacion) return prohibido(400, errorValidacion);
    credenciales = { clientId: clientIdForm, clientSecret: secretoForm };
  }

  if (!credenciales) {
    return prohibido(
      400,
      "No hay credenciales para probar: escribe el Client ID y el Client Secret, o guárdalas primero.",
    );
  }

  const resultado = await probarConexionSpotify(credenciales);
  return Response.json(
    { ok: resultado.ok, detalle: resultado.detalle },
    { headers: NO_STORE },
  );
}
