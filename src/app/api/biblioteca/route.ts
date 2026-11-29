import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import {
  agregarArchivo,
  buscarPorId,
  editarCancion,
  eliminarCancion,
  leerBiblioteca,
  reintentarPortada,
  TAMANO_MAXIMO,
} from "@/lib/biblioteca";
import {
  exigirPermiso,
  sesionValidaConToken,
  quienEntra,
} from "@/lib/gestor-auth";
import { usarTokenDescarga } from "@/lib/tokens-descarga";
import { registrarEvento } from "@/lib/auditoria";
import { actualizarLetra } from "@/lib/letras";
import { esInstrumental, letraGuardada, sinLetraManual } from "@/lib/letras";
import { leerAlbumes } from "@/lib/albumes";
import { invalidarSenalMemo } from "@/lib/senal-extendida";
import { todosArchivosMultipart } from "@/lib/subidas";
import fs from "node:fs";
import path from "node:path";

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
  const pase = new URL(req.url).searchParams.get("pase") ?? "";
  const conPase = pase ? usarTokenDescarga(pase, "copias") : false;
  if (!conPase && !sesionValidaConToken(req)) return prohibido();
  const lista = leerBiblioteca().sort((a, b) =>
    (a.subidoISO + a.titulo).localeCompare(b.subidoISO + b.titulo),
  );
  const canciones = lista.map((c) => ({
    ...c,
    conLetra: letraGuardada(c.id) !== null || esInstrumental(c.id),
    instrumental: esInstrumental(c.id),
    sinLetraManual: sinLetraManual(c.id) || undefined,
  }));
  return Response.json(
    {
      canciones,
      meta: {
        total: canciones.length,
        activas: canciones.filter((c) => c.activa).length,
        tamanoBytes: canciones.reduce((s, c) => s + c.tamanoBytes, 0),
        tamanoMaximo: TAMANO_MAXIMO,
      },
    },
    { headers: NO_STORE },
  );
}

export async function POST(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const soloLectura = exigirPermiso(req, "musica");
  if (soloLectura) return soloLectura;

  const albumDestino =
    new URL(req.url).searchParams.get("albumId")?.trim() || null;
  const temporales = await todosArchivosMultipart(req, TAMANO_MAXIMO);
  if (temporales === "grande") {
    return Response.json(
      {
        error:
          "Alguna canción pasa de 60 MB o son más de 12 archivos: sube de a tandas más chicas.",
      },
      { status: 413, headers: NO_STORE },
    );
  }
  if (!temporales) {
    return Response.json(
      { error: "No llegó ningún archivo" },
      { status: 400, headers: NO_STORE },
    );
  }

  const subidas: Awaited<ReturnType<typeof agregarArchivo>>[] = [];
  const errores: { nombre: string; error: string }[] = [];

  try {
    for (const { ruta, nombre } of temporales) {
      try {
        const datos = fs.readFileSync(ruta);
        const nueva = await agregarArchivo(datos, nombre || path.basename(ruta));
        if (albumDestino && !nueva.albumId) {
          const editada = editarCancion(nueva.id, { albumId: albumDestino });
          if (editada) subidas.push(editada);
          else subidas.push(nueva);
        } else {
          subidas.push(nueva);
        }
      } catch (error) {
        errores.push({
          nombre: path.basename(ruta),
          error: error instanceof Error ? error.message : "no se pudo subir",
        });
      } finally {
        fs.rmSync(ruta, { force: true });
      }
    }
  } catch (error) {
    for (const t of temporales) fs.rmSync(t.ruta, { force: true });
    throw error;
  }

  if (subidas.length) {
    invalidarSenalMemo();
    registrarEvento(
      actorDe(req),
      "Canciones subidas",
      `${subidas.length} nueva(s): ${subidas
        .map((s) => s.titulo)
        .slice(0, 5)
        .join(
          ", ",
        )}${errores.length ? ` · ${errores.length} rechazada(s)` : ""}`,
    );

    for (const subida of subidas) {
      if (subida.artista && !/artista desconocido/i.test(subida.artista)) {
        void actualizarLetra(subida.id).catch(() => undefined);
      }
    }
  } else if (errores.length) {
    registrarEvento(
      actorDe(req),
      "Subida de canciones rechazada",
      `${errores.length} de ${temporales.length}: ${errores[0]?.error ?? ""}`.slice(
        0,
        300,
      ),
    );
  }

  const nombresAlbumes = new Set(
    subidas.map((s) => s.album?.trim()).filter((n): n is string => !!n),
  );
  const existentes = new Set(leerAlbumes().map((a) => a.nombre.toLowerCase()));
  const albumesPropuestos = [...nombresAlbumes].filter(
    (n) => !existentes.has(n.toLowerCase()),
  );

  return Response.json(
    { subidas, errores, albumesPropuestos },
    { headers: NO_STORE },
  );
}

