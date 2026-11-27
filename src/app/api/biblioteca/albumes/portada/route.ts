import { TOPES, primerArchivoChico } from "@/lib/subidas";
import {
  guardarPortadaAlbum,
  leerAlbumes,
  quitarPortadaAlbum,
} from "@/lib/albumes";
import { exigirPermiso, quienEntra } from "@/lib/gestor-auth";
import { registrarEvento } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function actorDe(req: Request): string {
  const quien = quienEntra(req);
  if (!quien) return "Desconocido";
  return `${quien.nombre} (${quien.rol})`;
}

export async function POST(req: Request) {
  const denegado = exigirPermiso(req, "musica");
  if (denegado) return denegado;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) {
    return Response.json(
      { error: "Falta el álbum" },
      { status: 400, headers: NO_STORE },
    );
  }
  const datos = await primerArchivoChico(req, TOPES.imagen);
  if (datos === "grande") {
    return Response.json(
      { error: "La imagen pesa más de 8 MB: usa una más chica." },
      { status: 413, headers: NO_STORE },
    );
  }
  if (!datos) {
    return Response.json(
      { error: "Falta la imagen" },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const album = guardarPortadaAlbum(id, datos);
    if (!album) {
      return Response.json(
        { error: "Ese álbum no existe" },
        { status: 404, headers: NO_STORE },
      );
    }
    registrarEvento(actorDe(req), "Portada de álbum puesta", album.nombre);
    return Response.json({ album }, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "no se pudo guardar" },
      { status: 400, headers: NO_STORE },
    );
  }
}

export async function DELETE(req: Request) {
  const denegado = exigirPermiso(req, "musica");
  if (denegado) return denegado;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id || !leerAlbumes().some((a) => a.id === id)) {
    return Response.json(
      { error: "Ese álbum no existe" },
      { status: 404, headers: NO_STORE },
    );
  }
  const album = quitarPortadaAlbum(id);
  registrarEvento(
    actorDe(req),
    "Portada de álbum quitada",
    album?.nombre ?? id,
  );
  return Response.json({ album }, { headers: NO_STORE });
}
