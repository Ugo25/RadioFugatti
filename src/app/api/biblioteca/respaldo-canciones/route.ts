import fs from "node:fs";
import path from "node:path";
import { exigirPermiso, quienEntra } from "@/lib/gestor-auth";
import { registrarEvento } from "@/lib/auditoria";
import {
  construirFlujoParte,
  detrasDeCloudflare,
  faltaEspacio,
  importarRespaldoCanciones,
  infoRespaldoCanciones,
  subidaMaxBytes,
  DIR_TMP,
} from "@/lib/respaldo-canciones";
import { invalidarSenalMemo } from "@/lib/senal-extendida";
import { leerFestival } from "@/lib/festival-datos";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function actorDe(req: Request): string {
  const quien = quienEntra(req);
  if (!quien) return "Desconocido";
  return `${quien.nombre} (${quien.rol})`;
}

export async function GET(req: Request) {
  const denegado = exigirPermiso(req, "copias");
  if (denegado) return denegado;

  const url = new URL(req.url);

  if (url.searchParams.get("info") === "1") {
    return Response.json(infoRespaldoCanciones(), { headers: NO_STORE });
  }

  const info = infoRespaldoCanciones();
  const parteCruda = url.searchParams.get("parte");
  if (!parteCruda && info.partes > 1) {
    return Response.json(
      {
        error: `La copia de canciones se descarga en ${info.partes} partes de hasta ${info.tamanoParteMB} MB: pide de la parte 1 a la ${info.partes}.`,
      },
      { status: 400, headers: NO_STORE },
    );
  }
  const parte = parteCruda ? Number(parteCruda) : 1;
  if (!Number.isInteger(parte) || parte < 1 || parte > info.partes) {
    return Response.json(
      { error: `La parte va de 1 a ${info.partes}.` },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const flujo = await construirFlujoParte(parte);
    const fecha = new Date().toISOString().slice(0, 10);
    registrarEvento(
      actorDe(req),
      "Copia de canciones guardada",
      `parte ${flujo.parte} de ${flujo.totalPartes} · ${flujo.canciones} canciones · ${Math.round(flujo.tamanoBytes / 1024 / 1024)} MB`,
    );

    const nombreRadio =
      (leerFestival().nombre || "radio")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase() || "radio";
    const nombre =
      flujo.totalPartes > 1
        ? `canciones-${nombreRadio}-parte-${flujo.parte}-de-${flujo.totalPartes}-${fecha}.zip`
        : `canciones-${nombreRadio}-${fecha}.zip`;
    return new Response(flujo.flujo, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${nombre}"`,
        ...NO_STORE,
      },
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo armar la copia de canciones",
      },
      { status: 400, headers: NO_STORE },
    );
  }
}

export async function POST(req: Request) {
  const denegado = exigirPermiso(req, "copias");
  if (denegado) return denegado;

  const anuncio = Number(req.headers.get("content-length") ?? "0");
  const topeSubida = subidaMaxBytes();
  if (anuncio > topeSubida) {
    const consejo = detrasDeCloudflare()
      ? " La radio está detrás de Cloudflare y ese túnel corta las subidas de más de ~100 MB: sube las partes que genera la app (botón «Descargar parte»)."
      : " Prueba con partes más pequeñas.";
    return Response.json(
      {
        error: `El archivo es demasiado grande: el tope de subida es de ${Math.round(topeSubida / 1024 / 1024)} MB.${consejo}`,
      },
      { status: 413, headers: NO_STORE },
    );
  }
  if (anuncio) {
    const faltante = faltaEspacio(anuncio);
    if (faltante > 0) {
      return Response.json(
        {
          error: `No hay espacio suficiente en el disco: faltan unos ${Math.round(faltante / 1024 / 1024)} MB (el archivo y el audio que contiene deben caber juntos). Libera espacio o prueba con partes más pequeñas.`,
        },
        { status: 507, headers: NO_STORE },
      );
    }
  }

  fs.mkdirSync(DIR_TMP, { recursive: true });
  const rutaZip = path.join(
    DIR_TMP,
    `subida-${Date.now().toString(36)}-${process.hrtime.bigint().toString(36)}.zip`,
  );
  let escritor: fs.WriteStream | null = null;
  try {
    if (!req.body) {
      return Response.json(
        { error: "No llegó ningún archivo" },
        { status: 400, headers: NO_STORE },
      );
    }
    escritor = fs.createWriteStream(rutaZip);
    let escritos = 0;
    let falloEscritor: Error | null = null;
    // Un disco lleno no debe tumbar el proceso ni dejar la espera de "drain" colgada.
    escritor.on("error", (errorEscritura: Error) => {
      falloEscritor = errorEscritura;
    });
    const lector = req.body.getReader();
    for (;;) {
      const { done, value } = await lector.read();
      const errorPendiente = falloEscritor as Error | null;
      if (errorPendiente) {
        throw new Error(
          `el disco no pudo guardar la subida: ${errorPendiente.message}`,
        );
      }
      if (done) break;
      if (value?.length) {
        escritos += value.length;
        if (escritos > topeSubida) {
          const consejo = detrasDeCloudflare()
            ? " La radio está detrás de Cloudflare y ese túnel corta las subidas de más de ~100 MB: sube las partes que genera la app."
            : " Prueba con partes más pequeñas.";
          await lector.cancel().catch(() => undefined);
          await new Promise<void>((r) => escritor!.end(r));
          escritor = null;
          fs.rmSync(rutaZip, { force: true });
          return Response.json(
            {
              error: `El archivo es demasiado grande: el tope de subida es de ${Math.round(topeSubida / 1024 / 1024)} MB y la subida se cortó.${consejo}`,
            },
            { status: 413, headers: NO_STORE },
          );
        }
        if (!escritor.write(Buffer.from(value))) {
          await new Promise<void>((resolver, rechazar) => {
            escritor!.once("drain", resolver);
            escritor!.once("error", (errorEscritura: Error) =>
              rechazar(errorEscritura),
            );
          });
        }
      }
    }
    const errorFinal = falloEscritor as Error | null;
    if (errorFinal) {
      throw new Error(
        `el disco no pudo guardar la subida: ${errorFinal.message}`,
      );
    }
    await new Promise<void>((r) => escritor!.end(r));
    escritor = null;
    if (!escritos) {
      fs.rmSync(rutaZip, { force: true });
      return Response.json(
        { error: "El archivo llegó vacío" },
        { status: 400, headers: NO_STORE },
      );
    }

    const informe = await importarRespaldoCanciones(rutaZip);
    if (informe.importadas) invalidarSenalMemo();
    registrarEvento(
      actorDe(req),
      "Copia de canciones restaurada",
      `${informe.importadas} nuevas, ${informe.yaExistentes} ya estaban, ${informe.rechazadas.length} rechazadas, ${informe.fallidas.length} fallidas`,
    );
    return Response.json({ ok: true, informe }, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo restaurar la copia de canciones",
      },
      { status: 400, headers: NO_STORE },
    );
  } finally {
    if (escritor) escritor.destroy();
    try {
      fs.rmSync(rutaZip, { force: true });
    } catch {}
  }
}
