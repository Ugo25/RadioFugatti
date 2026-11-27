import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import {
  exigirPermiso,
  sesionValidaConToken,
  quienEntra,
} from "@/lib/gestor-auth";
import { registrarEvento } from "@/lib/auditoria";
import { normalizarLetra } from "@/lib/letra-formato";
import {
  actualizarLetra,
  actualizarLetrasFaltantes,
  esInstrumental,
  letraGuardada,
  quitarSinLetraManual,
  registrarInstrumental,
  registrarLetra,
  registrarSinLetraManual,
  type ResumenLetras,
} from "@/lib/letras";
import { buscarPorId, leerBiblioteca } from "@/lib/biblioteca";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function actorDe(req: Request): string {
  const quien = quienEntra(req);
  if (!quien) return "Desconocido";
  return `${quien.nombre} (${quien.rol})`;
}

function prohibido() {
  return Response.json(
    { conectado: false, error: "Tu acceso expiró: vuelve a entrar." },
    { status: 401, headers: NO_STORE },
  );
}

export async function GET(req: Request) {
  if (!sesionValidaConToken(req)) return prohibido();
  const lista = leerBiblioteca();
  const conLetra = lista.filter(
    (c) => letraGuardada(c.id) || esInstrumental(c.id),
  ).length;
  return Response.json(
    { total: lista.length, conLetra, sinLetra: lista.length - conLetra },
    { headers: NO_STORE },
  );
}

export async function POST(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const soloLectura = exigirPermiso(req, "musica");
  if (soloLectura) return soloLectura;
  const resumen: ResumenLetras = await actualizarLetrasFaltantes();
  registrarEvento(
    actorDe(req),
    "Búsqueda de letras",
    `encontradas ${resumen.conLetra ?? 0}, sin encontrar ${resumen.sinLetra ?? 0}`,
  );
  return Response.json({ resumen }, { headers: NO_STORE });
}

export async function PUT(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const soloLectura = exigirPermiso(req, "musica");
  if (soloLectura) return soloLectura;
  const cuerpo = (await req.json().catch(() => null)) as {
    id?: string;
    letra?: string;
    instrumental?: boolean;
    sinLetra?: boolean;
    volverABuscar?: boolean;
  } | null;
  const id = String(cuerpo?.id ?? "");
  const cancion = buscarPorId(id);
  if (!cancion) {
    return Response.json(
      { error: "Canción no encontrada" },
      { status: 404, headers: NO_STORE },
    );
  }

  if (cuerpo?.volverABuscar) {
    quitarSinLetraManual(cancion.id);
    void actualizarLetra(cancion.id, true).catch(() => undefined);
    registrarEvento(actorDe(req), "Volver a buscar la letra", cancion.titulo);
    return Response.json({ ok: true, buscando: true }, { headers: NO_STORE });
  }

  if (cuerpo?.sinLetra === true) {
    registrarSinLetraManual(cancion.id, cancion.titulo, cancion.artista);
    registrarEvento(
      actorDe(req),
      "Letra marcada como sin letra",
      cancion.titulo,
    );
    return Response.json({ ok: true, sinLetra: true }, { headers: NO_STORE });
  }
  if (typeof cuerpo?.instrumental === "boolean") {
    if (cuerpo.instrumental) {
      await registrarInstrumental(cancion.id, cancion.titulo, cancion.artista);
      registrarEvento(
        actorDe(req),
        "Letra marcada como instrumental",
        cancion.titulo,
      );
      return Response.json(
        { ok: true, instrumental: true },
        { headers: NO_STORE },
      );
    }

    await registrarSinLetraManual(cancion.id, cancion.titulo, cancion.artista);
    registrarEvento(
      actorDe(req),
      "Instrumental quitado (queda sin letra)",
      cancion.titulo,
    );
    return Response.json(
      { ok: true, instrumental: false, sinLetra: true },
      { headers: NO_STORE },
    );
  }
  const letra = normalizarLetra(String(cuerpo?.letra ?? ""));
  if (letra.trim()) {
    await registrarLetra(cancion.id, cancion.titulo, cancion.artista, letra);
    registrarEvento(actorDe(req), "Letra escrita a mano", cancion.titulo);
    return Response.json({ ok: true, conLetra: true }, { headers: NO_STORE });
  }

  await registrarSinLetraManual(cancion.id, cancion.titulo, cancion.artista);
  registrarEvento(
    actorDe(req),
    "Letra guardada sin texto (sin letra)",
    cancion.titulo,
  );
  return Response.json(
    { ok: true, conLetra: false, sinLetra: true },
    { headers: NO_STORE },
  );
}