export async function PATCH(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const soloLectura = exigirPermiso(req, "musica");
  if (soloLectura) return soloLectura;
  const cuerpo = (await req.json().catch(() => null)) as {
    id?: string;
    titulo?: string;
    artista?: string;
    album?: string;
    albumId?: string | null;
    activa?: boolean;
    reintentarPortada?: boolean;
  } | null;
  if (!cuerpo?.id) {
    return Response.json(
      { error: "Falta el id de la canción" },
      { status: 400, headers: NO_STORE },
    );
  }
  if (cuerpo.reintentarPortada) {
    const final = await reintentarPortada(cuerpo.id);
    if (!final) {
      return Response.json(
        { error: "Esa canción no existe" },
        { status: 404, headers: NO_STORE },
      );
    }
    invalidarSenalMemo();
    return Response.json(
      { cancion: final, portadaReintentada: true },
      { headers: NO_STORE },
    );
  }

  const previa = buscarPorId(cuerpo.id);
  const editada = editarCancion(cuerpo.id, {
    titulo: cuerpo.titulo,
    artista: cuerpo.artista,
    album: cuerpo.album,
    albumId: cuerpo.albumId,
    activa: cuerpo.activa,
  });
  if (!editada) {
    return Response.json(
      { error: "Esa canción no existe" },
      { status: 404, headers: NO_STORE },
    );
  }
  invalidarSenalMemo();
  const cambioNombres =
    (!!previa &&
      ((typeof cuerpo.titulo === "string" &&
        cuerpo.titulo.trim() !== previa.titulo) ||
        (typeof cuerpo.artista === "string" &&
          cuerpo.artista.trim() !== previa.artista))) ||
    !previa;
  let final = editada;
  if (cambioNombres) {
    final = (await reintentarPortada(cuerpo.id)) ?? editada;

    if (
      !letraGuardada(cuerpo.id) &&
      !esInstrumental(cuerpo.id) &&
      !sinLetraManual(cuerpo.id)
    ) {
      void actualizarLetra(cuerpo.id, true).catch(() => undefined);
    }
  }
  if (previa) {
    const tocados = [
      typeof cuerpo.titulo === "string" &&
        cuerpo.titulo.trim() !== previa.titulo &&
        `título: ${previa.titulo} → ${final.titulo}`,
      typeof cuerpo.artista === "string" &&
        cuerpo.artista.trim() !== previa.artista &&
        `artista: ${previa.artista} → ${final.artista}`,
      cuerpo.album !== undefined &&
        `álbum: ${previa.album ?? "—"} → ${final.album ?? "—"}`,
      cuerpo.activa !== undefined &&
        previa.activa !== final.activa &&
        (final.activa ? "reactivada" : "desactivada"),
    ]
      .filter(Boolean)
      .join("; ");
    registrarEvento(actorDe(req), "Canción editada", tocados || final.titulo);
  }
  return Response.json({ cancion: final }, { headers: NO_STORE });
}

export async function DELETE(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const soloLectura = exigirPermiso(req, "musica");
  if (soloLectura) return soloLectura;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) {
    return Response.json(
      { error: "Falta el id de la canción" },
      { status: 400, headers: NO_STORE },
    );
  }
  const ok = eliminarCancion(id);
  if (!ok) {
    return Response.json(
      { error: "Esa canción no existe" },
      { status: 404, headers: NO_STORE },
    );
  }
  invalidarSenalMemo();
  const borrada = buscarPorId(id);
  registrarEvento(actorDe(req), "Canción eliminada", borrada?.titulo ?? id);
  return Response.json({ borrada: true }, { headers: NO_STORE });
}
