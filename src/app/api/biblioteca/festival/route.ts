import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import { exigirPermiso, quienEntra } from "@/lib/gestor-auth";
import { registrarEvento } from "@/lib/auditoria";
import { TOPES, primerArchivoChico } from "@/lib/subidas";
import {
  eventoActivo,
  guardarFestival,
  guardarImagenSitio,
  leerFestival,
} from "@/lib/festival-datos";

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

function estado() {
  const datos = leerFestival();
  return { festival: datos, eventoActivo: eventoActivo(datos) };
}

export async function GET(req: Request) {
  const denegado = exigirPermiso(req, "apariencia");
  if (denegado) return denegado;
  return Response.json(estado(), { headers: NO_STORE });
}

export async function PUT(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const denegado = exigirPermiso(req, "sitio");
  if (denegado) return denegado;

  const cuerpo = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!cuerpo || typeof cuerpo !== "object") {
    return prohibido(400, "No llegaron datos para guardar.");
  }

  const { datos, ignorados } = guardarFestival(cuerpo);

  const tocados = Object.keys(cuerpo)
    .filter((campo) => campo !== "zonaHoraria" || !ignorados.includes(campo))
    .slice(0, 12)
    .join(", ");
  registrarEvento(
    actorDe(req),
    "Datos del festival actualizados",
    [
      tocados ? `campos: ${tocados}` : undefined,
      ignorados.length
        ? `campos ignorados por formato inválido: ${ignorados.join(", ")}`
        : undefined,
    ]
      .filter(Boolean)
      .join(" · ") || undefined,
  );

  return Response.json(
    {
      ok: true,
      festival: datos,
      eventoActivo: eventoActivo(datos),
      aviso: ignorados.length
        ? `Guardado, pero estos campos se ignoraron por formato inválido: ${ignorados.join(", ")}.`
        : "Datos del festival guardados: la radio ya los está usando.",
    },
    { headers: NO_STORE },
  );
}

export async function POST(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const denegado = exigirPermiso(req, "apariencia");
  if (denegado) return denegado;

  const cual = new URL(req.url).searchParams.get("cual") ?? "";
  if (cual !== "logo" && cual !== "cartel" && cual !== "logo-header") {
    return prohibido(400, "La imagen debe ser el logo o el cartel.");
  }

  const archivoDatos = await primerArchivoChico(req, TOPES.imagen);
  if (archivoDatos === "grande") {
    return prohibido(413, "La imagen pesa más de 8 MB: usa una más chica.");
  }
  if (!archivoDatos) {
    return prohibido(400, "Elige un archivo de imagen.");
  }

  let urlImagen: string;
  try {
    urlImagen = guardarImagenSitio(cual, archivoDatos);
  } catch (error) {
    return prohibido(
      400,
      error instanceof Error ? error.message : "No se pudo guardar la imagen.",
    );
  }

  const { datos } = guardarFestival(
    cual === "cartel"
      ? { cartelUrl: urlImagen }
      : cual === "logo-header"
        ? { logoHeaderUrl: urlImagen }
        : { logoUrl: urlImagen },
  );
  registrarEvento(
    actorDe(req),
    "Imagen del sitio actualizada",
    cual === "cartel"
      ? "cartel de la hoja del cartel"
      : cual === "logo-header"
        ? "logotipo horizontal del encabezado"
        : "logo de la pestaña y compartir",
  );

  return Response.json(
    {
      ok: true,
      url: urlImagen,
      festival: datos,
      eventoActivo: eventoActivo(datos),
      aviso:
        cual === "logo"
          ? "Logo guardado: la pestaña y la imagen para compartir usan el nuevo."
          : "Cartel guardado: la hoja del cartel ya lo muestra.",
    },
    { headers: NO_STORE },
  );
}
