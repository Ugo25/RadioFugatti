import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import {
  crearAlbum,
  eliminarAlbum,
  leerAlbumes,
  renombrarAlbum,
  tipoDeAlbum,
} from "@/lib/albumes";
import {
  editarCancion,
  leerBiblioteca,
  quitarAlbumDeCanciones,
} from "@/lib/biblioteca";
import {
  exigirPermiso,
  sesionValidaConToken,
  quienEntra,
} from "@/lib/gestor-auth";
import { registrarEvento } from "@/lib/auditoria";
import { invalidarSenalMemo } from "@/lib/senal-extendida";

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
  const canciones = leerBiblioteca();
  const albumes = leerAlbumes().map((album) => {
    const propias = canciones.filter((c) => c.albumId === album.id);
    return {
      ...album,
      tipo: tipoDeAlbum(album),
      canciones: propias.length,
      activas: propias.filter((c) => c.activa).length,
      duracionSeg: propias.reduce((s, c) => s + c.duracionSeg, 0),
      portada: album.portada ?? propias.find((c) => c.portada)?.portada,
      portadaPropia: !!album.portada,
    };
  });

  const porArtista = new Map<
    string,
    {
      nombre: string;
      canciones: number;
      activas: number;
      duracionSeg: number;
      portada?: string;
      albumes: Set<string>;
      sueltas: number;
    }
  >();
  for (const cancion of canciones) {
    const nombre = cancion.artista.trim() || "Artista desconocido";
    const grupo = porArtista.get(nombre) ?? {
      nombre,
      canciones: 0,
      activas: 0,
      duracionSeg: 0,
      portada: cancion.portada,
      albumes: new Set<string>(),
      sueltas: 0,
    };
    grupo.canciones++;
    if (cancion.activa) grupo.activas++;
    grupo.duracionSeg += cancion.duracionSeg;
    grupo.portada = grupo.portada ?? cancion.portada;
    if (cancion.albumId) grupo.albumes.add(cancion.albumId);
    else grupo.sueltas++;
    porArtista.set(nombre, grupo);
  }
  const artistas = [...porArtista.values()]
    .map((g) => ({
      nombre: g.nombre,
      canciones: g.canciones,
      activas: g.activas,
      duracionSeg: g.duracionSeg,
      portada: g.portada,
      albumes: g.albumes.size,
      sueltas: g.sueltas,
    }))
    .sort(
      (a, b) =>
        b.canciones - a.canciones || a.nombre.localeCompare(b.nombre, "es"),
    );

  const sueltas = canciones.filter((c) => !c.albumId).length;
  return Response.json({ albumes, artistas, sueltas }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const soloLectura = exigirPermiso(req, "musica");
  if (soloLectura) return soloLectura;
  const cuerpo = (await req.json().catch(() => null)) as {
    nombre?: string;
    tipo?: string;
    crearConCanciones?: boolean;
  } | null;

  if (cuerpo?.crearConCanciones) {
    const nombre = String(cuerpo.nombre ?? "").trim();
    if (!nombre) {
      return Response.json(
        { error: "Falta el nombre del álbum" },
        { status: 400, headers: NO_STORE },
      );
    }
    try {
      const album = crearAlbum(
        nombre,
        typeof cuerpo.tipo === "string" ? cuerpo.tipo : undefined,
      );
      let movidas = 0;
      for (const cancion of leerBiblioteca()) {
        if (cancion.albumId) continue;
        if ((cancion.album ?? "").trim().toLowerCase() !== nombre.toLowerCase())
          continue;
        const editada = editarCancion(cancion.id, { albumId: album.id });
        if (editada) movidas++;
      }
      invalidarSenalMemo();
      registrarEvento(
        actorDe(req),
        "Álbum creado con sus canciones",
        `${album.nombre} · ${movidas} canciones movidas`,
      );
      return Response.json({ album, movidas }, { headers: NO_STORE });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "no se pudo crear" },
        { status: 400, headers: NO_STORE },
      );
    }
  }
  try {
    const album = crearAlbum(
      String(cuerpo?.nombre ?? ""),
      typeof cuerpo?.tipo === "string" ? cuerpo.tipo : undefined,
    );
    registrarEvento(
      actorDe(req),
      "Álbum creado",
      `${album.nombre}${album.tipo ? ` (${album.tipo})` : ""}`,
    );
    return Response.json({ album }, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "no se pudo crear" },
      { status: 400, headers: NO_STORE },
    );
  }
}

export async function PATCH(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const soloLectura = exigirPermiso(req, "musica");
  if (soloLectura) return soloLectura;
  const cuerpo = (await req.json().catch(() => null)) as {
    id?: string;
    nombre?: string;
    tipo?: string;
  } | null;
  if (!cuerpo?.id) {
    return Response.json(
      { error: "Falta el id del álbum" },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const album = renombrarAlbum(
      cuerpo.id,
      String(cuerpo.nombre ?? ""),
      typeof cuerpo.tipo === "string" ? cuerpo.tipo : undefined,
    );
    if (!album) {
      return Response.json(
        { error: "Ese álbum no existe" },
        { status: 404, headers: NO_STORE },
      );
    }
    invalidarSenalMemo();
    registrarEvento(
      actorDe(req),
      "Álbum renombrado",
      `${cuerpo.nombre || "—"}${cuerpo.tipo ? ` (${cuerpo.tipo})` : ""}`,
    );
    return Response.json({ album }, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "no se pudo renombrar",
      },
      { status: 400, headers: NO_STORE },
    );
  }
}

export async function DELETE(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const soloLectura = exigirPermiso(req, "musica");
  if (soloLectura) return soloLectura;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) {
    return Response.json(
      { error: "Falta el id del álbum" },
      { status: 400, headers: NO_STORE },
    );
  }
  const nombreAlbum = leerAlbumes().find((a) => a.id === id)?.nombre ?? id;
  quitarAlbumDeCanciones(id);
  if (!eliminarAlbum(id)) {
    return Response.json(
      { error: "Ese álbum no existe" },
      { status: 404, headers: NO_STORE },
    );
  }
  invalidarSenalMemo();
  registrarEvento(actorDe(req), "Álbum eliminado", nombreAlbum);
  return Response.json({ borrada: true }, { headers: NO_STORE });
}
