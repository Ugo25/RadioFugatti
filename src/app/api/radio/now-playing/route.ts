import { estadoSilencio, mensajeNocturno } from "@/lib/estado-radio";
import { pistaAlAire } from "@/lib/programacion";
import { obtenerSenalExtendida } from "@/lib/senal-extendida";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const silencio = estadoSilencio();
    if (silencio.silenciada) {
      const nocturno =
        silencio.motivo === "nocturno"
          ? mensajeNocturno(silencio.reanudacionISO)
          : null;
      return Response.json(
        {
          silenciada: true,
          motivo: silencio.motivo,
          reanudacionISO: silencio.reanudacionISO,
          ...(nocturno
            ? {
                titulo: nocturno.titulo,
                detalle: nocturno.detalle,
                mensaje: nocturno.mensaje,
              }
            : {}),
        },
        {
          status: 503,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
    const senal = await obtenerSenalExtendida();
    const aire = pistaAlAire(senal.pistas, senal.origen);
    if (!aire) return Response.json(null, { status: 503 });

    const { pista, transcurridoMs, indice } = aire;

    // La misma hora para las dos fechas: con `servidorISO` el oyente pasa
    // `empezoISO` a su propio reloj y el punto en vivo no depende de que los
    // dos relojes coincidan.
    const ahora = Date.now();

    const siguiente = senal.pistas.length
      ? senal.pistas[(indice + 1) % senal.pistas.length]
      : undefined;
    return Response.json(
      {
        id: pista.id,
        titulo: pista.titulo,
        artista: pista.artista,
        album: pista.album || undefined,
        portada: pista.portada,
        duracionSeg: pista.duracionMs / 1000,
        empezoISO: new Date(ahora - transcurridoMs).toISOString(),
        servidorISO: new Date(ahora).toISOString(),
        audioUrl: pista.audioUrl,
        origen: "biblioteca",
        siguiente: siguiente?.audioUrl
          ? {
              id: siguiente.id,
              titulo: siguiente.titulo,
              artista: siguiente.artista,
              album: siguiente.album || undefined,
              portada: siguiente.portada,
              duracionSeg: siguiente.duracionMs / 1000,
              audioUrl: siguiente.audioUrl,
            }
          : undefined,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      "[radio/now-playing] no se pudo calcular la señal:",
      error instanceof Error ? error.message : String(error),
    );
    return Response.json(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
