import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { buscarPorArchivo, nombreSeguro, tipoDe } from "@/lib/biblioteca";

export const dynamic = "force-dynamic";

function tamanoEtiqueta(ruta: string): number {
  let fd: number | null = null;
  try {
    fd = fs.openSync(ruta, "r");
    const cabecera = Buffer.alloc(10);
    if (fs.readSync(fd, cabecera, 0, 10, 0) < 10) return 0;
    if (cabecera.toString("latin1", 0, 3) !== "ID3") return 0;
    const cuerpo =
      ((cabecera[6] & 0x7f) << 21) |
      ((cabecera[7] & 0x7f) << 14) |
      ((cabecera[8] & 0x7f) << 7) |
      (cabecera[9] & 0x7f);
    return 10 + cuerpo + (cabecera[5] & 0x10 ? 10 : 0);
  } catch {
    return 0;
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ archivo: string }> },
) {
  const { archivo: crudo } = await params;
  const nombre = nombreSeguro(decodeURIComponent(crudo));
  if (!nombre) return new Response(null, { status: 400 });

  if (!buscarPorArchivo(nombre)) return new Response(null, { status: 404 });

  const ruta = path.join(process.cwd(), "media", "biblioteca", nombre);
  let stat: fs.Stats;
  try {
    stat = fs.statSync(ruta);
  } catch {
    return new Response(null, { status: 404 });
  }

  const salto =
    new URL(req.url).searchParams.get("plano") === "1"
      ? tamanoEtiqueta(ruta)
      : 0;
  const tamano = stat.size - salto;
  if (tamano <= 0) return new Response(null, { status: 416 });

  const base: Record<string, string> = {
    "Content-Type": tipoDe(nombre),
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=3600",
  };

  const rango = req.headers.get("range");
  if (!rango) {
    const flujo = Readable.toWeb(
      fs.createReadStream(ruta, { start: salto }),
    ) as ReadableStream<Uint8Array>;
    return new Response(flujo, {
      status: 200,
      headers: { ...base, "Content-Length": String(tamano) },
    });
  }

  const m = /^bytes=(\d*)-(\d*)$/.exec(rango.trim());
  if (!m) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${tamano}` },
    });
  }
  const inicio = m[1] ? Number.parseInt(m[1], 10) : 0;
  let fin = m[2] ? Number.parseInt(m[2], 10) : tamano - 1;
  if (!Number.isFinite(fin) || fin >= tamano) fin = tamano - 1;
  if (inicio > fin || inicio >= tamano) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${tamano}` },
    });
  }

  const flujo = Readable.toWeb(
    fs.createReadStream(ruta, { start: salto + inicio, end: salto + fin }),
  ) as ReadableStream<Uint8Array>;
  return new Response(flujo, {
    status: 206,
    headers: {
      ...base,
      "Content-Range": `bytes ${inicio}-${fin}/${tamano}`,
      "Content-Length": String(fin - inicio + 1),
    },
  });
}
