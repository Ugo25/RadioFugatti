import fs from "node:fs";
import path from "node:path";
import { exigirPermiso, quienEntra } from "@/lib/gestor-auth";
import { usarTokenDescarga } from "@/lib/tokens-descarga";
import {
  aplicarRespaldo,
  construirRespaldo,
  leerRespaldo,
} from "@/lib/respaldo";
import { registrarEvento } from "@/lib/auditoria";
import {
  extraerArchivoMultipart,
  guardarCuerpoCrudo,
  subidaPermitida,
  registrarSubida,
  llaveSubida,
} from "@/lib/subidas";
import { ipDe } from "@/lib/llave-servidor";
import { restauracionEnCurso, respuestaReintento } from "@/lib/muralla";
import { leerFestival } from "@/lib/festival-datos";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const TAMANO_MAXIMO = 128 * 1024 * 1024;
const DIR_TMP = path.join(process.cwd(), "media", "tmp");

function nombreDescarga(prefijo: string, fecha: string): string {
  const nombreRadio =
    (leerFestival().nombre || "radio")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "radio";
  return `${prefijo}-${nombreRadio}-${fecha}.zip`;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const pase = url.searchParams.get("pase") ?? "";
  const conPase = pase ? usarTokenDescarga(pase, "copias") : false;
  const denegado = conPase ? null : exigirPermiso(req, "copias");
  if (denegado) return denegado;

  const zip = await construirRespaldo();
  const fecha = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${nombreDescarga("copia-datos", fecha)}"`,
      ...NO_STORE,
    },
  });
}

export async function POST(req: Request) {
  if (restauracionEnCurso()) return respuestaReintento();
  const denegado = exigirPermiso(req, "restaurar");
  if (denegado) return denegado;

  const quien = quienEntra(req);
  const llave = llaveSubida(
    quien?.tipo === "cuenta" ? { id: quien.cuenta.id } : null,
    ipDe(req),
  );
  if (!subidaPermitida(llave)) {
    return Response.json(
      {
        error:
          "Demasiadas subidas seguidas: espera unos minutos y vuelve a probar.",
      },
      { status: 429, headers: NO_STORE },
    );
  }

  const anuncio = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(anuncio) && anuncio > TAMANO_MAXIMO) {
    return Response.json(
      {
        error: `El archivo pasa de ${Math.round(TAMANO_MAXIMO / 1024 / 1024)} MB: revisa que sea la copia de datos (las canciones van aparte).`,
      },
      { status: 413, headers: NO_STORE },
    );
  }

  fs.mkdirSync(DIR_TMP, { recursive: true });
  const rutaZip = path.join(
    DIR_TMP,
    `subida-datos-${Date.now().toString(36)}-${process.hrtime.bigint().toString(36)}.tmp`,
  );
  try {
    if (!req.body) {
      return Response.json(
        {
          error:
            "No llegó ningún archivo: elige la copia que descargaste del panel.",
        },
        { status: 400, headers: NO_STORE },
      );
    }

    const tipoContenido = (req.headers.get("content-type") ?? "").toLowerCase();
    if (tipoContenido.includes("multipart/form-data")) {
      try {
        const extraido = await extraerArchivoMultipart(
          req,
          rutaZip,
          TAMANO_MAXIMO,
        );
        if (!extraido) {
          return Response.json(
            {
              error:
                "No llegó ningún archivo: elige la copia que descargaste del panel.",
              codigo: "falta_el_archivo",
            },
            { status: 400, headers: NO_STORE },
          );
        }
      } catch (error) {
        return Response.json(
          {
            error:
              error instanceof Error &&
              error.message.includes("demasiado grande")
                ? `El archivo pasa de ${Math.round(TAMANO_MAXIMO / 1024 / 1024)} MB y la subida se cortó.`
                : "No se pudo leer la subida.",
          },
          { status: 413, headers: NO_STORE },
        );
      }
    } else {
      const guardado = await guardarCuerpoCrudo(req, rutaZip, TAMANO_MAXIMO);
      if (!guardado) {
        return Response.json(
          {
            error:
              guardado === null
                ? `El archivo pasa de ${Math.round(TAMANO_MAXIMO / 1024 / 1024)} MB y la subida se cortó.`
                : "El archivo llegó vacío",
          },
          { status: guardado === null ? 413 : 400, headers: NO_STORE },
        );
      }
    }

    const escritos = fs.statSync(rutaZip).size;
    if (!escritos) {
      fs.rmSync(rutaZip, { force: true });
      return Response.json(
        { error: "El archivo llegó vacío" },
        { status: 400, headers: NO_STORE },
      );
    }

    const primeros = Buffer.alloc(4);
    const fd = fs.openSync(rutaZip, "r");
    try {
      fs.readSync(fd, primeros, 0, 4, 0);
    } finally {
      fs.closeSync(fd);
    }
    const esZip = primeros[0] === 0x50 && primeros[1] === 0x4b;
    const esJson = primeros[0] === 0x5b || primeros[0] === 0x7b;
    if (!esZip && !esJson) {
      fs.rmSync(rutaZip, { force: true });
      return Response.json(
        {
          error:
            "Ese archivo no es una copia de la radio: revisa que sea el archivo que descargaste del panel.",
        },
        { status: 400, headers: NO_STORE },
      );
    }

    registrarSubida(llave);
    const datos = fs.readFileSync(rutaZip);
    const entradas = leerRespaldo(datos, esZip ? "copia.zip" : "copia.json");
    const informe = await aplicarRespaldo(entradas);
    registrarEvento(
      quien ? `${quien.nombre} (${quien.rol})` : "Desconocido",
      "Copia de datos restaurada",
      `${Math.round(escritos / 1024 / 1024)} MB`,
    );
    return Response.json({ ok: true, informe }, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo restaurar la copia de datos.",
      },
      { status: 400, headers: NO_STORE },
    );
  } finally {
    try {
      fs.rmSync(rutaZip, { force: true });
    } catch {}
  }
}
