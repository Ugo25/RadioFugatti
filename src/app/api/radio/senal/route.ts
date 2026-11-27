import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import {
  exigirPermiso,
  quienEntra,
  sesionValidaConToken,
} from "@/lib/gestor-auth";
import { invalidarSenalMemo } from "@/lib/senal-extendida";
import { registrarEvento } from "@/lib/auditoria";
import {
  escribirEstadoRadio,
  estadoSilencio,
  horaValida,
  leerEstadoRadio,
} from "@/lib/estado-radio";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function actorDe(req: Request): string {
  const quien = quienEntra(req);
  if (!quien) return "Desconocido";
  return `${quien.nombre} (${quien.rol})`;
}

export async function GET() {
  return Response.json(estadoSilencio(), { headers: NO_STORE });
}

export async function POST(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  if (!sesionValidaConToken(req)) {
    return Response.json(
      { error: "Tu acceso expiró: vuelve a entrar." },
      { status: 401, headers: NO_STORE },
    );
  }

  const denegado = exigirPermiso(req, "musica");
  if (denegado) return denegado;
  const body = (await req.json().catch(() => ({}))) as {
    accion?: string;
    minutos?: number;
    activo?: boolean;
    desde?: string;
    hasta?: string;
  };

  const estado = leerEstadoRadio();
  const previo = { ...estado.nocturno };
  const actor = actorDe(req);
  let aviso = "";

  if (body.accion === "panico") {
    const minutos = Math.round(Number(body.minutos) || 0);
    const ventana =
      minutos >= 1 && minutos <= 720
        ? { desde: Date.now(), hasta: Date.now() + minutos * 60_000 }
        : { desde: Date.now(), hasta: 0 };
    estado.emergencia = ventana;
    aviso =
      ventana.hasta > 0
        ? `Señal silenciada por ${minutos} minutos.`
        : "Señal silenciada hasta que la reactives.";
    registrarEvento(
      actor,
      "Silencio de emergencia activado",
      ventana.hasta > 0
        ? `${minutos} minutos (hasta ${new Date(ventana.hasta).toLocaleString("es-MX")})`
        : "hasta que se reactive",
    );
  } else if (body.accion === "reactivar") {
    estado.emergencia = { desde: 0, hasta: 0 };
    aviso = "Señal reactivada: la rotación sigue donde iba.";
    registrarEvento(actor, "Silencio de emergencia desactivado");
  } else if (body.accion === "nocturno") {
    if (typeof body.activo === "boolean") estado.nocturno.activo = body.activo;
    if (horaValida(body.desde)) estado.nocturno.desde = body.desde;
    if (horaValida(body.hasta)) estado.nocturno.hasta = body.hasta;
    aviso = estado.nocturno.activo
      ? `Silencio nocturno guardado: de ${estado.nocturno.desde} a ${estado.nocturno.hasta} (hora local de la radio).`
      : "Silencio nocturno apagado.";

    const horasCambiaron =
      previo.desde !== estado.nocturno.desde ||
      previo.hasta !== estado.nocturno.hasta;
    registrarEvento(
      actor,
      estado.nocturno.activo
        ? "Silencio nocturno activado"
        : "Silencio nocturno desactivado",
      horasCambiaron
        ? `${previo.desde}–${previo.hasta} → ${estado.nocturno.desde}–${estado.nocturno.hasta}`
        : undefined,
    );
  } else {
    return Response.json(
      { error: "Acción no reconocida" },
      { status: 400, headers: NO_STORE },
    );
  }

  escribirEstadoRadio(estado);
  invalidarSenalMemo();
  return Response.json(
    { ok: true, aviso, ...estadoSilencio() },
    { headers: NO_STORE },
  );
}
